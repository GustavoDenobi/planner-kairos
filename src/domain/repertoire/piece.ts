import type { GroupKind } from '@/domain/ensemble';
import type { PieceFileOrganization } from './piece-file-organization';
import type { PieceCategory } from './piece-category';
import type { PieceFilePartLink, PieceFileWithLinks } from './piece-file';
import type { PieceTheme } from './piece-theme';
import type { GradualReleaseSettings } from './lesson-release';

export type PieceFileAccessScope = 'own_parts' | 'all_files';

export type PieceAudienceGroup = {
  id: string;
  name: string;
  kind: GroupKind;
};

export type PieceAudienceMusician = {
  id: string;
  fullName: string;
  userId: string | null;
};

export type Piece = {
  id: string;
  organizationId: string;
  title: string;
  categoryId: string;
  composer: string | null;
  description: string | null;
  notes: string | null;
  aliases: string[];
  fileOrganization: PieceFileOrganization;
  deletedAt: string | null;
};

export type PieceInput = {
  title: string;
  categoryId: string;
  composer?: string | null;
  description?: string | null;
  notes?: string | null;
  aliases?: string[];
  fileOrganization?: PieceFileOrganization;
  themeIds?: string[];
};

export type PieceListItem = {
  id: string;
  title: string;
  composer: string | null;
  aliases: string[];
  fileOrganization: PieceFileOrganization;
  category: Pick<PieceCategory, 'id' | 'name' | 'slug' | 'color'>;
  themeIds: string[];
  createdAt: string;
  performancesThisYear: number;
  /** Partes (ou divisões) a que a obra está vinculada, já com nome. */
  partLabels?: string[];
};

export type PieceFileAccessSettingsInput = {
  fileAccessScope: PieceFileAccessScope | null;
  allowFileDownload: boolean | null;
  audioAccessScope: PieceFileAccessScope | null;
  audioAllowDownload: boolean | null;
};

export type PiecePartLink = PieceFilePartLink;

export type PieceAccessInput = PieceFileAccessSettingsInput & {
  groupIds?: string[];
  musicianIds?: string[];
  partLinks?: PiecePartLink[];
};

export type PieceDetail = Piece & {
  category: PieceCategory;
  themes: PieceTheme[];
  files: PieceFileWithLinks[];
  fileAccessScope: PieceFileAccessScope | null;
  allowFileDownload: boolean | null;
  audioAccessScope: PieceFileAccessScope | null;
  audioAllowDownload: boolean | null;
  groups: PieceAudienceGroup[];
  musicians: PieceAudienceMusician[];
  partLinks: PiecePartLink[];
  /** Liberação gradual de lições (métodos). */
  gradualRelease: GradualReleaseSettings;
};
