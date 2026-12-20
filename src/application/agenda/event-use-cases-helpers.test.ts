import { describe, expect, it, vi } from 'vitest';
import type { AssignmentRepository } from '@/application/ports/assignment-repository';
import type { MembershipRepository } from '@/application/ports/membership-repository';
import type { MusicianRepository } from '@/application/ports/musician-repository';
import type { OrganizationRepository } from '@/application/ports/organization-repository';
import {
  invalidateWriterContextCache,
  loadWriterContext,
} from '@/application/agenda/event-use-cases-helpers';

function repos(options: { isMember?: boolean } = {}) {
  const isMember = options.isMember ?? true;
  const membershipRepo = {
    getByUserAndOrg: vi.fn(async () =>
      isMember ? { organizationId: 'org-1', userId: 'user-1', accessRole: 'member' } : null,
    ),
  } as unknown as MembershipRepository;
  const orgRepo = {
    isPlatformAdmin: vi.fn(async () => false),
  } as unknown as OrganizationRepository;
  const musicianRepo = {
    getByUserId: vi.fn(async () => ({ id: 'musician-1' })),
  } as unknown as MusicianRepository;
  const assignmentRepo = {
    listForMusician: vi.fn(async () => [{ groupId: 'group-1', ensembleRole: 'member' }]),
    listForGroups: vi.fn(async () => []),
  } as unknown as AssignmentRepository;
  return { membershipRepo, orgRepo, musicianRepo, assignmentRepo };
}

function load(r: ReturnType<typeof repos>, userId = 'user-1') {
  return loadWriterContext(
    r.membershipRepo,
    r.musicianRepo,
    r.assignmentRepo,
    r.orgRepo,
    'org-1',
    userId,
  );
}

describe('loadWriterContext cache', () => {
  it('reuses the context for the same org and user', async () => {
    const r = repos();
    const [first, second] = await Promise.all([load(r), load(r)]);
    const third = await load(r);

    expect(first.ok && first.value.memberGroupIds).toEqual(['group-1']);
    expect(third).toBe(first);
    expect(second).toBe(first);
    expect(r.assignmentRepo.listForMusician).toHaveBeenCalledTimes(1);
  });

  it('loads again for another user', async () => {
    const r = repos();
    await load(r, 'user-1');
    await load(r, 'user-2');
    expect(r.membershipRepo.getByUserAndOrg).toHaveBeenCalledTimes(2);
  });

  it('loads again after invalidation', async () => {
    const r = repos();
    await load(r);
    invalidateWriterContextCache();
    await load(r);
    expect(r.assignmentRepo.listForMusician).toHaveBeenCalledTimes(2);
  });

  it('does not keep a not_a_member result', async () => {
    const r = repos({ isMember: false });
    const first = await load(r);
    await load(r);
    expect(first.ok).toBe(false);
    expect(r.membershipRepo.getByUserAndOrg).toHaveBeenCalledTimes(2);
  });

  it('reports a network failure as such and tries again next time', async () => {
    const r = repos();
    vi.mocked(r.assignmentRepo.listForMusician).mockRejectedValueOnce(new Error('offline'));
    expect(await load(r)).toEqual({ ok: false, error: 'load_failed' });
    expect((await load(r)).ok).toBe(true);
  });

  it('loads again after the TTL expires', async () => {
    vi.useFakeTimers();
    try {
      const r = repos();
      await load(r);
      vi.advanceTimersByTime(61_000);
      await load(r);
      expect(r.assignmentRepo.listForMusician).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
