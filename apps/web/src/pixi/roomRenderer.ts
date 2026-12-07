import { Container, Graphics, Polygon, Text } from 'pixi.js';
import type { RoomDTO, RoomEquipment, RoomType, RoomVisualState } from '@campusops/shared';
import { VISUAL_STATE_COLORS, getRoomCorners, getRoomVisualState, gridToIso } from './iso.js';

const WALL_HEIGHT = 40;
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

  // Face esquerda (S-W)
  g.poly([w.x, w.y, s.x, s.y, topS.x, topS.y, topW.x, topW.y]).fill({ color: leftColor });
  // Face direita (E-S)
  g.poly([s.x, s.y, e.x, e.y, topE.x, topE.y, topS.x, topS.y]).fill({ color: rightColor });
  // Topo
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

export function drawFloorPlatform(gridCols: number, gridRows: number): Graphics {
  const g = new Graphics();
  const [n, e, s, w] = getRoomCorners(0, 0, gridCols, gridRows);
  const slabDepth = 16;

  // Sombra suave da base do andar
  g.poly([
    n.x,
    n.y + slabDepth + 8,
    e.x,
    e.y + slabDepth + 8,
    s.x,
    s.y + slabDepth + 8,
    w.x,
    w.y + slabDepth + 8,
  ]).fill({ color: 0x05080f, alpha: 0.45 });

  // Laterais 3D do piso do andar
  g.poly([w.x, w.y, s.x, s.y, s.x, s.y + slabDepth, w.x, w.y + slabDepth]).fill({
    color: 0x131922,
  });
  g.poly([s.x, s.y, e.x, e.y, e.x, e.y + slabDepth, s.x, s.y + slabDepth]).fill({
    color: 0x0f141c,
  });

  // Superfície principal do andar (corredor)
  g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: 0x1b232e })
    .stroke({ width: 1.5, color: 0x334155, alpha: 0.7 });

  // Faixa de corredor central (entre y=4 e y=6)
  const [cn, ce, cs, cw] = getRoomCorners(0, 4, gridCols, 2);
  g.poly([cn.x, cn.y, ce.x, ce.y, cs.x, cs.y, cw.x, cw.y]).fill({
    color: 0x222c3a,
    alpha: 0.75,
  });

  // Linhas sutis do grid isométrico
  for (let x = 1; x < gridCols; x++) {
    const start = gridToIso(x, 0);
    const end = gridToIso(x, gridRows);
    g.moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      .stroke({ width: 0.75, color: 0x334155, alpha: 0.28 });
  }
  for (let y = 1; y < gridRows; y++) {
    const start = gridToIso(0, y);
    const end = gridToIso(gridCols, y);
    g.moveTo(start.x, start.y)
      .lineTo(end.x, end.y)
      .stroke({ width: 0.75, color: 0x334155, alpha: 0.28 });
  }

  return g;
}

function drawWallEquipment(g: Graphics, room: RoomDTO, equipment: RoomEquipment): void {
  // Posicionado na parede traseira Norte-Leste (y = room.isoY)
  const startX = room.isoX + Math.max(0.65, room.isoWidth * 0.22);
  const endX = room.isoX + Math.min(room.isoWidth - 0.65, room.isoWidth * 0.78);
  const p1 = gridToIso(startX, room.isoY + 0.06);
  const p2 = gridToIso(endX, room.isoY + 0.06);

  const bottomY = 12;
  const topY = 33;

  if (equipment === 'TV') {
    // Moldura preta da TV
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
      .stroke({ width: 1.5, color: 0x475569 });

    // Tela iluminada da TV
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
    ]).fill({ color: 0x0ea5e9, alpha: 0.75 });

    // LED verde de energia
    g.circle(p2.x - 4, p2.y - bottomY - 2, 1.8).fill({ color: 0x22c55e });
  } else if (equipment === 'WHITEBOARD') {
    // Lousa branca com moldura metálica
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
      .stroke({ width: 1.8, color: 0x94a3b8 });

    // Traços sutis de pincel na lousa
    const mid1X = p1.x + (p2.x - p1.x) * 0.16;
    const mid1Y = p1.y + (p2.y - p1.y) * 0.16;
    const mid2X = p1.x + (p2.x - p1.x) * 0.7;
    const mid2Y = p1.y + (p2.y - p1.y) * 0.7;
    g.moveTo(mid1X, mid1Y - 24)
      .lineTo(mid2X, mid2Y - 24)
      .stroke({ width: 1.4, color: 0x2563eb, alpha: 0.65 });
    g.moveTo(mid1X, mid1Y - 18)
      .lineTo(mid1X + (p2.x - p1.x) * 0.45, mid1Y + (p2.y - p1.y) * 0.45 - 18)
      .stroke({ width: 1.2, color: 0x0f172a, alpha: 0.45 });
  } else {
    // Tela de projeção + módulo projetor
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
      .fill({ color: 0xf8fafc, alpha: 0.94 })
      .stroke({ width: 1.6, color: 0x334155 });

    // Barra superior retrátil
    g.moveTo(p1.x - 2, p1.y - (topY + 3))
      .lineTo(p2.x + 2, p2.y - (topY + 3))
      .stroke({ width: 3.2, color: 0x1e293b });

    // Cone sutil de projeção no piso frontal
    const projOrigin = gridToIso(
      room.isoX + room.isoWidth * 0.5,
      room.isoY + room.isoHeight * 0.35,
    );
    g.poly([
      projOrigin.x,
      projOrigin.y - 18,
      p1.x,
      p1.y - bottomY,
      p2.x,
      p2.y - bottomY,
    ]).fill({ color: 0x38bdf8, alpha: 0.08 });

    // Ícone do projetor suspenso
    g.roundRect(projOrigin.x - 6, projOrigin.y - 24, 12, 6, 2)
      .fill({ color: 0xe2e8f0 })
      .stroke({ width: 1, color: 0x334155 });
    g.circle(projOrigin.x - 2, projOrigin.y - 21, 1.8).fill({ color: 0x38bdf8 });
  }
}

function drawRoomFurniture(g: Graphics, room: RoomDTO): void {
  const { isoX, isoY, isoWidth, isoHeight, type } = room;

  if (type === 'COMPUTER_LAB') {
    // Bancadas de informática com monitores nas bordas laterais e traseira
    const benchCols = Math.max(2, isoWidth - 1);
    for (let i = 0; i < benchCols; i++) {
      const bx = isoX + 0.35 + i * 0.95;
      const by = isoY + 0.3;
      drawIsoBox(g, bx, by, 0.78, 0.48, 8, 0x334155, 0x1e293b, 0x0f172a, 0x64748b);
      // Monitor aceso sobre a bancada
      drawIsoBox(g, bx + 0.16, by + 0.06, 0.42, 0.14, 15, 0x38bdf8, 0x0284c7, 0x0f172a);
    }

    // Segunda fileira inferior de estações
    const bottomRowY = isoY + isoHeight - 0.85;
    for (let i = 0; i < Math.min(3, benchCols); i++) {
      const bx = isoX + 0.4 + i * 1.15;
      drawIsoBox(g, bx, bottomRowY, 0.82, 0.45, 8, 0x334155, 0x1e293b, 0x0f172a, 0x64748b);
      drawIsoBox(g, bx + 0.18, bottomRowY + 0.06, 0.42, 0.14, 14, 0x22d3ee, 0x0284c7, 0x0f172a);
    }
    return;
  }

  if (type === 'TI_BASE') {
    // Bancada técnica principal de manutenção
    drawIsoBox(g, isoX + 0.3, isoY + 0.35, 1.9, 0.55, 10, 0x475569, 0x1e293b, 0x0f172a, 0x94a3b8);
    // Dois monitores de monitoramento na base
    drawIsoBox(g, isoX + 0.48, isoY + 0.4, 0.52, 0.16, 18, 0x38bdf8, 0x0369a1, 0x0f172a);
    drawIsoBox(g, isoX + 1.25, isoY + 0.4, 0.52, 0.16, 18, 0x22c55e, 0x15803d, 0x0f172a);

    // Rack de rede/servidores no canto esquerdo
    drawIsoBox(g, isoX + 0.22, isoY + isoHeight - 1.05, 0.68, 0.68, 26, 0x334155, 0x0f172a, 0x1e293b, 0x64748b);
    const rackTop = gridToIso(isoX + 0.55, isoY + isoHeight - 0.72);
    g.circle(rackTop.x - 4, rackTop.y - 16, 1.8).fill({ color: 0x22c55e });
    g.circle(rackTop.x + 1, rackTop.y - 13, 1.8).fill({ color: 0x38bdf8 });
    g.circle(rackTop.x + 6, rackTop.y - 10, 1.8).fill({ color: 0xf59e0b });
    return;
  }

  if (type === 'AUDITORIUM') {
    // Palco elevado na frente + caixas de som laterais (tons neutros dessaturados)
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
    // Caixas de som (PA)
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
    // Fileiras de poltronas em degraus (slate neutro, sem magenta)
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

  // CLASSROOM: mesa do professor + carteiras organizadas no fundo
  drawIsoBox(g, isoX + 0.45, isoY + 0.35, 1.1, 0.45, 9, 0x78716c, 0x44403c, 0x57534e);

  const deskCols = Math.max(2, isoWidth - 1);
  const backY = isoY + isoHeight - 0.85;
  for (let col = 0; col < deskCols; col++) {
    const dx = isoX + 0.4 + col * 0.95;
    drawIsoBox(g, dx, backY, 0.62, 0.42, 7, 0x94a3b8, 0x475569, 0x64748b);
  }
}

function drawStatusOverlay(
  g: Graphics,
  room: RoomDTO,
  visualState: RoomVisualState,
  isSelected: boolean,
  pulseAlpha = 1,
): void {
  g.clear();
  const [n, e, s, w] = getRoomCorners(room.isoX, room.isoY, room.isoWidth, room.isoHeight);
  const style = VISUAL_STATE_COLORS[visualState];

  const baseFillAlpha =
    visualState === 'HANDOFF_ALERT'
      ? 0.14 + 0.16 * pulseAlpha
      : visualState === 'PREP_PENDING'
        ? 0.14
        : visualState === 'TECH_ACTIVE'
          ? 0.12
          : 0.04;

  const strokeWidth =
    visualState === 'HANDOFF_ALERT' ? 3 : isSelected ? 2.8 : visualState === 'FREE' ? 1.5 : 2.3;
  const strokeAlpha =
    visualState === 'HANDOFF_ALERT' ? 0.55 + 0.45 * pulseAlpha : visualState === 'FREE' ? 0.55 : 0.9;

  g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: style.glow, alpha: baseFillAlpha })
    .stroke({ width: strokeWidth, color: style.border, alpha: strokeAlpha });

  if (isSelected) {
    g.poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y]).stroke({
      width: 2.5,
      color: 0xffffff,
      alpha: 0.85,
    });
  }
}

export function updateRoomPulse(
  handle: RenderedRoomHandle,
  isSelected: boolean,
  pulseWave01: number,
): void {
  drawStatusOverlay(handle.statusOverlay, handle.room, handle.visualState, isSelected, pulseWave01);
}

export function buildRoomVisual(
  room: RoomDTO,
  options: {
    isSelected: boolean;
    readOnly: boolean;
    onSelect: (room: RoomDTO) => void;
  },
): RenderedRoomHandle {
  const container = new Container();
  container.label = `room-${room.code}`;
  const palette = ROOM_PALETTES[room.type];
  const visualState = getRoomVisualState(room);
  const [n, e, s, w] = getRoomCorners(room.isoX, room.isoY, room.isoWidth, room.isoHeight);

  // 1. Piso e paredes traseiras em cutaway 2.5D
  const structure = new Graphics();

  // Piso base da sala
  structure
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: palette.floor })
    .stroke({ width: 1, color: 0x475569, alpha: 0.4 });

  // Quadriculado interno sutil
  for (let dx = 1; dx < room.isoWidth; dx++) {
    const a = gridToIso(room.isoX + dx, room.isoY);
    const b = gridToIso(room.isoX + dx, room.isoY + room.isoHeight);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.75, color: palette.floorAlt, alpha: 0.8 });
  }
  for (let dy = 1; dy < room.isoHeight; dy++) {
    const a = gridToIso(room.isoX, room.isoY + dy);
    const b = gridToIso(room.isoX + room.isoWidth, room.isoY + dy);
    structure
      .moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 0.75, color: palette.floorAlt, alpha: 0.8 });
  }

  // Parede traseira esquerda (Norte -> Oeste)
  structure
    .poly([w.x, w.y, n.x, n.y, n.x, n.y - WALL_HEIGHT, w.x, w.y - WALL_HEIGHT])
    .fill({ color: palette.wallLeft })
    .stroke({ width: 1, color: 0x0f172a, alpha: 0.65 });

  // Parede traseira direita (Norte -> Leste)
  structure
    .poly([n.x, n.y, e.x, e.y, e.x, e.y - WALL_HEIGHT, n.x, n.y - WALL_HEIGHT])
    .fill({ color: palette.wallRight })
    .stroke({ width: 1, color: 0x0f172a, alpha: 0.65 });

  // Friso superior colorido das paredes (identificação do tipo de sala)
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
    .fill({ color: palette.wallTop, alpha: 0.85 });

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
    .fill({ color: palette.wallTop, alpha: 0.65 });

  // Equipamento na parede (TV, Lousa ou Projetor)
  drawWallEquipment(structure, room, room.equipment);

  // Mobiliário procedural conforme RoomType
  drawRoomFurniture(structure, room);

  container.addChild(structure);

  // 2. Overlay de estado dinâmico (Livre, Preparo TI, Técnico no local, Alerta pulsante)
  const statusOverlay = new Graphics();
  drawStatusOverlay(statusOverlay, room, visualState, options.isSelected, 1);
  container.addChild(statusOverlay);

  // 3. Overlay de hover interativo
  const hoverOverlay = new Graphics();
  hoverOverlay
    .poly([n.x, n.y, e.x, e.y, s.x, s.y, w.x, w.y])
    .fill({ color: 0x38bdf8, alpha: 0.14 })
    .stroke({ width: 2.2, color: 0x7dd3fc, alpha: 0.95 });
  hoverOverlay.visible = false;
  container.addChild(hoverOverlay);

  // 4. Etiqueta de código da sala + equipamento + alertas no canto frontal (Sul)
  const equipShort =
    room.equipment === 'TV' ? 'TV' : room.equipment === 'PROJECTOR' ? 'PROJ' : 'LOUSA';
  const alertSuffix =
    (room.openHandoffsCount ?? 0) > 0
      ? ` • !${room.openHandoffsCount}`
      : (room.pendingPrepCount ?? 0) > 0
        ? ` • TI:${room.pendingPrepCount}`
        : '';

  const labelText = new Text({
    text: `${room.code} · ${equipShort}${alertSuffix}`,
    style: {
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 11,
      fontWeight: '700',
      fill: 0xf8fafc,
      letterSpacing: 0.3,
    },
  });
  labelText.anchor.set(0.5, 0.5);

  const pillWidth = Math.max(66, labelText.width + 16);
  const pillHeight = 20;
  const tagX = s.x;
  const tagY = s.y - 10;

  const badgeBg = new Graphics();
  badgeBg
    .roundRect(tagX - pillWidth / 2, tagY - pillHeight / 2, pillWidth, pillHeight, 6)
    .fill({ color: 0x0b1120, alpha: 0.88 })
    .stroke({
      width: 1.4,
      color: VISUAL_STATE_COLORS[visualState].border,
      alpha: 0.95,
    });

  labelText.position.set(tagX, tagY);
  container.addChild(badgeBg, labelText);

  // Interatividade (desabilitada em Modo Kiosk somente leitura)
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
    container,
    statusOverlay,
    hoverOverlay,
  };
}
