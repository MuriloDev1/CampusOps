import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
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
} from '@campusops/shared';
import { fetchHandoffs } from '../lib/api.js';

interface HandoffBoardProps {
  floors: FloorWithRoomsDTO[];
  handoffs: ShiftHandoffDTO[];
  initialRoomId?: string | null;
  forceOpenFormToken?: number;
  busyAction: string | null;
  onCreateHandoff: (payload: Omit<CreateHandoffPayload, 'createdById'>) => Promise<boolean>;
  onAssumeHandoff: (handoffId: string) => void;
  onResolveHandoff: (handoffId: string) => void;
  onFocusRoom: (roomId: string, floorId: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  return `há ${hours}h`;
}

export function HandoffBoard({
  floors,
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
  const [showForm, setShowForm] = useState(false);
  const [roomId, setRoomId] = useState(initialRoomId || firstRoomId);
  const [problem, setProblem] = useState('');
  const [alreadyTried, setAlreadyTried] = useState('');
  const [nextStep, setNextStep] = useState('');

  const [showResolved, setShowResolved] = useState(false);
  const [resolvedCards, setResolvedCards] = useState<ShiftHandoffDTO[]>([]);
  const [loadingResolved, setLoadingResolved] = useState(false);

  useEffect(() => {
    if (initialRoomId) {
      setRoomId(initialRoomId);
    } else if (!roomId && firstRoomId) {
      setRoomId(firstRoomId);
    }
  }, [initialRoomId, firstRoomId, roomId]);

  useEffect(() => {
    if (forceOpenFormToken > 0) {
      setShowForm(true);
    }
  }, [forceOpenFormToken]);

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
    if (!roomId || !problem.trim() || !alreadyTried.trim() || !nextStep.trim()) return;

    const ok = await onCreateHandoff({
      roomId,
      problem: problem.trim(),
      alreadyTried: alreadyTried.trim(),
      nextStep: nextStep.trim(),
    });

    if (ok) {
      setProblem('');
      setAlreadyTried('');
      setNextStep('');
      setShowForm(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto pr-1">
      {/* Cabeçalho e botão criar */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">Mural de Passagem de Turno</h3>
          <p className="text-[11px] text-slate-400">
            {handoffs.length} chamado(s) aberto(s) entre turnos
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
            showForm
              ? 'border border-slate-700 bg-slate-800 text-slate-200'
              : 'bg-red-600 text-white hover:bg-red-500'
          }`}
        >
          {showForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              Cancelar
            </>
          ) : (
            <>
              <ClipboardPlus className="h-3.5 w-3.5" />
              Novo Card
            </>
          )}
        </button>
      </div>

      {/* Formulário rápido de criação */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-red-500/40 bg-slate-950/90 p-3.5 shadow-lg"
        >
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-300">
              Sala (pisca alerta vermelho no mapa)
            </label>
            <select
              required
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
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
            <label className="mb-1 block text-[11px] font-semibold text-slate-300">
              Problema / O que aconteceu
            </label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder="Ex.: TV da parede sem sinal HDMI após aula da manhã."
              className="w-full resize-none rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-300">
              O que JÁ foi feito / testado
            </label>
            <textarea
              required
              rows={2}
              value={alreadyTried}
              onChange={(e) => setAlreadyTried(e.target.value)}
              placeholder="Ex.: Cabo HDMI substituído e validado na entrada HDMI 2."
              className="w-full resize-none rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-300">
              Próximo passo recomendado
            </label>
            <textarea
              required
              rows={2}
              value={nextStep}
              onChange={(e) => setNextStep(e.target.value)}
              placeholder="Ex.: Testar com notebook reserva para isolar extensor da canaleta."
              className="w-full resize-none rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busyAction === 'handoff:create'}
            className="w-full rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white transition hover:bg-red-500 disabled:opacity-60"
          >
            {busyAction === 'handoff:create' ? 'Publicando card…' : 'Publicar Passagem de Turno'}
          </button>
        </form>
      )}

      {/* Lista de cards abertos / em andamento */}
      {handoffs.length === 0 ? (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-5 text-center">
          <CheckCircle2 className="mx-auto mb-1.5 h-7 w-7 text-emerald-400" />
          <p className="text-xs font-semibold text-emerald-200">
            Nenhuma pendência de passagem de turno aberta!
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {handoffs.map((card) => {
            const isOpen = card.status === 'OPEN';
            return (
              <article
                key={card.id}
                className={`rounded-xl border p-3.5 transition ${
                  isOpen
                    ? 'border-red-500/45 bg-red-950/20'
                    : 'border-sky-500/35 bg-slate-950/75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (card.room) onFocusRoom(card.room.id, card.room.floorId);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-bold text-sky-300 transition hover:bg-slate-700"
                    title="Ver sala no mapa"
                  >
                    <MapPin className="h-3 w-3" />
                    {card.room?.code ?? 'Sala'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isOpen
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {isOpen && <AlertTriangle className="h-3 w-3 animate-pulse" />}
                      {isOpen ? 'Aberto' : 'Em andamento'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {formatRelativeTime(card.createdAt)}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs font-bold text-white">{card.problem}</p>

                <div className="mt-2 space-y-1.5 rounded-lg bg-slate-900/80 p-2.5 text-[11px]">
                  <p className="text-slate-300">
                    <span className="font-semibold text-slate-400">Já testado:</span>{' '}
                    {card.alreadyTried}
                  </p>
                  <p className="text-amber-200/95">
                    <span className="font-semibold text-amber-400">Próximo passo:</span>{' '}
                    {card.nextStep}
                  </p>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Aberto por <strong className="text-slate-200">{card.createdBy?.name.split(' ')[0] ?? 'TI'}</strong>
                    {card.assignedTo && (
                      <>
                        {' '}· Assumido por{' '}
                        <strong className="text-sky-300">{card.assignedTo.name.split(' ')[0]}</strong>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={busyAction === `handoff:${card.id}`}
                    onClick={() => onAssumeHandoff(card.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {card.assignedTo ? 'Reassumir' : 'Assumir'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === `handoff:${card.id}`}
                    onClick={() => onResolveHandoff(card.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Concluir
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Histórico de concluídos */}
      <div className="border-t border-slate-800/80 pt-2">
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
                  className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-2.5 text-xs opacity-80"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-slate-300">
                      {card.room?.code ?? 'Sala'}
                    </span>
                    <span className="text-emerald-400">
                      Resolvido por {card.resolvedBy?.name.split(' ')[0] ?? 'TI'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{card.problem}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
