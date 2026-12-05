import {
  ISO_TILE_HEIGHT,
  ISO_TILE_WIDTH,
  type RoomDTO,
  type RoomVisualState,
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

export const VISUAL_STATE_COLORS: Record<
  RoomVisualState,
  { border: number; glow: number; hex: string; label: string }
> = {
  FREE: {
    border: 0x22c55e,
    glow: 0x22c55e,
    hex: '#22C55E',
    label: 'Livre',
  },
  PREP_PENDING: {
    border: 0xf59e0b,
    glow: 0xf59e0b,
    hex: '#F59E0B',
    label: 'Preparo TI pendente',
  },
  TECH_ACTIVE: {
    border: 0x3b82f6,
    glow: 0x3b82f6,
    hex: '#3B82F6',
    label: 'Técnico no local',
  },
  HANDOFF_ALERT: {
    border: 0xef4444,
    glow: 0xef4444,
    hex: '#EF4444',
    label: 'Passagem de turno aberta',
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

export function getRoomVisualState(room: RoomDTO): RoomVisualState {
  if ((room.openHandoffsCount ?? 0) > 0) {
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

export function hexToNumber(hex: string, fallback = 0x3b82f6): number {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return fallback;
  }
  return parseInt(cleaned, 16);
}

/**
 * Mistura sutilmente a cor do técnico com branco para preservar a legibilidade da pixel art
 * (evita escurecer tons de pele enquanto diferencia cada técnico visualmente).
 */
export function blendTintWithWhite(hex: string, strength = 0.2): number {
  const num = hexToNumber(hex, 0xffffff);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;

  const mix = (channel: number) => Math.round(255 * (1 - strength) + channel * strength);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}

export function pickDirectionSprite(dx: number, dy: number): SpriteDirection {
  const angle = Math.atan2(dy, dx); // -PI..PI, 0 = east, PI/2 = south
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

  // Pequeno deslocamento circular caso vários técnicos compartilhem o mesmo slot
  const nudgeAngle = overlapIndex * 2.1;
  const nudgeRadius = overlapIndex > 0 ? 0.22 : 0;

  const gridX = room.isoX + offset.x + 0.5 + Math.cos(nudgeAngle) * nudgeRadius;
  const gridY = room.isoY + offset.y + 0.5 + Math.sin(nudgeAngle) * nudgeRadius;
  const isoPos = gridToIso(gridX, gridY);

  return {
    isoPos,
    gridX,
    gridY,
    // Regra do PRD: ordenação de profundidade baseada em isoX + isoY
    zIndex: Math.round((gridX + gridY) * 100),
  };
}
