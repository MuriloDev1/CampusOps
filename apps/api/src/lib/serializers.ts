import type { Prisma } from '@prisma/client';
import {
  AVATAR_HAIR_STYLES,
  HEX_COLOR_REGEX,
  buildDefaultAvatarConfig,
  type AvatarConfig,
  type FloorWithRoomsDTO,
  type HairStyle,
  type HandoffStatus,
  type PrepStatus,
  type RoomDTO,
  type RoomEquipment,
  type RoomType,
  type ScheduleEventDTO,
  type ShiftHandoffDTO,
  type SpawnOffset,
  type TechnicianStatus,
  type UserDTO,
  type UserRole,
  type UserSummaryDTO,
} from '@campusops/shared';

export const USER_BADGE_SELECT = {
  id: true,
  name: true,
  username: true,
  avatarColor: true,
} satisfies Prisma.UserSelect;

export const USER_SUMMARY_SELECT = {
  id: true,
  name: true,
  username: true,
  avatarColor: true,
  avatarConfig: true,
  status: true,
  statusText: true,
  currentRoomId: true,
  spawnSlotIndex: true,
} satisfies Prisma.UserSelect;

export const ROOM_SUMMARY_SELECT = {
  id: true,
  code: true,
  name: true,
  floorId: true,
} satisfies Prisma.RoomSelect;

export const USER_WITH_ROOM_INCLUDE = {
  currentRoom: {
    select: ROOM_SUMMARY_SELECT,
  },
} satisfies Prisma.UserInclude;

export const HANDOFF_INCLUDE = {
  room: {
    select: ROOM_SUMMARY_SELECT,
  },
  createdBy: {
    select: USER_BADGE_SELECT,
  },
  assignedTo: {
    select: USER_BADGE_SELECT,
  },
  resolvedBy: {
    select: USER_BADGE_SELECT,
  },
} satisfies Prisma.ShiftHandoffInclude;

export const SCHEDULE_ROOM_SELECT = {
  id: true,
  code: true,
  name: true,
  floorId: true,
  floor: {
    select: {
      number: true,
      name: true,
    },
  },
} satisfies Prisma.RoomSelect;

export const SCHEDULE_INCLUDE = {
  room: {
    select: SCHEDULE_ROOM_SELECT,
  },
  preparedBy: {
    select: USER_BADGE_SELECT,
  },
} satisfies Prisma.ScheduleEventInclude;

export const FLOOR_WITH_ROOMS_INCLUDE = {
  rooms: {
    orderBy: { code: 'asc' as const },
    include: {
      users: {
        orderBy: { name: 'asc' as const },
        select: USER_SUMMARY_SELECT,
      },
    },
  },
} satisfies Prisma.FloorInclude;

export type PrismaUserSummary = Prisma.UserGetPayload<{
  select: typeof USER_SUMMARY_SELECT;
}>;

export type PrismaUserWithRoom = Prisma.UserGetPayload<{
  include: typeof USER_WITH_ROOM_INCLUDE;
}>;

export type PrismaHandoffWithRelations = Prisma.ShiftHandoffGetPayload<{
  include: typeof HANDOFF_INCLUDE;
}>;

export type PrismaScheduleWithRelations = Prisma.ScheduleEventGetPayload<{
  include: typeof SCHEDULE_INCLUDE;
}>;

export type PrismaFloorWithRooms = Prisma.FloorGetPayload<{
  include: typeof FLOOR_WITH_ROOMS_INCLUDE;
}>;

export type PrismaRoomWithUsers = PrismaFloorWithRooms['rooms'][number];

export function parseSpawnOffsets(value: Prisma.JsonValue): SpawnOffset[] {
  if (!Array.isArray(value)) {
    return [{ x: 1, y: 1 }];
  }

  const parsed: SpawnOffset[] = [];
  for (const item of value) {
    if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof item.x === 'number' &&
      typeof item.y === 'number' &&
      Number.isFinite(item.x) &&
      Number.isFinite(item.y)
    ) {
      parsed.push({ x: item.x, y: item.y });
    }
  }

  return parsed.length > 0 ? parsed : [{ x: 1, y: 1 }];
}

export function resolveAvatarConfig(
  raw: Prisma.JsonValue | null | undefined,
  avatarColor: string,
): AvatarConfig {
  const fallback = buildDefaultAvatarConfig(avatarColor);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  const obj = raw as Record<string, unknown>;
  const skinTone =
    typeof obj.skinTone === 'string' && HEX_COLOR_REGEX.test(obj.skinTone)
      ? obj.skinTone.toUpperCase()
      : fallback.skinTone;
  const shirtColor =
    typeof obj.shirtColor === 'string' && HEX_COLOR_REGEX.test(obj.shirtColor)
      ? obj.shirtColor.toUpperCase()
      : fallback.shirtColor;
  const hairStyle =
    typeof obj.hairStyle === 'string' &&
    (AVATAR_HAIR_STYLES as readonly string[]).includes(obj.hairStyle)
      ? (obj.hairStyle as HairStyle)
      : fallback.hairStyle;
  const hairColor =
    typeof obj.hairColor === 'string' && HEX_COLOR_REGEX.test(obj.hairColor)
      ? obj.hairColor.toUpperCase()
      : fallback.hairColor;
  const glasses = typeof obj.glasses === 'boolean' ? obj.glasses : fallback.glasses;

  // Ignora silenciosamente campos legados como `handItem` presentes em registros antigos do banco
  return {
    skinTone,
    shirtColor,
    hairStyle,
    hairColor,
    glasses,
  };
}

export function toUserSummaryDTO(user: PrismaUserSummary): UserSummaryDTO {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarColor: user.avatarColor,
    avatarConfig: resolveAvatarConfig(user.avatarConfig, user.avatarColor),
    status: user.status as TechnicianStatus,
    statusText: user.statusText,
    currentRoomId: user.currentRoomId,
    spawnSlotIndex: user.spawnSlotIndex,
  };
}

export function toUserDTO(user: PrismaUserWithRoom): UserDTO {
  return {
    ...toUserSummaryDTO(user),
    role: user.role as UserRole,
    currentRoom: user.currentRoom
      ? {
          id: user.currentRoom.id,
          code: user.currentRoom.code,
          name: user.currentRoom.name,
          floorId: user.currentRoom.floorId,
        }
      : null,
  };
}

export function toHandoffDTO(handoff: PrismaHandoffWithRelations): ShiftHandoffDTO {
  return {
    id: handoff.id,
    roomId: handoff.roomId,
    room: handoff.room
      ? {
          id: handoff.room.id,
          code: handoff.room.code,
          name: handoff.room.name,
          floorId: handoff.room.floorId,
        }
      : undefined,
    problem: handoff.problem,
    alreadyTried: handoff.alreadyTried,
    nextStep: handoff.nextStep,
    status: handoff.status as HandoffStatus,
    createdById: handoff.createdById,
    createdBy: handoff.createdBy
      ? {
          id: handoff.createdBy.id,
          name: handoff.createdBy.name,
          username: handoff.createdBy.username,
          avatarColor: handoff.createdBy.avatarColor,
        }
      : undefined,
    assignedToId: handoff.assignedToId,
    assignedTo: handoff.assignedTo
      ? {
          id: handoff.assignedTo.id,
          name: handoff.assignedTo.name,
          username: handoff.assignedTo.username,
          avatarColor: handoff.assignedTo.avatarColor,
        }
      : null,
    resolvedById: handoff.resolvedById,
    resolvedBy: handoff.resolvedBy
      ? {
          id: handoff.resolvedBy.id,
          name: handoff.resolvedBy.name,
          username: handoff.resolvedBy.username,
          avatarColor: handoff.resolvedBy.avatarColor,
        }
      : null,
    resolvedAt: handoff.resolvedAt ? handoff.resolvedAt.toISOString() : null,
    createdAt: handoff.createdAt.toISOString(),
    updatedAt: handoff.updatedAt.toISOString(),
  };
}

function formatTimeLabel(date: Date): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toScheduleEventDTO(event: PrismaScheduleWithRelations): ScheduleEventDTO {
  return {
    id: event.id,
    externalId: event.externalId,
    title: event.title,
    description: event.description,
    source: event.source,
    roomNameRaw: event.roomNameRaw,
    roomId: event.roomId,
    room: event.room
      ? {
          id: event.room.id,
          code: event.room.code,
          name: event.room.name,
          floorId: event.room.floorId,
          floorNumber: event.room.floor.number,
          floorName: event.room.floor.name,
        }
      : null,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    timeRangeLabel: `${formatTimeLabel(event.startsAt)}–${formatTimeLabel(event.endsAt)}`,
    requiresTiPrep: event.requiresTiPrep,
    matchedKeywords: event.matchedKeywords,
    prepStatus: event.prepStatus as PrepStatus,
    preparedById: event.preparedById,
    preparedBy: event.preparedBy
      ? {
          id: event.preparedBy.id,
          name: event.preparedBy.name,
          username: event.preparedBy.username,
          avatarColor: event.preparedBy.avatarColor,
        }
      : null,
  };
}

export function toRoomDTO(
  room: PrismaRoomWithUsers,
  openHandoffsCount: number,
  pendingPrepCount: number,
): RoomDTO {
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    block: room.block,
    floorId: room.floorId,
    type: room.type as RoomType,
    equipment: room.equipment as RoomEquipment,
    capacity: room.capacity,
    isComputerLab: room.isComputerLab,
    isoX: room.isoX,
    isoY: room.isoY,
    isoWidth: room.isoWidth,
    isoHeight: room.isoHeight,
    spawnOffsets: parseSpawnOffsets(room.spawnOffsets),
    users: room.users.map(toUserSummaryDTO),
    openHandoffsCount,
    pendingPrepCount,
  };
}

export function toFloorWithRoomsDTO(
  floor: PrismaFloorWithRooms,
  openHandoffCountByRoom: Map<string, number>,
  pendingPrepCountByRoom: Map<string, number>,
): FloorWithRoomsDTO {
  const rooms = floor.rooms.map((room) =>
    toRoomDTO(
      room,
      openHandoffCountByRoom.get(room.id) ?? 0,
      pendingPrepCountByRoom.get(room.id) ?? 0,
    ),
  );

  const activeTechniciansCount = floor.rooms.reduce((total, room) => {
    const activeInRoom = room.users.filter((user) => user.status !== 'UNAVAILABLE').length;
    return total + activeInRoom;
  }, 0);

  return {
    id: floor.id,
    number: floor.number,
    name: floor.name,
    description: floor.description,
    gridCols: floor.gridCols,
    gridRows: floor.gridRows,
    rooms,
    activeTechniciansCount,
  };
}
