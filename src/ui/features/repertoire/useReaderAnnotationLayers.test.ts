// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  useReaderAnnotationLayers,
  type DirectedSetOption,
  type SectionLeadOption,
} from './useReaderAnnotationLayers';

const sectionLeadOptions = [{ id: 'cordas', name: 'Cordas' }] as SectionLeadOption[];
const directedSetOptions = [
  { id: 'aula', label: 'Aula', canEdit: true },
] as DirectedSetOption[];

type Request = { id: string; nonce: number } | null;

function renderLayers() {
  return renderHook(
    ({ request, options }: { request: Request; options: DirectedSetOption[] }) =>
      useReaderAnnotationLayers({
        fileKey: 'arquivo',
        userId: 'user-1',
        sectionLeadOptions,
        directedSetOptions: options,
        canEditDirectedLayer: true,
        directedSetSelectRequest: request,
      }),
    { initialProps: { request: null as Request, options: directedSetOptions } },
  );
}

describe('useReaderAnnotationLayers', () => {
  afterEach(cleanup);

  it.each(['personal', 'section:cordas', 'directed:aula'])(
    'mostra a camada oculta %s ao começar a editá-la, sem mexer nas outras',
    (editValue) => {
      const { result } = renderLayers();
      act(() => result.current.hideAllLayers());
      expect(result.current.layerMenuOptions.some((option) => option.visible)).toBe(false);

      act(() => result.current.changeEditLayer(editValue));

      const visible = result.current.layerMenuOptions.filter((option) => option.visible);
      expect(visible.map((option) => option.editValue)).toEqual([editValue]);
      expect(result.current.activeEditLayerValue).toBe(editValue);
    },
  );

  it('mostra o conjunto escolhido no gerenciador, mas deixa ocultá-lo depois', () => {
    const { result, rerender } = renderLayers();
    const isShown = () =>
      result.current.layerMenuOptions.find((option) => option.id === 'aula')?.visible;
    expect(isShown()).toBe(false);

    const request = { id: 'aula', nonce: 1 };
    rerender({ request, options: directedSetOptions });
    expect(isShown()).toBe(true);

    act(() => result.current.toggleLayerVisibility('aula'));
    rerender({ request, options: [...directedSetOptions] });
    expect(isShown()).toBe(false);
  });
});
