import type { PrismaClient } from '@prisma/client';
import type { UserDTO } from '@campusops/shared';
import { AppError } from '../lib/errors.js';
import {
  USER_WITH_ROOM_INCLUDE,
  parseSpawnOffsets,
  toUserDTO,
} from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';

export interface MoveTechnicianResult {
  user: UserDTO;
  previousRoomId: string | null;
}

/**
 * Seleciona o primeiro spawnSlotIndex livre dentro da sala.
 * Caso todos os slots estejam ocupados, escolhe o slot com menor densidade de avatares.
 */
export function selectFreeSpawnSlot(
  totalSlots: number,
  occupiedSlots: number[],
  preferredSlot?: number,
): number {
  const safeTotal = Math.max(1, totalSlots);
  const slotCounts = new Array<number>(safeTotal).fill(0);

  for (const slot of occupiedSlots) {
    if (Number.isInteger(slot) && slot >= 0 && slot < safeTotal) {
      slotCounts[slot] = (slotCounts[slot] ?? 0) + 1;
    }
  }

  // Se o técnico já está na sala e seu slot atual está livre, mantém a posição para evitar saltos
  if (
    preferredSlot !== undefined &&
    Number.isInteger(preferredSlot) &&
    preferredSlot >= 0 &&
    preferredSlot < safeTotal &&
    (slotCounts[preferredSlot] ?? 0) === 0
  ) {
    return preferredSlot;
  }

  const freeIndex = slotCounts.findIndex((count) => count === 0);
  if (freeIndex !== -1) {
    return freeIndex;
  }

  // Fallback: slot com menos ocupantes (desempate pelo menor índice)
  let bestSlot = 0;
  let minCount = slotCounts[0] ?? 0;
  for (let i = 1; i < safeTotal; i++) {
    const count = slotCounts[i] ?? 0;
    if (count < minCount) {
      minCount = count;
      bestSlot = i;
    }
  }
  return bestSlot;
}

/**
 * Move o técnico em 1 clique para a sala de destino, calculando automaticamente um spawnSlotIndex livre
 * e emitindo o evento `technician:moved` via Socket.io.
 */
export async function moveTechnicianToRoom(
  prisma: PrismaClient,
  realtime: RealtimeHub,
  userId: string,
  targetRoomId: string,
): Promise<MoveTechnicianResult> {
  const result = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        currentRoomId: true,
        spawnSlotIndex: true,
      },
    });

    if (!existingUser) {
      throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${userId}' não encontrado.`);
    }

    const targetRoom = await tx.room.findUnique({
      where: { id: targetRoomId },
      select: {
        id: true,
        spawnOffsets: true,
        users: {
          where: { id: { not: userId } },
          select: { spawnSlotIndex: true },
        },
      },
    });

    if (!targetRoom) {
      throw new AppError(404, 'ROOM_NOT_FOUND', `Sala '${targetRoomId}' não encontrada.`);
    }

    const offsets = parseSpawnOffsets(targetRoom.spawnOffsets);
    const occupiedSlots = targetRoom.users.map((occupant) => occupant.spawnSlotIndex);
    const preferredSlot =
      existingUser.currentRoomId === targetRoom.id ? existingUser.spawnSlotIndex : undefined;
    const nextSlot = selectFreeSpawnSlot(offsets.length, occupiedSlots, preferredSlot);

    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: {
        currentRoomId: targetRoom.id,
        spawnSlotIndex: nextSlot,
      },
      include: USER_WITH_ROOM_INCLUDE,
    });

    return {
      user: toUserDTO(updatedUser),
      previousRoomId: existingUser.currentRoomId,
    };
  });

  realtime.emitTechnicianMoved(result.user, result.previousRoomId);
  return result;
}
