#!/usr/bin/env node
/**
 * Carga de DEMONSTRAÇÃO no Supabase LOCAL (nunca no projeto remoto), usada para os prints
 * da landing page: a "Orquestra Jovem Aurora", fictícia, com músicos, naipes, repertório,
 * agenda da semana atual e histórico de apresentações.
 *
 *   npm run seed:demo            cria/atualiza a carga (idempotente; datas relativas a hoje)
 *   npm run seed:demo -- --clean apaga a organização de demonstração
 *
 * Conta: maestro@aurora.local / aurora-demo (dona da organização, slug "aurora").
 * Todos os nomes são fictícios.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUCKET = 'org-assets';
const TZ_OFFSET = '-03:00';

/** IDs determinísticos: prefixo "de" + tipo (2 dígitos hex) + sequência. */
const id = (kind, n) => `de${kind}0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG = id('00', 1);
const USER = id('01', 1);

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

function readLocalSupabaseEnv() {
  const result = spawnSync('npx supabase status -o env', { cwd: ROOT, encoding: 'utf8', shell: true });
  if (result.status !== 0) fail(`Supabase local não respondeu (rode "npx supabase start").\n${result.stderr}`);
  const env = {};
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/);
    if (match) env[match[1]] = match[2];
  }
  const apiUrl = env.API_URL;
  const serviceKey = env.SERVICE_ROLE_KEY || env.SECRET_KEY;
  if (!apiUrl || !serviceKey) fail('Não achei API_URL / SERVICE_ROLE_KEY no "supabase status".');
  const host = new URL(apiUrl).hostname;
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    fail(`Recusado: a carga de demonstração só roda no Supabase local (API_URL=${apiUrl}).`);
  }
  return { apiUrl, serviceKey };
}

function dbContainerName() {
  const config = readFileSync(join(ROOT, 'supabase', 'config.toml'), 'utf8');
  const projectId = config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  if (!projectId) fail('project_id não encontrado em supabase/config.toml.');
  return `supabase_db_${projectId}`;
}

function runSql(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', dbContainerName(), 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'],
    { input: sql, encoding: 'utf8' },
  );
  if (result.status !== 0) fail(`Erro no SQL:\n${result.stderr || result.stdout}`);
}

const q = (value) => (value === null || value === undefined ? 'NULL' : `'${String(value).replaceAll("'", "''")}'`);
const values = (rows) => rows.map((row) => `(${row.join(', ')})`).join(',\n  ');

// ---------------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------------

const GROUPS = {
  orquestra: { id: id('02', 1), name: 'Orquestra Sinfônica', kind: 'ensemble' },
  banda: { id: id('02', 2), name: 'Banda Sinfônica', kind: 'ensemble' },
  iniciacao: { id: id('02', 3), name: 'Turma de Iniciação', kind: 'class' },
};

const PARTS = [
  ['violino', 'Violino', ['1', '2']],
  ['viola', 'Viola', []],
  ['violoncelo', 'Violoncelo', []],
  ['contrabaixo', 'Contrabaixo', []],
  ['flauta', 'Flauta', []],
  ['oboe', 'Oboé', []],
  ['clarinete', 'Clarinete', ['1', '2']],
  ['fagote', 'Fagote', []],
  ['sax', 'Saxofone alto', []],
  ['trompa', 'Trompa', []],
  ['trompete', 'Trompete', ['1', '2']],
  ['trombone', 'Trombone', []],
  ['tuba', 'Tuba', []],
  ['percussao', 'Percussão', []],
].map(([key, name, divisions], index) => ({
  key,
  name,
  id: id('03', index + 1),
  divisions: divisions.map((label, d) => ({ label, id: id('04', (index + 1) * 10 + d) })),
}));
const part = (key) => PARTS.find((p) => p.key === key);

const SECTIONS = [
  ['orquestra', 'Cordas', ['violino', 'viola', 'violoncelo', 'contrabaixo']],
  ['orquestra', 'Madeiras', ['flauta', 'oboe', 'clarinete', 'fagote']],
  ['orquestra', 'Metais', ['trompa', 'trompete', 'trombone', 'tuba']],
  ['orquestra', 'Percussão', ['percussao']],
  ['banda', 'Madeiras', ['flauta', 'clarinete', 'sax']],
  ['banda', 'Metais', ['trompa', 'trompete', 'trombone', 'tuba']],
  ['banda', 'Percussão', ['percussao']],
].map(([group, name, parts], index) => ({ group, name, parts, id: id('05', index + 1) }));
const section = (group, name) => SECTIONS.find((s) => s.group === group && s.name === name);

/** [nome, nascimento (AAAA-MM-DD ou "semana:N"), grupo, naipe, parte, divisão, papel] */
const MUSICIANS = [
  ['Rafael Moreira', '1979-05-12', 'orquestra', null, null, null, 'conductor'],
  ['Helena Duarte', '1986-08-03', 'iniciacao', null, null, null, 'teacher'],
  ['Beatriz Almeida', '2004-02-17', 'orquestra', 'Cordas', 'violino', '1', 'section_lead'],
  ['Lucas Ferreira', '2006-09-21', 'orquestra', 'Cordas', 'violino', '1', 'member'],
  ['Marina Costa', 'semana:2', 'orquestra', 'Cordas', 'violino', '1', 'member'],
  ['Gabriel Souza', '2007-04-30', 'orquestra', 'Cordas', 'violino', '2', 'member'],
  ['Larissa Ribeiro', '2008-11-11', 'orquestra', 'Cordas', 'violino', '2', 'member'],
  ['Pedro Martins', '2005-06-08', 'orquestra', 'Cordas', 'violino', '2', 'member'],
  ['Juliana Rocha', '2003-01-25', 'orquestra', 'Cordas', 'viola', null, 'member'],
  ['Thiago Barbosa', '2006-03-14', 'orquestra', 'Cordas', 'viola', null, 'member'],
  ['Camila Araújo', '2002-10-02', 'orquestra', 'Cordas', 'violoncelo', null, 'member'],
  ['Felipe Cardoso', '2005-12-19', 'orquestra', 'Cordas', 'violoncelo', null, 'member'],
  ['André Nogueira', '2001-07-27', 'orquestra', 'Cordas', 'contrabaixo', null, 'member'],
  ['Sofia Mendes', '2007-08-16', 'orquestra', 'Madeiras', 'flauta', null, 'section_lead'],
  ['Isabela Pires', '2006-05-05', 'orquestra', 'Madeiras', 'oboe', null, 'member'],
  ['Mateus Lima', 'semana:5', 'orquestra', 'Madeiras', 'clarinete', '1', 'member'],
  ['Rodrigo Teixeira', '2004-04-09', 'orquestra', 'Madeiras', 'clarinete', '2', 'member'],
  ['Clara Monteiro', '2005-09-28', 'orquestra', 'Madeiras', 'fagote', null, 'member'],
  ['Vinícius Carvalho', '2003-02-11', 'orquestra', 'Metais', 'trompa', null, 'member'],
  ['Gustavo Pereira', '2002-12-07', 'orquestra', 'Metais', 'trompete', '1', 'section_lead'],
  ['Leonardo Dias', '2006-06-22', 'orquestra', 'Metais', 'trompete', '2', 'member'],
  ['Eduardo Ramos', '2004-10-15', 'orquestra', 'Metais', 'trombone', null, 'member'],
  ['Henrique Castro', '2001-03-03', 'orquestra', 'Metais', 'tuba', null, 'member'],
  ['Natália Freitas', '2007-01-18', 'orquestra', 'Percussão', 'percussao', null, 'member'],
  ['Daniel Azevedo', '2005-08-29', 'banda', 'Madeiras', 'clarinete', '1', 'member'],
  ['Letícia Gomes', '2008-02-24', 'banda', 'Madeiras', 'sax', null, 'member'],
  ['Caio Santana', '2006-11-30', 'banda', 'Madeiras', 'flauta', null, 'member'],
  ['Bruno Vieira', '2004-05-21', 'banda', 'Metais', 'trompete', '1', 'member'],
  ['Renata Lopes', '2007-07-07', 'banda', 'Metais', 'trombone', null, 'member'],
  ['Otávio Batista', '2003-09-12', 'banda', 'Percussão', 'percussao', null, 'member'],
  ['Alice Moura', '2013-04-02', 'iniciacao', null, 'violino', null, 'member'],
  ['Miguel Fonseca', '2012-10-26', 'iniciacao', null, 'violino', null, 'member'],
  ['Laura Campos', '2013-06-14', 'iniciacao', null, 'flauta', null, 'member'],
  ['Arthur Correia', '2012-01-08', 'iniciacao', null, 'clarinete', null, 'member'],
].map((row, index) => ({
  id: id('06', index + 1),
  name: row[0],
  birth: row[1],
  group: row[2],
  section: row[3],
  part: row[4],
  division: row[5],
  role: row[6],
}));

/** Banda também tem o maestro (papel de regente) e alguns integrantes da orquestra. */
const EXTRA_ASSIGNMENTS = [
  ['Rafael Moreira', 'banda', null, null, null, 'conductor'],
  ['Helena Duarte', 'orquestra', 'Cordas', 'violino', '2', 'member'],
  ['Vinícius Carvalho', 'banda', 'Metais', 'trompa', null, 'member'],
  ['Henrique Castro', 'banda', 'Metais', 'tuba', null, 'member'],
  ['Mateus Lima', 'banda', 'Madeiras', 'clarinete', '2', 'member'],
  ['Gustavo Pereira', 'banda', 'Metais', 'trompete', '2', 'member'],
];

/** Acervo da instituição: [nome, patrimônio, marca, modelo, tamanho, parte, estado, situação, valor] */
const INSTRUMENTS = [
  ['Violino', 'AUR-001', 'Eagle', 'VK-544', '4/4', 'violino', 'good', 'available', 1800],
  ['Violino', 'AUR-002', 'Eagle', 'VE-441', '3/4', 'violino', 'excellent', 'available', 1200],
  ['Violino', 'AUR-003', 'Giannini', 'GIV-1', '1/2', 'violino', 'good', 'available', 900],
  ['Viola', 'AUR-004', 'Rolim', 'Estudante', '15"', 'viola', 'good', 'available', 2500],
  ['Violoncelo', 'AUR-005', 'Eagle', 'CE-200', '4/4', 'violoncelo', 'fair', 'maintenance', 4200],
  ['Contrabaixo', 'AUR-006', 'Rolim', 'Acústico', '3/4', 'contrabaixo', 'good', 'available', 7800],
  ['Flauta transversal', 'AUR-007', 'Yamaha', 'YFL-222', null, 'flauta', 'excellent', 'available', 4300],
  ['Clarinete em Si♭', 'AUR-008', 'Yamaha', 'YCL-255', null, 'clarinete', 'good', 'available', 4900],
  ['Clarinete em Si♭', 'AUR-009', 'Buffet Crampon', 'B12', null, 'clarinete', 'excellent', 'available', 6500],
  ['Saxofone alto', 'AUR-010', 'Yamaha', 'YAS-280', null, 'sax', 'good', 'available', 7200],
  ['Trompete em Si♭', 'AUR-011', 'Weril', 'ET-1001', null, 'trompete', 'good', 'available', 2800],
  ['Trombone de vara', 'AUR-012', 'Weril', 'G670', null, 'trombone', 'needs_repair', 'maintenance', 3500],
  ['Tuba em Si♭', 'AUR-013', 'Weril', 'H980', null, 'tuba', 'good', 'available', 16500],
  ['Trompa dupla', 'AUR-014', 'Jupiter', 'JHR-1100', null, 'trompa', 'excellent', 'available', 14800],
  ['Caixa clara', 'AUR-015', 'Pearl', 'Export 14"', null, 'percussao', 'good', 'available', 1600],
].map((row, index) => ({
  id: id('10', index + 1),
  name: row[0],
  tag: row[1],
  brand: row[2],
  model: row[3],
  size: row[4],
  part: row[5],
  condition: row[6],
  status: row[7],
  value: row[8],
}));
const instrument = (tag) => INSTRUMENTS.find((i) => i.tag === tag);

/** Empréstimos: [patrimônio, músico, situação, dias desde a entrega, devolução prevista (dias a partir de hoje)] */
const LOANS = [
  ['AUR-001', 'Lucas Ferreira', 'active', 120, 60],
  ['AUR-002', 'Alice Moura', 'active', 90, 90],
  ['AUR-004', 'Thiago Barbosa', 'active', 200, null],
  ['AUR-007', 'Laura Campos', 'active', 95, -5],
  ['AUR-008', 'Arthur Correia', 'active', 60, 120],
  ['AUR-009', 'Daniel Azevedo', 'pending_acceptance', 1, 180],
  ['AUR-010', 'Letícia Gomes', 'active', 150, 30],
  ['AUR-013', 'Henrique Castro', 'active', 300, null],
  ['AUR-011', 'Bruno Vieira', 'returned', 210, null],
].map((row, index) => ({
  id: id('11', index + 1),
  instrument: instrument(row[0]),
  musician: row[1],
  status: row[2],
  daysAgo: row[3],
  dueIn: row[4],
}));

const EVENT_TYPES = {
  ensaio: { id: id('07', 1), name: 'Ensaio', kind: 'rehearsal', color: 'blue-500' },
  naipe: { id: id('07', 2), name: 'Ensaio de naipe', kind: 'rehearsal', color: 'sky-500' },
  apresentacao: { id: id('07', 3), name: 'Apresentação', kind: 'service', color: 'rose-500' },
  aula: { id: id('07', 4), name: 'Aula', kind: 'class', color: 'emerald-500' },
  especial: { id: id('07', 5), name: 'Evento especial', kind: 'special', color: 'fuchsia-500' },
};

const CATEGORIES = {
  erudito: { id: id('08', 1), name: 'Erudito', slug: 'erudito', color: '220' },
  brasileiro: { id: id('08', 2), name: 'Música brasileira', slug: 'musica-brasileira', color: '160' },
  dobrado: { id: id('08', 3), name: 'Dobrados e marchas', slug: 'dobrados-e-marchas', color: '38' },
  natal: { id: id('08', 4), name: 'Natal', slug: 'natal', color: '0' },
};

/** [chave, título, compositor, categoria, grupos] */
const PIECES = [
  ['guarani', 'O Guarani: Protofonia', 'Carlos Gomes', 'erudito', ['orquestra']],
  ['beethoven5', 'Sinfonia nº 5: I. Allegro con brio', 'Ludwig van Beethoven', 'erudito', ['orquestra']],
  ['novomundo', 'Sinfonia do Novo Mundo: Largo', 'Antonín Dvořák', 'erudito', ['orquestra']],
  ['elgar', 'Pompa e Circunstância nº 1', 'Edward Elgar', 'erudito', ['orquestra', 'banda']],
  ['danubio', 'Danúbio Azul', 'Johann Strauss II', 'erudito', ['orquestra']],
  ['radetzky', 'Marcha Radetzky', 'Johann Strauss I', 'dobrados', ['orquestra', 'banda']],
  ['canon', 'Cânon em Ré', 'Johann Pachelbel', 'erudito', ['orquestra']],
  ['jesusalegria', 'Jesus, alegria dos homens', 'J. S. Bach', 'erudito', ['orquestra']],
  ['aleluia', 'Aleluia (Messias)', 'G. F. Händel', 'natal', ['orquestra']],
  ['noitefeliz', 'Noite Feliz', 'Franz Gruber', 'natal', ['orquestra', 'banda', 'iniciacao']],
  ['brasileirinho', 'Brasileirinho', 'Waldir Azevedo', 'brasileiro', ['orquestra', 'banda']],
  ['carinhoso', 'Carinhoso', 'Pixinguinha', 'brasileiro', ['orquestra', 'banda']],
  ['aquarela', 'Aquarela do Brasil', 'Ary Barroso', 'brasileiro', ['orquestra', 'banda']],
  ['doiscoracoes', 'Dois Corações', 'Pedro Salgado', 'dobrados', ['banda']],
  ['batistadeMello', 'Batista de Mello', 'Antônio Manoel do Espírito Santo', 'dobrados', ['banda']],
  ['odeAlegria', 'Ode à Alegria', 'Ludwig van Beethoven', 'erudito', ['iniciacao', 'orquestra']],
  ['asaBranca', 'Asa Branca', 'Luiz Gonzaga', 'brasileiro', ['iniciacao', 'banda']],
].map(([key, title, composer, category, groups], index) => ({
  key,
  title,
  composer,
  category: category === 'dobrados' ? 'dobrado' : category,
  groups,
  id: id('09', index + 1),
}));
const piece = (key) => PIECES.find((p) => p.key === key);

/** Arquivos por parte (partitura distribuída) das obras em destaque. */
const DISTRIBUTED = {
  guarani: [
    ['Grade', null, null],
    ['Violino 1', 'violino', '1'],
    ['Violino 2', 'violino', '2'],
    ['Viola', 'viola', null],
    ['Violoncelo', 'violoncelo', null],
    ['Contrabaixo', 'contrabaixo', null],
    ['Flauta', 'flauta', null],
    ['Oboé', 'oboe', null],
    ['Clarinete 1', 'clarinete', '1'],
    ['Clarinete 2', 'clarinete', '2'],
    ['Fagote', 'fagote', null],
    ['Trompa', 'trompa', null],
    ['Trompete 1', 'trompete', '1'],
    ['Trompete 2', 'trompete', '2'],
    ['Trombone', 'trombone', null],
    ['Tuba', 'tuba', null],
    ['Percussão', 'percussao', null],
  ],
  noitefeliz: [
    ['Grade', null, null],
    ['Violino 1', 'violino', '1'],
    ['Violino 2', 'violino', '2'],
    ['Viola', 'viola', null],
    ['Violoncelo', 'violoncelo', null],
    ['Flauta', 'flauta', null],
    ['Clarinete 1', 'clarinete', '1'],
    ['Trompete 1', 'trompete', '1'],
    ['Trombone', 'trombone', null],
  ],
};

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

function todayInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return new Date(`${parts}T00:00:00Z`);
}
const TODAY = todayInSaoPaulo();
const WEEK_START = new Date(TODAY.getTime() - TODAY.getUTCDay() * 86400000); // domingo

function dayString(base, offsetDays) {
  return new Date(base.getTime() + offsetDays * 86400000).toISOString().slice(0, 10);
}
function at(base, offsetDays, hhmm) {
  return `${dayString(base, offsetDays)}T${hhmm}:00${TZ_OFFSET}`;
}
function addMinutes(iso, minutes) {
  const date = new Date(new Date(iso).getTime() + minutes * 60000);
  return date.toISOString();
}

// ---------------------------------------------------------------------------
// PDF de partitura fictícia
// ---------------------------------------------------------------------------

async function buildScorePdf(title, subtitle, pages) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${title} (${subtitle})`);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.1);
  let measure = 1;
  for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
    const page = pdf.addPage([595, 842]);
    let y = 790;
    if (pageNumber === 1) {
      page.drawText(title, { x: 50, y, size: 20, font: bold, color: ink });
      page.drawText(subtitle, { x: 50, y: y - 22, size: 13, font, color: ink });
      y -= 56;
    }
    for (let system = 0; y > 90; system += 1) {
      for (let line = 0; line < 5; line += 1) {
        page.drawLine({ start: { x: 50, y: y - line * 7 }, end: { x: 545, y: y - line * 7 }, thickness: 0.6, color: ink });
      }
      for (let bar = 0; bar <= 4; bar += 1) {
        const x = 50 + bar * 123.75;
        page.drawLine({ start: { x, y }, end: { x, y: y - 28 }, thickness: 0.8, color: ink });
        if (bar < 4) {
          page.drawText(String(measure), { x: x + 2, y: y + 5, size: 8, font, color: ink });
          for (let note = 0; note < 4; note += 1) {
            const noteY = y - 3.5 * ((measure + note * 3 + system) % 9);
            page.drawEllipse({ x: x + 20 + note * 26, y: noteY, xScale: 4, yScale: 3, color: ink });
          }
          measure += 1;
        }
      }
      y -= 70;
    }
  }
  return Buffer.from(await pdf.save());
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

async function clean(storage) {
  const { data } = await storage.list(`${ORG}/pieces`, { limit: 1000 });
  for (const folder of data ?? []) {
    const { data: files } = await storage.list(`${ORG}/pieces/${folder.name}`, { limit: 1000 });
    const keys = (files ?? []).map((f) => `${ORG}/pieces/${folder.name}/${f.name}`);
    if (keys.length) await storage.remove(keys);
  }
  runSql(`
    BEGIN;
    DELETE FROM organizations WHERE id = '${ORG}';
    DELETE FROM legal_acceptances WHERE user_id = '${USER}';
    DELETE FROM profiles WHERE id = '${USER}';
    DELETE FROM auth.users WHERE id = '${USER}';
    COMMIT;
  `);
  console.log('✔ Carga de demonstração removida.');
}

async function main() {
  const { apiUrl, serviceKey } = readLocalSupabaseEnv();
  const supabase = createClient(apiUrl, serviceKey, { auth: { persistSession: false } });
  const storage = supabase.storage.from(BUCKET);

  if (process.argv.includes('--clean')) {
    await clean(storage);
    return;
  }
  console.log(`→ Supabase local: ${apiUrl}`);

  // Arquivos das obras com partes distribuídas.
  const fileRows = [];
  const fileLinkRows = [];
  let fileSeq = 0;
  for (const [pieceKey, files] of Object.entries(DISTRIBUTED)) {
    const p = piece(pieceKey);
    for (const [index, [label, partKey, divisionLabel]] of files.entries()) {
      fileSeq += 1;
      const fileId = id('0a', fileSeq);
      const name = `${p.title}_${label}.pdf`
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9.]+/g, '_');
      const key = `${ORG}/pieces/${p.id}/${fileId}-${name}`;
      const pdf = await buildScorePdf(p.title, `${label} · ${p.composer}`, label === 'Grade' ? 6 : 3);
      const { error } = await storage.upload(key, pdf, { contentType: 'application/pdf', upsert: true });
      if (error) fail(`Falha ao enviar ${key}: ${error.message}`);
      fileRows.push([q(fileId), q(ORG), q(p.id), q('score'), q(key), q('application/pdf'), q(name), pdf.length, q(label), index]);
      if (partKey) {
        const pt = part(partKey);
        const division = divisionLabel ? pt.divisions.find((d) => d.label === divisionLabel) : null;
        fileLinkRows.push([q(id('0b', fileSeq)), q(ORG), q(fileId), q(pt.id), q(division?.id ?? null)]);
      }
    }
  }
  console.log(`✔ ${fileSeq} PDFs enviados`);

  // Músicos e atribuições.
  const musicianRows = MUSICIANS.map((m) => {
    let birth = m.birth;
    if (birth.startsWith('semana:')) {
      const offset = Number(birth.split(':')[1]);
      birth = `2006-${dayString(WEEK_START, offset).slice(5)}`;
    }
    return [q(m.id), q(ORG), q(m.name), q(birth), m.name === 'Rafael Moreira' ? q(USER) : 'NULL', m.name === 'Rafael Moreira' ? q('maestro@aurora.local') : 'NULL'];
  });
  let assignmentSeq = 0;
  const assignmentRow = (musicianId, groupKey, sectionName, partKey, divisionLabel, role) => {
    assignmentSeq += 1;
    const pt = partKey ? part(partKey) : null;
    void divisionLabel;
    return [
      q(id('0c', assignmentSeq)),
      q(ORG),
      q(musicianId),
      q(GROUPS[groupKey].id),
      q(sectionName ? section(groupKey, sectionName).id : null),
      q(pt?.id ?? null),
      q(role),
    ];
  };
  const assignmentRows = [
    ...MUSICIANS.map((m) => assignmentRow(m.id, m.group, m.section, m.part, m.division, m.role)),
    ...EXTRA_ASSIGNMENTS.map(([name, g, s, p, d, role]) =>
      assignmentRow(MUSICIANS.find((m) => m.name === name).id, g, s, p, d, role),
    ),
  ];

  // Agenda: semana atual (domingo a sábado), próximas semanas e histórico.
  const events = [];
  let eventSeq = 0;
  const addEvent = (type, title, startsAt, minutes, location, groups, program = [], status = 'planned') => {
    eventSeq += 1;
    events.push({ id: id('0d', eventSeq), type, title, startsAt, endsAt: addMinutes(startsAt, minutes), location, groups, program, status });
    return events.at(-1);
  };

  for (const week of [-1, 0, 1, 2]) {
    const base = week * 7;
    addEvent('aula', 'Aula da Turma de Iniciação', at(WEEK_START, base + 1, '18:00'), 90, 'Sala 2', ['iniciacao']);
    addEvent('naipe', 'Ensaio de naipe: Cordas', at(WEEK_START, base + 2, '19:00'), 120, 'Sala de ensaio', ['orquestra']);
    addEvent('ensaio', 'Ensaio da Orquestra', at(WEEK_START, base + 3, '19:30'), 150, 'Auditório', ['orquestra'],
      ['guarani', 'noitefeliz', 'aleluia', 'carinhoso']);
    addEvent('aula', 'Aula da Turma de Iniciação', at(WEEK_START, base + 4, '18:00'), 90, 'Sala 2', ['iniciacao']);
    addEvent('ensaio', 'Ensaio da Banda', at(WEEK_START, base + 6, '09:00'), 180, 'Auditório', ['banda'],
      ['doiscoracoes', 'radetzky', 'noitefeliz', 'brasileirinho']);
  }
  addEvent('naipe', 'Ensaio de naipe: Metais', at(WEEK_START, 5, '19:00'), 120, 'Sala de ensaio', ['orquestra']);
  addEvent('apresentacao', 'Concerto de Natal', at(WEEK_START, 14, '19:00'), 120, 'Teatro Municipal', ['orquestra'],
    ['guarani', 'jesusalegria', 'aleluia', 'noitefeliz', 'carinhoso', 'aquarela']);
  addEvent('apresentacao', 'Cantata de Natal na Praça', at(WEEK_START, 20, '20:00'), 90, 'Praça Central', ['orquestra', 'banda'],
    ['noitefeliz', 'aleluia', 'jesusalegria']);
  addEvent('apresentacao', 'Recital da Iniciação', at(WEEK_START, 6, '15:00'), 60, 'Auditório', ['iniciacao'],
    ['odeAlegria', 'asaBranca', 'noitefeliz']);

  // Histórico: apresentações passadas com o programa executado.
  const HISTORY = [
    [-200, 'Concerto de Outono', ['orquestra'], ['beethoven5', 'novomundo', 'danubio', 'carinhoso']],
    [-180, 'Desfile cívico', ['banda'], ['doiscoracoes', 'batistadeMello', 'radetzky']],
    [-160, 'Concerto didático nas escolas', ['orquestra'], ['guarani', 'canon', 'brasileirinho', 'odeAlegria']],
    [-140, 'Festival de Inverno', ['orquestra'], ['novomundo', 'elgar', 'aquarela', 'carinhoso']],
    [-120, 'Retreta na praça', ['banda'], ['doiscoracoes', 'brasileirinho', 'carinhoso', 'asaBranca']],
    [-98, 'Concerto Música Brasileira', ['orquestra', 'banda'], ['guarani', 'brasileirinho', 'carinhoso', 'aquarela', 'asaBranca']],
    [-84, 'Formatura municipal', ['banda'], ['elgar', 'batistadeMello', 'radetzky']],
    [-70, 'Concerto de Primavera', ['orquestra'], ['danubio', 'canon', 'beethoven5', 'aquarela']],
    [-56, 'Desfile de 7 de Setembro', ['banda'], ['doiscoracoes', 'batistadeMello', 'radetzky', 'elgar']],
    [-42, 'Concerto didático nas escolas', ['orquestra'], ['guarani', 'odeAlegria', 'brasileirinho', 'canon']],
    [-28, 'Aniversário da cidade', ['orquestra', 'banda'], ['guarani', 'elgar', 'aquarela', 'radetzky']],
    [-14, 'Concerto Beneficente', ['orquestra'], ['novomundo', 'jesusalegria', 'carinhoso', 'danubio']],
  ];
  for (const [offset, title, groups, program] of HISTORY) {
    addEvent('apresentacao', title, at(TODAY, offset, '19:00'), 120, 'Teatro Municipal', groups, program, 'performed');
  }

  const eventRows = events.map((e) => [
    q(e.id), q(ORG), q(EVENT_TYPES[e.type].id), q(e.title), q(e.startsAt), q(e.endsAt), q(e.location), q(USER),
  ]);
  const eventGroupRows = events.flatMap((e) => e.groups.map((g) => [q(ORG), q(e.id), q(GROUPS[g].id)]));
  let programSeq = 0;
  const programRows = events.flatMap((e) =>
    e.program.map((key, index) => {
      programSeq += 1;
      const performed = e.status === 'performed' || new Date(e.startsAt) < TODAY;
      return [q(id('0e', programSeq)), q(ORG), q(e.id), q(piece(key).id), index + 1, q(performed ? 'performed' : 'planned')];
    }),
  );
  const lastRehearsal = events.find((e) => e.title === 'Ensaio da Orquestra' && new Date(e.startsAt) < TODAY);
  const absenceRows = ['Larissa Ribeiro', 'Felipe Cardoso'].map((name, index) => [
    q(id('0f', index + 1)), q(ORG), q(lastRehearsal.id), q(MUSICIANS.find((m) => m.name === name).id), q(USER),
  ]);

  const instrumentRows = INSTRUMENTS.map((i) => [
    q(i.id), q(ORG), q(part(i.part).id), q(i.name), q(i.tag), q(i.brand), q(i.model), q(i.size), i.value, q(i.condition), q(i.status),
  ]);
  const loanRows = LOANS.map((l) => {
    const created = at(TODAY, -l.daysAgo, '10:00');
    const open = l.status !== 'pending_acceptance';
    const returned = l.status === 'returned' ? at(TODAY, -40, '10:00') : null;
    return [
      q(l.id), q(l.instrument.id), q(MUSICIANS.find((m) => m.name === l.musician).id), q(l.status),
      q(l.dueIn === null ? null : dayString(TODAY, l.dueIn)), q(created), q(open ? created : null), q(returned),
    ];
  });

  const sql = `
BEGIN;

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) VALUES (
  '${USER}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'maestro@aurora.local',
  crypt('aurora-demo', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{"display_name":"Rafael Moreira"}',
  now(), now(), '', '', '', ''
) ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
VALUES ('${USER}', '${USER}', '{"sub":"${USER}","email":"maestro@aurora.local"}', 'email', '${USER}', now(), now(), now())
ON CONFLICT (provider, provider_id) DO NOTHING;

INSERT INTO profiles (id, display_name, email, theme) VALUES ('${USER}', 'Rafael Moreira', 'maestro@aurora.local', 'light')
ON CONFLICT (id) DO NOTHING;

INSERT INTO legal_acceptances (user_id, scope, organization_id, document_type, document_version, context)
SELECT '${USER}', scope, organization_id, document_type, document_version, context
FROM legal_acceptances
WHERE user_id = '5eed0001-0000-4000-8000-000000000001' AND scope = 'platform'
  AND NOT EXISTS (SELECT 1 FROM legal_acceptances WHERE user_id = '${USER}');

INSERT INTO organizations (id, name, slug, plan_id, time_zone)
VALUES ('${ORG}', 'Orquestra Jovem Aurora', 'aurora', (SELECT id FROM plans WHERE slug = 'gratuito'), 'America/Sao_Paulo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO memberships (organization_id, user_id, access_role) VALUES ('${ORG}', '${USER}', 'owner')
ON CONFLICT (organization_id, user_id) DO NOTHING;

SELECT set_config('request.jwt.claims', '{"sub":"${USER}","role":"authenticated"}', true);

-- Tipos de evento e categorias próprios (troca os padrões semeados na criação da org).
DELETE FROM event_types WHERE organization_id = '${ORG}' AND id::text NOT LIKE 'de%'
  AND NOT EXISTS (SELECT 1 FROM events WHERE events.type_id = event_types.id);
INSERT INTO event_types (id, organization_id, name, kind, sort_order, color) VALUES
  ${values(Object.values(EVENT_TYPES).map((t, i) => [q(t.id), q(ORG), q(t.name), q(t.kind), i + 1, q(t.color)]))}
ON CONFLICT (id) DO NOTHING;

DELETE FROM piece_categories WHERE organization_id = '${ORG}' AND id::text NOT LIKE 'de%'
  AND NOT EXISTS (SELECT 1 FROM pieces WHERE pieces.category_id = piece_categories.id);
INSERT INTO piece_categories (id, organization_id, name, slug, sort_order, color) VALUES
  ${values(Object.values(CATEGORIES).map((c, i) => [q(c.id), q(ORG), q(c.name), q(c.slug), i + 1, q(c.color)]))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO groups (id, organization_id, name, kind, sort_order) VALUES
  ${values(Object.values(GROUPS).map((g, i) => [q(g.id), q(ORG), q(g.name), q(g.kind), i + 1]))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO parts (id, organization_id, name, kind, sort_order) VALUES
  ${values(PARTS.map((p, i) => [q(p.id), q(ORG), q(p.name), q('instrument'), i + 1]))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO part_divisions (id, organization_id, part_id, name, sort_order) VALUES
  ${values(PARTS.flatMap((p) => p.divisions.map((d, i) => [q(d.id), q(ORG), q(p.id), q(d.label), i + 1])))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO sections (id, organization_id, group_id, name, sort_order) VALUES
  ${values(SECTIONS.map((s, i) => [q(s.id), q(ORG), q(GROUPS[s.group].id), q(s.name), i + 1]))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO section_parts (section_id, part_id, organization_id) VALUES
  ${values(SECTIONS.flatMap((s) => s.parts.map((pk) => [q(s.id), q(part(pk).id), q(ORG)])))}
ON CONFLICT DO NOTHING;

INSERT INTO musicians (id, organization_id, full_name, birth_date, user_id, email) VALUES
  ${values(musicianRows)}
ON CONFLICT (id) DO UPDATE SET birth_date = EXCLUDED.birth_date;

INSERT INTO assignments (id, organization_id, musician_id, group_id, section_id, part_id, ensemble_role)
SELECT v.id::uuid, v.org::uuid, v.musician::uuid, v.grp::uuid, v.sec::uuid, v.prt::uuid, v.role::ensemble_role FROM (VALUES
  ${values(assignmentRows)}
) AS v(id, org, musician, grp, sec, prt, role)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pieces (id, organization_id, title, category_id, composer, file_access_scope, file_organization) VALUES
  ${values(PIECES.map((p) => [q(p.id), q(ORG), q(p.title), q(CATEGORIES[p.category].id), q(p.composer), q('own_parts'), q(DISTRIBUTED[p.key] ? 'distributed' : 'single')]))}
ON CONFLICT (id) DO NOTHING;

INSERT INTO piece_groups (organization_id, piece_id, group_id) VALUES
  ${values(PIECES.flatMap((p) => p.groups.map((g) => [q(ORG), q(p.id), q(GROUPS[g].id)])))}
ON CONFLICT DO NOTHING;

INSERT INTO piece_files (id, organization_id, piece_id, kind, storage_key, mime_type, original_name, byte_size, title, sort_order) VALUES
  ${values(fileRows)}
ON CONFLICT (id) DO UPDATE SET byte_size = EXCLUDED.byte_size, storage_key = EXCLUDED.storage_key;

INSERT INTO piece_file_part_links (id, organization_id, piece_file_id, part_id, part_division_id) VALUES
  ${values(fileLinkRows)}
ON CONFLICT (id) DO NOTHING;

INSERT INTO events (id, organization_id, type_id, title, starts_at, ends_at, location, created_by) VALUES
  ${values(eventRows)}
ON CONFLICT (id) DO UPDATE SET starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, title = EXCLUDED.title;

INSERT INTO event_groups (organization_id, event_id, group_id) VALUES
  ${values(eventGroupRows)}
ON CONFLICT DO NOTHING;

INSERT INTO program_items (id, organization_id, event_id, piece_id, sort_order, status)
SELECT v.id::uuid, v.org::uuid, v.ev::uuid, v.pc::uuid, v.so, v.st::program_item_status FROM (VALUES
  ${values(programRows)}
) AS v(id, org, ev, pc, so, st)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status;

INSERT INTO event_absences (id, organization_id, event_id, musician_id, marked_by) VALUES
  ${values(absenceRows)}
ON CONFLICT (id) DO NOTHING;

INSERT INTO instruments (id, organization_id, part_id, name, asset_tag, brand, model, size, estimated_value, condition, status)
SELECT v.id::uuid, v.org::uuid, v.prt::uuid, v.name, v.tag, v.brand, v.model, v.size, v.val, v.cond::instrument_condition, v.st::instrument_status
FROM (VALUES
  ${values(instrumentRows)}
) AS v(id, org, prt, name, tag, brand, model, size, val, cond, st)
ON CONFLICT (id) DO NOTHING;

INSERT INTO instrument_loans (
  id, organization_id, instrument_id, musician_id, musician_name_snapshot, status, due_on,
  checkout_condition, term_title, term_markdown, term_version, created_by, created_at,
  activated_at, returned_at, returned_by, return_condition
)
SELECT
  v.id::uuid, '${ORG}', i.id, m.id, m.full_name, v.st::instrument_loan_status, v.due::date,
  i.condition, default_instrument_loan_terms_title(),
  replace(replace(replace(default_instrument_loan_terms_markdown(),
    '{{organizacao}}', 'Orquestra Jovem Aurora'), '{{musico}}', m.full_name), '{{instrumento}}', i.name),
  0, '${USER}', v.created::timestamptz, v.activated::timestamptz, v.returned::timestamptz,
  CASE WHEN v.returned IS NULL THEN NULL ELSE '${USER}'::uuid END,
  CASE WHEN v.returned IS NULL THEN NULL ELSE 'good'::instrument_condition END
FROM (VALUES
  ${values(loanRows)}
) AS v(id, instrument, musician, st, due, created, activated, returned)
JOIN instruments i ON i.id = v.instrument::uuid
JOIN musicians m ON m.id = v.musician::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO instrument_loan_acceptances (organization_id, loan_id, method, signer_name, registered_by, term_version, term_hash, accepted_at)
SELECT l.organization_id, l.id, 'in_person', l.musician_name_snapshot, '${USER}', l.term_version,
  instrument_loan_term_hash(l.term_title, l.term_markdown), l.activated_at
FROM instrument_loans l
WHERE l.organization_id = '${ORG}' AND l.status IN ('active', 'returned')
ON CONFLICT (loan_id) DO NOTHING;

COMMIT;
`;
  runSql(sql);
  console.log(`✔ Orquestra Jovem Aurora: ${MUSICIANS.length} músicos, ${PIECES.length} obras, ${events.length} eventos, ${INSTRUMENTS.length} instrumentos.`);
  console.log('  Conta: maestro@aurora.local / aurora-demo (slug "aurora")');
}

main().catch((error) => fail(error instanceof Error ? (error.stack ?? error.message) : String(error)));
