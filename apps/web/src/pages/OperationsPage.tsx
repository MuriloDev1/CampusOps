import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  DoorOpen,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import type {
  FloorWithRoomsDTO,
  RoomDTO,
  ShiftHandoffDTO,
  UserDTO,
} from '@campusops/shared';
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal.js';
import { BuildingFilterBar, FloorTabs } from '../components/FloorTabs.js';
import { HandoffBoard } from '../components/HandoffBoard.js';
import { KnowledgeAssistant } from '../components/KnowledgeAssistant.js';
import { QuickStatusPanel } from '../components/QuickStatusPanel.js';
import { RoomDetailDrawer } from '../components/RoomDetailDrawer.js';
import { RoomSearch } from '../components/RoomSearch.js';
import { ScheduleTimeline } from '../components/ScheduleTimeline.js';
import { TeamManagerModal } from '../components/TeamLoginScreen.js';
import { TopBar } from '../components/TopBar.js';
import type { useCampusOpsState } from '../hooks/useCampusOpsState.js';
import { STATUS_PRESENTATION, formatCompactRoomLabel } from '../lib/statusTokens.js';
import { IsometricFloorMap } from '../pixi/IsometricFloorMap.js';
import { getBuildingFilterGroup } from '../pixi/iso.js';

const SESSION_FLOOR_KEY = 'campusops:lastFloorNumber';
const SESSION_BUILDING_KEY = 'campusops:lastBuildingFilterId';

function readSessionValue(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSessionValue(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // ignora ambientes sem sessionStorage
  }
}

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

/**
 * No celular (< 768px), enquadra automaticamente o prédio onde o técnico ativo está,
 * ou o primeiro prédio com alertas/técnicos do andar, evitando espremer todos os prédios juntos.
 */
function pickDefaultMobileBuilding(
  floor: FloorWithRoomsDTO | null | undefined,
  activeUser: UserDTO | null,
  handoffs: ShiftHandoffDTO[],
): string {
  if (!floor || floor.rooms.length === 0) return 'ALL';

  const groups = new Set(floor.rooms.map((r) => getBuildingFilterGroup(r.block).id));
  if (groups.size <= 1) return 'ALL';

  if (activeUser?.currentRoomId) {
    const userRoom = floor.rooms.find((r) => r.id === activeUser.currentRoomId);
    if (userRoom) {
      return getBuildingFilterGroup(userRoom.block).id;
    }
  }

  const openRoomIds = new Set(handoffs.filter((h) => h.status === 'OPEN').map((h) => h.roomId));
  const alertRoom = floor.rooms.find((r) => openRoomIds.has(r.id));
  if (alertRoom) {
    return getBuildingFilterGroup(alertRoom.block).id;
  }

  const techRoom = floor.rooms.find((r) => (r.users?.length ?? 0) > 0);
  if (techRoom) {
    return getBuildingFilterGroup(techRoom.block).id;
  }

  return getBuildingFilterGroup(floor.rooms[0]!.block).id;
}

type SideTab = 'room' | 'handoffs' | 'schedules';

interface OperationsPageProps {
  ops: ReturnType<typeof useCampusOpsState>;
  onOpenKiosk: () => void;
  onLogout?: () => void;
}

export function OperationsPage({ ops, onOpenKiosk, onLogout }: OperationsPageProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [buildingFilterId, setBuildingFilterId] = useState<string>(
    () => readSessionValue(SESSION_BUILDING_KEY) ?? 'ALL',
  );
  const [sideTab, setSideTab] = useState<SideTab>('handoffs');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [clickToMoveEnabled, setClickToMoveEnabled] = useState(true);
  const [handoffDraftRoomId, setHandoffDraftRoomId] = useState<string | null>(null);
  const [handoffFormToken, setHandoffFormToken] = useState(0);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [knowledgeModalOpen, setKnowledgeModalOpen] = useState(false);
  const [knowledgeInitialRoomId, setKnowledgeInitialRoomId] = useState<string | null>(null);
  const [knowledgeFocusEntryId, setKnowledgeFocusEntryId] = useState<string | null>(null);
  const [pulseRoomToken, setPulseRoomToken] = useState(0);
  const [mobileStatusExpanded, setMobileStatusExpanded] = useState(false);
  const [sheetHeightVh, setSheetHeightVh] = useState<number>(44);
  const sheetDragStartYRef = useRef<number | null>(null);
  const sheetDragStartVhRef = useRef<number>(44);
  const didAutoFrameMobileRef = useRef(false);
  const didRestoreSessionRef = useRef(false);

  // Restaura último andar salvo em sessionStorage (se existir)
  useEffect(() => {
    if (didRestoreSessionRef.current || !ops.state) return;
    didRestoreSessionRef.current = true;
    const savedFloorRaw = readSessionValue(SESSION_FLOOR_KEY);
    if (savedFloorRaw !== null) {
      const savedFloorNum = Number(savedFloorRaw);
      if (
        Number.isInteger(savedFloorNum) &&
        ops.state.floors.some((f) => f.number === savedFloorNum)
      ) {
        ops.setActiveFloorNumber(savedFloorNum);
      }
    }
  }, [ops]);

  // Persiste último andar e prédio ativo em sessionStorage
  useEffect(() => {
    writeSessionValue(SESSION_FLOOR_KEY, String(ops.activeFloorNumber));
  }, [ops.activeFloorNumber]);

  useEffect(() => {
    writeSessionValue(SESSION_BUILDING_KEY, buildingFilterId);
  }, [buildingFilterId]);

  // Auto-enquadramento inicial no celular: foca no prédio do técnico ativo ou com alertas (se não houver sessão salva)
  useEffect(() => {
    if (didAutoFrameMobileRef.current || !ops.activeFloor || !ops.state) return;
    didAutoFrameMobileRef.current = true;
    const savedBuilding = readSessionValue(SESSION_BUILDING_KEY);
    if (isMobileViewport() && !savedBuilding) {
      setBuildingFilterId(
        pickDefaultMobileBuilding(ops.activeFloor, ops.activeUser, ops.state.handoffs),
      );
    }
  }, [ops.activeFloor, ops.activeUser, ops.state]);

  const selectedRoomContext = useMemo<{ room: RoomDTO; floorName: string } | null>(() => {
    if (!ops.state || !selectedRoomId) return null;
    for (const floor of ops.state.floors) {
      const found = floor.rooms.find((r) => r.id === selectedRoomId);
      if (found) {
        return { room: found, floorName: floor.name };
      }
    }
    return null;
  }, [ops.state, selectedRoomId]);

  const pendingPrepCount = useMemo(
    () => (ops.state?.schedules ?? []).filter((s) => s.prepStatus === 'PENDING').length,
    [ops.state?.schedules],
  );

  const openHandoffCount = ops.state?.handoffs.length ?? 0;

  const handleRoomClick = (room: RoomDTO) => {
    const isAlreadyHere = ops.activeUser?.currentRoomId === room.id;
    const isSameSelected = selectedRoomId === room.id;

    setSelectedRoomId(room.id);
    setSideTab('room');

    if (clickToMoveEnabled && ops.activeUser) {
      if (!isAlreadyHere) {
        // Fluxo "Mover primeiro, ver detalhes depois": move em 1 clique sem abrir o bottom sheet
        setMobileSheetOpen(false);
        void ops.moveActiveUserToRoom(room.id, formatCompactRoomLabel(room));
      } else {
        // Segundo toque na sala onde já está posicionado abre a ficha da sala no mobile
        setMobileSheetOpen(true);
      }
      return;
    }

    // Modo "Toque = selecionar": primeiro toque exibe pílula, segundo toque abre a ficha
    setMobileSheetOpen(isSameSelected);
  };

  const handleOpenRoomDetails = (room: RoomDTO) => {
    setSelectedRoomId(room.id);
    setSideTab('room');
    setMobileSheetOpen(true);
  };

  const handleFocusRoom = (roomId: string, floorId: string) => {
    const floor = ops.state?.floors.find((f) => f.id === floorId);
    if (floor) {
      ops.setActiveFloorNumber(floor.number);
      const targetRoom = floor.rooms.find((r) => r.id === roomId);
      if (isMobileViewport() && targetRoom) {
        setBuildingFilterId(getBuildingFilterGroup(targetRoom.block).id);
      } else {
        setBuildingFilterId('ALL');
      }
    } else {
      setBuildingFilterId('ALL');
    }
    setSelectedRoomId(roomId);
    setPulseRoomToken((n) => n + 1);
    setSideTab('room');
    setMobileSheetOpen(false);
  };

  const handleSearchSelectRoom = (room: RoomDTO, floor: FloorWithRoomsDTO) => {
    ops.setActiveFloorNumber(floor.number);
    setBuildingFilterId(getBuildingFilterGroup(room.block).id);
    setSelectedRoomId(room.id);
    setSideTab('room');
    setPulseRoomToken((n) => n + 1);
    setSheetHeightVh(44);
    setMobileSheetOpen(true);
  };

  const handleOpenNewHandoffForRoom = (roomId: string) => {
    setHandoffDraftRoomId(roomId);
    setHandoffFormToken((n) => n + 1);
    setSideTab('handoffs');
    setMobileSheetOpen(true);
  };

  const handleOpenKnowledge = (entryId?: string, roomId?: string) => {
    setKnowledgeFocusEntryId(entryId ?? null);
    setKnowledgeInitialRoomId(roomId ?? null);
    setKnowledgeModalOpen(true);
  };

  const openMobileTab = (tab: SideTab) => {
    setSideTab(tab);
    setMobileSheetOpen(true);
  };

  if (ops.loading && !ops.state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-950 p-6 text-slate-300">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="font-display text-sm font-bold">Conectando ao CampusOps…</p>
        </div>
      </div>
    );
  }

  if (ops.error && !ops.state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-950 p-6">
        <div className="panel-surface max-w-md border-alert p-6 text-center">
          <XCircle className="mx-auto mb-2 h-10 w-10 text-alert" />
          <h2 className="font-display text-base font-bold text-white">Falha ao conectar na API</h2>
          <p className="mt-1 text-xs text-slate-400">{ops.error}</p>
          <button
            type="button"
            onClick={() => void ops.refreshState(false)}
            className="btn-hard mt-4 border-2 border-accent bg-accent px-4 py-2 text-xs font-bold text-ink-950 hover:bg-accent-strong"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const state = ops.state!;

  const sidePanelContent = (
    <div className="min-h-0 flex-1 overflow-hidden">
      {sideTab === 'room' && (
        <RoomDetailDrawer
          room={selectedRoomContext?.room ?? null}
          floorName={selectedRoomContext?.floorName ?? null}
          activeUser={ops.activeUser}
          handoffs={state.handoffs}
          schedules={state.schedules}
          knowledgeEntries={ops.knowledgeEntries}
          busyAction={ops.busyAction}
          onClose={() => {
            setSelectedRoomId(null);
            setMobileSheetOpen(false);
          }}
          onMoveHere={(room) =>
            void ops.moveActiveUserToRoom(room.id, formatCompactRoomLabel(room))
          }
          onOpenNewHandoff={handleOpenNewHandoffForRoom}
          onOpenKnowledge={handleOpenKnowledge}
          onAssumeHandoff={(id) => void ops.assumeHandoff(id)}
          onResolveHandoff={(id) => void ops.resolveHandoff(id)}
          onAssumeSchedule={(id, moveTech = true) => void ops.assumeSchedule(id, moveTech)}
          onCompleteSchedule={(id) => void ops.completeSchedule(id)}
        />
      )}

      {sideTab === 'handoffs' && (
        <HandoffBoard
          floors={state.floors}
          users={state.users}
          handoffs={state.handoffs}
          initialRoomId={handoffDraftRoomId ?? selectedRoomId ?? ops.activeUser?.currentRoomId}
          forceOpenFormToken={handoffFormToken}
          busyAction={ops.busyAction}
          onCreateHandoff={ops.submitHandoff}
          onAssumeHandoff={(id) => void ops.assumeHandoff(id)}
          onResolveHandoff={(id) => void ops.resolveHandoff(id)}
          onFocusRoom={handleFocusRoom}
        />
      )}

      {sideTab === 'schedules' && (
        <ScheduleTimeline
          floors={state.floors}
          activeFloorNumber={ops.activeFloorNumber}
          schedules={state.schedules}
          syncStatus={ops.scheduleSyncStatus}
          lastSyncedAt={ops.lastSyncedAt}
          busyAction={ops.busyAction}
          onAssumeSchedule={(id, moveTech) => void ops.assumeSchedule(id, moveTech)}
          onCompleteSchedule={(id) => void ops.completeSchedule(id)}
          onSyncSchedules={() => void ops.syncSchedulesNow()}
          onFocusRoom={handleFocusRoom}
        />
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-ink-950 pb-[112px] text-slate-100 lg:pb-0">
      <TopBar
        users={state.users}
        activeUser={ops.activeUser}
        onSelectUser={ops.setActiveUserId}
        connectionStatus={ops.connectionStatus}
        onOpenAvatarModal={() => setAvatarModalOpen(true)}
        onOpenKnowledge={() => handleOpenKnowledge(undefined, selectedRoomId ?? undefined)}
        onOpenTeamModal={() => setTeamModalOpen(true)}
        onLogout={onLogout}
        onOpenKiosk={onOpenKiosk}
        onRefresh={() => void ops.refreshState(true)}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4">
        {/* Mobile (<640px): cabeçalho "Status operacional" colapsado em 1 linha com botão de expandir */}
        {ops.activeUser && (
          <div className="sm:hidden">
            <button
              type="button"
              onClick={() => setMobileStatusExpanded((v) => !v)}
              className="flex w-full items-center justify-between gap-2 rounded-[3px] border-2 border-line bg-ink-900 px-3 py-1.5 text-xs"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="text-xs font-bold"
                  style={{ color: STATUS_PRESENTATION[ops.activeUser.status].colorHex }}
                >
                  {STATUS_PRESENTATION[ops.activeUser.status].glyph}
                </span>
                <span className="font-display font-bold text-white">Status operacional</span>
                <span className="truncate text-[11px] text-slate-300">
                  · {STATUS_PRESENTATION[ops.activeUser.status].shortLabel}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition ${
                  mobileStatusExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            {mobileStatusExpanded && (
              <div className="mt-2">
                <QuickStatusPanel
                  variant="desktop"
                  activeUser={ops.activeUser}
                  busy={ops.busyAction === 'status'}
                  onUpdateStatus={(payload, toastText) =>
                    void ops.updateActiveUserStatus(payload, toastText)
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* Desktop: painel de status acima do mapa */}
        <div className="hidden lg:block">
          <QuickStatusPanel
            variant="desktop"
            activeUser={ops.activeUser}
            busy={ops.busyAction === 'status'}
            onUpdateStatus={(payload, toastText) =>
              void ops.updateActiveUserStatus(payload, toastText)
            }
          />
        </div>

        {/* Workspace principal: Mapa Isométrico + Painel Lateral (desktop) */}
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Coluna do Mapa Isométrico — <=45vh no celular */}
          <section className="flex flex-col gap-2.5 lg:col-span-7 xl:col-span-8">
            <FloorTabs
              floors={state.floors}
              handoffs={state.handoffs}
              activeFloorNumber={ops.activeFloorNumber}
              onSelectFloor={(floorNum) => {
                ops.setActiveFloorNumber(floorNum);
                const nextFloor = state.floors.find((f) => f.number === floorNum) ?? null;
                setBuildingFilterId(
                  isMobileViewport()
                    ? pickDefaultMobileBuilding(nextFloor, ops.activeUser, state.handoffs)
                    : 'ALL',
                );
                setSelectedRoomId(null);
              }}
            />

            <BuildingFilterBar
              floor={ops.activeFloor}
              handoffs={state.handoffs}
              activeBuildingId={buildingFilterId}
              onSelectBuilding={(buildingId) => {
                setBuildingFilterId(buildingId);
                setSelectedRoomId(null);
              }}
            />

            <div className="h-[56dvh] min-h-[300px] w-full sm:h-[46vh] lg:h-[calc(100vh-340px)] lg:min-h-[460px]">
              <IsometricFloorMap
                floor={ops.activeFloor}
                handoffs={state.handoffs}
                selectedRoomId={selectedRoomId}
                activeUserId={ops.activeUserId}
                userUpdatedAt={ops.userUpdatedAt}
                buildingFilterId={buildingFilterId}
                clickToMoveEnabled={clickToMoveEnabled}
                onToggleClickToMove={() => setClickToMoveEnabled((v) => !v)}
                onRoomClick={handleRoomClick}
                onOpenRoomDetails={handleOpenRoomDetails}
                pulseRoomToken={pulseRoomToken}
                topOverlaySlot={
                  <RoomSearch
                    floors={state.floors}
                    users={state.users}
                    onSelectRoom={handleSearchSelectRoom}
                  />
                }
                onBackgroundClick={() => {
                  setSelectedRoomId(null);
                  setMobileSheetOpen(false);
                }}
              />
            </div>

            {/* Mobile: gatilhos rápidos do bottom sheet (Sala / Turno / Agenda) */}
            <div className="grid grid-cols-3 gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => openMobileTab('room')}
                className={`btn-hard flex items-center justify-center gap-1.5 border-2 px-2 py-2.5 text-xs font-bold ${
                  mobileSheetOpen && sideTab === 'room'
                    ? 'border-accent bg-ink-800 text-white'
                    : 'border-line bg-ink-900 text-slate-200'
                }`}
              >
                <DoorOpen className="h-4 w-4 text-accent" />
                <span className="truncate">
                  {selectedRoomContext
                    ? formatCompactRoomLabel(selectedRoomContext.room)
                    : 'Sala'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => openMobileTab('handoffs')}
                className={`btn-hard flex items-center justify-center gap-1.5 border-2 px-2 py-2.5 text-xs font-bold ${
                  mobileSheetOpen && sideTab === 'handoffs'
                    ? 'border-accent bg-ink-800 text-white'
                    : openHandoffCount > 0
                      ? 'border-alert/70 bg-ink-900 text-white'
                      : 'border-line bg-ink-900 text-slate-200'
                }`}
              >
                <AlertTriangle className="h-4 w-4 text-alert" />
                <span>Turno</span>
                {openHandoffCount > 0 && (
                  <span className="font-mono-num rounded-[2px] bg-alert px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                    {openHandoffCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => openMobileTab('schedules')}
                className={`btn-hard flex items-center justify-center gap-1.5 border-2 px-2 py-2.5 text-xs font-bold ${
                  mobileSheetOpen && sideTab === 'schedules'
                    ? 'border-accent bg-ink-800 text-white'
                    : 'border-line bg-ink-900 text-slate-200'
                }`}
              >
                <CalendarClock className="h-4 w-4 text-warn" />
                <span>Agenda</span>
                {pendingPrepCount > 0 && (
                  <span className="font-mono-num rounded-[2px] bg-warn px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                    {pendingPrepCount}
                  </span>
                )}
              </button>
            </div>
          </section>

          {/* Coluna Lateral Desktop */}
          <aside className="panel-surface hidden flex-col p-3.5 lg:col-span-5 lg:flex lg:h-[calc(100vh-248px)] lg:min-h-[530px] xl:col-span-4">
            <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-[3px] border-2 border-line bg-ink-950 p-1">
              <button
                type="button"
                onClick={() => setSideTab('room')}
                className={`flex items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-2 text-xs font-bold transition ${
                  sideTab === 'room'
                    ? 'bg-ink-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <DoorOpen className="h-3.5 w-3.5 text-accent" />
                <span className="truncate">
                  {selectedRoomContext
                    ? formatCompactRoomLabel(selectedRoomContext.room)
                    : 'Sala'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('handoffs')}
                className={`flex items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-2 text-xs font-bold transition ${
                  sideTab === 'handoffs'
                    ? 'bg-ink-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-alert" />
                <span>Turno</span>
                {openHandoffCount > 0 && (
                  <span className="font-mono-num rounded-[2px] bg-alert px-1.5 py-0.2 text-[10px] font-bold text-ink-950">
                    {openHandoffCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSideTab('schedules')}
                className={`flex items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-2 text-xs font-bold transition ${
                  sideTab === 'schedules'
                    ? 'bg-ink-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 text-warn" />
                <span>Agenda</span>
                {pendingPrepCount > 0 && (
                  <span className="font-mono-num rounded-[2px] bg-warn px-1.5 py-0.2 text-[10px] font-bold text-ink-950">
                    {pendingPrepCount}
                  </span>
                )}
              </button>
            </div>

            {sidePanelContent}
          </aside>
        </div>
      </main>

      {/* Mobile: Bottom Sheet arrastável (altura inicial ~44%, expansível até 80%) */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-x-0 top-0 bottom-[96px] z-30 flex flex-col justify-end bg-black/55 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSheetOpen(false);
          }}
        >
          <div
            className="panel-surface flex flex-col overflow-hidden rounded-b-none border-b-0 p-3 transition-[height] duration-150"
            style={{ height: `${sheetHeightVh}dvh` }}
          >
            {/* Alça arrastável do bottom sheet */}
            <div
              className="mb-2 flex cursor-grab touch-none items-center justify-center py-1 active:cursor-grabbing"
              onPointerDown={(e) => {
                sheetDragStartYRef.current = e.clientY;
                sheetDragStartVhRef.current = sheetHeightVh;
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (sheetDragStartYRef.current === null) return;
                const deltaY = sheetDragStartYRef.current - e.clientY;
                const deltaVh = (deltaY / Math.max(1, window.innerHeight)) * 100;
                const nextVh = Math.max(24, Math.min(82, sheetDragStartVhRef.current + deltaVh));
                setSheetHeightVh(Math.round(nextVh));
              }}
              onPointerUp={() => {
                if (sheetDragStartYRef.current === null) return;
                sheetDragStartYRef.current = null;
                if (sheetHeightVh < 28) {
                  setMobileSheetOpen(false);
                  setSheetHeightVh(44);
                } else if (sheetHeightVh > 62) {
                  setSheetHeightVh(78);
                } else {
                  setSheetHeightVh(44);
                }
              }}
            >
              <span className="h-1.5 w-12 rounded-full bg-slate-500" />
            </div>
            {/* Cabeçalho do bottom sheet com abas */}
            <div className="mb-2.5 flex items-center justify-between gap-2 border-b-2 border-line pb-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    {
                      key: 'room',
                      label: selectedRoomContext
                        ? formatCompactRoomLabel(selectedRoomContext.room)
                        : 'Sala',
                      badge: 0,
                    },
                    { key: 'handoffs', label: 'Turno', badge: openHandoffCount },
                    { key: 'schedules', label: 'Agenda', badge: pendingPrepCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSideTab(tab.key)}
                    className={`inline-flex items-center gap-1 rounded-[3px] border-2 px-2.5 py-1 text-xs font-bold ${
                      sideTab === tab.key
                        ? 'border-accent bg-ink-800 text-white'
                        : 'border-line bg-ink-950 text-slate-400'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span
                        className={`font-mono-num rounded-[2px] px-1 text-[10px] font-bold text-ink-950 ${
                          tab.key === 'handoffs' ? 'bg-alert' : 'bg-warn'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="rounded-[3px] border-2 border-line bg-ink-800 p-1 text-slate-300"
                title="Fechar painel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {sidePanelContent}
          </div>
        </div>
      )}

      {/* Mobile: Barra de status fixa na zona do polegar */}
      <div className="lg:hidden">
        <QuickStatusPanel
          variant="mobile-thumb"
          activeUser={ops.activeUser}
          busy={ops.busyAction === 'status'}
          onUpdateStatus={(payload, toastText) =>
            void ops.updateActiveUserStatus(payload, toastText)
          }
        />
      </div>

      {/* Modal "Meu Avatar" (Customização Habbo Lite) */}
      <AvatarCustomizerModal
        open={avatarModalOpen}
        activeUser={ops.activeUser}
        saving={ops.busyAction === 'avatar'}
        onClose={() => setAvatarModalOpen(false)}
        onSave={ops.updateActiveUserAvatar}
      />

      {/* Modal Assistente TI & Base de Conhecimento (Runbooks / Soluções) */}
      <KnowledgeAssistant
        open={knowledgeModalOpen}
        entries={ops.knowledgeEntries}
        floors={state.floors}
        initialRoomId={knowledgeInitialRoomId}
        focusEntryId={knowledgeFocusEntryId}
        busyAction={ops.busyAction}
        onClose={() => setKnowledgeModalOpen(false)}
        onFocusRoom={(roomId, floorId) => {
          setKnowledgeModalOpen(false);
          handleFocusRoom(roomId, floorId);
        }}
        onCreate={ops.createKnowledge}
        onUpdate={ops.editKnowledge}
        onDelete={ops.removeKnowledge}
      />

      {/* Modal Gerenciar Equipe / + Técnico */}
      <TeamManagerModal
        open={teamModalOpen}
        activeUser={ops.activeUser}
        onClose={() => setTeamModalOpen(false)}
        onMemberChanged={() => void ops.refreshState(false)}
      />

      {/* Toast flutuante com ação Desfazer */}
      {ops.toast && (
        <div className="fixed right-3 bottom-[106px] z-50 lg:right-4 lg:bottom-4">
          <div
            className={`panel-surface flex items-center gap-3 px-4 py-2.5 text-xs font-semibold ${
              ops.toast.tone === 'error'
                ? 'border-alert text-alert'
                : ops.toast.tone === 'success'
                  ? 'border-ok text-white'
                  : 'border-accent text-white'
            }`}
          >
            {ops.toast.tone === 'error' ? (
              <XCircle className="h-4 w-4 shrink-0 text-alert" />
            ) : ops.toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-accent" />
            )}
            <span>{ops.toast.message}</span>
            {ops.toast.action && (
              <button
                type="button"
                onClick={ops.toast.action.onClick}
                className="ml-1 rounded-[2px] border border-accent bg-accent px-2 py-0.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong"
              >
                {ops.toast.action.label}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
