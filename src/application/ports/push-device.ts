/**
 * Situação do push neste aparelho:
 * - unsupported: o navegador/app não recebe push (ou o app nativo, até a Fase 3b/3c)
 * - needs_install: iPhone/iPad no Safari — só recebe com o app na tela inicial
 * - denied: a pessoa bloqueou as notificações nas configurações do navegador
 * - off: dá para ativar
 * - on: este aparelho recebe os avisos do usuário atual
 */
export type PushDeviceState = 'unsupported' | 'needs_install' | 'denied' | 'off' | 'on';

export type PushDevice = {
  getState(): Promise<PushDeviceState>;
  /** Pede a permissão (se preciso), assina e grava o aparelho para o usuário atual. */
  enable(): Promise<PushDeviceState>;
  /** Para de receber neste aparelho. */
  disable(): Promise<PushDeviceState>;
  /** Se este aparelho já está assinado, regrava para o usuário atual (troca de conta, last_seen). */
  sync(): Promise<void>;
};
