import { Container, Graphics, Polygon } from 'pixi.js';
import type {
  RoomDTO,
  RoomEquipment,
  RoomType,
  RoomVisualState,
} from '@campusops/shared';
import {
  computeIslandClusters,
  getRoomCorners,
  getRoomVisualState,
  gridToIso,
  type RoomAlertMeta,
} from './iso.js';
import { getBuildingTheme } from './buildingTheme.js';

const WALL_HEIGHT = 42;
const WALL_THICKNESS = 5;

interface RoomPalette {
  floor: number;
  floorAlt: number;
  wallLeft: number;
  wallRight: number;
  wallTop: number;
}

const ROOM_PALETTES: Record<RoomType, RoomPalette> = {
  TI_BASE: {
    floor: 0x172a45,
    floorAlt: 0x1f385c,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x1fb6a6,
  },
  COMPUTER_LAB: {
    floor: 0x122b36,
    floorAlt: 0x193947,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  AUDITORIUM: {
    floor: 0x2b1a30,
    floorAlt: 0x37223e,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  CLASSROOM: {
    floor: 0x1b2432,
    floorAlt: 0x243043,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
};

type RoomThemeKind =
  | 'VIDEO'
  | 'AUDIO'
  | 'ATELIE'
  | 'MECANICA'
  | 'CIVIL'
  | 'ARQUITETURA'
  | 'MAQUETARIA'
  | 'QUIMICA'
  | 'HIDRAULICA'
  | 'AUDITORIO_TERREO'
  | 'RECEPTION'
  | 'DINING'
  | 'ADMIN_OFFICE'
  | 'LOUNGE'
  | 'TI_INFRA'
  | 'JURI';

function getRoomThemeKind(room: RoomDTO): RoomThemeKind | null {
  const normalized = room.code
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (normalized === 'JURI') return 'JURI';
  if (normalized === 'VIDEO') return 'VIDEO';
  if (normalized === 'AUDIO') return 'AUDIO';
  if (normalized === 'ATELIE') return 'ATELIE';
  if (normalized === 'MECANICA') return 'MECANICA';
  if (normalized === 'CIVIL') return 'CIVIL';
  if (normalized === 'ARQUITETURA') return 'ARQUITETURA';
  if (normalized === 'MAQUETARIA') return 'MAQUETARIA';
  if (normalized === 'QUIMICA') return 'QUIMICA';
  if (normalized === 'HIDRAULICA') return 'HIDRAULICA';
  if (normalized === 'AUDITORIO') return 'AUDITORIO_TERREO';
  if (normalized === 'CAA' || normalized === 'ATEND-OBJ') return 'RECEPTION';
  if (normalized === 'COZINHA-F1' || normalized === 'LANCHONETE') return 'DINING';
  if (normalized === 'SALA-PROF') return 'LOUNGE';
  if (normalized === 'TI-INFRA') return 'TI_INFRA';
  if (
    normalized === 'MKT-ATHON' ||
    normalized === 'MKT-OBJ' ||
    normalized === 'DIRETORIA-SEC' ||
    normalized === 'DP' ||
    normalized === 'COMPRAS' ||
    normalized === 'SEC-PROF' ||
    normalized.startsWith('COORD-')
  ) {
    return 'ADMIN_OFFICE';
  }
  return null;
}

const THEME_PALETTES: Partial<Record<RoomThemeKind, RoomPalette>> = {
  VIDEO: {
    floor: 0x171c28,
    floorAlt: 0x21283a,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  AUDIO: {
    floor: 0x1f1a2b,
    floorAlt: 0x2b243c,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  ATELIE: {
    floor: 0x261d2b,
    floorAlt: 0x33273a,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  MECANICA: {
    floor: 0x1c2129,
    floorAlt: 0x272e3a,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  CIVIL: {
    floor: 0x21252d,
    floorAlt: 0x2c323d,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  ARQUITETURA: {
    floor: 0x1c2533,
    floorAlt: 0x263245,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  MAQUETARIA: {
    floor: 0x1d2624,
    floorAlt: 0x273430,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  QUIMICA: {
    floor: 0x15252b,
    floorAlt: 0x1e343d,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  HIDRAULICA: {
    floor: 0x142434,
    floorAlt: 0x1c3247,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x475569,
  },
  AUDITORIO_TERREO: {
    floor: 0x2d1832,
    floorAlt: 0x3b2042,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0xa855f7,
  },
  RECEPTION: {
    floor: 0x1a2636,
    floorAlt: 0x233347,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x38bdf8,
  },
  DINING: {
    floor: 0x27201a,
    floorAlt: 0x352b22,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0xf59e0b,
  },
  ADMIN_OFFICE: {
    floor: 0x1b2330,
    floorAlt: 0x243042,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x64748b,
  },
  LOUNGE: {
    floor: 0x241f2a,
    floorAlt: 0x312a39,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x94a3b8,
  },
  TI_INFRA: {
    floor: 0x181c36,
    floorAlt: 0x21274a,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0x818cf8,
  },
  JURI: {
    floor: 0x261a1a,
    floorAlt: 0x342323,
    wallLeft: 0x334155,
    wallRight: 0x1e293b,
    wallTop: 0xb45309,
  },
};

export interface RenderedRoomHandle {
  room: RoomDTO;
  visualState: RoomVisualState;
  alertMeta: RoomAlertMeta;
  container: Container;
  statusOverlay: Graphics;
  hoverOverlay: Graphics;
}

function drawIsoBox(
  g: Graphics,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  heightPx: number,
  topColor: number,
  leftColor: number,
  rightColor: number,
  strokeColor?: number,
): void {
  const [n, e, s, w] = getRoomCorners(gx, gy, gw, gh);
  const topN = { x: n.x, y: n.y - heightPx };
  const topE = { x: e.x, y: e.y - heightPx };
  const topS = { x: s.x, y: s.y - heightPx };
  const topW = { x: w.x, y: w.y - heightPx };

  // Face esquerda (S-W), face direita (E-S) e topo claro com borda nítida
  g.poly([w.x, w.y, s.x, s.y, topS.x, topS.y, topW.x, topW.y])
    .fill({ color: leftColor })
    .stroke({ width: 1.2, color: 0x080c14, alpha: 0.85 });
  g.poly([s.x, s.y, e.x, e.y, topE.x, topE.y, topS.x, topS.y])
    .fill({ color: rightColor })
    .stroke({ width: 1.2, color: 0x080c14, alpha: 0.8 });
  g.poly([topN.x, topN.y, topE.x, topE.y, topS.x, topS.y, topW.x, topW.y])
    .fill({ color: topColor })
    .stroke({
      width: 1.2,
      color: strokeColor ?? 0x080c14,
      alpha: strokeColor !== undefined ? 0.65 : 0.75,
    });
}

export function drawFloorPlatform(rooms: readonly RoomDTO[]): Graphics {
  const g = new Graphics();
  g.roundPixels = true;

  const islands = computeIslandClusters(rooms);
  const slabDepth = 16;
  const pad = 0.45;

  // Passarelas neutras (2-3 tiles) ligando A-B-C e Anexo Fund 1 <-> Prédio C
  const byKey = new Map(
    islands.filter((i) => i.buildingKey !== null).map((i) => [i.buildingKey!, i]),
  );
  const walkwayPairs: Array<[string, string]> = [
    ['A', 'B'],
    ['A', 'C'],
    ['B', 'C'],
    ['FUND1', 'C'],
  ];

  for (const [k1, k2] of walkwayPairs) {
    const a = byKey.get(k1 as never);
    const b = byKey.get(k2 as never);
    if (!a || !b) continue;

    // Conecta verticalmente (A->B, A->C, FUND1->C) ou horizontalmente (B->C)
    const verticalGap = b.minGy - a.maxGy;
    const horizontalGap = b.minGx - a.maxGx;

    if (verticalGap > 0.2 && verticalGap <= 8) {
      const overlapMinX = Math.max(a.minGx, b.minGx);
      const overlapMaxX = Math.min(a.maxGx, b.maxGx);
      const midX =
        overlapMaxX > overlapMinX
          ? (overlapMinX + overlapMaxX) / 2
          : (a.minGx + a.maxGx + b.minGx + b.maxGx) / 4;
      const wGx = midX - 1.1;
      const wGy = a.maxGy + pad - 0.1;
      const wGh = Math.max(0.5, verticalGap - pad * 2 + 0.2);
      const [wn, we, ws, ww] = getRoomCorners(wGx, wGy, 2.2, wGh);
      g.poly([wn.x, wn.y, we.x, we.y, ws.x, ws.y, ww.x, ww.y])
        .fill({ color: 0x162030, alpha: 0.92 })
        .stroke({ width: 1.2, color: 0x334155, alpha: 0.75 });
      const cStart = gridToIso(midX, wGy + 0.15);
      const cEnd = gridToIso(midX, wGy + wGh - 0.15);
      g.moveTo(cStart.x, cStart.y)
        .lineTo(cEnd.x, cEnd.y)
        .stroke({ width: 1, color: 0x475569, alpha: 0.6 });
    } else if (horizontalGap > 0.2 && horizontalGap <= 8) {
      const overlapMinY = Math.max(a.minGy, b.minGy);
      const overlapMaxY = Math.min(a.maxGy, b.maxGy);
      const midY =
        overlapMaxY > overlapMinY
          ? (overlapMinY + overlapMaxY) / 2
          : (a.minGy + a.maxGy + b.minGy + b.maxGy) / 4;
      const wGx = a.maxGx + pad - 0.1;
      const wGy = midY - 1.1;
      const wGw = Math.max(0.5, horizontalGap - pad * 2 + 0.2);
      const [wn, we, ws, ww] = getRoomCorners(wGx, wGy, wGw, 2.2);
      g.poly([wn.x, wn.y, we.x, we.y, ws.x, ws.y, ww.x, ww.y])
        .fill({ color: 0x162030, alpha: 0.92 })
        .stroke({ width: 1.2, color: 0x334155, alpha: 0.75 });
      const cStart = gridToIso(wGx + 0.15, midY);
      const cEnd = gridToIso(wGx + wGw - 0.15, midY);
      g.moveTo(cStart.x, cStart.y)
        .lineTo(cEnd.x, cEnd.y)
        .stroke({ width: 1, color: 0x475569, alpha: 0.6 });
    }
  }

  for (const island of islands) {
    const minGx = island.minGx - pad;
    const minGy = island.minGy - pad;
    const cols = island.maxGx - island.minGx + pad * 2;
    const rows = island.maxGy - island.minGy + pad * 2;
    const [n, e, s, w] = getRoomCorners(minGx, minGy, cols, rows);

    // Sombra dura da ilha
    g.poly([
      n.x,
      n.y + slabDepth + 6,
      e.x,
      e.y + slabDepth + 6,
      s.x,
      s.y + slabDepth + 6,
      w.x,
      w.y + slabDepth + 6,
    ]).fill({ color: 0x04070d, alpha: 0.7 });

    // Laterais 3D da ilha do prédio
    g.poly([w.x, w.y, s.x, s.y, s.x, s.y + slabDepth, w.x, w.y + slabDepth]).fill({
      color: 0x1e293b,
    });
    g.poly([s.x, s.y, e.x, e.y, e.x, e.y + slabDepth, s.x, s.y + slabDepth]).fill({
      color: 0x0f172a,
    });

    const theme = getBuildingTheme(island.buildingKey ?? island.id);

    // Superfície da ilha com tint sutil da identidade do prédio
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: theme.tint })
      .stroke({ width: 1.5, color: 0x334155, alpha: 0.9 });

    // Borda frontal de 2px na cor accent de identidade do prédio (arestas W -> S -> E)
    g.moveTo(w.x, w.y)
      .lineTo(s.x, s.y)
      .lineTo(e.x, e.y)
      .stroke({ width: 2.2, color: theme.accent, alpha: 0.95 });

    // Grid sutil interno da ilha
    for (let x = Math.ceil(island.minGx); x < island.maxGx; x++) {
      const start = gridToIso(x, island.minGy);
      const end = gridToIso(x, island.maxGy);
      g.moveTo(start.x, start.y)
        .lineTo(end.x, end.y)
        .stroke({ width: 1, color: 0x334155, alpha: 0.25 });
    }
    for (let y = Math.ceil(island.minGy); y < island.maxGy; y++) {
      const start = gridToIso(island.minGx, y);
      const end = gridToIso(island.maxGx, y);
      g.moveTo(start.x, start.y)
        .lineTo(end.x, end.y)
        .stroke({ width: 1, color: 0x334155, alpha: 0.25 });
    }
  }

  return g;
}

function drawWallEquipment(
  g: Graphics,
  room: RoomDTO,
  equipment: RoomEquipment,
  themeKind: RoomThemeKind | null,
): void {
  // No estúdio de VÍDEO, a parede traseira exibe o ciclorama branco de gravação
  if (themeKind === 'VIDEO') return;

  const startX =
    themeKind === 'AUDIO'
      ? room.isoX + 0.35
      : room.isoX + Math.max(0.55, room.isoWidth * 0.2);
  const endX =
    themeKind === 'AUDIO'
      ? room.isoX + Math.min(room.isoWidth - 1.8, 1.85)
      : room.isoX + Math.min(room.isoWidth - 0.55, room.isoWidth * 0.8);
  const p1 = gridToIso(startX, room.isoY + 0.06);
  const p2 = gridToIso(endX, room.isoY + 0.06);

  const bottomY = 14;
  const topY = 35;

  if (equipment === 'TV') {
    g.poly([
      p1.x,
      p1.y - bottomY,
      p2.x,
      p2.y - bottomY,
      p2.x,
      p2.y - topY,
      p1.x,
      p1.y - topY,
    ])
      .fill({ color: 0x090d16 })
      .stroke({ width: 1.5, color: 0x64748b });

    const padX = (p2.x - p1.x) * 0.08;
    const padY = (p2.y - p1.y) * 0.08;
    g.poly([
      p1.x + padX,
      p1.y + padY - (bottomY + 2),
      p2.x - padX,
      p2.y - padY - (bottomY + 2),
      p2.x - padX,
      p2.y - padY - (topY - 2),
      p1.x + padX,
      p1.y + padY - (topY - 2),
    ]).fill({ color: 0x38bdf8, alpha: 0.82 });

    // Reflexo diagonal suave na tela da TV
    g.moveTo(p1.x + padX + 4, p1.y + padY - (topY - 4))
      .lineTo(p1.x + padX + 12, p1.y + padY - (bottomY + 4))
      .stroke({ width: 1.5, color: 0xe0f2fe, alpha: 0.55 });

    g.circle(p2.x - 4, p2.y - bottomY - 2, 1.6).fill({ color: 0x2ed47a });
  } else if (equipment === 'WHITEBOARD') {
    g.poly([
      p1.x,
      p1.y - (bottomY - 1),
      p2.x,
      p2.y - (bottomY - 1),
      p2.x,
      p2.y - topY,
      p1.x,
      p1.y - topY,
    ])
      .fill({ color: 0xe2e8f0 })
      .stroke({ width: 1.6, color: 0x94a3b8 });

    const mid1X = p1.x + (p2.x - p1.x) * 0.16;
    const mid1Y = p1.y + (p2.y - p1.y) * 0.16;
    const mid2X = p1.x + (p2.x - p1.x) * 0.72;
    const mid2Y = p1.y + (p2.y - p1.y) * 0.72;
    g.moveTo(mid1X, mid1Y - 25)
      .lineTo(mid2X, mid2Y - 25)
      .stroke({ width: 1.4, color: 0x2563eb, alpha: 0.6 });
    g.moveTo(mid1X, mid1Y - 20)
      .lineTo(mid1X + (p2.x - p1.x) * 0.42, mid1Y + (p2.y - p1.y) * 0.42 - 20)
      .stroke({ width: 1.2, color: 0x0f172a, alpha: 0.45 });
  } else {
    g.poly([
      p1.x,
      p1.y - (bottomY - 2),
      p2.x,
      p2.y - (bottomY - 2),
      p2.x,
      p2.y - (topY + 2),
      p1.x,
      p1.y - (topY + 2),
    ])
      .fill({ color: 0xf1f5f9, alpha: 0.95 })
      .stroke({ width: 1.5, color: 0x334155 });

    g.moveTo(p1.x - 2, p1.y - (topY + 3))
      .lineTo(p2.x + 2, p2.y - (topY + 3))
      .stroke({ width: 3, color: 0x0f172a });

    const projOrigin = gridToIso(
      room.isoX + room.isoWidth * 0.5,
      room.isoY + room.isoHeight * 0.35,
    );
    g.roundRect(projOrigin.x - 6, projOrigin.y - 25, 12, 6, 2)
      .fill({ color: 0xe2e8f0 })
      .stroke({ width: 1.2, color: 0x1e293b });
    g.circle(projOrigin.x - 2, projOrigin.y - 22, 1.8).fill({ color: 0x38bdf8 });
  }
}

function drawSwivelChair(g: Graphics, gx: number, gy: number): void {
  const chairPos = gridToIso(gx, gy);
  // Base / rodinhas
  g.ellipse(chairPos.x, chairPos.y + 1, 5.5, 2.8)
    .fill({ color: 0x0f172a })
    .stroke({ width: 1, color: 0x334155 });
  // Assento giratório
  g.ellipse(chairPos.x, chairPos.y - 4, 5, 2.5)
    .fill({ color: 0x334155 })
    .stroke({ width: 1, color: 0x080c14 });
  // Encosto ergonômico
  g.roundRect(chairPos.x - 4.5, chairPos.y - 11, 9, 6, 2)
    .fill({ color: 0x475569 })
    .stroke({ width: 1, color: 0x080c14 });
}

/**
 * Estúdio audiovisual VÍDEO: ciclorama claro, tripé com câmera apontada para o set
 * e dois refletores/softboxes com feixe de luz suave.
 */
function drawVideoStudio(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Ciclorama / fundo infinito claro (parede traseira + curva no piso)
  const cycStartX = isoX + 0.45;
  const cycEndX = isoX + Math.max(2.6, isoWidth - 0.75);
  const cycDepth = Math.min(1.15, isoHeight * 0.42);
  const cycWallH = 33;

  const wLeft = gridToIso(cycStartX, isoY + 0.06);
  const wRight = gridToIso(cycEndX, isoY + 0.06);
  const fLeft = gridToIso(cycStartX, isoY + cycDepth);
  const fRight = gridToIso(cycEndX, isoY + cycDepth);

  // Painel vertical do ciclorama
  g.poly([
    wLeft.x,
    wLeft.y,
    wRight.x,
    wRight.y,
    wRight.x,
    wRight.y - cycWallH,
    wLeft.x,
    wLeft.y - cycWallH,
  ])
    .fill({ color: 0xf1f5f9, alpha: 0.96 })
    .stroke({ width: 1.4, color: 0x94a3b8 });

  // Curva/piso branco do ciclorama
  g.poly([wLeft.x, wLeft.y, wRight.x, wRight.y, fRight.x, fRight.y, fLeft.x, fLeft.y])
    .fill({ color: 0xe2e8f0, alpha: 0.92 })
    .stroke({ width: 1.2, color: 0x94a3b8 });

  // Sombra suave na dobra parede-piso do ciclorama
  g.moveTo(wLeft.x + 2, wLeft.y + 1)
    .lineTo(wRight.x - 2, wRight.y + 1)
    .stroke({ width: 2, color: 0xcbd5e1, alpha: 0.75 });

  // 2. Dois refletores / softboxes com feixe de luz suave
  const targetCenter = gridToIso((cycStartX + cycEndX) / 2, isoY + cycDepth * 0.65);
  const softboxes = [
    { gx: isoX + 0.65, gy: isoY + isoHeight - 0.85, aimDx: 0.9, aimDy: -0.9 },
    { gx: isoX + isoWidth - 0.65, gy: isoY + isoHeight - 1.35, aimDx: -0.9, aimDy: -0.7 },
  ];

  for (const sb of softboxes) {
    const base = gridToIso(sb.gx, sb.gy);
    const headY = base.y - 22;

    // Feixe de luz suave projetado sobre o ciclorama
    g.poly([
      base.x,
      headY,
      targetCenter.x - 16,
      targetCenter.y - 6,
      targetCenter.x + 16,
      targetCenter.y + 6,
    ]).fill({ color: 0xfef08a, alpha: 0.13 });

    // Tripé do refletor
    g.moveTo(base.x - 6, base.y + 2)
      .lineTo(base.x, base.y - 5)
      .lineTo(base.x + 6, base.y + 2)
      .stroke({ width: 1.4, color: 0x0f172a });
    g.moveTo(base.x, base.y + 4)
      .lineTo(base.x, headY)
      .stroke({ width: 1.6, color: 0x475569 });

    // Caixa do softbox + difusor aceso
    const dir = sb.aimDx >= 0 ? 1 : -1;
    g.poly([
      base.x - 6 * dir,
      headY - 5,
      base.x + 5 * dir,
      headY - 8,
      base.x + 5 * dir,
      headY + 2,
      base.x - 6 * dir,
      headY + 4,
    ])
      .fill({ color: 0x1e293b })
      .stroke({ width: 1.1, color: 0x080c14 });

    g.poly([
      base.x + 1 * dir,
      headY - 7,
      base.x + 6 * dir,
      headY - 7,
      base.x + 6 * dir,
      headY + 2,
      base.x + 1 * dir,
      headY + 2,
    ])
      .fill({ color: 0xfef9c3 })
      .stroke({ width: 0.9, color: 0xfde047 });
  }

  // 3. Tripé com câmera de cinema apontada para o set
  const camBase = gridToIso(isoX + isoWidth * 0.48, isoY + isoHeight - 0.78);
  const headCenterY = camBase.y - 16;

  // Pernas do tripé
  g.moveTo(camBase.x - 8, camBase.y + 3)
    .lineTo(camBase.x, headCenterY + 2)
    .lineTo(camBase.x + 8, camBase.y + 3)
    .stroke({ width: 1.6, color: 0x0f172a });
  g.moveTo(camBase.x, camBase.y + 5)
    .lineTo(camBase.x, headCenterY + 2)
    .stroke({ width: 1.6, color: 0x475569 });

  // Corpo da câmera apontado para o ciclorama (norte-nordeste)
  g.roundRect(camBase.x - 6, headCenterY - 5, 13, 8, 2)
    .fill({ color: 0x1e293b })
    .stroke({ width: 1.2, color: 0x080c14 });
  // Lente apontada para o set
  g.poly([
    camBase.x + 5,
    headCenterY - 4,
    camBase.x + 12,
    headCenterY - 7,
    camBase.x + 12,
    headCenterY - 1,
    camBase.x + 5,
    headCenterY + 1,
  ])
    .fill({ color: 0x0f172a })
    .stroke({ width: 1, color: 0x64748b });
  // Visor lateral aceso e LED REC vermelho
  g.rect(camBase.x - 9, headCenterY - 3, 4, 3).fill({ color: 0x38bdf8 });
  g.circle(camBase.x + 2, headCenterY - 3, 1.3).fill({ color: 0xff4d5e });
}

/**
 * Estúdio ÁUDIO: ilha de produção com mesa de som (console + LEDs), cadeiras,
 * TV de retorno na parede e divisória envidraçada para cabine de podcast com microfones.
 */
function drawAudioStudio(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Ilha de produção (lado esquerdo): mesa de som + monitores de referência + cadeiras
  const deskX = isoX + 0.3;
  const deskY = isoY + 0.55;
  const deskW = 1.55;
  const deskH = 0.65;
  const deskPxH = 9;

  drawIsoBox(g, deskX, deskY, deskW, deskH, deskPxH, 0x334155, 0x1e293b, 0x0f172a, 0x64748b);

  // Painel inclinado do console de mixagem
  const [mn, me, ms, mw] = getRoomCorners(deskX + 0.14, deskY + 0.1, deskW - 0.28, deskH - 0.18);
  g.poly([
    mn.x,
    mn.y - deskPxH - 2,
    me.x,
    me.y - deskPxH - 2,
    ms.x,
    ms.y - deskPxH,
    mw.x,
    mw.y - deskPxH,
  ])
    .fill({ color: 0x0f172a })
    .stroke({ width: 1, color: 0x475569 });

  // Botões / LEDs coloridos do console (VU meter + faders)
  const ledColors = [0x2ed47a, 0x2ed47a, 0xffb020, 0x38bdf8, 0xff4d5e, 0x2ed47a];
  for (let i = 0; i < ledColors.length; i++) {
    const t = (i + 0.5) / ledColors.length;
    const lx = deskX + 0.22 + t * (deskW - 0.44);
    const pTop = gridToIso(lx, deskY + 0.24);
    const pBot = gridToIso(lx, deskY + 0.46);
    g.moveTo(pTop.x, pTop.y - deskPxH - 1)
      .lineTo(pBot.x, pBot.y - deskPxH)
      .stroke({ width: 1, color: 0x64748b });
    g.circle(pTop.x, pTop.y - deskPxH - 1.5, 1.1).fill({ color: ledColors[i]! });
  }

  // Caixas monitoras de áudio nas pontas da mesa
  drawIsoBox(g, deskX + 0.04, deskY + 0.05, 0.22, 0.22, deskPxH + 7, 0x334155, 0x0f172a, 0x1e293b);
  drawIsoBox(
    g,
    deskX + deskW - 0.26,
    deskY + 0.05,
    0.22,
    0.22,
    deskPxH + 7,
    0x334155,
    0x0f172a,
    0x1e293b,
  );

  // Cadeiras na ilha de produção
  drawSwivelChair(g, deskX + 0.48, deskY + 1.18);
  drawSwivelChair(g, deskX + 1.18, deskY + 1.18);

  // 2. Divisória acústica com vidro separando a cabine de podcast
  const divX = isoX + Math.min(2.15, isoWidth * 0.54);
  const divStart = gridToIso(divX, isoY + 0.12);
  const divEnd = gridToIso(divX, isoY + isoHeight - 0.2);
  const lowerH = 11;
  const totalH = 29;

  // Base acústica opaca
  g.poly([
    divStart.x,
    divStart.y,
    divEnd.x,
    divEnd.y,
    divEnd.x,
    divEnd.y - lowerH,
    divStart.x,
    divStart.y - lowerH,
  ])
    .fill({ color: 0x1e293b, alpha: 0.95 })
    .stroke({ width: 1.4, color: 0x475569 });

  // Visor envidraçado da cabine de podcast
  g.poly([
    divStart.x,
    divStart.y - lowerH,
    divEnd.x,
    divEnd.y - lowerH,
    divEnd.x,
    divEnd.y - totalH,
    divStart.x,
    divStart.y - totalH,
  ])
    .fill({ color: 0x38bdf8, alpha: 0.2 })
    .stroke({ width: 1.4, color: 0x64748b });

  // Reflexo sutil no vidro acústico
  const midX = (divStart.x + divEnd.x) * 0.5;
  const midY = (divStart.y + divEnd.y) * 0.5;
  g.moveTo(midX - 6, midY - totalH + 4)
    .lineTo(midX + 4, midY - lowerH - 3)
    .stroke({ width: 1.2, color: 0xe0f2fe, alpha: 0.45 });

  // 3. Cabine de podcast (lado direito): mesa + cadeiras + microfones articulados
  const tableX = divX + 0.48;
  const tableY = isoY + 0.78;
  const tableW = Math.max(0.8, isoX + isoWidth - tableX - 0.45);
  const tableH = Math.min(1.25, isoHeight - 1.35);

  // Cadeiras da cabine
  drawSwivelChair(g, tableX - 0.14, tableY + tableH * 0.5);
  drawSwivelChair(g, tableX + tableW + 0.16, tableY + tableH * 0.55);

  // Mesa de podcast
  drawIsoBox(g, tableX, tableY, tableW, tableH, 8, 0x443b35, 0x27221f, 0x332c28, 0x6b5c52);

  // Microfones de podcast com braço articulado e anel ON-AIR
  const micSpots = [
    { mx: tableX + 0.2, my: tableY + 0.3, dirX: 5 },
    { mx: tableX + tableW - 0.2, my: tableY + 0.35, dirX: -5 },
    { mx: tableX + tableW * 0.5, my: tableY + tableH - 0.22, dirX: 0 },
  ];
  for (const mic of micSpots) {
    const mp = gridToIso(mic.mx, mic.my);
    // Braço articulado
    g.moveTo(mp.x, mp.y - 8)
      .lineTo(mp.x + mic.dirX, mp.y - 16)
      .lineTo(mp.x + mic.dirX * 0.4, mp.y - 18)
      .stroke({ width: 1.3, color: 0x0f172a });
    // Cápsula do microfone + LED ON-AIR
    g.circle(mp.x + mic.dirX * 0.4, mp.y - 18, 2.2)
      .fill({ color: 0x334155 })
      .stroke({ width: 0.9, color: 0x080c14 });
    g.circle(mp.x + mic.dirX * 0.4, mp.y - 18, 0.9).fill({ color: 0xff4d5e });
  }
}

/**
 * Desenha uma estação de computador isométrica detalhada sobre uma bancada contínua:
 * monitor inclinado com moldura preta + tela acesa azul-ciano (#38BDF8) + reflexo diagonal,
 * teclado na mesa, gabinete torre com LED verde e cadeira giratória atrás do posto.
 */
function drawComputerStation(g: Graphics, gx: number, gy: number): void {
  const deskHeight = 8;

  // 1. Cadeira giratória atrás do posto (em gy + 0.62)
  drawSwivelChair(g, gx + 0.34, gy + 0.62);

  // 2. Gabinete torre ao lado direito do monitor
  drawIsoBox(g, gx + 0.58, gy + 0.08, 0.16, 0.26, deskHeight + 7, 0x334155, 0x1e293b, 0x0f172a);
  const towerLed = gridToIso(gx + 0.66, gy + 0.34);
  g.circle(towerLed.x - 1, towerLed.y - deskHeight - 4, 1.1).fill({ color: 0x2ed47a });

  // 3. Teclado plano sobre a bancada
  const [kn, ke, ks, kw] = getRoomCorners(gx + 0.12, gy + 0.26, 0.36, 0.14);
  g.poly([
    kn.x,
    kn.y - deskHeight,
    ke.x,
    ke.y - deskHeight,
    ks.x,
    ks.y - deskHeight,
    kw.x,
    kw.y - deskHeight,
  ])
    .fill({ color: 0x475569 })
    .stroke({ width: 0.9, color: 0x080c14 });
  // Fileira de teclas
  g.moveTo(kw.x + 2, kw.y - deskHeight)
    .lineTo(ke.x - 2, ke.y - deskHeight)
    .stroke({ width: 1, color: 0x94a3b8, alpha: 0.7 });

  // 4. Monitor isométrico inclinado (moldura preta + tela #38BDF8 + reflexo diagonal)
  const standBase = gridToIso(gx + 0.3, gy + 0.16);
  g.moveTo(standBase.x, standBase.y - deskHeight)
    .lineTo(standBase.x, standBase.y - deskHeight - 4)
    .stroke({ width: 2, color: 0x0f172a });

  const mLeft = gridToIso(gx + 0.1, gy + 0.14);
  const mRight = gridToIso(gx + 0.52, gy + 0.14);
  const bezelBottom = deskHeight + 3;
  const bezelTop = deskHeight + 13;

  // Moldura preta do monitor
  g.poly([
    mLeft.x,
    mLeft.y - bezelBottom,
    mRight.x,
    mRight.y - bezelBottom,
    mRight.x,
    mRight.y - bezelTop,
    mLeft.x,
    mLeft.y - bezelTop,
  ])
    .fill({ color: 0x090d16 })
    .stroke({ width: 1.2, color: 0x334155 });

  // Tela acesa em azul-ciano suave (#38BDF8)
  const dx = (mRight.x - mLeft.x) * 0.1;
  const dy = (mRight.y - mLeft.y) * 0.1;
  g.poly([
    mLeft.x + dx,
    mLeft.y + dy - (bezelBottom + 1.5),
    mRight.x - dx,
    mRight.y - dy - (bezelBottom + 1.5),
    mRight.x - dx,
    mRight.y - dy - (bezelTop - 1.5),
    mLeft.x + dx,
    mLeft.y + dy - (bezelTop - 1.5),
  ]).fill({ color: 0x38bdf8, alpha: 0.92 });

  // Reflexo diagonal nítido na tela
  g.moveTo(mLeft.x + dx + 2, mLeft.y + dy - (bezelTop - 2.5))
    .lineTo(mLeft.x + dx + 6, mLeft.y + dy - (bezelBottom + 2.5))
    .stroke({ width: 1.3, color: 0xe0f2fe, alpha: 0.8 });
}

/**
 * Ateliê de Moda: mesas largas de corte/modelagem com tecidos coloridos,
 * máquinas de costura sobre as bancadas e 2 manequins de costura.
 */
function drawAtelieRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Mesa larga de corte/modelagem central-traseira com rolos e panos de tecido
  drawIsoBox(g, isoX + 0.35, isoY + 0.35, 2.2, 0.9, 9, 0x7c5a44, 0x4d3527, 0x614432, 0x9e775c);

  // Pano aberto sobre a mesa de corte (rosa/magenta)
  const [fn, fe, fs, fw] = getRoomCorners(isoX + 0.55, isoY + 0.48, 1.1, 0.62);
  g.poly([fn.x, fn.y - 9, fe.x, fe.y - 9, fs.x, fs.y - 9, fw.x, fw.y - 9])
    .fill({ color: 0xf43f5e, alpha: 0.88 })
    .stroke({ width: 0.9, color: 0x881337 });

  // Rolos de tecido colorido na lateral da mesa (ciano e âmbar)
  const roll1 = gridToIso(isoX + 2.05, isoY + 0.62);
  g.roundRect(roll1.x - 8, roll1.y - 13, 14, 5, 2.5)
    .fill({ color: 0x14b8a6 })
    .stroke({ width: 0.9, color: 0x0f172a });
  const roll2 = gridToIso(isoX + 2.15, isoY + 0.95);
  g.roundRect(roll2.x - 7, roll2.y - 13, 13, 5, 2.5)
    .fill({ color: 0xf59e0b })
    .stroke({ width: 0.9, color: 0x0f172a });

  // 2. Bancada frontal com 2 máquinas de costura
  const frontY = isoY + isoHeight - 0.92;
  drawIsoBox(g, isoX + 0.35, frontY, 2.25, 0.52, 8, 0x6b5344, 0x423228, 0x544034, 0x856a58);
  for (const offsetX of [0.75, 1.85]) {
    const mp = gridToIso(isoX + offsetX, frontY + 0.24);
    // Base + braço branco da máquina de costura
    g.roundRect(mp.x - 7, mp.y - 11, 14, 4, 1)
      .fill({ color: 0xf1f5f9 })
      .stroke({ width: 0.9, color: 0x0f172a });
    g.rect(mp.x + 1, mp.y - 17, 5, 6)
      .fill({ color: 0xe2e8f0 })
      .stroke({ width: 0.9, color: 0x0f172a });
    g.rect(mp.x - 6, mp.y - 17, 9, 3.5)
      .fill({ color: 0xf8fafc })
      .stroke({ width: 0.9, color: 0x0f172a });
    // Agulha / luz de costura
    g.moveTo(mp.x - 4, mp.y - 13.5)
      .lineTo(mp.x - 4, mp.y - 10)
      .stroke({ width: 1, color: 0x38bdf8 });
  }

  // 3. Dois manequins de costura no lado direito da sala
  const mannequins = [
    { gx: isoX + isoWidth - 0.85, gy: isoY + 0.9, accent: 0xf43f5e },
    { gx: isoX + isoWidth - 0.72, gy: isoY + isoHeight - 0.78, accent: 0x38bdf8 },
  ];
  for (const m of mannequins) {
    const p = gridToIso(m.gx, m.gy);
    // Pedestal de madeira
    g.ellipse(p.x, p.y, 4.5, 2.2)
      .fill({ color: 0x423228 })
      .stroke({ width: 0.9, color: 0x080c14 });
    g.moveTo(p.x, p.y)
      .lineTo(p.x, p.y - 12)
      .stroke({ width: 1.6, color: 0x7c5a44 });
    // Busto/tronco de costura em linho claro
    g.poly([
      p.x - 4,
      p.y - 11,
      p.x + 4,
      p.y - 11,
      p.x + 3,
      p.y - 16,
      p.x + 4.8,
      p.y - 22,
      p.x - 4.8,
      p.y - 22,
      p.x - 3,
      p.y - 16,
    ])
      .fill({ color: 0xfef3c7 })
      .stroke({ width: 1, color: 0x0f172a });
    // Faixa de tecido drapeado no manequim
    g.moveTo(p.x - 3.5, p.y - 17)
      .lineTo(p.x + 3.5, p.y - 15)
      .stroke({ width: 2.2, color: m.accent });
  }
}

/**
 * Lab. Mecânica: bancadas industriais robustas com morsa/torno de bancada,
 * painel de ferramentas na parede e blocos/peças mecânicas sobre as mesas.
 */
function drawMecanicaRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Painel perfurado de ferramentas na parede esquerda (w -> n)
  const pStart = gridToIso(isoX + 0.06, isoY + 0.45);
  const pEnd = gridToIso(isoX + 0.06, isoY + isoHeight - 0.55);
  g.poly([
    pStart.x,
    pStart.y - 13,
    pEnd.x,
    pEnd.y - 13,
    pEnd.x,
    pEnd.y - 31,
    pStart.x,
    pStart.y - 31,
  ])
    .fill({ color: 0x1e293b })
    .stroke({ width: 1.4, color: 0x64748b });

  // Silhuetas de ferramentas penduradas no painel
  for (let i = 0; i < 4; i++) {
    const t = 0.16 + i * 0.22;
    const tx = pStart.x + (pEnd.x - pStart.x) * t;
    const ty = pStart.y + (pEnd.y - pStart.y) * t;
    g.moveTo(tx, ty - 28)
      .lineTo(tx, ty - 17)
      .stroke({ width: 1.6, color: i % 2 === 0 ? 0x94a3b8 : 0xf59e0b });
    g.circle(tx, ty - 28, 1.5).fill({ color: 0xe2e8f0 });
  }

  // 2. Duas bancadas industriais robustas
  const benches = [
    { gx: isoX + 0.45, gy: isoY + 0.45, gw: Math.max(2.2, isoWidth - 1.1) },
    { gx: isoX + 0.45, gy: isoY + isoHeight - 1.0, gw: Math.max(2.2, isoWidth - 1.1) },
  ];

  for (const b of benches) {
    drawIsoBox(g, b.gx, b.gy, b.gw, 0.56, 9, 0x52525b, 0x27272a, 0x3f3f46, 0x71717a);

    // Morsa / torno de bancada azul-aço na ponta esquerda
    drawIsoBox(g, b.gx + 0.18, b.gy + 0.12, 0.34, 0.3, 13, 0x3b82f6, 0x1d4ed8, 0x2563eb);
    const viseHandle = gridToIso(b.gx + 0.35, b.gy + 0.46);
    g.moveTo(viseHandle.x - 4, viseHandle.y - 11)
      .lineTo(viseHandle.x + 4, viseHandle.y - 11)
      .stroke({ width: 1.4, color: 0xe2e8f0 });

    // Blocos metálicos e engrenagem sobre a bancada
    drawIsoBox(g, b.gx + 1.05, b.gy + 0.14, 0.38, 0.28, 12, 0x94a3b8, 0x475569, 0x64748b);
    const gearPos = gridToIso(b.gx + 1.85, b.gy + 0.28);
    g.circle(gearPos.x, gearPos.y - 10, 3.8)
      .fill({ color: 0xf59e0b })
      .stroke({ width: 1, color: 0x0f172a });
    g.circle(gearPos.x, gearPos.y - 10, 1.3).fill({ color: 0x1e293b });
  }
}

/**
 * Lab. Civil: bancadas de ensaios com cilindros de corpos de prova,
 * prensa/equipamento de medição e mesa de plantas técnicas.
 */
function drawCivilRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Bancada traseira de ensaios com cilindros de concreto (corpos de prova)
  drawIsoBox(g, isoX + 0.35, isoY + 0.38, 2.0, 0.55, 9, 0x64748b, 0x334155, 0x475569, 0x94a3b8);

  // 4 cilindros de corpos de prova em concreto alinhados
  for (let i = 0; i < 4; i++) {
    const cp = gridToIso(isoX + 0.62 + i * 0.36, isoY + 0.64);
    g.rect(cp.x - 3, cp.y - 17, 6, 8)
      .fill({ color: 0x94a3b8 })
      .stroke({ width: 0.9, color: 0x1e293b });
    g.ellipse(cp.x, cp.y - 17, 3, 1.4)
      .fill({ color: 0xcbd5e1 })
      .stroke({ width: 0.8, color: 0x334155 });
  }

  // 2. Equipamento de ensaio / prensa de compressão com visor digital (lado direito)
  drawIsoBox(
    g,
    isoX + isoWidth - 1.15,
    isoY + 0.4,
    0.72,
    0.62,
    20,
    0x475569,
    0x1e293b,
    0x334155,
    0x94a3b8,
  );
  const pressFace = gridToIso(isoX + isoWidth - 0.78, isoY + 0.98);
  g.rect(pressFace.x - 5, pressFace.y - 16, 10, 5)
    .fill({ color: 0x0f172a })
    .stroke({ width: 0.9, color: 0x38bdf8 });
  g.circle(pressFace.x - 2, pressFace.y - 13.5, 1.1).fill({ color: 0x2ed47a });
  g.circle(pressFace.x + 2, pressFace.y - 13.5, 1.1).fill({ color: 0xffb020 });

  // 3. Mesa frontal de plantas técnicas com blueprint azul
  const tableY = isoY + isoHeight - 1.05;
  drawIsoBox(g, isoX + 0.45, tableY, 2.3, 0.7, 8, 0x5c4a3d, 0x382c24, 0x4a3b30, 0x7c6555);
  const [bn, be, bs, bw] = getRoomCorners(isoX + 0.65, tableY + 0.1, 1.85, 0.5);
  g.poly([bn.x, bn.y - 8.5, be.x, be.y - 8.5, bs.x, bs.y - 8.5, bw.x, bw.y - 8.5])
    .fill({ color: 0x1d4ed8 })
    .stroke({ width: 1, color: 0x93c5fd });
  g.moveTo(bw.x + 5, bw.y - 8.5)
    .lineTo(be.x - 5, be.y - 8.5)
    .stroke({ width: 1, color: 0xe0f2fe, alpha: 0.85 });
}

/**
 * Lab. Arquitetura: fileiras de pranchetas inclinadas de desenho técnico
 * com folhas brancas e luminárias articuladas.
 */
function drawArquiteturaRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;
  const cols = Math.max(2, Math.floor(isoWidth - 1));
  const rows = isoHeight >= 3 ? 2 : 1;

  for (let r = 0; r < rows; r++) {
    const gy = isoY + 0.42 + r * 1.18;
    for (let c = 0; c < cols; c++) {
      const gx = isoX + 0.35 + c * 1.12;
      // Base da prancheta
      drawIsoBox(g, gx, gy, 0.85, 0.52, 7, 0x475569, 0x1e293b, 0x334155);

      // Tampo inclinado com folha branca de desenho técnico
      const [n, e, s, w] = getRoomCorners(gx + 0.04, gy + 0.04, 0.77, 0.44);
      g.poly([n.x, n.y - 11, e.x, e.y - 11, s.x, s.y - 7.5, w.x, w.y - 7.5])
        .fill({ color: 0xf8fafc })
        .stroke({ width: 1.1, color: 0x64748b });
      // Régua paralela / traço azul técnico
      g.moveTo(w.x + 3, w.y - 9.2)
        .lineTo(e.x - 3, e.y - 10.2)
        .stroke({ width: 1, color: 0x38bdf8, alpha: 0.85 });

      // Luminária articulada no canto da prancheta
      const lamp = gridToIso(gx + 0.14, gy + 0.12);
      g.moveTo(lamp.x, lamp.y - 11)
        .lineTo(lamp.x - 3, lamp.y - 17)
        .lineTo(lamp.x + 2, lamp.y - 18)
        .stroke({ width: 1.2, color: 0x94a3b8 });
      g.circle(lamp.x + 2.5, lamp.y - 17.5, 1.5).fill({ color: 0xfef08a });
    }
  }
}

/**
 * Lab. Maquetaria: bancadas amplas com bases verdes de corte e pequenas
 * maquetes de edifícios/terrenos em relevo sobre as mesas.
 */
function drawMaquetariaRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  const tables = [
    { gx: isoX + 0.3, gy: isoY + 0.36, gw: Math.max(1.9, isoWidth - 0.6), gh: 0.72 },
    { gx: isoX + 0.3, gy: isoY + isoHeight - 1.05, gw: Math.max(1.9, isoWidth - 0.6), gh: 0.72 },
  ];

  for (let idx = 0; idx < tables.length; idx++) {
    const t = tables[idx]!;
    drawIsoBox(g, t.gx, t.gy, t.gw, t.gh, 8, 0x6b5344, 0x423228, 0x544034, 0x856a58);

    // Base verde de corte (cutting mat)
    const [mn, me, ms, mw] = getRoomCorners(t.gx + 0.12, t.gy + 0.1, t.gw - 0.24, t.gh - 0.2);
    g.poly([mn.x, mn.y - 8.4, me.x, me.y - 8.4, ms.x, ms.y - 8.4, mw.x, mw.y - 8.4])
      .fill({ color: 0x15803d })
      .stroke({ width: 1, color: 0x4ade80 });

    // Mini maquetes arquitetônicas em relevo (torres brancas + árvores)
    drawIsoBox(
      g,
      t.gx + 0.38,
      t.gy + 0.22,
      0.34,
      0.28,
      idx === 0 ? 15 : 13,
      0xf8fafc,
      0xcbd5e1,
      0xe2e8f0,
    );
    drawIsoBox(
      g,
      t.gx + 0.82,
      t.gy + 0.26,
      0.28,
      0.24,
      idx === 0 ? 19 : 16,
      0xf1f5f9,
      0x94a3b8,
      0xcbd5e1,
    );
    drawIsoBox(
      g,
      t.gx + 1.32,
      t.gy + 0.2,
      0.42,
      0.3,
      12,
      0xe2e8f0,
      0x94a3b8,
      0xcbd5e1,
    );

    // Mini árvores verdes da maquete
    const tree = gridToIso(t.gx + 1.88, t.gy + 0.38);
    g.circle(tree.x, tree.y - 11, 2.6)
      .fill({ color: 0x22c55e })
      .stroke({ width: 0.8, color: 0x14532d });
  }
}

/**
 * Lab. Química: bancadas escuras com pias, capela de exaustão na parede
 * e suportes com frascos/vidrarias coloridas.
 */
function drawQuimicaRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Capela de exaustão encostada na parede esquerda (w -> n)
  drawIsoBox(g, isoX + 0.12, isoY + 0.28, 0.65, 1.05, 25, 0x475569, 0x1e293b, 0x334155, 0x94a3b8);
  const [hn, he, hs, hw] = getRoomCorners(isoX + 0.74, isoY + 0.36, 0.04, 0.88);
  g.poly([he.x, he.y - 11, hs.x, hs.y - 11, hs.x, hs.y - 23, he.x, he.y - 23])
    .fill({ color: 0x38bdf8, alpha: 0.28 })
    .stroke({ width: 1.1, color: 0x7dd3fc });
  // Manter hn/hw sem warning (usar topo do duto)
  void hn;
  void hw;

  // 2. Bancadas laboratoriais escuras com pias e frascos coloridos
  const benches = [
    { gx: isoX + 1.05, gy: isoY + 0.4, gw: Math.max(1.5, isoWidth - 1.35) },
    { gx: isoX + 0.45, gy: isoY + isoHeight - 0.96, gw: Math.max(1.9, isoWidth - 0.85) },
  ];

  const flaskColors = [0x2ed47a, 0x38bdf8, 0xffb020, 0xf43f5e];
  for (let bIdx = 0; bIdx < benches.length; bIdx++) {
    const b = benches[bIdx]!;
    drawIsoBox(g, b.gx, b.gy, b.gw, 0.56, 9, 0x1e293b, 0x0f172a, 0x16202f, 0x475569);

    // Pia inox embutida
    const [sn, se, ss, sw] = getRoomCorners(b.gx + 0.14, b.gy + 0.14, 0.34, 0.28);
    g.poly([sn.x, sn.y - 9.2, se.x, se.y - 9.2, ss.x, ss.y - 9.2, sw.x, sw.y - 9.2])
      .fill({ color: 0x64748b })
      .stroke({ width: 0.9, color: 0x94a3b8 });

    // Frascos / Erlenmeyers coloridos sobre a bancada
    for (let i = 0; i < 3; i++) {
      const fp = gridToIso(b.gx + 0.72 + i * 0.34, b.gy + 0.3);
      const color = flaskColors[(bIdx * 2 + i) % flaskColors.length]!;
      g.poly([fp.x - 2.6, fp.y - 9.5, fp.x + 2.6, fp.y - 9.5, fp.x + 1, fp.y - 14.5, fp.x - 1, fp.y - 14.5])
        .fill({ color })
        .stroke({ width: 0.8, color: 0xe2e8f0 });
    }
  }
}

/**
 * Lab. Hidráulica: bancadas experimentais com reservatórios/tanques de água
 * em azul translúcido e sistema de tubulações/conexões aparentes.
 */
function drawHidraulicaRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Bancada experimental principal
  const benchW = Math.max(2.0, isoWidth - 0.65);
  drawIsoBox(g, isoX + 0.32, isoY + 0.42, benchW, 0.68, 8, 0x334155, 0x1e293b, 0x263245, 0x64748b);

  // Dois reservatórios / tanques de água em azul translúcido sobre a bancada
  const tankPositions = [isoX + 0.48, isoX + Math.min(isoWidth - 1.05, 1.55)];
  for (const tx of tankPositions) {
    const [n, e, s, w] = getRoomCorners(tx, isoY + 0.52, 0.62, 0.48);
    const baseH = 8;
    const topH = 21;
    const waterH = 17;

    // Água translúcida interna
    g.poly([w.x, w.y - baseH, s.x, s.y - baseH, s.x, s.y - waterH, w.x, w.y - waterH]).fill({
      color: 0x0284c7,
      alpha: 0.7,
    });
    g.poly([s.x, s.y - baseH, e.x, e.y - baseH, e.x, e.y - waterH, s.x, s.y - waterH]).fill({
      color: 0x0ea5e9,
      alpha: 0.65,
    });
    g.poly([n.x, n.y - waterH, e.x, e.y - waterH, s.x, s.y - waterH, w.x, w.y - waterH]).fill({
      color: 0x7dd3fc,
      alpha: 0.72,
    });

    // Estrutura de acrílico/vidro do tanque
    g.poly([w.x, w.y - baseH, s.x, s.y - baseH, s.x, s.y - topH, w.x, w.y - topH]).stroke({
      width: 1.2,
      color: 0xbae6fd,
      alpha: 0.85,
    });
    g.poly([s.x, s.y - baseH, e.x, e.y - baseH, e.x, e.y - topH, s.x, s.y - topH]).stroke({
      width: 1.2,
      color: 0xbae6fd,
      alpha: 0.85,
    });
    g.poly([n.x, n.y - topH, e.x, e.y - topH, s.x, s.y - topH, w.x, w.y - topH]).stroke({
      width: 1.2,
      color: 0xe0f2fe,
      alpha: 0.9,
    });
  }

  // 2. Circuito frontal de tubulações aparentes, bomba e válvulas vermelhas
  const pipeStart = gridToIso(isoX + 0.78, isoY + 1.05);
  const pipeMid1 = gridToIso(isoX + 0.78, isoY + isoHeight - 0.65);
  const pipeMid2 = gridToIso(isoX + isoWidth - 0.72, isoY + isoHeight - 0.65);
  const pipeEnd = gridToIso(isoX + isoWidth - 0.72, isoY + 1.05);

  g.moveTo(pipeStart.x, pipeStart.y - 10)
    .lineTo(pipeMid1.x, pipeMid1.y - 6)
    .lineTo(pipeMid2.x, pipeMid2.y - 6)
    .lineTo(pipeEnd.x, pipeEnd.y - 10)
    .stroke({ width: 3.2, color: 0x38bdf8, alpha: 0.9 });

  // Tubo de retorno paralelo em laranja/cobre
  g.moveTo(pipeMid1.x + 5, pipeMid1.y - 3)
    .lineTo(pipeMid2.x + 5, pipeMid2.y - 3)
    .stroke({ width: 2.2, color: 0xf97316, alpha: 0.9 });

  // Registros / válvulas vermelhas nas conexões
  const valve1 = gridToIso(isoX + 1.25, isoY + isoHeight - 0.65);
  const valve2 = gridToIso(isoX + isoWidth - 1.1, isoY + isoHeight - 0.65);
  g.circle(valve1.x, valve1.y - 6, 2.5)
    .fill({ color: 0xef4444 })
    .stroke({ width: 0.9, color: 0x0f172a });
  g.circle(valve2.x, valve2.y - 6, 2.5)
    .fill({ color: 0xef4444 })
    .stroke({ width: 0.9, color: 0x0f172a });
}

/**
 * Auditório Principal do Térreo (166 cadeiras): palco elevado com púlpito,
 * mesa técnica com 2 notebooks acesos, 4 pedestais de microfone, caixas PA
 * e 3 fileiras escalonadas de poltronas.
 */
function drawGroundAuditorium(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // 1. Palco elevado em madeira nobre
  drawIsoBox(
    g,
    isoX + 0.35,
    isoY + 0.25,
    isoWidth - 0.7,
    1.15,
    8,
    0x7c4427,
    0x4a2514,
    0x61331c,
    0x9e5e3c,
  );

  // Caixas de som (PA) laterais no palco
  drawIsoBox(g, isoX + 0.22, isoY + 0.24, 0.36, 0.36, 22, 0x334155, 0x0f172a, 0x1e293b);
  drawIsoBox(
    g,
    isoX + isoWidth - 0.58,
    isoY + 0.24,
    0.36,
    0.36,
    22,
    0x334155,
    0x0f172a,
    0x1e293b,
  );

  // Púlpito central do palestrante
  drawIsoBox(
    g,
    isoX + isoWidth * 0.44,
    isoY + 0.85,
    0.55,
    0.36,
    18,
    0x52525b,
    0x27272a,
    0x3f3f46,
    0x94a3b8,
  );

  // 2. Mesa técnica lateral com 2 notebooks abertos
  const techDeskX = isoX + 0.75;
  const techDeskY = isoY + 0.75;
  drawIsoBox(g, techDeskX, techDeskY, 1.35, 0.44, 14, 0x334155, 0x1e293b, 0x0f172a, 0x64748b);
  for (const nbOffset of [0.22, 0.82]) {
    const np = gridToIso(techDeskX + nbOffset, techDeskY + 0.2);
    // Base do notebook
    g.roundRect(np.x - 5, np.y - 16, 10, 3, 1)
      .fill({ color: 0x94a3b8 })
      .stroke({ width: 0.8, color: 0x0f172a });
    // Tela acesa do notebook
    g.poly([np.x - 5, np.y - 16, np.x + 5, np.y - 16, np.x + 4, np.y - 22, np.x - 4, np.y - 22])
      .fill({ color: 0x38bdf8 })
      .stroke({ width: 0.9, color: 0x0f172a });
  }

  // 3. Quatro pedestais de microfone distribuídos no palco
  const micOffsets = [
    { gx: isoX + isoWidth * 0.34, gy: isoY + 1.08 },
    { gx: isoX + isoWidth * 0.48, gy: isoY + 1.02 },
    { gx: isoX + isoWidth * 0.64, gy: isoY + 1.08 },
    { gx: isoX + isoWidth * 0.78, gy: isoY + 0.96 },
  ];
  for (const m of micOffsets) {
    const mp = gridToIso(m.gx, m.gy);
    g.ellipse(mp.x, mp.y - 8, 2.6, 1.2).fill({ color: 0x0f172a });
    g.moveTo(mp.x, mp.y - 8)
      .lineTo(mp.x, mp.y - 22)
      .stroke({ width: 1.3, color: 0x94a3b8 });
    g.circle(mp.x, mp.y - 23, 1.8)
      .fill({ color: 0x1e293b })
      .stroke({ width: 0.8, color: 0xe2e8f0 });
    g.circle(mp.x, mp.y - 23, 0.7).fill({ color: 0xff4d5e });
  }

  // 4. Três fileiras escalonadas de poltronas (166 lugares)
  for (let row = 0; row < 3; row++) {
    const ry = isoY + 1.85 + row * 0.64;
    drawIsoBox(
      g,
      isoX + 0.45,
      ry,
      isoWidth - 0.9,
      0.38,
      7 + row * 2,
      0x862e5e,
      0x4c1735,
      0x682148,
      0xa8437b,
    );
  }
}

/**
 * Balcão de atendimento (CAA / Atendimento Objetivo) com monitores e cadeiras de espera.
 */
function drawReceptionRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // Balcão de atendimento em L
  const counterW = Math.max(1.8, isoWidth - 0.7);
  drawIsoBox(g, isoX + 0.35, isoY + 0.45, counterW, 0.55, 11, 0x38bdf8, 0x1e3a5f, 0x254b75, 0x7dd3fc);
  drawComputerStation(g, isoX + 0.45, isoY + 0.48);
  if (counterW >= 2.0) {
    drawComputerStation(g, isoX + 1.35, isoY + 0.48);
  }

  // Cadeiras de espera na frente
  const waitY = isoY + isoHeight - 0.75;
  drawSwivelChair(g, isoX + 0.8, waitY);
  drawSwivelChair(g, isoX + 1.75, waitY);
}

/**
 * Cantina / Lanchonete: balcão com vitrine iluminada e mesas de refeitório.
 */
function drawDiningRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // Balcão de atendimento + vitrine de salgados/bebidas na parede traseira
  drawIsoBox(
    g,
    isoX + 0.35,
    isoY + 0.3,
    isoWidth - 0.7,
    0.55,
    10,
    0x7c5a44,
    0x4d3527,
    0x614432,
    0xf59e0b,
  );
  const [vn, ve, vs, vw] = getRoomCorners(isoX + 0.65, isoY + 0.38, 1.3, 0.35);
  g.poly([vn.x, vn.y - 16, ve.x, ve.y - 16, vs.x, vs.y - 16, vw.x, vw.y - 16])
    .fill({ color: 0xfef08a, alpha: 0.35 })
    .stroke({ width: 1, color: 0xfbbf24 });

  // Mesas de refeitório com bancos
  const tableY = isoY + isoHeight - 1.15;
  const cols = isoWidth >= 4 ? 2 : 1;
  for (let i = 0; i < cols; i++) {
    const tx = isoX + 0.45 + i * 1.7;
    drawIsoBox(g, tx, tableY, 1.15, 0.65, 8, 0xd97706, 0x78350f, 0x92400e, 0xfbbf24);
    // Bancos laterais
    drawIsoBox(g, tx + 0.1, tableY - 0.24, 0.95, 0.18, 4, 0x475569, 0x1e293b, 0x334155);
    drawIsoBox(g, tx + 0.1, tableY + 0.72, 0.95, 0.18, 4, 0x475569, 0x1e293b, 0x334155);
  }
}

/**
 * Setores Administrativos / Coordenações: estações de trabalho com monitores e armário.
 */
function drawAdminOfficeRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  const deskW = Math.max(1.8, isoWidth - 0.8);
  drawIsoBox(g, isoX + 0.35, isoY + 0.42, deskW, 0.52, 8, 0x475569, 0x1e293b, 0x334155, 0x64748b);
  drawComputerStation(g, isoX + 0.42, isoY + 0.42);
  if (deskW >= 1.9) {
    drawComputerStation(g, isoX + 1.32, isoY + 0.42);
  }

  // Armário de pastas / arquivo na lateral
  drawIsoBox(
    g,
    isoX + 0.25,
    isoY + isoHeight - 0.9,
    0.58,
    0.55,
    18,
    0x64748b,
    0x334155,
    0x475569,
    0x94a3b8,
  );
  // Mesa de apoio / reunião rápida
  drawIsoBox(
    g,
    isoX + 1.2,
    isoY + isoHeight - 0.9,
    1.15,
    0.56,
    8,
    0x6b5344,
    0x423228,
    0x544034,
    0x856a58,
  );
}

/**
 * Sala dos Professores: bancada de café, mesa central de convivência e sofás.
 */
function drawLoungeRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // Bancada de café na parede traseira
  drawIsoBox(g, isoX + 0.4, isoY + 0.28, 1.5, 0.42, 9, 0x5c4a3d, 0x382c24, 0x4a3b30, 0x856a58);
  const coffee = gridToIso(isoX + 0.85, isoY + 0.46);
  g.rect(coffee.x - 3, coffee.y - 16, 6, 7)
    .fill({ color: 0x0f172a })
    .stroke({ width: 0.9, color: 0x94a3b8 });
  g.circle(coffee.x, coffee.y - 13, 1.1).fill({ color: 0x2ed47a });

  // Mesa central + poltronas/sofás
  drawIsoBox(
    g,
    isoX + 0.65,
    isoY + isoHeight - 1.35,
    Math.max(1.3, isoWidth - 1.3),
    0.72,
    7,
    0x7c5a44,
    0x4d3527,
    0x614432,
  );
  drawIsoBox(g, isoX + 0.45, isoY + isoHeight - 0.52, 1.7, 0.34, 8, 0x4f46e5, 0x312e81, 0x3730a3);
}

/**
 * TI Infra / Corporativa: visual diferenciado da APOIO (NOC com racks duplos índigo/violeta).
 */
function drawTiInfraRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // Dois racks corporativos de datacenter com LEDs violeta e ciano
  for (const rx of [isoX + 0.28, isoX + 1.05]) {
    drawIsoBox(g, rx, isoY + 0.28, 0.64, 0.64, 28, 0x312e81, 0x0f172a, 0x1e1b4b, 0x818cf8);
    const face = gridToIso(rx + 0.32, isoY + 0.62);
    g.circle(face.x - 3, face.y - 20, 1.5).fill({ color: 0x818cf8 });
    g.circle(face.x + 2, face.y - 17, 1.5).fill({ color: 0x38bdf8 });
    g.circle(face.x - 3, face.y - 14, 1.5).fill({ color: 0x2ed47a });
    g.circle(face.x + 2, face.y - 11, 1.5).fill({ color: 0x818cf8 });
  }

  // Estação NOC de monitoramento
  const deskW = Math.max(1.8, isoWidth - 1.0);
  const deskY = isoY + isoHeight - 1.05;
  drawIsoBox(g, isoX + 0.5, deskY, deskW, 0.52, 9, 0x334155, 0x1e293b, 0x0f172a, 0x818cf8);
  drawComputerStation(g, isoX + 0.6, deskY);
  if (deskW >= 2.0) {
    drawComputerStation(g, isoX + 1.65, deskY);
  }
}

/**
 * Sala do Jüri: tribuna elevada em mogno do juiz com martelo, bancadas de
 * acusação/defesa e galeria do júri/plateia.
 */
function drawJuriRoom(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight } = room;

  // Tribuna elevada do juiz em madeira mogno
  drawIsoBox(
    g,
    isoX + 0.55,
    isoY + 0.28,
    Math.max(1.8, isoWidth - 1.1),
    0.58,
    13,
    0x7c3a1d,
    0x451a0a,
    0x5e2812,
    0xb45309,
  );
  // Martelo / detalhe dourado na tribuna
  const gavel = gridToIso(isoX + isoWidth * 0.5, isoY + 0.56);
  g.rect(gavel.x - 4, gavel.y - 15, 8, 2.5).fill({ color: 0xf59e0b });

  // Bancadas de acusação e defesa
  drawIsoBox(g, isoX + 0.35, isoY + 1.18, 1.15, 0.45, 9, 0x6b3a24, 0x3f2012, 0x542a18, 0x92400e);
  drawIsoBox(
    g,
    isoX + isoWidth - 1.5,
    isoY + 1.18,
    1.15,
    0.45,
    9,
    0x6b3a24,
    0x3f2012,
    0x542a18,
    0x92400e,
  );

  // Galeria de bancos do júri / plateia
  drawIsoBox(
    g,
    isoX + 0.45,
    isoY + isoHeight - 0.8,
    isoWidth - 0.9,
    0.36,
    7,
    0x7f1d1d,
    0x450a0a,
    0x5c1111,
    0xb91c1c,
  );
}

function drawRoomFurniture(
  g: Graphics,
  room: RoomDTO,
  themeKind: RoomThemeKind | null,
): void {
  if (themeKind === 'JURI') {
    drawJuriRoom(g, room);
    return;
  }
  if (themeKind === 'VIDEO') {
    drawVideoStudio(g, room);
    return;
  }
  if (themeKind === 'AUDIO') {
    drawAudioStudio(g, room);
    return;
  }
  if (themeKind === 'ATELIE') {
    drawAtelieRoom(g, room);
    return;
  }
  if (themeKind === 'MECANICA') {
    drawMecanicaRoom(g, room);
    return;
  }
  if (themeKind === 'CIVIL') {
    drawCivilRoom(g, room);
    return;
  }
  if (themeKind === 'ARQUITETURA') {
    drawArquiteturaRoom(g, room);
    return;
  }
  if (themeKind === 'MAQUETARIA') {
    drawMaquetariaRoom(g, room);
    return;
  }
  if (themeKind === 'QUIMICA') {
    drawQuimicaRoom(g, room);
    return;
  }
  if (themeKind === 'HIDRAULICA') {
    drawHidraulicaRoom(g, room);
    return;
  }
  if (themeKind === 'AUDITORIO_TERREO') {
    drawGroundAuditorium(g, room);
    return;
  }
  if (themeKind === 'RECEPTION') {
    drawReceptionRoom(g, room);
    return;
  }
  if (themeKind === 'DINING') {
    drawDiningRoom(g, room);
    return;
  }
  if (themeKind === 'ADMIN_OFFICE') {
    drawAdminOfficeRoom(g, room);
    return;
  }
  if (themeKind === 'LOUNGE') {
    drawLoungeRoom(g, room);
    return;
  }
  if (themeKind === 'TI_INFRA') {
    drawTiInfraRoom(g, room);
    return;
  }

  const { isoX, isoY, isoWidth, isoHeight, type } = room;

  if (type === 'COMPUTER_LAB') {
    // Bancada contínua traseira (acabamento amadeirado escuro / grafite)
    const benchWidth = Math.max(2, isoWidth - 0.5);
    drawIsoBox(
      g,
      isoX + 0.25,
      isoY + 0.25,
      benchWidth,
      0.48,
      8,
      0x443b35,
      0x27221f,
      0x332c28,
      0x5c5048,
    );

    const stationCount = Math.max(2, Math.floor(benchWidth / 0.85));
    const spacing = benchWidth / stationCount;
    for (let i = 0; i < stationCount; i++) {
      drawComputerStation(g, isoX + 0.28 + i * spacing, isoY + 0.25);
    }

    // Segunda bancada contínua frontal (se a sala tiver profundidade suficiente)
    if (isoHeight >= 3) {
      const frontY = isoY + isoHeight - 1.0;
      const frontWidth = Math.max(1.8, isoWidth - 0.7);
      drawIsoBox(
        g,
        isoX + 0.35,
        frontY,
        frontWidth,
        0.46,
        8,
        0x443b35,
        0x27221f,
        0x332c28,
        0x5c5048,
      );

      const frontStations = Math.max(2, Math.floor(frontWidth / 0.9));
      const frontStep = frontWidth / frontStations;
      for (let i = 0; i < frontStations; i++) {
        drawComputerStation(g, isoX + 0.38 + i * frontStep, frontY);
      }
    }
    return;
  }

  if (type === 'TI_BASE') {
    // Bancada técnica de manutenção com 2 monitores
    drawIsoBox(g, isoX + 0.3, isoY + 0.3, 2.2, 0.52, 9, 0x443b35, 0x26211e, 0x322b27, 0x64748b);
    drawComputerStation(g, isoX + 0.38, isoY + 0.3);
    drawComputerStation(g, isoX + 1.45, isoY + 0.3);

    // Rack de servidores com LEDs verdes e azuis
    drawIsoBox(
      g,
      isoX + 0.22,
      isoY + isoHeight - 1.0,
      0.66,
      0.66,
      26,
      0x334155,
      0x0f172a,
      0x1e293b,
      0x64748b,
    );
    const rackFace = gridToIso(isoX + 0.55, isoY + isoHeight - 0.67);
    g.circle(rackFace.x - 4, rackFace.y - 18, 1.7).fill({ color: 0x2ed47a });
    g.circle(rackFace.x + 1, rackFace.y - 15, 1.7).fill({ color: 0x38bdf8 });
    g.circle(rackFace.x - 4, rackFace.y - 12, 1.7).fill({ color: 0x2ed47a });
    g.circle(rackFace.x + 1, rackFace.y - 9, 1.7).fill({ color: 0x3aa0ff });

    // Ponto de Café temático na lateral direita da Base APOIO
    const coffeeX = isoX + Math.max(2.75, isoWidth - 1.1);
    const coffeeY = isoY + 0.65;
    drawIsoBox(g, coffeeX, coffeeY, 0.78, 1.25, 9, 0x6b4c35, 0x3f2b1d, 0x543a28, 0x9e7454);

    // Halo quente sutil no cantinho do café
    const glowPos = gridToIso(coffeeX + 0.36, coffeeY + 0.36);
    g.circle(glowPos.x, glowPos.y - 14, 11).fill({ color: 0xf59e0b, alpha: 0.14 });

    // Cafeteira com LED quente aceso
    drawIsoBox(g, coffeeX + 0.16, coffeeY + 0.16, 0.38, 0.34, 17, 0x334155, 0x0f172a, 0x1e293b, 0x64748b);
    const makerFront = gridToIso(coffeeX + 0.38, coffeeY + 0.48);
    g.circle(makerFront.x, makerFront.y - 15, 1.4).fill({ color: 0xf59e0b });
    g.rect(makerFront.x - 2, makerFront.y - 12, 4, 3).fill({ color: 0x78350f });

    // Garrafa térmica inox
    const carafePos = gridToIso(coffeeX + 0.36, coffeeY + 0.76);
    g.rect(carafePos.x - 2.4, carafePos.y - 16, 4.8, 7)
      .fill({ color: 0x94a3b8 })
      .stroke({ width: 0.8, color: 0x0f172a });
    g.rect(carafePos.x - 2, carafePos.y - 18, 4, 2).fill({ color: 0x1e293b });

    // Duas xícaras/canecas coloridas
    const mug1 = gridToIso(coffeeX + 0.25, coffeeY + 1.06);
    const mug2 = gridToIso(coffeeX + 0.54, coffeeY + 1.02);
    g.rect(mug1.x - 1.8, mug1.y - 12, 3.6, 3.2)
      .fill({ color: 0xf8fafc })
      .stroke({ width: 0.7, color: 0x0f172a });
    g.rect(mug2.x - 1.8, mug2.y - 12, 3.6, 3.2)
      .fill({ color: 0x1fb6a6 })
      .stroke({ width: 0.7, color: 0x0f172a });
    return;
  }

  if (type === 'AUDITORIUM') {
    // Palco elevado em madeira escura
    drawIsoBox(
      g,
      isoX + 0.3,
      isoY + 0.25,
      isoWidth - 0.6,
      0.7,
      6,
      0x6b3a24,
      0x432012,
      0x542a18,
      0x8c5236,
    );
    // Caixas de som (PA) laterais
    drawIsoBox(g, isoX + 0.22, isoY + 0.22, 0.34, 0.34, 18, 0x334155, 0x0f172a, 0x1e293b);
    drawIsoBox(
      g,
      isoX + isoWidth - 0.58,
      isoY + 0.22,
      0.34,
      0.34,
      18,
      0x334155,
      0x0f172a,
      0x1e293b,
    );
    // Fileiras escalonadas de poltronas em vinho elegante
    for (let row = 0; row < 2; row++) {
      const ry = isoY + isoHeight - 1.25 + row * 0.55;
      drawIsoBox(
        g,
        isoX + 0.4,
        ry,
        isoWidth - 0.8,
        0.34,
        7 + row * 2,
        0x7e2d5a,
        0x481633,
        0x612045,
      );
    }
    return;
  }

  // CLASSROOM: mesa docente + carteiras alinhadas
  drawIsoBox(g, isoX + 0.4, isoY + 0.32, 1.05, 0.44, 9, 0x6b5344, 0x423228, 0x544034, 0x856a58);
  const deskCols = Math.max(2, isoWidth - 1);
  const backY = isoY + isoHeight - 0.82;
  for (let col = 0; col < deskCols; col++) {
    const dx = isoX + 0.35 + col * 0.92;
    drawIsoBox(g, dx, backY, 0.58, 0.4, 7, 0x64748b, 0x334155, 0x475569, 0x94a3b8);
  }
}

function drawStatusOverlay(
  g: Graphics,
  room: RoomDTO,
  visualState: RoomVisualState,
  alertMeta: RoomAlertMeta,
  isSelected: boolean,
  pulse01 = 1,
): void {
  g.clear();
  const [n, e, s, w] = getRoomCorners(room.isoX, room.isoY, room.isoWidth, room.isoHeight);

  if (alertMeta.kind === 'OPEN') {
    const ringAlpha = 0.45 + 0.55 * pulse01;
    const fillAlpha = 0.08 + 0.14 * pulse01;
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0xff4d5e, alpha: fillAlpha })
      .stroke({ width: 3.2, color: 0xff4d5e, alpha: ringAlpha });
  } else if (alertMeta.kind === 'IN_PROGRESS') {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0x3aa0ff, alpha: 0.11 })
      .stroke({ width: 2.6, color: 0x3aa0ff, alpha: 0.95 });
  } else if (visualState === 'PREP_PENDING') {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0xffb020, alpha: 0.11 })
      .stroke({ width: 2.4, color: 0xffb020, alpha: 0.92 });
  } else if (visualState === 'TECH_ACTIVE') {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0x3aa0ff, alpha: 0.09 })
      .stroke({ width: 2.2, color: 0x3aa0ff, alpha: 0.85 });
  } else {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y]).stroke({
      width: 1.5,
      color: 0x334155,
      alpha: 0.85,
    });
  }

  // Seleção destacada apenas com contorno luminoso nítido (sem esmaecer as demais salas)
  if (isSelected) {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0x38bdf8, alpha: 0.14 })
      .stroke({ width: 3.5, color: 0x38bdf8, alpha: 1 });
  }
}

export function updateRoomPulse(
  handle: RenderedRoomHandle,
  isSelected: boolean,
  pulseWave01: number,
): void {
  drawStatusOverlay(
    handle.statusOverlay,
    handle.room,
    handle.visualState,
    handle.alertMeta,
    isSelected,
    pulseWave01,
  );
}

export function buildRoomVisual(
  room: RoomDTO,
  options: {
    alertMeta: RoomAlertMeta;
    isSelected: boolean;
    readOnly: boolean;
    onSelect: (room: RoomDTO) => void;
  },
): RenderedRoomHandle {
  const container = new Container();
  container.label = `room-${room.code}`;
  container.alpha = 1;

  const themeKind = getRoomThemeKind(room);
  const palette = (themeKind && THEME_PALETTES[themeKind]) || ROOM_PALETTES[room.type];
  const visualState = getRoomVisualState(room, options.alertMeta);
  const [n, e, s, w] = getRoomCorners(room.isoX, room.isoY, room.isoWidth, room.isoHeight);

  // 1. Piso e paredes traseiras estilo Habbo com volume arquitetônico
  const structure = new Graphics();
  structure.roundPixels = true;

  structure
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: palette.floor })
    .stroke({ width: 1.5, color: 0x334155, alpha: 0.9 });

  for (let dx = 1; dx < room.isoWidth; dx++) {
    const a = gridToIso(room.isoX + dx, room.isoY);
    const b = gridToIso(room.isoX + dx, room.isoY + room.isoHeight);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 1, color: palette.floorAlt, alpha: 0.8 });
  }
  for (let dy = 1; dy < room.isoHeight; dy++) {
    const a = gridToIso(room.isoX, room.isoY + dy);
    const b = gridToIso(room.isoX + room.isoWidth, room.isoY + dy);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 1, color: palette.floorAlt, alpha: 0.8 });
  }

  // Parede esquerda (#334155) e parede direita (#1E293B) com recorte externo nítido
  structure
    .poly([w.x, w.y, n.x, n.y, n.x, n.y - WALL_HEIGHT, w.x, w.y - WALL_HEIGHT])
    .fill({ color: palette.wallLeft })
    .stroke({ width: 1.5, color: 0x080c14, alpha: 0.95 });

  structure
    .poly([n.x, n.y, e.x, e.y, e.x, e.y - WALL_HEIGHT, n.x, n.y - WALL_HEIGHT])
    .fill({ color: palette.wallRight })
    .stroke({ width: 1.5, color: 0x080c14, alpha: 0.95 });

  // Topo claro (#475569 / #1FB6A6 na Base TI)
  structure
    .poly([
      w.x,
      w.y - WALL_HEIGHT,
      n.x,
      n.y - WALL_HEIGHT,
      n.x,
      n.y - WALL_HEIGHT - WALL_THICKNESS,
      w.x,
      w.y - WALL_HEIGHT - WALL_THICKNESS,
    ])
    .fill({ color: palette.wallTop, alpha: 1 })
    .stroke({ width: 1.5, color: 0x080c14, alpha: 0.9 });

  structure
    .poly([
      n.x,
      n.y - WALL_HEIGHT,
      e.x,
      e.y - WALL_HEIGHT,
      e.x,
      e.y - WALL_HEIGHT - WALL_THICKNESS,
      n.x,
      n.y - WALL_HEIGHT - WALL_THICKNESS,
    ])
    .fill({ color: palette.wallTop, alpha: 0.88 })
    .stroke({ width: 1.5, color: 0x080c14, alpha: 0.9 });

  // Aresta vertical interna na quina Norte
  structure
    .moveTo(n.x, n.y)
    .lineTo(n.x, n.y - WALL_HEIGHT)
    .stroke({ width: 1.5, color: 0x080c14, alpha: 0.8 });

  drawWallEquipment(structure, room, room.equipment, themeKind);
  drawRoomFurniture(structure, room, themeKind);
  container.addChild(structure);

  // 2. Overlay de estado dinâmico
  const statusOverlay = new Graphics();
  drawStatusOverlay(statusOverlay, room, visualState, options.alertMeta, options.isSelected, 1);
  container.addChild(statusOverlay);

  // 3. Overlay de hover interativo
  const hoverOverlay = new Graphics();
  hoverOverlay
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: 0x38bdf8, alpha: 0.14 })
    .stroke({ width: 2.4, color: 0x38bdf8, alpha: 0.95 });
  hoverOverlay.visible = false;
  container.addChild(hoverOverlay);

  // Interatividade (desabilitada em Modo Kiosk)
  // Hit area expandida em +18px ao redor do losango para garantir alvo >= 44px em telas mobile
  if (!options.readOnly) {
    container.eventMode = 'static';
    container.cursor = 'pointer';
    const cx = (n.x + s.x) / 2;
    const cy = (n.y + s.y) / 2;
    const expandHit = (pt: { x: number; y: number }) => {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return [pt.x + (dx / len) * 18, pt.y + (dy / len) * 18];
    };
    const hitPts = [
      ...expandHit(n),
      ...expandHit(e),
      ...expandHit(s),
      ...expandHit(w),
    ];
    container.hitArea = new Polygon(hitPts);

    container.on('pointerover', () => {
      hoverOverlay.visible = true;
    });
    container.on('pointerout', () => {
      hoverOverlay.visible = false;
    });
    container.on('pointertap', (ev) => {
      ev.stopPropagation();
      options.onSelect(room);
    });
  }

  return {
    room,
    visualState,
    alertMeta: options.alertMeta,
    container,
    statusOverlay,
    hoverOverlay,
  };
}
