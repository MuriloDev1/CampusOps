import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import type { FloorWithRoomsDTO, ScheduleEventDTO } from '@campusops/shared';

interface ScheduleTimelineProps {
  floors: FloorWithRoomsDTO[];
  schedules: ScheduleEventDTO[];
  busyAction: string | null;
  onAssumeSchedule: (scheduleId: string) => void;
  onCompleteSchedule: (scheduleId: string) => void;
  onSyncSchedules: () => void;
  onFocusRoom: (roomId: string, floorId: string) => void;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ScheduleTimeline({
  floors,
  schedules,
  busyAction,
  onAssumeSchedule,
  onCompleteSchedule,
  onSyncSchedules,
  onFocusRoom,
}: ScheduleTimelineProps) {
  const [floorFilter, setFloorFilter] = useState<number | 'ALL'>('ALL');
  const [onlyTiPrep, setOnlyTiPrep] = useState(false);

  const floorNumberById = useMemo(() => {
    const map = new Map<string, number>();
    for (const floor of floors) {
      map.set(floor.id, floor.number);
    }
    return map;
  }, [floors]);

  const filtered = useMemo(() => {
    return schedules.filter((ev) => {
      if (onlyTiPrep && !ev.requiresTiPrep) return false;
      if (floorFilter === 'ALL') return true;
      const evFloorNum = ev.room ? floorNumberById.get(ev.room.floorId) : undefined;
      return evFloorNum === floorFilter;
    });
  }, [schedules, floorFilter, onlyTiPrep, floorNumberById]);

  const pendingTiCount = schedules.filter((s) => s.prepStatus === 'PENDING').length;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-white">Agenda do dia</h3>
          <p className="text-xs text-slate-400">
            centroapoio.com.br
            {pendingTiCount > 0 && (
              <span className="font-mono-num text-warn"> · {pendingTiCount} preparo(s) TI</span>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={busyAction === 'schedule:sync'}
          onClick={onSyncSchedules}
          className="btn-hard inline-flex items-center gap-1.5 border-2 border-line bg-ink-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent hover:text-white disabled:opacity-60"
          title="Sincronizar agenda externa agora"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${busyAction === 'schedule:sync' ? 'animate-spin' : ''}`}
          />
          Sync
        </button>
      </div>

      {/* Filtros por andar e por demanda de TI */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFloorFilter('ALL')}
          className={`rounded-[3px] border-2 px-2.5 py-1 text-xs font-semibold transition ${
            floorFilter === 'ALL'
              ? 'border-accent bg-accent text-ink-950'
              : 'border-line bg-ink-800 text-slate-300 hover:border-slate-500'
          }`}
        >
          Todos
        </button>
        {floors.map((floor) => (
          <button
            key={floor.id}
            type="button"
            onClick={() => setFloorFilter(floor.number)}
            className={`font-mono-num rounded-[3px] border-2 px-2.5 py-1 text-xs font-semibold transition ${
              floorFilter === floor.number
                ? 'border-accent bg-accent text-ink-950'
                : 'border-line bg-ink-800 text-slate-300 hover:border-slate-500'
            }`}
          >
            {floor.number}º
          </button>
        ))}

        <button
          type="button"
          onClick={() => setOnlyTiPrep((prev) => !prev)}
          className={`ml-auto rounded-[3px] border-2 px-2.5 py-1 text-xs font-semibold transition ${
            onlyTiPrep
              ? 'border-warn bg-warn/15 text-warn'
              : 'border-line bg-ink-800 text-slate-300 hover:border-slate-500'
          }`}
        >
          Só TI
        </button>
      </div>

      {/* Lista cronológica */}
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
            const isPendingTi = ev.requiresTiPrep && ev.prepStatus === 'PENDING';
            const isAssumed = ev.prepStatus === 'ASSUMED';
            const isDone = ev.prepStatus === 'DONE';

            return (
              <article
                key={ev.id}
                className={`rounded-[3px] border-2 bg-ink-800 p-3.5 transition ${
                  isPendingTi
                    ? 'border-warn'
                    : isAssumed
                      ? 'border-onsite'
                      : 'border-line'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-slate-200">
                    {formatTime(ev.startsAt)}–{formatTime(ev.endsAt)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {ev.room ? (
                      <button
                        type="button"
                        onClick={() => onFocusRoom(ev.room!.id, ev.room!.floorId)}
                        className="font-mono-num inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-900 px-2 py-0.5 text-[11px] font-bold text-slate-100 transition hover:border-accent"
                      >
                        <MapPin className="h-3 w-3 text-accent" />
                        {ev.room.code}
                      </button>
                    ) : (
                      <span className="font-mono-num rounded-[3px] border border-line bg-ink-900 px-2 py-0.5 text-[11px] text-slate-400">
                        {ev.roomNameRaw}
                      </span>
                    )}

                    {ev.requiresTiPrep && (
                      <span
                        className={`rounded-[2px] px-2 py-0.5 text-[10px] font-bold ${
                          isPendingTi
                            ? 'bg-warn text-ink-950'
                            : isAssumed
                              ? 'bg-onsite/20 text-onsite'
                              : 'bg-ok/20 text-ok'
                        }`}
                      >
                        {isPendingTi
                          ? '◆ Preparo TI'
                          : isAssumed
                            ? '▲ Em preparo'
                            : '● Pronto'}
                      </span>
                    )}
                  </div>
                </div>

                <h4 className="mt-1.5 text-sm font-bold text-white">{ev.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{ev.description}</p>

                {ev.matchedKeywords.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {ev.matchedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="font-mono-num rounded-[2px] border border-warn/50 bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-warn"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}

                {ev.requiresTiPrep && (
                  <div className="mt-3">
                    {isPendingTi ? (
                      <button
                        type="button"
                        disabled={busyAction === `schedule:${ev.id}`}
                        onClick={() => onAssumeSchedule(ev.id)}
                        className="btn-hard inline-flex w-full items-center justify-center gap-1.5 border-2 border-accent bg-accent px-3 py-2 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Assumir preparo e ir à sala
                      </button>
                    ) : isAssumed ? (
                      <div className="flex items-center justify-between gap-2 rounded-[3px] border border-onsite/50 bg-ink-900 px-2.5 py-2">
                        <span className="text-xs text-onsite">
                          Assumido por{' '}
                          <strong>{ev.preparedBy?.name.split(' ')[0] ?? 'TI'}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onCompleteSchedule(ev.id)}
                          className="inline-flex items-center gap-1 rounded-[3px] border-2 border-ok bg-ink-800 px-2.5 py-1 text-xs font-semibold text-ok transition hover:bg-ok hover:text-ink-950"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Concluir
                        </button>
                      </div>
                    ) : isDone ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Preparo concluído
                        {ev.preparedBy ? ` por ${ev.preparedBy.name.split(' ')[0]}` : ''}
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
