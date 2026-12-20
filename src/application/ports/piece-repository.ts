import type { PieceDetail, PieceInput, PieceListItem, PieceListSort } from '@/domain/repertoire';

export type SearchPiecesOptions = {
  query?: string;
  categoryId?: string;
  themeIds?: string[];
  groupId?: string;
  unlinkedOnly?: boolean;
  accessibleForPartId?: string;
  sort?: PieceListSort;
};

export type PieceRepository = {
  search(organizationId: string, options?: SearchPiecesOptions): Promise<PieceListItem[]>;
  /** Com `failOnError`, falha de rede lança erro em vez de parecer obra inexistente. */
  getById(
    organizationId: string,
    pieceId: string,
    options?: { failOnError?: boolean },
  ): Promise<PieceDetail | null>;
  create(organizationId: string, input: PieceInput): Promise<PieceDetail>;
  update(organizationId: string, pieceId: string, input: PieceInput): Promise<PieceDetail>;
  softDelete(organizationId: string, pieceId: string): Promise<void>;
  setThemeLinks(organizationId: string, pieceId: string, themeIds: string[]): Promise<void>;
};
