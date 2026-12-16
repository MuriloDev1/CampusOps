import { Prisma, TechnicianStatus, UserRole, type PrismaClient } from '@prisma/client';
import {
  AVATAR_SHIRT_COLORS,
  buildDefaultAvatarConfig,
  normalizeAvatarConfig,
  type AuthLoginResponse,
  type AuthMemberDTO,
  type UserDTO,
} from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashPin, requireAdmin, requireAuth, signAuthToken, verifyPin } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { USER_WITH_ROOM_INCLUDE, toUserDTO } from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';

const loginBodySchema = z.object({
  userId: z.string().min(1, 'Selecione um técnico'),
  pin: z.string().trim().regex(/^\d{4}$/, 'O PIN deve conter exatamente 4 dígitos numéricos'),
});

const createMemberBodySchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do técnico (mín. 2 caracteres)').max(80),
  role: z.enum([UserRole.TECHNICIAN, UserRole.ADMIN]).default(UserRole.TECHNICIAN),
  email: z
    .string()
    .trim()
    .email('E-mail inválido')
    .max(120)
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
});

const memberIdParamsSchema = z.object({
  id: z.string().min(1, 'ID do técnico é obrigatório'),
});

const updateMemberBodySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: z.enum([UserRole.TECHNICIAN, UserRole.ADMIN]).optional(),
    isActive: z.boolean().optional(),
    resetPin: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.role !== undefined ||
      d.isActive !== undefined ||
      d.resetPin === true,
    { message: 'Informe ao menos um campo para atualizar o técnico.' },
  );

function slugifyUsername(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return clean.slice(0, 24) || 'tecnico';
}

export function registerAuthRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  realtime: RealtimeHub,
): void {
  // Público: lista técnicos ativos para a tela de entrada rápida
  app.get('/api/auth/members', async (): Promise<AuthMemberDTO[]> => {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        email: true,
        avatarColor: true,
        avatarConfig: true,
        pinHash: true,
      },
    });

    return users.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      role: u.role,
      email: u.email,
      avatarColor: u.avatarColor,
      avatarConfig: normalizeAvatarConfig(u.avatarConfig, u.avatarColor),
      hasPin: Boolean(u.pinHash),
    }));
  });

  // Valida sessão atual salva no localStorage
  app.get('/api/auth/me', async (request): Promise<{ user: UserDTO }> => {
    const { userId } = requireAuth(request);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: USER_WITH_ROOM_INCLUDE,
    });
    if (!user || !user.isActive) {
      throw new AppError(401, 'USER_INACTIVE', 'Técnico não encontrado ou inativo.');
    }
    return { user: toUserDTO(user) };
  });

  // Login por PIN de 4 dígitos (cria o PIN no primeiro acesso se pinHash === null)
  app.post('/api/auth/login', async (request): Promise<AuthLoginResponse> => {
    const { userId, pin } = loginBodySchema.parse(request.body);

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: USER_WITH_ROOM_INCLUDE,
    });

    if (!existing || !existing.isActive) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Técnico não encontrado.');
    }

    let finalUser = existing;

    if (!existing.pinHash) {
      const hashed = hashPin(pin);
      finalUser = await prisma.user.update({
        where: { id: userId },
        data: { pinHash: hashed },
        include: USER_WITH_ROOM_INCLUDE,
      });
    } else if (!verifyPin(pin, existing.pinHash)) {
      throw new AppError(401, 'INVALID_PIN', 'PIN incorreto. Tente novamente.');
    }

    const token = signAuthToken(finalUser.id, finalUser.role);
    return {
      token,
      user: toUserDTO(finalUser),
    };
  });

  // Cadastro rápido de novo técnico na equipe (restrito a Admin TI; cria com pinHash: null)
  app.post('/api/auth/members', async (request, reply): Promise<AuthMemberDTO> => {
    requireAdmin(request);
    const body = createMemberBodySchema.parse(request.body);

    const baseSlug = slugifyUsername(body.name);
    let username = baseSlug;
    let suffix = 2;
    while (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
      username = `${baseSlug}${suffix}`;
      suffix++;
    }

    const existingCount = await prisma.user.count();
    const colorSwatch = AVATAR_SHIRT_COLORS[existingCount % AVATAR_SHIRT_COLORS.length]!;
    const avatarConfig = buildDefaultAvatarConfig(colorSwatch.hex);

    // Posiciona o novo técnico na sala APOIO (Base TI) se existir
    const baseRoom = await prisma.room.findFirst({
      where: { OR: [{ code: 'APOIO' }, { type: 'TI_BASE' }] },
      select: { id: true },
    });

    const created = await prisma.user.create({
      data: {
        name: body.name,
        username,
        email: body.email ?? null,
        role: body.role,
        pinHash: null,
        isActive: true,
        avatarColor: colorSwatch.hex,
        avatarConfig: avatarConfig as unknown as Prisma.InputJsonValue,
        status: TechnicianStatus.AVAILABLE,
        statusText: null,
        currentRoomId: baseRoom?.id ?? null,
        spawnSlotIndex: existingCount % 4,
      },
      include: USER_WITH_ROOM_INCLUDE,
    });

    const userDto = toUserDTO(created);
    realtime.emitTechnicianUpdated(userDto);

    reply.code(201);
    return {
      id: created.id,
      name: created.name,
      username: created.username,
      role: created.role,
      email: created.email,
      avatarColor: created.avatarColor,
      avatarConfig: userDto.avatarConfig,
      hasPin: false,
    };
  });

  // Gestão de membro (Admin TI): alterar nome, cargo, desativar ou resetar PIN
  app.patch('/api/auth/members/:id', async (request): Promise<AuthMemberDTO> => {
    const admin = requireAdmin(request);
    const { id } = memberIdParamsSchema.parse(request.params);
    const body = updateMemberBodySchema.parse(request.body);

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Técnico não encontrado.');
    }

    if (body.isActive === false && admin.userId === id) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'Você não pode desativar o seu próprio perfil.');
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.isActive !== undefined
          ? {
              isActive: body.isActive,
              ...(body.isActive === false ? { currentRoomId: null } : {}),
            }
          : {}),
        ...(body.resetPin === true ? { pinHash: null } : {}),
      },
      include: USER_WITH_ROOM_INCLUDE,
    });

    const userDto = toUserDTO(updated);
    realtime.emitTechnicianUpdated(userDto);

    return {
      id: updated.id,
      name: updated.name,
      username: updated.username,
      role: updated.role,
      email: updated.email,
      avatarColor: updated.avatarColor,
      avatarConfig: userDto.avatarConfig,
      hasPin: Boolean(updated.pinHash),
    };
  });

  // Remover membro (Admin TI): exclui se não houver histórico vinculado, ou faz soft-delete (isActive=false)
  app.delete(
    '/api/auth/members/:id',
    async (request): Promise<{ deleted: true; softDeleted: boolean; id: string }> => {
      const admin = requireAdmin(request);
      const { id } = memberIdParamsSchema.parse(request.params);

      if (admin.userId === id) {
        throw new AppError(400, 'CANNOT_DELETE_SELF', 'Você não pode remover o seu próprio perfil.');
      }

      const existing = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          _count: {
            select: {
              createdHandoffs: true,
              assignedHandoffs: true,
              resolvedHandoffs: true,
              preparedEvents: true,
              createdKnowledge: true,
              updatedKnowledge: true,
            },
          },
        },
      });
      if (!existing) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Técnico não encontrado.');
      }

      const linkedTotal =
        existing._count.createdHandoffs +
        existing._count.assignedHandoffs +
        existing._count.resolvedHandoffs +
        existing._count.preparedEvents +
        existing._count.createdKnowledge +
        existing._count.updatedKnowledge;

      if (linkedTotal === 0) {
        await prisma.user.delete({ where: { id } });
        return { deleted: true, softDeleted: false, id };
      }

      const soft = await prisma.user.update({
        where: { id },
        data: {
          isActive: false,
          currentRoomId: null,
          pinHash: null,
        },
        include: USER_WITH_ROOM_INCLUDE,
      });
      realtime.emitTechnicianUpdated(toUserDTO(soft));
      return { deleted: true, softDeleted: true, id };
    },
  );
}
