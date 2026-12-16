import { Prisma, TechnicianStatus, type PrismaClient } from '@prisma/client';
import {
  AVATAR_ACCESSORIES,
  AVATAR_FACIAL_HAIR_STYLES,
  AVATAR_HAIR_STYLES,
  AVATAR_HAND_ITEMS,
  HEX_COLOR_REGEX,
  MAX_STATUS_BUBBLE_LENGTH,
  normalizeAvatarConfig,
  type AvatarConfig,
  type UserDTO,
} from '@campusops/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { USER_WITH_ROOM_INCLUDE, toUserDTO } from '../lib/serializers.js';
import type { RealtimeHub } from '../lib/socket.js';
import { moveTechnicianToRoom } from '../services/location.service.js';

const hexColorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, 'Cor deve estar no formato hexadecimal #RRGGBB')
  .transform((val) => val.toUpperCase());

const hairStyleSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => (AVATAR_HAIR_STYLES as readonly string[]).includes(val),
    'Estilo de cabelo inválido',
  );

const facialHairSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => (AVATAR_FACIAL_HAIR_STYLES as readonly string[]).includes(val),
    'Estilo de barba inválido',
  );

const accessorySchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => (AVATAR_ACCESSORIES as readonly string[]).includes(val),
    'Acessório inválido',
  );

const handItemSchema = z
  .string()
  .trim()
  .transform((val) => {
    const up = val.toUpperCase();
    return up === 'CABLES' ? 'CABLE' : up;
  })
  .refine(
    (val) => (AVATAR_HAND_ITEMS as readonly string[]).includes(val),
    'Item na mão inválido',
  );

const avatarConfigSchema = z
  .object({
    skinTone: hexColorSchema,
    shirtColor: hexColorSchema,
    hairStyle: hairStyleSchema,
    hairColor: hexColorSchema,
    capColor: hexColorSchema.optional(),
    glasses: z.boolean().optional(),
    hasGlasses: z.boolean().optional(),
    facialHair: facialHairSchema.optional(),
    accessory: accessorySchema.optional(),
    handItem: handItemSchema.optional(),
  })
  .transform((raw) => normalizeAvatarConfig(raw, raw.shirtColor));

const updateAvatarBodySchema = z.union([
  z.object({ avatarConfig: avatarConfigSchema }).transform((data) => data.avatarConfig),
  avatarConfigSchema,
]);

const userIdParamsSchema = z.object({
  id: z.string().min(1, 'ID do técnico é obrigatório'),
});

const updateLocationBodySchema = z
  .object({
    currentRoomId: z.string().min(1).optional(),
    roomId: z.string().min(1).optional(),
  })
  .refine((data) => Boolean(data.currentRoomId ?? data.roomId), {
    message: 'Informe currentRoomId (ou roomId) com a sala de destino.',
    path: ['currentRoomId'],
  });

const updateStatusBodySchema = z
  .object({
    status: z
      .enum([
        TechnicianStatus.AVAILABLE,
        TechnicianStatus.IN_TICKET,
        TechnicianStatus.WORKBENCH,
        TechnicianStatus.ROUTINE,
        TechnicianStatus.UNAVAILABLE,
      ])
      .optional(),
    statusText: z
      .string()
      .trim()
      .max(
        MAX_STATUS_BUBBLE_LENGTH,
        `O balão de status deve ter no máximo ${MAX_STATUS_BUBBLE_LENGTH} caracteres.`,
      )
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined;
        if (value === null || value.length === 0) return null;
        return value;
      }),
  })
  .refine((data) => data.status !== undefined || data.statusText !== undefined, {
    message: 'Informe status e/ou statusText para atualização.',
  });

export function registerUserRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  realtime: RealtimeHub,
): void {
  app.get('/api/users', async (): Promise<UserDTO[]> => {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: USER_WITH_ROOM_INCLUDE,
    });
    return users.map(toUserDTO);
  });

  app.patch('/api/users/:id/location', async (request): Promise<UserDTO> => {
    requireAuth(request);
    const { id } = userIdParamsSchema.parse(request.params);
    const body = updateLocationBodySchema.parse(request.body);
    const targetRoomId = (body.currentRoomId ?? body.roomId)!;

    const { user } = await moveTechnicianToRoom(prisma, realtime, id, targetRoomId);
    return user;
  });

  app.patch('/api/users/:id/status', async (request): Promise<UserDTO> => {
    requireAuth(request);
    const { id } = userIdParamsSchema.parse(request.params);
    const body = updateStatusBodySchema.parse(request.body);

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${id}' não encontrado.`);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.statusText !== undefined ? { statusText: body.statusText } : {}),
      },
      include: USER_WITH_ROOM_INCLUDE,
    });

    const userDto = toUserDTO(updated);
    realtime.emitTechnicianUpdated(userDto);
    return userDto;
  });

  app.patch('/api/users/:id/avatar', async (request): Promise<UserDTO> => {
    requireAuth(request);
    const { id } = userIdParamsSchema.parse(request.params);
    const avatarConfig: AvatarConfig = updateAvatarBodySchema.parse(request.body);

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', `Técnico '${id}' não encontrado.`);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        avatarColor: avatarConfig.shirtColor,
        avatarConfig: avatarConfig as unknown as Prisma.InputJsonValue,
      },
      include: USER_WITH_ROOM_INCLUDE,
    });

    const userDto = toUserDTO(updated);
    realtime.emitTechnicianUpdated(userDto);
    return userDto;
  });
}
