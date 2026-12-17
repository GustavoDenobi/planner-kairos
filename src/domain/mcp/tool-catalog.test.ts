import { describe, expect, it } from 'vitest';
import { isMcpToolSwitchedOn, mcpToolBlock, parseMcpToolSettings } from './tool-catalog';

describe('catálogo de ferramentas MCP', () => {
  it('consultas nascem ligadas e escritas desligadas', () => {
    expect(isMcpToolSwitchedOn('buscar_repertorio', {})).toBe(true);
    expect(isMcpToolSwitchedOn('criar_evento', {})).toBe(false);
    expect(isMcpToolSwitchedOn('criar_evento', { criar_evento: true })).toBe(true);
    expect(isMcpToolSwitchedOn('buscar_repertorio', { buscar_repertorio: false })).toBe(false);
  });

  it('escrita exige a permissão separada mesmo com a ferramenta ligada', () => {
    const toolSettings = { editar_obra: true };
    expect(mcpToolBlock('editar_obra', { writeEnabled: false, toolSettings })).toBe('write_disabled');
    expect(mcpToolBlock('editar_obra', { writeEnabled: true, toolSettings })).toBeNull();
    expect(mcpToolBlock('reordenar_programa', { writeEnabled: true, toolSettings })).toBe('tool_disabled');
  });

  it('consulta desligada é bloqueada e ferramentas meta sempre rodam', () => {
    expect(mcpToolBlock('listar_eventos', { writeEnabled: false, toolSettings: { listar_eventos: false } })).toBe(
      'tool_disabled',
    );
    expect(mcpToolBlock('glossario', { writeEnabled: false, toolSettings: {} })).toBeNull();
  });

  it('ignora valores que não são booleanos', () => {
    expect(parseMcpToolSettings({ a: true, b: 'x', c: false })).toEqual({ a: true, c: false });
    expect(parseMcpToolSettings(null)).toEqual({});
    expect(parseMcpToolSettings([1])).toEqual({});
  });
});
