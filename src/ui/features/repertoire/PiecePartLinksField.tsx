import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { PieceFileOrganization } from '@/domain/repertoire';
import { FieldHelp } from '@/ui/components/FieldHelp';
import {
  PartLinkChecklist,
  type PartLinkSelection,
} from '@/ui/features/repertoire/PartLinkChecklist';

type PiecePartLinksFieldProps = {
  parts: PartWithDivisions[];
  links: PartLinkSelection[];
  fileOrganization: PieceFileOrganization;
  disabled?: boolean;
  onChange: (links: PartLinkSelection[]) => void;
};

export function PiecePartLinksField({
  parts,
  links,
  fileOrganization,
  disabled = false,
  onChange,
}: PiecePartLinksFieldProps) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="flex items-center gap-1.5 text-sm font-medium text-text">
        Partes desta obra
        <FieldHelp label="Partes desta obra">
          Restringe quem vê a obra no catálogo. Arquivos sem parte própria seguem estas partes.
          Arquivos com partes específicas continuam mais restritos.
        </FieldHelp>
      </legend>
      {fileOrganization === 'sequential' && (
        <p className="text-xs font-medium text-text">
          Recomendado para métodos (lições sequenciais)
        </p>
      )}
      <PartLinkChecklist parts={parts} links={links} disabled={disabled} onChange={onChange} />
    </fieldset>
  );
}
