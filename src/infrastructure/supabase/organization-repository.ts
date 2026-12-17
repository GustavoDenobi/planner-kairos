import type { OrganizationRepository, OrganizationWithRole } from '@/application/ports';
import type { Organization } from '@/domain/identity';
import {
  normalizeStorageBreakdown,
  type OrganizationPlanOverview,
} from '@/domain/platform/plan';
import {
  isBillingCycleMonths,
  type OrganizationBillingOverview,
} from '@/domain/platform/billing';
import { mapOrganizationRules } from './map-organization-rules';
import { supabase } from './client';

function mapOrganization(row: {
  id: string;
  name: string;
  slug: string;
  image_storage_key: string | null;
  time_zone?: string | null;
  rules_title?: string | null;
  rules_markdown?: string | null;
  rules_version?: number | null;
  requires_rules_acceptance?: boolean | null;
}): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    imageStorageKey: row.image_storage_key,
    timeZone: row.time_zone ?? 'America/Sao_Paulo',
    rules: mapOrganizationRules({
      rules_title: row.rules_title ?? null,
      rules_markdown: row.rules_markdown ?? null,
      rules_version: row.rules_version ?? null,
      requires_rules_acceptance: row.requires_rules_acceptance ?? null,
    }),
  };
}

const ORG_SELECT =
  'id, name, slug, image_storage_key, time_zone, rules_title, rules_markdown, rules_version, requires_rules_acceptance';

export function createOrganizationRepository(): OrganizationRepository {
  return {
    async isPlatformAdmin(userId) {
      const { data, error } = await supabase
        .from('platform_admins')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      return data !== null;
    },

    async listAllForPlatformAdmin(userId) {
      const { data: orgRows, error: orgError } = await supabase
        .from('organizations')
        .select(ORG_SELECT)
        .order('name');

      if (orgError) {
        throw new Error(orgError.message);
      }

      if (!orgRows?.length) {
        return [];
      }

      const { data: membershipRows, error: membershipError } = await supabase
        .from('memberships')
        .select('access_role, organization_id')
        .eq('user_id', userId);

      if (membershipError) {
        throw new Error(membershipError.message);
      }

      const roleByOrg = new Map(
        (membershipRows ?? []).map((row) => [row.organization_id, row.access_role]),
      );

      return orgRows.map((row) => {
        const org = mapOrganization(row);
        const membershipRole = roleByOrg.get(org.id);
        return {
          ...org,
          accessRole: membershipRole ?? 'owner',
        } satisfies OrganizationWithRole;
      });
    },

    async listForUser(userId) {
      const { data: membershipRows, error: membershipError } = await supabase
        .from('memberships')
        .select('access_role, organization_id')
        .eq('user_id', userId);

      if (membershipError) {
        throw new Error(membershipError.message);
      }

      if (!membershipRows?.length) {
        return [];
      }

      const orgIds = membershipRows.map((row) => row.organization_id);
      const { data: orgRows, error: orgError } = await supabase
        .from('organizations')
        .select(ORG_SELECT)
        .in('id', orgIds);

      if (orgError) {
        throw new Error(orgError.message);
      }

      if (!orgRows) {
        return [];
      }

      const orgMap = new Map(orgRows.map((row) => [row.id, mapOrganization(row)]));

      return membershipRows
        .map((row) => {
          const org = orgMap.get(row.organization_id);
          if (!org) {
            return null;
          }
          return {
            ...org,
            accessRole: row.access_role,
          } satisfies OrganizationWithRole;
        })
        .filter((item): item is OrganizationWithRole => item !== null);
    },

    async getBySlug(slug) {
      const { data, error } = await supabase
        .from('organizations')
        .select(ORG_SELECT)
        .eq('slug', slug)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return mapOrganization(data);
    },

    async getById(id) {
      const { data, error } = await supabase
        .from('organizations')
        .select(ORG_SELECT)
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return mapOrganization(data);
    },

    async updateImageKey(organizationId, imageStorageKey) {
      const { data, error } = await supabase
        .from('organizations')
        .update({ image_storage_key: imageStorageKey })
        .eq('id', organizationId)
        .select(ORG_SELECT)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'org_update_failed');
      }

      return mapOrganization(data);
    },

    async clearImage(organizationId) {
      const { data, error } = await supabase
        .from('organizations')
        .update({ image_storage_key: null })
        .eq('id', organizationId)
        .select(ORG_SELECT)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'org_update_failed');
      }

      return mapOrganization(data);
    },

    async updateName(organizationId, name) {
      const { data, error } = await supabase
        .from('organizations')
        .update({ name })
        .eq('id', organizationId)
        .select(ORG_SELECT)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'org_update_failed');
      }

      return mapOrganization(data);
    },

    async updateTimeZone(organizationId, timeZone) {
      const { data, error } = await supabase
        .from('organizations')
        .update({ time_zone: timeZone })
        .eq('id', organizationId)
        .select(ORG_SELECT)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'org_update_failed');
      }

      return mapOrganization(data);
    },

    async updateRules(organizationId, input) {
      const current = await this.getById(organizationId);
      if (!current) {
        throw new Error('org_not_found');
      }

      const contentChanged =
        current.rules?.markdown.trim() !== input.markdown.trim() ||
        current.rules?.title.trim() !== input.title.trim() ||
        current.rules?.requiresAcceptance !== input.requiresAcceptance;

      const nextVersion = contentChanged
        ? (current.rules?.version ?? 0) + 1
        : (current.rules?.version ?? 0);

      const { data, error } = await supabase
        .from('organizations')
        .update({
          rules_title: input.title,
          rules_markdown: input.markdown,
          requires_rules_acceptance: input.requiresAcceptance,
          rules_version: nextVersion,
        })
        .eq('id', organizationId)
        .select(ORG_SELECT)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'org_rules_update_failed');
      }

      return mapOrganization(data).rules!;
    },

    async getPlanOverview(organizationId) {
      const { data: orgRow, error: orgError } = await supabase
        .from('organizations')
        .select(
          `
          plan_id,
          plans (
            id,
            name,
            slug,
            description,
            max_groups,
            max_musicians,
            max_pieces,
            max_storage_bytes
          )
        `,
        )
        .eq('id', organizationId)
        .maybeSingle();

      if (orgError) {
        throw new Error(orgError.message);
      }

      const planRaw = orgRow?.plans;
      const plan = (Array.isArray(planRaw) ? planRaw[0] : planRaw) as {
        id: string;
        name: string;
        slug: string;
        description: string | null;
        max_groups: number | null;
        max_musicians: number | null;
        max_pieces: number | null;
        max_storage_bytes: number | null;
      } | null | undefined;

      if (!plan) {
        return null;
      }

      const { data: usageRows, error: usageError } = await supabase.rpc('get_org_plan_usage', {
        p_org_id: organizationId,
      });

      if (usageError) {
        throw new Error(usageError.message);
      }

      const usage = usageRows?.[0];
      if (!usage) {
        return null;
      }

      const [
        { data: breakdownRows, error: breakdownError },
        { data: aiRows, error: aiError },
      ] = await Promise.all([
        supabase.rpc('get_org_storage_breakdown', { p_org_id: organizationId }),
        supabase.rpc('get_org_ai_usage', { p_org_id: organizationId }),
      ]);

      if (breakdownError) {
        throw new Error(breakdownError.message);
      }
      if (aiError) {
        throw new Error(aiError.message);
      }
      const ai = aiRows?.[0];

      return {
        planId: plan.id,
        planName: plan.name,
        planSlug: plan.slug,
        planDescription: plan.description,
        maxGroups: plan.max_groups,
        maxMusicians: plan.max_musicians,
        maxPieces: plan.max_pieces,
        maxStorageBytes: plan.max_storage_bytes,
        groupsCount: usage.groups_count,
        musiciansCount: usage.musicians_count,
        piecesCount: usage.pieces_count,
        eventsCount: usage.events_count,
        storageBytes: Number(usage.storage_bytes),
        storageBreakdown: normalizeStorageBreakdown(
          ((breakdownRows ?? []) as { category: string; bytes: number; file_count: number }[]).map((row) => ({
            category: row.category,
            bytes: Number(row.bytes),
            fileCount: row.file_count,
          })),
        ),
        aiUsage: {
          usedThisMonth: ai?.used_this_month ?? 0,
          maxPerMonth: ai ? ai.max_per_month : null,
          resetsAt: ai?.resets_at ?? null,
        },
      } satisfies OrganizationPlanOverview;
    },

    async getBillingOverview(organizationId) {
      const { data, error } = await supabase.rpc('get_org_billing_overview', {
        p_org_id: organizationId,
      });

      if (error) {
        throw new Error(error.message);
      }

      const row = data?.[0];
      if (!row) {
        return null;
      }

      const payments = Array.isArray(row.recent_payments) ? row.recent_payments : [];

      return {
        amountCents: row.amount_cents,
        cycleMonths: isBillingCycleMonths(row.cycle_months) ? row.cycle_months : 1,
        nextDueDate: row.next_due_date,
        graceDays: row.grace_days,
        pixKey: row.pix_key,
        pixRecipientName: row.pix_recipient_name,
        instructions: row.instructions,
        recentPayments: payments.map((item: unknown) => {
          const payment = item as { paidOn: string; amountCents: number };
          return { paidOn: String(payment.paidOn), amountCents: Number(payment.amountCents) };
        }),
      } satisfies OrganizationBillingOverview;
    },
  };
}
