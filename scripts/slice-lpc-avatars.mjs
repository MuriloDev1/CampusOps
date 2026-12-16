#!/usr/bin/env node
/**
 * Recorta os spritesheets 64x64 do padrão Universal LPC (`assets_raw/lpc/*.png`)
 * extraindo o frame 0 (pose parada) das 4 direções:
 *   - Frame 0 (x=0):   Sul / Frente   (linha 2 do LPC, y=128)
 *   - Frame 1 (x=64):  Oeste/Esquerda (linha 1 do LPC, y=64)
 *   - Frame 2 (x=128): Norte / Costas (linha 0 do LPC, y=0)
 *   - Frame 3 (x=192): Leste / Direita(linha 3 do LPC, y=192)
 *
 * Gera spritesheets horizontais 256x64px em `apps/web/public/sprites/avatars/`.
 * Implementação PNG RGBA pura com `node:zlib` (sem dependências nativas externas).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const RAW_DIR = path.join(ROOT_DIR, 'assets_raw', 'lpc');
const OUT_DIR = path.join(ROOT_DIR, 'apps', 'web', 'public', 'sprites', 'avatars');

const FRAME_SIZE = 64;
// Ordem de saída horizontal: [Sul, Oeste, Norte, Leste] -> linhas do LPC [2, 1, 0, 3]
const LPC_DIRECTION_ROWS = [2, 1, 0, 3];

// ============================================================================
// Decodificador & Codificador PNG RGBA puro (colorTypes 0, 2, 3, 4, 6; 8-bit)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buffer) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buffer[i] !== sig[i]) {
      throw new Error('Arquivo não é um PNG válido');
    }
  }

  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  let offset = 8;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunkData = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      if (![1, 2, 4, 8].includes(bitDepth)) {
        throw new Error(`Bit depth não suportado: ${bitDepth}`);
      }
    } else if (type === 'PLTE') {
      palette = chunkData;
    } else if (type === 'tRNS') {
      trns = chunkData;
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const channels =
    colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const bitsPerPixel = channels * bitDepth;
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const recon = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[inPos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = y > 0 ? recon[rowStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? recon[rowStart - stride + x - bpp] : 0;

      let val = byte;
      if (filter === 1) val = (byte + left) & 0xff;
      else if (filter === 2) val = (byte + up) & 0xff;
      else if (filter === 3) val = (byte + ((left + up) >>> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(left, up, upLeft)) & 0xff;
      recon[rowStart + x] = val;
    }
  }

  const readSubByteSample = (rowStart, x) => {
    const pixelsPerByte = 8 / bitDepth;
    const byte = recon[rowStart + Math.floor(x / pixelsPerByte)];
    const shift = (pixelsPerByte - 1 - (x % pixelsPerByte)) * bitDepth;
    return (byte >> shift) & ((1 << bitDepth) - 1);
  };

  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      const src = rowStart + x * bpp;
      if (colorType === 6) {
        rgba[dst] = recon[src];
        rgba[dst + 1] = recon[src + 1];
        rgba[dst + 2] = recon[src + 2];
        rgba[dst + 3] = recon[src + 3];
      } else if (colorType === 2) {
        rgba[dst] = recon[src];
        rgba[dst + 1] = recon[src + 1];
        rgba[dst + 2] = recon[src + 2];
        rgba[dst + 3] = 255;
      } else if (colorType === 4) {
        const v = recon[src];
        rgba[dst] = v;
        rgba[dst + 1] = v;
        rgba[dst + 2] = v;
        rgba[dst + 3] = recon[src + 1];
      } else if (colorType === 0) {
        const rawSample = bitDepth < 8 ? readSubByteSample(rowStart, x) : recon[src];
        const v = bitDepth < 8 ? Math.round((rawSample * 255) / ((1 << bitDepth) - 1)) : rawSample;
        rgba[dst] = v;
        rgba[dst + 1] = v;
        rgba[dst + 2] = v;
        rgba[dst + 3] = 255;
      } else if (colorType === 3 && palette) {
        const idx = bitDepth < 8 ? readSubByteSample(rowStart, x) : recon[src];
        rgba[dst] = palette[idx * 3] ?? 0;
        rgba[dst + 1] = palette[idx * 3 + 1] ?? 0;
        rgba[dst + 2] = palette[idx * 3 + 2] ?? 0;
        rgba[dst + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }

  return { width, height, data: rgba };
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // filter None
    const rowIn = y * stride;
    raw.set(rgba.subarray(rowIn, rowIn + stride), rowOut + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ============================================================================
// Utilitários de recorte, conversão para neutro tintável e composição RGBA
// ============================================================================

function extractFourDirections(img) {
  const outWidth = FRAME_SIZE * 4;
  const outHeight = FRAME_SIZE;
  const out = new Uint8Array(outWidth * outHeight * 4);

  for (let dirIdx = 0; dirIdx < LPC_DIRECTION_ROWS.length; dirIdx++) {
    const srcRow = LPC_DIRECTION_ROWS[dirIdx];
    const srcOriginY = srcRow * FRAME_SIZE;
    const dstOriginX = dirIdx * FRAME_SIZE;

    if (srcOriginY + FRAME_SIZE > img.height || FRAME_SIZE > img.width) {
      continue;
    }

    for (let y = 0; y < FRAME_SIZE; y++) {
      for (let x = 0; x < FRAME_SIZE; x++) {
        const srcIdx = ((srcOriginY + y) * img.width + x) * 4;
        const dstIdx = (y * outWidth + (dstOriginX + x)) * 4;
        out[dstIdx] = img.data[srcIdx];
        out[dstIdx + 1] = img.data[srcIdx + 1];
        out[dstIdx + 2] = img.data[srcIdx + 2];
        out[dstIdx + 3] = img.data[srcIdx + 3];
      }
    }
  }

  return { width: outWidth, height: outHeight, data: out };
}

/**
 * Normaliza uma camada colorida do LPC para escala de cinza clara (preservando contraste e outline)
 * para receber tint dinâmico fiel no PixiJS / Canvas 2D.
 */
function normalizeToNeutralTintable(img, targetPeak = 242) {
  const data = new Uint8Array(img.data);
  let maxLum = 1;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum > maxLum) maxLum = lum;
  }

  const gain = Math.min(2.2, targetPeak / Math.max(40, maxLum));

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const v = Math.max(0, Math.min(255, Math.round(lum * gain)));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }

  return { width: img.width, height: img.height, data };
}

function tintImage(img, hex) {
  const tr = parseInt(hex.slice(1, 3), 16) / 255;
  const tg = parseInt(hex.slice(3, 5), 16) / 255;
  const tb = parseInt(hex.slice(5, 7), 16) / 255;
  const data = new Uint8Array(img.data);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    data[i] = Math.round(data[i] * tr);
    data[i + 1] = Math.round(data[i + 1] * tg);
    data[i + 2] = Math.round(data[i + 2] * tb);
  }

  return { width: img.width, height: img.height, data };
}

function compositeOver(base, top) {
  const out = new Uint8Array(base.data);
  for (let i = 0; i < out.length; i += 4) {
    const sa = top.data[i + 3] / 255;
    if (sa <= 0) continue;
    const da = out[i + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) continue;

    out[i] = Math.round((top.data[i] * sa + out[i] * da * (1 - sa)) / outA);
    out[i + 1] = Math.round((top.data[i + 1] * sa + out[i + 1] * da * (1 - sa)) / outA);
    out[i + 2] = Math.round((top.data[i + 2] * sa + out[i + 2] * da * (1 - sa)) / outA);
    out[i + 3] = Math.round(outA * 255);
  }
  return { width: base.width, height: base.height, data: out };
}

function loadRaw(filename) {
  const fullPath = path.join(RAW_DIR, filename);
  if (!fs.existsSync(fullPath)) return null;
  return decodePng(fs.readFileSync(fullPath));
}

function saveOut(filename, img) {
  const fullPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(fullPath, encodePng(img.width, img.height, img.data));
  return fullPath;
}

// ============================================================================
// Pipeline Principal
// ============================================================================

fs.mkdirSync(OUT_DIR, { recursive: true });

// Camadas que devem ser normalizadas em escala neutra clara para receber tint dinâmico
const TINTABLE_LAYERS = [
  'body_base.png',
  'head_base.png',
  'shirt_base.png',
  'hair_short.png',
  'hair_quiff.png',
  'hair_side_part.png',
  'hair_curly.png',
  'hair_afro.png',
  'hair_medium.png',
  'hair_long.png',
  'hair_bun.png',
  'hair_twists_straight.png',
  'hair_bedhead.png',
  'hair_jewfro.png',
  'hair_buzzcut.png',
  'beard_stubble.png',
  'beard_goatee.png',
  'beard_medium.png',
  'acc_beanie.png',
  'acc_cap.png',
];

// Camadas que preservam sua cor original (óculos e Gorro de Natal)
const DIRECT_LAYERS = ['acc_glasses.png', 'acc_santa_hat.png'];

let generated = 0;

for (const file of TINTABLE_LAYERS) {
  const raw = loadRaw(file);
  if (!raw) {
    console.warn(`⚠️  Ausente em assets_raw/lpc: ${file}`);
    continue;
  }
  const sliced = extractFourDirections(raw);
  const neutral = normalizeToNeutralTintable(sliced);
  saveOut(file, neutral);
  console.log(`✅ ${file} (${raw.width}x${raw.height} -> 256x64 neutro)`);
  generated++;
}

for (const file of DIRECT_LAYERS) {
  const raw = loadRaw(file);
  if (!raw) {
    console.warn(`⚠️  Ausente em assets_raw/lpc: ${file}`);
    continue;
  }
  const sliced = extractFourDirections(raw);
  saveOut(file, sliced);
  console.log(`✅ ${file} (${raw.width}x${raw.height} -> 256x64 direto)`);
  generated++;
}

// Compõe hair_ponytail_bg + hair_ponytail_fg em hair_ponytail.png (neutro tintável)
const ponyBgRaw = loadRaw('hair_ponytail_bg.png');
const ponyFgRaw = loadRaw('hair_ponytail_fg.png');
if (ponyBgRaw && ponyFgRaw) {
  const composed = compositeOver(
    extractFourDirections(ponyBgRaw),
    extractFourDirections(ponyFgRaw),
  );
  saveOut('hair_ponytail.png', normalizeToNeutralTintable(composed));
  console.log('✅ hair_ponytail.png (bg+fg -> 256x64 neutro)');
  generated++;
}

// Compõe pants_base (grafite escuro) + shoes_base (preto) em pants_shoes.png
const pantsRaw = loadRaw('pants_base.png');
const shoesRaw = loadRaw('shoes_base.png');
if (pantsRaw && shoesRaw) {
  const pantsTinted = tintImage(
    normalizeToNeutralTintable(extractFourDirections(pantsRaw), 235),
    '#2B3648',
  );
  const shoesTinted = tintImage(
    normalizeToNeutralTintable(extractFourDirections(shoesRaw), 220),
    '#1A1E26',
  );
  saveOut('pants_shoes.png', compositeOver(pantsTinted, shoesTinted));
  console.log('✅ pants_shoes.png (calça grafite + tênis escuro -> 256x64)');
  generated++;
}

// ============================================================================
// Geração de Spritesheets Pixel Art 256x64 Calibrados ao head_base e body_base
// (acc_headset.png, hand_tablet.png, hand_coffee.png, hand_notebook.png, hand_cable.png)
// ============================================================================

function parseHexRgba(hex, alpha = 255) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
    alpha,
  ];
}

function createSheet256() {
  return { width: FRAME_SIZE * 4, height: FRAME_SIZE, data: new Uint8Array(FRAME_SIZE * 4 * FRAME_SIZE * 4) };
}

function drawMatrixToFrame(sheet, frameIndex, matrix, originX, originY, palette) {
  const frameX = frameIndex * FRAME_SIZE;
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const rgba = palette[ch];
      if (!rgba) continue;
      const px = originX + c;
      const py = originY + r;
      if (px < 0 || px >= FRAME_SIZE || py < 0 || py >= FRAME_SIZE) continue;
      const idx = (py * sheet.width + (frameX + px)) * 4;
      const sa = rgba[3] / 255;
      const da = sheet.data[idx + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      sheet.data[idx] = Math.round((rgba[0] * sa + sheet.data[idx] * da * (1 - sa)) / outA);
      sheet.data[idx + 1] = Math.round((rgba[1] * sa + sheet.data[idx + 1] * da * (1 - sa)) / outA);
      sheet.data[idx + 2] = Math.round((rgba[2] * sa + sheet.data[idx + 2] * da * (1 - sa)) / outA);
      sheet.data[idx + 3] = Math.round(outA * 255);
    }
  }
}

function measureLpcAnchors(headImg, bodyImg) {
  const anchors = [];
  for (let f = 0; f < 4; f++) {
    let headMinX = 64, headMaxX = 0, headMinY = 64, headMaxY = 0;
    let handMinX = 64, handMaxX = 0;
    for (let y = 0; y < FRAME_SIZE; y++) {
      for (let x = 0; x < FRAME_SIZE; x++) {
        const idx = (y * headImg.width + (f * FRAME_SIZE + x)) * 4;
        if (headImg.data[idx + 3] > 20) {
          if (x < headMinX) headMinX = x;
          if (x > headMaxX) headMaxX = x;
          if (y < headMinY) headMinY = y;
          if (y > headMaxY) headMaxY = y;
        }
        if (bodyImg.data[idx + 3] > 20 && y >= 40 && y <= 49) {
          if (x < handMinX) handMinX = x;
          if (x > handMaxX) handMaxX = x;
        }
      }
    }
    anchors.push({
      headMinX,
      headMaxX,
      headMinY,
      headMaxY,
      headCenterX: Math.round((headMinX + headMaxX) / 2),
      handMinX,
      handMaxX,
    });
  }
  return anchors;
}

const headSliced = loadRaw('head_base.png') ? extractFourDirections(loadRaw('head_base.png')) : null;
const bodySliced = loadRaw('body_base.png') ? extractFourDirections(loadRaw('body_base.png')) : null;

if (headSliced && bodySliced) {
  const anchors = measureLpcAnchors(headSliced, bodySliced);

  // Nota: head_base.png (cabeça teen) já contém os olhos desenhados na própria arte — não sobrepor eyes_base.png.

  // 1. acc_headset.png — Arco fino (1-2px) rente ao topo da cabeça teen, fones compactos nas orelhas e haste fina abaixo dos olhos
  const headsetSheet = createSheet256();
  const headsetPalette = {
    '#': parseHexRgba('#141824'),
    M: parseHexRgba('#334155'),
    L: parseHexRgba('#64748B'),
    D: parseHexRgba('#1E293B'),
    T: parseHexRgba('#1FB6A6'),
    G: parseHexRgba('#5EEAD4'),
  };

  // Frame 0 (Sul/Frente): arco fino (2px) encostado no topo, fones compactos só nas orelhas, haste diagonal 1px até canto inferior da boca
  const HEADSET_FRONT = [
    '......##########......',
    '....##MLLLLLLLLM##....',
    '...#M############M#...',
    '..#M..............M#..',
    '..#M..............M#..',
    '.#M................M#.',
    '.#M................M#.',
    '.##................##.',
    '#MD#..............#DM#',
    '#MT#..............#TM#',
    '#MD#..............#DM#',
    '.###..............###.',
    '..#M..................',
    '...#M.................',
    '....#MM...............',
    '......#MTG............',
  ];

  // Frame 2 (Norte/Costas): sem haste de microfone (oclusão pelas costas)
  const HEADSET_BACK = [
    '......##########......',
    '....##MLLLLLLLLM##....',
    '...#M############M#...',
    '..#M..............M#..',
    '..#M..............M#..',
    '.#M................M#.',
    '.#M................M#.',
    '.##................##.',
    '#MD#..............#DM#',
    '#MT#..............#TM#',
    '#MD#..............#DM#',
    '.###..............###.',
  ];

  // Frame 1 (Oeste/Esquerda): arco fino + fone compacto na orelha + haste 1px diagonal abaixo da linha dos olhos até a boca
  const HEADSET_WEST = [
    '.........######.......',
    '.......##MLLLLM#......',
    '.......#M######M#.....',
    '........#M.....#......',
    '........#M............',
    '........#M............',
    '........#M............',
    '.......####...........',
    '......#MDD#...........',
    '......#MTD#...........',
    '......#MDD#...........',
    '.......####...........',
    '.....#M...............',
    '....#M................',
    '..#MM.................',
    '.GTM..................',
  ];

  // Frame 3 (Leste/Direita): espelho horizontal do Oeste
  const HEADSET_EAST = HEADSET_WEST.map((row) => row.split('').reverse().join(''));

  drawMatrixToFrame(headsetSheet, 0, HEADSET_FRONT, anchors[0].headCenterX - 11, anchors[0].headMinY - 1, headsetPalette);
  drawMatrixToFrame(headsetSheet, 1, HEADSET_WEST, anchors[1].headCenterX - 9, anchors[1].headMinY - 1, headsetPalette);
  drawMatrixToFrame(headsetSheet, 2, HEADSET_BACK, anchors[2].headCenterX - 11, anchors[2].headMinY - 1, headsetPalette);
  drawMatrixToFrame(headsetSheet, 3, HEADSET_EAST, anchors[3].headCenterX - 12, anchors[3].headMinY - 1, headsetPalette);
  saveOut('acc_headset.png', headsetSheet);
  console.log('✅ acc_headset.png (refinado para cabeça teen -> 256x64)');
  generated++;

  // Posições exatas da mão direita em cada direção (sem sobrepor o peito):
  // 0 (Sul/Frente): mão direita do boneco fica na esquerda da tela (handMinX - 4)
  // 1 (Oeste/Esq):  mão voltada para esquerda (handMinX - 4)
  // 2 (Norte/Costas): mão direita fica na direita da tela (handMaxX - 5)
  // 3 (Leste/Dir):  mão voltada para direita (handMaxX - 4)
  const handOrigins = [
    { x: anchors[0].handMinX - 4, y: 40 },
    { x: anchors[1].handMinX - 4, y: 40 },
    { x: anchors[2].handMaxX - 5, y: 40 },
    { x: anchors[3].handMaxX - 4, y: 40 },
  ];

  // 2. hand_tablet.png — Prancheta / Tablet técnico com tela iluminada #3AA0FF
  const tabletSheet = createSheet256();
  const tabletPalette = {
    '#': parseHexRgba('#141824'),
    F: parseHexRgba('#334155'),
    B: parseHexRgba('#3AA0FF'),
    L: parseHexRgba('#93C5FD'),
    W: parseHexRgba('#E0F2FE'),
    D: parseHexRgba('#1D4ED8'),
  };
  const TABLET_MATRIX = [
    '.#######.',
    '#FFFFFFF#',
    '#FBBWBBF#',
    '#FBWBBBF#',
    '#FBBBBLF#',
    '#FBBBLBF#',
    '#FDDDDDF#',
    '#FFFFFFF#',
    '.#######.',
  ];
  for (let f = 0; f < 4; f++) {
    drawMatrixToFrame(tabletSheet, f, TABLET_MATRIX, handOrigins[f].x, handOrigins[f].y, tabletPalette);
  }
  saveOut('hand_tablet.png', tabletSheet);
  console.log('✅ hand_tablet.png (calibrado à mão direita -> 256x64)');
  generated++;

  // 3. hand_coffee.png — Caneca de cerâmica branca com café e vapor sutil
  const coffeeSheet = createSheet256();
  const coffeePalette = {
    '#': parseHexRgba('#141824'),
    W: parseHexRgba('#F8FAFC'),
    L: parseHexRgba('#FFFFFF'),
    D: parseHexRgba('#CBD5E1'),
    C: parseHexRgba('#451A03'),
    S: parseHexRgba('#E2E8F0', 175),
  };
  const COFFEE_RIGHT_HANDLE = [
    '..S..S...',
    '...S.....',
    '.######..',
    '#CCCCCC##',
    '#WWLLWW#W',
    '#WWLLWW##',
    '#WWWWWW#.',
    '#DDDDDD#.',
    '.######..',
  ];
  const COFFEE_LEFT_HANDLE = COFFEE_RIGHT_HANDLE.map((row) => row.split('').reverse().join(''));
  drawMatrixToFrame(coffeeSheet, 0, COFFEE_LEFT_HANDLE, handOrigins[0].x, handOrigins[0].y, coffeePalette);
  drawMatrixToFrame(coffeeSheet, 1, COFFEE_LEFT_HANDLE, handOrigins[1].x, handOrigins[1].y, coffeePalette);
  drawMatrixToFrame(coffeeSheet, 2, COFFEE_RIGHT_HANDLE, handOrigins[2].x, handOrigins[2].y, coffeePalette);
  drawMatrixToFrame(coffeeSheet, 3, COFFEE_RIGHT_HANDLE, handOrigins[3].x, handOrigins[3].y, coffeePalette);
  saveOut('hand_coffee.png', coffeeSheet);
  console.log('✅ hand_coffee.png (calibrado à mão direita -> 256x64)');
  generated++;

  // 4. hand_notebook.png — Notebook compacto metálico com detalhe/logo ciano
  const notebookSheet = createSheet256();
  const notebookPalette = {
    '#': parseHexRgba('#141824'),
    S: parseHexRgba('#94A3B8'),
    L: parseHexRgba('#CBD5E1'),
    D: parseHexRgba('#475569'),
    C: parseHexRgba('#38BDF8'),
    W: parseHexRgba('#E0F2FE'),
  };
  const NOTEBOOK_MATRIX = [
    '..########.',
    '.#LLLLLLLL#',
    '.#SSSCCSSS#',
    '.#SSSWCSSS#',
    '.#SSSSSSSS#',
    '###########',
    '#DDDDDDDDD#',
    '.#########.',
  ];
  for (let f = 0; f < 4; f++) {
    const offsetX = f <= 1 ? handOrigins[f].x - 1 : handOrigins[f].x;
    drawMatrixToFrame(notebookSheet, f, NOTEBOOK_MATRIX, offsetX, handOrigins[f].y + 1, notebookPalette);
  }
  saveOut('hand_notebook.png', notebookSheet);
  console.log('✅ hand_notebook.png (calibrado à mão direita -> 256x64)');
  generated++;

  // 5. hand_cable.png — Cabo de rede azul enrolado com conector RJ45
  const cableSheet = createSheet256();
  const cablePalette = {
    '#': parseHexRgba('#141824'),
    B: parseHexRgba('#2563EB'),
    L: parseHexRgba('#60A5FA'),
    D: parseHexRgba('#1D4ED8'),
    Y: parseHexRgba('#FACC15'),
    W: parseHexRgba('#E2E8F0'),
  };
  const CABLE_MATRIX = [
    '..#####..',
    '.#BLLLB#.',
    '#BL###DB#',
    '#B#...#B#',
    '#BD###DB#',
    '.#BDDDD#.',
    '..##B##..',
    '...#WY#..',
    '...###...',
  ];
  for (let f = 0; f < 4; f++) {
    drawMatrixToFrame(cableSheet, f, CABLE_MATRIX, handOrigins[f].x, handOrigins[f].y, cablePalette);
  }
  saveOut('hand_cable.png', cableSheet);
  console.log('✅ hand_cable.png (calibrado à mão direita -> 256x64)');
  generated++;
}

console.log(`\n🎉 Concluído: ${generated} spritesheets 256x64 gerados em ${OUT_DIR}`);
