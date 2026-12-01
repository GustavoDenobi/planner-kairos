export type GroupInvite = {
  id: string;
  organizationId: string;
  groupId: string;
  expiresAt: Date;
  maxUses: number;
  revokedAt: Date | null;
  redeemedAt: Date | null;
  redeemedByUserId: string | null;
  createdByUserId: string | null;
};

import type { OrganizationRules } from './legal-documents';

export type GroupInvitePreview = {
  inviteId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  organizationImageStorageKey: string | null;
  groupId: string;
  groupName: string;
  expiresAt: Date;
  organizationRules: OrganizationRules | null;
};

export type GroupInviteRedeemedMusician = {
  id: string;
  fullName: string;
  email: string | null;
  createdAt: Date;
};

export type GroupInviteListItem = {
  id: string;
  groupId: string;
  groupName: string;
  token: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  redeemedAt: Date | null;
  createdAt: Date;
  maxUses: number;
  useCount: number;
  redeemedMusicians: GroupInviteRedeemedMusician[];
};
