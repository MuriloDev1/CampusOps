import { PrepStatus, type Prisma, type PrismaClient } from '@prisma/client';
import type { ScheduleEventDTO, ScheduleSyncStatusDTO, UserDTO } from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getDayBounds } from '../lib/date.js';
import { AppError } from '../lib/errors.js';
import { SCHEDULE_INCLUDE, toScheduleEventDTO } from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';
import { moveTechnicianToRoom } from '../services/location.service.js';
import type { ScheduleSyncRunResult, ScheduleSyncWorker } from '../workers/schedule-sync.worker.js';

const scheduleIdParamsSchema = z.object({
  id: z.string().min(1, 'ID do agendamento é obrigatório'),
});

const listSchedulesQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de data deve ser YYYY-MM-DD')
    .optional(),
  day: z.enum(['today', 'tomorrow']).optional(),
  floorNumber: z.coerce.number().int().min(0).optional(),
  floorId: z.string().min(1).optional(),
  roomId: z.string().min(1).optional(),
  requiresTiPrep: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  prepStatus: z
    .enum([PrepStatus.NONE, PrepStatus.PENDING, PrepStatus.ASSUMED, PrepStatus.DONE])
    .optional(),
  upcomingMinutes: z.coerce.number().int().min(1).max(1440).optional(),
});

const updateSchedulePrepBodySchema = z.object({
  userId: z.string().min(1).optional(),
  prepStatus: z
    .enum([PrepStatus.NONE, PrepStatus.PENDING, PrepStatus.ASSUMED, PrepStatus.DONE])
    .default(PrepStatus.ASSUMED),
  moveTechnician: z.boolean().optional(),
});

export interface AssumeSchedulePrepResponse {
  schedule: ScheduleEventDTO;
  technician: UserDTO | null;
}

export function registerScheduleRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  realtime: RealtimeHub,
  worker: ScheduleSyncWorker,
): void {
  app.get('/api/schedules', async (request): Promise<ScheduleEventDTO[]> => {
    const query = listSchedulesQuerySchema.parse(request.query);
    let resolvedDate = query.date;
    if (!resolvedDate && query.day === 'tomorrow') {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const y = tomorrow.getFullYear();
      const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const d = String(tomorrow.getDate()).padStart(2, '0');
      resolvedDate = `${y}-${m}-${d}`;
    }
    const { startOfDay, endOfDay } = getDayBounds(resolvedDate);

    const where: Prisma.ScheduleEventWhereInput = {
      startsAt: { lte: endOfDay },
      endsAt: { gte: startOfDay },
    };

    if (query.upcomingMinutes !== undefined) {
      const now = new Date();
      const horizon = new Date(now.getTime() + query.upcomingMinutes * 60 * 1000);
      where.startsAt = { lte: horizon };
      where.endsAt = { gte: now };
    }

    if (query.roomId) {
      where.roomId = query.roomId;
    }

    if (query.floorId) {
      where.room = { floorId: query.floorId };
    } else if (query.floorNumber !== undefined) {
      where.room = { floor: { number: query.floorNumber } };
    }

    if (query.requiresTiPrep !== undefined) {
      where.requiresTiPrep = query.requiresTiPrep;
    }

    if (query.prepStatus !== undefined) {
      where.prepStatus = query.prepStatus;
    }

    const events = await prisma.scheduleEvent.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      include: SCHEDULE_INCLUDE,
    });

    return events.map(toScheduleEventDTO);
  });

  app.get('/api/schedules/sync-status', async (): Promise<ScheduleSyncStatusDTO> => {
    return worker.getStatus();
  });

  app.post('/api/schedules/sync', async (): Promise<ScheduleSyncRunResult> => {
    return worker.syncNow();
  });

  app.patch('/api/schedules/:id', async (request): Promise<AssumeSchedulePrepResponse> => {
    const { id } = scheduleIdParamsSchema.parse(request.params);
    const body = updateSchedulePrepBodySchema.parse(request.body);

    const existing = await prisma.scheduleEvent.findUnique({
      where: { id },
      select: {
        id: true,
        roomId: true,
        preparedById: true,
      },
    });

    if (!existing) {
      throw new AppError(404, 'SCHEDULE_NOT_FOUND', `Agendamento '${id}' não encontrado.`);
    }

    if (body.prepStatus === PrepStatus.ASSUMED && !body.userId) {
      throw new AppError(
        400,
        'USER_ID_REQUIRED',
        'Informe userId do técnico para assumir o preparo do agendamento.',
      );
    }

    if (body.userId) {
      const userExists = await prisma.user.findUnique({
        where: { id: body.userId },
        select: { id: true },
      });
      if (!userExists) {
        throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${body.userId}' não encontrado.`);
      }
    }

    const nextPreparedById =
      body.prepStatus === PrepStatus.NONE || body.prepStatus === PrepStatus.PENDING
        ? null
        : (body.userId ?? existing.preparedById ?? null);

    const updated = await prisma.scheduleEvent.update({
      where: { id },
      data: {
        prepStatus: body.prepStatus,
        preparedById: nextPreparedById,
      },
      include: SCHEDULE_INCLUDE,
    });

    const scheduleDto = toScheduleEventDTO(updated);
    realtime.emitScheduleUpdated(scheduleDto);

    const shouldMove =
      (body.moveTechnician ?? body.prepStatus === PrepStatus.ASSUMED) &&
      updated.roomId !== null &&
      nextPreparedById !== null;

    let movedTechnician: UserDTO | null = null;
    if (shouldMove && updated.roomId && nextPreparedById) {
      const moveResult = await moveTechnicianToRoom(
        prisma,
        realtime,
        nextPreparedById,
        updated.roomId,
      );
      movedTechnician = moveResult.user;
    }

    return {
      schedule: scheduleDto,
      technician: movedTechnician,
    };
  });
}
