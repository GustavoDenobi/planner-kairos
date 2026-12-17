// Envia o push de um aviso interno para os aparelhos do destinatário.
// Chamada só pelo banco (gatilho notifications_dispatch_push, via pg_net), com o
// cabeçalho x-push-secret. Fase 3a: só Web Push (platform = 'web').
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';
import { buildPushMessage, type PushNotificationRow } from '../_shared/push-text.ts';

type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
};

const TTL_SECONDS = 24 * 60 * 60;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Comparação em tempo constante do segredo compartilhado. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const expected = Deno.env.get('PUSH_DISPATCH_SECRET') ?? '';
  const received = req.headers.get('x-push-secret') ?? '';
  if (!expected || !sameSecret(received, expected)) {
    return json({ error: 'forbidden' }, 403);
  }

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT') ?? 'https://planner.d9digital.com';
  if (!publicKey || !privateKey) {
    return json({ error: 'vapid_not_configured' }, 500);
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);

  let notificationId: unknown;
  try {
    ({ notification_id: notificationId } = await req.json());
  } catch {
    return json({ error: 'invalid_request' }, 400);
  }
  if (typeof notificationId !== 'string') {
    return json({ error: 'invalid_request' }, 400);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const { data: notification, error: notificationError } = await supabase
    .from('notifications')
    .select(
      'id, kind, subject_type, subject_id, actor_musician_ids, event_count, group_key, payload, read_at, recipient_id, organizations (name, slug)',
    )
    .eq('id', notificationId)
    .maybeSingle();

  if (notificationError) {
    console.error('send-push: leitura do aviso falhou', notificationError.message);
    return json({ error: 'load_failed' }, 500);
  }
  // Apagado ou lido entre o disparo e agora: nada a fazer.
  if (!notification || notification.read_at) {
    return json({ sent: 0 });
  }

  const org = notification.organizations as unknown as { name: string; slug: string } | null;
  if (!org) {
    return json({ sent: 0 });
  }

  const { data: subscriptions, error: subscriptionsError } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('profile_id', notification.recipient_id)
    .eq('platform', 'web');

  if (subscriptionsError) {
    console.error('send-push: leitura das assinaturas falhou', subscriptionsError.message);
    return json({ error: 'load_failed' }, 500);
  }

  const message = buildPushMessage(notification as unknown as PushNotificationRow, org.name, org.slug);
  const payload = JSON.stringify(message);

  let sent = 0;
  const gone: string[] = [];

  await Promise.all(
    ((subscriptions ?? []) as SubscriptionRow[]).map(async (subscription) => {
      if (!subscription.p256dh || !subscription.auth) {
        return;
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: TTL_SECONDS, urgency: 'normal' },
        );
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404/410: o navegador cancelou a assinatura. Apaga para não tentar de novo.
        if (status === 404 || status === 410) {
          gone.push(subscription.id);
        } else {
          console.error('send-push: envio falhou', status ?? (error as Error).message);
        }
      }
    }),
  );

  if (gone.length > 0) {
    await supabase.from('push_subscriptions').delete().in('id', gone);
  }

  return json({ sent, removed: gone.length });
});
