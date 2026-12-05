import { AlertTriangle, Building2, Users } from 'lucide-react';
import type { FloorWithRoomsDTO } from '@campusops/shared';

interface FloorTabsProps {
  floors: FloorWithRoomsDTO[];
  activeFloorNumber: number;
  onSelectFloor: (floorNumber: number) => void;
  compact?: boolean;
}

export function FloorTabs({
  floors,
  activeFloorNumber,
  onSelectFloor,
  compact = false,
}: FloorTabsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {floors.map((floor) => {
        const isActive = floor.number === activeFloorNumber;
        const totalInFloor = floor.rooms.reduce((sum, r) => sum + (r.users?.length ?? 0), 0);
        const alertsInFloor = floor.rooms.reduce(
          (sum, r) => sum + (r.openHandoffsCount ?? 0),
          0,
        );

        return (
          <button
            key={floor.id}
            type="button"
            onClick={() => onSelectFloor(floor.number)}
            className={`group flex flex-1 items-center justify-between gap-2 rounded-xl border transition sm:flex-initial ${
              compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
            } ${
              isActive
                ? 'border-sky-500/80 bg-sky-500/15 text-white shadow-md shadow-sky-950/40'
                : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700 hover:bg-slate-800/80'
            }`}
          >
            <span className="flex items-center gap-2 font-semibold">
              <Building2
                className={`h-4 w-4 ${isActive ? 'text-sky-400' : 'text-slate-500 group-hover:text-slate-300'}`}
              />
              <span>{floor.name}</span>
            </span>

            <span className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                  totalInFloor > 0
                    ? 'bg-blue-500/20 text-blue-300'
                    : 'bg-slate-800 text-slate-500'
                }`}
                title={`${totalInFloor} técnico(s) neste andar (${floor.activeTechniciansCount} ativo(s))`}
              >
                <Users className="h-3 w-3" />
                {totalInFloor}
              </span>

              {alertsInFloor > 0 && (
                <span
                  className="inline-flex animate-pulse items-center gap-0.5 rounded-lg bg-red-500/20 px-1.5 py-0.5 text-xs font-bold text-red-300"
                  title={`${alertsInFloor} passagem(ns) de turno aberta(s)`}
                >
                  <AlertTriangle className="h-3 w-3" />
                  {alertsInFloor}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
