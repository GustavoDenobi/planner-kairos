/**
 * Ícones e tela de abertura do app Android, e as imagens da ficha da Play Store.
 * Parte do desenho de `public/logo.svg`. Uso: node scripts/generate-android-assets.mjs
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BLUE = '#31b7ff';
const NAVY = '#0e2a4e';
const SIZE = 401.92;
const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const letter = readFileSync('public/logo.svg', 'utf8').match(/<path[^>]* d="([^"]+)"/)[1];
const svg = (view, body) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${body}</svg>`);
const full = `0 0 ${SIZE} ${SIZE}`;
const logo = `<rect width="${SIZE}" height="${SIZE}" rx="58.36" fill="${BLUE}"/><path fill="${NAVY}" d="${letter}"/>`;
const flat = `<rect width="${SIZE}" height="${SIZE}" fill="${BLUE}"/><path fill="${NAVY}" d="${letter}"/>`;

// Ícone adaptativo: 108dp, com os 72dp centrais visíveis. A haste do P segue até a borda.
const margin = SIZE / 4;
const adaptive = (color) =>
  svg(
    `${-margin} ${-margin} ${SIZE * 1.5} ${SIZE * 1.5}`,
    `<path fill="${color}" d="${letter}"/><rect x="103.33" y="400" width="66.42" height="${margin + 2}" fill="${color}"/>`,
  );
const half = SIZE / 2;
const round = svg(
  full,
  `<clipPath id="c"><circle cx="${half}" cy="${half}" r="${half}"/></clipPath><g clip-path="url(#c)">${flat}</g>`,
);
// Abertura: 288dp, com um círculo central de 192dp garantido; o logo ocupa 120dp.
const splashSide = (SIZE * 288) / 120;
const splashOffset = -(splashSide - SIZE) / 2;
const splash = svg(`${splashOffset} ${splashOffset} ${splashSide} ${splashSide}`, logo);

async function png(source, size, file) {
  mkdirSync(path.dirname(file), { recursive: true });
  await sharp(source, { density: 200 }).resize(size, size).png().toFile(file);
}

await Promise.all(
  Object.entries(DENSITIES).flatMap(([name, scale]) => [
    png(svg(full, logo), 48 * scale, `${RES}/mipmap-${name}/ic_launcher.png`),
    png(round, 48 * scale, `${RES}/mipmap-${name}/ic_launcher_round.png`),
    png(adaptive(NAVY), 108 * scale, `${RES}/mipmap-${name}/ic_launcher_foreground.png`),
    png(adaptive('#000'), 108 * scale, `${RES}/mipmap-${name}/ic_launcher_monochrome.png`),
    png(splash, 288 * scale, `${RES}/drawable-${name}/splash_icon.png`),
  ]),
);

await png(svg(full, flat), 512, 'play-store/icone-512.png');
const banner = svg(
  '0 0 1024 500',
  `<rect width="1024" height="500" fill="${BLUE}"/>
   <g transform="translate(96 125) scale(${250 / SIZE})"><rect width="${SIZE}" height="${SIZE}" rx="58.36" fill="${NAVY}"/><path fill="${BLUE}" d="${letter}"/></g>
   <g font-family="Ubuntu, 'Segoe UI', sans-serif" fill="${NAVY}">
     <text x="396" y="245" font-size="70" font-weight="700">Planner Musical</text>
     <text x="399" y="304" font-size="31">Repertório, agenda e partituras do grupo</text>
   </g>`,
);
await sharp(banner)
  .resize(1024, 500)
  .flatten({ background: BLUE })
  .png()
  .toFile('play-store/banner-1024x500.png');
console.log('Ícones, tela de abertura e imagens da loja gerados.');
