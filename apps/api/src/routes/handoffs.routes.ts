import { HandoffStatus, type Prisma, type PrismaClient } from '@prisma/client';
import type { ShiftHandoffDTO } from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { HANDOFF_INCLUDE, toHandoffDTO } from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';

const handoffIdParamsSchema = z.object({
  id: z.string().min(1, 'ID do card de passagem de turno é obrigatório'),
});

const listHandoffsQuerySchema = z.object({
  status: z
    .enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'ACTIVE', 'ALL'])
    .optional(),
  roomId: z.string().min(1).optional(),
  floorNumber: z.coerce.number().int().min(0).optional(),
});

const createHandoffBodySchema = z.object({
  roomId: z.string().min(1, 'Sala é obrigatória'),
  problem: z.string().trim().min(3, 'Descreva o problema (mín. 3 caracteres)').max(1000),
  alreadyTried: z
    .string()
    .trim()
    .min(1, 'Informe o que já foi feito/testado')
    .max(1000),
  nextStep: z.string().trim().min(1, 'Informe o próximo passo recomendado').max(1000),
  createdById: z.string().min(1, 'Técnico autor é obrigatório'),
});

const updateHandoffBodySchema = z
  .object({
    action: z.enum(['ASSUME', 'RESOLVE', 'REOPEN']).optional(),
    status: z
      .enum([HandoffStatus.OPEN, HandoffStatus.IN_PROGRESS, HandoffStatus.RESOLVED])
      .optional(),
    userId: z.string().min(1).optional(),
    assignedToId: z.string().min(1).nullable().optional(),
    resolvedById: z.string().min(1).nullable().optional(),
    problem: z.string().trim().min(3).max(1000).optional(),
    alreadyTried: z.string().trim().min(1).max(1000).optional(),
    nextStep: z.string().trim().min(1).max(1000).optional(),
  })
  .refine(
    (data) =>
      data.action !== undefined ||
      data.status !== undefined ||
      data.assignedToId !== undefined ||
      data.resolvedById !== undefined ||
      data.problem !== undefined ||
      data.alreadyTried !== undefined ||
      data.nextStep !== undefined,
    {
      message: 'Informe ao menos um campo ou ação para atualizar o card.',
    },
  );

function resolveTargetStatus(
  action?: 'ASSUME' | 'RESOLVE' | 'REOPEN',
  status?: HandoffStatus,
): HandoffStatus | undefined {
  if (action === 'ASSUME') return HandoffStatus.IN_PROGRESS;
  if (action === 'RESOLVE') return HandoffStatus.RESOLVED;
  if (action === 'REOPEN') return HandoffStatus.OPEN;
  return status;
}

export function registerHandoffRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  realtime: RealtimeHub,
): void {
  app.get('/api/handoffs', async (request): Promise<ShiftHandoffDTO[]> => {
    const query = listHandoffsQuerySchema.parse(request.query);
    const where: Prisma.ShiftHandoffWhereInput = {};

    if (query.status === 'ACTIVE') {
      where.status = { in: [HandoffStatus.OPEN, HandoffStatus.IN_PROGRESS] };
    } else if (
      query.status === HandoffStatus.OPEN ||
      query.status === HandoffStatus.IN_PROGRESS ||
      query.status === HandoffStatus.RESOLVED
    ) {
      where.status = query.status;
    }

    if (query.roomId) {
      where.roomId = query.roomId;
    }

    if (query.floorNumber !== undefined) {
      where.room = { floor: { number: query.floorNumber } };
    }

    const handoffs = await prisma.shiftHandoff.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: HANDOFF_INCLUDE,
    });

    return handoffs.map(toHandoffDTO);
  });

  app.post('/api/handoffs', async (request, reply): Promise<ShiftHandoffDTO> => {
    requireAuth(request);
    const body = createHandoffBodySchema.parse(request.body);

    const [room, author] = await Promise.all([
      prisma.room.findUnique({ where: { id: body.roomId }, select: { id: true } }),
      prisma.user.findUnique({ where: { id: body.createdById }, select: { id: true } }),
    ]);

    if (!room) {
      throw new AppError(404, 'ROOM_NOT_FOUND', `Sala '${body.roomId}' não encontrada.`);
    }
    if (!author) {
      throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${body.createdById}' não encontrado.`);
    }

    const created = await prisma.shiftHandoff.create({
      data: {
        roomId: body.roomId,
        problem: body.problem,
        alreadyTried: body.alreadyTried,
        nextStep: body.nextStep,
        createdById: body.createdById,
        status: HandoffStatus.OPEN,
      },
      include: HANDOFF_INCLUDE,
    });

    const handoffDto = toHandoffDTO(created);
    realtime.emitHandoffCreated(handoffDto);

    return reply.status(201).send(handoffDto);
  });

  app.patch('/api/handoffs/:id', async (request): Promise<ShiftHandoffDTO> => {
    requireAuth(request);
    const { id } = handoffIdParamsSchema.parse(request.params);
    const body = updateHandoffBodySchema.parse(request.body);

    const existing = await prisma.shiftHandoff.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        assignedToId: true,
      },
    });

    if (!existing) {
      throw new AppError(404, 'HANDOFF_NOT_FOUND', `Card de passagem de turno '${id}' não encontrado.`);
    }

    const targetStatus = resolveTargetStatus(body.action, body.status);
    const data: Prisma.ShiftHandoffUncheckedUpdateInput = {
      ...(body.problem !== undefined ? { problem: body.problem } : {}),
      ...(body.alreadyTried !== undefined ? { alreadyTried: body.alreadyTried } : {}),
      ...(body.nextStep !== undefined ? { nextStep: body.nextStep } : {}),
    };

    const userIdsToVerify = new Set<string>();

    if (targetStatus === HandoffStatus.IN_PROGRESS) {
      const assigneeId = body.assignedToId ?? body.userId ?? existing.assignedToId;
      if (!assigneeId) {
        throw new AppError(
          400,
          'ASSIGNEE_REQUIRED',
          'Informe userId (ou assignedToId) para assumir o card de passagem de turno.',
        );
      }
      userIdsToVerify.add(assigneeId);
      data.status = HandoffStatus.IN_PROGRESS;
      data.assignedToId = assigneeId;
      data.resolvedById = null;
      data.resolvedAt = null;
    } else if (targetStatus === HandoffStatus.RESOLVED) {
      const resolverId = body.resolvedById ?? body.userId ?? existing.assignedToId ?? null;
      if (resolverId) {
        userIdsToVerify.add(resolverId);
      }
      data.status = HandoffStatus.RESOLVED;
      data.resolvedById = resolverId;
      data.resolvedAt = new Date();
    } else if (targetStatus === HandoffStatus.OPEN) {
      data.status = HandoffStatus.OPEN;
      data.resolvedById = null;
      data.resolvedAt = null;
      if (body.assignedToId !== undefined) {
        if (body.assignedToId) userIdsToVerify.add(body.assignedToId);
        data.assignedToId = body.assignedToId;
      }
    } else {
      if (body.assignedToId !== undefined) {
        if (body.assignedToId) userIdsToVerify.add(body.assignedToId);
        data.assignedToId = body.assignedToId;
      }
      if (body.resolvedById !== undefined) {
        if (body.resolvedById) userIdsToVerify.add(body.resolvedById);
        data.resolvedById = body.resolvedById;
      }
    }

    if (userIdsToVerify.size > 0) {
      const foundUsers = await prisma.user.findMany({
        where: { id: { in: Array.from(userIdsToVerify) } },
        select: { id: true },
      });
      if (foundUsers.length !== userIdsToVerify.size) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Técnico informado não encontrado.');
      }
    }

    const updated = await prisma.shiftHandoff.update({
      where: { id },
      data,
      include: HANDOFF_INCLUDE,
    });

    const handoffDto = toHandoffDTO(updated);
    realtime.emitHandoffUpdated(handoffDto);
    return handoffDto;
  });
}
