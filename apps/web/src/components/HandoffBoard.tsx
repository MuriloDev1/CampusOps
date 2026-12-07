import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPlus,
  History,
  MapPin,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CreateHandoffPayload,
  FloorWithRoomsDTO,
  ShiftHandoffDTO,
  UserDTO,
} from '@campusops/shared';
import { fetchHandoffs } from '../lib/api.js';
import { getHandoffAgeInfo } from '../lib/statusTokens.js';
import { MiniAvatar } from './MiniAvatar.js';

const COMMON_PROBLEM_CHIPS = [
  'Sem sinal HDMI',
  'Projetor não liga',
  'Áudio sem som',
  'Sem internet / rede',
  'PC não inicia',
  'Microfone falhando',
] as const;

const HOLD_TO_RESOLVE_MS = 650;

interface HoldResolveButtonProps {
  disabled: boolean;
  onConfirm: () => void;
}

/**
 * Exige pressionar-e-segurar (~650ms) para concluir o card, prevenindo toques acidentais
 * sem alterar a regra de conclusão existente.
 */
function HoldResolveButton({ disabled, onConfirm }: HoldResolveButtonProps) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef(false);

  const cancelHold = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
    firedRef.current = false;
  };

  const startHold = () => {
    if (disabled) return;
    cancelHold();
    startRef.current = performance.now();
    firedRef.current = false;

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - startRef.current) / HOLD_TO_RESOLVE_MS);
      setProgress(ratio);
      if (ratio >= 1 && !firedRef.current) {
        firedRef.current = true;
        rafRef.current = null;
        setProgress(0);
        onConfirm();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
          e.preventDefault();
          onConfirm();
        }
      }}
      title="Pressione e segure para concluir"
      className="btn-hard relative flex-1 overflow-hidden border-2 border-line bg-ink-900 px-3 py-2 text-xs font-semibold text-slate-200 transition select-none hover:border-ok hover:text-white disabled:opacity-50"
    >
      <span
        className="pointer-events-none absolute inset-y-0 left-0 bg-ok/35 transition-none"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        <CheckCircle2 className="h-3.5 w-3.5 text-ok" />
        {progress > 0 ? 'Segurando…' : 'Segure p/ concluir'}
      </span>
    </button>
  );
}

interface HandoffBoardProps {
  floors: FloorWithRoomsDTO[];
  users: UserDTO[];
  handoffs: ShiftHandoffDTO[];
  initialRoomId?: string | null;
  forceOpenFormToken?: number;
  busyAction: string | null;
  onCreateHandoff: (payload: Omit<CreateHandoffPayload, 'createdById'>) => Promise<boolean>;
  onAssumeHandoff: (handoffId: string) => void;
  onResolveHandoff: (handoffId: string) => void;
  onFocusRoom: (roomId: string, floorId: string) => void;
}

export function HandoffBoard({
  floors,
  users,
  handoffs,
  initialRoomId,
  forceOpenFormToken = 0,
  busyAction,
  onCreateHandoff,
  onAssumeHandoff,
  onResolveHandoff,
  onFocusRoom,
}: HandoffBoardProps) {
  const firstRoomId = floors[0]?.rooms[0]?.id ?? '';
  const [showSheet, setShowSheet] = useState(false);
  const [roomId, setRoomId] = useState(initialRoomId || firstRoomId);
  const [problem, setProblem] = useState('');
  const [alreadyTried, setAlreadyTried] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [expandedTried, setExpandedTried] = useState<Record<string, boolean>>({});

  const [showResolved, setShowResolved] = useState(false);
  const [resolvedCards, setResolvedCards] = useState<ShiftHandoffDTO[]>([]);
  const [loadingResolved, setLoadingResolved] = useState(false);

  const userById = useMemo(() => {
    const map = new Map<string, UserDTO>();
    for (const u of users) {
      map.set(u.id, u);
    }
    return map;
  }, [users]);

  useEffect(() => {
    if (initialRoomId) {
      setRoomId(initialRoomId);
    } else if (!roomId && firstRoomId) {
      setRoomId(firstRoomId);
    }
  }, [initialRoomId, firstRoomId, roomId]);

  useEffect(() => {
    if (forceOpenFormToken > 0) {
      if (initialRoomId) setRoomId(initialRoomId);
      setShowSheet(true);
    }
  }, [forceOpenFormToken, initialRoomId]);

  const handleToggleResolved = async () => {
    const next = !showResolved;
    setShowResolved(next);
    if (next) {
      setLoadingResolved(true);
      try {
        const list = await fetchHandoffs({ status: 'RESOLVED' });
        setResolvedCards(list.slice(0, 10));
      } catch {
        setResolvedCards([]);
      } finally {
        setLoadingResolved(false);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!roomId || problem.trim().length < 3) return;

    // Campos "já testado" e "próximo passo" opcionais na UI, mantendo contrato API intacto
    const ok = await onCreateHandoff({
      roomId,
      problem: problem.trim(),
      alreadyTried: alreadyTried.trim() || 'Ainda não testado',
      nextStep: nextStep.trim() || 'Verificar no local',
    });

    if (ok) {
      setProblem('');
      setAlreadyTried('');
      setNextStep('');
      setShowSheet(false);
    }
  };

  const toggleTriedExpanded = (cardId: string) => {
    setExpandedTried((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      {/* Cabeçalho + CTA neutro em accent (teal) */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-white">Passagem de turno</h3>
          {handoffs.length > 0 && (
            <p className="font-mono-num text-xs text-slate-400">
              {handoffs.length} ativo(s)
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (initialRoomId) setRoomId(initialRoomId);
            setShowSheet(true);
          }}
          className="btn-hard inline-flex items-center gap-1.5 border-2 border-accent bg-accent px-3 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong"
        >
          <ClipboardPlus className="h-3.5 w-3.5" />
          Novo card
        </button>
      </div>

      {/* Lista de cards abertos / em andamento */}
      {handoffs.length === 0 ? (
        <div className="panel-inset p-5 text-center">
          <CheckCircle2 className="mx-auto mb-1.5 h-6 w-6 text-ok" />
          <p className="text-xs font-semibold text-slate-300">
            Nenhuma pendência de turno aberta.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {handoffs.map((card) => {
            const isOpen = card.status === 'OPEN';
            const age = getHandoffAgeInfo(card.createdAt);
            const isTriedOpen = Boolean(expandedTried[card.id]);
            const authorUser = card.createdBy ? userById.get(card.createdBy.id) : undefined;
            const assigneeUser = card.assignedTo ? userById.get(card.assignedTo.id) : undefined;

            return (
              <article
                key={card.id}
                className={`rounded-[3px] border-2 bg-ink-800 p-3.5 ${
                  isOpen ? 'border-alert' : 'border-onsite'
                }`}
              >
                {/* Linha superior: sala + estado + idade em destaque mono */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (card.room) onFocusRoom(card.room.id, card.room.floorId);
                      }}
                      className="font-mono-num inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-950 px-2 py-0.5 text-xs font-bold text-white transition hover:border-accent"
                      title="Ver sala no mapa"
                    >
                      <MapPin className="h-3 w-3 text-accent" />
                      {card.room?.code ?? 'Sala'}
                    </button>

                    <span
                      className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold ${
                        isOpen
                          ? 'bg-alert/20 text-alert'
                          : 'bg-onsite/20 text-onsite'
                      }`}
                    >
                      {isOpen ? '! Aberto' : '▲ Em andamento'}
                    </span>
                  </div>

                  {/* Idade em destaque mono (<4h neutro, 4-24h warn, >24h alert PARADO) */}
                  <span
                    className={`font-mono-num inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-xs font-bold ${
                      age.severity === 'alert'
                        ? 'border-alert bg-alert text-ink-950'
                        : age.severity === 'warn'
                          ? 'border-warn bg-warn text-ink-950'
                          : 'border-line bg-ink-950 text-slate-300'
                    }`}
                  >
                    {age.label}
                    {age.isStalled && <span>· PARADO</span>}
                  </span>
                </div>

                {/* 1. Título / Problema */}
                <p className="mt-2.5 text-sm font-bold leading-snug text-white">
                  {card.problem}
                </p>

                {/* 2. Próximo passo */}
                <div className="mt-2 rounded-[3px] border border-line bg-ink-950 px-2.5 py-2 text-xs">
                  <span className="font-display font-bold text-accent">Próximo passo: </span>
                  <span className="text-slate-100">{card.nextStep}</span>
                </div>

                {/* 3. "Já testado" recolhido (expande ao toque) */}
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => toggleTriedExpanded(card.id)}
                    aria-expanded={isTriedOpen}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 transition hover:text-slate-200"
                  >
                    {isTriedOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    Já testado
                  </button>
                  {isTriedOpen && (
                    <p className="mt-1 rounded-[3px] border border-line bg-ink-900 px-2.5 py-2 text-xs text-slate-300">
                      {card.alreadyTried}
                    </p>
                  )}
                </div>

                {/* Rodapé com mini-avatares (aberto por / assumido por) */}
                <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-line pt-2 text-[11px] text-slate-400">
                  {card.createdBy && (
                    <span className="inline-flex items-center gap-1.5">
                      <MiniAvatar
                        config={authorUser?.avatarConfig}
                        fallbackColor={card.createdBy.avatarColor}
                        size={20}
                        title={card.createdBy.name}
                      />
                      <span>
                        Aberto por{' '}
                        <strong className="text-slate-200">
                          {card.createdBy.name.split(' ')[0]}
                        </strong>
                      </span>
                    </span>
                  )}

                  {card.assignedTo && (
                    <span className="inline-flex items-center gap-1.5">
                      <MiniAvatar
                        config={assigneeUser?.avatarConfig}
                        fallbackColor={card.assignedTo.avatarColor}
                        size={20}
                        title={card.assignedTo.name}
                      />
                      <span>
                        Com{' '}
                        <strong className="text-onsite">
                          {card.assignedTo.name.split(' ')[0]}
                        </strong>
                      </span>
                    </span>
                  )}
                </div>

                {/* Ações: Assumir (primária) + Concluir (pressionar e segurar) */}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={busyAction === `handoff:${card.id}`}
                    onClick={() => onAssumeHandoff(card.id)}
                    className="btn-hard inline-flex flex-1 items-center justify-center gap-1.5 border-2 border-accent bg-accent px-3 py-2 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {card.assignedTo ? 'Reassumir' : 'Assumir'}
                  </button>

                  <HoldResolveButton
                    disabled={busyAction === `handoff:${card.id}`}
                    onConfirm={() => onResolveHandoff(card.id)}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Histórico de concluídos */}
      <div className="border-t-2 border-line pt-2">
        <button
          type="button"
          onClick={() => void handleToggleResolved()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-slate-200"
        >
          <History className="h-3.5 w-3.5" />
          {showResolved ? 'Ocultar histórico resolvido' : 'Ver concluídos recentes'}
        </button>

        {showResolved && (
          <div className="mt-2 space-y-2">
            {loadingResolved ? (
              <p className="text-xs text-slate-500">Carregando histórico…</p>
            ) : resolvedCards.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum card concluído ainda.</p>
            ) : (
              resolvedCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-[3px] border border-line bg-ink-950 p-2.5 text-xs opacity-85"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono-num font-bold text-slate-300">
                      {card.room?.code ?? 'Sala'}
                    </span>
                    <span className="text-ok">
                      ● Resolvido por {card.resolvedBy?.name.split(' ')[0] ?? 'TI'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{card.problem}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom Sheet "Novo Card" */}
      {showSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-handoff-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSheet(false);
          }}
        >
          <form
            onSubmit={handleSubmit}
            className="panel-surface flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b-2 border-line bg-ink-950 px-4 py-3">
              <div>
                <h3 id="new-handoff-title" className="font-display text-base font-bold text-white">
                  Novo card de passagem
                </h3>
                <p className="text-xs text-slate-400">
                  Sinaliza a sala no mapa para o próximo turno
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSheet(false)}
                className="rounded-[3px] border-2 border-line bg-ink-800 p-1 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 overflow-y-auto p-4">
              <div>
                <label className="font-display mb-1 block text-xs font-bold text-slate-200">
                  Sala
                </label>
                <select
                  required
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-2 text-xs font-semibold text-white focus:border-accent focus:outline-none"
                >
                  {floors.map((floor) => (
                    <optgroup key={floor.id} label={floor.name}>
                      {floor.rooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          {room.code} — {room.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-display mb-1.5 block text-xs font-bold text-slate-200">
                  Problema
                </label>
                {/* Chips de problemas comuns */}
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {COMMON_PROBLEM_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setProblem(chip)}
                      className={`rounded-[3px] border px-2 py-1 text-[11px] font-semibold transition ${
                        problem === chip
                          ? 'border-accent bg-ink-800 text-accent'
                          : 'border-line bg-ink-950 text-slate-300 hover:border-accent hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  required
                  minLength={3}
                  rows={2}
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  placeholder="Descreva o defeito ou pendência…"
                  className="w-full resize-none rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="font-display mb-1 block text-xs font-bold text-slate-300">
                  Próximo passo <span className="font-sans font-normal text-slate-500">(opcional)</span>
                </label>
                <textarea
                  rows={2}
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  placeholder="Ex.: Testar adaptador USB-C ou cabo reserva"
                  className="w-full resize-none rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="font-display mb-1 block text-xs font-bold text-slate-300">
                  Já testado <span className="font-sans font-normal text-slate-500">(opcional)</span>
                </label>
                <textarea
                  rows={2}
                  value={alreadyTried}
                  onChange={(e) => setAlreadyTried(e.target.value)}
                  placeholder="Ex.: Cabo HDMI substituído e validado na entrada 2"
                  className="w-full resize-none rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t-2 border-line bg-ink-950 px-4 py-3">
              <button
                type="button"
                onClick={() => setShowSheet(false)}
                className="btn-hard border-2 border-line bg-ink-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction === 'handoff:create' || problem.trim().length < 3}
                className="btn-hard border-2 border-accent bg-accent px-4 py-2 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-50"
              >
                {busyAction === 'handoff:create' ? 'Publicando…' : 'Publicar card'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
