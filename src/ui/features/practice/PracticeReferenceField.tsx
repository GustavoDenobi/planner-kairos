import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PracticeTaskLocationInput,
  PracticeTaskReferenceInput,
} from "@/domain/practice";
import type {
  PieceDetail,
  PieceFileTocEntry,
  PieceListItem,
} from "@/domain/repertoire";
import { useRepertoire } from "@/ui/app/AppServicesContext";
import { IconPlus, IconX } from "@kairos/ui/icons";
import { EventProgramPiecePicker } from "@/ui/features/agenda/EventProgramPiecePicker";
import {
  EMPTY_MEASURE_RANGE_DRAFT,
  measureRangeFromDraft,
} from "@/ui/features/repertoire/MeasureRangeFields";
import {
  ScoreExcerptScopeFields,
  type ScoreExcerptScopeDraft,
} from "@/ui/features/repertoire/ScoreExcerptScopeFields";

type PracticeReferenceFieldProps = {
  organizationId: string;
  value: PracticeTaskReferenceInput;
  onChange: (value: PracticeTaskReferenceInput) => void;
  onPieceChange?: (piece: PieceDetail | null) => void;
  disabled?: boolean;
};

const fieldClass =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text disabled:opacity-60";

const linkButtonClass =
  "inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-50";

function locationToDraft(location: PracticeTaskLocationInput | null): ScoreExcerptScopeDraft {
  const empty: ScoreExcerptScopeDraft = {
    scope: "full",
    pieceFileTocEntryId: "",
    ...EMPTY_MEASURE_RANGE_DRAFT,
    navigationShortcutId: "",
    label: "",
  };
  if (!location || location.kind === "whole_file") {
    return empty;
  }
  if (location.measures) {
    const { start, end } = location.measures;
    return {
      ...empty,
      scope: "measures",
      pieceFileTocEntryId: location.kind === "toc" ? location.tocEntryId : "",
      startMeasure: String(start),
      endMeasure: end !== null ? String(end) : "",
      startPage: location.page ? String(location.page) : "",
      endPage: location.kind === "point" && location.endPage ? String(location.endPage) : "",
    };
  }
  if (location.kind === "toc") {
    return { ...empty, scope: "toc", pieceFileTocEntryId: location.tocEntryId };
  }
  return {
    ...empty,
    scope: "pages",
    startPage: String(location.page),
    endPage: location.endPage != null ? String(location.endPage) : "",
  };
}

function draftToLocation(draft: ScoreExcerptScopeDraft): PracticeTaskLocationInput {
  if (draft.scope === "toc" && draft.pieceFileTocEntryId) {
    return { kind: "toc", tocEntryId: draft.pieceFileTocEntryId };
  }
  if (draft.scope === "measures") {
    // Sem página, os compassos ainda não valem: a tarefa não salva assim.
    const measures = measureRangeFromDraft(draft) ?? { start: -1, end: null };
    const page = Number(draft.startPage) || 0;
    return draft.pieceFileTocEntryId
      ? { kind: "toc", tocEntryId: draft.pieceFileTocEntryId, measures, page }
      : { kind: "point", page, endPage: Number(draft.endPage) || null, measures };
  }
  if (draft.scope === "pages") {
    const page = Math.max(1, Math.floor(Number(draft.startPage) || 1));
    const end = Math.floor(Number(draft.endPage));
    return { kind: "point", page, endPage: Number.isFinite(end) && end >= page ? end : null };
  }
  return { kind: "whole_file" };
}

export function PracticeReferenceField({
  organizationId,
  value,
  onChange,
  onPieceChange,
  disabled = false,
}: PracticeReferenceFieldProps) {
  const repertoire = useRepertoire();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<PieceListItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [piece, setPiece] = useState<PieceDetail | null>(null);
  const [tocEntries, setTocEntries] = useState<PieceFileTocEntry[]>([]);

  const pieceId = value.kind === "none" ? null : value.pieceId;
  const fileId = value.kind === "file" ? value.pieceFileId : null;

  useEffect(() => {
    if (!pieceId) {
      setPiece(null);
      return;
    }
    let cancelled = false;
    void repertoire.getPiece(organizationId, pieceId).then((result) => {
      if (!cancelled) {
        setPiece(result.ok ? result.value : null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [organizationId, pieceId, repertoire]);

  useEffect(() => {
    onPieceChange?.(piece);
  }, [onPieceChange, piece]);

  useEffect(() => {
    if (!fileId) {
      setTocEntries([]);
      return;
    }
    let cancelled = false;
    void repertoire
      .listPieceFileTocEntries(organizationId, fileId)
      .then((result) => {
        if (!cancelled) {
          const entries = result.ok ? result.value : [];
          setTocEntries([...entries].sort((a, b) => a.sortOrder - b.sortOrder));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fileId, organizationId, repertoire]);

  const searchPieces = useCallback(
    async (query: string) => {
      setIsSearching(true);
      const result = await repertoire.searchPieces(organizationId, {
        query: query || undefined,
      });
      setSearchResults(result.ok ? result.value : []);
      setSearchFailed(!result.ok);
      setIsSearching(false);
    },
    [organizationId, repertoire],
  );

  const scoreFiles = (piece?.files ?? [])
    .filter((file) => file.kind === "score")
    .sort((a, b) => a.sortOrder - b.sortOrder);

  // Com uma única partitura na obra, ela já vem escolhida.
  const onlyScoreId = scoreFiles.length === 1 ? scoreFiles[0].id : null;
  useEffect(() => {
    if (value.kind === "piece" && onlyScoreId && piece?.id === value.pieceId) {
      onChange({
        kind: "file",
        pieceId: value.pieceId,
        pieceFileId: onlyScoreId,
        location: { kind: "whole_file" },
      });
    }
  }, [onChange, onlyScoreId, piece, value]);

  function selectFile(nextFileId: string) {
    if (!pieceId) {
      return;
    }
    if (!nextFileId) {
      onChange({ kind: "piece", pieceId });
      return;
    }
    onChange({
      kind: "file",
      pieceId,
      pieceFileId: nextFileId,
      location: { kind: "whole_file" },
    });
  }

  // Rascunho dos campos do trecho (como no editor da programação do evento).
  // Os campos de página podem ficar vazios enquanto o professor digita.
  const [scopeDraft, setScopeDraft] = useState<ScoreExcerptScopeDraft>(() =>
    locationToDraft(value.kind === "file" ? value.location : null),
  );
  const draftFileId = useRef(fileId);
  useEffect(() => {
    if (draftFileId.current !== fileId) {
      draftFileId.current = fileId;
      setScopeDraft(locationToDraft(value.kind === "file" ? value.location : null));
    }
  }, [fileId, value]);

  function changeScope(patch: Partial<ScoreExcerptScopeDraft>) {
    if (value.kind !== "file") {
      return;
    }
    const next = { ...scopeDraft, ...patch };
    setScopeDraft(next);
    onChange({ ...value, location: draftToLocation(next) });
  }


  if (value.kind === "none") {
    return (
      <>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          disabled={disabled}
          className={linkButtonClass}
        >
          <IconPlus className="h-4 w-4" />
          Vincular a uma obra
        </button>
        <EventProgramPiecePicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          pieces={searchResults}
          onSearch={(query) => void searchPieces(query)}
          isSearching={isSearching}
          searchFailed={searchFailed}
          onSelect={(selectedPieceId) =>
            onChange({ kind: "piece", pieceId: selectedPieceId })
          }
        />
      </>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-bg p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted">Obra</p>
          <p className="truncate text-sm font-medium text-text">
            {piece?.title ?? "Carregando…"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ kind: "none" })}
          disabled={disabled}
          aria-label="Remover obra"
          className="rounded-lg p-1 text-muted hover:bg-surface hover:text-text"
        >
          <IconX className="h-4 w-4" />
        </button>
      </div>

      {scoreFiles.length > 0 ? (
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Partitura</span>
          <select
            value={fileId ?? ""}
            onChange={(event) => selectFile(event.target.value)}
            disabled={disabled}
            className={fieldClass}
          >
            <option value="" disabled>
              Escolha a partitura
            </option>
            {scoreFiles.map((file) => (
              <option key={file.id} value={file.id}>
                {file.title}
              </option>
            ))}
          </select>
        </label>
      ) : piece ? (
        <p className="text-xs text-muted">
          Esta obra não tem partituras cadastradas. Escolha outra obra, envie a
          partitura na página da obra ou remova a obra da tarefa.
        </p>
      ) : null}

      {value.kind === "file" ? (
        <ScoreExcerptScopeFields
          organizationId={organizationId}
          pieceFileId={value.pieceFileId}
          draft={scopeDraft}
          shortcuts={[]}
          tocEntries={tocEntries}
          onChange={changeScope}
        />
      ) : null}
    </div>
  );
}
