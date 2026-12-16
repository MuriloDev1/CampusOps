import { useMemo } from 'react';
import { Building2, Users } from 'lucide-react';
import type { FloorWithRoomsDTO, ShiftHandoffDTO } from '@campusops/shared';
import { getBuildingFilterGroup } from '../pixi/iso.js';
import { getBuildingTheme } from '../pixi/buildingTheme.js';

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
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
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

interface BuildingFilterBarProps {
  floor: FloorWithRoomsDTO | null;
  handoffs: ShiftHandoffDTO[];
  activeBuildingId: string;
  onSelectBuilding: (buildingId: string) => void;
}

const BUILDING_SORT_ORDER: Record<string, number> = {
  E: 1,
  A: 2,
  B: 3,
  C: 4,
  P: 5,
  F: 6,
  AUD: 7,
  PATIO: 8,
  ENTRADA: 9,
  FUND1: 10,
};

/**
 * Sub-barra compacta de filtro por Prédio exibindo apenas os prédios presentes no andar ativo.
 */
export function BuildingFilterBar({
  floor,
  handoffs,
  activeBuildingId,
  onSelectBuilding,
}: BuildingFilterBarProps) {
  const buildingChips = useMemo(() => {
    if (!floor) return [];
    const byId = new Map<
      string,
      {
        id: string;
        label: string;
        shortLabel: string;
        accentHex: string;
        techCount: number;
        pendingCount: number;
        openAlertCount: number;
      }
    >();

    const openHandoffsByRoom = new Map<string, number>();
    for (const h of handoffs) {
      if (h.status === 'OPEN') {
        openHandoffsByRoom.set(h.roomId, (openHandoffsByRoom.get(h.roomId) ?? 0) + 1);
      }
    }

    for (const room of floor.rooms) {
      const group = getBuildingFilterGroup(room.block);
      const theme = getBuildingTheme(room.block);
      const current = byId.get(group.id) ?? {
        id: group.id,
        label: group.label,
        shortLabel: group.shortLabel,
        accentHex: theme.accentHex,
        techCount: 0,
        pendingCount: 0,
        openAlertCount: 0,
      };
      const openHere = openHandoffsByRoom.get(room.id) ?? 0;
      current.techCount += room.users?.length ?? 0;
      current.openAlertCount += openHere;
      current.pendingCount += openHere + (room.pendingPrepCount ?? 0);
      byId.set(group.id, current);
    }

    return Array.from(byId.values()).sort(
      (a, b) =>
        (BUILDING_SORT_ORDER[a.id] ?? 99) - (BUILDING_SORT_ORDER[b.id] ?? 99) ||
        a.label.localeCompare(b.label),
    );
  }, [floor, handoffs]);

  if (buildingChips.length <= 1) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onSelectBuilding('ALL')}
        className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 text-[11px] font-bold transition md:px-2.5 ${
          activeBuildingId === 'ALL'
            ? 'border-accent bg-accent text-ink-950'
            : 'border-line bg-ink-900 text-slate-300 hover:border-slate-500 hover:text-white'
        }`}
      >
        <Building2 className="h-3 w-3 shrink-0" />
        <span className="md:hidden">Todos</span>
        <span className="hidden md:inline">Todos os Prédios</span>
      </button>

      {buildingChips.map((chip) => {
        const isActive = activeBuildingId === chip.id;
        return (
          <button
            key={chip.id}
            type="button"
            onClick={() => onSelectBuilding(chip.id)}
            className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 text-[11px] font-semibold transition md:gap-1.5 md:px-2.5 ${
              isActive
                ? 'bg-ink-800 text-white'
                : 'bg-ink-900 text-slate-300 hover:text-white'
            }`}
            style={{
              borderColor: isActive ? chip.accentHex : `${chip.accentHex}70`,
            }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: chip.accentHex }}
              aria-hidden="true"
            />
            <span className="md:hidden">{chip.shortLabel}</span>
            <span className="hidden md:inline">{chip.label}</span>
            {chip.techCount > 0 && (
              <span className="font-mono-num rounded-[2px] bg-ink-950 px-1 text-[10px] font-bold text-onsite">
                {chip.techCount}
              </span>
            )}
            {chip.pendingCount > 0 && (
              <span
                className={`font-mono-num rounded-[2px] px-1 text-[10px] font-bold text-ink-950 ${
                  chip.openAlertCount > 0 ? 'bg-alert' : 'bg-warn'
                }`}
                title={`${chip.pendingCount} pendência(s) neste prédio`}
              >
                {chip.pendingCount}!
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
