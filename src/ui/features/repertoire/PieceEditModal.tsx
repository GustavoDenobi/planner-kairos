import { useEffect, useState } from 'react';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import {
  pieceFileOrganizationDescription,
  pieceFileOrganizationLabel,
} from '@/domain/repertoire';
import type {
  PieceCategory,
  PieceDetail,
  PieceFileAccessScope,
  PieceFileOrganization,
  PiecePartLink,
  PieceTheme,
} from '@/domain/repertoire';
import type { AudienceGroupOption, AudienceMusicianOption } from '@/ui/features/audience';
import { AudienceFields } from '@/ui/features/audience';
import { Modal } from '@/ui/components/Modal';
import { ConfirmModal } from '@/ui/components/ConfirmModal';
import { Tabs } from '@/ui/components/Tabs';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { IconTrash } from '@/ui/components/icons';
import {
  PieceFileAccessOverrideForm,
  toPieceAccessSettingsInput,
} from '@/ui/features/repertoire/PieceAccessSettingsFields';
import { PieceAliasesField } from '@/ui/features/repertoire/PieceAliasesField';
import { PiecePartLinksField } from '@/ui/features/repertoire/PiecePartLinksField';
import { PieceDetailsSuggestionPanel } from '@/ui/features/repertoire/PieceDetailsSuggestionPanel';
import type { AiSuggestionError } from '@/application/ports';
import { applyPieceDetailsChanges } from '@/domain/repertoire';
import type { SuggestedPieceDetails } from '@/domain/repertoire';
import type { Result } from '@/domain/shared';
import type { PartLinkSelection } from '@/ui/features/repertoire/PieceFileUploadEntries';

export type PieceInfoInput = {
  title: string;
  categoryId: string;
  composer: string | null;
  description: string | null;
  notes: string | null;
  aliases: string[];
  themeIds: string[];
  fileOrganization: PieceFileOrganization;
};

export type PieceAccessInput = {
  groupIds: string[];
  musicianIds: string[];
  partLinks: PiecePartLink[];
  fileAccessScope: PieceFileAccessScope | null;
  allowFileDownload: boolean | null;
  audioAccessScope: PieceFileAccessScope | null;
  audioAllowDownload: boolean | null;
  gradualReleaseEnabled: boolean;
  gradualReleaseHideLocked: boolean;
};

type InfoForm = {
  title: string;
  composer: string;
  aliases: string[];
  categoryId: string;
  fileOrganization: PieceFileOrganization;
  description: string;
  notes: string;
  themeIds: string[];
};

type AccessForm = {
  groupIds: string[];
  musicianIds: string[];
  partLinks: PartLinkSelection[];
  inheritScoreRules: boolean;
  fileAccessScope: PieceFileAccessScope | null;
  allowFileDownload: boolean | null;
  inheritAudioRules: boolean;
  audioAccessScope: PieceFileAccessScope | null;
  audioAllowDownload: boolean | null;
  gradualReleaseEnabled: boolean;
  gradualReleaseHideLocked: boolean;
};

type TabId = 'informacoes' | 'acesso';

type PieceEditModalProps = {
  open: boolean;
  piece: PieceDetail;
  categories: PieceCategory[];
  themes: PieceTheme[];
  parts: PartWithDivisions[];
  groups: AudienceGroupOption[];
  musicians: AudienceMusicianOption[];
  onClose: () => void;
  /** Devolvem a mensagem de erro, ou null quando salvou. */
  onSaveInfo: (input: PieceInfoInput) => Promise<string | null>;
  onSaveAccess: (input: PieceAccessInput) => Promise<string | null>;
  onArchive: () => Promise<string | null>;
  /** Ficha sugerida pela IA a partir de um PDF da obra (omitido = sem o recurso). */
  onSuggestDetails?: (fileId: string) => Promise<Result<SuggestedPieceDetails, AiSuggestionError>>;
};

function infoFromPiece(piece: PieceDetail): InfoForm {
  return {
    title: piece.title,
    composer: piece.composer ?? '',
    aliases: piece.aliases,
    categoryId: piece.categoryId,
    fileOrganization: piece.fileOrganization,
    description: piece.description ?? '',
    notes: piece.notes ?? '',
    themeIds: piece.themes.map((theme) => theme.id),
  };
}

function accessFromPiece(piece: PieceDetail): AccessForm {
  return {
    groupIds: piece.groups.map((group) => group.id),
    musicianIds: piece.musicians.map((musician) => musician.id),
    partLinks: piece.partLinks.map((link) => ({
      partId: link.partId,
      partDivisionId: link.partDivisionId,
    })),
    inheritScoreRules: piece.fileAccessScope === null && piece.allowFileDownload === null,
    fileAccessScope: piece.fileAccessScope,
    allowFileDownload: piece.allowFileDownload,
    inheritAudioRules: piece.audioAccessScope === null && piece.audioAllowDownload === null,
    audioAccessScope: piece.audioAccessScope,
    audioAllowDownload: piece.audioAllowDownload,
    gradualReleaseEnabled: piece.gradualRelease.enabled,
    gradualReleaseHideLocked: piece.gradualRelease.hideLocked,
  };
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

function partLinkKeys(links: PartLinkSelection[]): string[] {
  return links.map((link) => `${link.partId}:${link.partDivisionId ?? 'all'}`);
}

function sameInfo(a: InfoForm, b: InfoForm): boolean {
  return (
    a.title === b.title &&
    a.composer === b.composer &&
    a.categoryId === b.categoryId &&
    a.fileOrganization === b.fileOrganization &&
    a.description === b.description &&
    a.notes === b.notes &&
    a.aliases.length === b.aliases.length &&
    a.aliases.every((alias, index) => alias === b.aliases[index]) &&
    sameSet(a.themeIds, b.themeIds)
  );
}

function sameAccess(a: AccessForm, b: AccessForm): boolean {
  return (
    sameSet(a.groupIds, b.groupIds) &&
    sameSet(a.musicianIds, b.musicianIds) &&
    sameSet(partLinkKeys(a.partLinks), partLinkKeys(b.partLinks)) &&
    a.inheritScoreRules === b.inheritScoreRules &&
    a.fileAccessScope === b.fileAccessScope &&
    a.allowFileDownload === b.allowFileDownload &&
    a.inheritAudioRules === b.inheritAudioRules &&
    a.audioAccessScope === b.audioAccessScope &&
    a.audioAllowDownload === b.audioAllowDownload &&
    a.gradualReleaseEnabled === b.gradualReleaseEnabled &&
    a.gradualReleaseHideLocked === b.gradualReleaseHideLocked
  );
}

const inputClass = 'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm';

export function PieceEditModal({
  open,
  piece,
  categories,
  themes,
  parts,
  groups,
  musicians,
  onClose,
  onSaveInfo,
  onSaveAccess,
  onArchive,
  onSuggestDetails,
}: PieceEditModalProps) {
  const scoreFiles = piece.files.filter(
    (file) => file.kind === 'score' && file.mimeType === 'application/pdf',
  );
  const [activeTab, setActiveTab] = useState<TabId>('informacoes');
  const [info, setInfo] = useState<InfoForm>(() => infoFromPiece(piece));
  const [infoBaseline, setInfoBaseline] = useState<InfoForm>(() => infoFromPiece(piece));
  const [access, setAccess] = useState<AccessForm>(() => accessFromPiece(piece));
  const [accessBaseline, setAccessBaseline] = useState<AccessForm>(() => accessFromPiece(piece));
  const [isSaving, setIsSaving] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmptyAudience, setConfirmEmptyAudience] = useState(false);
  const busy = isSaving || isArchiving;

  // Reinicia o formulário só ao abrir: a obra pode mudar durante um salvamento parcial
  // e isso não deve apagar o que o usuário ainda não salvou.
  useEffect(() => {
    if (!open) {
      return;
    }
    const nextInfo = infoFromPiece(piece);
    const nextAccess = accessFromPiece(piece);
    setInfo(nextInfo);
    setInfoBaseline(nextInfo);
    setAccess(nextAccess);
    setAccessBaseline(nextAccess);
    setActiveTab('informacoes');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function patchInfo(patch: Partial<InfoForm>) {
    setInfo((current) => ({ ...current, ...patch }));
  }

  function patchAccess(patch: Partial<AccessForm>) {
    setAccess((current) => ({ ...current, ...patch }));
  }

  function toggleTheme(themeId: string) {
    setInfo((current) => ({
      ...current,
      themeIds: current.themeIds.includes(themeId)
        ? current.themeIds.filter((id) => id !== themeId)
        : [...current.themeIds, themeId],
    }));
  }

  function close() {
    if (!busy) {
      onClose();
    }
  }

  async function submit() {
    if (!info.title.trim()) {
      setActiveTab('informacoes');
      setError('Informe o título da obra.');
      return;
    }
    const accessChanged = !sameAccess(access, accessBaseline);
    if (accessChanged && access.groupIds.length === 0 && access.musicianIds.length === 0) {
      setConfirmEmptyAudience(true);
      return;
    }
    await performSave();
  }

  async function performSave() {
    const infoChanged = !sameInfo(info, infoBaseline);
    const accessChanged = !sameAccess(access, accessBaseline);
    if (!infoChanged && !accessChanged) {
      onClose();
      return;
    }

    setError(null);
    setIsSaving(true);

    if (infoChanged) {
      const infoError = await onSaveInfo({
        title: info.title,
        categoryId: info.categoryId,
        composer: info.composer || null,
        description: info.description || null,
        notes: info.notes || null,
        aliases: info.aliases,
        themeIds: info.themeIds,
        fileOrganization: info.fileOrganization,
      });
      if (infoError) {
        setIsSaving(false);
        setActiveTab('informacoes');
        setError(infoError);
        return;
      }
      setInfoBaseline(info);
    }

    if (accessChanged) {
      const settings = toPieceAccessSettingsInput(
        access.inheritScoreRules,
        access.fileAccessScope,
        access.allowFileDownload,
        access.inheritAudioRules,
        access.audioAccessScope,
        access.audioAllowDownload,
      );
      const accessError = await onSaveAccess({
        groupIds: access.groupIds,
        musicianIds: access.musicianIds,
        partLinks: access.partLinks,
        ...settings,
        gradualReleaseEnabled: access.gradualReleaseEnabled,
        gradualReleaseHideLocked: access.gradualReleaseHideLocked,
      });
      if (accessError) {
        setIsSaving(false);
        setActiveTab('acesso');
        setError(accessError);
        return;
      }
      setAccessBaseline(access);
    }

    setIsSaving(false);
    onClose();
  }

  async function archive() {
    setError(null);
    setIsArchiving(true);
    const archiveError = await onArchive();
    setIsArchiving(false);
    if (archiveError) {
      setError(archiveError);
    }
  }

  const infoTab = (
    <div className="space-y-4 px-1">
      {onSuggestDetails && (
        <PieceDetailsSuggestionPanel
          scoreFiles={scoreFiles}
          current={info}
          categories={categories}
          themes={themes}
          disabled={busy}
          onSuggest={onSuggestDetails}
          onApply={(changes) => setInfo((form) => ({ ...form, ...applyPieceDetailsChanges(form, changes) }))}
        />
      )}
      <label className="block space-y-1">
        <span className="text-sm font-medium text-text">Título</span>
        <input
          value={info.title}
          onChange={(event) => patchInfo({ title: event.target.value })}
          required
          disabled={busy}
          className={inputClass}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-text">Compositor</span>
        <input
          value={info.composer}
          onChange={(event) => patchInfo({ composer: event.target.value })}
          disabled={busy}
          className={inputClass}
        />
      </label>
      <PieceAliasesField value={info.aliases} onChange={(aliases) => patchInfo({ aliases })} />
      <label className="block space-y-1">
        <span className="text-sm font-medium text-text">Categoria</span>
        <select
          value={info.categoryId}
          onChange={(event) => patchInfo({ categoryId: event.target.value })}
          disabled={busy}
          className={inputClass}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="flex items-center gap-1.5 text-sm font-medium text-text">
          Organização dos arquivos
          <FieldHelp label="Organização dos arquivos">
            <ul className="space-y-1">
              {(['single', 'distributed', 'sequential'] as const).map((mode) => (
                <li key={mode}>
                  <span className="font-medium">{pieceFileOrganizationLabel(mode)}:</span>{' '}
                  {pieceFileOrganizationDescription(mode)}
                </li>
              ))}
            </ul>
          </FieldHelp>
        </span>
        <select
          value={info.fileOrganization}
          onChange={(event) =>
            patchInfo({ fileOrganization: event.target.value as PieceFileOrganization })
          }
          disabled={busy}
          className={inputClass}
        >
          <option value="distributed">{pieceFileOrganizationLabel('distributed')}</option>
          <option value="sequential">{pieceFileOrganizationLabel('sequential')}</option>
          <option value="single">{pieceFileOrganizationLabel('single')}</option>
        </select>
      </label>
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <label htmlFor="piece-description" className="text-sm font-medium text-text">
            Descrição
          </label>
          <FieldHelp label="Descrição">
            Sobre a obra em si: contexto, estilo, caráter, curiosidades. É o mesmo texto em
            qualquer grupo que toque a peça. Os músicos veem no leitor.
          </FieldHelp>
        </div>
        <textarea
          id="piece-description"
          value={info.description}
          onChange={(event) => patchInfo({ description: event.target.value })}
          rows={3}
          disabled={busy}
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <label htmlFor="piece-notes" className="text-sm font-medium text-text">
            Notas
          </label>
          <FieldHelp label="Notas">
            Combinados do grupo sobre esta obra: cortes, repetições, quem faz o solo,
            andamento. Os músicos também veem no leitor.
          </FieldHelp>
        </div>
        <textarea
          id="piece-notes"
          value={info.notes}
          onChange={(event) => patchInfo({ notes: event.target.value })}
          rows={2}
          disabled={busy}
          className={inputClass}
        />
      </div>
      {themes.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text">Temas</legend>
          <div className="flex flex-wrap gap-2">
            {themes.map((theme) => {
              const checked = info.themeIds.includes(theme.id);
              return (
                <label
                  key={theme.id}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs ${
                    checked
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => toggleTheme(theme.id)}
                    disabled={busy}
                  />
                  {theme.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );

  const accessTab = (
    <div className="space-y-6 px-1">
      <AudienceFields
        title="Visível para"
        variant="field"
        help="Grupos e músicos que veem esta obra no repertório. Sem ninguém incluído, só administradores veem a obra."
        groups={groups}
        musicians={musicians}
        selectedGroupIds={access.groupIds}
        selectedMusicianIds={access.musicianIds}
        onGroupIdsChange={(groupIds) => patchAccess({ groupIds })}
        onMusicianIdsChange={(musicianIds) => patchAccess({ musicianIds })}
        disabled={busy}
      />

      <fieldset className="space-y-2">
        <legend className="flex items-center gap-1.5 text-sm font-medium text-text">
          Liberação gradual de lições
          <FieldHelp label="Liberação gradual de lições">
            <p>As lições seguem a ordem das partituras da obra:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>
                Partitura sem sumário: a partitura inteira é uma lição (como cada arquivo de uma
                obra com lições sequenciais).
              </li>
              <li>Partitura com sumário: cada entrada do sumário é uma lição.</li>
            </ul>
            <p className="mt-1">Quem pode abrir cada lição é definido na aba Liberações da obra.</p>
          </FieldHelp>
        </legend>
        <label className="flex items-start gap-2 text-sm text-text">
          <input
            type="checkbox"
            checked={access.gradualReleaseEnabled}
            onChange={(event) => patchAccess({ gradualReleaseEnabled: event.target.checked })}
            disabled={busy}
            className="mt-0.5 rounded border-border text-primary focus:ring-primary"
          />
          <span>O aluno só abre as lições liberadas pelo professor</span>
        </label>
        {access.gradualReleaseEnabled && (
          <label className="flex items-start gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={access.gradualReleaseHideLocked}
              onChange={(event) =>
                patchAccess({ gradualReleaseHideLocked: event.target.checked })
              }
              disabled={busy}
              className="mt-0.5 rounded border-border text-primary focus:ring-primary"
            />
            <span className="flex items-center gap-1.5">
              Esconder do aluno as partituras ainda não liberadas
              <FieldHelp label="Esconder partituras não liberadas">
                <p>
                  Sem esta opção, o aluno vê na lista de arquivos as próximas partituras com
                  cadeado. Com ela, cada partitura só aparece quando ao menos uma lição dela for
                  liberada.
                </p>
              </FieldHelp>
            </span>
          </label>
        )}
      </fieldset>

      <PiecePartLinksField
        parts={parts}
        links={access.partLinks}
        fileOrganization={info.fileOrganization}
        disabled={busy}
        onChange={(partLinks) => patchAccess({ partLinks })}
      />

      <PieceFileAccessOverrideForm
        inheritScoreRules={access.inheritScoreRules}
        fileAccessScope={access.fileAccessScope}
        allowFileDownload={access.allowFileDownload}
        inheritAudioRules={access.inheritAudioRules}
        audioAccessScope={access.audioAccessScope}
        audioAllowDownload={access.audioAllowDownload}
        onInheritScoreRulesChange={(inheritScoreRules) => patchAccess({ inheritScoreRules })}
        onFileAccessScopeChange={(fileAccessScope) => patchAccess({ fileAccessScope })}
        onAllowFileDownloadChange={(allowFileDownload) => patchAccess({ allowFileDownload })}
        onInheritAudioRulesChange={(inheritAudioRules) => patchAccess({ inheritAudioRules })}
        onAudioAccessScopeChange={(audioAccessScope) => patchAccess({ audioAccessScope })}
        onAudioAllowDownloadChange={(audioAllowDownload) => patchAccess({ audioAllowDownload })}
        disabled={busy}
      />
    </div>
  );

  return (
    <>
      <Modal open={open} onClose={close} title="Editar obra" size="lg">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Tabs
            activeTab={activeTab}
            onTabChange={(tabId) => setActiveTab(tabId as TabId)}
            tabs={[
              { id: 'informacoes', label: 'Informações', content: infoTab },
              { id: 'acesso', label: 'Acesso', content: accessTab },
            ]}
          />

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => void archive()}
              disabled={busy}
              className="inline-flex items-center gap-1 text-sm text-red-600 hover:underline disabled:opacity-60"
            >
              <IconTrash className="h-4 w-4" />
              {isArchiving ? 'Arquivando…' : 'Arquivar obra'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {isSaving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmEmptyAudience}
        title="Obra sem visibilidade"
        message="Sem grupos ou músicos vinculados, apenas administradores verão esta obra. Deseja continuar?"
        confirmLabel="Salvar mesmo assim"
        onClose={() => setConfirmEmptyAudience(false)}
        onConfirm={() => {
          setConfirmEmptyAudience(false);
          void performSave();
        }}
        isConfirming={isSaving}
      />
    </>
  );
}
