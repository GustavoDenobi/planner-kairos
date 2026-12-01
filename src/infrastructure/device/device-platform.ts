import { Capacitor } from '@capacitor/core';
import type { DeviceOs, DevicePlatform } from '@/application/ports/device-platform';

function resolveOs(): DeviceOs {
  const platform = Capacitor.getPlatform();
  return platform === 'android' || platform === 'ios' ? platform : 'web';
}

/** Funciona nos dois ambientes: no navegador o Capacitor responde `web`. */
export function createDevicePlatform(): DevicePlatform {
  const os = resolveOs();
  return { isNative: os !== 'web', os };
}
