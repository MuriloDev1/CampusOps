import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  Radio,
  Users,
  WifiOff,
} from 'lucide-react';
import { STATUS_METADATA } from '@campusops/shared';
import type { useCampusOpsState } from '../hooks/useCampusOpsState.js';
import { IsometricFloorMap } from '../pixi/IsometricFloorMap.js';

const KIOSK_BG = '#1E242B';
const AUTO_ROTATE_INTERVAL_MS = 20_000;
const UPCOMING_WINDOW_MS = 2 * 60 * 60 * 1000; // Próximas 2 horas

interface KioskPageProps {
  ops: ReturnType<typeof useCampusOpsState>;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function KioskPage({ ops }: KioskPageProps) {
  const [now, setNow] = useState(() => new Date());

  // Relógio digital ao vivo (1s) para TV 1080p
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Rotação automática suave entre os andares para visibilidade completa na TV da parede
  const floorNumbers = useMemo(
    () => (ops.state?.floors ?? []).map((f) => f.number),
    [ops.state?.floors],
  );

  useEffect(() => {
    if (floorNumbers.length <= 1) return;
    const timer = window.setInterval(() => {
      ops.setActiveFloorNumber((current) => {
        const idx = floorNumbers.indexOf(current);
        const nextIdx = (idx + 1) % floorNumbers.length;
        return floorNumbers[nextIdx] ?? floorNumbers[0] ?? 1;
      });
    }, AUTO_ROTATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [floorNumbers, ops.setActiveFloorNumber]);

  // Próximos preparos das próximas 2 horas (incluindo eventos em andamento)
  const upcomingSchedules = useMemo(() => {
    const schedules = ops.state?.schedules ?? [];
    const nowMs = now.getTime();
    const horizonMs = nowMs + UPCOMING_WINDOW_MS;

    return schedules
      .filter((ev) => {
        const startMs = new Date(ev.startsAt).getTime();
        const endMs = new Date(ev.endsAt).getTime();
        return endMs >= nowMs && startMs <= horizonMs;
      })
      .sort((a, b) => {
        // Destaca demandas pendentes de TI primeiro, depois ordem cronológica
        const aPriority = a.requiresTiPrep && a.prepStatus === 'PENDING' ? 0 : 1;
        const bPriority = b.requiresTiPrep && b.prepStatus === 'PENDING' ? 0 : 1;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      });
  }, [ops.state?.schedules, now]);

  const floorNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const floor of ops.state?.floors ?? []) {
      map.set(floor.id, floor.name);
    }
    return map;
  }, [ops.state?.floors]);

  if (ops.loading && !ops.state) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center text-slate-200"
        style={{ backgroundColor: KIOSK_BG }}
      >
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-sky-400 border-t-transparent" />
          <p className="text-xl font-bold">Carregando Painel Kiosk CampusOps…</p>
        </div>
      </div>
    );
  }

  const state = ops.state;
  const isConnected = ops.connectionStatus === 'connected';

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden text-slate-100 select-none"
      style={{ backgroundColor: KIOSK_BG }}
    >
      {/* Cabeçalho TV 1080p (sem botões de edição) */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-700/60 bg-[#171C22] px-6 py-3.5">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 shadow-lg">
            <Radio className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                CampusOps
              </h1>
              <span className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest text-sky-300">
                ApoioLive · TV Kiosk
              </span>
            </div>
            <p className="text-xs font-medium text-slate-400">
              Visibilidade Operacional em Tempo Real — Setor de Apoio Técnico de TI
            </p>
          </div>
        </div>

        {/* Indicadores de andares (somente leitura) */}
        <div className="flex items-center gap-2.5">
          {(state?.floors ?? []).map((floor) => {
            const isActive = floor.number === ops.activeFloorNumber;
            const techCount = floor.rooms.reduce((sum, r) => sum + (r.users?.length ?? 0), 0);
            const alertCount = floor.rooms.reduce(
              (sum, r) => sum + (r.openHandoffsCount ?? 0),
              0,
            );
            return (
              <div
                key={floor.id}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-2 transition-all ${
                  isActive
                    ? 'border-sky-400/80 bg-sky-500/20 text-white shadow-lg shadow-sky-950/40'
                    : 'border-slate-700/60 bg-[#222932] text-slate-400'
                }`}
              >
                <Building2
                  className={`h-4 w-4 ${isActive ? 'text-sky-300' : 'text-slate-500'}`}
                />
                <span className="text-sm font-bold">{floor.name}</span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/70 px-2 py-0.5 text-xs font-bold text-blue-300">
                  <Users className="h-3.5 w-3.5" />
                  {techCount}
                </span>
                {alertCount > 0 && (
                  <span className="inline-flex animate-pulse items-center gap-1 rounded-md bg-red-500/25 px-2 py-0.5 text-xs font-bold text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {alertCount}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Relógio + status WebSocket */}
        <div className="flex items-center gap-4">
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              isConnected
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
            }`}
          >
            {isConnected ? (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
                Ao Vivo
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 animate-pulse" />
                Reconectando
              </>
            )}
          </div>

          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5 font-mono text-2xl font-extrabold leading-none text-white">
              <Clock className="h-5 w-5 text-sky-400" />
              {now.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
            <p className="mt-1 text-xs font-medium capitalize text-slate-400">
              {now.toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
              })}
            </p>
          </div>
        </div>
      </header>

      {/* Corpo 1080p: Esquerda (Mapa + Equipe) | Direita (Passagem de Turno + Próximas 2h) */}
      <main className="grid min-h-0 flex-1 grid-cols-12 gap-4 p-4">
        {/* Coluna Esquerda: Mapa Isométrico + Equipe em Operação */}
        <section className="col-span-7 flex min-h-0 flex-col gap-4">
          {/* Mapa Isométrico do Andar Ativo */}
          <div className="relative min-h-0 flex-1">
            <IsometricFloorMap
              floor={ops.activeFloor}
              handoffs={state?.handoffs ?? []}
              selectedRoomId={null}
              activeUserId={null}
              userUpdatedAt={ops.userUpdatedAt}
              readOnly={true}
              backgroundHex={KIOSK_BG}
            />
            {ops.activeFloor && (
              <div className="pointer-events-none absolute top-4 left-4 rounded-xl border border-slate-600/60 bg-[#171C22]/90 px-4 py-2 backdrop-blur-md">
                <p className="text-base font-extrabold text-white">{ops.activeFloor.name}</p>
                {ops.activeFloor.description && (
                  <p className="text-xs text-slate-400">{ops.activeFloor.description}</p>
                )}
              </div>
            )}
          </div>

          {/* Lista de Técnicos & Status */}
          <div className="shrink-0 rounded-2xl border border-slate-700/60 bg-[#252C35] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-200">
                <Users className="h-4 w-4 text-sky-400" />
                Equipe de TI em Operação ({state?.users.length ?? 0})
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {(state?.users ?? []).map((user) => {
                const statusMeta = STATUS_METADATA[user.status];
                const floorLabel = user.currentRoom
                  ? floorNameById.get(user.currentRoom.floorId)
                  : null;

                return (
                  <div
                    key={user.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-700/60 bg-[#1A2027] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-slate-700"
                          style={{ backgroundColor: user.avatarColor }}
                        />
                        <span className="truncate text-sm font-bold text-white">
                          {user.name.split(' ')[0]}
                        </span>
                      </div>
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-extrabold"
                        style={{
                          backgroundColor: `${statusMeta.colorHex}25`,
                          color: statusMeta.colorHex,
                        }}
                      >
                        {statusMeta.shortLabel}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {user.currentRoom
                          ? `${user.currentRoom.code}${floorLabel ? ` · ${floorLabel}` : ''}`
                          : 'Não alocado'}
                      </span>
                    </div>

                    <p className="mt-1.5 truncate text-xs text-slate-300">
                      {user.statusText ? `“${user.statusText}”` : statusMeta.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Coluna Direita: Passagem de Turno + Próximos Preparos (2h) */}
        <section className="col-span-5 grid min-h-0 grid-rows-2 gap-4">
          {/* Cards Abertos de Passagem de Turno */}
          <div className="flex min-h-0 flex-col rounded-2xl border border-slate-700/60 bg-[#252C35] p-4">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wider text-white">
                <AlertTriangle className="h-5 w-5 text-red-400" />
                Passagem de Turno
              </h2>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                  (state?.handoffs.length ?? 0) > 0
                    ? 'animate-pulse bg-red-500/25 text-red-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {state?.handoffs.length ?? 0} aberto(s)
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {(state?.handoffs.length ?? 0) === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-4 text-center">
                  <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400" />
                  <p className="text-sm font-bold text-emerald-200">
                    Sem pendências de turno abertas
                  </p>
                </div>
              ) : (
                state?.handoffs.map((card) => (
                  <div
                    key={card.id}
                    className={`rounded-xl border p-3.5 ${
                      card.status === 'OPEN'
                        ? 'border-red-500/55 bg-red-950/25'
                        : 'border-sky-500/40 bg-[#1A2027]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 font-mono text-sm font-extrabold text-sky-300">
                        {card.room?.code ?? 'Sala'}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-extrabold uppercase ${
                          card.status === 'OPEN'
                            ? 'bg-red-500/25 text-red-300'
                            : 'bg-sky-500/25 text-sky-300'
                        }`}
                      >
                        {card.status === 'OPEN'
                          ? 'Aberto'
                          : `Com ${card.assignedTo?.name.split(' ')[0] ?? 'TI'}`}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-bold text-white">{card.problem}</p>
                    <p className="mt-1 text-xs text-amber-200">
                      <strong className="text-amber-400">Próximo passo:</strong> {card.nextStep}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Próximos Preparos das Próximas 2 Horas */}
          <div className="flex min-h-0 flex-col rounded-2xl border border-slate-700/60 bg-[#252C35] p-4">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wider text-white">
                <CalendarClock className="h-5 w-5 text-amber-400" />
                Próximas 2 Horas
              </h2>
              <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-extrabold text-amber-300">
                {upcomingSchedules.length} evento(s)
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {upcomingSchedules.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-700/50 bg-[#1A2027] p-4 text-center">
                  <CalendarClock className="mb-2 h-8 w-8 text-slate-500" />
                  <p className="text-sm font-semibold text-slate-400">
                    Nenhum preparo previsto para as próximas 2 horas
                  </p>
                </div>
              ) : (
                upcomingSchedules.map((ev) => {
                  const isPending = ev.requiresTiPrep && ev.prepStatus === 'PENDING';
                  const isAssumed = ev.prepStatus === 'ASSUMED';
                  const isDone = ev.prepStatus === 'DONE';

                  return (
                    <div
                      key={ev.id}
                      className={`rounded-xl border p-3.5 ${
                        isPending
                          ? 'border-amber-400/60 bg-amber-950/25'
                          : 'border-slate-700/60 bg-[#1A2027]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-sky-300">
                            {formatTime(ev.startsAt)} – {formatTime(ev.endsAt)}
                          </span>
                          <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-200">
                            {ev.room?.code ?? ev.roomNameRaw}
                          </span>
                        </div>

                        {ev.requiresTiPrep && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-extrabold uppercase ${
                              isPending
                                ? 'bg-amber-400 text-slate-950'
                                : isAssumed
                                  ? 'bg-sky-500/25 text-sky-300'
                                  : isDone
                                    ? 'bg-emerald-500/25 text-emerald-300'
                                    : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {isPending
                              ? 'Preparo Pendente'
                              : isAssumed
                                ? `Com ${ev.preparedBy?.name.split(' ')[0] ?? 'TI'}`
                                : 'Pronto'}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-sm font-bold text-white">{ev.title}</p>

                      {ev.matchedKeywords.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {ev.matchedKeywords.map((kw) => (
                            <span
                              key={kw}
                              className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                            >
                              #{kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
