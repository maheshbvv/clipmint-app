#!/usr/bin/env node
// Make Clipmint's 9 caption styles available in FilmCraft.
//
// Builds one FilmCraft graphics template (.fcgt) per Clipmint caption style and
// writes it to FilmCraft's "Graphics Templates" folder. FilmCraft shows these
// templates in Essential Graphics > Templates, category "Clipmint".
//
// Usage: node scripts/filmcraft-caption-styles.mjs [--out <folder>]
//
// The fonts are embedded in each template, so FilmCraft does not need them
// installed on the computer. They are downloaded once into scripts/filmcraft-fonts.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONT_DIR = path.join(ROOT, 'scripts', 'filmcraft-fonts');
const TPS = 254016000000; // FilmCraft ticks per second
const CANVAS = [1080, 1920];

const FONTS = {
  'Montserrat-Black.ttf': 'https://github.com/JulietaUla/Montserrat/raw/master/fonts/ttf/Montserrat-Black.ttf',
  'Montserrat-ExtraBold.ttf': 'https://github.com/JulietaUla/Montserrat/raw/master/fonts/ttf/Montserrat-ExtraBold.ttf',
  'Poppins-ExtraBold.ttf': 'https://github.com/google/fonts/raw/main/ofl/poppins/Poppins-ExtraBold.ttf',
  'Poppins-Bold.ttf': 'https://github.com/google/fonts/raw/main/ofl/poppins/Poppins-Bold.ttf',
  'ArchivoBlack-Regular.ttf': 'https://github.com/google/fonts/raw/main/ofl/archivoblack/ArchivoBlack-Regular.ttf',
  'LuckiestGuy-Regular.ttf': 'https://github.com/google/fonts/raw/main/apache/luckiestguy/LuckiestGuy-Regular.ttf',
  'BebasNeue-Regular.ttf': 'https://github.com/google/fonts/raw/main/ofl/bebasneue/BebasNeue-Regular.ttf',
  'PermanentMarker-Regular.ttf': 'https://github.com/google/fonts/raw/main/apache/permanentmarker/PermanentMarker-Regular.ttf',
  'Figtree-Bold.ttf': 'https://github.com/erikdkennedy/figtree/raw/master/fonts/ttf/Figtree-Bold.ttf',
};

// The 9 caption styles from web/app.js (TEMPLATES), mapped to FilmCraft text layers.
// size / widths are in pixels on a 1080x1920 canvas, computed the same way as the
// web renderer (W * 0.088 * T.scale, stroke = size * T.stroke).
const STYLES = [
  {
    key: 'hustle', name: 'Hustle', text: 'YOUR CAPTION',
    font: { family: 'Montserrat', style: 'Black', file: 'Montserrat-Black.ttf', license: 'OFL-1.1' },
    size: 95, caps: true, fill: '#ffffff', stroke: 19, strokeColor: '#000000',
    shadow: { color: '#000000', opacity: 55, blur: 24, distance: 6 },
    description: 'Bold uppercase Montserrat with a thick black outline and shadow. Yellow and green keyword highlights in Clipmint.',
  },
  {
    key: 'bounce', name: 'Bounce', text: 'YOUR CAPTION',
    font: { family: 'Luckiest Guy', style: 'Regular', file: 'LuckiestGuy-Regular.ttf', license: 'Apache-2.0' },
    size: 106, caps: true, fill: '#ffffff', stroke: 25, strokeColor: '#000000', rotation: -2,
    shadow: { color: '#000000', opacity: 55, blur: 27, distance: 10 },
    description: 'Chunky tilted Luckiest Guy caps with a heavy outline and soft shadow.',
  },
  {
    key: 'highlight', name: 'Highlighter', text: 'YOUR CAPTION',
    font: { family: 'Archivo Black', style: 'Regular', file: 'ArchivoBlack-Regular.ttf', license: 'OFL-1.1' },
    size: 95, caps: true, fill: '#000000', stroke: 0,
    background: { color: '#a6ff00', opacity: 100, radius: 17, size: 14 },
    description: 'Black Archivo Black caps on a lime highlighter block.',
  },
  {
    key: 'neon', name: 'Neon', text: 'Your caption here',
    font: { family: 'Poppins', style: 'ExtraBold', file: 'Poppins-ExtraBold.ttf', license: 'OFL-1.1' },
    size: 95, caps: false, fill: '#ffffff', stroke: 0,
    shadow: { color: '#00e5ff', opacity: 90, blur: 48, distance: 0 },
    description: 'Poppins ExtraBold with a cyan neon glow.',
  },
  {
    key: 'deepdive', name: 'Deep Dive', text: 'your caption here',
    font: { family: 'Poppins', style: 'Bold', file: 'Poppins-Bold.ttf', license: 'OFL-1.1' },
    size: 82, caps: false, fill: '#ffffff', stroke: 0,
    shadow: { color: '#000000', opacity: 55, blur: 20, distance: 5 },
    description: 'Lowercase Poppins Bold, smaller and calmer, for longer lines.',
  },
  {
    key: 'karaoke', name: 'Karaoke', text: 'Your caption here',
    font: { family: 'Montserrat', style: 'ExtraBold', file: 'Montserrat-ExtraBold.ttf', license: 'OFL-1.1' },
    size: 86, caps: false, fill: '#ffffff', stroke: 14, strokeColor: '#000000',
    description: 'Montserrat ExtraBold with a clean black outline.',
  },
  {
    key: 'cinema', name: 'Cinema', text: 'YOUR CAPTION HERE',
    font: { family: 'Bebas Neue', style: 'Regular', file: 'BebasNeue-Regular.ttf', license: 'OFL-1.1' },
    size: 128, caps: true, fill: '#ffffff', stroke: 0, tracking: 40,
    shadow: { color: '#000000', opacity: 55, blur: 32, distance: 10 },
    description: 'Tall Bebas Neue caps with wide tracking and a cinematic shadow.',
  },
  {
    key: 'marker', name: 'Marker', text: 'Your caption here',
    font: { family: 'Permanent Marker', style: 'Regular', file: 'PermanentMarker-Regular.ttf', license: 'Apache-2.0' },
    size: 95, caps: false, fill: '#ffffff', stroke: 13, strokeColor: '#000000',
    description: 'Handwritten Permanent Marker with a black outline.',
  },
  {
    key: 'clean', name: 'Clean', text: 'Your caption here',
    font: { family: 'Figtree', style: 'Bold', file: 'Figtree-Bold.ttf', license: 'OFL-1.1' },
    size: 74, caps: false, fill: '#ffffff', stroke: 0,
    background: { color: '#000000', opacity: 62, radius: 26, size: 16 },
    description: 'Figtree Bold on a soft black pill, easy to read on any video.',
  },
];

function defaultOutDir() {
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'FilmCraft', 'Graphics Templates');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'FilmCraft', 'Graphics Templates');
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'filmcraft', 'Graphics Templates');
}

function hexToColor(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [0, 0, 0, 1];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255, 1];
}
const choice = (n) => ({ value: { Choice: n } });
const bool = (b) => ({ value: { Bool: !!b } });
const num = (n) => ({ value: { Float: n } });
const text = (s) => ({ value: { Text: String(s) } });
const color = (hex) => ({ value: { Color: hexToColor(hex) } });

// A full graphic_text layer, with the same parameters FilmCraft writes when it exports a template.
function textLayer(style) {
  const size = style.size;
  const y = Math.round(CANVAS[1] * 0.70 + size * 0.34);
  const params = {
    align: choice(1),
    anchor: { value: { Vec2: { x: 0, y: 0 } } },
    background: bool(!!style.background),
    background_color: color(style.background?.color || '#000000'),
    background_opacity: num(style.background?.opacity ?? 75),
    background_radius: num(style.background?.radius ?? 0),
    background_size: num(style.background?.size ?? 12),
    baseline_shift: num(0),
    box_height: num(0),
    box_width: num(0),
    caps: choice(style.caps ? 1 : 0),
    faux_bold: bool(false),
    faux_italic: bool(false),
    fill: bool(true),
    fill_color: color(style.fill),
    fill_kind: choice(0),
    font: text(style.font.family),
    font_style: text(style.font.style),
    gradient_angle: num(0),
    gradient_end: color('#262626'),
    gradient_start: color('#ffffff'),
    kerning: bool(true),
    leading: num(0),
    ligatures: bool(true),
    name: text(''),
    opacity: num(100),
    position: { value: { Vec2: { x: CANVAS[0] / 2, y } } },
    rotation: num(style.rotation || 0),
    scale: num(100),
    scale_width: num(100),
    shadow: bool(!!style.shadow),
    shadow_angle: num(135),
    shadow_blur: num(style.shadow?.blur ?? 40),
    shadow_color: color(style.shadow?.color || '#000000'),
    shadow_distance: num(style.shadow?.distance ?? 10),
    shadow_opacity: num(style.shadow?.opacity ?? 75),
    shadow_size: num(0),
    size: num(size),
    strikethrough: bool(false),
    stroke: bool(!!style.stroke),
    stroke2: bool(false),
    stroke2_color: color('#ffd933'),
    stroke2_type: choice(0),
    stroke2_width: num(10),
    stroke_color: color(style.strokeColor || '#000000'),
    stroke_type: choice(0),
    stroke_width: num(style.stroke || 0),
    text: text(style.text),
    tracking: num(style.tracking ?? 0),
    underline: bool(false),
    uniform_scale: bool(true),
    vertical: bool(false),
  };
  return { effect: 'graphic_text', enabled: true, params, layer: { uid: 1 } };
}

async function ensureFont(file) {
  const dest = path.join(FONT_DIR, file);
  if (fs.existsSync(dest)) return dest;
  const url = FONTS[file];
  if (!url) throw new Error(`No download URL for font ${file}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download ${file}: HTTP ${res.status}`);
  fs.mkdirSync(FONT_DIR, { recursive: true });
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return dest;
}

function makeTemplate(style, fontB64) {
  return {
    format: 'filmcraft.graphicsTemplate',
    version: 1,
    id: `user:clipmint-${style.key}`,
    name: `Clipmint – ${style.name}`,
    category: 'Clipmint',
    description: style.description,
    author: 'Clipmint',
    license: '',
    tags: ['clipmint', 'captions', style.key],
    canvas: CANVAS,
    duration: 5 * TPS,
    layers: [textLayer(style)],
    graphic: { intro: 0, outro: 0, designIn: 0, designDuration: 0 },
    controls: [
      { id: 'caption', name: 'Caption', kind: 'text', layer: 1, param: 'text' },
      { id: 'size', name: 'Size', kind: 'slider', layer: 1, param: 'size', min: 24, max: 240 },
      { id: 'color', name: 'Text Color', kind: 'color', layer: 1, param: 'fill_color' },
    ],
    resources: {
      fonts: [{
        family: style.font.family,
        style: style.font.style,
        license: style.font.license,
        file: style.font.file,
        data: fontB64,
      }],
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const outArg = args.indexOf('--out');
  const outDir = outArg >= 0 ? path.resolve(args[outArg + 1] || '') : defaultOutDir();
  fs.mkdirSync(outDir, { recursive: true });

  // one download per font file
  const b64 = {};
  for (const f of new Set(STYLES.map((s) => s.font.file))) {
    const p = await ensureFont(f);
    b64[f] = fs.readFileSync(p).toString('base64');
  }

  for (const style of STYLES) {
    const tpl = makeTemplate(style, b64[style.font.file]);
    const file = path.join(outDir, `clipmint-${style.key}.fcgt`);
    fs.writeFileSync(file, JSON.stringify(tpl, null, 2));
    console.log(`Installed ${tpl.name} -> ${file}`);
  }
  console.log(`\n${STYLES.length} Clipmint caption styles are in ${outDir}`);
  console.log('Open FilmCraft > Essential Graphics > Templates (category "Clipmint"), or restart FilmCraft if it is already open.');
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
