import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MapPin,
  Radio,
  SkipForward,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { MiniAvatar } from '../components/MiniAvatar.js';
import type { useCampusOpsState } from '../hooks/useCampusOpsState.js';
import {
  STATUS_PRESENTATION,
  formatCompactRoomLabel,
  formatTimeAgoCompact,
  getHandoffAgeInfo,
} from '../lib/statusTokens.js';
import { IsometricFloorMap } from '../pixi/IsometricFloorMap.js';

const KIOSK_BG = '#080C14';
const DEFAULT_ROTATE_DURATION_MS = 15_000;
const MANUAL_HOLD_DURATION_MS = 30_000;
const UPCOMING_WINDOW_MS = 2 * 60 * 60 * 1000;

interface KioskPageProps {
  ops: ReturnType<typeof useCampusOpsState>;
  /** Intervalo configurável de rotação entre andares em ms (padrão: 15000ms) */
  rotationIntervalMs?: number;
}

function resolveRotationIntervalMs(propMs?: number): number {
  if (typeof propMs === 'number' && Number.isFinite(propMs) && propMs >= 3000) {
    return propMs;
  }
  try {
    const param = new URLSearchParams(window.location.search).get('rotateSec');
    if (param) {
      const sec = Number(param);
      if (Number.isFinite(sec) && sec >= 3 && sec <= 300) {
        return Math.round(sec * 1000);
      }
    }
  } catch {
    // ignore URL parsing errors
  }
  return DEFAULT_ROTATE_DURATION_MS;
}

function formatTimeHHMM(isoOrMs: string | number): string {
  return new Date(isoOrMs).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function playSoftAlertTone(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignora bloqueio de autoplay do navegador
  }
}

export function KioskPage({ ops, rotationIntervalMs }: KioskPageProps) {
  const effectiveRotateMs = useMemo(
    () => resolveRotationIntervalMs(rotationIntervalMs),
    [rotationIntervalMs],
  );
  const [now, setNow] = useState(() => new Date());
  const [rotationProgress, setRotationProgress] = useState(0);
  const [manualHoldActive, setManualHoldActive] = useState(false);
  const [manualResetToken, setManualResetToken] = useState(0);
  // Som opcional de novo alerta — desligado por padrão
  const [soundEnabled, setSoundEnabled] = useState(false);
  const lastPlayedHighlightRef = useRef<string | null>(null);
  const manualOverrideRef = useRef(false);

  // Relógio ao vivo (1s)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Toca alerta sonoro suave apenas quando som estiver explicitamente ativado e chegar novo card
  useEffect(() => {
    if (!soundEnabled) return;
    const entries = Object.entries(ops.recentHandoffHighlights);
    if (entries.length === 0) return;
    entries.sort((a, b) => b[1] - a[1]);
    const latest = entries[0];
    if (latest && latest[0] !== lastPlayedHighlightRef.current) {
      lastPlayedHighlightRef.current = latest[0];
      playSoftAlertTone();
    }
  }, [ops.recentHandoffHighlights, soundEnabled]);

  const floors = ops.state?.floors ?? [];
  const handoffs = ops.state?.handoffs ?? [];

  // Resumo por andar (alertas OPEN, preparos TI pendentes e técnicos)
  const floorSummaries = useMemo(() => {
    return floors.map((floor) => {
      const roomIds = new Set(floor.rooms.map((r) => r.id));
      const openAlerts = handoffs.filter(
        (h) => h.status === 'OPEN' && roomIds.has(h.roomId),
      ).length;
      const pendingPreps = floor.rooms.reduce((sum, r) => sum + (r.pendingPrepCount ?? 0), 0);
      const techCount = floor.rooms.reduce((sum, r) => sum + (r.users?.length ?? 0), 0);
      return {
        floor,
        openAlerts,
        pendingPreps,
        pendingTotal: openAlerts + pendingPreps,
        techCount,
      };
    });
  }, [floors, handoffs]);

  // Autofoco de andar: com pendências (alertas OPEN ou preparos TI) > com técnicos > rodízio geral
  const targetFloorPool = useMemo(() => {
    const withPending = floorSummaries.filter((f) => f.pendingTotal > 0).map((f) => f.floor.number);
    if (withPending.length > 0) {
      return { mode: 'ALERT' as const, numbers: withPending };
    }
    const withTechs = floorSummaries.filter((f) => f.techCount > 0).map((f) => f.floor.number);
    if (withTechs.length > 0) {
      return { mode: 'TECH' as const, numbers: withTechs };
    }
    return {
      mode: 'ALL' as const,
      numbers: floorSummaries.map((f) => f.floor.number),
    };
  }, [floorSummaries]);

  const poolKey = `${targetFloorPool.mode}:${targetFloorPool.numbers.join(',')}`;

  // Mantém o andar ativo dentro do pool de autofoco e gerencia a barra de progresso de rodízio
  // (com pausa manual de 30s quando o técnico clica manualmente em um andar ou em "Avançar")
  useEffect(() => {
    const nums = targetFloorPool.numbers;
    if (nums.length === 0) return;

    const isManualHold = manualOverrideRef.current;
    if (!isManualHold && !nums.includes(ops.activeFloorNumber)) {
      ops.setActiveFloorNumber(nums[0] ?? 1);
    }

    const cycleDurationMs = isManualHold ? MANUAL_HOLD_DURATION_MS : effectiveRotateMs;
    if (!isManualHold && nums.length === 1) {
      setRotationProgress(100);
      return;
    }

    let startedAt = Date.now();
    setRotationProgress(0);

    const tick = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      if (elapsed >= cycleDurationMs) {
        startedAt = Date.now();
        setRotationProgress(0);
        if (manualOverrideRef.current) {
          manualOverrideRef.current = false;
          setManualHoldActive(false);
        }
        ops.setActiveFloorNumber((current) => {
          const idx = nums.indexOf(current);
          const nextIdx = idx === -1 ? 0 : (idx + 1) % nums.length;
          return nums[nextIdx] ?? nums[0] ?? 1;
        });
      } else {
        setRotationProgress(Math.min(100, (elapsed / cycleDurationMs) * 100));
      }
    }, 250);

    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolKey, effectiveRotateMs, manualResetToken]);

  const handleSelectFloorManual = (floorNumber: number) => {
    manualOverrideRef.current = true;
    setManualHoldActive(true);
    ops.setActiveFloorNumber(floorNumber);
    setManualResetToken((n) => n + 1);
  };

  const handleAdvanceNextFloor = () => {
    const allNums = floorSummaries.map((f) => f.floor.number);
    const pool = targetFloorPool.numbers.length > 1 ? targetFloorPool.numbers : allNums;
    if (pool.length === 0) return;
    const idx = pool.indexOf(ops.activeFloorNumber);
    const nextFloor = pool[(idx + 1) % pool.length] ?? pool[0] ?? 1;
    handleSelectFloorManual(nextFloor);
  };

  // Alertas ordenados: OPEN primeiro (mais antigo no topo -> destaca 68h PARADO!), depois IN_PROGRESS
  const sortedAlerts = useMemo(() => {
    return [...handoffs].sort((a, b) => {
      const statusWeight = (s: string) => (s === 'OPEN' ? 0 : 1);
      const diff = statusWeight(a.status) - statusWeight(b.status);
      if (diff !== 0) return diff;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [handoffs]);

  const visibleAlerts = sortedAlerts.slice(0, 3);
  const overflowAlertsCount = Math.max(0, sortedAlerts.length - visibleAlerts.length);

  // Próximos preparos das próximas 2 horas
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
        const aPriority = a.requiresTiPrep && a.prepStatus === 'PENDING' ? 0 : 1;
        const bPriority = b.requiresTiPrep && b.prepStatus === 'PENDING' ? 0 : 1;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      });
  }, [ops.state?.schedules, now]);

  const floorNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const floor of floors) {
      map.set(floor.id, floor.name);
    }
    return map;
  }, [floors]);

  if (ops.loading && !ops.state) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center text-slate-100"
        style={{ backgroundColor: KIOSK_BG }}
      >
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          <p className="font-display text-2xl font-bold">Carregando Painel Kiosk…</p>
        </div>
      </div>
    );
  }

  const state = ops.state;
  const isConnected = ops.connectionStatus === 'connected';
  const nowMs = now.getTime();

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-ink-950 text-slate-100 select-none"
      style={{ backgroundColor: KIOSK_BG }}
    >
      {/* ZONA 1 — Barra superior fina (Logo | Resumo + Rodízio dos 3 andares | Conexão + Relógio sem corte) */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b-2 border-line bg-ink-900 px-5 py-2.5">
        {/* Logo */}
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] border-2 border-accent bg-ink-950">
            <Radio className="h-5 w-5 text-accent" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold tracking-tight text-white">
                CampusOps
              </h1>
              <span className="rounded-[2px] border border-line bg-ink-950 px-2 py-0.5 text-[11px] font-bold text-accent">
                KIOSK
              </span>
            </div>
          </div>
        </div>

        {/* Abas/indicadores clicáveis de andar + botão discreto "Avançar" (pausa 30s no clique manual) */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden">
          {floorSummaries.map(({ floor, openAlerts, techCount }) => {
            const isActive = floor.number === ops.activeFloorNumber;
            const inPool = targetFloorPool.numbers.includes(floor.number);

            return (
              <button
                key={floor.id}
                type="button"
                onClick={() => handleSelectFloorManual(floor.number)}
                className={`relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-[3px] border-2 px-3.5 py-1.5 text-left transition hover:brightness-110 ${
                  isActive
                    ? openAlerts > 0
                      ? 'border-alert bg-ink-800 text-white'
                      : 'border-accent bg-ink-800 text-white'
                    : openAlerts > 0
                      ? 'border-alert/70 bg-ink-950 text-slate-200'
                      : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                }`}
                title={`Ir para ${floor.name} (pausa o rodízio por 30s)`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-display whitespace-nowrap text-base font-bold">
                    {floor.name}
                  </span>

                  {techCount > 0 && (
                    <span className="font-mono-num inline-flex items-center gap-1 rounded-[2px] border border-onsite/60 bg-ink-900 px-1.5 py-0.5 text-xs font-bold text-onsite">
                      <Users className="h-3.5 w-3.5" />
                      {techCount}
                    </span>
                  )}

                  {openAlerts > 0 && (
                    <span className="font-mono-num inline-flex items-center rounded-[2px] bg-alert px-2 py-0.5 text-xs font-bold text-ink-950">
                      !{openAlerts}
                    </span>
                  )}
                </div>

                {/* Barra de progresso do rodízio (somente no andar ativo) */}
                <div className="mt-1 h-1 w-full bg-ink-950">
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      openAlerts > 0 ? 'bg-alert' : 'bg-accent'
                    }`}
                    style={{
                      width: isActive
                        ? `${manualHoldActive || targetFloorPool.numbers.length > 1 ? rotationProgress : 100}%`
                        : inPool
                          ? '0%'
                          : '0%',
                    }}
                  />
                </div>
              </button>
            );
          })}

          {floorSummaries.length > 1 && (
            <button
              type="button"
              onClick={handleAdvanceNextFloor}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-2 text-xs font-bold text-slate-300 transition hover:border-accent hover:bg-ink-800 hover:text-white"
              title="Adiantar para o próximo andar agora"
            >
              <span>Avançar</span>
              <SkipForward className="h-3.5 w-3.5 text-accent" />
            </button>
          )}
        </div>

        {/* Estado de conexão + Som opcional + Relógio grande protegido contra corte */}
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`rounded-[3px] border-2 p-2 transition ${
              soundEnabled
                ? 'border-accent bg-ink-800 text-accent'
                : 'border-line bg-ink-950 text-slate-500 hover:text-slate-300'
            }`}
            title={
              soundEnabled
                ? 'Som de novos alertas ligado (clique para silenciar)'
                : 'Som de novos alertas desligado (clique para ativar)'
            }
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {isConnected ? (
            <div className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[3px] border-2 border-ok bg-ink-950 px-3 py-1.5 text-xs font-bold text-ok">
              <span className="h-2.5 w-2.5 rounded-full bg-ok" />
              AO VIVO
            </div>
          ) : (
            <div className="font-mono-num inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[3px] border-2 border-alert bg-alert px-3 py-1.5 text-xs font-bold text-ink-950">
              <WifiOff className="h-4 w-4 shrink-0" />
              SEM CONEXÃO · dados de {formatTimeHHMM(ops.lastSyncedAt)}
            </div>
          )}

          {/* Relógio e data com min-w-0, shrink-0 e clamp() para nunca cortar em 1920x1080 ou telas menores */}
          <div className="min-w-0 shrink-0 border-l-2 border-line pl-3 text-right">
            <div
              className="font-mono-num whitespace-nowrap font-bold leading-none text-white"
              style={{ fontSize: 'clamp(1.35rem, 2.1vw, 2.25rem)' }}
            >
              {now.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
            <p
              className="mt-0.5 whitespace-nowrap font-medium capitalize text-slate-300"
              style={{ fontSize: 'clamp(0.75rem, 0.9vw, 0.95rem)' }}
            >
              {now.toLocaleDateString('pt-BR', {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
              })}
            </p>
          </div>
        </div>
      </header>

      {/* ZONA 2 — Corpo principal: Mapa ~60% (col-span-7) + Coluna de Alertas à direita (col-span-5) */}
      <main className="grid min-h-0 flex-1 grid-cols-12 gap-4 p-4">
        {/* Mapa Isométrico (~60% da largura) */}
        <section className="relative col-span-7 flex min-h-0 flex-col">
          <div className="relative min-h-0 flex-1">
            <IsometricFloorMap
              floor={ops.activeFloor}
              handoffs={handoffs}
              selectedRoomId={null}
              activeUserId={null}
              userUpdatedAt={ops.userUpdatedAt}
              readOnly={true}
              backgroundHex={KIOSK_BG}
            />
            {ops.activeFloor && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-[3px] border-2 border-line bg-ink-900 px-3.5 py-2">
                <p className="font-display text-lg font-bold text-white">
                  {ops.activeFloor.name}
                </p>
                <p className="text-xs font-medium text-slate-300">
                  {manualHoldActive
                    ? 'Visualização manual · retomando rodízio em 30s'
                    : targetFloorPool.mode === 'ALERT'
                      ? `Rotação automática (${Math.round(effectiveRotateMs / 1000)}s): andares com pendências`
                      : targetFloorPool.mode === 'TECH'
                        ? `Rotação automática (${Math.round(effectiveRotateMs / 1000)}s): equipe em campo`
                        : `Rodízio automático (${Math.round(effectiveRotateMs / 1000)}s)`}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Coluna de Alertas à direita (~40% da largura) */}
        <section className="col-span-5 flex min-h-0 flex-col gap-3">
          {/* Bloco de Alertas / Passagem de Turno (máx. 3 cards + "+N") */}
          <div className="panel-surface flex min-h-0 flex-1 flex-col p-4">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b-2 border-line pb-2.5">
              <h2 className="font-display text-xl font-bold text-white">
                Alertas de turno
              </h2>

              <div className="flex items-center gap-2">
                {overflowAlertsCount > 0 && (
                  <span className="font-mono-num rounded-[3px] border-2 border-warn bg-ink-950 px-2.5 py-0.5 text-base font-bold text-warn">
                    +{overflowAlertsCount}
                  </span>
                )}
                <span
                  className={`font-mono-num rounded-[3px] px-2.5 py-0.5 text-base font-bold ${
                    sortedAlerts.length > 0
                      ? 'bg-alert text-ink-950'
                      : 'bg-ok text-ink-950'
                  }`}
                >
                  {sortedAlerts.length}
                </span>
              </div>
            </div>

            {visibleAlerts.length === 0 ? (
              <div className="panel-inset flex flex-1 flex-col items-center justify-center p-6 text-center">
                <CheckCircle2 className="mb-2 h-10 w-10 text-ok" />
                <p className="font-display text-2xl font-bold text-white">
                  Sem alertas abertos
                </p>
                <p className="mt-1 text-lg text-slate-300">
                  Todas as passagens de turno foram concluídas
                </p>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
                {visibleAlerts.map((card) => {
                  const isOpen = card.status === 'OPEN';
                  const age = getHandoffAgeInfo(card.createdAt, nowMs);
                  const isNewlyArrived = Boolean(ops.recentHandoffHighlights[card.id]);

                  return (
                    <article
                      key={card.id}
                      className={`flex min-h-0 flex-1 flex-col justify-between rounded-[4px] border-2 bg-ink-800 p-4 ${
                        isOpen ? 'border-alert' : 'border-onsite'
                      } ${isNewlyArrived ? 'animate-handoff-enter animate-handoff-highlight' : ''}`}
                    >
                      {/* Topo: Código da sala >= 40px mono + Tempo aberto em destaque */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono-num text-[42px] font-bold leading-none tracking-tight text-white">
                            {card.room?.code ?? 'SALA'}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={`font-mono-num rounded-[3px] px-3 py-1 text-xl font-bold leading-none ${
                              age.severity === 'alert'
                                ? 'bg-alert text-ink-950'
                                : age.severity === 'warn'
                                  ? 'bg-warn text-ink-950'
                                  : 'border-2 border-line bg-ink-950 text-slate-100'
                            }`}
                          >
                            {age.label}
                            {age.isStalled ? ' · PARADO' : ''}
                          </span>
                          <span
                            className={`text-sm font-bold ${
                              isOpen ? 'text-alert' : 'text-onsite'
                            }`}
                          >
                            {isOpen
                              ? '! ABERTO'
                              : `▲ Com ${card.assignedTo?.name.split(' ')[0] ?? 'TI'}`}
                          </span>
                        </div>
                      </div>

                      {/* Texto secundário >= 22px, contraste AA+ */}
                      <div className="mt-2 min-h-0 overflow-hidden">
                        <p className="line-clamp-2 text-[22px] font-bold leading-snug text-white">
                          {card.problem}
                        </p>
                        <p className="mt-1 truncate text-[22px] leading-snug text-slate-200">
                          <span className="font-bold text-accent">Próx.: </span>
                          {card.nextStep}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Próximas 2 Horas — colapsa para uma única linha (~48px) quando vazio */}
          {upcomingSchedules.length === 0 ? (
            <div className="panel-surface flex h-12 shrink-0 items-center justify-between px-4">
              <span className="font-display inline-flex items-center gap-2 text-base font-bold text-slate-300">
                <CalendarClock className="h-4 w-4 text-slate-400" />
                Próximas 2h
              </span>
              <span className="text-base font-medium text-slate-400">
                Nenhum preparo previsto
              </span>
            </div>
          ) : (
            <div className="panel-surface flex max-h-[34%] shrink-0 flex-col p-3.5">
              <div className="mb-2 flex shrink-0 items-center justify-between">
                <h2 className="font-display inline-flex items-center gap-2 text-lg font-bold text-white">
                  <CalendarClock className="h-5 w-5 text-warn" />
                  Próximas 2 horas
                </h2>
                <span className="font-mono-num rounded-[2px] bg-warn px-2 py-0.5 text-sm font-bold text-ink-950">
                  {upcomingSchedules.length}
                </span>
              </div>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {upcomingSchedules.slice(0, 3).map((ev) => {
                  const isPending = ev.requiresTiPrep && ev.prepStatus === 'PENDING';
                  const isAssumed = ev.prepStatus === 'ASSUMED';
                  const isDone = ev.prepStatus === 'DONE';

                  return (
                    <div
                      key={ev.id}
                      className={`flex items-center justify-between gap-3 rounded-[3px] border-2 bg-ink-800 px-3 py-2 ${
                        isPending ? 'border-warn' : 'border-line'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-base font-bold text-white">
                            {formatTimeHHMM(ev.startsAt)}
                          </span>
                          <span className="font-mono-num rounded-[2px] border border-line bg-ink-950 px-2 py-0.5 text-sm font-bold text-accent">
                            {ev.room?.code ?? ev.roomNameRaw}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-lg font-bold text-slate-100">
                          {ev.title}
                        </p>
                      </div>

                      {ev.requiresTiPrep && (
                        <span
                          className={`shrink-0 rounded-[2px] px-2.5 py-1 text-sm font-bold ${
                            isPending
                              ? 'bg-warn text-ink-950'
                              : isAssumed
                                ? 'bg-onsite/20 text-onsite'
                                : isDone
                                  ? 'bg-ok/20 text-ok'
                                  : 'bg-ink-950 text-slate-300'
                          }`}
                        >
                          {isPending
                            ? '◆ Preparo TI'
                            : isAssumed
                              ? `▲ ${ev.preparedBy?.name.split(' ')[0] ?? 'TI'}`
                              : '● Pronto'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* ZONA 3 — Faixa inferior de equipe (avatar customizado, glifo de status, local e atualizado há X) */}
      <footer className="shrink-0 border-t-2 border-line bg-ink-900 px-4 py-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(state?.users ?? []).map((user) => {
            const pres = STATUS_PRESENTATION[user.status];
            const roomCode = formatCompactRoomLabel(user.currentRoom);
            const floorName = user.currentRoom
              ? floorNameById.get(user.currentRoom.floorId)
              : null;
            const changedTs = ops.userUpdatedAt[user.id] ?? ops.lastSyncedAt;
            const updatedLabel = formatTimeAgoCompact(changedTs, nowMs);

            return (
              <div
                key={user.id}
                className="flex min-w-0 items-center gap-3 rounded-[3px] border-2 border-line bg-ink-800 px-3 py-2"
              >
                <MiniAvatar
                  config={user.avatarConfig}
                  fallbackColor={user.avatarColor}
                  size={48}
                  cropHead={true}
                  title={user.name}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display truncate text-lg font-bold text-white">
                      {user.name.split(' ')[0]}
                    </span>
                    <span
                      className="shrink-0 rounded-[2px] border px-2 py-0.5 text-sm font-bold"
                      style={{
                        borderColor: pres.colorHex,
                        color: pres.colorHex,
                        backgroundColor: '#080C14',
                      }}
                    >
                      {pres.glyph} {pres.shortLabel}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                    <span className="font-mono-num inline-flex min-w-0 items-center gap-1 font-bold text-slate-100">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span className="truncate">
                        {roomCode}
                        {floorName
                          ? ` · ${floorName === 'Térreo' ? 'Térreo' : floorName.replace(' Andar', '')}`
                          : ''}
                      </span>
                    </span>
                    <span className="font-mono-num shrink-0 text-xs text-slate-400">
                      atualizado {updatedLabel}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </footer>
    </div>
  );
}
