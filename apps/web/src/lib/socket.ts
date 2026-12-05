import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@campusops/shared';

const DEFAULT_WS_URL = 'http://localhost:3001';

export const WS_BASE_URL = (
  (import.meta.env.VITE_WS_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  DEFAULT_WS_URL
).replace(/\/+$/, '');

export type CampusClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createCampusSocket(): CampusClientSocket {
  return io(WS_BASE_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  });
}
