import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  Moon,
  Radio,
  SkipForward,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { RoomDTO, ScheduleEventDTO, UserDTO } from '@campusops/shared';
import { MiniAvatar } from '../components/MiniAvatar.js';
import type { useCampusOpsState } from '../hooks/useCampusOpsState.js';
import { fetchSchedulesByDay } from '../lib/api.js';
import { getScheduleCategory } from '../lib/scheduleMeta.js';
import {
  STATUS_PRESENTATION,
  formatCompactRoomLabel,
  formatTimeAgoCompact,
} from '../lib/statusTokens.js';
import { IsometricFloorMap } from '../pixi/IsometricFloorMap.js';
import { getBuildingFilterGroup } from '../pixi/iso.js';

const KIOSK_BG = '#080C14';
const KIOSK_NIGHT_BG = '#05080F';
const DEFAULT_ROTATE_DURATION_MS = 15_000;
const MANUAL_HOLD_DURATION_MS = 30_000;
const UPCOMING_WINDOW_MS = 2 * 60 * 60 * 1000;
const STALE_TECH_MS = 15 * 60_000;

interface KioskPageProps {
  ops: ReturnType<typeof useCampusOpsState>;
  /** Intervalo configurável de rotação entre andares em ms (padrão: 15000ms) */
  rotationIntervalMs?: number;
}

interface ErrorBoundaryState {
  hasError: boolean;
  countdown: number;
}

class KioskErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  private timer: number | null = null;

  public override state: ErrorBoundaryState = {
    hasError: false,
    countdown: 8,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true, countdown: 8 };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    this.startRecoveryTimer();
  }

  public override componentWillUnmount(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private startRecoveryTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.setState((prev) => {
        if (prev.countdown <= 1) {
          if (this.timer !== null) {
            window.clearInterval(this.timer);
            this.timer = null;
          }
          return { hasError: false, countdown: 8 };
        }
        return { hasError: true, countdown: prev.countdown - 1 };
      });
    }, 1000);
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="flex h-screen w-screen flex-col items-center justify-center p-8 text-center text-slate-100"
          style={{ backgroundColor: KIOSK_BG }}
        >
          <AlertTriangle className="mb-4 h-14 w-14 text-warn" />
          <h1 className="font-display text-3xl font-bold text-white">
            Recuperando Painel Kiosk…
          </h1>
          <p className="mt-2 text-lg text-slate-300">
            Reiniciando visualização automaticamente em{' '}
            <span className="font-mono-num font-bold text-accent">{this.state.countdown}s</span>
          </p>
        </div>
      );
    }
    return this.props.children;
  }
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

function getKioskAlertAge(createdAtIso: string, nowMs: number): {
  label: string;
  tier: 'neutral' | 'warn' | 'alert';
} {
  const diffMs = Math.max(0, nowMs - new Date(createdAtIso).getTime());
  const totalMin = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;

  const label =
    totalMin < 1
      ? '<1m'
      : hours < 1
        ? `${totalMin}m`
        : hours < 24
          ? remMin > 0
            ? `${hours}h${String(remMin).padStart(2, '0')}`
            : `${hours}h`
          : `${hours}h`;

  if (hours >= 4) return { label, tier: 'alert' };
  if (hours >= 1) return { label, tier: 'warn' };
  return { label, tier: 'neutral' };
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

function KioskPageContent({ ops, rotationIntervalMs }: KioskPageProps) {
  const effectiveRotateMs = useMemo(
    () => resolveRotationIntervalMs(rotationIntervalMs),
    [rotationIntervalMs],
  );
  const [now, setNow] = useState(() => new Date());
  const [rotationProgress, setRotationProgress] = useState(0);
  const [manualHoldActive, setManualHoldActive] = useState(false);
  const [manualResetToken, setManualResetToken] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [tomorrowSchedules, setTomorrowSchedules] = useState<ScheduleEventDTO[]>([]);
  const lastPlayedHighlightRef = useRef<string | null>(null);
  const manualOverrideRef = useRef(false);

  // Relógio ao vivo (1s)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentHour = now.getHours();
  const isNightMode = currentHour >= 23 || currentHour < 6;

  // No modo noturno (23:00–05:59), busca os primeiros eventos/preparos da manhã seguinte
  useEffect(() => {
    if (!isNightMode) return;
    let cancelled = false;
    const load = async () => {
      try {
        const data = await fetchSchedulesByDay('tomorrow');
        if (!cancelled) setTomorrowSchedules(data);
      } catch {
        // mantém lista anterior
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isNightMode, ops.lastSyncedAt]);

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
  const schedules = ops.state?.schedules ?? [];
  const users = ops.state?.users ?? [];
  const nowMs = now.getTime();

  // Mapas auxiliares de salas e andares para exibir Prédio + Andar em alertas e equipe
  const { roomMetaById, floorNameById, floorNumberById } = useMemo(() => {
    const rMap = new Map<
      string,
      { room: RoomDTO; floorNumber: number; floorName: string; buildingLabel: string }
    >();
    const fNameMap = new Map<string, string>();
    const fNumMap = new Map<string, number>();

    for (const floor of floors) {
      fNameMap.set(floor.id, floor.name);
      fNumMap.set(floor.id, floor.number);
      for (const room of floor.rooms) {
        rMap.set(room.id, {
          room,
          floorNumber: floor.number,
          floorName: floor.name,
          buildingLabel: getBuildingFilterGroup(room.block).shortLabel,
        });
      }
    }
    return { roomMetaById: rMap, floorNameById: fNameMap, floorNumberById: fNumMap };
  }, [floors]);

  // Próximos preparos das próximas 2 horas
  const upcomingSchedules = useMemo(() => {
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
  }, [schedules, nowMs]);

  // Resumo por andar para rotação inteligente:
  // (1) Alerta aberto > (2) Técnico em Chamado > (3) Preparo TI nas próximas 2h > Fixo no 1º Andar (APOIO)
  const floorSummaries = useMemo(() => {
    const upcomingTiFloorNumbers = new Set<number>();
    for (const ev of upcomingSchedules) {
      if (getScheduleCategory(ev) === 'TI_PREP' && ev.prepStatus !== 'DONE' && ev.room) {
        const fNum = ev.room.floorNumber ?? floorNumberById.get(ev.room.floorId);
        if (fNum !== undefined) upcomingTiFloorNumbers.add(fNum);
      }
    }

    return floors.map((floor) => {
      const roomIds = new Set(floor.rooms.map((r) => r.id));
      const openAlerts = handoffs.filter(
        (h) => h.status === 'OPEN' && roomIds.has(h.roomId),
      ).length;
      const inTicketTechs = floor.rooms.reduce(
        (sum, r) => sum + (r.users ?? []).filter((u) => u.status === 'IN_TICKET').length,
        0,
      );
      const hasUpcomingTi2h = upcomingTiFloorNumbers.has(floor.number);
      const techCount = floor.rooms.reduce((sum, r) => sum + (r.users?.length ?? 0), 0);
      return {
        floor,
        openAlerts,
        inTicketTechs,
        hasUpcomingTi2h,
        techCount,
      };
    });
  }, [floors, handoffs, upcomingSchedules, floorNumberById]);

  const targetFloorPool = useMemo(() => {
    const withAlerts = floorSummaries.filter((f) => f.openAlerts > 0).map((f) => f.floor.number);
    if (withAlerts.length > 0) {
      return { mode: 'ALERT' as const, numbers: withAlerts };
    }
    const withInTicket = floorSummaries
      .filter((f) => f.inTicketTechs > 0)
      .map((f) => f.floor.number);
    if (withInTicket.length > 0) {
      return { mode: 'IN_TICKET' as const, numbers: withInTicket };
    }
    const withUpcomingTi = floorSummaries
      .filter((f) => f.hasUpcomingTi2h)
      .map((f) => f.floor.number);
    if (withUpcomingTi.length > 0) {
      return { mode: 'PREP_2H' as const, numbers: withUpcomingTi };
    }
    // Sem pendências em nenhum andar: fixa no 1º Andar (Base APOIO) sem rodar desnecessariamente
    const baseFloor = floorSummaries.find((f) => f.floor.number === 1)?.floor.number ?? 1;
    return {
      mode: 'IDLE_BASE' as const,
      numbers: [baseFloor],
    };
  }, [floorSummaries]);

  const poolKey = `${targetFloorPool.mode}:${targetFloorPool.numbers.join(',')}:${isNightMode ? 'N' : 'D'}`;

  // Mantém o andar ativo dentro do pool e gerencia rodízio (pausado no Modo Noturno ou por 30s após clique manual)
  useEffect(() => {
    const nums = targetFloorPool.numbers;
    if (nums.length === 0) return;

    const isManualHold = manualOverrideRef.current;
    if (!isManualHold && !isNightMode && !nums.includes(ops.activeFloorNumber)) {
      ops.setActiveFloorNumber(nums[0] ?? 1);
    }

    // Modo Noturno pausa o rodízio automático (mantendo clique manual liberado)
    if (isNightMode && !isManualHold) {
      setRotationProgress(0);
      return;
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
        if (!isNightMode) {
          ops.setActiveFloorNumber((current) => {
            const idx = nums.indexOf(current);
            const nextIdx = idx === -1 ? 0 : (idx + 1) % nums.length;
            return nums[nextIdx] ?? nums[0] ?? 1;
          });
        }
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

  // Alertas ordenados: OPEN primeiro (mais antigo no topo), depois IN_PROGRESS — até 4 visíveis + "+N restantes"
  const sortedAlerts = useMemo(() => {
    return [...handoffs].sort((a, b) => {
      const statusWeight = (s: string) => (s === 'OPEN' ? 0 : 1);
      const diff = statusWeight(a.status) - statusWeight(b.status);
      if (diff !== 0) return diff;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [handoffs]);

  const visibleAlerts = sortedAlerts.slice(0, 4);
  const overflowAlertsCount = Math.max(0, sortedAlerts.length - visibleAlerts.length);

  // Técnicos livres ("Livre - apoio") para sugestão de proximidade nos alertas abertos
  const availableTechnicians = useMemo(
    () => users.filter((u) => u.status === 'AVAILABLE'),
    [users],
  );

  const findClosestAvailableTech = (targetFloorNum: number | undefined): {
    tech: UserDTO;
    roomCode: string;
    floorShort: string;
  } | null => {
    if (availableTechnicians.length === 0) return null;
    let best = availableTechnicians[0]!;
    let bestDist = Infinity;

    for (const tech of availableTechnicians) {
      const techFloorNum = tech.currentRoom
        ? floorNumberById.get(tech.currentRoom.floorId)
        : undefined;
      const dist =
        targetFloorNum !== undefined && techFloorNum !== undefined
          ? Math.abs(targetFloorNum - techFloorNum)
          : 99;
      if (dist < bestDist) {
        bestDist = dist;
        best = tech;
      }
    }

    const roomCode = formatCompactRoomLabel(best.currentRoom);
    const techFloorNum = best.currentRoom ? floorNumberById.get(best.currentRoom.floorId) : undefined;
    const floorShort =
      techFloorNum === undefined ? '' : techFloorNum === 0 ? 'Térreo' : `${techFloorNum}º`;
    return { tech: best, roomCode, floorShort };
  };

  const nightPreviewEvents = useMemo(() => {
    return [...tomorrowSchedules]
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
      .slice(0, 2);
  }, [tomorrowSchedules]);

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

  const isConnected = ops.connectionStatus === 'connected';
  const effectiveBg = isNightMode ? KIOSK_NIGHT_BG : KIOSK_BG;

  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden text-slate-100 select-none ${
        isNightMode ? 'brightness-90' : ''
      }`}
      style={{ backgroundColor: effectiveBg }}
    >
      {/* ZONA 1 — Barra superior fina */}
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
              {isNightMode && (
                <span className="inline-flex items-center gap-1 rounded-[2px] border border-indigo-400/50 bg-indigo-950/70 px-2 py-0.5 text-[11px] font-bold text-indigo-200">
                  <Moon className="h-3 w-3" />
                  Noturno
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Abas clicáveis de andar + botão "Avançar" (pausa 30s no clique manual) */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden">
          {floorSummaries.map(({ floor, openAlerts, techCount }) => {
            const isActive = floor.number === ops.activeFloorNumber;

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

                {/* Barra de progresso do rodízio */}
                <div className="mt-1 h-1 w-full bg-ink-950">
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      openAlerts > 0 ? 'bg-alert' : 'bg-accent'
                    }`}
                    style={{
                      width: isActive
                        ? `${manualHoldActive || (!isNightMode && targetFloorPool.numbers.length > 1) ? rotationProgress : 100}%`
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

        {/* Estado de conexão com heartbeat + Som opcional + Relógio */}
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
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" />
              </span>
              AO VIVO
            </div>
          ) : (
            <div className="font-mono-num inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[3px] border-2 border-alert bg-alert px-3 py-1.5 text-xs font-bold text-ink-950">
              <WifiOff className="h-4 w-4 shrink-0" />
              SEM CONEXÃO · dados de {formatTimeHHMM(ops.lastSyncedAt)}
            </div>
          )}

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

      {/* ZONA 2 — Corpo principal: Mapa (~58%) + Coluna de Alertas Rica (~42%) */}
      <main className="grid min-h-0 flex-1 grid-cols-12 gap-4 p-4">
        {/* Mapa Isométrico */}
        <section className="relative col-span-7 flex min-h-0 flex-col">
          <div className="relative min-h-0 flex-1">
            <IsometricFloorMap
              floor={ops.activeFloor}
              handoffs={handoffs}
              selectedRoomId={null}
              activeUserId={null}
              userUpdatedAt={ops.userUpdatedAt}
              readOnly={true}
              backgroundHex={effectiveBg}
            />
            {ops.activeFloor && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-[3px] border-2 border-line bg-ink-900/95 px-3.5 py-2">
                <p className="font-display text-lg font-bold text-white">
                  {ops.activeFloor.name}
                </p>
                <p className="text-xs font-medium text-slate-300">
                  {manualHoldActive
                    ? 'Visualização manual · retomando em 30s'
                    : isNightMode
                      ? 'Modo Noturno · rodízio pausado'
                      : targetFloorPool.mode === 'ALERT'
                        ? `Prioridade (${Math.round(effectiveRotateMs / 1000)}s): alertas abertos`
                        : targetFloorPool.mode === 'IN_TICKET'
                          ? `Prioridade (${Math.round(effectiveRotateMs / 1000)}s): técnico em chamado`
                          : targetFloorPool.mode === 'PREP_2H'
                            ? `Prioridade (${Math.round(effectiveRotateMs / 1000)}s): preparo TI em 2h`
                            : 'Sem pendências · fixo na Base APOIO'}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Coluna Direita: Lista Rica de Alertas (até 4) + Próximas 2h / A seguir (Amanhã) */}
        <section className="col-span-5 flex min-h-0 flex-col gap-3">
          {/* Bloco de Alertas / Passagem de Turno */}
          <div className="panel-surface flex min-h-0 flex-1 flex-col p-4">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b-2 border-line pb-2.5">
              <h2 className="font-display text-xl font-bold text-white">
                Alertas operacionais
              </h2>

              <div className="flex items-center gap-2">
                {overflowAlertsCount > 0 && (
                  <span className="font-mono-num rounded-[3px] border-2 border-warn bg-ink-950 px-2.5 py-0.5 text-sm font-bold text-warn">
                    +{overflowAlertsCount} restantes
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
                <CheckCircle2 className="mb-2 h-12 w-12 text-ok" />
                <p className="font-display text-2xl font-bold text-white">
                  Sem alertas abertos
                </p>
                <p className="mt-1 text-lg text-slate-300">
                  Todas as ocorrências e passagens de turno foram concluídas
                </p>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
                {visibleAlerts.map((card) => {
                  const isOpen = card.status === 'OPEN';
                  const age = getKioskAlertAge(card.createdAt, nowMs);
                  const isNewlyArrived = Boolean(ops.recentHandoffHighlights[card.id]);
                  const roomMeta = roomMetaById.get(card.roomId);
                  const closestTech = isOpen
                    ? findClosestAvailableTech(roomMeta?.floorNumber)
                    : null;

                  return (
                    <article
                      key={card.id}
                      className={`flex shrink-0 flex-col gap-1.5 rounded-[4px] border-2 bg-ink-800 p-3.5 ${
                        isOpen ? 'border-alert' : 'border-onsite'
                      } ${isNewlyArrived ? 'animate-handoff-enter animate-handoff-highlight' : ''}`}
                    >
                      {/* Topo: Código da sala >= 26px + Prédio + Andar | Badge de tempo aberto */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono-num text-[28px] font-bold leading-none tracking-tight text-white">
                              {card.room?.code ?? 'SALA'}
                            </span>
                            {roomMeta && (
                              <span className="text-base font-semibold text-slate-300">
                                · {roomMeta.buildingLabel} · {roomMeta.floorName}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`text-sm font-bold ${
                              isOpen ? 'text-alert' : 'text-onsite'
                            }`}
                          >
                            {isOpen
                              ? '! ABERTO'
                              : `▲ ${card.assignedTo?.name.split(' ')[0] ?? 'TI'}`}
                          </span>
                          <span
                            className={`font-mono-num rounded-[3px] px-2.5 py-1 text-base font-bold leading-none ${
                              age.tier === 'alert'
                                ? 'animate-pulse bg-alert text-ink-950'
                                : age.tier === 'warn'
                                  ? 'bg-warn text-ink-950'
                                  : 'border-2 border-line bg-ink-950 text-slate-100'
                            }`}
                          >
                            {age.label}
                          </span>
                        </div>
                      </div>

                      {/* Problema + Próximo passo (>= 20px) */}
                      <p className="line-clamp-2 text-[20px] font-bold leading-snug text-white">
                        {card.problem}
                      </p>
                      <p className="truncate text-[18px] leading-snug text-slate-200">
                        <span className="font-bold text-accent">Próx.: </span>
                        {card.nextStep}
                      </p>

                      {/* Sugestão de proximidade quando houver técnico Livre - apoio */}
                      {closestTech && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-ok">
                          <UserCheck className="h-4 w-4 shrink-0" />
                          <span className="truncate">
                            Mais próximo: {closestTech.tech.name.split(' ')[0]} ({closestTech.roomCode}
                            {closestTech.floorShort ? ` · ${closestTech.floorShort}` : ''})
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Faixa inferior direita: Modo Noturno -> "A seguir (Amanhã)" | Normal -> "Próximas 2h" */}
          {isNightMode ? (
            <div className="panel-surface flex shrink-0 flex-col p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display inline-flex items-center gap-2 text-lg font-bold text-indigo-200">
                  <Moon className="h-5 w-5 text-indigo-300" />
                  A seguir (Amanhã)
                </h2>
                <span className="font-mono-num rounded-[2px] border border-indigo-400/40 bg-ink-950 px-2 py-0.5 text-xs font-bold text-indigo-200">
                  {nightPreviewEvents.length}
                </span>
              </div>

              {nightPreviewEvents.length === 0 ? (
                <p className="text-base text-slate-400">
                  Nenhum evento previsto para a manhã seguinte.
                </p>
              ) : (
                <div className="space-y-2">
                  {nightPreviewEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-[3px] border border-line bg-ink-800 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-mono-num font-bold text-indigo-200">
                            Amanhã {formatTimeHHMM(ev.startsAt)}
                          </span>
                          <span className="font-mono-num rounded-[2px] border border-line bg-ink-950 px-1.5 py-0.5 text-xs font-bold text-accent">
                            {ev.room?.code ?? ev.roomNameRaw}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-base font-bold text-slate-100">
                          {ev.title}
                        </p>
                      </div>
                      {getScheduleCategory(ev) === 'TI_PREP' && (
                        <span className="shrink-0 rounded-[2px] bg-warn px-2 py-0.5 text-xs font-bold text-ink-950">
                          TI
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : upcomingSchedules.length === 0 ? (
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
            <div className="panel-surface flex max-h-[30%] shrink-0 flex-col p-3.5">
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
                  const isTi = getScheduleCategory(ev) === 'TI_PREP';
                  const isPending = isTi && ev.prepStatus === 'PENDING';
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

                      {isTi && (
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

      {/* ZONA 3 — Faixa inferior de equipe ampliada (Prédio + Andar + indicador de >15m sem atualização) */}
      <footer className="shrink-0 border-t-2 border-line bg-ink-900 px-4 py-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {users.map((user) => {
            const pres = STATUS_PRESENTATION[user.status];
            const roomCode = formatCompactRoomLabel(user.currentRoom);
            const roomMeta = user.currentRoomId ? roomMetaById.get(user.currentRoomId) : undefined;
            const floorName = user.currentRoom
              ? floorNameById.get(user.currentRoom.floorId)
              : null;
            const changedTs = ops.userUpdatedAt[user.id] ?? ops.lastSyncedAt;
            const isStale = nowMs - changedTs > STALE_TECH_MS;
            const updatedLabel = formatTimeAgoCompact(changedTs, nowMs);

            return (
              <div
                key={user.id}
                className={`flex min-w-0 items-center gap-3 rounded-[4px] border-2 border-line bg-ink-800 px-3.5 py-2.5 transition ${
                  isStale ? 'opacity-60' : ''
                }`}
              >
                <MiniAvatar
                  config={user.avatarConfig}
                  fallbackColor={user.avatarColor}
                  size={52}
                  cropHead={true}
                  title={user.name}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display truncate text-xl font-bold text-white">
                      {user.name.split(' ')[0]}
                    </span>
                    <span
                      className="shrink-0 rounded-[2px] border-2 px-2 py-0.5 text-sm font-bold"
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
                      <MapPin className="h-4 w-4 shrink-0 text-accent" />
                      <span className="truncate">
                        {roomCode}
                        {roomMeta ? ` · ${roomMeta.buildingLabel}` : ''}
                        {floorName
                          ? ` · ${floorName === 'Térreo' ? 'Térreo' : floorName.replace(' Andar', '')}`
                          : ''}
                      </span>
                    </span>
                    <span
                      className={`font-mono-num inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
                        isStale ? 'text-warn' : 'text-slate-400'
                      }`}
                    >
                      {isStale && <Clock className="h-3.5 w-3.5" />}
                      {updatedLabel}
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

export function KioskPage(props: KioskPageProps) {
  return (
    <KioskErrorBoundary>
      <KioskPageContent {...props} />
    </KioskErrorBoundary>
  );
}
