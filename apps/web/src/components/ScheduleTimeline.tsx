import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type {
  FloorWithRoomsDTO,
  ScheduleEventDTO,
  ScheduleSyncStatusDTO,
} from '@campusops/shared';

type ScheduleFilterTab = 'ALL' | 'TI' | 'PENDING' | 'DONE';
type FloorFilterMode = 'ALL' | 'MAP' | number;

interface ScheduleTimelineProps {
  floors: FloorWithRoomsDTO[];
  activeFloorNumber: number;
  schedules: ScheduleEventDTO[];
  syncStatus: ScheduleSyncStatusDTO | null;
  lastSyncedAt: number;
  busyAction: string | null;
  onAssumeSchedule: (scheduleId: string, moveTechnician: boolean) => void;
  onCompleteSchedule: (scheduleId: string) => void;
  onSyncSchedules: () => void;
  onFocusRoom: (roomId: string, floorId: string) => void;
}

const DEFAULT_PORTAL_URL = 'https://centroapoio.com.br';

function formatTime(iso: string | number): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTiKeywordTag(keyword: string): string {
  const norm = keyword
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (norm === 'lab' || norm.includes('laboratorio')) return 'Lab PC';
  if (norm.includes('projetor') || norm.includes('datashow')) return 'Projetor';
  if (norm.includes('audio') || norm.includes('som') || norm.includes('microfone') || norm.includes('caixa')) {
    return 'Áudio';
  }
  if (norm.includes('estudio') || norm.includes('video') || norm.includes('camera')) return 'Estúdio';
  if (norm.includes('lotacao')) return 'Lotação';
  if (norm.includes('notebook') || norm.includes('computador') || norm === 'pc') return 'PC / Notebook';
  if (norm.includes('hdmi') || norm.includes('vga') || norm.includes('cabo') || norm.includes('adaptador')) {
    return 'HDMI / Cabos';
  }
  if (norm.includes('zoom') || norm.includes('meet') || norm.includes('teams') || norm.includes('transmissao')) {
    return 'Transmissão';
  }
  if (norm.includes('tv')) return 'TV';
  if (norm.includes('software') || norm.includes('instal')) return 'Software';

  return keyword.charAt(0).toUpperCase() + keyword.slice(1);
}

function getScheduleTimingMeta(ev: ScheduleEventDTO, nowMs: number): {
  isNow: boolean;
  isUpcoming60: boolean;
  minutesUntilStart: number;
  isPast: boolean;
} {
  const startMs = new Date(ev.startsAt).getTime();
  const endMs = new Date(ev.endsAt).getTime();
  const isNow = nowMs >= startMs && nowMs <= endMs;
  const isPast = nowMs > endMs;
  const minutesUntilStart = Math.max(0, Math.ceil((startMs - nowMs) / 60_000));
  const isUpcoming60 = !isNow && !isPast && startMs > nowMs && startMs - nowMs <= 60 * 60_000;

  return { isNow, isUpcoming60, minutesUntilStart, isPast };
}

export function ScheduleTimeline({
  floors,
  activeFloorNumber,
  schedules,
  syncStatus,
  lastSyncedAt,
  busyAction,
  onAssumeSchedule,
  onCompleteSchedule,
  onSyncSchedules,
  onFocusRoom,
}: ScheduleTimelineProps) {
  const [statusFilter, setStatusFilter] = useState<ScheduleFilterTab>('ALL');
  const [floorFilter, setFloorFilter] = useState<FloorFilterMode>('ALL');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const floorById = useMemo(() => {
    const map = new Map<string, FloorWithRoomsDTO>();
    for (const floor of floors) {
      map.set(floor.id, floor);
    }
    return map;
  }, [floors]);

  const effectiveFloorNumber = floorFilter === 'MAP' ? activeFloorNumber : floorFilter;

  const floorScopedSchedules = useMemo(() => {
    if (effectiveFloorNumber === 'ALL') return schedules;
    return schedules.filter((ev) => {
      const evFloorNum =
        ev.room?.floorNumber ?? (ev.room ? floorById.get(ev.room.floorId)?.number : undefined);
      return evFloorNum === effectiveFloorNumber;
    });
  }, [schedules, effectiveFloorNumber, floorById]);

  const counts = useMemo(() => {
    let ti = 0;
    let pending = 0;
    let done = 0;
    for (const ev of floorScopedSchedules) {
      if (ev.requiresTiPrep) ti += 1;
      if (ev.prepStatus === 'PENDING') pending += 1;
      if (ev.prepStatus === 'DONE') done += 1;
    }
    return {
      all: floorScopedSchedules.length,
      ti,
      pending,
      done,
    };
  }, [floorScopedSchedules]);

  const filtered = useMemo(() => {
    return floorScopedSchedules.filter((ev) => {
      if (statusFilter === 'TI') return ev.requiresTiPrep;
      if (statusFilter === 'PENDING') return ev.prepStatus === 'PENDING';
      if (statusFilter === 'DONE') return ev.prepStatus === 'DONE';
      return true;
    });
  }, [floorScopedSchedules, statusFilter]);

  const updatedTimeLabel = formatTime(
    syncStatus?.lastSyncAt ?? syncStatus?.lastSuccessAt ?? lastSyncedAt,
  );
  const portalUrl = syncStatus?.sourceUrl || DEFAULT_PORTAL_URL;
  const isSyncing = busyAction === 'schedule:sync' || Boolean(syncStatus?.running);

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto pr-1">
      {/* Cabeçalho + Ações de Sincronização e Link para Portal Original */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-sm font-bold text-white">Agenda Operacional</h3>
            <span className="font-mono-num text-[10px] text-slate-400">
              Atualizado às {updatedTimeLabel}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
            <a
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-400 underline decoration-slate-600 underline-offset-2 transition hover:text-accent hover:decoration-accent"
              title="Abrir portal original em nova aba"
            >
              <span>Portal Original</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            {syncStatus && syncStatus.lastSyncedCount > 0 && (
              <span className="font-mono-num text-[10px] text-slate-500">
                · {syncStatus.lastSyncedCount} importado(s)
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={onSyncSchedules}
          className="btn-hard inline-flex shrink-0 items-center gap-1.5 border-2 border-line bg-ink-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent hover:text-white disabled:opacity-60"
          title="Sincronizar agenda externa agora"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-accent' : ''}`} />
          Sincronizar
        </button>
      </div>

      {/* Aviso claro se o portal externo estiver offline */}
      {syncStatus?.portalOffline && (
        <div className="flex items-start gap-2 rounded-[3px] border border-warn/60 bg-warn/10 px-2.5 py-2 text-[11px] text-warn">
          <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0 leading-snug">
            <span className="font-bold">Portal externo offline</span> — exibindo agenda local
            preservada.
          </div>
        </div>
      )}

      {/* Filtros em pílula: Todos | Requer TI | Pendentes | Concluídos */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: 'ALL', label: 'Todos', count: counts.all, tone: 'accent' },
            { key: 'TI', label: 'Requer TI', count: counts.ti, tone: 'warn' },
            { key: 'PENDING', label: 'Pendentes', count: counts.pending, tone: 'warn' },
            { key: 'DONE', label: 'Concluídos', count: counts.done, tone: 'ok' },
          ] as const
        ).map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`inline-flex items-center gap-1.5 rounded-[3px] border-2 px-2 py-1 text-[11px] font-bold transition ${
                active
                  ? pill.tone === 'warn'
                    ? 'border-warn bg-warn text-ink-950'
                    : pill.tone === 'ok'
                      ? 'border-ok bg-ok text-ink-950'
                      : 'border-accent bg-accent text-ink-950'
                  : 'border-line bg-ink-800 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <span>{pill.label}</span>
              <span
                className={`font-mono-num rounded-[2px] px-1 text-[10px] ${
                  active ? 'bg-ink-950/20 text-ink-950' : 'bg-ink-950 text-slate-300'
                }`}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filtro rápido por Andar (inclui opção seguindo o andar do mapa) */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setFloorFilter('ALL')}
          className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition ${
            floorFilter === 'ALL'
              ? 'border-accent bg-ink-800 text-white'
              : 'border-line bg-ink-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
        >
          Todos andares
        </button>
        <button
          type="button"
          onClick={() => setFloorFilter('MAP')}
          className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition ${
            floorFilter === 'MAP'
              ? 'border-accent bg-ink-800 text-accent'
              : 'border-line bg-ink-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
          title="Acompanhar automaticamente o andar ativo no mapa"
        >
          <MapPin className="h-3 w-3" />
          Mapa ({activeFloorNumber === 0 ? 'Térreo' : `${activeFloorNumber}º`})
        </button>
        {floors.map((floor) => (
          <button
            key={floor.id}
            type="button"
            onClick={() => setFloorFilter(floor.number)}
            className={`font-mono-num rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition ${
              floorFilter === floor.number
                ? 'border-accent bg-ink-800 text-white'
                : 'border-line bg-ink-900 text-slate-400 hover:border-slate-500 hover:text-slate-200'
            }`}
          >
            {floor.number === 0 ? 'Térreo' : `${floor.number}º`}
          </button>
        ))}
      </div>

      {/* Lista cronológica de cards táticos */}
      {filtered.length === 0 ? (
        <div className="panel-inset p-5 text-center">
          <CalendarClock className="mx-auto mb-1.5 h-6 w-6 text-slate-500" />
          <p className="text-xs font-semibold text-slate-400">
            Nenhum agendamento para este filtro.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((ev) => {
            const { isNow, isUpcoming60, minutesUntilStart } = getScheduleTimingMeta(ev, nowMs);
            const isPendingTi = ev.requiresTiPrep && ev.prepStatus === 'PENDING';
            const isAssumed = ev.prepStatus === 'ASSUMED';
            const isDone = ev.prepStatus === 'DONE';
            const isUrgentSoon = isPendingTi && isUpcoming60;
            const timeLabel = ev.timeRangeLabel ?? `${formatTime(ev.startsAt)}–${formatTime(ev.endsAt)}`;
            const roomFloorName =
              ev.room?.floorName ?? (ev.room ? floorById.get(ev.room.floorId)?.name : undefined);

            const uniqueTags = Array.from(new Set(ev.matchedKeywords.map(formatTiKeywordTag)));

            const borderClass = isNow
              ? 'border-onsite'
              : isUrgentSoon
                ? 'border-warn'
                : isPendingTi
                  ? 'border-warn/70'
                  : isAssumed
                    ? 'border-onsite/70'
                    : isDone
                      ? 'border-ok/50'
                      : 'border-line';

            return (
              <article
                key={ev.id}
                className={`rounded-[3px] border-2 bg-ink-800 p-3 transition ${borderClass}`}
              >
                {/* Linha 1: Horário + Status temporal + Badge clicável da Sala */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-xs font-bold text-white">{timeLabel}</span>

                    {isNow && (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-onsite px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                        ● AGORA
                      </span>
                    )}

                    {!isNow && isUrgentSoon && (
                      <span className="font-mono-num inline-flex items-center gap-1 rounded-[2px] bg-warn px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                        ◆ Em {minutesUntilStart}m
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {ev.room ? (
                      <button
                        type="button"
                        onClick={() => onFocusRoom(ev.room!.id, ev.room!.floorId)}
                        className="font-mono-num inline-flex items-center gap-1 rounded-[3px] border border-accent/60 bg-ink-900 px-2 py-0.5 text-[11px] font-bold text-white transition hover:border-accent hover:bg-ink-950"
                        title={
                          roomFloorName
                            ? `Focar ${ev.room.code} (${roomFloorName}) no mapa`
                            : `Focar ${ev.room.code} no mapa`
                        }
                      >
                        <MapPin className="h-3 w-3 text-accent" />
                        <span>{ev.room.code}</span>
                        {roomFloorName && (
                          <span className="font-sans text-[10px] font-medium text-slate-400">
                            · {roomFloorName.replace(' Andar', '')}
                          </span>
                        )}
                      </button>
                    ) : (
                      <span className="font-mono-num rounded-[3px] border border-line bg-ink-900 px-2 py-0.5 text-[11px] text-slate-400">
                        {ev.roomNameRaw}
                      </span>
                    )}
                  </div>
                </div>

                {/* Linha 2: Título / Turma + Descrição */}
                <h4 className="mt-1.5 text-sm font-bold leading-snug text-white">{ev.title}</h4>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{ev.description}</p>

                {/* Linha 3: Tags de demandas de TI detectadas */}
                {uniqueTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {uniqueTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[2px] border border-warn/50 bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-warn"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Linha 4: Fluxo de ação em 1 clique */}
                {ev.requiresTiPrep && (
                  <div className="mt-2.5">
                    {isPendingTi ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onAssumeSchedule(ev.id, false)}
                          className="btn-hard inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-accent bg-accent px-2.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Assumir Preparo
                        </button>
                        {ev.room && (
                          <button
                            type="button"
                            disabled={busyAction === `schedule:${ev.id}`}
                            onClick={() => onAssumeSchedule(ev.id, true)}
                            className="btn-hard inline-flex items-center justify-center gap-1 border-2 border-line bg-ink-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent hover:text-white disabled:opacity-60"
                            title="Assumir o preparo e mover meu avatar para esta sala"
                          >
                            <Navigation className="h-3.5 w-3.5 text-accent" />
                            E ir
                          </button>
                        )}
                      </div>
                    ) : isAssumed ? (
                      <div className="flex items-center justify-between gap-2 rounded-[3px] border border-onsite/50 bg-ink-900 px-2.5 py-1.5">
                        <span className="text-xs text-onsite">
                          Em preparo ·{' '}
                          <strong>{ev.preparedBy?.name.split(' ')[0] ?? 'TI'}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onCompleteSchedule(ev.id)}
                          className="inline-flex items-center gap-1 rounded-[3px] border-2 border-ok bg-ink-800 px-2.5 py-1 text-xs font-bold text-ok transition hover:bg-ok hover:text-ink-950 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marcar Pronto
                        </button>
                      </div>
                    ) : isDone ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pronto
                        {ev.preparedBy ? ` · ${ev.preparedBy.name.split(' ')[0]}` : ''}
                      </div>
                    ) : null}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
