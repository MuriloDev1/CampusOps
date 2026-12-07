import { Users } from 'lucide-react';
import type { FloorWithRoomsDTO, ShiftHandoffDTO } from '@campusops/shared';

interface FloorTabsProps {
  floors: FloorWithRoomsDTO[];
  handoffs: ShiftHandoffDTO[];
  activeFloorNumber: number;
  onSelectFloor: (floorNumber: number) => void;
  compact?: boolean;
}

export function FloorTabs({
  floors,
  handoffs,
  activeFloorNumber,
  onSelectFloor,
  compact = false,
}: FloorTabsProps) {
  return (
    <div className="flex items-center gap-2">
      {floors.map((floor) => {
        const isActive = floor.number === activeFloorNumber;
        const roomIds = new Set(floor.rooms.map((r) => r.id));
        const totalInFloor = floor.rooms.reduce((sum, r) => sum + (r.users?.length ?? 0), 0);
        const openAlertsInFloor = handoffs.filter(
          (h) => h.status === 'OPEN' && roomIds.has(h.roomId),
        ).length;

        return (
          <button
            key={floor.id}
            type="button"
            onClick={() => onSelectFloor(floor.number)}
            className={`btn-hard relative flex flex-1 items-center justify-between gap-2 border-2 transition sm:flex-initial ${
              compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm'
            } ${
              isActive
                ? 'border-accent bg-ink-800 text-white'
                : openAlertsInFloor > 0
                  ? 'border-alert/70 bg-ink-900 text-slate-100 hover:border-alert'
                  : 'border-line bg-ink-900 text-slate-300 hover:border-slate-500'
            }`}
          >
            <span className="font-display flex items-center gap-1.5 font-bold">
              {openAlertsInFloor > 0 && (
                <span
                  className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-alert"
                  aria-label="Andar com alerta aberto"
                />
              )}
              <span>{floor.name}</span>
            </span>

            {/* Contadores zerados são ocultados */}
            {(totalInFloor > 0 || openAlertsInFloor > 0) && (
              <span className="flex items-center gap-1.5">
                {totalInFloor > 0 && (
                  <span
                    className="font-mono-num inline-flex items-center gap-1 rounded-[2px] border border-onsite/50 bg-ink-950 px-1.5 py-0.5 text-[11px] font-bold text-onsite"
                    title={`${totalInFloor} técnico(s) neste andar`}
                  >
                    <Users className="h-3 w-3" />
                    {totalInFloor}
                  </span>
                )}

                {openAlertsInFloor > 0 && (
                  <span
                    className="font-mono-num inline-flex items-center rounded-[2px] bg-alert px-1.5 py-0.5 text-[11px] font-bold text-ink-950"
                    title={`${openAlertsInFloor} passagem(ns) aberta(s)`}
                  >
                    !{openAlertsInFloor}
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
