import { KnowledgeCategory, type Prisma, type PrismaClient } from '@prisma/client';
import type { KnowledgeEntryDTO } from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { KNOWLEDGE_INCLUDE, toKnowledgeEntryDTO } from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';

const knowledgeIdParamsSchema = z.object({
  id: z.string().min(1, 'ID do guia é obrigatório'),
});

const knowledgeCategorySchema = z.enum([
  KnowledgeCategory.FORMATTING,
  KnowledgeCategory.TROUBLESHOOTING,
  KnowledgeCategory.ROOM_SETUP,
  KnowledgeCategory.NETWORK_INFRA,
]);

const listKnowledgeQuerySchema = z.object({
  q: z.string().optional(),
  category: knowledgeCategorySchema.optional(),
  roomId: z.string().min(1).optional(),
});

const createKnowledgeBodySchema = z.object({
  title: z.string().trim().min(3, 'Título deve ter pelo menos 3 caracteres').max(140),
  category: knowledgeCategorySchema.default(KnowledgeCategory.TROUBLESHOOTING),
  problemSummary: z
    .string()
    .trim()
    .min(3, 'Descreva brevemente o problema ou contexto')
    .max(500),
  steps: z
    .array(z.string().trim().min(1))
    .min(1, 'Informe pelo menos 1 passo no procedimento')
    .max(30),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).default([]),
  roomId: z.string().min(1).nullable().optional(),
  userId: z.string().min(1, 'userId do técnico é obrigatório'),
});

const updateKnowledgeBodySchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  category: knowledgeCategorySchema.optional(),
  problemSummary: z.string().trim().min(3).max(500).optional(),
  steps: z.array(z.string().trim().min(1)).min(1).max(30).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  roomId: z.string().min(1).nullable().optional(),
  userId: z.string().min(1).optional(),
});

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function registerKnowledgeRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  realtime: RealtimeHub,
): void {
  app.get('/api/knowledge', async (request): Promise<KnowledgeEntryDTO[]> => {
    const query = listKnowledgeQuerySchema.parse(request.query);
    const where: Prisma.KnowledgeEntryWhereInput = {};

    if (query.category) {
      where.category = query.category;
    }
    if (query.roomId) {
      where.roomId = query.roomId;
    }

    const entries = await prisma.knowledgeEntry.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { title: 'asc' }],
      include: KNOWLEDGE_INCLUDE,
    });

    const dtos = entries.map(toKnowledgeEntryDTO);
    const qNorm = query.q ? normalizeSearchText(query.q) : '';
    if (!qNorm) {
      return dtos;
    }

    const terms = qNorm.split(' ').filter(Boolean);
    return dtos.filter((entry) => {
      const haystack = normalizeSearchText(
        [
          entry.title,
          entry.problemSummary,
          entry.tags.join(' '),
          entry.steps.join(' '),
          entry.room?.code ?? '',
          entry.room?.name ?? '',
        ].join(' '),
      );
      return terms.every((term) => haystack.includes(term));
    });
  });

  app.post('/api/knowledge', async (request, reply): Promise<KnowledgeEntryDTO> => {
    requireAuth(request);
    const body = createKnowledgeBodySchema.parse(request.body);

    const user = await prisma.user.findUnique({
      where: { id: body.userId },
      select: { id: true },
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${body.userId}' não encontrado.`);
    }

    if (body.roomId) {
      const room = await prisma.room.findUnique({
        where: { id: body.roomId },
        select: { id: true },
      });
      if (!room) {
        throw new AppError(404, 'ROOM_NOT_FOUND', `Sala '${body.roomId}' não encontrada.`);
      }
    }

    const created = await prisma.knowledgeEntry.create({
      data: {
        title: body.title,
        category: body.category,
        problemSummary: body.problemSummary,
        steps: body.steps as unknown as Prisma.InputJsonValue,
        tags: body.tags as unknown as Prisma.InputJsonValue,
        roomId: body.roomId ?? null,
        createdById: body.userId,
        updatedById: body.userId,
      },
      include: KNOWLEDGE_INCLUDE,
    });

    const dto = toKnowledgeEntryDTO(created);
    realtime.emitKnowledgeUpdated('created', dto.id, dto);
    reply.code(201);
    return dto;
  });

  app.patch('/api/knowledge/:id', async (request): Promise<KnowledgeEntryDTO> => {
    requireAuth(request);
    const { id } = knowledgeIdParamsSchema.parse(request.params);
    const body = updateKnowledgeBodySchema.parse(request.body);

    const existing = await prisma.knowledgeEntry.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, 'KNOWLEDGE_NOT_FOUND', `Guia '${id}' não encontrado.`);
    }

    if (body.userId) {
      const user = await prisma.user.findUnique({
        where: { id: body.userId },
        select: { id: true },
      });
      if (!user) {
        throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${body.userId}' não encontrado.`);
      }
    }

    if (body.roomId) {
      const room = await prisma.room.findUnique({
        where: { id: body.roomId },
        select: { id: true },
      });
      if (!room) {
        throw new AppError(404, 'ROOM_NOT_FOUND', `Sala '${body.roomId}' não encontrada.`);
      }
    }

    const data: Prisma.KnowledgeEntryUpdateInput = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.category !== undefined) data.category = body.category;
    if (body.problemSummary !== undefined) data.problemSummary = body.problemSummary;
    if (body.steps !== undefined) data.steps = body.steps as unknown as Prisma.InputJsonValue;
    if (body.tags !== undefined) data.tags = body.tags as unknown as Prisma.InputJsonValue;
    if (body.roomId !== undefined) {
      data.room = body.roomId ? { connect: { id: body.roomId } } : { disconnect: true };
    }
    if (body.userId !== undefined) {
      data.updatedBy = { connect: { id: body.userId } };
    }

    const updated = await prisma.knowledgeEntry.update({
      where: { id },
      data,
      include: KNOWLEDGE_INCLUDE,
    });

    const dto = toKnowledgeEntryDTO(updated);
    realtime.emitKnowledgeUpdated('updated', dto.id, dto);
    return dto;
  });

  app.delete('/api/knowledge/:id', async (request): Promise<{ deleted: true; id: string }> => {
    requireAuth(request);
    const { id } = knowledgeIdParamsSchema.parse(request.params);
    const existing = await prisma.knowledgeEntry.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, 'KNOWLEDGE_NOT_FOUND', `Guia '${id}' não encontrado.`);
    }

    await prisma.knowledgeEntry.delete({ where: { id } });
    realtime.emitKnowledgeUpdated('deleted', id);
    return { deleted: true, id };
  });
}
