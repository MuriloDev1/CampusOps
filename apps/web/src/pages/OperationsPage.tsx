import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  DoorOpen,
  Info,
  Map as MapIcon,
  XCircle,
} from 'lucide-react';
import type { RoomDTO } from '@campusops/shared';
import { AvatarCustomizerModal } from '../components/AvatarCustomizerModal.js';
import { FloorTabs } from '../components/FloorTabs.js';
import { HandoffBoard } from '../components/HandoffBoard.js';
import { QuickStatusPanel } from '../components/QuickStatusPanel.js';
import { RoomDetailDrawer } from '../components/RoomDetailDrawer.js';
import { ScheduleTimeline } from '../components/ScheduleTimeline.js';
import { TopBar } from '../components/TopBar.js';
import type { useCampusOpsState } from '../hooks/useCampusOpsState.js';
import { IsometricFloorMap } from '../pixi/IsometricFloorMap.js';

type SideTab = 'room' | 'handoffs' | 'schedules';
type MobileView = 'map' | 'room' | 'handoffs' | 'schedules';

interface OperationsPageProps {
  ops: ReturnType<typeof useCampusOpsState>;
  onOpenKiosk: () => void;
}

export function OperationsPage({ ops, onOpenKiosk }: OperationsPageProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<SideTab>('handoffs');
  const [mobileView, setMobileView] = useState<MobileView>('map');
  const [clickToMoveEnabled, setClickToMoveEnabled] = useState(true);
  const [handoffDraftRoomId, setHandoffDraftRoomId] = useState<string | null>(null);
  const [handoffFormToken, setHandoffFormToken] = useState(0);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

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
    setSelectedRoomId(room.id);
    setSideTab('room');

    // Regra rígida do PRD: movimentação em 1 clique para spawnOffset livre
    if (clickToMoveEnabled && ops.activeUser && ops.activeUser.currentRoomId !== room.id) {
      void ops.moveActiveUserToRoom(room.id, room.code);
    }
  };

  const handleFocusRoom = (roomId: string, floorId: string) => {
    const floor = ops.state?.floors.find((f) => f.id === floorId);
    if (floor) {
      ops.setActiveFloorNumber(floor.number);
    }
    setSelectedRoomId(roomId);
    setSideTab('room');
    setMobileView('map');
  };

  const handleOpenNewHandoffForRoom = (roomId: string) => {
    setHandoffDraftRoomId(roomId);
    setHandoffFormToken((n) => n + 1);
    setSideTab('handoffs');
    setMobileView('handoffs');
  };

  if (ops.loading && !ops.state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-300">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
          <p className="text-sm font-semibold">Conectando ao CampusOps…</p>
        </div>
      </div>
    );
  }

  if (ops.error && !ops.state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="max-w-md rounded-2xl border border-red-500/40 bg-slate-900 p-6 text-center">
          <XCircle className="mx-auto mb-2 h-10 w-10 text-red-400" />
          <h2 className="text-base font-bold text-white">Falha ao conectar na API</h2>
          <p className="mt-1 text-xs text-slate-400">{ops.error}</p>
          <button
            type="button"
            onClick={() => void ops.refreshState(false)}
            className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const state = ops.state!;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <TopBar
        users={state.users}
        activeUser={ops.activeUser}
        onSelectUser={ops.setActiveUserId}
        connectionStatus={ops.connectionStatus}
        onOpenAvatarModal={() => setAvatarModalOpen(true)}
        onOpenKiosk={onOpenKiosk}
        onRefresh={() => void ops.refreshState(true)}
      />

      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4">
        {/* Pilar 2: Controle de Status Rápido (Mobile-First) */}
        <QuickStatusPanel
          activeUser={ops.activeUser}
          busy={ops.busyAction === 'status'}
          onUpdateStatus={(payload) => void ops.updateActiveUserStatus(payload)}
        />

        {/* Navegação de abas no Mobile */}
        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-1 lg:hidden">
          {(
            [
              { key: 'map', label: 'Mapa', icon: MapIcon, badge: 0 },
              {
                key: 'room',
                label: selectedRoomContext?.room.code ?? 'Sala',
                icon: DoorOpen,
                badge: 0,
              },
              { key: 'handoffs', label: 'Turno', icon: AlertTriangle, badge: openHandoffCount },
              { key: 'schedules', label: 'Agenda', icon: CalendarClock, badge: pendingPrepCount },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobileView === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setMobileView(tab.key);
                  if (tab.key !== 'map') setSideTab(tab.key);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="max-w-full truncate">{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`absolute top-1 right-1.5 rounded-full px-1.5 text-[10px] font-bold ${
                      tab.key === 'handoffs'
                        ? 'bg-red-500 text-white'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Workspace principal: Mapa Isométrico + Painel Operacional */}
        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Coluna do Mapa Isométrico (Pilar 1) */}
          <section
            className={`flex flex-col gap-3 lg:col-span-7 xl:col-span-8 ${
              mobileView === 'map' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <FloorTabs
              floors={state.floors}
              activeFloorNumber={ops.activeFloorNumber}
              onSelectFloor={(floorNum) => {
                ops.setActiveFloorNumber(floorNum);
                setSelectedRoomId(null);
              }}
            />

            <div className="h-[440px] w-full sm:h-[520px] lg:h-[calc(100vh-310px)] lg:min-h-[480px]">
              <IsometricFloorMap
                floor={ops.activeFloor}
                handoffs={state.handoffs}
                selectedRoomId={selectedRoomId}
                activeUserId={ops.activeUserId}
                userUpdatedAt={ops.userUpdatedAt}
                clickToMoveEnabled={clickToMoveEnabled}
                onToggleClickToMove={() => setClickToMoveEnabled((v) => !v)}
                onRoomClick={handleRoomClick}
              />
            </div>
          </section>

          {/* Coluna Lateral: Sala / Passagem de Turno / Agendamentos */}
          <aside
            className={`flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3.5 shadow-xl lg:col-span-5 lg:h-[calc(100vh-252px)] lg:min-h-[540px] xl:col-span-4 ${
              mobileView !== 'map' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Abas desktop */}
            <div className="mb-3 hidden grid-cols-3 gap-1.5 rounded-xl bg-slate-950/80 p-1 lg:grid">
              <button
                type="button"
                onClick={() => setSideTab('room')}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  sideTab === 'room'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <DoorOpen className="h-3.5 w-3.5 text-sky-400" />
                <span className="truncate">
                  {selectedRoomContext ? selectedRoomContext.room.code : 'Sala'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('handoffs')}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  sideTab === 'handoffs'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                <span>Turno</span>
                {openHandoffCount > 0 && (
                  <span className="rounded-full bg-red-500/25 px-1.5 py-0.2 text-[10px] font-bold text-red-300">
                    {openHandoffCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSideTab('schedules')}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  sideTab === 'schedules'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                <span>Agenda</span>
                {pendingPrepCount > 0 && (
                  <span className="rounded-full bg-amber-500/25 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                    {pendingPrepCount}
                  </span>
                )}
              </button>
            </div>

            <div className="min-h-0 flex-1">
              {sideTab === 'room' && (
                <RoomDetailDrawer
                  room={selectedRoomContext?.room ?? null}
                  floorName={selectedRoomContext?.floorName ?? null}
                  activeUser={ops.activeUser}
                  handoffs={state.handoffs}
                  schedules={state.schedules}
                  busyAction={ops.busyAction}
                  onClose={() => setSelectedRoomId(null)}
                  onMoveHere={(room) => void ops.moveActiveUserToRoom(room.id, room.code)}
                  onOpenNewHandoff={handleOpenNewHandoffForRoom}
                  onAssumeHandoff={(id) => void ops.assumeHandoff(id)}
                  onResolveHandoff={(id) => void ops.resolveHandoff(id)}
                  onAssumeSchedule={(id) => void ops.assumeSchedule(id, true)}
                  onCompleteSchedule={(id) => void ops.completeSchedule(id)}
                />
              )}

              {sideTab === 'handoffs' && (
                <HandoffBoard
                  floors={state.floors}
                  handoffs={state.handoffs}
                  initialRoomId={handoffDraftRoomId ?? selectedRoomId}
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
                  schedules={state.schedules}
                  busyAction={ops.busyAction}
                  onAssumeSchedule={(id) => void ops.assumeSchedule(id, true)}
                  onCompleteSchedule={(id) => void ops.completeSchedule(id)}
                  onSyncSchedules={() => void ops.syncSchedulesNow()}
                  onFocusRoom={handleFocusRoom}
                />
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Modal "Meu Avatar" (Customização Habbo Lite) */}
      <AvatarCustomizerModal
        open={avatarModalOpen}
        activeUser={ops.activeUser}
        saving={ops.busyAction === 'avatar'}
        onClose={() => setAvatarModalOpen(false)}
        onSave={ops.updateActiveUserAvatar}
      />

      {/* Toast flutuante com ação Desfazer */}
      {ops.toast && (
        <div className="fixed right-4 bottom-24 z-50 lg:bottom-4">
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
