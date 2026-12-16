import { useEffect, useState } from 'react';
import {
  Armchair,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardPlus,
  GraduationCap,
  MapPin,
  Monitor,
  PenTool,
  Projector,
  Sparkles,
  Tv,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_CATEGORY_LABELS,
  ROOM_EQUIPMENT_LABELS,
  ROOM_TYPE_LABELS,
  type KnowledgeEntryDTO,
  type RoomDTO,
  type ScheduleEventDTO,
  type ShiftHandoffDTO,
  type UserDTO,
} from '@campusops/shared';
import {
  formatTiKeywordTag,
  getScheduleCategory,
  parseScheduleMetaFields,
} from '../lib/scheduleMeta.js';
import {
  STATUS_PRESENTATION,
  formatCompactRoomLabel,
  getHandoffAgeInfo,
  getRoomFurnitureSpec,
} from '../lib/statusTokens.js';
import { VISUAL_STATE_COLORS, buildRoomAlertMap, getRoomVisualState } from '../pixi/iso.js';

interface RoomDetailDrawerProps {
  room: RoomDTO | null;
  floorName: string | null;
  activeUser: UserDTO | null;
  handoffs: ShiftHandoffDTO[];
  schedules: ScheduleEventDTO[];
  knowledgeEntries?: KnowledgeEntryDTO[];
  busyAction: string | null;
  onClose: () => void;
  onMoveHere: (room: RoomDTO) => void;
  onOpenNewHandoff: (roomId: string) => void;
  onOpenKnowledge?: (entryId?: string, roomId?: string) => void;
  onAssumeHandoff: (handoffId: string) => void;
  onResolveHandoff: (handoffId: string) => void;
  onAssumeSchedule: (scheduleId: string, moveTechnician?: boolean) => void;
  onCompleteSchedule: (scheduleId: string) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function EquipmentIcon({ equipment }: { equipment: RoomDTO['equipment'] }) {
  if (equipment === 'TV') return <Tv className="h-4 w-4 text-accent" />;
  if (equipment === 'PROJECTOR') return <Projector className="h-4 w-4 text-accent" />;
  return <PenTool className="h-4 w-4 text-slate-300" />;
}

export function RoomDetailDrawer({
  room,
  floorName,
  activeUser,
  handoffs,
  schedules,
  knowledgeEntries,
  busyAction,
  onClose,
  onMoveHere,
  onOpenNewHandoff,
  onOpenKnowledge,
  onAssumeHandoff,
  onResolveHandoff,
  onAssumeSchedule,
  onCompleteSchedule,
}: RoomDetailDrawerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!room) {
    return (
      <div className="panel-inset flex h-full flex-col items-center justify-center p-6 text-center">
        <MapPin className="mb-2 h-7 w-7 text-slate-500" />
        <p className="font-display text-sm font-bold text-slate-200">Nenhuma sala selecionada</p>
        <p className="mt-1 max-w-[240px] text-xs text-slate-400">
          Toque em uma sala no mapa para consultar a ficha técnica, técnicos presentes, defeitos
          abertos e agendamentos do dia.
        </p>
      </div>
    );
  }

  const alertMap = buildRoomAlertMap(handoffs);
  const alertMeta = alertMap.get(room.id);
  const visualState = getRoomVisualState(room, alertMeta);
  const stateMeta = VISUAL_STATE_COLORS[visualState];
  const furnitureSpec = getRoomFurnitureSpec(room.type, room.isComputerLab);
  const isActiveUserHere = activeUser?.currentRoomId === room.id;
  const roomHandoffs = handoffs.filter((h) => h.roomId === room.id);
  const roomSchedules = schedules.filter((s) => s.roomId === room.id);
  const roomKnowledge = (knowledgeEntries ?? []).filter((entry) => entry.roomId === room.id);

  const currentReservation = roomSchedules.find((s) => {
    const start = new Date(s.startsAt).getTime();
    const end = new Date(s.endsAt).getTime();
    return nowMs >= start && nowMs <= end;
  });
  const nextReservation = roomSchedules.find((s) => new Date(s.startsAt).getTime() > nowMs);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {/* Cabeçalho + Ficha Técnica da Sala */}
      <div className="panel-inset p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num rounded-[3px] border border-line bg-ink-950 px-2 py-0.5 text-sm font-bold text-white">
                {formatCompactRoomLabel(room)}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[11px] font-bold"
                style={{
                  borderColor: visualState === 'FREE' ? '#2A3A52' : stateMeta.hex,
                  color: visualState === 'FREE' ? '#94A3B8' : stateMeta.hex,
                  backgroundColor: '#080C14',
                }}
              >
                <span>
                  {visualState === 'HANDOFF_ALERT'
                    ? '!'
                    : visualState === 'PREP_PENDING'
                      ? '◆'
                      : visualState === 'TECH_ACTIVE'
                        ? '▲'
                        : '○'}
                </span>
                {stateMeta.label}
              </span>
            </div>
            <h3 className="font-display mt-1.5 text-base font-bold text-white">{room.name}</h3>
            <p className="text-xs text-slate-400">
              {floorName ?? 'Andar'} · {room.block}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-[3px] border border-line bg-ink-900 p-1 text-slate-400 transition hover:border-slate-400 hover:text-white"
            title="Fechar sala"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Ficha Técnica escaneável (4 campos claros) */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-[3px] border border-line bg-ink-900 px-2.5 py-2">
            <p className="text-[11px] text-slate-400">Tipo de sala</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-white">
              {room.isComputerLab ? (
                <Monitor className="h-3.5 w-3.5 shrink-0 text-accent" />
              ) : (
                <Armchair className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              )}
              <span className="truncate">{ROOM_TYPE_LABELS[room.type]}</span>
            </p>
          </div>

          <div className="rounded-[3px] border border-line bg-ink-900 px-2.5 py-2">
            <p className="text-[11px] text-slate-400">Equipamento</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-white">
              <EquipmentIcon equipment={room.equipment} />
              <span>{ROOM_EQUIPMENT_LABELS[room.equipment]}</span>
            </p>
          </div>

          <div className="rounded-[3px] border border-line bg-ink-900 px-2.5 py-2">
            <p className="text-[11px] text-slate-400">Mobiliário / bancada</p>
            <p className="mt-0.5 text-xs font-semibold leading-snug text-slate-100">
              {furnitureSpec.furnitureLabel}
            </p>
          </div>

          <div className="rounded-[3px] border border-line bg-ink-900 px-2.5 py-2">
            <p className="text-[11px] text-slate-400">Capacidade</p>
            <p className="font-mono-num mt-0.5 text-sm font-bold text-white">
              {room.capacity}{' '}
              <span className="font-sans text-xs font-medium text-slate-300">
                {furnitureSpec.unitLabel}
              </span>
            </p>
          </div>
        </div>

        {/* Ação de movimentação */}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={isActiveUserHere || busyAction === `move:${room.id}`}
            onClick={() => onMoveHere(room)}
            className={`btn-hard inline-flex flex-1 items-center justify-center gap-1.5 border-2 px-3 py-2 text-xs font-bold transition ${
              isActiveUserHere
                ? 'cursor-default border-ok bg-ink-900 text-ok'
                : 'border-accent bg-accent text-ink-950 hover:bg-accent-strong disabled:opacity-60'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {isActiveUserHere ? '● Você está aqui' : 'Mover para esta sala'}
          </button>
        </div>
      </div>

      {/* Defeitos / Pendências da Sala (ShiftHandoff) */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="font-display text-sm font-bold text-white">
            Defeitos e pendências
            {roomHandoffs.length > 0 && (
              <span className="font-mono-num ml-1.5 rounded-[2px] bg-alert px-1.5 py-0.5 text-xs text-ink-950">
                {roomHandoffs.length}
              </span>
            )}
          </h4>

          <button
            type="button"
            onClick={() => onOpenNewHandoff(room.id)}
            className="btn-hard inline-flex items-center gap-1 border-2 border-accent bg-ink-800 px-2.5 py-1 text-xs font-bold text-accent transition hover:bg-accent hover:text-ink-950"
          >
            <ClipboardPlus className="h-3.5 w-3.5" />
            Registrar defeito
          </button>
        </div>

        {roomHandoffs.length === 0 ? (
          <p className="rounded-[3px] border border-line bg-ink-950 px-3 py-2.5 text-xs text-slate-400">
            Nenhum defeito ou pendência aberta nesta sala.
          </p>
        ) : (
          <div className="space-y-2">
            {roomHandoffs.map((handoff) => {
              const age = getHandoffAgeInfo(handoff.createdAt);
              const isOpen = handoff.status === 'OPEN';
              return (
                <div
                  key={handoff.id}
                  className={`rounded-[3px] border-2 bg-ink-800 p-3 ${
                    isOpen ? 'border-alert' : 'border-onsite'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold ${
                        isOpen
                          ? 'bg-alert text-ink-950'
                          : 'bg-onsite/20 text-onsite'
                      }`}
                    >
                      {isOpen ? '! Aberto' : '▲ Em andamento'}
                    </span>
                    <span
                      className={`font-mono-num rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold ${
                        age.severity === 'alert'
                          ? 'bg-alert text-ink-950'
                          : age.severity === 'warn'
                            ? 'bg-warn text-ink-950'
                            : 'bg-ink-900 text-slate-300'
                      }`}
                    >
                      {age.label}
                      {age.isStalled ? ' · PARADO' : ''}
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-bold text-white">{handoff.problem}</p>
                  <p className="mt-1 text-xs text-slate-200">
                    <span className="font-semibold text-accent">Próximo passo:</span>{' '}
                    {handoff.nextStep}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Já testado: {handoff.alreadyTried}
                  </p>

                  <div className="mt-2.5 flex gap-2">
                    {isOpen && (
                      <button
                        type="button"
                        disabled={busyAction === `handoff:${handoff.id}`}
                        onClick={() => onAssumeHandoff(handoff.id)}
                        className="btn-hard flex-1 border-2 border-accent bg-accent px-2.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                      >
                        Assumir
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction === `handoff:${handoff.id}`}
                      onClick={() => onResolveHandoff(handoff.id)}
                      className="btn-hard flex-1 border-2 border-line bg-ink-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-ok hover:text-ok disabled:opacity-60"
                    >
                      Concluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Guias & Soluções desta Sala */}
      {roomKnowledge.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="font-display flex items-center gap-1.5 text-sm font-bold text-white">
              <BookOpen className="h-4 w-4 text-accent" />
              Guias &amp; Soluções desta Sala
              <span className="font-mono-num rounded-[2px] bg-accent/20 px-1.5 py-0.5 text-[11px] font-bold text-accent">
                {roomKnowledge.length}
              </span>
            </h4>
          </div>

          <div className="space-y-1.5">
            {roomKnowledge.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onOpenKnowledge?.(entry.id, room.id)}
                className="flex w-full items-center justify-between gap-2 rounded-[3px] border-2 border-line bg-ink-900 px-3 py-2 text-left transition hover:border-accent"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-[2px] border border-accent/40 bg-ink-950 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                      {KNOWLEDGE_CATEGORY_LABELS[entry.category]}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      {entry.steps.length} {entry.steps.length === 1 ? 'passo' : 'passos'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-white">{entry.title}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Técnicos no local */}
      <section>
        <h4 className="font-display mb-2 text-sm font-bold text-white">
          Técnicos no local
          {(room.users?.length ?? 0) > 0 && (
            <span className="font-mono-num ml-1.5 text-xs text-onsite">
              ({room.users?.length})
            </span>
          )}
        </h4>
        {(room.users?.length ?? 0) === 0 ? (
          <p className="rounded-[3px] border border-line bg-ink-950 px-3 py-2.5 text-xs text-slate-400">
            Nenhum técnico nesta sala agora.
          </p>
        ) : (
          <div className="space-y-1.5">
            {room.users?.map((tech) => {
              const pres = STATUS_PRESENTATION[tech.status];
              return (
                <div
                  key={tech.id}
                  className="flex items-center justify-between gap-2 rounded-[3px] border border-line bg-ink-950 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: tech.avatarColor }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{tech.name}</p>
                      {tech.statusText && (
                        <p className="truncate text-[11px] text-slate-400">“{tech.statusText}”</p>
                      )}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-[2px] border px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      borderColor: pres.colorHex,
                      color: pres.colorHex,
                      backgroundColor: '#0E1522',
                    }}
                  >
                    {pres.glyph} {pres.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Reservas de Hoje nesta Sala */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="font-display flex items-center gap-1.5 text-sm font-bold text-white">
            <CalendarClock className="h-4 w-4 text-warn" />
            Reservas de Hoje nesta Sala
            {roomSchedules.length > 0 && (
              <span className="font-mono-num text-xs text-slate-400">
                ({roomSchedules.length})
              </span>
            )}
          </h4>

          {currentReservation ? (
            <span className="rounded-[2px] bg-onsite px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
              ● Em aula agora
            </span>
          ) : nextReservation ? (
            <span className="font-mono-num rounded-[2px] border border-warn/60 bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-warn">
              Próx. {formatTime(nextReservation.startsAt)}
            </span>
          ) : (
            <span className="rounded-[2px] border border-ok/50 bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-ok">
              ○ Livre hoje
            </span>
          )}
        </div>

        {roomSchedules.length === 0 ? (
          <p className="rounded-[3px] border border-line bg-ink-950 px-3 py-2.5 text-xs text-slate-400">
            Sala livre hoje — nenhuma reserva ou aula registrada para este ambiente.
          </p>
        ) : (
          <div className="space-y-2">
            {roomSchedules.map((ev) => {
              const category = getScheduleCategory(ev);
              const meta = parseScheduleMetaFields(ev);
              const isTiPrep = category === 'TI_PREP';
              const isWellness = category === 'WELLNESS';
              const startMs = new Date(ev.startsAt).getTime();
              const endMs = new Date(ev.endsAt).getTime();
              const isNow = nowMs >= startMs && nowMs <= endMs;
              const isSoonPending =
                isTiPrep &&
                ev.prepStatus === 'PENDING' &&
                startMs > nowMs &&
                startMs - nowMs <= 60 * 60_000;
              const tags = isTiPrep
                ? Array.from(new Set(ev.matchedKeywords.map(formatTiKeywordTag)))
                : [];

              const displayTitle = ev.title.replace(/^Noturno\s*·\s*/i, '').trim();
              const isDuplicateTurma =
                Boolean(meta.turma) &&
                meta.turma!.trim().toLowerCase() === displayTitle.toLowerCase();
              const visibleTurma = isDuplicateTurma ? null : meta.turma;

              return (
                <div
                  key={ev.id}
                  className={`min-w-0 overflow-hidden rounded-[3px] border-2 bg-ink-800 p-3 ${
                    isNow
                      ? 'border-onsite'
                      : isSoonPending
                        ? 'border-warn'
                        : isTiPrep && ev.prepStatus === 'PENDING'
                          ? 'border-warn/70'
                          : isWellness
                            ? 'border-cyan-500/40'
                            : 'border-line'
                  }`}
                >
                  <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono-num font-bold text-slate-100">
                        {ev.timeRangeLabel ?? `${formatTime(ev.startsAt)}–${formatTime(ev.endsAt)}`}
                      </span>
                      {isNow && (
                        <span className="rounded-[2px] bg-onsite px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                          AGORA
                        </span>
                      )}
                    </div>
                    {isTiPrep ? (
                      <span
                        className={`shrink-0 rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold ${
                          ev.prepStatus === 'PENDING'
                            ? 'bg-warn text-ink-950'
                            : ev.prepStatus === 'ASSUMED'
                              ? 'bg-onsite/20 text-onsite'
                              : 'bg-ok/20 text-ok'
                        }`}
                      >
                        {ev.prepStatus === 'PENDING'
                          ? '◆ Preparo TI'
                          : ev.prepStatus === 'ASSUMED'
                            ? '▲ Em preparo'
                            : '● Pronto'}
                      </span>
                    ) : isWellness ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-cyan-500/50 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                        <Sparkles className="h-2.5 w-2.5" />
                        Bem-Estar / Limpeza
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                        ○ Aula
                      </span>
                    )}
                  </div>
                  <p
                    className="mt-1.5 line-clamp-2 break-words [overflow-wrap:anywhere] text-xs font-bold leading-snug text-white"
                    title={displayTitle}
                  >
                    {displayTitle}
                  </p>

                  {(visibleTurma || meta.solicitante || meta.responsavel || meta.extra) && (
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1 text-[10px]">
                      {visibleTurma && (
                        <span
                          className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-200"
                          title={visibleTurma}
                        >
                          <GraduationCap className="h-2.5 w-2.5 shrink-0 text-accent" />
                          <span className="truncate">{visibleTurma}</span>
                        </span>
                      )}
                      {meta.solicitante && (
                        <span
                          className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-300"
                          title={meta.solicitante}
                        >
                          <User className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                          <span className="truncate">{meta.solicitante}</span>
                        </span>
                      )}
                      {meta.responsavel && (
                        <span
                          className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-slate-400"
                          title={meta.responsavel}
                        >
                          <Building2 className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                          <span className="truncate">{meta.responsavel}</span>
                        </span>
                      )}
                      {meta.extra && (
                        <p className="w-full break-words [overflow-wrap:anywhere] text-[11px] text-slate-400">
                          {meta.extra}
                        </p>
                      )}
                    </div>
                  )}

                  {tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[2px] border border-warn/40 bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-warn"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {isTiPrep && (
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      {ev.prepStatus === 'PENDING' ? (
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onAssumeSchedule(ev.id, true)}
                          className="btn-hard inline-flex w-full items-center justify-center gap-1.5 border-2 border-accent bg-accent px-2.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Assumir Preparo
                        </button>
                      ) : ev.prepStatus === 'ASSUMED' ? (
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs text-onsite">
                            Assumido por {ev.preparedBy?.name.split(' ')[0] ?? 'TI'}
                          </span>
                          <button
                            type="button"
                            disabled={busyAction === `schedule:${ev.id}`}
                            onClick={() => onCompleteSchedule(ev.id)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-ok bg-ink-900 px-2.5 py-1 text-xs font-semibold text-ok hover:bg-ok hover:text-ink-950"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Marcar Pronto
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Preparo concluído
                          {ev.preparedBy ? ` · ${ev.preparedBy.name.split(' ')[0]}` : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
