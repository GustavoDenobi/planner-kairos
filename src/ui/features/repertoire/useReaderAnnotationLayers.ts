import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildDefaultVisibleLayers,
  isAnnotationLayerVisible,
  type AnnotationLayer,
  type CreatePdfAnnotationInput,
  type DefaultVisibleLayers,
  type PdfAnnotation,
} from "@/domain/repertoire";
import type { ScoreDraftBase } from "@kairos/reader/annotations";
import { isDraftAnnotationId } from "@kairos/reader/geometry";
import type { LayerVisibilityOption } from "@/ui/features/repertoire/AnnotationLayerVisibilityDropdown";

export type SectionLeadOption = {
  id: string;
  name: string;
  groupName: string;
};

function formatSectionLeadLabel(lead: SectionLeadOption): string {
  return `${lead.groupName} - ${lead.name}`;
}

export type DirectedSetOption = {
  id: string;
  label: string;
  authorLabel?: string;
  canEdit: boolean;
  /** Camada compatível com a audiência da aula (playlist de evento). */
  matchesLessonAudience?: boolean;
};

type DraftInput = Omit<CreatePdfAnnotationInput, "pieceFileId">;

function dedupeSectionLeadOptions(
  options: SectionLeadOption[],
): SectionLeadOption[] {
  const seen = new Set<string>();
  const result: SectionLeadOption[] = [];
  for (const option of options) {
    if (seen.has(option.id)) {
      continue;
    }
    seen.add(option.id);
    result.push(option);
  }
  return result;
}

function createDraftAnnotation(
  input: DraftInput,
  userId: string,
): PdfAnnotation {
  const now = new Date().toISOString();
  return {
    id: `draft-${crypto.randomUUID()}`,
    organizationId: "",
    pieceFileId: "",
    pageNumber: input.pageNumber,
    layer: input.layer,
    type: input.type,
    geometry: input.geometry,
    color: input.color,
    authorUserId: userId,
    sectionId: input.sectionId ?? null,
    annotationSetId: input.annotationSetId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

function draftToCreateInput(
  draft: PdfAnnotation,
): DraftInput {
  return {
    pageNumber: draft.pageNumber,
    layer: draft.layer,
    type: draft.type,
    geometry: draft.geometry,
    color: draft.color,
    sectionId: draft.sectionId,
    annotationSetId: draft.annotationSetId,
  };
}

type UseReaderAnnotationLayersOptions = {
  /** Muda quando o arquivo muda: volta à visibilidade padrão. */
  fileKey: string;
  userId: string | null;
  sectionLeadOptions: SectionLeadOption[];
  directedSetOptions: DirectedSetOption[];
  canEditDirectedLayer: boolean;
  directedSetSelectRequest: { id: string; nonce: number } | null;
  directedLayerAutoVisibleSetIds?: readonly string[];
  onActiveDirectedSetChange?: (setId: string | null) => void;
};

/**
 * Camadas de anotação do Planner (pessoal, naipe, conjuntos dirigidos): o que
 * aparece, em qual se está editando e o que cada usuário pode apagar.
 */
export function useReaderAnnotationLayers({
  fileKey,
  userId,
  sectionLeadOptions,
  directedSetOptions,
  canEditDirectedLayer,
  directedSetSelectRequest,
  directedLayerAutoVisibleSetIds,
  onActiveDirectedSetChange,
}: UseReaderAnnotationLayersOptions) {
  const leadOptions = useMemo(
    () => dedupeSectionLeadOptions(sectionLeadOptions),
    [sectionLeadOptions],
  );
  const canEditSectionLayer = leadOptions.length > 0;

  const [activeLayer, setActiveLayer] = useState<AnnotationLayer>("personal");
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    leadOptions[0]?.id ?? null,
  );
  const canShowDirectedLayer =
    canEditDirectedLayer || directedSetOptions.length > 0;
  const editableDirectedSets = useMemo(
    () => directedSetOptions.filter((option) => option.canEdit),
    [directedSetOptions],
  );

  const [activeDirectedSetId, setActiveDirectedSetId] = useState<string | null>(
    editableDirectedSets[0]?.id ?? directedSetOptions[0]?.id ?? null,
  );

  const activeDirectedSet = directedSetOptions.find(
    (option) => option.id === activeDirectedSetId,
  );
  const canEditActiveDirectedSet = Boolean(activeDirectedSet?.canEdit);
  const readOnly =
    !userId ||
    (activeLayer === "section" && (!canEditSectionLayer || !activeSectionId)) ||
    (activeLayer === "directed" &&
      (!canEditActiveDirectedSet || !activeDirectedSetId));
  const directedSetOptionsRef = useRef(directedSetOptions);
  directedSetOptionsRef.current = directedSetOptions;
  const autoVisibleSetIdsRef = useRef(directedLayerAutoVisibleSetIds);
  autoVisibleSetIdsRef.current = directedLayerAutoVisibleSetIds;
  const manualDirectedVisibilityRef = useRef(new Set<string>());
  const [visibleLayers, setVisibleLayers] = useState<DefaultVisibleLayers>(() =>
    buildDefaultVisibleLayers(
      directedSetOptions.map((option) => option.id),
      directedLayerAutoVisibleSetIds ?? [],
    ),
  );

  useEffect(() => {
    manualDirectedVisibilityRef.current = new Set();
    setVisibleLayers(
      buildDefaultVisibleLayers(
        directedSetOptionsRef.current.map((option) => option.id),
        autoVisibleSetIdsRef.current ?? [],
      ),
    );
  }, [fileKey]);

  useEffect(() => {
    const autoVisible = new Set(directedLayerAutoVisibleSetIds ?? []);
    setVisibleLayers((current) => {
      const directed = { ...current.directed };
      let changed = false;
      for (const option of directedSetOptions) {
        if (manualDirectedVisibilityRef.current.has(option.id)) {
          if (directed[option.id] === undefined) {
            directed[option.id] = autoVisible.has(option.id);
            changed = true;
          }
          continue;
        }
        const nextVisible = autoVisible.has(option.id);
        if (directed[option.id] !== nextVisible) {
          directed[option.id] = nextVisible;
          changed = true;
        }
      }
      return changed ? { ...current, directed } : current;
    });
  }, [directedLayerAutoVisibleSetIds, directedSetOptions]);

  useEffect(() => {
    if (leadOptions.length === 0) {
      setActiveSectionId(null);
      setActiveLayer("personal");
      return;
    }
    setActiveSectionId((current) => {
      if (current && leadOptions.some((option) => option.id === current)) {
        return current;
      }
      return leadOptions[0]?.id ?? null;
    });
  }, [leadOptions]);

  useEffect(() => {
    if (directedSetOptions.length === 0) {
      setActiveDirectedSetId(null);
      return;
    }

    setActiveDirectedSetId((current) => {
      if (
        current &&
        directedSetOptions.some((option) => option.id === current)
      ) {
        return current;
      }
      return editableDirectedSets[0]?.id ?? directedSetOptions[0]?.id ?? null;
    });
  }, [directedSetOptions, editableDirectedSets]);

  /** Quem vai editar uma camada precisa ver o que desenha nela. */
  const showEditedLayer = useCallback((editValue: string) => {
    if (editValue.startsWith("directed:")) {
      const id = editValue.slice("directed:".length);
      manualDirectedVisibilityRef.current.add(id);
      setVisibleLayers((current) => ({
        ...current,
        directed: { ...current.directed, [id]: true },
      }));
      return;
    }
    const layer = editValue.startsWith("section:") ? "section" : "personal";
    setVisibleLayers((current) => ({ ...current, [layer]: true }));
  }, []);

  const shownSelectRequestRef = useRef<number | null>(null);
  useEffect(() => {
    if (!directedSetSelectRequest) {
      return;
    }
    const { id, nonce } = directedSetSelectRequest;
    if (!directedSetOptions.some((option) => option.id === id)) {
      return;
    }
    setActiveDirectedSetId(id);
    setActiveLayer("directed");
    // Só uma vez por pedido: depois disso a pessoa pode ocultar a camada.
    if (shownSelectRequestRef.current !== nonce) {
      shownSelectRequestRef.current = nonce;
      showEditedLayer(`directed:${id}`);
    }
  }, [directedSetSelectRequest, directedSetOptions, showEditedLayer]);

  useEffect(() => {
    onActiveDirectedSetChange?.(
      activeLayer === "directed" ? activeDirectedSetId : null,
    );
  }, [activeDirectedSetId, activeLayer, onActiveDirectedSetChange]);

  const layerMenuOptions = useMemo((): LayerVisibilityOption[] => {
    const options: LayerVisibilityOption[] = [];

    if (userId) {
      options.push({
        id: "personal",
        label: "Pessoal",
        visible: visibleLayers.personal,
        canEdit: true,
        editValue: "personal",
      });
    }

    if (canEditSectionLayer) {
      for (const lead of leadOptions) {
        options.push({
          id: "section",
          label: formatSectionLeadLabel(lead),
          visible: visibleLayers.section,
          canEdit: true,
          editValue: `section:${lead.id}`,
        });
      }
    }

    if (canShowDirectedLayer) {
      for (const option of directedSetOptions) {
        options.push({
          id: option.id,
          label: option.label,
          authorLabel: option.authorLabel,
          badge: option.matchesLessonAudience ? "Aula" : undefined,
          visible: visibleLayers.directed[option.id] ?? false,
          canEdit: option.canEdit,
          editValue: option.canEdit ? `directed:${option.id}` : undefined,
        });
      }
    }

    return options;
  }, [
    userId,
    canEditSectionLayer,
    canShowDirectedLayer,
    leadOptions,
    directedSetOptions,
    visibleLayers,
  ]);

  const toggleLayerVisibility = useCallback((id: string) => {
    if (id === "personal") {
      setVisibleLayers((current) => ({
        ...current,
        personal: !current.personal,
      }));
      return;
    }

    if (id === "section") {
      setVisibleLayers((current) => ({
        ...current,
        section: !current.section,
      }));
      return;
    }

    setVisibleLayers((current) => {
      manualDirectedVisibilityRef.current.add(id);
      return {
        ...current,
        directed: {
          ...current.directed,
          [id]: !(current.directed[id] ?? false),
        },
      };
    });
  }, []);

  const hideAllLayers = useCallback(() => {
    for (const option of directedSetOptions) {
      manualDirectedVisibilityRef.current.add(option.id);
    }
    setVisibleLayers((current) => {
      const directed = { ...current.directed };
      for (const id of Object.keys(directed)) {
        directed[id] = false;
      }
      for (const option of directedSetOptions) {
        directed[option.id] = false;
      }
      return { personal: false, section: false, directed };
    });
  }, [directedSetOptions]);

  const editLayerOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [
      { value: "personal", label: "Pessoal" },
    ];

    if (canEditSectionLayer) {
      for (const lead of leadOptions) {
        options.push({
          value: `section:${lead.id}`,
          label: formatSectionLeadLabel(lead),
        });
      }
    }

    if (canEditDirectedLayer) {
      for (const set of editableDirectedSets) {
        options.push({
          value: `directed:${set.id}`,
          label: set.label,
        });
      }
    }

    return options;
  }, [
    canEditSectionLayer,
    canEditDirectedLayer,
    leadOptions,
    editableDirectedSets,
  ]);

  const activeEditLayerValue = useMemo(() => {
    if (activeLayer === "section" && activeSectionId) {
      return `section:${activeSectionId}`;
    }
    if (activeLayer === "directed" && activeDirectedSetId) {
      return `directed:${activeDirectedSetId}`;
    }
    if (editLayerOptions.some((option) => option.value === "personal")) {
      return "personal";
    }
    return editLayerOptions[0]?.value ?? "personal";
  }, [activeLayer, activeSectionId, activeDirectedSetId, editLayerOptions]);

  const handleEditLayerChange = useCallback((value: string) => {
    showEditedLayer(value);
    if (value === "personal") {
      setActiveLayer("personal");
      return;
    }

    if (value.startsWith("section:")) {
      setActiveLayer("section");
      setActiveSectionId(value.slice("section:".length));
      return;
    }

    if (value.startsWith("directed:")) {
      setActiveLayer("directed");
      setActiveDirectedSetId(value.slice("directed:".length));
    }
  }, [showEditedLayer]);

  /** Se a camada em edição deixou de ser editável, volta para a primeira que é. */
  const ensureEditableLayer = useCallback(() => {
    if (
      editLayerOptions.some((option) => option.value === activeEditLayerValue)
    ) {
      return;
    }
    const fallback = editLayerOptions[0]?.value;
    if (fallback) {
      handleEditLayerChange(fallback);
    }
  }, [activeEditLayerValue, editLayerOptions, handleEditLayerChange]);

  const isVisible = useCallback(
    (annotation: PdfAnnotation) =>
      isAnnotationLayerVisible(annotation, visibleLayers),
    [visibleLayers],
  );

  const isInEditFocus = useCallback(
    (annotation: PdfAnnotation) => {
      if (activeLayer === "section" && activeSectionId) {
        return (
          annotation.layer === "section" &&
          annotation.sectionId === activeSectionId
        );
      }
      if (activeLayer === "directed" && activeDirectedSetId) {
        return (
          annotation.layer === "directed" &&
          annotation.annotationSetId === activeDirectedSetId
        );
      }
      return annotation.layer === "personal";
    },
    [activeDirectedSetId, activeLayer, activeSectionId],
  );

  const canErase = useCallback(
    (annotation: PdfAnnotation) => {
      if (!userId) {
        return false;
      }

      if (isDraftAnnotationId(annotation.id)) {
        return true;
      }

      if (annotation.authorUserId !== userId) {
        return false;
      }

      if (annotation.layer === "personal") {
        return true;
      }

      if (annotation.layer === "section") {
        return (
          annotation.sectionId !== null &&
          leadOptions.some((option) => option.id === annotation.sectionId)
        );
      }

      if (annotation.layer === "directed") {
        const setId = annotation.annotationSetId;
        if (!setId) {
          return false;
        }

        const matchingSet = directedSetOptions.find(
          (option) => option.id === setId,
        );
        if (matchingSet?.canEdit) {
          return true;
        }

        if (setId.startsWith("draft-set-")) {
          return directedSetOptions.some((option) => option.canEdit);
        }

        return false;
      }

      return false;
    },
    [userId, leadOptions, directedSetOptions],
  );

  const completeDraft = useCallback(
    (base: ScoreDraftBase): DraftInput => ({
      ...base,
      layer: activeLayer,
      sectionId: activeLayer === "section" ? activeSectionId : null,
      annotationSetId: activeLayer === "directed" ? activeDirectedSetId : null,
    }),
    [activeDirectedSetId, activeLayer, activeSectionId],
  );
  const createDraft = useCallback(
    (input: DraftInput) => createDraftAnnotation(input, userId ?? ""),
    [userId],
  );

  return {
    readOnly,
    isVisible,
    isInEditFocus,
    canErase,
    completeDraft,
    createDraft,
    toCreateInput: draftToCreateInput,
    layerMenuOptions,
    toggleLayerVisibility,
    hideAllLayers,
    activeEditLayerValue,
    changeEditLayer: handleEditLayerChange,
    ensureEditableLayer,
  };
}
