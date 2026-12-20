/**
 * Gera, a partir de um desenho e de um texto só, os ícones do app (logo, Android
 * e loja) e a página pública da política de privacidade.
 *
 * Uso: `npm run leitor:assets` na raiz, depois de mudar o desenho ou o texto.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = join(APP, 'android/app/src/main/res');

async function save(path, content) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

// --- Ícone: a letra sobre a pauta, na família do eMusical. Medidas em 512 x 512. ---

const SIZE = 512;
const NAVY = '#0E2A4E';
const SKY = '#76CEFE';
const BLUE = '#008FDB';
const GRADIENT_RADIUS = 440;
const LETTER =
  'M190 87H224V353H366V381A44 44 0 0 1 322 425H190A44 44 0 0 1 146 381V131A44 44 0 0 1 190 87Z';
const STAFF = [124, 190.5, 257, 323.5, 390];
const STAFF_HALF = 5.25;
/** As linhas param antes da letra. */
const GAP = 8;
const LETTER_LEFT = 146;
const STEM_RIGHT = 224;
const FOOT_RIGHT = 366;

/** As linhas da pauta, de uma borda à outra. */
function staffPath(from, to) {
  return STAFF.flatMap((y, index) => {
    const right = index === STAFF.length - 1 ? FOOT_RIGHT : STEM_RIGHT;
    return [
      [from, LETTER_LEFT - GAP],
      [right + GAP, to],
    ].map(([a, b]) => `M${a} ${y - STAFF_HALF}H${b}V${y + STAFF_HALF}H${a}Z`);
  }).join('');
}

function logoSvg(cornerRadius) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <radialGradient id="fundo" gradientUnits="userSpaceOnUse" cx="256" cy="0" r="${GRADIENT_RADIUS}">
      <stop offset="0" stop-color="${SKY}"/>
      <stop offset="1" stop-color="${BLUE}"/>
    </radialGradient>
    <clipPath id="borda"><rect width="${SIZE}" height="${SIZE}" rx="${cornerRadius}"/></clipPath>
  </defs>
  <g clip-path="url(#borda)">
    <rect width="${SIZE}" height="${SIZE}" fill="url(#fundo)"/>
    <path fill="#fff" fill-opacity=".7" d="${staffPath(0, SIZE)}"/>
    <path fill="${NAVY}" d="${LETTER}"/>
  </g>
</svg>
`;
}

const GENERATED = '<!-- Gerado por apps/leitor/scripts/generate-assets.mjs. -->';
/** Ícone adaptativo: 108 dp, dos quais os 72 centrais aparecem. */
const SCALE = 72 / SIZE;
const INSET = 18;
const BLEED = INSET / SCALE;

const vector = (body) => `<?xml version="1.0" encoding="utf-8"?>
${GENERATED}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${body}
</vector>
`;

const foreground = (letterColor, staffAlpha) =>
  vector(`    <group
        android:scaleX="${SCALE}"
        android:scaleY="${SCALE}"
        android:translateX="${INSET}"
        android:translateY="${INSET}">
        <path
            android:fillAlpha="${staffAlpha}"
            android:fillColor="#FFFFFF"
            android:pathData="${staffPath(-BLEED, SIZE + BLEED)}" />
        <path
            android:fillColor="${letterColor}"
            android:pathData="${LETTER}" />
    </group>`);

const background = vector(`    <path android:pathData="M0 0H108V108H0Z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="54"
                android:centerY="${INSET}"
                android:gradientRadius="${GRADIENT_RADIUS * SCALE}"
                android:startColor="${SKY}"
                android:endColor="${BLUE}" />
        </aapt:attr>
    </path>`);

const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
${GENERATED}
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>
</adaptive-icon>
`;

async function generateIcons() {
  const square = logoSvg(76);
  const round = logoSvg(SIZE / 2);
  const png = (svg, size) =>
    sharp(Buffer.from(svg), { density: 288 }).resize(size, size).png().toBuffer();

  await save(join(APP, 'public/logo.svg'), square);
  await save(join(RES, 'drawable/ic_launcher_background.xml'), background);
  await save(join(RES, 'drawable/ic_launcher_foreground.xml'), foreground(NAVY, 0.7));
  await save(join(RES, 'drawable/ic_launcher_monochrome.xml'), foreground('#FFFFFF', 0.5));
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    await save(join(RES, `mipmap-anydpi-v26/${name}.xml`), adaptiveIcon);
  }
  // Android 7, anterior ao ícone adaptativo.
  for (const [density, size] of Object.entries({
    mdpi: 48,
    hdpi: 72,
    xhdpi: 96,
    xxhdpi: 144,
    xxxhdpi: 192,
  })) {
    await save(join(RES, `mipmap-${density}/ic_launcher.png`), await png(square, size));
    await save(join(RES, `mipmap-${density}/ic_launcher_round.png`), await png(round, size));
  }
  // A Play Store arredonda os cantos por conta própria.
  await save(join(APP, 'loja/icone-512.png'), await png(logoSvg(0), 512));
}

// --- Política de privacidade ---

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inline = (text) =>
  escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** Só o que o texto usa: títulos, listas, parágrafos e negrito. */
function markdownToHtml(markdown) {
  return markdown
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      if (block.startsWith('## ')) {
        return `<h2>${inline(block.slice(3))}</h2>`;
      }
      if (block.startsWith('- ')) {
        const items = block.split('\n').map((line) => `  <li>${inline(line.slice(2))}</li>`);
        return `<ul>\n${items.join('\n')}\n</ul>`;
      }
      return `<p>${inline(block)}</p>`;
    })
    .join('\n');
}

async function generatePrivacyPage() {
  const markdown = await readFile(join(APP, 'src/legal/privacidade.md'), 'utf8');
  const page = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Política de Privacidade – Leitor Musical</title>
<style>
:root { color-scheme: light dark; --bg: #f0f1f4; --surface: #fff; --text: #18181b; --muted: #52525b; --border: #d0d3da; }
@media (prefers-color-scheme: dark) { :root { --bg: #09090b; --surface: #18181b; --text: #f4f4f5; --muted: #a1a1aa; --border: #27272a; } }
body { margin: 0; padding: 1.5rem 1rem; background: var(--bg); color: var(--muted); font: 1rem/1.6 Inter, system-ui, sans-serif; }
main { max-width: 42rem; margin: 0 auto; padding: 1.5rem; background: var(--surface); border: 1px solid var(--border); border-radius: .75rem; }
h1, h2, strong { color: var(--text); }
h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; }
h2 { margin: 2rem 0 .5rem; font-size: 1.125rem; }
p, ul { margin: .75rem 0; }
ul { padding-left: 1.25rem; }
</style>
</head>
<body>
<!-- Gerado por apps/leitor/scripts/generate-assets.mjs a partir de apps/leitor/src/legal/privacidade.md. -->
<main>
<h1>Política de Privacidade do Leitor Musical</h1>
${markdownToHtml(markdown)}
</main>
</body>
</html>
`;
  // `/site/` é a pasta de arquivos estáticos do site, fora das rotas do Planner.
  await save(join(APP, '../../public/site/leitor-musical-privacidade.html'), page);
}

await generateIcons();
await generatePrivacyPage();
