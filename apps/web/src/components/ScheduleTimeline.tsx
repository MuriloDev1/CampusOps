import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  LayoutGrid,
  List,
  MapPin,
  Navigation,
  RefreshCw,
  Sparkles,
  User,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type {
  FloorWithRoomsDTO,
  ScheduleEventDTO,
  ScheduleSyncStatusDTO,
} from '@campusops/shared';
import { fetchSchedulesByDay } from '../lib/api.js';
import {
  formatScheduleTime,
  formatTiKeywordTag,
  getScheduleCategory,
  getScheduleResourceTag,
  getScheduleTimingMeta,
  parseScheduleMetaFields,
} from '../lib/scheduleMeta.js';

type ScheduleFilterTab = 'TI' | 'PENDING' | 'ALL';
type FloorFilterMode = 'ALL' | 'MAP' | number;
type DaySelection = 'today' | 'tomorrow';
type ViewMode = 'time' | 'room';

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

const DEFAULT_PORTAL_URL = 'http://centroapoio.com.br';
const LONG_DURATION_MS = 6 * 3_600_000;
const STALE_SYNC_MS = 15 * 60_000;

function formatRelativeStart(minutesUntilStart: number): string {
  if (minutesUntilStart <= 0) return 'agora';
  if (minutesUntilStart < 60) return `em ${minutesUntilStart} min`;
  const h = Math.floor(minutesUntilStart / 60);
  const m = minutesUntilStart % 60;
  return m > 0 ? `em ${h}h${String(m).padStart(2, '0')}` : `em ${h}h`;
}

function formatSyncAge(timestampMs: number, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - timestampMs) / 60_000));
  if (diffMin < 1) return 'agora há pouco';
  if (diffMin < 60) return `há ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  return `há ${h}h`;
}

function stripRedundantRoomPrefix(title: string, roomCode: string | null): string {
  let clean = title.replace(/^Noturno\s*·\s*/i, '').trim();
  if (roomCode) {
    const escaped = roomCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`^${escaped}\\s*[-–—·:]\\s*`, 'i'), '').trim();
  }
  return clean || title;
}

function isLongDurationEvent(ev: ScheduleEventDTO): boolean {
  const startMs = new Date(ev.startsAt).getTime();
  const endMs = new Date(ev.endsAt).getTime();
  return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs - startMs >= LONG_DURATION_MS;
}

function hasOverlap(events: ScheduleEventDTO[]): Set<string> {
  const overlapping = new Set<string>();
  const sorted = [...events].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i]!;
    const currEnd = new Date(curr.endsAt).getTime();
    for (let j = i + 1; j < sorted.length; j++) {
      const next = sorted[j]!;
      const nextStart = new Date(next.startsAt).getTime();
      if (nextStart < currEnd) {
        overlapping.add(curr.id);
        overlapping.add(next.id);
      } else {
        break;
      }
    }
  }
  return overlapping;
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
  const [daySelection, setDaySelection] = useState<DaySelection>('today');
  const [tomorrowSchedules, setTomorrowSchedules] = useState<ScheduleEventDTO[]>([]);
  const [loadingTomorrow, setLoadingTomorrow] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('time');
  // Padrão inteligente: abre em "Requer TI"
  const [statusFilter, setStatusFilter] = useState<ScheduleFilterTab>('TI');
  const [floorFilter, setFloorFilter] = useState<FloorFilterMode>('ALL');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showPast, setShowPast] = useState(false);
  const [showLongDuration, setShowLongDuration] = useState(false);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  const didAutoPickDayRef = useRef(false);
  const didAutoScrollNowRef = useRef(false);
  const nowDividerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Se o horário atual já passou do último evento de Hoje (ou >= 22:30), abre automaticamente em Amanhã
  useEffect(() => {
    if (didAutoPickDayRef.current) return;
    const nowDate = new Date(nowMs);
    const afterWorkHours = nowDate.getHours() > 22 || (nowDate.getHours() === 22 && nowDate.getMinutes() >= 30);
    const allTodayEnded =
      schedules.length > 0 &&
      schedules.every((ev) => new Date(ev.endsAt).getTime() < nowMs);

    if (afterWorkHours || allTodayEnded) {
      didAutoPickDayRef.current = true;
      setDaySelection('tomorrow');
    } else if (schedules.length > 0) {
      didAutoPickDayRef.current = true;
    }
  }, [schedules, nowMs]);

  const loadTomorrow = useCallback(async () => {
    setLoadingTomorrow(true);
    try {
      const data = await fetchSchedulesByDay('tomorrow');
      setTomorrowSchedules(data);
    } catch {
      // mantém lista anterior em caso de falha transitória
    } finally {
      setLoadingTomorrow(false);
    }
  }, []);

  useEffect(() => {
    if (daySelection === 'tomorrow') {
      void loadTomorrow();
    }
  }, [daySelection, lastSyncedAt, loadTomorrow]);

  // Auto-scroll suave até a linha AGORA ao abrir a aba Hoje
  useEffect(() => {
    if (daySelection !== 'today' || viewMode !== 'time') return;
    if (didAutoScrollNowRef.current) return;
    if (nowDividerRef.current) {
      didAutoScrollNowRef.current = true;
      nowDividerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [daySelection, viewMode, schedules.length]);

  const activeSchedules = daySelection === 'today' ? schedules : tomorrowSchedules;

  const floorById = useMemo(() => {
    const map = new Map<string, FloorWithRoomsDTO>();
    for (const floor of floors) {
      map.set(floor.id, floor);
    }
    return map;
  }, [floors]);

  const effectiveFloorNumber = floorFilter === 'MAP' ? activeFloorNumber : floorFilter;

  const floorScopedSchedules = useMemo(() => {
    if (effectiveFloorNumber === 'ALL') return activeSchedules;
    return activeSchedules.filter((ev) => {
      const evFloorNum =
        ev.room?.floorNumber ?? (ev.room ? floorById.get(ev.room.floorId)?.number : undefined);
      return evFloorNum === effectiveFloorNumber;
    });
  }, [activeSchedules, effectiveFloorNumber, floorById]);

  const counts = useMemo(() => {
    let ti = 0;
    let pending = 0;
    for (const ev of floorScopedSchedules) {
      const category = getScheduleCategory(ev);
      if (category === 'TI_PREP') {
        ti += 1;
        if (ev.prepStatus === 'PENDING') pending += 1;
      }
    }
    return {
      all: floorScopedSchedules.length,
      ti,
      pending,
    };
  }, [floorScopedSchedules]);

  const filtered = useMemo(() => {
    return floorScopedSchedules
      .filter((ev) => {
        const category = getScheduleCategory(ev);
        if (statusFilter === 'TI') return category === 'TI_PREP';
        if (statusFilter === 'PENDING') return category === 'TI_PREP' && ev.prepStatus === 'PENDING';
        return true;
      })
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  }, [floorScopedSchedules, statusFilter]);

  // Separação para a linha do tempo: Longa duração (>=6h), Encerrados (Hoje) e Ativos/Próximos
  const timelineBuckets = useMemo(() => {
    const longDuration: ScheduleEventDTO[] = [];
    const past: ScheduleEventDTO[] = [];
    const currentAndUpcoming: ScheduleEventDTO[] = [];

    for (const ev of filtered) {
      if (isLongDurationEvent(ev)) {
        longDuration.push(ev);
        continue;
      }
      if (daySelection === 'today' && getScheduleTimingMeta(ev, nowMs).isPast) {
        past.push(ev);
        continue;
      }
      currentAndUpcoming.push(ev);
    }

    return { longDuration, past, currentAndUpcoming };
  }, [filtered, daySelection, nowMs]);

  const groupedByRoom = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        roomId: string | null;
        floorId: string | null;
        roomCode: string;
        floorName: string | null;
        floorNumber: number;
        events: ScheduleEventDTO[];
      }
    >();

    for (const ev of filtered) {
      const roomCode = ev.room?.code ?? ev.roomNameRaw;
      const key = ev.room?.id ?? `raw:${roomCode}`;
      const floorObj = ev.room ? floorById.get(ev.room.floorId) : undefined;
      const floorNumber = ev.room?.floorNumber ?? floorObj?.number ?? 99;
      const floorName = ev.room?.floorName ?? floorObj?.name ?? null;

      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          key,
          roomId: ev.room?.id ?? null,
          floorId: ev.room?.floorId ?? null,
          roomCode,
          floorName,
          floorNumber,
          events: [ev],
        });
      } else {
        existing.events.push(ev);
      }
    }

    return Array.from(groups.values()).sort(
      (a, b) => a.floorNumber - b.floorNumber || a.roomCode.localeCompare(b.roomCode),
    );
  }, [filtered, floorById]);

  const lastSyncReferenceMs = useMemo(() => {
    const raw = syncStatus?.lastSuccessAt ?? syncStatus?.lastSyncAt;
    if (raw) {
      const parsed = new Date(raw).getTime();
      if (Number.isFinite(parsed)) return parsed;
    }
    return lastSyncedAt;
  }, [syncStatus?.lastSuccessAt, syncStatus?.lastSyncAt, lastSyncedAt]);

  const isSyncStale = nowMs - lastSyncReferenceMs > STALE_SYNC_MS || Boolean(syncStatus?.portalOffline);
  const syncTooltip = `Sincronizado ${formatSyncAge(lastSyncReferenceMs, nowMs)} (${formatScheduleTime(lastSyncReferenceMs)}) · Clique para atualizar`;
  const portalUrl = syncStatus?.sourceUrl || DEFAULT_PORTAL_URL;
  const isSyncing = busyAction === 'schedule:sync' || Boolean(syncStatus?.running);

  const toggleExpanded = (id: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderCompactCard = (ev: ScheduleEventDTO, hideRoomChip = false) => {
    const category = getScheduleCategory(ev);
    const meta = parseScheduleMetaFields(ev);
    const resourceTag = getScheduleResourceTag(ev);
    const { isNow, isPast, minutesUntilStart } = getScheduleTimingMeta(ev, nowMs);

    const isTiPrep = category === 'TI_PREP';
    const isWellness = category === 'WELLNESS';
    const isPendingTi = isTiPrep && ev.prepStatus === 'PENDING';
    const isAssumed = isTiPrep && ev.prepStatus === 'ASSUMED';
    const isDone = isTiPrep && ev.prepStatus === 'DONE';

    const timeLabel =
      ev.timeRangeLabel ?? `${formatScheduleTime(ev.startsAt)}–${formatScheduleTime(ev.endsAt)}`;
    const roomCode = ev.room?.code ?? ev.roomNameRaw;
    const roomFloorShort = (() => {
      const num = ev.room?.floorNumber ?? (ev.room ? floorById.get(ev.room.floorId)?.number : undefined);
      if (num === undefined) return null;
      return num === 0 ? 'Térreo' : `${num}º`;
    })();

    const cleanTitle = stripRedundantRoomPrefix(ev.title, roomCode);
    const visibleTurma =
      meta.turma && meta.turma.trim().toLowerCase() !== cleanTitle.trim().toLowerCase()
        ? meta.turma
        : null;
    const uniqueTags = isTiPrep
      ? Array.from(new Set(ev.matchedKeywords.map(formatTiKeywordTag)))
      : [];
    const hasMeta = Boolean(visibleTurma || meta.solicitante || meta.responsavel || meta.extra || uniqueTags.length > 0);
    const isExpanded = Boolean(expandedCardIds[ev.id]);

    // Borda esquerda colorida por estado
    const leftBorderClass = isDone
      ? 'border-l-ok'
      : isAssumed || (daySelection === 'today' && isNow)
        ? 'border-l-onsite'
        : isPendingTi
          ? 'border-l-warn'
          : isWellness
            ? 'border-l-cyan-500'
            : 'border-l-line';

    const relativeHint =
      daySelection === 'today'
        ? isNow
          ? 'agora'
          : isPast
            ? 'encerrado'
            : formatRelativeStart(minutesUntilStart)
        : null;

    return (
      <article
        key={ev.id}
        onClick={() => {
          if (ev.room) {
            onFocusRoom(ev.room.id, ev.room.floorId);
          } else if (hasMeta) {
            toggleExpanded(ev.id);
          }
        }}
        className={`min-w-0 overflow-hidden rounded-[3px] border border-line border-l-4 ${leftBorderClass} bg-ink-800 px-2.5 py-2 transition ${
          ev.room ? 'cursor-pointer hover:border-accent/70 hover:bg-ink-800/90' : ''
        } ${isPast && daySelection === 'today' ? 'opacity-70' : ''}`}
      >
        {/* Linha 1: Horário · tempo relativo | Chip clicável da sala */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono-num text-[11px] font-bold text-white">{timeLabel}</span>
            {relativeHint && (
              <span
                className={`font-mono-num text-[10px] font-semibold ${
                  isNow
                    ? 'text-onsite'
                    : isPendingTi && minutesUntilStart <= 60 && !isPast
                      ? 'text-warn'
                      : 'text-slate-400'
                }`}
              >
                · {relativeHint}
              </span>
            )}
          </div>

          {!hideRoomChip && (
            ev.room ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFocusRoom(ev.room!.id, ev.room!.floorId);
                }}
                className="font-mono-num inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-accent/50 bg-ink-950 px-1.5 py-0.5 text-[10px] font-bold text-white transition hover:border-accent hover:text-accent"
                title={`Focar ${ev.room.code} no mapa`}
              >
                <MapPin className="h-2.5 w-2.5 text-accent" />
                <span>{ev.room.code}</span>
                {roomFloorShort && (
                  <span className="font-sans font-medium text-slate-400">· {roomFloorShort}</span>
                )}
              </button>
            ) : (
              <span className="font-mono-num shrink-0 rounded-[2px] border border-line bg-ink-950 px-1.5 py-0.5 text-[10px] text-slate-400">
                {resourceTag !== 'Sala' ? `${resourceTag} · ` : ''}
                {ev.roomNameRaw}
              </span>
            )
          )}
        </div>

        {/* Linha 2: Título/Evento + Badge TI / Bem-Estar + Expandir metadados */}
        <div className="mt-1 flex min-w-0 items-start justify-between gap-2">
          <p
            className="min-w-0 flex-1 line-clamp-2 break-words [overflow-wrap:anywhere] text-xs font-bold leading-snug text-white"
            title={cleanTitle}
          >
            {cleanTitle}
          </p>

          <div className="flex shrink-0 items-center gap-1">
            {isTiPrep && (
              <span
                className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold ${
                  isDone
                    ? 'bg-ok/20 text-ok'
                    : isAssumed
                      ? 'bg-onsite/20 text-onsite'
                      : 'bg-warn text-ink-950'
                }`}
              >
                {isDone ? '✓ TI' : isAssumed ? '▲ TI' : 'TI'}
              </span>
            )}
            {isWellness && (
              <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-cyan-500/40 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                <Sparkles className="h-2.5 w-2.5" />
                Bem-Estar
              </span>
            )}
            {hasMeta && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpanded(ev.id);
                }}
                className="rounded-[2px] border border-line bg-ink-900 p-0.5 text-slate-400 transition hover:border-slate-500 hover:text-white"
                title={isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
              >
                {isExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Resumo discreto (1 linha) quando recolhido */}
        {!isExpanded && (meta.solicitante || visibleTurma || meta.responsavel) && (
          <p
            className="mt-0.5 truncate text-[10px] text-slate-400"
            title={[visibleTurma, meta.solicitante, meta.responsavel].filter(Boolean).join(' · ')}
          >
            {[visibleTurma, meta.solicitante, meta.responsavel].filter(Boolean).join(' · ')}
          </p>
        )}

        {/* Metadados expandidos ao clicar */}
        {isExpanded && hasMeta && (
          <div className="mt-1.5 min-w-0 space-y-1.5 border-t border-line/70 pt-1.5 text-[11px]">
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              {visibleTurma && (
                <span
                  className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-200"
                  title={visibleTurma}
                >
                  <GraduationCap className="h-3 w-3 shrink-0 text-accent" />
                  <span className="truncate">{visibleTurma}</span>
                </span>
              )}
              {meta.solicitante && (
                <span
                  className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-300"
                  title={meta.solicitante}
                >
                  <User className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate">{meta.solicitante}</span>
                </span>
              )}
              {meta.responsavel && (
                <span
                  className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-400"
                  title={meta.responsavel}
                >
                  <Building2 className="h-3 w-3 shrink-0 text-slate-500" />
                  <span className="truncate">{meta.responsavel}</span>
                </span>
              )}
            </div>
            {meta.extra && (
              <p className="break-words [overflow-wrap:anywhere] text-[11px] leading-snug text-slate-400">
                {meta.extra}
              </p>
            )}
            {uniqueTags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {uniqueTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[2px] border border-warn/40 bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-warn"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Ação rápida de preparo TI (apenas para itens que exigem TI) */}
        {isTiPrep && (isPendingTi || isAssumed) && (
          <div
            className="mt-2 flex items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {isPendingTi ? (
              <>
                <button
                  type="button"
                  disabled={busyAction === `schedule:${ev.id}`}
                  onClick={() => onAssumeSchedule(ev.id, false)}
                  className="btn-hard inline-flex flex-1 items-center justify-center gap-1 border-2 border-accent bg-accent px-2 py-1 text-[11px] font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                >
                  <Wrench className="h-3 w-3" />
                  Assumir Preparo
                </button>
                {ev.room && (
                  <button
                    type="button"
                    disabled={busyAction === `schedule:${ev.id}`}
                    onClick={() => onAssumeSchedule(ev.id, true)}
                    className="btn-hard inline-flex items-center justify-center gap-1 border-2 border-line bg-ink-900 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-accent hover:text-white disabled:opacity-60"
                    title="Assumir o preparo e mover meu avatar para esta sala"
                  >
                    <Navigation className="h-3 w-3 text-accent" />
                    E ir
                  </button>
                )}
              </>
            ) : (
              <div className="flex w-full items-center justify-between gap-2 rounded-[2px] border border-onsite/40 bg-ink-900 px-2 py-1">
                <span className="truncate text-[11px] text-onsite">
                  Em preparo · <strong>{ev.preparedBy?.name.split(' ')[0] ?? 'TI'}</strong>
                </span>
                <button
                  type="button"
                  disabled={busyAction === `schedule:${ev.id}`}
                  onClick={() => onCompleteSchedule(ev.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-ok bg-ink-800 px-2 py-0.5 text-[11px] font-bold text-ok transition hover:bg-ok hover:text-ink-950 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Pronto
                </button>
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  // Grade visual de horários por sala para desktop (07h às 23h)
  const GRID_START_HOUR = 7;
  const GRID_END_HOUR = 23;
  const GRID_SPAN_MINUTES = (GRID_END_HOUR - GRID_START_HOUR) * 60;
  const GRID_HOURS = [7, 9, 11, 13, 15, 17, 19, 21];

  const renderDesktopRoomGrid = () => {
    const nowDate = new Date(nowMs);
    const nowMinutesFromStart =
      (nowDate.getHours() - GRID_START_HOUR) * 60 + nowDate.getMinutes();
    const nowPercent =
      daySelection === 'today' &&
      nowMinutesFromStart >= 0 &&
      nowMinutesFromStart <= GRID_SPAN_MINUTES
        ? (nowMinutesFromStart / GRID_SPAN_MINUTES) * 100
        : null;

    return (
      <div className="hidden space-y-2 lg:block">
        {/* Cabeçalho das faixas de hora */}
        <div className="grid grid-cols-[92px_1fr] items-center gap-2 border-b border-line pb-1 text-[10px] font-bold text-slate-400">
          <span>SALA</span>
          <div className="relative h-4">
            {GRID_HOURS.map((h) => {
              const pct = (((h - GRID_START_HOUR) * 60) / GRID_SPAN_MINUTES) * 100;
              return (
                <span
                  key={h}
                  className="font-mono-num absolute -translate-x-1/2"
                  style={{ left: `${pct}%` }}
                >
                  {String(h).padStart(2, '0')}h
                </span>
              );
            })}
          </div>
        </div>

        {/* Linhas por sala */}
        <div className="space-y-1.5">
          {groupedByRoom.map((group) => {
            const overlaps = hasOverlap(group.events);
            return (
              <div
                key={group.key}
                className="grid grid-cols-[92px_1fr] items-center gap-2 rounded-[3px] border border-line bg-ink-950 px-2 py-1.5"
              >
                <div className="min-w-0">
                  {group.roomId && group.floorId ? (
                    <button
                      type="button"
                      onClick={() => onFocusRoom(group.roomId!, group.floorId!)}
                      className="font-mono-num flex items-center gap-1 truncate text-[11px] font-bold text-white transition hover:text-accent"
                      title={`${group.roomCode}${group.floorName ? ` · ${group.floorName}` : ''}`}
                    >
                      <MapPin className="h-3 w-3 shrink-0 text-accent" />
                      <span className="truncate">{group.roomCode}</span>
                    </button>
                  ) : (
                    <span className="font-mono-num block truncate text-[11px] font-bold text-slate-300">
                      {group.roomCode}
                    </span>
                  )}
                  <div className="flex items-center gap-1 text-[10px] text-slate-500">
                    <span>{group.events.length} res.</span>
                    {overlaps.size > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 font-bold text-alert"
                        title="Conflito de horário detectado nesta sala"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Conflito
                      </span>
                    )}
                  </div>
                </div>

                {/* Faixa de timeline 07h–23h */}
                <div className="relative h-9 overflow-hidden rounded-[2px] border border-line/60 bg-ink-900">
                  {GRID_HOURS.map((h) => {
                    const pct = (((h - GRID_START_HOUR) * 60) / GRID_SPAN_MINUTES) * 100;
                    return (
                      <div
                        key={h}
                        className="pointer-events-none absolute inset-y-0 w-px bg-line/40"
                        style={{ left: `${pct}%` }}
                      />
                    );
                  })}

                  {nowPercent !== null && (
                    <div
                      className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-accent"
                      style={{ left: `${nowPercent}%` }}
                    />
                  )}

                  {group.events.map((ev, idx) => {
                    const s = new Date(ev.startsAt);
                    const e = new Date(ev.endsAt);
                    const startMin = Math.max(
                      0,
                      (s.getHours() - GRID_START_HOUR) * 60 + s.getMinutes(),
                    );
                    const endMin = Math.min(
                      GRID_SPAN_MINUTES,
                      (e.getHours() - GRID_START_HOUR) * 60 + e.getMinutes(),
                    );
                    const leftPct = (startMin / GRID_SPAN_MINUTES) * 100;
                    const widthPct = Math.max(4, ((endMin - startMin) / GRID_SPAN_MINUTES) * 100);
                    const cat = getScheduleCategory(ev);
                    const isConflict = overlaps.has(ev.id);
                    const barClass = isConflict
                      ? 'border-alert bg-alert/30 text-white'
                      : cat === 'TI_PREP'
                        ? ev.prepStatus === 'DONE'
                          ? 'border-ok bg-ok/25 text-ok'
                          : ev.prepStatus === 'ASSUMED'
                            ? 'border-onsite bg-onsite/25 text-onsite'
                            : 'border-warn bg-warn/25 text-warn'
                        : cat === 'WELLNESS'
                          ? 'border-cyan-500/60 bg-cyan-950/70 text-cyan-200'
                          : 'border-slate-500 bg-ink-800 text-slate-200';

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          if (ev.room) onFocusRoom(ev.room.id, ev.room.floorId);
                        }}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          top: isConflict && idx % 2 === 1 ? '18px' : '2px',
                          height: isConflict ? '15px' : '30px',
                        }}
                        className={`absolute z-10 overflow-hidden rounded-[2px] border px-1 text-left text-[9px] font-bold leading-tight transition hover:brightness-125 ${barClass}`}
                        title={`${formatScheduleTime(ev.startsAt)}–${formatScheduleTime(ev.endsAt)} · ${stripRedundantRoomPrefix(ev.title, group.roomCode)}${isConflict ? ' (CONFLITO)' : ''}`}
                      >
                        <span className="block truncate">
                          {stripRedundantRoomPrefix(ev.title, group.roomCode)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto pr-1">
      {/* Cabeçalho Compacto Sticky em 2 Linhas */}
      <div className="sticky top-0 z-20 mb-2 space-y-1.5 border-b-2 border-line bg-ink-900 pb-2">
        {/* Linha 1: Hoje | Amanhã + Horário | Sala + Sync compacto */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="inline-flex rounded-[3px] border-2 border-line bg-ink-950 p-0.5">
            <button
              type="button"
              onClick={() => setDaySelection('today')}
              className={`rounded-[2px] px-2 py-0.5 text-[11px] font-bold transition ${
                daySelection === 'today'
                  ? 'bg-accent text-ink-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => setDaySelection('tomorrow')}
              className={`rounded-[2px] px-2 py-0.5 text-[11px] font-bold transition ${
                daySelection === 'tomorrow'
                  ? 'bg-accent text-ink-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Amanhã
            </button>
          </div>

          <div className="flex items-center gap-1">
            <div className="inline-flex rounded-[3px] border-2 border-line bg-ink-950 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('time')}
                className={`inline-flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold transition ${
                  viewMode === 'time'
                    ? 'bg-ink-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Visualização por horário"
              >
                <List className="h-3 w-3" />
                <span>Horário</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('room')}
                className={`inline-flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold transition ${
                  viewMode === 'room'
                    ? 'bg-ink-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Visualização por sala"
              >
                <LayoutGrid className="h-3 w-3" />
                <span>Sala</span>
              </button>
            </div>

            <a
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border-2 border-line bg-ink-950 text-slate-400 transition hover:border-accent hover:text-accent"
              title="Abrir portal original (centroapoio.com.br)"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncSchedules}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-[3px] border-2 bg-ink-950 transition disabled:opacity-60 ${
                isSyncStale
                  ? 'border-warn text-warn hover:bg-warn/10'
                  : 'border-line text-slate-300 hover:border-accent hover:text-accent'
              }`}
              title={syncTooltip}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-accent' : ''}`} />
            </button>
          </div>
        </div>

        {/* Linha 2: Chips Requer TI | Pendentes | Todos + Dropdown compacto de Andar */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { key: 'TI', label: 'Requer TI', count: counts.ti, tone: 'warn' },
                { key: 'PENDING', label: 'Pendentes', count: counts.pending, tone: 'warn' },
                { key: 'ALL', label: 'Todos', count: counts.all, tone: 'accent' },
              ] as const
            ).map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={`inline-flex items-center gap-1 rounded-[3px] border-2 px-2 py-0.5 text-[11px] font-bold transition ${
                    active
                      ? pill.tone === 'warn'
                        ? 'border-warn bg-warn text-ink-950'
                        : 'border-accent bg-accent text-ink-950'
                      : 'border-line bg-ink-950 text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`font-mono-num rounded-[2px] px-1 text-[10px] ${
                      active ? 'bg-ink-950/20 text-ink-950' : 'bg-ink-800 text-slate-300'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filtrar agenda por andar"
            value={String(floorFilter)}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'ALL' || val === 'MAP') {
                setFloorFilter(val);
              } else {
                setFloorFilter(Number(val));
              }
            }}
            className="font-mono-num h-7 max-w-[116px] shrink-0 rounded-[3px] border-2 border-line bg-ink-950 px-1.5 text-[11px] font-bold text-slate-200 focus:border-accent focus:outline-none"
          >
            <option value="ALL">Andar: Todos</option>
            <option value="MAP">
              Mapa ({activeFloorNumber === 0 ? 'Térreo' : `${activeFloorNumber}º`})
            </option>
            {floors.map((floor) => (
              <option key={floor.id} value={String(floor.number)}>
                {floor.number === 0 ? 'Térreo' : `${floor.number}º Andar`}
              </option>
            ))}
          </select>
        </div>

        {/* Aviso se o portal externo estiver offline */}
        {syncStatus?.portalOffline && (
          <div className="flex items-center gap-1.5 rounded-[2px] border border-warn/60 bg-warn/10 px-2 py-1 text-[10px] font-semibold text-warn">
            <WifiOff className="h-3 w-3 shrink-0" />
            <span>Portal offline — exibindo agenda local preservada.</span>
          </div>
        )}
      </div>

      {/* Conteúdo principal */}
      {daySelection === 'tomorrow' && loadingTomorrow && tomorrowSchedules.length === 0 ? (
        <div className="panel-inset p-5 text-center">
          <RefreshCw className="mx-auto mb-1.5 h-5 w-5 animate-spin text-accent" />
          <p className="text-xs font-semibold text-slate-400">Carregando agenda de amanhã…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel-inset p-5 text-center">
          <CalendarClock className="mx-auto mb-1.5 h-6 w-6 text-slate-500" />
          <p className="text-xs font-semibold text-slate-400">
            Nenhum agendamento para este filtro.
          </p>
          {statusFilter !== 'ALL' && counts.all > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="mt-2 rounded-[3px] border border-accent/60 bg-ink-900 px-2.5 py-1 text-[11px] font-bold text-accent hover:bg-accent hover:text-ink-950"
            >
              Ver todos ({counts.all})
            </button>
          )}
        </div>
      ) : viewMode === 'time' ? (
        <div className="space-y-2 pb-2">
          {/* Acordeão recolhido: Longa duração / Dia todo (>= 6h) */}
          {timelineBuckets.longDuration.length > 0 && (
            <div className="rounded-[3px] border border-line bg-ink-950">
              <button
                type="button"
                onClick={() => setShowLongDuration((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 transition hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showLongDuration ? (
                    <ChevronDown className="h-3.5 w-3.5 text-accent" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  Longa duração / Dia todo
                </span>
                <span className="font-mono-num rounded-[2px] bg-ink-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                  {timelineBuckets.longDuration.length}
                </span>
              </button>
              {showLongDuration && (
                <div className="space-y-1.5 border-t border-line p-2">
                  {timelineBuckets.longDuration.map((ev) => renderCompactCard(ev, false))}
                </div>
              )}
            </div>
          )}

          {/* Acordeão recolhido: Ver encerrados (N) — apenas Hoje */}
          {daySelection === 'today' && timelineBuckets.past.length > 0 && (
            <div className="rounded-[3px] border border-line bg-ink-950">
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-bold text-slate-400 transition hover:text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showPast ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  Ver encerrados ({timelineBuckets.past.length})
                </span>
                <Clock className="h-3 w-3 text-slate-500" />
              </button>
              {showPast && (
                <div className="space-y-1.5 border-t border-line p-2">
                  {timelineBuckets.past.map((ev) => renderCompactCard(ev, false))}
                </div>
              )}
            </div>
          )}

          {/* Linha fixa AGORA · HH:MM na aba Hoje */}
          {daySelection === 'today' && (
            <div
              ref={nowDividerRef}
              className="flex items-center gap-2 py-1"
              aria-label={`Agora ${formatScheduleTime(nowMs)}`}
            >
              <span className="font-mono-num inline-flex items-center gap-1.5 rounded-[2px] bg-accent px-2 py-0.5 text-[10px] font-bold text-ink-950">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-950" />
                AGORA · {formatScheduleTime(nowMs)}
              </span>
              <span className="h-0.5 flex-1 bg-accent/60" />
            </div>
          )}

          {/* Eventos ativos e próximos */}
          {timelineBuckets.currentAndUpcoming.length > 0 ? (
            <div className="space-y-2">
              {timelineBuckets.currentAndUpcoming.map((ev) => renderCompactCard(ev, false))}
            </div>
          ) : (
            <div className="rounded-[3px] border border-line bg-ink-950 px-3 py-3 text-center text-xs text-slate-400">
              {daySelection === 'today'
                ? 'Sem mais eventos pontuais hoje.'
                : 'Nenhum evento pontual listado.'}
            </div>
          )}
        </div>
      ) : (
        /* Visão Por Sala: Grade visual no desktop + agrupamento limpo no mobile */
        <div className="pb-2">
          {renderDesktopRoomGrid()}

          <div className="space-y-2.5 lg:hidden">
            {groupedByRoom.map((group) => {
              const overlaps = hasOverlap(group.events);
              return (
                <section
                  key={group.key}
                  className="rounded-[4px] border-2 border-line bg-ink-950 p-2"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-line pb-1.5">
                    {group.roomId && group.floorId ? (
                      <button
                        type="button"
                        onClick={() => onFocusRoom(group.roomId!, group.floorId!)}
                        className="inline-flex items-center gap-1.5 text-left transition hover:text-accent"
                      >
                        <MapPin className="h-3.5 w-3.5 text-accent" />
                        <span className="font-mono-num text-xs font-bold text-white">
                          {group.roomCode}
                        </span>
                        {group.floorName && (
                          <span className="text-[11px] text-slate-400">· {group.floorName}</span>
                        )}
                      </button>
                    ) : (
                      <span className="font-mono-num text-xs font-bold text-slate-200">
                        {group.roomCode}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      {overlaps.size > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-alert px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Conflito
                        </span>
                      )}
                      <span className="font-mono-num rounded-[2px] bg-ink-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                        {group.events.length}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {group.events.map((ev) => renderCompactCard(ev, true))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
