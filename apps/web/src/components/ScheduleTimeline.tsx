import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Sparkles,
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
      {/* Cabeçalho + botão de sincronização manual */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">Agendamentos do Dia</h3>
          <p className="text-[11px] text-slate-400">
            centroapoio.com.br · {pendingTiCount} preparo(s) de TI pendente(s)
          </p>
        </div>

        <button
          type="button"
          disabled={busyAction === 'schedule:sync'}
          onClick={onSyncSchedules}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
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
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            floorFilter === 'ALL'
              ? 'bg-sky-600 text-white'
              : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          Todos
        </button>
        {floors.map((floor) => (
          <button
            key={floor.id}
            type="button"
            onClick={() => setFloorFilter(floor.number)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              floorFilter === floor.number
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {floor.number}º
          </button>
        ))}

        <button
          type="button"
          onClick={() => setOnlyTiPrep((prev) => !prev)}
          className={`ml-auto inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
            onlyTiPrep
              ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Só TI
        </button>
      </div>

      {/* Lista cronológica */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-5 text-center">
          <CalendarClock className="mx-auto mb-1.5 h-7 w-7 text-slate-600" />
          <p className="text-xs font-semibold text-slate-400">
            Nenhum agendamento encontrado para este filtro.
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
                className={`rounded-xl border p-3.5 transition ${
                  isPendingTi
                    ? 'border-amber-500/50 bg-amber-950/20 shadow-md shadow-amber-950/20'
                    : isAssumed
                      ? 'border-sky-500/35 bg-slate-950/80'
                      : 'border-slate-800/90 bg-slate-950/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-sky-300">
                    {formatTime(ev.startsAt)} – {formatTime(ev.endsAt)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {ev.room ? (
                      <button
                        type="button"
                        onClick={() => onFocusRoom(ev.room!.id, ev.room!.floorId)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
                      >
                        <MapPin className="h-3 w-3 text-sky-400" />
                        {ev.room.code}
                      </button>
                    ) : (
                      <span className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-400">
                        {ev.roomNameRaw}
                      </span>
                    )}

                    {ev.requiresTiPrep && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isPendingTi
                            ? 'bg-amber-500/25 text-amber-300'
                            : isAssumed
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {isPendingTi
                          ? 'Preparo TI'
                          : isAssumed
                            ? 'Em preparo'
                            : 'Pronto'}
                      </span>
                    )}
                  </div>
                </div>

                <h4 className="mt-1.5 text-xs font-bold text-white">{ev.title}</h4>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {ev.description}
                </p>

                {ev.matchedKeywords.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {ev.matchedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200"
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
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Assumir Preparo (e mover para a sala)
                      </button>
                    ) : isAssumed ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-sky-950/40 px-2.5 py-2">
                        <span className="text-[11px] text-sky-200">
                          Assumido por{' '}
                          <strong>{ev.preparedBy?.name.split(' ')[0] ?? 'Técnico'}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onCompleteSchedule(ev.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/30"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Concluir
                        </button>
                      </div>
                    ) : isDone ? (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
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
