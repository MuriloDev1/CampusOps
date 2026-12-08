import { PrepStatus, type PrismaClient } from '@prisma/client';
import type { ScheduleSyncStatusDTO } from '@campusops/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { RealtimeHub } from '../lib/socket.js';
import {
  extractTiPrepKeywords,
  matchRoomFromRawName,
  parseCentroApoioPayload,
} from '../services/centroapoio-parser.service.js';

export interface ScheduleSyncWorkerConfig {
  enabled: boolean;
  sourceUrl: string;
  intervalMs: number;
  timeoutMs: number;
  cookie?: string;
}

export interface ScheduleSyncRunResult {
  ok: boolean;
  skipped?: boolean;
  count: number;
  syncedAt: string;
  error?: string;
  portalOffline?: boolean;
  status?: ScheduleSyncStatusDTO;
}

export class ScheduleSyncWorker {
  private readonly prisma: PrismaClient;
  private readonly realtime: RealtimeHub;
  private readonly logger: FastifyBaseLogger;
  private readonly config: ScheduleSyncWorkerConfig;

  private startupTimer: NodeJS.Timeout | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;

  private running = false;
  private lastAttemptAt: string | null = null;
  private lastSuccessAt: string | null = null;
  private lastError: string | null = null;
  private lastSyncedCount = 0;

  constructor(params: {
    prisma: PrismaClient;
    realtime: RealtimeHub;
    logger: FastifyBaseLogger;
    config: ScheduleSyncWorkerConfig;
  }) {
    this.prisma = params.prisma;
    this.realtime = params.realtime;
    this.logger = params.logger;
    this.config = params.config;
  }

  public getStatus(): ScheduleSyncStatusDTO {
    return {
      enabled: this.config.enabled,
      running: this.running,
      sourceUrl: this.config.sourceUrl,
      intervalMs: this.config.intervalMs,
      lastAttemptAt: this.lastAttemptAt,
      lastSuccessAt: this.lastSuccessAt,
      lastSyncAt: this.lastSuccessAt,
      lastError: this.lastError,
      lastSyncedCount: this.lastSyncedCount,
      portalOffline: this.lastError !== null,
    };
  }

  public start(): void {
    if (!this.config.enabled) {
      this.logger.info('Worker de agenda (centroapoio.com.br) desativado via configuração.');
      return;
    }

    if (this.intervalTimer || this.startupTimer) {
      return;
    }

    this.logger.info(
      {
        sourceUrl: this.config.sourceUrl,
        intervalMs: this.config.intervalMs,
        timeoutMs: this.config.timeoutMs,
      },
      'Iniciando cron job periódico de sincronização da agenda',
    );

    // Execução inicial assíncrona após subida da API para não atrasar o boot
    this.startupTimer = setTimeout(() => {
      this.startupTimer = null;
      void this.syncNow();
    }, 3_000);
    this.startupTimer.unref();

    // Execução periódica (cron-like) com proteção contra sobreposição
    this.intervalTimer = setInterval(() => {
      void this.syncNow();
    }, this.config.intervalMs);
    this.intervalTimer.unref();
  }

  public stop(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  /**
   * Executa um ciclo completo de coleta, parsing e upsert idempotente pelo externalId.
   * Nunca propaga exceções: qualquer erro é registrado sem derrubar a API e mantendo os dados intactos.
   */
  public async syncNow(referenceDate: Date = new Date()): Promise<ScheduleSyncRunResult> {
    const attemptAt = new Date().toISOString();

    if (this.running) {
      return {
        ok: false,
        skipped: true,
        count: 0,
        syncedAt: attemptAt,
        error: 'Sincronização da agenda já está em execução.',
      };
    }

    this.running = true;
    this.lastAttemptAt = attemptAt;

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
        'User-Agent': 'CampusOps-ScheduleWorker/1.0',
      };
      if (this.config.cookie) {
        headers.Cookie = this.config.cookie;
      }

      const response = await fetch(this.config.sourceUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(
          `Resposta HTTP ${response.status} (${response.statusText}) de ${this.config.sourceUrl}`,
        );
      }

      const contentType = response.headers.get('content-type');
      const rawBody = await response.text();
      const parsedItems = parseCentroApoioPayload(rawBody, contentType, referenceDate);

      if (parsedItems.length === 0) {
        const syncedAt = new Date().toISOString();
        this.lastSuccessAt = syncedAt;
        this.lastError = null;
        this.lastSyncedCount = 0;

        this.logger.info(
          { sourceUrl: this.config.sourceUrl },
          'Sincronização concluída sem novos agendamentos detectados; dados existentes preservados.',
        );

        return {
          ok: true,
          count: 0,
          syncedAt,
          portalOffline: false,
          status: this.getStatus(),
        };
      }

      const rooms = await this.prisma.room.findMany({
        select: { id: true, code: true, name: true },
      });

      const externalIds = parsedItems.map((item) => item.externalId);
      const existingEvents = await this.prisma.scheduleEvent.findMany({
        where: { externalId: { in: externalIds } },
        select: {
          externalId: true,
          prepStatus: true,
          preparedById: true,
        },
      });
      const existingByExternalId = new Map(
        existingEvents
          .filter((ev): ev is typeof ev & { externalId: string } => ev.externalId !== null)
          .map((ev) => [ev.externalId, ev]),
      );

      let syncedCount = 0;
      for (const item of parsedItems) {
        const matchedKeywords = extractTiPrepKeywords(`${item.title} ${item.description}`);
        const requiresTiPrep = matchedKeywords.length > 0;
        const roomId = matchRoomFromRawName(item.roomNameRaw, rooms);

        const existing = existingByExternalId.get(item.externalId);
        // Preserva status caso algum técnico já tenha assumido ou concluído o preparo
        let prepStatus: PrepStatus;
        if (
          existing &&
          (existing.prepStatus === PrepStatus.ASSUMED || existing.prepStatus === PrepStatus.DONE)
        ) {
          prepStatus = existing.prepStatus;
        } else {
          prepStatus = requiresTiPrep ? PrepStatus.PENDING : PrepStatus.NONE;
        }

        await this.prisma.scheduleEvent.upsert({
          where: { externalId: item.externalId },
          update: {
            title: item.title,
            description: item.description,
            roomNameRaw: item.roomNameRaw,
            roomId,
            startsAt: item.startsAt,
            endsAt: item.endsAt,
            requiresTiPrep,
            matchedKeywords,
            prepStatus,
          },
          create: {
            externalId: item.externalId,
            title: item.title,
            description: item.description,
            source: item.source,
            roomNameRaw: item.roomNameRaw,
            roomId,
            startsAt: item.startsAt,
            endsAt: item.endsAt,
            requiresTiPrep,
            matchedKeywords,
            prepStatus,
          },
        });

        syncedCount += 1;
      }

      const syncedAt = new Date().toISOString();
      this.lastSuccessAt = syncedAt;
      this.lastError = null;
      this.lastSyncedCount = syncedCount;

      this.realtime.emitScheduleSynced(syncedCount, syncedAt);
      this.logger.info(
        { count: syncedCount, sourceUrl: this.config.sourceUrl },
        'Agenda sincronizada com sucesso via upsert idempotente.',
      );

      return {
        ok: true,
        count: syncedCount,
        syncedAt,
        portalOffline: false,
        status: this.getStatus(),
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erro desconhecido ao sincronizar agenda';
      this.lastError = message;

      this.logger.warn(
        { err: error, sourceUrl: this.config.sourceUrl },
        'Falha ao sincronizar agenda externa (centroapoio.com.br). API segue operando normalmente e dados locais foram preservados.',
      );

      return {
        ok: false,
        count: 0,
        syncedAt: new Date().toISOString(),
        error: message,
        portalOffline: true,
        status: this.getStatus(),
      };
    } finally {
      this.running = false;
    }
  }
}
