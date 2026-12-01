export type DeviceOs = 'web' | 'android' | 'ios';

/** Onde o app está rodando: navegador/PWA ou app nativo (Capacitor). */
export type DevicePlatform = {
  /** true dentro do app instalado pela loja (Android/iOS). */
  readonly isNative: boolean;
  readonly os: DeviceOs;
};
