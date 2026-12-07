import {
  ISO_TILE_HEIGHT,
  ISO_TILE_WIDTH,
  type FloorWithRoomsDTO,
  type RoomDTO,
  type RoomVisualState,
  type ShiftHandoffDTO,
  type SpawnOffset,
} from '@campusops/shared';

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

/**
 * Calcula bounds exatos do andar em coordenadas isométricas considerando as salas reais,
 * parede traseira, avatares/balões acima do topo e espessura da base — elimina vazio excessivo e cortes.
 */
export function computeFloorIsoBounds(floor: FloorWithRoomsDTO): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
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

  // Usa o retângulo mínimo ocupado pelas salas + pequena borda da plataforma
  const padGrid = 0.25;
  const corners = getRoomCorners(
    minGx - padGrid,
    minGy - padGrid,
    maxGx - minGx + padGrid * 2,
    maxGy - minGy + padGrid * 2,
  );

  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);

  return {
    minX: Math.min(...xs) - 24,
    maxX: Math.max(...xs) + 24,
    minY: Math.min(...ys) - 72, // parede (40px) + margem para balão/pin sem espaço morto excessivo
    maxY: Math.max(...ys) + 32, // espessura da laje + etiqueta frontal
  };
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
