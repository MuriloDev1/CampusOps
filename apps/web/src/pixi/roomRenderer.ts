import { Container, Graphics, Polygon, Text } from 'pixi.js';
import type {
  FloorWithRoomsDTO,
  RoomDTO,
  RoomEquipment,
  RoomType,
  RoomVisualState,
} from '@campusops/shared';
import { getHandoffAgeInfo } from '../lib/statusTokens.js';
import {
  VISUAL_STATE_COLORS,
  getRoomCenterIso,
  getRoomCorners,
  getRoomVisualState,
  gridToIso,
  type RoomAlertMeta,
} from './iso.js';

const WALL_HEIGHT = 38;
const WALL_THICKNESS = 4;

interface RoomPalette {
  floor: number;
  floorAlt: number;
  wallLeft: number;
  wallRight: number;
  wallTop: number;
}

const ROOM_PALETTES: Record<RoomType, RoomPalette> = {
  TI_BASE: {
    floor: 0x162436,
    floorAlt: 0x1d2e45,
    wallLeft: 0x101b29,
    wallRight: 0x142233,
    wallTop: 0x1fb6a6,
  },
  COMPUTER_LAB: {
    floor: 0x192334,
    floorAlt: 0x202d42,
    wallLeft: 0x121a28,
    wallRight: 0x162030,
    wallTop: 0x3b4d68,
  },
  AUDITORIUM: {
    // Neutro dessaturado quando sem estado (cor é reservada exclusivamente para estado)
    floor: 0x1c2431,
    floorAlt: 0x232d3d,
    wallLeft: 0x141b25,
    wallRight: 0x18202c,
    wallTop: 0x45556e,
  },
  CLASSROOM: {
    floor: 0x1a2230,
    floorAlt: 0x212c3d,
    wallLeft: 0x131a25,
    wallRight: 0x171f2c,
    wallTop: 0x3d4e66,
  },
};

export interface RenderedRoomHandle {
  room: RoomDTO;
  visualState: RoomVisualState;
  alertMeta: RoomAlertMeta;
  container: Container;
  statusOverlay: Graphics;
  hoverOverlay: Graphics;
  labelContainer: Container;
  labelCodeOnly: Container;
  labelDetailed: Container;
  alertPinContainer: Container | null;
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

  g.poly([w.x, w.y, s.x, s.y, topS.x, topS.y, topW.x, topW.y]).fill({ color: leftColor });
  g.poly([s.x, s.y, e.x, e.y, topE.x, topE.y, topS.x, topS.y]).fill({ color: rightColor });
  g.poly([topN.x, topN.y, topE.x, topE.y, topS.x, topS.y, topW.x, topW.y]).fill({
    color: topColor,
  });

  if (strokeColor !== undefined) {
    g.poly([topN.x, topN.y, topE.x, topE.y, topS.x, topS.y, topW.x, topW.y]).stroke({
      width: 0.75,
      color: strokeColor,
      alpha: 0.45,
    });
  }
}

export function drawFloorPlatform(floor: FloorWithRoomsDTO): Graphics {
  const g = new Graphics();
  g.roundPixels = true;

  let minGx = 0;
  let maxGx = floor.gridCols;
  let minGy = 0;
  let maxGy = floor.gridRows;

  if (floor.rooms.length > 0) {
    minGx = Math.min(...floor.rooms.map((r) => r.isoX));
    maxGx = Math.max(...floor.rooms.map((r) => r.isoX + r.isoWidth));
    minGy = Math.min(...floor.rooms.map((r) => r.isoY));
    maxGy = Math.max(...floor.rooms.map((r) => r.isoY + r.isoHeight));
  }

  const cols = maxGx - minGx;
  const rows = maxGy - minGy;
  const [n, e, s, w] = getRoomCorners(minGx, minGy, cols, rows);
  const slabDepth = 14;

  // Sombra dura deslocada da base do andar
  g.poly([
    n.x,
    n.y + slabDepth + 6,
    e.x,
    e.y + slabDepth + 6,
    s.x,
    s.y + slabDepth + 6,
    w.x,
    w.y + slabDepth + 6,
  ]).fill({ color: 0x04070d, alpha: 0.65 });

  // Laterais 3D do piso do andar
  g.poly([w.x, w.y, s.x, s.y, s.x, s.y + slabDepth, w.x, w.y + slabDepth]).fill({
    color: 0x0e1522,
  });
  g.poly([s.x, s.y, e.x, e.y, e.x, e.y + slabDepth, s.x, s.y + slabDepth]).fill({
    color: 0x0a101b,
  });

  // Superfície principal do andar (corredor)
  g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: 0x121b29 })
    .stroke({ width: 2, color: 0x2a3a52, alpha: 0.9 });

  // Faixa de corredor central (se existir entre y=4 e y=6)
  if (minGy <= 4 && maxGy >= 6) {
    const [cn, ce, cs, cw] = getRoomCorners(minGx, 4, cols, 2);
    g.poly([cn.x, cn.y, ce.x, ce.y, cs.x, cs.y, cw.x, cw.y]).fill({
      color: 0x16202f,
      alpha: 0.85,
    });
  }

  // Linhas sutis do grid isométrico
  for (let x = minGx + 1; x < maxGx; x++) {
    const start = gridToIso(x, minGy);
    const end = gridToIso(x, maxGy);
    g.moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      .stroke({ width: 1, color: 0x2a3a52, alpha: 0.25 });
  }
  for (let y = minGy + 1; y < maxGy; y++) {
    const start = gridToIso(minGx, y);
    const end = gridToIso(maxGx, y);
    g.moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      .stroke({ width: 1, color: 0x2a3a52, alpha: 0.25 });
  }

  return g;
}

function drawWallEquipment(g: Graphics, room: RoomDTO, equipment: RoomEquipment): void {
  const startX = room.isoX + Math.max(0.65, room.isoWidth * 0.22);
  const endX = room.isoX + Math.min(room.isoWidth - 0.65, room.isoWidth * 0.78);
  const p1 = gridToIso(startX, room.isoY + 0.06);
  const p2 = gridToIso(endX, room.isoY + 0.06);

  const bottomY = 12;
  const topY = 32;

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
      .fill({ color: 0x080c14 })
      .stroke({ width: 1.5, color: 0x475569 });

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
    ]).fill({ color: 0x1fb6a6, alpha: 0.75 });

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
      .fill({ color: 0xdbe4f0 })
      .stroke({ width: 1.6, color: 0x64748b });

    const mid1X = p1.x + (p2.x - p1.x) * 0.16;
    const mid1Y = p1.y + (p2.y - p1.y) * 0.16;
    const mid2X = p1.x + (p2.x - p1.x) * 0.7;
    const mid2Y = p1.y + (p2.y - p1.y) * 0.7;
    g.moveTo(mid1X, mid1Y - 23)
      .lineTo(mid2X, mid2Y - 23)
      .stroke({ width: 1.3, color: 0x2a3a52, alpha: 0.7 });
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
      .fill({ color: 0xeff5fc, alpha: 0.92 })
      .stroke({ width: 1.5, color: 0x2a3a52 });

    g.moveTo(p1.x - 2, p1.y - (topY + 3))
      .lineTo(p2.x + 2, p2.y - (topY + 3))
      .stroke({ width: 3, color: 0x16202f });

    const projOrigin = gridToIso(
      room.isoX + room.isoWidth * 0.5,
      room.isoY + room.isoHeight * 0.35,
    );
    g.roundRect(projOrigin.x - 6, projOrigin.y - 23, 12, 6, 2)
      .fill({ color: 0xcbd5e1 })
      .stroke({ width: 1, color: 0x2a3a52 });
    g.circle(projOrigin.x - 2, projOrigin.y - 20, 1.6).fill({ color: 0x1fb6a6 });
  }
}

function drawRoomFurniture(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight, type } = room;

  if (type === 'COMPUTER_LAB') {
    const benchCols = Math.max(2, isoWidth - 1);
    for (let i = 0; i < benchCols; i++) {
      const bx = isoX + 0.35 + i * 0.95;
      const by = isoY + 0.3;
      drawIsoBox(g, bx, by, 0.78, 0.48, 8, 0x2b3a4f, 0x16202f, 0x0e1522, 0x4b6282);
      drawIsoBox(g, bx + 0.16, by + 0.06, 0.42, 0.14, 15, 0x1fb6a6, 0x12786e, 0x0a101b);
    }

    const bottomRowY = isoY + isoHeight - 0.85;
    for (let i = 0; i < Math.min(3, benchCols); i++) {
      const bx = isoX + 0.4 + i * 1.15;
      drawIsoBox(g, bx, bottomRowY, 0.82, 0.45, 8, 0x2b3a4f, 0x16202f, 0x0e1522, 0x4b6282);
      drawIsoBox(g, bx + 0.18, bottomRowY + 0.06, 0.42, 0.14, 14, 0x1fb6a6, 0x12786e, 0x0a101b);
    }
    return;
  }

  if (type === 'TI_BASE') {
    drawIsoBox(g, isoX + 0.3, isoY + 0.35, 1.9, 0.55, 10, 0x364963, 0x16202f, 0x0e1522, 0x64748b);
    drawIsoBox(g, isoX + 0.48, isoY + 0.4, 0.52, 0.16, 18, 0x1fb6a6, 0x116b62, 0x080c14);
    drawIsoBox(g, isoX + 1.25, isoY + 0.4, 0.52, 0.16, 18, 0x2ed47a, 0x168049, 0x080c14);

    drawIsoBox(g, isoX + 0.22, isoY + isoHeight - 1.05, 0.68, 0.68, 24, 0x2b3a4f, 0x0a101b, 0x16202f, 0x4b6282);
    const rackTop = gridToIso(isoX + 0.55, isoY + isoHeight - 0.72);
    g.circle(rackTop.x - 4, rackTop.y - 15, 1.6).fill({ color: 0x2ed47a });
    g.circle(rackTop.x + 1, rackTop.y - 12, 1.6).fill({ color: 0x1fb6a6 });
    return;
  }

  if (type === 'AUDITORIUM') {
    drawIsoBox(
      g,
      isoX + 0.35,
      isoY + 0.25,
      isoWidth - 0.7,
      0.75,
      6,
      0x475569,
      0x273244,
      0x334155,
      0x64748b,
    );
    drawIsoBox(g, isoX + 0.25, isoY + 0.22, 0.36, 0.36, 18, 0x1e293b, 0x090d16, 0x111827);
    drawIsoBox(
      g,
      isoX + isoWidth - 0.65,
      isoY + 0.22,
      0.36,
      0.36,
      18,
      0x1e293b,
      0x090d16,
      0x111827,
    );
    for (let row = 0; row < 2; row++) {
      const ry = isoY + isoHeight - 1.35 + row * 0.62;
      drawIsoBox(
        g,
        isoX + 0.45,
        ry,
        isoWidth - 0.9,
        0.36,
        7 + row * 2,
        0x3b4a62,
        0x222c3c,
        0x2c384d,
      );
    }
    return;
  }

  // CLASSROOM: mesa docente + carteiras
  drawIsoBox(g, isoX + 0.45, isoY + 0.35, 1.1, 0.45, 9, 0x4b5c75, 0x273447, 0x35445c);
  const deskCols = Math.max(2, isoWidth - 1);
  const backY = isoY + isoHeight - 0.85;
  for (let col = 0; col < deskCols; col++) {
    const dx = isoX + 0.4 + col * 0.95;
    drawIsoBox(g, dx, backY, 0.62, 0.42, 7, 0x647894, 0x334155, 0x475569);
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
    // Passagem ABERTA: anel pulsante no piso (seno suave, sem piscar brusco)
    const ringAlpha = 0.45 + 0.55 * pulse01;
    const fillAlpha = 0.08 + 0.14 * pulse01;
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0xff4d5e, alpha: fillAlpha })
      .stroke({ width: 3.2, color: 0xff4d5e, alpha: ringAlpha });
  } else if (alertMeta.kind === 'IN_PROGRESS') {
    // Passagem EM ANDAMENTO: anel azul fixo (onsite)
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0x3aa0ff, alpha: 0.11 })
      .stroke({ width: 2.6, color: 0x3aa0ff, alpha: 0.95 });
  } else if (visualState === 'PREP_PENDING') {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0xffb020, alpha: 0.12 })
      .stroke({ width: 2.5, color: 0xffb020, alpha: 0.92 });
  } else if (visualState === 'TECH_ACTIVE') {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
      .fill({ color: 0x3aa0ff, alpha: 0.09 })
      .stroke({ width: 2.2, color: 0x3aa0ff, alpha: 0.85 });
  } else {
    // Sala livre / sem estado: borda neutra (sem cor saturada)
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y]).stroke({
      width: 1.5,
      color: 0x2a3a52,
      alpha: 0.85,
    });
  }

  if (isSelected) {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y]).stroke({
      width: 3,
      color: 0x1fb6a6,
      alpha: 1,
    });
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

/**
 * Contra-escala os rótulos de sala e pins pelo zoom da câmera e alterna LOD:
 * zoom distante = só o código | zoom próximo = código + equipamento/mobiliário
 */
export function updateRoomLabelScaleAndLod(
  handle: RenderedRoomHandle,
  cameraScale: number,
): void {
  const invScale = 1 / Math.max(0.55, Math.min(1.55, cameraScale));
  handle.labelContainer.scale.set(invScale);

  const isCloseZoom = cameraScale >= 0.85;
  handle.labelCodeOnly.visible = !isCloseZoom;
  handle.labelDetailed.visible = isCloseZoom;

  if (handle.alertPinContainer) {
    handle.alertPinContainer.scale.set(invScale);
  }
}

function buildPillLabel(
  textValue: string,
  borderColor: number,
  fontSize: number,
): Container {
  const wrapper = new Container();
  const labelText = new Text({
    text: textValue,
    style: {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize,
      fontWeight: '700',
      fill: 0xf1f5f9,
      stroke: { color: 0x04070d, width: 3 },
      letterSpacing: 0.2,
    },
  });
  labelText.anchor.set(0.5, 0.5);
  labelText.roundPixels = true;

  const pillWidth = Math.max(52, labelText.width + 14);
  const pillHeight = fontSize + 10;

  const bg = new Graphics();
  bg.roundRect(-pillWidth / 2, -pillHeight / 2, pillWidth, pillHeight, 3)
    .fill({ color: 0x080c14, alpha: 0.96 })
    .stroke({ width: 2, color: borderColor, alpha: 1 });

  wrapper.addChild(bg, labelText);
  return wrapper;
}

function buildAlertPin(oldestOpenCreatedAt: string | null): Container {
  const pin = new Container();
  const ageInfo = oldestOpenCreatedAt ? getHandoffAgeInfo(oldestOpenCreatedAt) : null;
  const textStr = ageInfo ? `! ${ageInfo.label}` : '!';

  const txt = new Text({
    text: textStr,
    style: {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 11,
      fontWeight: '700',
      fill: 0x080c14,
    },
  });
  txt.anchor.set(0.5, 0.5);
  txt.roundPixels = true;

  const width = Math.max(28, txt.width + 12);
  const height = 20;

  const g = new Graphics();
  // Sombra dura
  g.roundRect(-width / 2 + 2, -height / 2 + 2, width, height, 3).fill({ color: 0x04070d });
  // Corpo do pin em alert (#FF4D5E)
  g.roundRect(-width / 2, -height / 2, width, height, 3)
    .fill({ color: 0xff4d5e })
    .stroke({ width: 2, color: 0x080c14 });
  // Ponteiro inferior
  g.poly([-4, height / 2 - 1, 4, height / 2 - 1, 0, height / 2 + 5])
    .fill({ color: 0xff4d5e })
    .stroke({ width: 1.5, color: 0x080c14 });

  pin.addChild(g, txt);
  return pin;
}

export function buildRoomVisual(
  room: RoomDTO,
  options: {
    alertMeta: RoomAlertMeta;
    isSelected: boolean;
    hasSelectionOnFloor: boolean;
    readOnly: boolean;
    onSelect: (room: RoomDTO) => void;
  },
): RenderedRoomHandle {
  const container = new Container();
  container.label = `room-${room.code}`;

  // Foco + contexto: demais salas a 40% quando há sala selecionada
  container.alpha =
    !options.readOnly && options.hasSelectionOnFloor && !options.isSelected ? 0.4 : 1;

  const palette = ROOM_PALETTES[room.type];
  const visualState = getRoomVisualState(room, options.alertMeta);
  const [n, e, s, w] = getRoomCorners(room.isoX, room.isoY, room.isoWidth, room.isoHeight);

  // 1. Piso e paredes traseiras 2.5D
  const structure = new Graphics();
  structure.roundPixels = true;

  structure
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: palette.floor })
    .stroke({ width: 1, color: 0x2a3a52, alpha: 0.65 });

  for (let dx = 1; dx < room.isoWidth; dx++) {
    const a = gridToIso(room.isoX + dx, room.isoY);
    const b = gridToIso(room.isoX + dx, room.isoY + room.isoHeight);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.75, color: palette.floorAlt, alpha: 0.85 });
  }
  for (let dy = 1; dy < room.isoHeight; dy++) {
    const a = gridToIso(room.isoX, room.isoY + dy);
    const b = gridToIso(room.isoX + room.isoWidth, room.isoY + dy);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.75, color: palette.floorAlt, alpha: 0.85 });
  }

  structure
    .poly([w.x, w.y, n.x, n.y, n.x, n.y - WALL_HEIGHT, w.x, w.y - WALL_HEIGHT])
    .fill({ color: palette.wallLeft })
    .stroke({ width: 1, color: 0x080c14, alpha: 0.85 });

  structure
    .poly([n.x, n.y, e.x, e.y, e.x, e.y - WALL_HEIGHT, n.x, n.y - WALL_HEIGHT])
    .fill({ color: palette.wallRight })
    .stroke({ width: 1, color: 0x080c14, alpha: 0.85 });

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
    .fill({ color: palette.wallTop, alpha: 0.9 });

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
    .fill({ color: palette.wallTop, alpha: 0.7 });

  drawWallEquipment(structure, room, room.equipment);
  drawRoomFurniture(structure, room);
  container.addChild(structure);

  // 2. Overlay de estado dinâmico
  const statusOverlay = new Graphics();
  drawStatusOverlay(statusOverlay, room, visualState, options.alertMeta, options.isSelected, 1);
  container.addChild(statusOverlay);

  // 3. Overlay de hover interativo (accent teal)
  const hoverOverlay = new Graphics();
  hoverOverlay
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: 0x1fb6a6, alpha: 0.14 })
    .stroke({ width: 2.4, color: 0x1fb6a6, alpha: 0.95 });
  hoverOverlay.visible = false;
  container.addChild(hoverOverlay);

  // 4. Rótulo contra-escalado com LOD (zoom distante = só código | zoom próximo = código + equip/mobília)
  const borderColor =
    options.alertMeta.kind === 'OPEN'
      ? 0xff4d5e
      : options.alertMeta.kind === 'IN_PROGRESS'
        ? 0x3aa0ff
        : visualState === 'PREP_PENDING'
          ? 0xffb020
          : visualState === 'TECH_ACTIVE'
            ? 0x3aa0ff
            : 0x2a3a52;

  const equipTag =
    room.equipment === 'TV' ? 'TV' : room.equipment === 'PROJECTOR' ? 'PROJ' : 'LOUSA';
  const mobTag =
    room.type === 'COMPUTER_LAB'
      ? 'PCs'
      : room.type === 'AUDITORIUM'
        ? 'PALCO'
        : room.type === 'TI_BASE'
          ? 'BASE'
          : 'CART.';

  const labelContainer = new Container();
  labelContainer.position.set(s.x, s.y - 8);

  const labelCodeOnly = buildPillLabel(room.code, borderColor, 11);
  const labelDetailed = buildPillLabel(`${room.code} · ${equipTag}/${mobTag}`, borderColor, 10);
  labelDetailed.visible = false;

  labelContainer.addChild(labelCodeOnly, labelDetailed);
  container.addChild(labelContainer);

  // 5. Pin "!" com tempo aberto — SOMENTE para passagem ABERTA (OPEN)
  let alertPinContainer: Container | null = null;
  if (options.alertMeta.kind === 'OPEN') {
    alertPinContainer = buildAlertPin(options.alertMeta.oldestOpenCreatedAt);
    const center = getRoomCenterIso(room);
    alertPinContainer.position.set(center.x, center.y - WALL_HEIGHT - 12);
    container.addChild(alertPinContainer);
  }

  // Interatividade (desabilitada em Modo Kiosk)
  if (!options.readOnly) {
    container.eventMode = 'static';
    container.cursor = 'pointer';
    container.hitArea = new Polygon([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y]);

    container.on('pointerover', () => {
      hoverOverlay.visible = true;
    });
    container.on('pointerout', () => {
      hoverOverlay.visible = false;
    });
    container.on('pointertap', () => {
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
    labelContainer,
    labelCodeOnly,
    labelDetailed,
    alertPinContainer,
  };
}
