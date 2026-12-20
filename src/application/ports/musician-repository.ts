import type { EnsembleRole, Musician, MusicianInput, MusicianListItem } from '@/domain/ensemble';
import type { MusicianBirthdaySource } from '@/domain/agenda';

export type MusicianSortField = 'name' | 'created_at';
export type MusicianSortDirection = 'asc' | 'desc';

export type ListMusiciansOptions = {
  query?: string;
  sortBy?: MusicianSortField;
  sortDirection?: MusicianSortDirection;
  groupId?: string;
  sectionId?: string;
  partId?: string;
  ensembleRole?: EnsembleRole;
  limit?: number;
  offset?: number;
};

export type PaginatedMusicians = {
  items: MusicianListItem[];
  totalCount: number;
  hasMore: boolean;
};

export type MusicianName = {
  id: string;
  fullName: string;
  userId: string | null;
};

export type MusicianRepository = {
  listForOrg(organizationId: string, options?: ListMusiciansOptions): Promise<PaginatedMusicians>;
  listBirthdaysForOrg(
    organizationId: string,
    options?: { groupId?: string },
  ): Promise<MusicianBirthdaySource[]>;
  listNamesForOrg(organizationId: string): Promise<MusicianName[]>;
  getById(organizationId: string, musicianId: string): Promise<Musician | null>;
  getByUserId(
    organizationId: string,
    userId: string,
    options?: { failOnError?: boolean },
  ): Promise<Musician | null>;
  create(organizationId: string, input: MusicianInput): Promise<Musician>;
  update(organizationId: string, musicianId: string, input: MusicianInput): Promise<Musician>;
  merge(organizationId: string, sourceId: string, targetId: string): Promise<void>;
  delete(organizationId: string, musicianId: string): Promise<void>;
  ensureClaimToken(musicianId: string): Promise<string>;
};
