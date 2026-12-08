import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@campusops/shared';

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function resolveSocketUrl(configuredRaw: string | undefined): string {
  const trimmed = configuredRaw?.trim();
  const browserHost = typeof window !== 'undefined' ? window.location?.hostname : undefined;
  const browserProtocol = typeof window !== 'undefined' ? window.location?.protocol : 'http:';

  if (trimmed && trimmed.length > 0) {
    if (browserHost && !isLoopbackHost(browserHost)) {
      try {
        const parsed = new URL(trimmed);
        if (isLoopbackHost(parsed.hostname)) {
          return `${browserProtocol}//${browserHost}:${parsed.port || '3001'}`;
        }
      } catch {
        // mantém URL configurada
      }
    }
    return trimmed.replace(/\/+$/, '');
  }

  if (browserHost) {
    return `${browserProtocol}//${browserHost}:3001`;
  }
  return 'http://localhost:3001';
}

export const WS_BASE_URL = resolveSocketUrl(
  (import.meta.env.VITE_WS_URL as string | undefined) ??
    (import.meta.env.VITE_API_URL as string | undefined),
);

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
