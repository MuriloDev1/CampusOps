import { Container, Graphics, Sprite, Text, Texture, TextureStyle } from 'pixi.js';
import {
  buildDefaultAvatarConfig,
  type AvatarConfig,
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
  type SpriteDirection,
} from './iso.js';

TextureStyle.defaultOptions.scaleMode = 'nearest';

const SPRITE_SIZE = 64;
const RECENT_BUBBLE_WINDOW_MS = 10 * 60 * 1000; // 10 minutos

export type BaseSpriteImageMap = Record<SpriteDirection, HTMLImageElement>;

let cachedBaseImagesPromise: Promise<BaseSpriteImageMap> | null = null;

// Caches de texturas PixiJS com scaleMode='nearest'
const baseCanvasCache = new Map<string, HTMLCanvasElement>();
const baseTextureCache = new Map<string, Texture>();
const hairCanvasCache = new Map<string, HTMLCanvasElement>();
const hairTextureCache = new Map<string, Texture>();
const glassesCanvasCache = new Map<string, HTMLCanvasElement>();
const glassesTextureCache = new Map<string, Texture>();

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
    const entries = await Promise.all(
      ALL_SPRITE_DIRECTIONS.map(async (direction) => {
        const img = await loadImage(`/sprites/${direction}.png`);
        return [direction, img] as const;
      }),
    );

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

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const apply = (c: number) =>
    factor >= 1
      ? clampByte(c + (255 - c) * (factor - 1))
      : clampByte(c * factor);
  return `rgb(${apply(r)}, ${apply(g)}, ${apply(b)})`;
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
 * Define exatamente a região do cabelo original em cada uma das 8 direções do sprite PixelLab,
 * permitindo substituir completamente o cabelo preto original sem deixar bordas vazando.
 */
function isInOriginalHairZone(direction: SpriteDirection, x: number, y: number): boolean {
  if (direction === 'south-east') {
    return (
      (y >= 0 && y <= 7 && x >= 21 && x <= 42) ||
      (y >= 8 && y <= 12 && x >= 21 && x <= 29)
    );
  }
  if (direction === 'south-west') {
    return (
      (y >= 0 && y <= 7 && x >= 21 && x <= 42) ||
      (y >= 8 && y <= 12 && x >= 34 && x <= 42)
    );
  }
  if (direction === 'south') {
    return (
      (y >= 0 && y <= 7 && x >= 20 && x <= 43) ||
      (y >= 8 && y <= 10 && ((x >= 21 && x <= 25) || (x >= 38 && x <= 42)))
    );
  }
  if (direction === 'east') {
    return (
      (y >= 1 && y <= 7 && x >= 20 && x <= 41) ||
      (y >= 8 && y <= 16 && x >= 20 && x <= 32)
    );
  }
  if (direction === 'west') {
    return (
      (y >= 1 && y <= 7 && x >= 22 && x <= 43) ||
      (y >= 8 && y <= 16 && x >= 31 && x <= 43)
    );
  }
  // north, north-east, north-west: toda a nuca/topo da cabeça
  return y >= 0 && y <= 17 && x >= 20 && x <= 43;
}

function isOuterSilhouettePixel(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
): boolean {
  if (r >= 52 || g >= 52 || b >= 52) return false;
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
  config: AvatarConfig,
): HTMLCanvasElement {
  const cacheKey = `${direction}|${config.skinTone}|${config.shirtColor}|${config.hairStyle}|${config.hairColor}`;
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
  const [targetHairR, targetHairG, targetHairB] = hexToRgb(config.hairColor);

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
      // Pele real do rosto/orelha começa a partir de y >= 7 (evita confundir brilho castanho do cabelo em y=2..6)
      const isSkinPixel =
        y >= 7 && r > 120 && r > g + 10 && g > b + 6 && r - b > 26;

      // 1. Região do cabelo original: cobre completamente o preto original
      if (inHairZone && !isSkinPixel) {
        if (config.hairStyle === 'bald') {
          // Remove o topete alto (y=0..1) e preenche a calota craniana limpa com skinTone
          if (y <= 1) {
            data[idx + 3] = 0;
          } else if (outerOutline) {
            // Mantém o contorno escuro externo do crânio
            continue;
          } else {
            const domeShade = y <= 5 ? 1.06 : y <= 10 ? 0.98 : 0.87;
            data[idx] = clampByte(targetSkinR * domeShade);
            data[idx + 1] = clampByte(targetSkinG * domeShade);
            data[idx + 2] = clampByte(targetSkinB * domeShade);
          }
          continue;
        }

        // Para estilos com cabelo/boné, preserva apenas o contorno externo da silhueta
        // e recolora todo o preenchimento interno para hairColor (zero vazamento de preto!)
        if (!outerOutline) {
          const hairFactor = Math.max(0.62, Math.min(1.18, (lum + 22) / 86));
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

      // 4. Camisa polo (preserva o notebook/tablet ciano sob o braço do sprite base)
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
  const cacheKey = `${direction}|${config.skinTone}|${config.shirtColor}|${config.hairStyle}|${config.hairColor}`;
  const cached = baseTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getRecoloredBaseCanvas(baseImages, direction, config);
  const texture = canvasToNearestTexture(canvas);
  baseTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 2 — Cabelos, Boné e Calota Craniana ("Careca") Recalibrados (+2..3px)
// ============================================================================

// Cabelo curto: desce até a testa (y=8) e cobre totalmente a costeleta lateral (y=12)
const HAIR_SHORT_DIAG_MATRIX = [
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

const HAIR_SHORT_FRONT_MATRIX = [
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

// Rabo de cavalo: coroa cheia descendo até y=9 + costeleta + rabo longo atrás
const HAIR_PONYTAIL_DIAG_MATRIX = [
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
  '.#HD#..................',
  '..##...................',
] as const;

// Cabelo cacheado: volume texturizado cobrindo totalmente a cabeça e laterais
const HAIR_CURLY_MATRIX = [
  '....####..#####.....',
  '..##HHHH##HHHHH##...',
  '.#HHLHHHHHHHHLHHH#..',
  '#HHHHHLHHHHHHHHHDH#.',
  '#HHLHHHHHHHHHHDDHH#.',
  '#HHHHHHLHHHHDDDDDH#.',
  '#HHHHDDDDHHDDDDDDH#.',
  '.#HHH####DDDD####...',
  '.#HHHD#..####.......',
  '.#HHD#..............',
  '..###...............',
] as const;

// Boné: reposicionado 2–3px mais baixo, cobrindo toda a copa (y=2..10) e aba à frente
const HAIR_CAP_DIAG_MATRIX = [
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

const HAIR_CAP_FRONT_MATRIX = [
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

const HAIR_CAP_BACK_MATRIX = [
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

// Calota craniana limpa para "Careca" usando skinTone + outline superior + brilho
const BALD_DOME_DIAG_MATRIX = [
  '....##########....',
  '..##SSLLLLSSSS##..',
  '.#SSLSSSSSSSSSDD#.',
  '.#SSSSSSSSSSSSSD#.',
  '.#SSSSSSSSSSSSSD#.',
  '.#SSSDSSSSSSSSSD#.',
  '.#SSDD............',
  '.#SDD.............',
  '..#D..............',
] as const;

const BALD_DOME_FRONT_MATRIX = [
  '.....##########.....',
  '...##SSLLLLSSSS##...',
  '..#SSLSSSSSSSSSSDD#.',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '.#SSSSSSSSSSSSSSSDD#',
  '..#SD..........DDS#.',
] as const;

function getHairLayerCanvas(
  hairStyle: HairStyle,
  hairColor: string,
  skinTone: string,
  direction: SpriteDirection,
): HTMLCanvasElement {
  const mirror = isWestMirrored(direction);
  const back = isBackFacing(direction);
  const front = direction === 'south';
  const side = isSideProfile(direction);
  const dirKey = `${mirror ? 'W' : 'E'}|${back ? 'B' : front ? 'F' : side ? 'P' : 'D'}`;
  const cacheKey = `${hairStyle}|${hairStyle === 'bald' ? skinTone : hairColor}|${dirKey}`;
  const cached = hairCanvasCache.get(cacheKey);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (hairStyle === 'bald') {
    const baldPalette: Record<string, string> = {
      '#': '#1C1613',
      S: skinTone,
      L: shadeHex(skinTone, 1.24),
      D: shadeHex(skinTone, 0.88),
    };

    if (front || back) {
      drawPixelMatrix(ctx, BALD_DOME_FRONT_MATRIX, 22, 2, baldPalette, false);
    } else {
      drawPixelMatrix(ctx, BALD_DOME_DIAG_MATRIX, 22, 2, baldPalette, mirror);
    }

    // Brilho especular suave no topo da careca
    const shineX = mirror ? SPRITE_SIZE - 1 - 28 : 28;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(shineX, 4, 2, 1);
    ctx.fillRect(shineX - (mirror ? -1 : 1), 5, 1, 1);

    hairCanvasCache.set(cacheKey, canvas);
    return canvas;
  }

  const palette: Record<string, string> = {
    '#': '#14110F',
    H: hairColor,
    C: hairColor,
    L: shadeHex(hairColor, 1.3),
    D: shadeHex(hairColor, 0.72),
    A: '#F8FAFC',
    T: '#F59E0B',
  };

  if (hairStyle === 'short') {
    if (front || back) {
      drawPixelMatrix(ctx, HAIR_SHORT_FRONT_MATRIX, 21, 2, palette, false);
    } else {
      drawPixelMatrix(ctx, HAIR_SHORT_DIAG_MATRIX, 21, 2, palette, mirror);
    }
  } else if (hairStyle === 'ponytail') {
    if (front) {
      drawPixelMatrix(ctx, HAIR_SHORT_FRONT_MATRIX, 21, 2, palette, false);
    } else {
      drawPixelMatrix(ctx, HAIR_PONYTAIL_DIAG_MATRIX, 18, 2, palette, mirror);
    }
  } else if (hairStyle === 'curly') {
    drawPixelMatrix(ctx, HAIR_CURLY_MATRIX, 21, 1, palette, mirror);
  } else if (hairStyle === 'cap') {
    if (back) {
      drawPixelMatrix(ctx, HAIR_CAP_BACK_MATRIX, 21, 2, palette, false);
    } else if (front) {
      drawPixelMatrix(ctx, HAIR_CAP_FRONT_MATRIX, 21, 2, palette, false);
    } else {
      // Desce o boné para y=2 cobrindo totalmente o topo do cabelo original até a testa
      drawPixelMatrix(ctx, HAIR_CAP_DIAG_MATRIX, 21, 2, palette, mirror);
    }
  }

  hairCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getHairLayerTexture(
  hairStyle: HairStyle,
  hairColor: string,
  skinTone: string,
  direction: SpriteDirection,
): Texture {
  const mirror = isWestMirrored(direction);
  const back = isBackFacing(direction);
  const front = direction === 'south';
  const side = isSideProfile(direction);
  const dirKey = `${mirror ? 'W' : 'E'}|${back ? 'B' : front ? 'F' : side ? 'P' : 'D'}`;
  const cacheKey = `${hairStyle}|${hairStyle === 'bald' ? skinTone : hairColor}|${dirKey}`;
  const cached = hairTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = getHairLayerCanvas(hairStyle, hairColor, skinTone, direction);
  const texture = canvasToNearestTexture(canvas);
  hairTextureCache.set(cacheKey, texture);
  return texture;
}

// ============================================================================
// CAMADA 3 — Óculos Procedurais Pixel Art Centralizados na Linha dos Olhos
// ============================================================================

// SOUTH-EAST / SOUTH-WEST: olhos exatamente em y=13..14, orelha em y=13..15
const GLASSES_DIAG_MATRIX = [
  '......####..####.',
  '######GLG###GLG##',
  '.....#GGG#.#GGG#.',
  '......###...###..',
] as const;

// SOUTH (de frente): olhos exatamente em x=26..29 e x=33..36, y=13..14
const GLASSES_FRONT_MATRIX = [
  '..####...####..',
  '##GLGG###GLGG##',
  '.#GGGG#.#GGGG#.',
  '..####...####..',
] as const;

// EAST / WEST (perfil): olho em x=35..37 (east) / x=25..27 (west), y=14..15
const GLASSES_SIDE_MATRIX = [
  '......####.',
  '######GLGG#',
  '.....#GGGG#',
  '......####.',
] as const;

function getGlassesLayerCanvas(direction: SpriteDirection): HTMLCanvasElement {
  const cached = glassesCanvasCache.get(direction);
  if (cached) return cached;

  const canvas = createPixelCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx || isBackFacing(direction)) {
    glassesCanvasCache.set(direction, canvas);
    return canvas;
  }

  const palette: Record<string, string> = {
    '#': '#0F172A',
    G: 'rgba(186, 230, 253, 0.52)',
    L: 'rgba(255, 255, 255, 0.92)',
  };

  if (direction === 'south') {
    drawPixelMatrix(ctx, GLASSES_FRONT_MATRIX, 24, 12, palette, false);
  } else if (direction === 'east') {
    drawPixelMatrix(ctx, GLASSES_SIDE_MATRIX, 28, 13, palette, false);
  } else if (direction === 'west') {
    drawPixelMatrix(ctx, GLASSES_SIDE_MATRIX, 28, 13, palette, true);
  } else {
    // south-east (normal) e south-west (espelhado com precisão na linha dos olhos y=13..14)
    drawPixelMatrix(ctx, GLASSES_DIAG_MATRIX, 24, 12, palette, isWestMirrored(direction));
  }

  glassesCanvasCache.set(direction, canvas);
  return canvas;
}

function getGlassesLayerTexture(direction: SpriteDirection): Texture {
  const cached = glassesTextureCache.get(direction);
  if (cached) return cached;

  const canvas = getGlassesLayerCanvas(direction);
  const texture = canvasToNearestTexture(canvas);
  glassesTextureCache.set(direction, texture);
  return texture;
}

// ============================================================================
// PREVIEW AO VIVO (Compartilhado com o Modal "Meu Avatar" em 4x pixelated)
// ============================================================================

export async function renderAvatarPreviewToCanvas(
  targetCanvas: HTMLCanvasElement,
  config: AvatarConfig,
  direction: SpriteDirection = 'south-east',
): Promise<void> {
  const baseImages = await loadTechnicianSprites();
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  targetCanvas.width = SPRITE_SIZE;
  targetCanvas.height = SPRITE_SIZE;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  // 1. Base PNG recolorido (com notebook nativo do sprite preservado)
  ctx.drawImage(getRecoloredBaseCanvas(baseImages, direction, config), 0, 0);
  // 2. Cabelo / Boné / Careca
  ctx.drawImage(
    getHairLayerCanvas(config.hairStyle, config.hairColor, config.skinTone, direction),
    0,
    0,
  );
  // 3. Óculos centralizados na linha dos olhos
  if (config.glasses) {
    ctx.drawImage(getGlassesLayerCanvas(direction), 0, 0);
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
  hairSprite: Sprite;
  glassesSprite: Sprite;
  baseRing: Graphics;
  activeRing: Graphics;
  namePlate: Container;
  bubble: Container;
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

function getEffectiveConfig(user: UserSummaryDTO): AvatarConfig {
  return user.avatarConfig ?? buildDefaultAvatarConfig(user.avatarColor);
}

function createNamePlate(
  user: UserSummaryDTO,
  accentHex: string,
  verticalOffset = 0,
): Container {
  const wrapper = new Container();
  const firstName = user.name.trim().split(/\s+/)[0] ?? user.username;
  const presentation = STATUS_PRESENTATION[user.status];
  const statusColor = hexToNumber(presentation.colorHex);
  const accentColor = hexToNumber(accentHex);

  const glyphText = new Text({
    text: presentation.glyph,
    style: {
      fontFamily: 'IBM Plex Sans, system-ui, sans-serif',
      fontSize: 10,
      fontWeight: '700',
      fill: statusColor,
    },
  });
  glyphText.anchor.set(0, 0.5);
  glyphText.roundPixels = true;

  const nameText = new Text({
    text: firstName,
    style: {
      fontFamily: 'Chakra Petch, system-ui, sans-serif',
      fontSize: 11,
      fontWeight: '700',
      fill: 0xf1f5f9,
    },
  });
  nameText.anchor.set(0, 0.5);
  nameText.roundPixels = true;

  const paddingX = 7;
  const glyphWidth = 12;
  const width = Math.max(48, nameText.width + paddingX * 2 + glyphWidth);
  const height = 20;

  const bg = new Graphics();
  bg.roundRect(-width / 2, -height / 2, width, height, 3)
    .fill({ color: 0x080c14, alpha: 0.96 })
    .stroke({ width: 1.5, color: accentColor, alpha: 0.95 });

  glyphText.position.set(-width / 2 + 6, 0);
  nameText.position.set(-width / 2 + 18, 0);
  wrapper.addChild(bg, glyphText, nameText);
  wrapper.position.set(0, -70 - verticalOffset);

  return wrapper;
}

function createStatusBubble(
  statusText: string | null,
  showFullBubble: boolean,
  verticalOffset = 0,
): Container {
  const wrapper = new Container();
  const trimmed = statusText?.trim() ?? '';
  if (!showFullBubble || !trimmed) {
    wrapper.visible = false;
    return wrapper;
  }

  const display = trimmed.length > 40 ? `${trimmed.slice(0, 39)}…` : trimmed;
  const bubbleText = new Text({
    text: display,
    style: {
      fontFamily: 'IBM Plex Sans, system-ui, sans-serif',
      fontSize: 10,
      fontWeight: '600',
      fill: 0x080c14,
    },
  });
  bubbleText.anchor.set(0.5, 0.5);
  bubbleText.roundPixels = true;

  const width = Math.min(210, Math.max(52, bubbleText.width + 14));
  const height = 20;

  const bg = new Graphics();
  bg.roundRect(-width / 2, -height / 2, width, height, 3)
    .fill({ color: 0xf1f5f9, alpha: 1 })
    .stroke({ width: 1.5, color: 0x2a3a52 });

  bg.poly([-4, height / 2 - 1, 4, height / 2 - 1, 0, height / 2 + 4]).fill({
    color: 0xf1f5f9,
    alpha: 1,
  });

  wrapper.addChild(bg, bubbleText);
  wrapper.position.set(0, -94 - verticalOffset);
  return wrapper;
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

  public sync(
    rooms: RoomDTO[],
    activeUserId: string | null,
    userUpdatedAt: Record<string, number> = {},
    selectedRoomId: string | null = null,
  ): void {
    const visibleUserIds = new Set<string>();
    const nowMs = Date.now();

    // Primeiro coleta todas as posições para aplicar declutter vertical simples
    const placements: Array<{
      room: RoomDTO;
      user: UserSummaryDTO;
      target: ReturnType<typeof resolveRoomAvatarPosition>;
    }> = [];

    for (const room of rooms) {
      const occupants = room.users ?? [];
      const slotUsageCount = new Map<number, number>();

      for (const user of occupants) {
        visibleUserIds.add(user.id);
        const used = slotUsageCount.get(user.spawnSlotIndex) ?? 0;
        slotUsageCount.set(user.spawnSlotIndex, used + 1);
        const target = resolveRoomAvatarPosition(room, user.spawnSlotIndex, used);
        placements.push({ room, user, target });
      }
    }

    // Declutter vertical: se dois avatares estiverem próximos, desloca o rótulo verticalmente
    const verticalOffsetByUser = new Map<string, number>();
    const placedLabels: Array<{ x: number; y: number; level: number }> = [];
    for (const item of placements) {
      let level = 0;
      for (const other of placedLabels) {
        if (
          Math.abs(other.x - item.target.isoPos.x) < 56 &&
          Math.abs(other.y - item.target.isoPos.y) < 34 &&
          other.level === level
        ) {
          level += 1;
        }
      }
      placedLabels.push({ x: item.target.isoPos.x, y: item.target.isoPos.y, level });
      verticalOffsetByUser.set(item.user.id, level * 22);
    }

    for (const { room, user, target } of placements) {
      const cfg = getEffectiveConfig(user);
      const changedAt = userUpdatedAt[user.id] ?? 0;
      const isRecentlyChanged = changedAt > 0 && nowMs - changedAt < RECENT_BUBBLE_WINDOW_MS;
      const showFullBubble = user.id === activeUserId || isRecentlyChanged;
      const verticalOffset = verticalOffsetByUser.get(user.id) ?? 0;
      const isDimmed = selectedRoomId !== null && room.id !== selectedRoomId;

      const signature = [
        user.name,
        user.status,
        user.statusText ?? '',
        user.avatarColor,
        cfg.skinTone,
        cfg.shirtColor,
        cfg.hairStyle,
        cfg.hairColor,
        cfg.glasses ? '1' : '0',
        user.id === activeUserId ? 'active' : '',
        showFullBubble ? 'bubble1' : 'bubble0',
        String(verticalOffset),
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
          showFullBubble,
          verticalOffset,
          signature,
        );
        node.container.alpha = isDimmed ? 0.45 : 1;
        this.nodes.set(user.id, node);
        this.container.addChild(node.container);
        continue;
      }

      if (existing.lastSignature !== signature) {
        existing.config = cfg;
        this.refreshNodeAppearance(
          existing,
          user,
          cfg,
          activeUserId,
          showFullBubble,
          verticalOffset,
        );
        existing.lastSignature = signature;
      }

      existing.container.alpha = isDimmed ? 0.45 : 1;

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
    const cfg = node.config;

    // 1. Camada Base (Sprite PNG do PixelLab com pele/camisa recalibrados)
    node.baseSprite.texture = getBaseSpriteTexture(this.baseImages, direction, cfg);

    // 2. Camada Procedural de Cabelo / Boné / Careca
    node.hairSprite.texture = getHairLayerTexture(
      cfg.hairStyle,
      cfg.hairColor,
      cfg.skinTone,
      direction,
    );
    node.hairSprite.visible = true;

    // 3. Camada Procedural de Óculos
    if (cfg.glasses && !isBackFacing(direction)) {
      node.glassesSprite.texture = getGlassesLayerTexture(direction);
      node.glassesSprite.visible = true;
    } else {
      node.glassesSprite.visible = false;
    }
  }

  private createNode(
    user: UserSummaryDTO,
    config: AvatarConfig,
    x: number,
    y: number,
    zIndex: number,
    activeUserId: string | null,
    showFullBubble: boolean,
    verticalOffset: number,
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
    const hairSprite = this.createLayeredSprite();
    const glassesSprite = this.createLayeredSprite();

    characterContainer.addChild(baseSprite, hairSprite, glassesSprite);

    const namePlate = createNamePlate(user, config.shirtColor, verticalOffset);
    const bubble = createStatusBubble(user.statusText, showFullBubble, verticalOffset);

    container.addChild(activeRing, baseRing, characterContainer, namePlate, bubble);

    const node: AvatarNode = {
      userId: user.id,
      container,
      characterContainer,
      baseSprite,
      hairSprite,
      glassesSprite,
      baseRing,
      activeRing,
      namePlate,
      bubble,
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
    showFullBubble: boolean,
    verticalOffset: number,
  ): void {
    this.drawBaseRings(node, user, config.shirtColor, activeUserId);
    this.applyLayeredTextures(node, node.facing);
    node.characterContainer.alpha = user.status === 'UNAVAILABLE' ? 0.62 : 1;

    node.container.removeChild(node.namePlate);
    node.namePlate.destroy({ children: true });
    node.namePlate = createNamePlate(user, config.shirtColor, verticalOffset);
    node.container.addChild(node.namePlate);

    node.container.removeChild(node.bubble);
    node.bubble.destroy({ children: true });
    node.bubble = createStatusBubble(user.statusText, showFullBubble, verticalOffset);
    node.container.addChild(node.bubble);
  }
}
