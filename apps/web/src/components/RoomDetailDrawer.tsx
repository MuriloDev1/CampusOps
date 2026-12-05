import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  MapPin,
  Monitor,
  PenTool,
  Projector,
  Tv,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  ROOM_EQUIPMENT_LABELS,
  ROOM_TYPE_LABELS,
  STATUS_METADATA,
  type RoomDTO,
  type ScheduleEventDTO,
  type ShiftHandoffDTO,
  type UserDTO,
} from '@campusops/shared';
import { VISUAL_STATE_COLORS, getRoomVisualState } from '../pixi/iso.js';

interface RoomDetailDrawerProps {
  room: RoomDTO | null;
  floorName: string | null;
  activeUser: UserDTO | null;
  handoffs: ShiftHandoffDTO[];
  schedules: ScheduleEventDTO[];
  busyAction: string | null;
  onClose: () => void;
  onMoveHere: (room: RoomDTO) => void;
  onOpenNewHandoff: (roomId: string) => void;
  onAssumeHandoff: (handoffId: string) => void;
  onResolveHandoff: (handoffId: string) => void;
  onAssumeSchedule: (scheduleId: string) => void;
  onCompleteSchedule: (scheduleId: string) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function EquipmentIcon({ equipment }: { equipment: RoomDTO['equipment'] }) {
  if (equipment === 'TV') return <Tv className="h-4 w-4 text-sky-400" />;
  if (equipment === 'PROJECTOR') return <Projector className="h-4 w-4 text-amber-400" />;
  return <PenTool className="h-4 w-4 text-slate-300" />;
}

export function RoomDetailDrawer({
  room,
  floorName,
  activeUser,
  handoffs,
  schedules,
  busyAction,
  onClose,
  onMoveHere,
  onOpenNewHandoff,
  onAssumeHandoff,
  onResolveHandoff,
  onAssumeSchedule,
  onCompleteSchedule,
}: RoomDetailDrawerProps) {
  if (!room) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center">
        <MapPin className="mb-2 h-8 w-8 text-slate-600" />
        <p className="text-sm font-semibold text-slate-300">Nenhuma sala selecionada</p>
        <p className="mt-1 max-w-[240px] text-xs text-slate-500">
          Clique em qualquer sala no mapa isométrico para mover em 1 clique e ver equipamentos,
          técnicos, alertas de turno e agendamentos.
        </p>
      </div>
    );
  }

  const visualState = getRoomVisualState(room);
  const stateMeta = VISUAL_STATE_COLORS[visualState];
  const isActiveUserHere = activeUser?.currentRoomId === room.id;
  const roomHandoffs = handoffs.filter((h) => h.roomId === room.id);
  const roomSchedules = schedules.filter((s) => s.roomId === room.id);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {/* Cabeçalho da sala */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-sky-300">
                {room.code}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: `${stateMeta.hex}22`,
                  color: stateMeta.hex,
                }}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    visualState === 'HANDOFF_ALERT' ? 'animate-pulse' : ''
                  }`}
                  style={{ backgroundColor: stateMeta.hex }}
                />
                {stateMeta.label}
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-white">{room.name}</h3>
            <p className="text-xs text-slate-400">
              {floorName ?? 'Andar'} · {room.block} · {ROOM_TYPE_LABELS[room.type]}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
            title="Fechar detalhes da sala"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Metadados estruturais */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-2">
            <EquipmentIcon equipment={room.equipment} />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Equipamento</p>
              <p className="text-xs font-semibold text-slate-200">
                {ROOM_EQUIPMENT_LABELS[room.equipment]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-2">
            {room.isComputerLab ? (
              <Monitor className="h-4 w-4 text-indigo-400" />
            ) : (
              <Users className="h-4 w-4 text-emerald-400" />
            )}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Capacidade</p>
              <p className="text-xs font-semibold text-slate-200">
                {room.capacity} {room.isComputerLab ? 'estações' : 'lugares'}
              </p>
            </div>
          </div>
        </div>

        {/* Ações rápidas da sala */}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isActiveUserHere || busyAction === `move:${room.id}`}
            onClick={() => onMoveHere(room)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              isActiveUserHere
                ? 'cursor-default border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-60'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {isActiveUserHere ? 'Você está nesta sala' : 'Mover para cá'}
          </button>

          <button
            type="button"
            onClick={() => onOpenNewHandoff(room.id)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/20"
          >
            <ClipboardPlus className="h-3.5 w-3.5" />
            Passagem de Turno
          </button>
        </div>
      </div>

      {/* Técnicos presentes no local */}
      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Users className="h-3.5 w-3.5 text-sky-400" />
          Técnicos no local ({room.users?.length ?? 0})
        </h4>
        {(room.users?.length ?? 0) === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs text-slate-500">
            Nenhum técnico atuando nesta sala no momento.
          </p>
        ) : (
          <div className="space-y-1.5">
            {room.users?.map((tech) => {
              const statusMeta = STATUS_METADATA[tech.status];
              return (
                <div
                  key={tech.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: tech.avatarColor }}
                    />
                    <div>
                      <p className="text-xs font-semibold text-white">{tech.name}</p>
                      {tech.statusText && (
                        <p className="text-[11px] text-slate-400">“{tech.statusText}”</p>
                      )}
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: `${statusMeta.colorHex}22`,
                      color: statusMeta.colorHex,
                    }}
                  >
                    {statusMeta.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chamados de Passagem de Turno da sala */}
      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
          Passagem de Turno ({roomHandoffs.length})
        </h4>
        {roomHandoffs.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs text-slate-500">
            Nenhum card de turno aberto para esta sala.
          </p>
        ) : (
          <div className="space-y-2">
            {roomHandoffs.map((handoff) => (
              <div
                key={handoff.id}
                className="rounded-xl border border-red-500/35 bg-red-950/20 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      handoff.status === 'OPEN'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {handoff.status === 'OPEN' ? 'Aberto' : 'Em andamento'}
                  </span>
                  {handoff.assignedTo && (
                    <span className="text-[11px] text-slate-300">
                      Com {handoff.assignedTo.name.split(' ')[0]}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-semibold text-white">{handoff.problem}</p>
                <p className="mt-1 text-[11px] text-slate-300">
                  <span className="font-semibold text-slate-400">Já feito:</span>{' '}
                  {handoff.alreadyTried}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-200/90">
                  <span className="font-semibold text-amber-400">Próximo passo:</span>{' '}
                  {handoff.nextStep}
                </p>
                <div className="mt-2.5 flex gap-2">
                  {handoff.status === 'OPEN' && (
                    <button
                      type="button"
                      disabled={busyAction === `handoff:${handoff.id}`}
                      onClick={() => onAssumeHandoff(handoff.id)}
                      className="flex-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
                    >
                      Assumir
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyAction === `handoff:${handoff.id}`}
                    onClick={() => onResolveHandoff(handoff.id)}
                    className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-60"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Agendamentos do dia nesta sala */}
      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
          Agendamentos de Hoje ({roomSchedules.length})
        </h4>
        {roomSchedules.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs text-slate-500">
            Sem agendamentos vinculados a esta sala hoje.
          </p>
        ) : (
          <div className="space-y-2">
            {roomSchedules.map((ev) => (
              <div
                key={ev.id}
                className={`rounded-xl border p-3 ${
                  ev.requiresTiPrep && ev.prepStatus === 'PENDING'
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : 'border-slate-800 bg-slate-950/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-sky-300">
                    {formatTime(ev.startsAt)} – {formatTime(ev.endsAt)}
                  </span>
                  {ev.requiresTiPrep && (
                    <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      Preparo TI
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-semibold text-white">{ev.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{ev.description}</p>

                {ev.requiresTiPrep && (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    {ev.prepStatus === 'PENDING' ? (
                      <button
                        type="button"
                        disabled={busyAction === `schedule:${ev.id}`}
                        onClick={() => onAssumeSchedule(ev.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Assumir Preparo
                      </button>
                    ) : ev.prepStatus === 'ASSUMED' ? (
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-[11px] text-sky-300">
                          Assumido por {ev.preparedBy?.name.split(' ')[0] ?? 'TI'}
                        </span>
                        <button
                          type="button"
                          disabled={busyAction === `schedule:${ev.id}`}
                          onClick={() => onCompleteSchedule(ev.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Concluir
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Preparo concluído
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
