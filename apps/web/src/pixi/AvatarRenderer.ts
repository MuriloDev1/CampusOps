import { Container, Graphics, Sprite, Texture, TextureStyle } from 'pixi.js';
import {
  normalizeAvatarConfig,
  type AvatarAccessory,
  type AvatarConfig,
  type AvatarHandItem,
  type FacialHairStyle,
  type HairStyle,
  type RoomDTO,
  type UserSummaryDTO,
} from '@campusops/shared';
import { STATUS_PRESENTATION } from '../lib/statusTokens.js';
import {
  ALL_SPRITE_DIRECTIONS,
  hexToNumber,
  pickDirectionSprite,
  resolveRoomAvatarPosition,
  resolveSpreadRoomPositions,
  type SpriteDirection,
} from './iso.js';

TextureStyle.defaultOptions.scaleMode = 'nearest';

const SPRITE_SIZE = 64;

export type BaseSpriteImageMap = Record<SpriteDirection, HTMLImageElement>;

let cachedBaseImagesPromise: Promise<BaseSpriteImageMap> | null = null;

// Caches de texturas PixiJS com scaleMode='nearest'
const baseCanvasCache = new Map<string, HTMLCanvasElement>();
const baseTextureCache = new Map<string, Texture>();
const hairCanvasCache = new Map<string, HTMLCanvasElement>();
const hairTextureCache = new Map<string, Texture>();
const facialHairCanvasCache = new Map<string, HTMLCanvasElement>();
const facialHairTextureCache = new Map<string, Texture>();
const accessoryCanvasCache = new Map<string, HTMLCanvasElement>();
const accessoryTextureCache = new Map<string, Texture>();
const handItemCanvasCache = new Map<string, HTMLCanvasElement>();
const handItemTextureCache = new Map<string, Texture>();

// ============================================================================
// UNIVERSAL LPC MODULAR SPRITESHEETS (256x64: [Sul, Oeste, Norte, Leste])
// ============================================================================

const LPC_SHEET_KEYS = [
  'body_base',
  'head_base',
  'shirt_base',
  'pants_shoes',
  'hair_short',
  'hair_quiff',
  'hair_side_part',
  'hair_curly',
  'hair_afro',
  'hair_medium',
  'hair_long',
  'hair_ponytail',
  'hair_bun',
  'hair_twists_straight',
  'hair_bedhead',
  'hair_jewfro',
  'hair_buzzcut',
  'beard_stubble',
  'beard_goatee',
  'beard_medium',
  'acc_glasses',
  'acc_beanie',
  'acc_cap',
  'acc_headset',
  'acc_santa_hat',
  'hand_tablet',
  'hand_coffee',
  'hand_notebook',
  'hand_cable',
] as const;

type LpcSheetKey = (typeof LPC_SHEET_KEYS)[number];

const lpcSheets = new Map<LpcSheetKey, HTMLImageElement>();
let lpcSheetsPromise: Promise<void> | null = null;
const lpcTintedFrameCache = new Map<string, HTMLCanvasElement>();
const lpcComposedCanvasCache = new Map<string, HTMLCanvasElement>();
const lpcComposedTextureCache = new Map<string, Texture>();

function loadLpcAvatarSheets(): Promise<void> {
  if (lpcSheetsPromise) return lpcSheetsPromise;
  lpcSheetsPromise = Promise.allSettled(
    LPC_SHEET_KEYS.map(async (key) => {
      const img = await loadImage(`/sprites/avatars/${key}.png`);
      lpcSheets.set(key, img);
    }),
  ).then(() => undefined);
  return lpcSheetsPromise;
}

function hasCoreLpcSheets(): boolean {
  return (
    lpcSheets.has('body_base') &&
    lpcSheets.has('head_base') &&
    lpcSheets.has('shirt_base')
  );
}

/**
 * Mapeia as 8 direções do CampusOps para os 4 frames do spritesheet LPC 256x64:
 *   0 = Sul/Frente  (south, south-east)
 *   1 = Oeste/Esq.  (south-west, west)
 *   2 = Norte/Costas(north, north-west)
 *   3 = Leste/Dir.  (north-east, east)
 */
function directionToLpcFrameIndex(direction: SpriteDirection): 0 | 1 | 2 | 3 {
  switch (direction) {
    case 'south':
    case 'south-east':
      return 0;
    case 'south-west':
    case 'west':
      return 1;
    case 'north':
    case 'north-west':
      return 2;
    case 'north-east':
    case 'east':
      return 3;
  }
}

const HAIR_STYLE_TO_LPC_KEY: Partial<Record<HairStyle, LpcSheetKey>> = {
  SHORT: 'hair_short',
  UNDERCUT: 'hair_quiff',
  SIDE_PART: 'hair_side_part',
  CURLY: 'hair_curly',
  AFRO: 'hair_afro',
  MEDIUM: 'hair_medium',
  LONG: 'hair_long',
  PONYTAIL: 'hair_ponytail',
  BUN: 'hair_bun',
  TWISTS_STRAIGHT: 'hair_twists_straight',
  BEDHEAD: 'hair_bedhead',
  JEWFRO: 'hair_jewfro',
  BUZZCUT: 'hair_buzzcut',
  CAP: 'acc_cap',
};

const FACIAL_HAIR_TO_LPC_KEY: Partial<Record<FacialHairStyle, LpcSheetKey>> = {
  STUBBLE: 'beard_stubble',
  GOATEE: 'beard_goatee',
  FULL_BEARD: 'beard_medium',
};

const HAND_ITEM_TO_LPC_KEY: Record<AvatarHandItem, LpcSheetKey> = {
  TABLET: 'hand_tablet',
  COFFEE: 'hand_coffee',
  LAPTOP: 'hand_notebook',
  CABLE: 'hand_cable',
};

function getTintedLpcFrame(
  key: LpcSheetKey,
  frameIndex: 0 | 1 | 2 | 3,
  tintHex: string | null,
): HTMLCanvasElement | null {
  const sheet = lpcSheets.get(key);
  if (!sheet) return null;

  const cacheKey = `${key}|${frameIndex}|${tintHex ?? 'raw'}`;
  const cached = lpcTintedFrameCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(
    sheet,
    frameIndex * SPRITE_SIZE,
    0,
    SPRITE_SIZE,
    SPRITE_SIZE,
    0,
    0,
    SPRITE_SIZE,
    SPRITE_SIZE,
  );

  if (tintHex) {
    const [tr, tg, tb] = hexToRgb(tintHex);
    const imgData = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    const data = imgData.data;
    const isVeryDark = tr + tg + tb < 90;

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 0;
      if (alpha < 16) continue;
      const lum = data[i] ?? 0; // camada já foi normalizada em escala neutra clara
      // Preserva contornos escuros (outline) sem estourar nem apagar contraste
      if (lum < 28) {
        data[i] = clampByte(tr * 0.14);
        data[i + 1] = clampByte(tg * 0.14);
        data[i + 2] = clampByte(tb * 0.14);
        continue;
      }
      const norm = lum / 235;
      // Para cabelos muito escuros (Preto Profundo), mantém profundidade sem virar cinza
      const factor = isVeryDark ? Math.pow(norm, 1.35) * 1.15 : Math.min(1.18, norm * 1.04);
      data[i] = clampByte(tr * factor);
      data[i + 1] = clampByte(tg * factor);
      data[i + 2] = clampByte(tb * factor);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  lpcTintedFrameCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Compõe todas as camadas modulares LPC na ordem correta:
 * corpo -> cabeça/olhos -> calça/tênis -> camisa -> barba -> cabelo -> acessórios -> item na mão.
 * Cai automaticamente no renderizador procedural caso algum sprite opcional não esteja presente.
 */
function getComposedLpcCanvas(
  rawConfig: AvatarConfig,
  direction: SpriteDirection,
): HTMLCanvasElement | null {
  if (!hasCoreLpcSheets()) return null;

  const config = normalizeAvatarConfig(rawConfig, rawConfig.shirtColor);
  const frameIndex = directionToLpcFrameIndex(direction);
  const capColor = config.capColor ?? config.shirtColor;
  const facialHair = config.facialHair ?? 'NONE';
  const accessory = config.accessory ?? (config.glasses ? 'GLASSES' : 'NONE');
  const handItem = config.handItem ?? 'TABLET';

  const cacheKey = [
    frameIndex,
    config.skinTone,
    config.shirtColor,
    config.hairStyle,
    config.hairColor,
    capColor,
    facialHair,
    accessory,
    handItem,
  ].join('|');

  const cached = lpcComposedCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const drawHandItemLayer = () => {
    const handKey = HAND_ITEM_TO_LPC_KEY[handItem];
    const handFrame = getTintedLpcFrame(handKey, frameIndex, null);
    if (handFrame) {
      ctx.drawImage(handFrame, 0, 0);
    } else if (handItem !== 'TABLET') {
      ctx.drawImage(getHandItemCanvas(handItem, direction), 0, 0);
    }
  };

  // Quando o personagem está de costas (Norte / north-west), o item na mão fica atrás do tronco
  const isBackPose = frameIndex === 2;
  if (isBackPose) {
    drawHandItemLayer();
  }

  // 1. Corpo & Cabeça teen (tint de pele — head_base já inclui olhos originais limpos)
  const bodyFrame = getTintedLpcFrame('body_base', frameIndex, config.skinTone);
  if (bodyFrame) ctx.drawImage(bodyFrame, 0, 0);

  const headFrame = getTintedLpcFrame('head_base', frameIndex, config.skinTone);
  if (headFrame) ctx.drawImage(headFrame, 0, 0);

  // 2. Calça & Tênis escuros
  const pantsFrame = getTintedLpcFrame('pants_shoes', frameIndex, null);
  if (pantsFrame) ctx.drawImage(pantsFrame, 0, 0);

  // 3. Camisa Polo (tint da camisa)
  const shirtFrame = getTintedLpcFrame('shirt_base', frameIndex, config.shirtColor);
  if (shirtFrame) ctx.drawImage(shirtFrame, 0, 0);

  // 4. Barba / Bigode (tint da cor do cabelo)
  if (facialHair !== 'NONE') {
    const beardKey = FACIAL_HAIR_TO_LPC_KEY[facialHair];
    const beardFrame = beardKey ? getTintedLpcFrame(beardKey, frameIndex, config.hairColor) : null;
    if (beardFrame) {
      ctx.drawImage(beardFrame, 0, 0);
    } else {
      ctx.drawImage(getFacialHairCanvas(facialHair, config.hairColor, direction), 0, 0);
    }
  }

  // 5. Cabelo / Boné (BALD = cabeça 100% lisa sem camada de cabelo!)
  if (config.hairStyle !== 'BALD') {
    const hairKey = HAIR_STYLE_TO_LPC_KEY[config.hairStyle];
    const tint = config.hairStyle === 'CAP' ? capColor : config.hairColor;
    const hairFrame = hairKey ? getTintedLpcFrame(hairKey, frameIndex, tint) : null;
    if (hairFrame) {
      ctx.drawImage(hairFrame, 0, 0);
    } else {
      ctx.drawImage(
        getHairLayerCanvas(config.hairStyle, config.hairColor, capColor, config.skinTone, direction),
        0,
        0,
      );
    }
  }

  // 6. Acessórios (Óculos, Gorro e Headset TI via spritesheets LPC 256x64 com fallback procedural)
  if (accessory === 'GLASSES') {
    const glassesFrame = getTintedLpcFrame('acc_glasses', frameIndex, null);
    if (glassesFrame) ctx.drawImage(glassesFrame, 0, 0);
    else ctx.drawImage(getAccessoryCanvas('GLASSES', capColor, direction), 0, 0);
  } else if (accessory === 'BEANIE') {
    const beanieFrame = getTintedLpcFrame('acc_beanie', frameIndex, capColor);
    if (beanieFrame) ctx.drawImage(beanieFrame, 0, 0);
    else ctx.drawImage(getAccessoryCanvas('BEANIE', capColor, direction), 0, 0);
  } else if (accessory === 'HEADSET') {
    const headsetFrame = getTintedLpcFrame('acc_headset', frameIndex, null);
    if (headsetFrame) ctx.drawImage(headsetFrame, 0, 0);
    else ctx.drawImage(getAccessoryCanvas('HEADSET', capColor, direction), 0, 0);
  } else if (accessory === 'SANTA_HAT') {
    // Gorro de Natal preserva cores originais (vermelho + pompom branco, sem tint)
    const santaFrame = getTintedLpcFrame('acc_santa_hat', frameIndex, null);
    if (santaFrame) ctx.drawImage(santaFrame, 0, 0);
  }

  // 7. Item na mão à frente do corpo nas direções frontais/laterais
  if (!isBackPose) {
    drawHandItemLayer();
  }

  lpcComposedCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getComposedLpcTexture(
  config: AvatarConfig,
  direction: SpriteDirection,
): Texture | null {
  const norm = normalizeAvatarConfig(config, config.shirtColor);
  const frameIndex = directionToLpcFrameIndex(direction);
  const capColor = norm.capColor ?? norm.shirtColor;
  const facialHair = norm.facialHair ?? 'NONE';
  const accessory = norm.accessory ?? (norm.glasses ? 'GLASSES' : 'NONE');
  const handItem = norm.handItem ?? 'TABLET';

  const cacheKey = [
    frameIndex,
    norm.skinTone,
    norm.shirtColor,
    norm.hairStyle,
    norm.hairColor,
    capColor,
    facialHair,
    accessory,
    handItem,
  ].join('|');

  const cached = lpcComposedTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getComposedLpcCanvas(norm, direction);
  if (!canvas) return null;

  const texture = canvasToNearestTexture(canvas);
  lpcComposedTextureCache.set(cacheKey, texture);
  return texture;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar sprite: ${url}`));
    img.src = url;
  });
}

export function loadTechnicianSprites(): Promise<BaseSpriteImageMap> {
  if (cachedBaseImagesPromise) {
    return cachedBaseImagesPromise;
  }

  cachedBaseImagesPromise = (async () => {
    const [entries] = await Promise.all([
      Promise.all(
        ALL_SPRITE_DIRECTIONS.map(async (direction) => {
          const img = await loadImage(`/sprites/${direction}.png`);
          return [direction, img] as const;
        }),
      ),
      loadLpcAvatarSheets(),
    ]);

    return Object.fromEntries(entries) as BaseSpriteImageMap;
  })();

  return cachedBaseImagesPromise;
}

function hexToRgb(hex: string): [number, number, number] {
  const num = hexToNumber(hex, 0x2563eb);
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Sombreamento fiel à swatch em 3 tons (luz, base, sombra) preservando matiz e saturação.
 */
function shadeHex(hex: string, factor: number, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  let nextL: number;
  if (factor >= 1) {
    const lift = (factor - 1) * (l < 0.16 ? 0.24 : 0.42);
    nextL = Math.min(0.95, l + lift);
  } else {
    nextL = Math.max(0.03, l * factor);
  }
  const [nr, ng, nb] = hslToRgb(h, s, nextL);
  if (alpha < 1) {
    return `rgba(${nr}, ${ng}, ${nb}, ${alpha})`;
  }
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function createPixelCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return canvas;
}

function canvasToNearestTexture(canvas: HTMLCanvasElement): Texture {
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}

function isWestMirrored(direction: SpriteDirection): boolean {
  return direction === 'south-west' || direction === 'west' || direction === 'north-west';
}

function isBackFacing(direction: SpriteDirection): boolean {
  return direction === 'north' || direction === 'north-east' || direction === 'north-west';
}

function isSideProfile(direction: SpriteDirection): boolean {
  return direction === 'east' || direction === 'west';
}

function getDirKey(direction: SpriteDirection): string {
  const mirror = isWestMirrored(direction);
  const back = isBackFacing(direction);
  const front = direction === 'south';
  const side = isSideProfile(direction);
  const exactNorth = direction === 'north';
  return `${mirror ? 'W' : 'E'}|${exactNorth ? 'N' : back ? 'B' : front ? 'F' : side ? 'P' : 'D'}`;
}

/**
 * Desenha uma matriz de caracteres em pixels nítidos (1x1) sobre o canvas 64x64,
 * suportando espelhamento horizontal automático para direções voltadas ao oeste.
 */
function drawPixelMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: readonly string[],
  originX: number,
  originY: number,
  palette: Record<string, string>,
  mirrorX = false,
): void {
  for (let rowIdx = 0; rowIdx < matrix.length; rowIdx++) {
    const row = matrix[rowIdx] ?? '';
    for (let colIdx = 0; colIdx < row.length; colIdx++) {
      const ch = row[colIdx] ?? '.';
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;

      const rawX = originX + colIdx;
      const px = mirrorX ? SPRITE_SIZE - 1 - rawX : rawX;
      const py = originY + rowIdx;
      if (px >= 0 && px < SPRITE_SIZE && py >= 0 && py < SPRITE_SIZE) {
        ctx.fillStyle = color;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }
}

/**
 * Define a região do cabelo original em cada uma das 8 direções do sprite PixelLab,
 * permitindo substituir completamente o cabelo preto original sem deixar resíduo.
 */
function isInOriginalHairZone(direction: SpriteDirection, x: number, y: number): boolean {
  if (direction === 'south-east') {
    return (
      (y >= 0 && y <= 8 && x >= 20 && x <= 43) ||
      (y >= 9 && y <= 14 && x >= 20 && x <= 29)
    );
  }
  if (direction === 'south-west') {
    return (
      (y >= 0 && y <= 8 && x >= 20 && x <= 43) ||
      (y >= 9 && y <= 14 && x >= 34 && x <= 43)
    );
  }
  if (direction === 'south') {
    return (
      (y >= 0 && y <= 8 && x >= 19 && x <= 44) ||
      (y >= 9 && y <= 12 && ((x >= 20 && x <= 25) || (x >= 38 && x <= 43)))
    );
  }
  if (direction === 'east') {
    return (
      (y >= 0 && y <= 8 && x >= 19 && x <= 42) ||
      (y >= 9 && y <= 17 && x >= 19 && x <= 32)
    );
  }
  if (direction === 'west') {
    return (
      (y >= 0 && y <= 8 && x >= 21 && x <= 44) ||
      (y >= 9 && y <= 17 && x >= 31 && x <= 44)
    );
  }
  // north, north-east, north-west: toda a nuca/topo da cabeça
  return y >= 0 && y <= 18 && x >= 19 && x <= 44;
}

function isOuterSilhouettePixel(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
): boolean {
  if (r >= 56 || g >= 56 || b >= 56) return false;
  const neighbors: ReadonlyArray<[number, number]> = [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ];
  for (const [nx, ny] of neighbors) {
    if (nx < 0 || nx >= SPRITE_SIZE || ny < 0 || ny >= SPRITE_SIZE) {
      return true;
    }
    const nAlpha = data[(ny * SPRITE_SIZE + nx) * 4 + 3] ?? 0;
    if (nAlpha < 128) return true;
  }
  return false;
}

// ============================================================================
// CAMADA 1 — Sprite Base PNG recolorido com preservação total do outline escuro
// ============================================================================

function getRecoloredBaseCanvas(
  baseImages: BaseSpriteImageMap,
  direction: SpriteDirection,
  rawConfig: AvatarConfig,
): HTMLCanvasElement {
  const config = normalizeAvatarConfig(rawConfig, rawConfig.shirtColor);
  const isBaldHead = config.hairStyle === 'BALD';
  const cacheKey = `${direction}|${config.skinTone}|${config.shirtColor}|${config.hairStyle}|${config.hairColor}|${config.capColor ?? ''}|${config.handItem ?? 'TABLET'}`;
  const cached = baseCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  const sourceImg = baseImages[direction];
  if (!ctx || !sourceImg) return canvas;

  ctx.drawImage(sourceImg, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const imgData = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const data = imgData.data;
  const snapshot = new Uint8ClampedArray(data);

  const [targetSkinR, targetSkinG, targetSkinB] = hexToRgb(config.skinTone);
  const [targetShirtR, targetShirtG, targetShirtB] = hexToRgb(config.shirtColor);
  const baseHeadColor = config.hairStyle === 'CAP' ? (config.capColor ?? config.hairColor) : config.hairColor;
  const [targetHairR, targetHairG, targetHairB] = hexToRgb(baseHeadColor);

  const refSkinLum = 165;
  const refShirtLum = 96;

  for (let y = 0; y < SPRITE_SIZE; y++) {
    for (let x = 0; x < SPRITE_SIZE; x++) {
      const idx = (y * SPRITE_SIZE + x) * 4;
      const r = snapshot[idx] ?? 0;
      const g = snapshot[idx + 1] ?? 0;
      const b = snapshot[idx + 2] ?? 0;
      const a = snapshot[idx + 3] ?? 0;

      if (a < 128) continue;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const inHairZone = isInOriginalHairZone(direction, x, y);
      const outerOutline = isOuterSilhouettePixel(snapshot, x, y, r, g, b);
      const isSkinPixel =
        y >= 7 && r > 120 && r > g + 10 && g > b + 6 && r - b > 26;

      // 1. Região do cabelo original
      if (inHairZone && !isSkinPixel) {
        if (isBaldHead) {
          // Remove completamente o topete original (y <= 3) para zero resíduo de cabelo
          if (y <= 3) {
            data[idx + 3] = 0;
          } else if (outerOutline && y >= 7) {
            // Mantém apenas o contorno lateral/nuca da cabeça
            data[idx] = 28;
            data[idx + 1] = 22;
            data[idx + 2] = 19;
          } else {
            // Preenchimento liso com tom de pele e sombreamento suave da testa/nuca
            const domeShade = y <= 6 ? 1.07 : y <= 10 ? 0.99 : 0.89;
            data[idx] = clampByte(targetSkinR * domeShade);
            data[idx + 1] = clampByte(targetSkinG * domeShade);
            data[idx + 2] = clampByte(targetSkinB * domeShade);
          }
          continue;
        }

        // Para cortes com cabelo/boné: preserva outline externo e recolora 100% do preenchimento
        if (!outerOutline) {
          const hairFactor = Math.max(0.64, Math.min(1.16, (lum + 22) / 86));
          data[idx] = clampByte(targetHairR * hairFactor);
          data[idx + 1] = clampByte(targetHairG * hairFactor);
          data[idx + 2] = clampByte(targetHairB * hairFactor);
        }
        continue;
      }

      // 2. Preserva contornos escuros (outline) do restante do corpo e rosto
      if (r < 48 && g < 48 && b < 48) {
        continue;
      }

      // 3. Pele (rosto, orelhas, pescoço, braços e mãos)
      if (y >= 7 && y <= 46 && isSkinPixel) {
        const shade = Math.max(0.58, Math.min(1.22, lum / refSkinLum));
        data[idx] = clampByte(targetSkinR * shade);
        data[idx + 1] = clampByte(targetSkinG * shade);
        data[idx + 2] = clampByte(targetSkinB * shade);
        continue;
      }

      // 4. Camisa polo (preserva o tablet ciano nativo sob o braço)
      const isTabletCyan = b > 175 && g > 145 && r < 130 && (x >= 38 || x <= 25) && y >= 31;
      const isShirtBlue = y >= 19 && y <= 41 && b > r + 18 && b > 68 && !isTabletCyan;

      if (isShirtBlue) {
        const shade = Math.max(0.45, Math.min(1.38, lum / refShirtLum));
        data[idx] = clampByte(targetShirtR * shade);
        data[idx + 1] = clampByte(targetShirtG * shade);
        data[idx + 2] = clampByte(targetShirtB * shade);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  baseCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getBaseSpriteTexture(
  baseImages: BaseSpriteImageMap,
  direction: SpriteDirection,
  config: AvatarConfig,
): Texture {
  const norm = normalizeAvatarConfig(config, config.shirtColor);
  const cacheKey = `${direction}|${norm.skinTone}|${norm.shirtColor}|${norm.hairStyle}|${norm.hairColor}|${norm.capColor ?? ''}|${norm.handItem ?? 'TABLET'}`;
  const cached = baseTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getRecoloredBaseCanvas(baseImages, direction, norm);
  const texture = canvasToNearestTexture(canvas);
  baseTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 2 — 11 Estilos de Cabelo / Boné / Careca em 3 tons + Outline Escuro
// ============================================================================

// 1. SHORT — Curto Clássico
const HAIR_SHORT_DIAG = [
  '.....##########.....',
  '...##HHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHH#..',
  '.#HHLHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHDDDDDD#.',
  '.#HHHHHDDDDDDDDDDD#.',
  '.#HHHHDD##########..',
  '.#HHHHD#............',
  '.#HHHD#.............',
  '..#HHD#.............',
  '...###..............',
] as const;

const HAIR_SHORT_FRONT = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHH##########DDDD#.',
  '.#HH##..........##DD#.',
  '..##..............##..',
] as const;

const HAIR_SHORT_BACK = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHHDDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHHHDDDDDDDDDDDDD#.',
  '..#HHHDDDDDDDDDDDD#...',
  '...#HHDDDDDDDDDD#.....',
  '....############......',
] as const;

// 2. UNDERCUT — Topete estilizado + laterais baixas
const HAIR_UNDERCUT_DIAG = [
  '.......#########......',
  '.....##HHLLLLLHH##....',
  '....#HLLLLHHHHHHHD#...',
  '...#HHLLHHHHHHHHHDD#..',
  '..#HHHHHHHHHHHHHDDDD#.',
  '.#DDHHHHHHHHHHHDDDDD#.',
  '.#DDDHHHHHDDDDDDDDDD#.',
  '.#DDD###DDDD########..',
  '.#DD#.................',
  '..##..................',
] as const;

const HAIR_UNDERCUT_FRONT = [
  '......##########......',
  '....##HHLLLLLLHH##....',
  '...#HLLLHHHHHHHHHD#...',
  '..#HHLLHHHHHHHHHHDD#..',
  '.#DDHHHHHHHHHHHHDDDD#.',
  '.#DDDHHHHHHHHHHDDDDD#.',
  '.#DD#############DDD#.',
  '..##.............###..',
] as const;

const HAIR_UNDERCUT_BACK = [
  '......##########......',
  '....##HHLLLLLLHH##....',
  '...#HHLLHHHHHHHHHD#...',
  '..#HHHHHHHHHHHHHHDD#..',
  '.#DDHHHHHHHHHHHHDDDD#.',
  '.#DDDDHHHHHHHHDDDDDD#.',
  '.#DDDDDDDDDDDDDDDDDD#.',
  '..#DDDDDDDDDDDDDDDD#..',
  '...#DDDDDDDDDDDDDD#...',
  '....##############....',
] as const;

// 3. SIDE_PART — Franja Lateral com risca definida
const HAIR_SIDE_PART_DIAG = [
  '.....###########....',
  '...##HHH#LLLLLHH##..',
  '..#HHH#LLHHHHHHHHH#.',
  '.#HHHH#LHHHHHHHHHDD#',
  '.#HHHHHHHHHHHHHHDDD#',
  '.#HHHHHHHHHHHHDDDDD#',
  '.#HHHHHHDDDDDDDDDDD#',
  '.#HHHHDD###DDDDDDDD#',
  '.#HHHHD#......#####.',
  '.#HHHD#.............',
  '..#HHD#.............',
  '...###..............',
] as const;

const HAIR_SIDE_PART_FRONT = [
  '.....############.....',
  '...##HHHH#LLLLLHH##...',
  '..#HHHH#LLHHHHHHHHH#..',
  '.#HHHH#LHHHHHHHHHHDD#.',
  '.#HHHHHHHHHHHHHHHDDD#.',
  '.#HHHHHHHHHHHHHDDDDD#.',
  '.#HHHHH####DDDDDDDDD#.',
  '.#HHH##......###DDDD#.',
  '..###............###..',
] as const;

// 4. CURLY — Cacheado texturizado
const HAIR_CURLY_DIAG = [
  '....####..#####.....',
  '..##HLLH##HLLHH##...',
  '.#HHLHHHHHHHHLHHH#..',
  '#HHHHHLHHHHHHHHHDH#.',
  '#HHLHHHHHLLHHHDDHH#.',
  '#HHHHHHLHHHHDDDDDH#.',
  '#HHHHDDDDHHDDDDDDH#.',
  '.#HHH####DDDD####...',
  '.#HHHD#..####.......',
  '.#HHD#..............',
  '..###...............',
] as const;

const HAIR_CURLY_FRONT = [
  '....####..######....',
  '..##HLLH##HLLHHH##..',
  '.#HHLHHHHHHHHLHHHH#.',
  '#HHHHHLHHHHHHHHHDDH#',
  '#HHLHHHHHHHLHHHDDDD#',
  '#HHHHDDDD####DDDDDD#',
  '.#HHH####....###DD#.',
  '..###...........##..',
] as const;

const HAIR_CURLY_BACK = [
  '....####..######....',
  '..##HLLH##HLLHHH##..',
  '.#HHLHHHHHHHHLHHHH#.',
  '#HHHHHLHHHHHHHHHDDH#',
  '#HHLHHHHHHHLHHHDDDD#',
  '#HHHHHHLHHHHHDDDDDD#',
  '#HHHHDDDDHHDDDDDDDD#',
  '.#HHHDDDDDDDDDDDDD#.',
  '..#HHDDDDDDDDDDDD#..',
  '...####..######.#...',
] as const;

// 5. AFRO — Black Power volumoso arredondado
const HAIR_AFRO_DIAG = [
  '......############......',
  '....##HHLLLLLHHHHH##....',
  '..##HHLHHHHHHHHHHHHH##..',
  '.#HHLLHHHHHLHHHHHHHHDH#.',
  '#HHHHHHLHHHHHHHHLHHHDDH#',
  '#HHLHHHHHHHHHHHHHHDDDDH#',
  '#HHHHHHLHHHHHHHLHDDDDDH#',
  '#HHHLHHHHHHDDDDDDDDDDDH#',
  '#HHHHHDDDDDDDDDDDDDDDD#.',
  '#HHHHDD##########DDDD#..',
  '.#HHHD#..........####...',
  '.#HHHD#.................',
  '..#HHD#.................',
  '...###..................',
] as const;

const HAIR_AFRO_FRONT = [
  '......############......',
  '....##HHLLLLLHHHHH##....',
  '..##HHLHHHHHHHHHHHHH##..',
  '.#HHLLHHHHHLHHHHHHHHDH#.',
  '#HHHHHHLHHHHHHHHLHHHDDH#',
  '#HHLHHHHHHHHHHHHHHDDDDH#',
  '#HHHHHHLHHHHHHHLHDDDDDH#',
  '#HHHHH############DDDDH#',
  '#HHHH#............#DDDH#',
  '.#HH#..............#DD#.',
  '..##................##..',
] as const;

const HAIR_AFRO_BACK = [
  '......############......',
  '....##HHLLLLLHHHHH##....',
  '..##HHLHHHHHHHHHHHHH##..',
  '.#HHLLHHHHHLHHHHHHHHDH#.',
  '#HHHHHHLHHHHHHHHLHHHDDH#',
  '#HHLHHHHHHHHHHHHHHDDDDH#',
  '#HHHHHHLHHHHHHHLHDDDDDH#',
  '#HHHLHHHHHHDDDDDDDDDDDH#',
  '#HHHHHDDDDDDDDDDDDDDDDH#',
  '.#HHHHDDDDDDDDDDDDDDDD#.',
  '..#HHHDDDDDDDDDDDDDDD#..',
  '...##DDDDDDDDDDDDDD##...',
  '.....##############.....',
] as const;

// 6. MEDIUM — Médio / Repicado até pescoço/ombros
const HAIR_MEDIUM_DIAG = [
  '.....###########.....',
  '...##HHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHDDDDDD#.',
  '.#HHHHHHDDDDDDDDDDD#.',
  '.#HHHHH##DDDDDDDD##..',
  '.#HHHHH#.............',
  '.#HHHHD#.............',
  '.#HHHHD#.............',
  '.#HHHDD#.............',
  '.#HHHD#..............',
  '..#HHD#..............',
  '..#HD#...............',
  '...##................',
] as const;

const HAIR_MEDIUM_FRONT = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHH##########DDDD#.',
  '.#HHH#..........#DDD#.',
  '.#HHH#..........#DDD#.',
  '.#HHD#..........#DDD#.',
  '.#HHD#..........#DDD#.',
  '..#HD#..........#DD#..',
  '...##............##...',
] as const;

const HAIR_MEDIUM_BACK = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHHDDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHHHHHHHHHDDDDDDD#.',
  '.#HHHHHHHHHHDDDDDDDD#.',
  '.#HHHHHHHHDDDDDDDDDD#.',
  '.#HHHHHHHDDDDDDDDDDD#.',
  '.#HHHHHDDDDDDDDDDDDD#.',
  '..#HHHDDDDDDDDDDDD#...',
  '...##HHDDDDDDDDDD##...',
  '.....############.....',
] as const;

// 7. LONG — Longo Solto caindo pelas costas e ombros
const HAIR_LONG_DIAG = [
  '......###########.....',
  '....##HHHHHHHHHHH##...',
  '...#HHLLLLLHHHHHHHH#..',
  '..#HHLHHHHHHHHHHHDDH#.',
  '..#HHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHHHHHDDDDDDDDDDD#.',
  '.#HHHHHH##DDDDDDDD##..',
  '.#HHHHHH#.............',
  '.#HHHHHD#.............',
  '.#HHHHHD#.............',
  '.#HHHHDD#.............',
  '.#HHHHDD#.............',
  '.#HHHLDD#.............',
  '.#HHHHDD#.............',
  '.#HHHDDD#.............',
  '.#HHHDDD#.............',
  '.#HHDDDD#.............',
  '..#HDDD#..............',
  '..#HDD#...............',
  '...###................',
] as const;

const HAIR_LONG_FRONT = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHH##########DDDD#.',
  '.#HHH#..........#DDD#.',
  '.#HHH#..........#DDD#.',
  '.#HHH#..........#DDD#.',
  '.#HHD#..........#DDD#.',
  '.#HHD#..........#DDD#.',
  '.#HHD#..........#DDD#.',
  '.#HDD#..........#DDD#.',
  '.#HDD#..........#DDD#.',
  '..#HD#..........#DD#..',
  '..#HD#..........#DD#..',
  '...##............##...',
] as const;

const HAIR_LONG_BACK = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHHDDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHHHHHHHHHDDDDDDD#.',
  '.#HHHHHHHHHHDDDDDDDD#.',
  '.#HHHHHHHHHDDDDDDDDD#.',
  '.#HHHHHHHHDDDDDDDDDD#.',
  '.#HHHHHHHHDDDDDDDDDD#.',
  '.#HHHHHHHDDDDDDDDDDD#.',
  '.#HHHHHHHDDDDDDDDDDD#.',
  '.#HHHHHHDDDDDDDDDDDD#.',
  '.#HHHHHDDDDDDDDDDDDD#.',
  '.#HHHHDDDDDDDDDDDDDD#.',
  '..#HHHDDDDDDDDDDDDD#..',
  '..#HHDDDDDDDDDDDDDD#..',
  '...##DDDDDDDDDDDD##...',
  '.....############.....',
] as const;

// 8. PONYTAIL — Rabo de Cavalo dinâmico ao girar
const HAIR_PONYTAIL_DIAG = [
  '........##########.....',
  '......##HHHHHHHHHH##...',
  '.....#HHLLLLLHHHHHHH#..',
  '....#HHLHHHHHHHHHHDDH#.',
  '....#HHHHHHHHHHHHDDDD#.',
  '...#HHHHHHHHHHHHDDDDDD#',
  '..#THHHHHDDDDDDDDDDDD#.',
  '.#HHTHHH##########DD#..',
  '#HHL#HHD#..............',
  '#HHH##HD#..............',
  '#HHD#.###..............',
  '#HHD#..................',
  '#HDD#..................',
  '.#HD#..................',
  '..##...................',
] as const;

const HAIR_PONYTAIL_BACK = [
  '.....############.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHH#TTTT#DDDDDD#.',
  '.#HHHHH#HHLLHH#DDDDD#.',
  '..#HHHH#HHHHHD#DDDD#..',
  '...###.#HHHHDD#.###...',
  '.......#HHHHDD#.......',
  '.......#HHHDDD#.......',
  '........#HHDD#........',
  '........#HDDD#........',
  '.........####.........',
] as const;

// 9. BUN — Coque alto estilizado
const HAIR_BUN_DIAG = [
  '......######..........',
  '....##HHLLHH##........',
  '...#HLLHHHHHHD#.......',
  '...#HHHHHHHDDD#.......',
  '...##TTTTTTTT##.......',
  '...##HHHHHHHHHH##.....',
  '..#HHLLLLLHHHHHHH#....',
  '.#HHLHHHHHHHHHHDDH#...',
  '.#HHHHHHHHHHHHDDDD#...',
  '.#HHHHHHHHHHDDDDDD#...',
  '.#HHHHHDDDDDDDDDDD#...',
  '.#HHHHDD##########....',
  '.#HHHHD#..............',
  '..#HHD#...............',
  '...###................',
] as const;

const HAIR_BUN_FRONT = [
  '........######........',
  '......##HHLLHH##......',
  '.....#HLLHHHHHHD#.....',
  '.....#HHHHHHHDDD#.....',
  '.....##TTTTTTTT##.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHH##########DDDD#.',
  '.#HH##..........##DD#.',
  '..##..............##..',
] as const;

const HAIR_BUN_BACK = [
  '........######........',
  '......##HHLLHH##......',
  '.....#HLLHHHHHHD#.....',
  '.....#HHHHHHHDDD#.....',
  '.....##TTTTTTTT##.....',
  '...##HHHHHHHHHHHH##...',
  '..#HHLLLLLHHHHHHHHH#..',
  '.#HHLHHHHHHHHHHHHDDH#.',
  '.#HHHHHHHHHHHHHHDDDD#.',
  '.#HHHHHHHHHHHHDDDDDD#.',
  '.#HHHHHDDDDDDDDDDDDD#.',
  '..#HHHDDDDDDDDDDDD#...',
  '...###############....',
] as const;

// 10. CAP — Boné com aba definida e cor independente (capColor)
const HAIR_CAP_DIAG = [
  '.....##########.........',
  '...##CCCCCCCCCC##.......',
  '..#CCLLLLCCCCCCCC#......',
  '.#CCLCCCCCCCCCCCCD#.....',
  '.#CCCCCCCAAACCCCCDD#....',
  '.#CCCCCCCCCCCCCCDDDD#...',
  '.#DDDDDDDDDDDDDDDDDD##..',
  '.#DDDDDDDD############D#',
  '..########..############',
] as const;

const HAIR_CAP_FRONT = [
  '.....############.....',
  '...##CCCCCCCCCCCC##...',
  '..#CCLLLLCCCCCCCCCC#..',
  '.#CCLCCCCCCCCCCCCCDD#.',
  '.#CCCCCCCAAACCCCCDDD#.',
  '.#CCCCCCCCCCCCCCDDDD#.',
  '.#DDDDDDDDDDDDDDDDDD#.',
  '..##################..',
  '...################...',
] as const;

const HAIR_CAP_BACK = [
  '.....############.....',
  '...##CCCCCCCCCCCC##...',
  '..#CCLLLLCCCCCCCCCC#..',
  '.#CCCCCCCCCCCCCCCCDD#.',
  '.#CCCCCCCCCCCCCCDDDD#.',
  '.#CCCCCCCCCCCCCCDDDD#.',
  '.#DDDDDDDDDDDDDDDDDD#.',
  '.#DDDDDD######DDDDDD#.',
  '..######......######..',
] as const;

// 11. BALD — Calota craniana 100% lisa em skinTone (sem resíduo de cabelo)
const BALD_DOME_DIAG = [
  '....##########....',
  '..##SSLLLLSSSS##..',
  '.#SSLSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSDD#',
  '.#SSDDSSSSSSSSSDD#',
  '..#DD.............',
] as const;

const BALD_DOME_FRONT = [
  '.....##########.....',
  '...##SSLLLLSSSS##...',
  '..#SSLSSSSSSSSSSDD#.',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '..#SD..........DDS#.',
] as const;

const BALD_DOME_BACK = [
  '.....##########.....',
  '...##SSLLLLSSSS##...',
  '..#SSLSSSSSSSSSSDD#.',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSDDDDDDDDDDDDD#.',
  '..#SDDDDDDDDDDDDD#..',
  '...#DDDDDDDDDDDD#...',
  '....############....',
] as const;

function getHairLayerCanvas(
  hairStyle: HairStyle,
  hairColor: string,
  capColor: string,
  skinTone: string,
  direction: SpriteDirection,
): HTMLCanvasElement {
  const mirror = isWestMirrored(direction);
  const back = isBackFacing(direction);
  const front = direction === 'south';
  const dirKey = getDirKey(direction);
  const colorKey =
    hairStyle === 'BALD' ? skinTone : hairStyle === 'CAP' ? capColor : hairColor;
  const cacheKey = `${hairStyle}|${colorKey}|${dirKey}`;
  const cached = hairCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (hairStyle === 'BALD') {
    const baldPalette: Record<string, string> = {
      '#': '#1C1613',
      S: skinTone,
      L: shadeHex(skinTone, 1.22),
      D: shadeHex(skinTone, 0.87),
    };

    if (back) {
      drawPixelMatrix(ctx, BALD_DOME_BACK, 22, 3, baldPalette, false);
    } else if (front) {
      drawPixelMatrix(ctx, BALD_DOME_FRONT, 22, 3, baldPalette, false);
    } else {
      drawPixelMatrix(ctx, BALD_DOME_DIAG, 22, 3, baldPalette, mirror);
    }

    // Brilho especular suave no topo da careca
    const shineX = mirror ? SPRITE_SIZE - 1 - 28 : 28;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(shineX, 5, 2, 1);
    ctx.fillRect(shineX - (mirror ? -1 : 1), 6, 1, 1);

    hairCanvasCache.set(cacheKey, canvas);
    return canvas;
  }

  const activeHex = hairStyle === 'CAP' ? capColor : hairColor;
  const palette: Record<string, string> = {
    '#': '#0A0B0E',
    H: activeHex,
    C: activeHex,
    L: shadeHex(activeHex, 1.28),
    D: shadeHex(activeHex, 0.65),
    A: '#F8FAFC',
    T: '#F59E0B',
  };

  switch (hairStyle) {
    case 'SHORT':
    case 'BUZZCUT':
      if (back) drawPixelMatrix(ctx, HAIR_SHORT_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_SHORT_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_SHORT_DIAG, 21, 2, palette, mirror);
      break;

    case 'UNDERCUT':
      if (back) drawPixelMatrix(ctx, HAIR_UNDERCUT_BACK, 21, 1, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_UNDERCUT_FRONT, 21, 1, palette, false);
      else drawPixelMatrix(ctx, HAIR_UNDERCUT_DIAG, 21, 0, palette, mirror);
      break;

    case 'SIDE_PART':
      if (back) drawPixelMatrix(ctx, HAIR_SHORT_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_SIDE_PART_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_SIDE_PART_DIAG, 21, 2, palette, mirror);
      break;

    case 'CURLY':
    case 'TWISTS_STRAIGHT':
      if (back) drawPixelMatrix(ctx, HAIR_CURLY_BACK, 22, 1, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_CURLY_FRONT, 22, 1, palette, false);
      else drawPixelMatrix(ctx, HAIR_CURLY_DIAG, 21, 1, palette, mirror);
      break;

    case 'AFRO':
    case 'JEWFRO':
      if (back) drawPixelMatrix(ctx, HAIR_AFRO_BACK, 20, 0, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_AFRO_FRONT, 20, 0, palette, false);
      else drawPixelMatrix(ctx, HAIR_AFRO_DIAG, 20, 0, palette, mirror);
      break;

    case 'MEDIUM':
    case 'BEDHEAD':
      if (back) drawPixelMatrix(ctx, HAIR_MEDIUM_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_MEDIUM_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_MEDIUM_DIAG, 21, 2, palette, mirror);
      break;

    case 'LONG':
      if (back) drawPixelMatrix(ctx, HAIR_LONG_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_LONG_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_LONG_DIAG, 20, 2, palette, mirror);
      break;

    case 'PONYTAIL':
      if (direction === 'north') drawPixelMatrix(ctx, HAIR_PONYTAIL_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_SHORT_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_PONYTAIL_DIAG, 18, 2, palette, mirror);
      break;

    case 'BUN':
      if (back) drawPixelMatrix(ctx, HAIR_BUN_BACK, 21, 0, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_BUN_FRONT, 21, 0, palette, false);
      else drawPixelMatrix(ctx, HAIR_BUN_DIAG, 21, 0, palette, mirror);
      break;

    case 'CAP':
      if (back) drawPixelMatrix(ctx, HAIR_CAP_BACK, 21, 2, palette, false);
      else if (front) drawPixelMatrix(ctx, HAIR_CAP_FRONT, 21, 2, palette, false);
      else drawPixelMatrix(ctx, HAIR_CAP_DIAG, 21, 2, palette, mirror);
      break;
  }

  hairCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getHairLayerTexture(
  hairStyle: HairStyle,
  hairColor: string,
  capColor: string,
  skinTone: string,
  direction: SpriteDirection,
): Texture {
  const dirKey = getDirKey(direction);
  const colorKey =
    hairStyle === 'BALD' ? skinTone : hairStyle === 'CAP' ? capColor : hairColor;
  const cacheKey = `${hairStyle}|${colorKey}|${dirKey}`;
  const cached = hairTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getHairLayerCanvas(hairStyle, hairColor, capColor, skinTone, direction);
  const texture = canvasToNearestTexture(canvas);
  hairTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 3 — Barba / Bigode (FacialHairStyle) acompanhando hairColor
// ============================================================================

const STUBBLE_DIAG = [
  'S.........S',
  'S..S.S.S..S',
  '.S.SSSSS.S.',
  '..SSSSSSS..',
] as const;

const STUBBLE_FRONT = [
  'S.........S',
  'S..SSSSS..S',
  '.S.SSSSS.S.',
  '..SSSSSSS..',
] as const;

const STUBBLE_SIDE = [
  '....S..S',
  '...S.SSS',
  '....SSSS',
  '.....SSS',
] as const;

const GOATEE_DIAG = [
  '....HHHHH..',
  '...H....H..',
  '....HHHH...',
  '.....DD....',
] as const;

const GOATEE_FRONT = [
  '...HHHHH...',
  '..H.....H..',
  '...HHHHH...',
  '....DDD....',
] as const;

const GOATEE_SIDE = [
  '.....HHH',
  '......HH',
  '.....HDD',
  '......DD',
] as const;

const FULL_BEARD_DIAG = [
  '#.........#',
  '#H..HHH..H#',
  '#HH#...#HH#',
  '.#HHHHHHH#.',
  '..#HHDDD#..',
  '...#####...',
] as const;

const FULL_BEARD_FRONT = [
  '#.........#',
  '#H.HHHHH.H#',
  '#HH#...#HH#',
  '.#HHHHHHH#.',
  '..#HHDDD#..',
  '...#####...',
] as const;

const FULL_BEARD_SIDE = [
  '...#...H',
  '...#HHHH',
  '....#HHD',
  '.....#DD',
  '......##',
] as const;

function getFacialHairCanvas(
  facialHair: FacialHairStyle,
  hairColor: string,
  direction: SpriteDirection,
): HTMLCanvasElement {
  const dirKey = getDirKey(direction);
  const cacheKey = `${facialHair}|${hairColor}|${dirKey}`;
  const cached = facialHairCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx || facialHair === 'NONE' || isBackFacing(direction)) {
    facialHairCanvasCache.set(cacheKey, canvas);
    return canvas;
  }

  const mirror = isWestMirrored(direction);
  const palette: Record<string, string> = {
    '#': '#0A0B0E',
    H: hairColor,
    D: shadeHex(hairColor, 0.68),
    S: shadeHex(hairColor, 0.78, 0.55),
  };

  if (facialHair === 'STUBBLE') {
    if (direction === 'south') drawPixelMatrix(ctx, STUBBLE_FRONT, 26, 16, palette, false);
    else if (isSideProfile(direction)) drawPixelMatrix(ctx, STUBBLE_SIDE, 31, 16, palette, mirror);
    else drawPixelMatrix(ctx, STUBBLE_DIAG, 27, 16, palette, mirror);
  } else if (facialHair === 'GOATEE') {
    if (direction === 'south') drawPixelMatrix(ctx, GOATEE_FRONT, 26, 16, palette, false);
    else if (isSideProfile(direction)) drawPixelMatrix(ctx, GOATEE_SIDE, 31, 16, palette, mirror);
    else drawPixelMatrix(ctx, GOATEE_DIAG, 27, 16, palette, mirror);
  } else if (facialHair === 'FULL_BEARD') {
    if (direction === 'south') drawPixelMatrix(ctx, FULL_BEARD_FRONT, 26, 15, palette, false);
    else if (isSideProfile(direction)) drawPixelMatrix(ctx, FULL_BEARD_SIDE, 31, 15, palette, mirror);
    else drawPixelMatrix(ctx, FULL_BEARD_DIAG, 27, 15, palette, mirror);
  }

  facialHairCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getFacialHairTexture(
  facialHair: FacialHairStyle,
  hairColor: string,
  direction: SpriteDirection,
): Texture {
  const dirKey = getDirKey(direction);
  const cacheKey = `${facialHair}|${hairColor}|${dirKey}`;
  const cached = facialHairTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getFacialHairCanvas(facialHair, hairColor, direction);
  const texture = canvasToNearestTexture(canvas);
  facialHairTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 4 — Acessórios (Óculos, Headset TI, Gorro)
// ============================================================================

const GLASSES_DIAG_MATRIX = [
  '......####..####.',
  '######GLG###GLG##',
  '.....#GGG#.#GGG#.',
  '......###...###..',
] as const;

const GLASSES_FRONT_MATRIX = [
  '..####...####..',
  '##GLGG###GLGG##',
  '.#GGGG#.#GGGG#.',
  '..####...####..',
] as const;

const GLASSES_SIDE_MATRIX = [
  '......####.',
  '######GLGG#',
  '.....#GGGG#',
  '......####.',
] as const;

// Headset TI: arco superior + concha auricular + haste do microfone + LED ciano
const HEADSET_DIAG_MATRIX = [
  '.....##########.....',
  '...##MMMMMMMMMM##...',
  '..#MM..........MM#..',
  '.#M..............M#.',
  '.#M..............M#.',
  '.#M...............#.',
  '#M#.................',
  '#MM#................',
  '#MCM#...............',
  '#MMM#...............',
  '#MM#................',
  '.##MMM..............',
  '......MMM...........',
  '.........MMCC.......',
] as const;

const HEADSET_FRONT_MATRIX = [
  '.....############.....',
  '...##MMMMMMMMMMMM##...',
  '..#MM............MM#..',
  '.#M................M#.',
  '.#M................M#.',
  '#M#................#M#',
  '#MM#..............#MM#',
  '#MCM#............#MCM#',
  '#MMM#............#MMM#',
  '#MM#..............#MM#',
  '.##MMM............##..',
  '.....MMMMCC...........',
] as const;

const HEADSET_BACK_MATRIX = [
  '.....############.....',
  '...##MMMMMMMMMMMM##...',
  '..#MM............MM#..',
  '.#M................M#.',
  '.#M................M#.',
  '#M#................#M#',
  '#MM#..............#MM#',
  '#MCM#............#MCM#',
  '#MMM#............#MMM#',
  '#MM#..............#MM#',
  '.##................##.',
] as const;

// Gorro (Beanie) de malha com dobra canelada na testa
const BEANIE_DIAG_MATRIX = [
  '......########......',
  '....##BBBBBBBB##....',
  '...#BBLLLLBBBBBD#...',
  '..#BBLBBBBBBBBDDD#..',
  '..#BBBBBBBBBBBDDD#..',
  '.#BBBBBBBBBBBBDDDD#.',
  '.#DDDDDDDDDDDDDDDD#.',
  '.#B#D#B#D#B#D#B#D##.',
  '.##################.',
] as const;

const BEANIE_FRONT_MATRIX = [
  '......##########......',
  '....##BBBBBBBBBB##....',
  '...#BBLLLLBBBBBBBD#...',
  '..#BBLBBBBBBBBBBDDD#..',
  '.#BBBBBBBBBBBBBBDDDD#.',
  '.#DDDDDDDDDDDDDDDDDD#.',
  '.#B#D#B#D#B#D#B#D#B##.',
  '..##################..',
] as const;

function getAccessoryCanvas(
  accessory: AvatarAccessory,
  capColor: string,
  direction: SpriteDirection,
): HTMLCanvasElement {
  const dirKey = getDirKey(direction);
  const colorKey = accessory === 'BEANIE' ? capColor : 'default';
  const cacheKey = `${accessory}|${colorKey}|${dirKey}`;
  const cached = accessoryCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx || accessory === 'NONE') {
    accessoryCanvasCache.set(cacheKey, canvas);
    return canvas;
  }

  const mirror = isWestMirrored(direction);
  const back = isBackFacing(direction);

  if (accessory === 'GLASSES') {
    if (!back) {
      const palette: Record<string, string> = {
        '#': '#0F172A',
        G: 'rgba(186, 230, 253, 0.52)',
        L: 'rgba(255, 255, 255, 0.92)',
      };
      if (direction === 'south') {
        drawPixelMatrix(ctx, GLASSES_FRONT_MATRIX, 24, 12, palette, false);
      } else if (isSideProfile(direction)) {
        drawPixelMatrix(ctx, GLASSES_SIDE_MATRIX, 28, 13, palette, mirror);
      } else {
        drawPixelMatrix(ctx, GLASSES_DIAG_MATRIX, 24, 12, palette, mirror);
      }
    }
  } else if (accessory === 'HEADSET') {
    const palette: Record<string, string> = {
      '#': '#090D16',
      M: '#334155',
      C: '#38BDF8',
    };
    if (back) {
      drawPixelMatrix(ctx, HEADSET_BACK_MATRIX, 21, 5, palette, false);
    } else if (direction === 'south') {
      drawPixelMatrix(ctx, HEADSET_FRONT_MATRIX, 21, 5, palette, false);
    } else {
      drawPixelMatrix(ctx, HEADSET_DIAG_MATRIX, 22, 4, palette, mirror);
    }
  } else if (accessory === 'BEANIE') {
    const palette: Record<string, string> = {
      '#': '#0A0B0E',
      B: capColor,
      L: shadeHex(capColor, 1.25),
      D: shadeHex(capColor, 0.68),
    };
    if (direction === 'south' || back) {
      drawPixelMatrix(ctx, BEANIE_FRONT_MATRIX, 21, 1, palette, false);
    } else {
      drawPixelMatrix(ctx, BEANIE_DIAG_MATRIX, 22, 1, palette, mirror);
    }
  }

  accessoryCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getAccessoryTexture(
  accessory: AvatarAccessory,
  capColor: string,
  direction: SpriteDirection,
): Texture {
  const dirKey = getDirKey(direction);
  const colorKey = accessory === 'BEANIE' ? capColor : 'default';
  const cacheKey = `${accessory}|${colorKey}|${dirKey}`;
  const cached = accessoryTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getAccessoryCanvas(accessory, capColor, direction);
  const texture = canvasToNearestTexture(canvas);
  accessoryTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 5 — Item na Mão (TABLET nativo, COFFEE, LAPTOP, CABLE)
// ============================================================================

const HAND_COFFEE_MATRIX = [
  '..S.S....',
  '...S.....',
  '.######..',
  '#CCCCCC##',
  '#WWWWWW#W',
  '#WWLLWW##',
  '#WWWWWW#.',
  '#DDDDDD#.',
  '.######..',
] as const;

const HAND_LAPTOP_MATRIX = [
  '..########..',
  '.#GGGGGGGG#.',
  '.#GLLLLLLG#.',
  '.#GLLCCLLG#.',
  '.#GLLLLLLG#.',
  '###########.',
  '#DDDDDDDDDD#',
  '.##########.',
] as const;

const HAND_CABLE_MATRIX = [
  '..######..',
  '.#BBBBBB#.',
  '#BB####BB#',
  '#B#....#B#',
  '#BB####BB#',
  '.#BBBBBB#.',
  '..##BB##..',
  '....#Y#...',
  '....###...',
] as const;

function getHandItemCanvas(
  handItem: AvatarHandItem,
  direction: SpriteDirection,
): HTMLCanvasElement {
  const dirKey = getDirKey(direction);
  const cacheKey = `${handItem}|${dirKey}`;
  const cached = handItemCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  // TABLET usa o tablet ciano nativo do sprite base
  if (!ctx || handItem === 'TABLET') {
    handItemCanvasCache.set(cacheKey, canvas);
    return canvas;
  }

  const mirror = isWestMirrored(direction);
  const originX = direction === 'south' ? 37 : direction === 'north' ? 18 : 37;
  const originY = direction === 'north' ? 32 : 30;

  if (handItem === 'COFFEE') {
    const palette: Record<string, string> = {
      '#': '#0A0B0E',
      W: '#F8FAFC',
      L: '#FFFFFF',
      D: '#CBD5E1',
      C: '#451A03',
      S: 'rgba(226, 232, 240, 0.72)',
    };
    drawPixelMatrix(ctx, HAND_COFFEE_MATRIX, originX, originY, palette, mirror);
  } else if (handItem === 'LAPTOP') {
    const palette: Record<string, string> = {
      '#': '#0A0B0E',
      G: '#334155',
      D: '#64748B',
      L: '#38BDF8',
      C: '#E0F2FE',
    };
    drawPixelMatrix(ctx, HAND_LAPTOP_MATRIX, originX - 1, originY, palette, mirror);
  } else if (handItem === 'CABLE') {
    const palette: Record<string, string> = {
      '#': '#0A0B0E',
      B: '#2563EB',
      Y: '#FACC15',
    };
    drawPixelMatrix(ctx, HAND_CABLE_MATRIX, originX, originY, palette, mirror);
  }

  handItemCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getHandItemTexture(
  handItem: AvatarHandItem,
  direction: SpriteDirection,
): Texture {
  const dirKey = getDirKey(direction);
  const cacheKey = `${handItem}|${dirKey}`;
  const cached = handItemTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getHandItemCanvas(handItem, direction);
  const texture = canvasToNearestTexture(canvas);
  handItemTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// PREVIEW AO VIVO (Compartilhado com Modal "Meu Avatar" e MiniAvatar.tsx)
// ============================================================================

export async function renderAvatarPreviewToCanvas(
  targetCanvas: HTMLCanvasElement,
  rawConfig: AvatarConfig,
  direction: SpriteDirection = 'south-east',
): Promise<void> {
  const config = normalizeAvatarConfig(rawConfig, rawConfig.shirtColor);
  const [baseImages] = await Promise.all([loadTechnicianSprites(), loadLpcAvatarSheets()]);
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  targetCanvas.width = SPRITE_SIZE;
  targetCanvas.height = SPRITE_SIZE;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  // Prioridade: Sprites modulares Universal LPC 256x64 com tint dinâmico
  const lpcComposed = getComposedLpcCanvas(config, direction);
  if (lpcComposed) {
    ctx.drawImage(lpcComposed, 0, 0);
    return;
  }

  // Fallback: Renderizador procedural legado sobre sprites base PixelLab
  // 1. Base PNG recolorido
  ctx.drawImage(getRecoloredBaseCanvas(baseImages, direction, config), 0, 0);

  // 2. Barba / Bigode (sobre a mandíbula, antes de cabelos longos/acessórios)
  const facialHair = config.facialHair ?? 'NONE';
  if (facialHair !== 'NONE') {
    ctx.drawImage(getFacialHairCanvas(facialHair, config.hairColor, direction), 0, 0);
  }

  // 3. Cabelo / Boné / Careca
  const capColor = config.capColor ?? config.shirtColor;
  ctx.drawImage(
    getHairLayerCanvas(config.hairStyle, config.hairColor, capColor, config.skinTone, direction),
    0,
    0,
  );

  // 4. Acessório (Óculos / Headset TI / Gorro)
  const accessory = config.accessory ?? (config.glasses ? 'GLASSES' : 'NONE');
  if (accessory !== 'NONE') {
    ctx.drawImage(getAccessoryCanvas(accessory, capColor, direction), 0, 0);
  }

  // 5. Item na mão (se diferente do Tablet nativo)
  const handItem = config.handItem ?? 'TABLET';
  if (handItem !== 'TABLET') {
    ctx.drawImage(getHandItemCanvas(handItem, direction), 0, 0);
  }
}

// ============================================================================
// GERENCIADOR DE AVATARES EM CAMADAS NO PIXIJS (Ancoragem 0.5, 0.9 | zIndex)
// ============================================================================

interface AvatarNode {
  userId: string;
  container: Container;
  characterContainer: Container;
  baseSprite: Sprite;
  facialHairSprite: Sprite;
  hairSprite: Sprite;
  accessorySprite: Sprite;
  handItemSprite: Sprite;
  baseRing: Graphics;
  activeRing: Graphics;
  config: AvatarConfig;
  currentX: number;
  currentY: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  animElapsed: number;
  animDuration: number;
  facing: SpriteDirection;
  lastRoomId: string | null;
  lastSignature: string;
}

export interface LiveAvatarAnchor {
  userId: string;
  worldX: number;
  worldY: number;
  roomId: string | null;
}

function getEffectiveConfig(user: UserSummaryDTO): AvatarConfig {
  return normalizeAvatarConfig(user.avatarConfig, user.avatarColor);
}

export class AvatarLayerManager {
  public readonly container: Container;
  private readonly baseImages: BaseSpriteImageMap;
  private readonly nodes = new Map<string, AvatarNode>();

  constructor(baseImages: BaseSpriteImageMap) {
    this.baseImages = baseImages;
    this.container = new Container();
    this.container.label = 'avatars-layer';
    this.container.sortableChildren = true;
  }

  public getLiveAnchors(): Map<string, LiveAvatarAnchor> {
    const map = new Map<string, LiveAvatarAnchor>();
    for (const node of this.nodes.values()) {
      map.set(node.userId, {
        userId: node.userId,
        worldX: node.currentX,
        worldY: node.currentY + node.characterContainer.y,
        roomId: node.lastRoomId,
      });
    }
    return map;
  }

  public sync(
    rooms: RoomDTO[],
    activeUserId: string | null,
  ): void {
    const visibleUserIds = new Set<string>();

    for (const room of rooms) {
      const occupants = room.users ?? [];
      if (occupants.length === 0) continue;

      const spreadTargets = resolveSpreadRoomPositions(room, occupants);
      for (const user of occupants) {
        visibleUserIds.add(user.id);
        const target =
          spreadTargets.get(user.id) ??
          resolveRoomAvatarPosition(room, user.spawnSlotIndex, 0);
        const cfg = getEffectiveConfig(user);

        const signature = [
          user.status,
          user.avatarColor,
          cfg.skinTone,
          cfg.shirtColor,
          cfg.hairStyle,
          cfg.hairColor,
          cfg.capColor ?? '',
          cfg.facialHair ?? 'NONE',
          cfg.accessory ?? (cfg.glasses ? 'GLASSES' : 'NONE'),
          cfg.handItem ?? 'TABLET',
          user.id === activeUserId ? 'active' : '',
        ].join('|');

        const existing = this.nodes.get(user.id);
        if (!existing) {
          const node = this.createNode(
            user,
            cfg,
            target.isoPos.x,
            target.isoPos.y,
            target.zIndex,
            activeUserId,
            signature,
          );
          node.container.alpha = 1;
          this.nodes.set(user.id, node);
          this.container.addChild(node.container);
          continue;
        }

        if (existing.lastSignature !== signature) {
          existing.config = cfg;
          this.refreshNodeAppearance(existing, user, cfg, activeUserId);
          existing.lastSignature = signature;
        }

        existing.container.alpha = 1;

        const dx = target.isoPos.x - existing.targetX;
        const dy = target.isoPos.y - existing.targetY;
        const distance = Math.hypot(dx, dy);

        if (distance > 1.5) {
          existing.startX = existing.currentX;
          existing.startY = existing.currentY;
          existing.targetX = target.isoPos.x;
          existing.targetY = target.isoPos.y;
          existing.animElapsed = 0;
          existing.animDuration = existing.lastRoomId === room.id ? 0.24 : 0.36;
          existing.facing = pickDirectionSprite(
            target.isoPos.x - existing.currentX,
            target.isoPos.y - existing.currentY,
          );
          this.applyLayeredTextures(existing, existing.facing);
        }

        existing.lastRoomId = room.id;
        existing.container.zIndex = target.zIndex;
      }
    }

    for (const [userId, node] of this.nodes.entries()) {
      if (!visibleUserIds.has(userId)) {
        this.container.removeChild(node.container);
        node.container.destroy({ children: true });
        this.nodes.delete(userId);
      }
    }
  }

  public tick(deltaSeconds: number, elapsedSeconds: number): void {
    for (const node of this.nodes.values()) {
      if (node.animElapsed < node.animDuration) {
        node.animElapsed = Math.min(node.animDuration, node.animElapsed + deltaSeconds);
        const t = node.animDuration > 0 ? node.animElapsed / node.animDuration : 1;
        const eased = 1 - Math.pow(1 - t, 3);
        const arcLift = Math.sin(t * Math.PI) * 10;

        node.currentX = node.startX + (node.targetX - node.startX) * eased;
        node.currentY = node.startY + (node.targetY - node.startY) * eased;
        node.container.position.set(node.currentX, node.currentY);
        node.characterContainer.y = -arcLift;

        if (t >= 1) {
          node.characterContainer.y = 0;
          node.facing = 'south-east';
          this.applyLayeredTextures(node, 'south-east');
        }
      }

      if (node.activeRing.visible) {
        node.activeRing.alpha = 0.55 + 0.45 * Math.sin(elapsedSeconds * 4.5);
      }
    }
  }

  public destroy(): void {
    for (const node of this.nodes.values()) {
      node.container.destroy({ children: true });
    }
    this.nodes.clear();
    this.container.destroy({ children: true });
  }

  private createLayeredSprite(): Sprite {
    const sprite = new Sprite(Texture.EMPTY);
    // Regra do PRD: ancoragem nos pés (0.5, 0.9) e pixels nítidos
    sprite.anchor.set(0.5, 0.9);
    sprite.roundPixels = true;
    return sprite;
  }

  private applyLayeredTextures(node: AvatarNode, direction: SpriteDirection): void {
    const cfg = normalizeAvatarConfig(node.config, node.config.shirtColor);

    // Prioridade: Sprites modulares Universal LPC 256x64 (textura composta com scaleMode='nearest')
    const lpcTexture = getComposedLpcTexture(cfg, direction);
    if (lpcTexture) {
      node.baseSprite.texture = lpcTexture;
      node.facialHairSprite.visible = false;
      node.hairSprite.visible = false;
      node.accessorySprite.visible = false;
      node.handItemSprite.visible = false;
      return;
    }

    // Fallback procedural caso os sprites LPC não estejam disponíveis
    const capColor = cfg.capColor ?? cfg.shirtColor;
    const facialHair = cfg.facialHair ?? 'NONE';
    const accessory = cfg.accessory ?? (cfg.glasses ? 'GLASSES' : 'NONE');
    const handItem = cfg.handItem ?? 'TABLET';

    // 1. Camada Base (Sprite PNG do PixelLab com pele/camisa recalibrados)
    node.baseSprite.texture = getBaseSpriteTexture(this.baseImages, direction, cfg);

    // 2. Barba / Bigode
    if (facialHair !== 'NONE' && !isBackFacing(direction)) {
      node.facialHairSprite.texture = getFacialHairTexture(facialHair, cfg.hairColor, direction);
      node.facialHairSprite.visible = true;
    } else {
      node.facialHairSprite.visible = false;
    }

    // 3. Cabelo / Boné / Careca
    node.hairSprite.texture = getHairLayerTexture(
      cfg.hairStyle,
      cfg.hairColor,
      capColor,
      cfg.skinTone,
      direction,
    );
    node.hairSprite.visible = true;

    // 4. Acessório (Óculos / Headset TI / Gorro)
    if (accessory !== 'NONE') {
      node.accessorySprite.texture = getAccessoryTexture(accessory, capColor, direction);
      node.accessorySprite.visible = true;
    } else {
      node.accessorySprite.visible = false;
    }

    // 5. Item na mão
    if (handItem !== 'TABLET') {
      node.handItemSprite.texture = getHandItemTexture(handItem, direction);
      node.handItemSprite.visible = true;
    } else {
      node.handItemSprite.visible = false;
    }
  }

  private createNode(
    user: UserSummaryDTO,
    config: AvatarConfig,
    x: number,
    y: number,
    zIndex: number,
    activeUserId: string | null,
    signature: string,
  ): AvatarNode {
    const container = new Container();
    container.position.set(x, y);
    container.zIndex = zIndex;

    const baseRing = new Graphics();
    const activeRing = new Graphics();

    const characterContainer = new Container();
    characterContainer.label = `avatar-layers-${user.username}`;
    characterContainer.scale.set(1.1);

    const baseSprite = this.createLayeredSprite();
    const facialHairSprite = this.createLayeredSprite();
    const hairSprite = this.createLayeredSprite();
    const accessorySprite = this.createLayeredSprite();
    const handItemSprite = this.createLayeredSprite();

    characterContainer.addChild(
      baseSprite,
      facialHairSprite,
      hairSprite,
      accessorySprite,
      handItemSprite,
    );

    container.addChild(activeRing, baseRing, characterContainer);

    const node: AvatarNode = {
      userId: user.id,
      container,
      characterContainer,
      baseSprite,
      facialHairSprite,
      hairSprite,
      accessorySprite,
      handItemSprite,
      baseRing,
      activeRing,
      config,
      currentX: x,
      currentY: y,
      startX: x,
      startY: y,
      targetX: x,
      targetY: y,
      animElapsed: 1,
      animDuration: 1,
      facing: 'south-east',
      lastRoomId: user.currentRoomId,
      lastSignature: signature,
    };

    this.drawBaseRings(node, user, config.shirtColor, activeUserId);
    this.applyLayeredTextures(node, 'south-east');
    characterContainer.alpha = user.status === 'UNAVAILABLE' ? 0.62 : 1;

    return node;
  }

  private drawBaseRings(
    node: AvatarNode,
    user: UserSummaryDTO,
    accentHex: string,
    activeUserId: string | null,
  ): void {
    const accentColor = hexToNumber(accentHex);
    const statusColor = hexToNumber(STATUS_PRESENTATION[user.status].colorHex);

    node.baseRing.clear();
    node.baseRing.ellipse(0, 2, 16, 8).fill({ color: 0x04070d, alpha: 0.65 });
    node.baseRing
      .ellipse(0, 0, 15, 7.5)
      .fill({ color: accentColor, alpha: 0.25 })
      .stroke({ width: 2, color: accentColor, alpha: 0.95 });

    node.activeRing.clear();
    if (user.id === activeUserId) {
      node.activeRing.ellipse(0, 0, 21, 10.5).stroke({
        width: 2.2,
        color: statusColor,
        alpha: 0.9,
      });
      node.activeRing.visible = true;
    } else {
      node.activeRing.visible = false;
    }
  }

  private refreshNodeAppearance(
    node: AvatarNode,
    user: UserSummaryDTO,
    config: AvatarConfig,
    activeUserId: string | null,
  ): void {
    this.drawBaseRings(node, user, config.shirtColor, activeUserId);
    this.applyLayeredTextures(node, node.facing);
    node.characterContainer.alpha = user.status === 'UNAVAILABLE' ? 0.62 : 1;
  }
}
