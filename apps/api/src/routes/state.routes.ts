import { HandoffStatus, PrepStatus, type PrismaClient } from '@prisma/client';
import type { AppStateDTO } from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getDayBounds } from '../lib/date.js';
import {
  FLOOR_WITH_ROOMS_INCLUDE,
  HANDOFF_INCLUDE,
  SCHEDULE_INCLUDE,
  USER_WITH_ROOM_INCLUDE,
  toFloorWithRoomsDTO,
  toHandoffDTO,
  toScheduleEventDTO,
  toUserDTO,
} from '../lib/serializers.js';

const stateQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de data deve ser YYYY-MM-DD')
    .optional(),
});

export function registerStateRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get('/api/state', async (request): Promise<AppStateDTO> => {
    const query = stateQuerySchema.parse(request.query);
    const { startOfDay, endOfDay } = getDayBounds(query.date);

    const [floors, users, openHandoffs, todaySchedules] = await Promise.all([
      prisma.floor.findMany({
        orderBy: { number: 'asc' },
        include: FLOOR_WITH_ROOMS_INCLUDE,
      }),
      prisma.user.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        include: USER_WITH_ROOM_INCLUDE,
      }),
      prisma.shiftHandoff.findMany({
        where: {
          status: {
            in: [HandoffStatus.OPEN, HandoffStatus.IN_PROGRESS],
          },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: HANDOFF_INCLUDE,
      }),
      prisma.scheduleEvent.findMany({
        where: {
          startsAt: { lte: endOfDay },
          endsAt: { gte: startOfDay },
        },
        orderBy: { startsAt: 'asc' },
        include: SCHEDULE_INCLUDE,
      }),
    ]);

    const openHandoffCountByRoom = new Map<string, number>();
    for (const handoff of openHandoffs) {
      openHandoffCountByRoom.set(
        handoff.roomId,
        (openHandoffCountByRoom.get(handoff.roomId) ?? 0) + 1,
      );
    }

    const pendingPrepCountByRoom = new Map<string, number>();
    for (const schedule of todaySchedules) {
      if (schedule.roomId && schedule.prepStatus === PrepStatus.PENDING) {
        pendingPrepCountByRoom.set(
          schedule.roomId,
          (pendingPrepCountByRoom.get(schedule.roomId) ?? 0) + 1,
        );
      }
    }

    return {
      floors: floors.map((floor) =>
        toFloorWithRoomsDTO(floor, openHandoffCountByRoom, pendingPrepCountByRoom),
      ),
      users: users.map(toUserDTO),
      handoffs: openHandoffs.map(toHandoffDTO),
      schedules: todaySchedules.map(toScheduleEventDTO),
      serverTime: new Date().toISOString(),
    };
  });
}
