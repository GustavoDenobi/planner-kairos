// Self-service account deletion (Google Play requirement): deletes the *calling* user.
//
// Request: POST with the user's JWT in `Authorization` and body `{ "confirmation": "EXCLUIR" }`.
// Responses:
//   200 { ok: true }
//   400 { error: 'invalid_confirmation' }
//   401 { error: 'not_authenticated' }
//   409 { error: 'sole_owner', organizations: string[] }  -- user is the only owner of these orgs
//   409 { error: 'platform_admin' }                        -- platform staff must be removed first
//   429 { error: 'rate_limited' }
//   500 { error: 'delete_failed' | 'internal_error' }
//
// What is deleted: the auth user, which cascades to the profile, memberships, legal acceptances,
// personal annotations/shortcuts, reading playlists and platform admin row. Organization data the
// user created (events, invites, absences, practice tasks, musician records) is kept and only
// loses its author reference (ON DELETE SET NULL); a linked musician record is unlinked.
//
// Sole owners are blocked instead of leaving an organization without anyone able to manage it
// (memberships would cascade away and the organization would be orphaned). There is no in-app
// ownership transfer yet, so the client tells them to contact support to transfer or close it.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { consumeRateLimit } from '../_shared/rate-limit.ts';

const CONFIRMATION_WORD = 'EXCLUIR';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'not_authenticated' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: 'not_authenticated' }, 401);
    }
    const userId = userData.user.id;

    const body = await req.json().catch(() => null);
    const confirmation =
      body && typeof body === 'object' && 'confirmation' in body ? String(body.confirmation) : '';
    if (confirmation.trim().toUpperCase() !== CONFIRMATION_WORD) {
      return jsonResponse({ error: 'invalid_confirmation' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const allowed = await consumeRateLimit(adminClient, 'delete_own_account', userId, 5, 3600);
    if (!allowed) {
      return jsonResponse({ error: 'rate_limited' }, 429);
    }

    const { data: adminRow, error: adminError } = await adminClient
      .from('platform_admins')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (adminError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }
    if (adminRow) {
      return jsonResponse({ error: 'platform_admin' }, 409);
    }

    const { data: ownedRows, error: ownedError } = await adminClient
      .from('memberships')
      .select('organization_id, organizations(name)')
      .eq('user_id', userId)
      .eq('access_role', 'owner');
    if (ownedError) {
      return jsonResponse({ error: 'internal_error' }, 500);
    }

    const ownedOrgIds = (ownedRows ?? []).map((row) => row.organization_id as string);
    if (ownedOrgIds.length > 0) {
      const { data: otherOwners, error: otherOwnersError } = await adminClient
        .from('memberships')
        .select('organization_id')
        .in('organization_id', ownedOrgIds)
        .eq('access_role', 'owner')
        .neq('user_id', userId);
      if (otherOwnersError) {
        return jsonResponse({ error: 'internal_error' }, 500);
      }

      const coOwned = new Set((otherOwners ?? []).map((row) => row.organization_id as string));
      const soleOwned = (ownedRows ?? [])
        .filter((row) => !coOwned.has(row.organization_id as string))
        .map((row) => {
          const org = row.organizations as { name?: string } | { name?: string }[] | null;
          const name = Array.isArray(org) ? org[0]?.name : org?.name;
          return name ?? String(row.organization_id);
        });

      if (soleOwned.length > 0) {
        return jsonResponse({ error: 'sole_owner', organizations: soleOwned }, 409);
      }
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) {
      console.error('delete-own-account: deleteUser failed', deleteError.message);
      return jsonResponse({ error: 'delete_failed' }, 500);
    }

    return jsonResponse({ ok: true });
  } catch (error) {
    console.error('delete-own-account: unexpected error', error);
    return jsonResponse({ error: 'internal_error' }, 500);
  }
});
