import { useRef } from 'react';
import { IconPlus } from '@kairos/ui/icons';
import { FILE_ACCEPT, primaryButtonClass } from './form-classes';

type FilePickerButtonProps = {
  label: string;
  onFiles: (files: File[]) => void;
  accept?: string;
  disabled?: boolean;
};

/** Botão que abre o seletor de arquivos do sistema. */
export function FilePickerButton({
  label,
  onFiles,
  accept = FILE_ACCEPT,
  disabled,
}: FilePickerButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className={primaryButtonClass}
      >
        <IconPlus className="h-4 w-4" />
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        hidden
        aria-label="Escolher arquivos"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Permite escolher o mesmo arquivo de novo.
          event.target.value = '';
          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
    </>
  );
}
