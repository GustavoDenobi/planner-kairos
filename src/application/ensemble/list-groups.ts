import type { GroupRepository, ListGroupsOptions } from '@/application/ports/group-repository';
import { Result } from '@/domain/shared';

export async function listGroups(
  groupRepo: GroupRepository,
  organizationId: string,
  options?: ListGroupsOptions,
) {
  try {
    return Result.ok(await groupRepo.listForOrg(organizationId, options));
  } catch {
    return Result.fail('load_failed' as const);
  }
}
