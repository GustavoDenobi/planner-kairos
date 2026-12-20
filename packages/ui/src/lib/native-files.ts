/** O que o app nativo faz com arquivos e o WebView não sabe fazer. */
export type NativeFiles = {
  save: (file: File) => Promise<void>;
  share: (file: File) => Promise<void>;
  print: (file: File) => Promise<void>;
};

let current: NativeFiles | null = null;

/** Chamado uma vez na abertura do app nativo; na web fica `null` e valem as funções do navegador. */
export function setNativeFiles(files: NativeFiles | null): void {
  current = files;
}

export function getNativeFiles(): NativeFiles | null {
  return current;
}
