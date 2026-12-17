import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventDetail, ProgramItemDetail, ProgramItemInput } from '@/domain/agenda';
import { createKairosMcpServer } from './server';
import type { McpDeps, McpOrganization } from './types';

const ORG_ID = '00000000-0000-4000-8000-000000000001';
const EVENT_ID = '00000000-0000-4000-8000-0000000000e1';
const PIECE_A = '00000000-0000-4000-8000-0000000000a1';
const PIECE_B = '00000000-0000-4000-8000-0000000000b1';
const PIECE_C = '00000000-0000-4000-8000-0000000000c1';

function item(id: string, pieceId: string, sortOrder: number): ProgramItemDetail {
  return {
    id,
    organizationId: ORG_ID,
    eventId: EVENT_ID,
    pieceId,
    sortOrder,
    notes: null,
    status: 'planned',
    pieceTitle: pieceId,
    pieceDeleted: false,
    pieceCategory: null,
    fileOrganization: 'single',
    units: [],
  } as ProgramItemDetail;
}

const created: { musicianIds: string[]; createdBy: string; startsAt: string }[] = [];

type Harness = { client: Client; saved: ProgramItemInput[][]; org: McpOrganization };

async function setup(permissions: Partial<McpOrganization>): Promise<Harness> {
  const org: McpOrganization = {
    id: ORG_ID,
    slug: 'kairos',
    name: 'Kairós',
    timeZone: 'America/Sao_Paulo',
    userId: 'user-1',
    writeEnabled: true,
    toolSettings: { adicionar_ao_programa: true, reordenar_programa: true },
    ...permissions,
  };
  const saved: ProgramItemInput[][] = [];
  created.length = 0;
  let program = [item('11111111-1111-4111-8111-111111111111', PIECE_A, 0), item('22222222-2222-4222-8222-222222222222', PIECE_B, 1)];
  const event = () => ({ id: EVENT_ID, program } as unknown as EventDetail);

  const deps = {
    access: {
      authorize: async () => org,
      listOrganizations: async () => [],
      log: async () => undefined,
    },
    events: {
      getById: async () => event(),
      create: async (_org: string, input: { musicianIds: string[]; createdBy: string; startsAt: string }) => {
        created.push(input);
        return { ...event(), program: [], groups: [], musicians: [], startsAt: input.startsAt, endsAt: null, type: { name: 'Ensaio', kind: 'rehearsal' } };
      },
      replaceProgram: async (_org: string, _event: string, items: ProgramItemInput[]) => {
        saved.push(items);
        program = items.map((input, index) => item(`00000000-0000-4000-8000-00000000000${index}`, input.pieceId, index));
        return event();
      },
    },
    pieces: {
      getById: async (_org: string, id: string) => ({ id, deletedAt: null, fileOrganization: 'single', files: [] }),
    },
    tocEntries: { listForPiece: async () => [] },
    eventTypes: { list: async () => [{ id: 'type-1', name: 'Ensaio' }] },
    groups: { listForOrg: async () => [] },
    memberships: { getByUserAndOrg: async () => ({ accessRole: 'admin' }) },
    orgRepo: { isPlatformAdmin: async () => false },
    musicians: { getByUserId: async () => ({ id: 'musician-self' }) },
    assignments: { listForMusician: async () => [], listForGroups: async () => [] },
    appUrl: 'https://app.test',
    now: () => new Date('2026-12-12T12:00:00Z'),
  } as unknown as McpDeps;

  const server = createKairosMcpServer(deps);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, saved, org };
}

function text(result: Awaited<ReturnType<Client['callTool']>>): string {
  return (result.content as { type: string; text?: string }[]).map((part) => part.text ?? '').join('');
}

describe('ferramentas de escrita do MCP', () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = await setup({});
  });

  it('bloqueia escrita sem a permissão separada', async () => {
    const { client, saved } = await setup({ writeEnabled: false });
    const result = await client.callTool({
      name: 'adicionar_ao_programa',
      arguments: { organizacao: 'kairos', evento_id: EVENT_ID, itens: [{ peca_id: PIECE_C }] },
    });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain('não permite que a IA altere dados');
    expect(saved).toHaveLength(0);
  });

  it('bloqueia ferramenta desligada pelo owner', async () => {
    const { client } = await setup({ toolSettings: { adicionar_ao_programa: true } });
    const result = await client.callTool({
      name: 'reordenar_programa',
      arguments: { organizacao: 'kairos', evento_id: EVENT_ID, ordem: ['11111111-1111-4111-8111-111111111111'] },
    });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain('desligada');
  });

  it('insere obras na posição pedida sem mexer no resto', async () => {
    const result = await harness.client.callTool({
      name: 'adicionar_ao_programa',
      arguments: { organizacao: 'kairos', evento_id: EVENT_ID, itens: [{ peca_id: PIECE_C }], posicao: 2 },
    });
    expect(result.isError).toBeFalsy();
    expect(harness.saved[0].map((entry) => entry.pieceId)).toEqual([PIECE_A, PIECE_C, PIECE_B]);
  });

  it('reordena só com todos os itens, cada um uma vez', async () => {
    const bad = await harness.client.callTool({
      name: 'reordenar_programa',
      arguments: { organizacao: 'kairos', evento_id: EVENT_ID, ordem: ['22222222-2222-4222-8222-222222222222'] },
    });
    expect(bad.isError).toBe(true);
    expect(harness.saved).toHaveLength(0);

    const ok = await harness.client.callTool({
      name: 'reordenar_programa',
      arguments: {
        organizacao: 'kairos',
        evento_id: EVENT_ID,
        ordem: ['22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111'],
      },
    });
    expect(ok.isError).toBeFalsy();
    expect(harness.saved[0].map((entry) => entry.pieceId)).toEqual([PIECE_B, PIECE_A]);
  });

  it('cria evento pelo caso de uso do app, com o criador como convidado', async () => {
    const { client } = await setup({ toolSettings: { criar_evento: true } });
    const result = await client.callTool({
      name: 'criar_evento',
      arguments: { organizacao: 'kairos', tipo_evento: 'Ensaio', inicio: '2026-12-20 19:30' },
    });
    expect(result.isError).toBeFalsy();
    expect(created[0]).toMatchObject({
      createdBy: 'user-1',
      musicianIds: ['musician-self'],
      startsAt: '2026-12-20T22:30:00.000Z',
    });
  });
});
