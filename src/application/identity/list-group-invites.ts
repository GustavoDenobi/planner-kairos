import type { GroupInviteRepository } from '@/application/ports';
import { Result } from '@/domain/shared';

export async function listGroupInvites(
  inviteRepo: GroupInviteRepository,
  organizationId: string,
) {
  try {
    return Result.ok(await inviteRepo.listForOrg(organizationId));
  } catch {
    return Result.fail('load_failed');
  }
}
