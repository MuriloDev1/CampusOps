import type { Server as HttpServer } from 'node:http';
import type { FastifyBaseLogger } from 'fastify';
import { Server as SocketIOServer } from 'socket.io';
import type { CorsOriginOption } from '../config/env.js';
import {
  WS_EVENTS,
  type ClientToServerEvents,
  type KnowledgeEntryDTO,
  type ScheduleEventDTO,
  type ServerToClientEvents,
  type ShiftHandoffDTO,
  type UserDTO,
} from '@campusops/shared';

export type CampusSocketServer = SocketIOServer<ClientToServerEvents, ServerToClientEvents>;

export interface RealtimeHub {
  io: CampusSocketServer;
  emitTechnicianUpdated: (user: UserDTO) => void;
  emitTechnicianMoved: (user: UserDTO, previousRoomId: string | null) => void;
  emitHandoffCreated: (handoff: ShiftHandoffDTO) => void;
  emitHandoffUpdated: (handoff: ShiftHandoffDTO) => void;
  emitScheduleUpdated: (event: ScheduleEventDTO) => void;
  emitScheduleSynced: (count: number, syncedAt?: string) => void;
  emitKnowledgeUpdated: (
    action: 'created' | 'updated' | 'deleted',
    id: string,
    entry?: KnowledgeEntryDTO,
  ) => void;
  close: () => Promise<void>;
}

export function createRealtimeHub(
  httpServer: HttpServer,
  corsOrigin: CorsOriginOption,
  logger: FastifyBaseLogger,
): RealtimeHub {
  const io: CampusSocketServer = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(
    httpServer,
    {
      cors: {
        origin: corsOrigin,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    },
  );

  io.on('connection', (socket) => {
    logger.info({ socketId: socket.id }, 'Cliente conectado ao Socket.io');

    socket.on('floor:subscribe', (floorNumber) => {
      if (!Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber > 10) {
        return;
      }

      for (const roomName of socket.rooms) {
        if (roomName.startsWith('floor:')) {
          void socket.leave(roomName);
        }
      }

      const targetChannel = `floor:${floorNumber}`;
      void socket.join(targetChannel);
      logger.debug({ socketId: socket.id, channel: targetChannel }, 'Assinatura de andar atualizada');
    });

    socket.on('disconnect', (reason) => {
      logger.info({ socketId: socket.id, reason }, 'Cliente desconectado do Socket.io');
    });
  });

  return {
    io,
    emitTechnicianUpdated(user) {
      io.emit(WS_EVENTS.TECHNICIAN_UPDATED, user);
    },
    emitTechnicianMoved(user, previousRoomId) {
      io.emit(WS_EVENTS.TECHNICIAN_MOVED, { user, previousRoomId });
    },
    emitHandoffCreated(handoff) {
      io.emit(WS_EVENTS.HANDOFF_CREATED, handoff);
    },
    emitHandoffUpdated(handoff) {
      io.emit(WS_EVENTS.HANDOFF_UPDATED, handoff);
    },
    emitScheduleUpdated(event) {
      io.emit(WS_EVENTS.SCHEDULE_UPDATED, event);
    },
    emitScheduleSynced(count, syncedAt = new Date().toISOString()) {
      io.emit(WS_EVENTS.SCHEDULE_SYNCED, { count, syncedAt });
    },
    emitKnowledgeUpdated(action, id, entry) {
      io.emit(WS_EVENTS.KNOWLEDGE_UPDATED, { action, id, entry });
    },
    async close() {
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}
