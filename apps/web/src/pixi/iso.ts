import {
  ISO_TILE_HEIGHT,
  ISO_TILE_WIDTH,
  type FloorWithRoomsDTO,
  type RoomDTO,
  type RoomVisualState,
  type ShiftHandoffDTO,
  type SpawnOffset,
} from '@campusops/shared';
import { getBuildingTheme, resolveBuildingKey, type BuildingKey } from './buildingTheme.js';

export interface IsoPoint {
  x: number;
  y: number;
}

export type SpriteDirection =
  | 'north'
  | 'north-east'
  | 'east'
  | 'south-east'
  | 'south'
  | 'south-west'
  | 'west'
  | 'north-west';

export const ALL_SPRITE_DIRECTIONS: readonly SpriteDirection[] = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

export type RoomAlertKind = 'NONE' | 'OPEN' | 'IN_PROGRESS';

export interface RoomAlertMeta {
  kind: RoomAlertKind;
  openCount: number;
  inProgressCount: number;
  oldestOpenCreatedAt: string | null;
}

export const VISUAL_STATE_COLORS: Record<
  RoomVisualState,
  { border: number; glow: number; hex: string; label: string }
> = {
  FREE: {
    border: 0x2a3a52,
    glow: 0x2ed47a,
    hex: '#2ED47A',
    label: 'Livre',
  },
  PREP_PENDING: {
    border: 0xffb020,
    glow: 0xffb020,
    hex: '#FFB020',
    label: 'Preparo TI',
  },
  TECH_ACTIVE: {
    border: 0x3aa0ff,
    glow: 0x3aa0ff,
    hex: '#3AA0FF',
    label: 'Em atuação',
  },
  HANDOFF_ALERT: {
    border: 0xff4d5e,
    glow: 0xff4d5e,
    hex: '#FF4D5E',
    label: 'Passagem aberta',
  },
};

export function gridToIso(gx: number, gy: number): IsoPoint {
  return {
    x: (gx - gy) * (ISO_TILE_WIDTH / 2),
    y: (gx + gy) * (ISO_TILE_HEIGHT / 2),
  };
}

export function getRoomCorners(
  isoX: number,
  isoY: number,
  isoWidth: number,
  isoHeight: number,
): [IsoPoint, IsoPoint, IsoPoint, IsoPoint] {
  const north = gridToIso(isoX, isoY);
  const east = gridToIso(isoX + isoWidth, isoY);
  const south = gridToIso(isoX + isoWidth, isoY + isoHeight);
  const west = gridToIso(isoX, isoY + isoHeight);
  return [north, east, south, west];
}

export function getRoomCenterIso(room: RoomDTO): IsoPoint {
  return gridToIso(room.isoX + room.isoWidth / 2, room.isoY + room.isoHeight / 2);
}

export interface BuildingBlockBounds {
  block: string;
  buildingKey: BuildingKey | null;
  accentHex: string;
  facadeLabel: string;
  pendingCount: number;
  minGx: number;
  maxGx: number;
  minGy: number;
  maxGy: number;
  labelWorldX: number;
  labelWorldY: number;
}

export interface IslandClusterBounds {
  id: string;
  buildingKey: BuildingKey | null;
  minGx: number;
  maxGx: number;
  minGy: number;
  maxGy: number;
}

function getBuildingClusterKey(block: string): string {
  const norm = block.toLowerCase();
  if (norm.includes('fund 1')) return 'island-fund1';
  if (norm.includes('hall de entrada')) return 'island-entrada';
  if (norm.includes('pátio central') || norm.includes('patio central')) return 'island-patio';
  if (norm.includes('auditório') || norm.includes('auditorio')) return 'island-auditorio';
  if (norm.includes('prédio a')) return 'island-a';
  if (norm.includes('prédio b')) return 'island-b';
  if (norm.includes('prédio c')) return 'island-c';
  if (norm.includes('prédio e')) return 'island-e';
  if (norm.includes('prédio f')) return 'island-f';
  if (norm.includes('prédio p')) return 'island-p';
  return `island-${norm}`;
}

export interface BuildingFilterOption {
  id: string;
  label: string;
  blocks: string[];
}

/**
 * Normaliza o nome de bloco em grupos de filtro amigáveis para a sub-barra de Prédios.
 */
export function getBuildingFilterGroup(block: string): {
  id: string;
  label: string;
  shortLabel: string;
} {
  const norm = block.toLowerCase();
  if (norm.includes('prédio e')) {
    return {
      id: 'E',
      label: norm.includes('apoio ti') ? 'Prédio E · TI' : 'Prédio E',
      shortLabel: 'Prédio E',
    };
  }
  if (norm.includes('prédio a')) return { id: 'A', label: 'Prédio A', shortLabel: 'Prédio A' };
  if (norm.includes('prédio b')) return { id: 'B', label: 'Prédio B', shortLabel: 'Prédio B' };
  if (norm.includes('prédio c')) return { id: 'C', label: 'Prédio C', shortLabel: 'Prédio C' };
  if (norm.includes('prédio p')) return { id: 'P', label: 'Prédio P', shortLabel: 'Prédio P' };
  if (norm.includes('prédio f')) return { id: 'F', label: 'Prédio F', shortLabel: 'Prédio F' };
  if (norm.includes('fund 1')) return { id: 'FUND1', label: 'Fund 1', shortLabel: 'Fund 1' };
  if (norm.includes('auditório') || norm.includes('auditorio')) {
    return { id: 'AUD', label: 'Auditório', shortLabel: 'Auditório' };
  }
  if (norm.includes('hall de entrada')) {
    return { id: 'ENTRADA', label: 'Hall de Entrada', shortLabel: 'Entrada' };
  }
  if (norm.includes('pátio central') || norm.includes('patio central')) {
    return { id: 'PATIO', label: 'Pátio Central', shortLabel: 'Pátio' };
  }
  return { id: block, label: block, shortLabel: block };
}

/**
 * Tabela de layout cliente (offsets em tiles por prédio) para compactar gaps entre ilhas
 * mantendo a topologia real (A-B-C próximos, Fund 1 atrás, E/F/P separados com gap >= 2 tiles)
 * sem alterar coordenadas no banco.
 */
export const BUILDING_LAYOUT: Record<BuildingKey, { dx: number; dy: number }> = {
  A: { dx: 0, dy: 0 },
  B: { dx: 0, dy: -1 },
  C: { dx: 0, dy: -1 },
  E: { dx: 2, dy: 0 },
  F: { dx: 2, dy: -1 },
  P: { dx: 0, dy: 1 },
  FUND1: { dx: 0, dy: 0 },
  AUD: { dx: 0, dy: -1 },
  PATIO: { dx: 0, dy: -1 },
  ENTRADA: { dx: 0, dy: -2 },
};

export function getVisualRoomOffset(block: string): { dx: number; dy: number } {
  const key = resolveBuildingKey(block);
  return key ? BUILDING_LAYOUT[key] : { dx: 0, dy: 0 };
}

export function toVisualRoom(room: RoomDTO): RoomDTO {
  const { dx, dy } = getVisualRoomOffset(room.block);
  if (dx === 0 && dy === 0) return room;
  return {
    ...room,
    isoX: room.isoX + dx,
    isoY: room.isoY + dy,
  };
}

/**
 * Retorna TODAS as salas do andar com os offsets de BUILDING_LAYOUT aplicados.
 * Mantém a assinatura pública de `filterAndSpaceFloorRooms` compatível: quando `hideOthers`
 * é false (padrão da Etapa 2), mantém todos os prédios visíveis e usa o filtro apenas para enquadrar a câmera.
 */
export function filterAndSpaceFloorRooms(
  floor: FloorWithRoomsDTO,
  buildingFilterId: string | null,
  hideOthers = false,
): RoomDTO[] {
  const matching =
    !hideOthers || !buildingFilterId || buildingFilterId === 'ALL'
      ? floor.rooms
      : floor.rooms.filter((r) => getBuildingFilterGroup(r.block).id === buildingFilterId);

  return matching.map(toVisualRoom);
}

/**
 * Seleciona apenas o subconjunto de salas de um prédio específico (já com offsets aplicados)
 * para cálculo de enquadramento da câmera sem esconder os demais prédios.
 */
export function getRoomsForBuildingFocus(
  spacedRooms: readonly RoomDTO[],
  buildingFilterId: string | null,
): RoomDTO[] {
  if (!buildingFilterId || buildingFilterId === 'ALL') {
    return [...spacedRooms];
  }
  const subset = spacedRooms.filter((r) => getBuildingFilterGroup(r.block).id === buildingFilterId);
  return subset.length > 0 ? subset : [...spacedRooms];
}

/**
 * Agrupa as salas visuais do andar por ilha física independente de prédio
 * (Prédio A, Prédio B, Prédio C, Prédio E, Prédio F, Prédio P e Fund 1)
 * para desenhar plataformas 3D separadas com espaço entre cada prédio.
 */
export function computeIslandClusters(rooms: readonly RoomDTO[]): IslandClusterBounds[] {
  const clusters = new Map<string, IslandClusterBounds>();

  for (const room of rooms) {
    const key = getBuildingClusterKey(room.block);
    const existing = clusters.get(key);
    const rMaxX = room.isoX + room.isoWidth;
    const rMaxY = room.isoY + room.isoHeight;

    if (!existing) {
      clusters.set(key, {
        id: key,
        buildingKey: resolveBuildingKey(room.block),
        minGx: room.isoX,
        maxGx: rMaxX,
        minGy: room.isoY,
        maxGy: rMaxY,
      });
    } else {
      existing.minGx = Math.min(existing.minGx, room.isoX);
      existing.maxGx = Math.max(existing.maxGx, rMaxX);
      existing.minGy = Math.min(existing.minGy, room.isoY);
      existing.maxGy = Math.max(existing.maxGy, rMaxY);
    }
  }

  return Array.from(clusters.values()).sort(
    (a, b) => a.minGx + a.minGy - (b.minGx + b.minGy),
  );
}

/**
 * Calcula a placa de fachada de cada prédio ancorada no canto frontal-esquerdo da plataforma,
 * incluindo cor de identidade e contagem de pendências (passagens abertas + preparos TI).
 */
export function computeBuildingBlockLabels(
  rooms: readonly RoomDTO[],
  alertMap?: Map<string, RoomAlertMeta>,
): BuildingBlockBounds[] {
  const byBlock = new Map<
    string,
    { minGx: number; maxGx: number; minGy: number; maxGy: number; pendingCount: number }
  >();

  for (const room of rooms) {
    const existing = byBlock.get(room.block);
    const rMaxX = room.isoX + room.isoWidth;
    const rMaxY = room.isoY + room.isoHeight;
    const openAlerts = alertMap?.get(room.id)?.openCount ?? room.openHandoffsCount ?? 0;
    const pendingPrep = room.pendingPrepCount ?? 0;
    const roomPending = openAlerts + pendingPrep;

    if (!existing) {
      byBlock.set(room.block, {
        minGx: room.isoX,
        maxGx: rMaxX,
        minGy: room.isoY,
        maxGy: rMaxY,
        pendingCount: roomPending,
      });
    } else {
      existing.minGx = Math.min(existing.minGx, room.isoX);
      existing.maxGx = Math.max(existing.maxGx, rMaxX);
      existing.minGy = Math.min(existing.minGy, room.isoY);
      existing.maxGy = Math.max(existing.maxGy, rMaxY);
      existing.pendingCount += roomPending;
    }
  }

  const results: BuildingBlockBounds[] = [];
  for (const [block, rect] of byBlock.entries()) {
    const theme = getBuildingTheme(block);
    // Ancora a placa de fachada no canto frontal-esquerdo (west corner) da plataforma
    const frontLeft = gridToIso(rect.minGx - 0.35, rect.maxGy + 0.45);
    results.push({
      block,
      buildingKey: resolveBuildingKey(block),
      accentHex: theme.accentHex,
      facadeLabel: block.toLowerCase().includes('apoio ti') ? theme.label : block.toUpperCase(),
      ...rect,
      labelWorldX: frontLeft.x,
      labelWorldY: frontLeft.y + 10,
    });
  }
  return results;
}

/**
 * Calcula bounds exatos em coordenadas isométricas para as salas visíveis (andar inteiro ou prédio filtrado),
 * enquadrando com padding responsivo sem cortar nenhuma sala.
 */
export function computeRoomsIsoBounds(
  rooms: readonly RoomDTO[],
  fallbackCols = 16,
  fallbackRows = 12,
  narrowViewport = false,
  includeFacadeLabels = false,
): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let minGx = 0;
  let maxGx = fallbackCols;
  let minGy = 0;
  let maxGy = fallbackRows;

  if (rooms.length > 0) {
    minGx = Math.min(...rooms.map((r) => r.isoX));
    maxGx = Math.max(...rooms.map((r) => r.isoX + r.isoWidth));
    minGy = Math.min(...rooms.map((r) => r.isoY));
    maxGy = Math.max(...rooms.map((r) => r.isoY + r.isoHeight));
  }

  const padGrid = narrowViewport ? 0.75 : 0.5;
  const corners = getRoomCorners(
    minGx - padGrid,
    minGy - padGrid,
    maxGx - minGx + padGrid * 2,
    maxGy - minGy + padGrid * 2,
  );

  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const horizontalMargin = narrowViewport ? 86 : 46;
  const topMargin = narrowViewport ? 98 : 90;
  const bottomMargin = narrowViewport ? 68 : 42;

  let minX = Math.min(...xs) - horizontalMargin;
  let maxX = Math.max(...xs) + horizontalMargin;
  let minY = Math.min(...ys) - topMargin;
  let maxY = Math.max(...ys) + bottomMargin;

  // No modo Kiosk, inclui a largura total das placas de fachada (ex.: PRÉDIO P, PRÉDIO E)
  // para que nenhuma placa ou sala seja cortada nas bordas da TV
  if (includeFacadeLabels && rooms.length > 0) {
    const blocks = computeBuildingBlockLabels(rooms);
    for (const block of blocks) {
      const halfFacadeW = Math.max(82, block.facadeLabel.length * 7.2 + 28);
      minX = Math.min(minX, block.labelWorldX - halfFacadeW);
      maxX = Math.max(maxX, block.labelWorldX + halfFacadeW);
      minY = Math.min(minY, block.labelWorldY - 32);
      maxY = Math.max(maxY, block.labelWorldY + 18);
    }
  }

  return { minX, maxX, minY, maxY };
}

export function computeFloorIsoBounds(
  floor: FloorWithRoomsDTO,
  buildingFilterId: string | null = null,
  narrowViewport = false,
): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const visibleRooms = filterAndSpaceFloorRooms(floor, buildingFilterId);
  return computeRoomsIsoBounds(visibleRooms, floor.gridCols, floor.gridRows, narrowViewport);
}

export function buildRoomAlertMap(handoffs: ShiftHandoffDTO[]): Map<string, RoomAlertMeta> {
  const map = new Map<string, RoomAlertMeta>();

  for (const h of handoffs) {
    if (h.status !== 'OPEN' && h.status !== 'IN_PROGRESS') continue;
    const current = map.get(h.roomId) ?? {
      kind: 'NONE' as RoomAlertKind,
      openCount: 0,
      inProgressCount: 0,
      oldestOpenCreatedAt: null,
    };

    if (h.status === 'OPEN') {
      current.openCount += 1;
      current.kind = 'OPEN';
      if (
        !current.oldestOpenCreatedAt ||
        new Date(h.createdAt).getTime() < new Date(current.oldestOpenCreatedAt).getTime()
      ) {
        current.oldestOpenCreatedAt = h.createdAt;
      }
    } else if (h.status === 'IN_PROGRESS') {
      current.inProgressCount += 1;
      if (current.kind !== 'OPEN') {
        current.kind = 'IN_PROGRESS';
      }
    }

    map.set(h.roomId, current);
  }

  return map;
}

export function getRoomVisualState(room: RoomDTO, alertMeta?: RoomAlertMeta): RoomVisualState {
  if (alertMeta) {
    if (alertMeta.kind === 'OPEN') return 'HANDOFF_ALERT';
    if (alertMeta.kind === 'IN_PROGRESS') return 'TECH_ACTIVE';
  } else if ((room.openHandoffsCount ?? 0) > 0) {
    return 'HANDOFF_ALERT';
  }
  if ((room.pendingPrepCount ?? 0) > 0) {
    return 'PREP_PENDING';
  }
  if ((room.users?.length ?? 0) > 0) {
    return 'TECH_ACTIVE';
  }
  return 'FREE';
}

export function hexToNumber(hex: string, fallback = 0x3aa0ff): number {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return fallback;
  }
  return parseInt(cleaned, 16);
}

export function blendTintWithWhite(hex: string, strength = 0.2): number {
  const num = hexToNumber(hex, 0xffffff);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;

  const mix = (channel: number) => Math.round(255 * (1 - strength) + channel * strength);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}

export function pickDirectionSprite(dx: number, dy: number): SpriteDirection {
  const angle = Math.atan2(dy, dx);
  const deg = ((angle * 180) / Math.PI + 360) % 360;

  if (deg >= 337.5 || deg < 22.5) return 'east';
  if (deg < 67.5) return 'south-east';
  if (deg < 112.5) return 'south';
  if (deg < 157.5) return 'south-west';
  if (deg < 202.5) return 'west';
  if (deg < 247.5) return 'north-west';
  if (deg < 292.5) return 'north';
  return 'north-east';
}

export interface AvatarWorldTarget {
  isoPos: IsoPoint;
  gridX: number;
  gridY: number;
  zIndex: number;
}

/**
 * Apenas apresentação: quando 2+ técnicos estão na mesma sala, distribui os avatares entre os
 * spawnOffsets da sala maximizando a distância horizontal em tela (evita cabeças/balões sobrepostos).
 * Não altera o spawnSlotIndex persistido pela API.
 */
export function resolveSpreadRoomPositions(
  room: RoomDTO,
  occupants: ReadonlyArray<{ id: string; spawnSlotIndex: number }>,
): Map<string, AvatarWorldTarget> {
  const result = new Map<string, AvatarWorldTarget>();
  const offsets: SpawnOffset[] =
    room.spawnOffsets.length > 0 ? room.spawnOffsets : [{ x: 1, y: 1 }];

  const ordered = [...occupants].sort(
    (a, b) => a.spawnSlotIndex - b.spawnSlotIndex || a.id.localeCompare(b.id),
  );

  if (ordered.length <= 1 || offsets.length < ordered.length) {
    const slotUsage = new Map<number, number>();
    for (const occ of ordered) {
      const used = slotUsage.get(occ.spawnSlotIndex) ?? 0;
      slotUsage.set(occ.spawnSlotIndex, used + 1);
      result.set(occ.id, resolveRoomAvatarPosition(room, occ.spawnSlotIndex, used));
    }
    return result;
  }

  // Ordena offsets pelo X em tela (isoX = (x - y) * 32) para espalhar horizontalmente
  const byScreenX = [...offsets].sort((a, b) => a.x - a.y - (b.x - b.y) || a.y - b.y);
  const n = ordered.length;
  const m = byScreenX.length;

  ordered.forEach((occ, k) => {
    const idx = n === 1 ? 0 : Math.round((k * (m - 1)) / (n - 1));
    const offset = byScreenX[idx] ?? { x: 1, y: 1 };
    const gridX = room.isoX + offset.x + 0.5;
    const gridY = room.isoY + offset.y + 0.5;
    result.set(occ.id, {
      isoPos: gridToIso(gridX, gridY),
      gridX,
      gridY,
      zIndex: Math.round((gridX + gridY) * 100),
    });
  });

  return result;
}

export function resolveRoomAvatarPosition(
  room: RoomDTO,
  spawnSlotIndex: number,
  overlapIndex = 0,
): AvatarWorldTarget {
  const offsets: SpawnOffset[] =
    room.spawnOffsets.length > 0 ? room.spawnOffsets : [{ x: 1, y: 1 }];
  const safeIndex = Math.abs(spawnSlotIndex) % offsets.length;
  const offset = offsets[safeIndex] ?? { x: 1, y: 1 };

  const nudgeAngle = overlapIndex * 2.1;
  const nudgeRadius = overlapIndex > 0 ? 0.22 : 0;

  const gridX = room.isoX + offset.x + 0.5 + Math.cos(nudgeAngle) * nudgeRadius;
  const gridY = room.isoY + offset.y + 0.5 + Math.sin(nudgeAngle) * nudgeRadius;
  const isoPos = gridToIso(gridX, gridY);

  return {
    isoPos,
    gridX,
    gridY,
    zIndex: Math.round((gridX + gridY) * 100),
  };
}
