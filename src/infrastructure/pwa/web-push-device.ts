import { Capacitor } from '@capacitor/core';
import type { PushDevice, PushDeviceState } from '@/application/ports/push-device';
import { supabase } from '@/infrastructure/supabase/client';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

function base64UrlToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function isAppleMobile(): boolean {
  const ua = navigator.userAgent;
  // iPadOS se apresenta como Mac, mas tem tela de toque.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function hasPushApis(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** O service worker do PWA (registrado pelo vite-plugin-pwa). Não existe no `npm run dev`. */
async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) {
    return null;
  }
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ?? null;
}

async function saveSubscription(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_platform: 'web',
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? '',
    p_auth: json.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  });
  if (error) {
    throw error;
  }
}

export function createWebPushDevice(): PushDevice {
  async function getState(): Promise<PushDeviceState> {
    if (Capacitor.isNativePlatform() || !VAPID_PUBLIC_KEY) {
      return 'unsupported';
    }
    if (!hasPushApis()) {
      return isAppleMobile() && !isStandalone() ? 'needs_install' : 'unsupported';
    }
    if (Notification.permission === 'denied') {
      return 'denied';
    }
    const registration = await getRegistration();
    if (!registration) {
      return 'unsupported';
    }
    if (Notification.permission !== 'granted') {
      return 'off';
    }
    const subscription = await registration.pushManager.getSubscription();
    return subscription ? 'on' : 'off';
  }

  return {
    getState,

    async enable() {
      const state = await getState();
      if (state !== 'off' && state !== 'on') {
        return state;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return permission === 'denied' ? 'denied' : 'off';
      }
      const registration = await getRegistration();
      if (!registration) {
        return 'unsupported';
      }
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(VAPID_PUBLIC_KEY),
        }));
      await saveSubscription(subscription);
      return 'on';
    },

    async disable() {
      const registration = await getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        // Apaga no servidor enquanto ainda há sessão; depois cancela no navegador.
        await supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      return getState();
    },

    async sync() {
      if ((await getState()) !== 'on') {
        return;
      }
      const registration = await getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await saveSubscription(subscription);
      }
    },
  };
}
