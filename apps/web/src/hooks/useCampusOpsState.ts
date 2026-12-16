import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  WS_EVENTS,
  type AppStateDTO,
  type AvatarConfig,
  type CreateHandoffPayload,
  type CreateKnowledgePayload,
  type FloorWithRoomsDTO,
  type KnowledgeEntryDTO,
  type ScheduleEventDTO,
  type ScheduleSyncStatusDTO,
  type ShiftHandoffDTO,
  type TechnicianStatus,
  type UpdateKnowledgePayload,
  type UserDTO,
  type UserSummaryDTO,
} from '@campusops/shared';
import {
  createKnowledgeEntry,
  createShiftHandoff,
  deleteKnowledgeEntry,
  fetchAppState,
  fetchKnowledgeEntries,
  fetchScheduleSyncStatus,
  moveTechnicianLocation,
  triggerScheduleSync,
  updateKnowledgeEntry,
  updateSchedulePrep,
  updateShiftHandoff,
  updateTechnicianAvatar,
  updateTechnicianStatus,
} from '../lib/api.js';
import { createCampusSocket, type CampusClientSocket } from '../lib/socket.js';

const ACTIVE_USER_STORAGE_KEY = 'campusops:activeUserId';
const USER_TIMESTAMPS_STORAGE_KEY = 'campusops:userChangedAt';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
  action?: ToastAction;
}

function loadStoredTimestamps(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(USER_TIMESTAMPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveStoredTimestamps(map: Record<string, number>): void {
  try {
    window.localStorage.setItem(USER_TIMESTAMPS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage failures
  }
}

function toSummary(user: UserDTO): UserSummaryDTO {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarColor: user.avatarColor,
    avatarConfig: user.avatarConfig,
    status: user.status,
    statusText: user.statusText,
    currentRoomId: user.currentRoomId,
    spawnSlotIndex: user.spawnSlotIndex,
  };
}

function reconcileDerivedFloors(
  floors: FloorWithRoomsDTO[],
  users: UserDTO[],
  handoffs: ShiftHandoffDTO[],
  schedules: ScheduleEventDTO[],
): FloorWithRoomsDTO[] {
  const usersByRoom = new Map<string, UserSummaryDTO[]>();
  for (const user of users) {
    if (!user.currentRoomId) continue;
    const list = usersByRoom.get(user.currentRoomId) ?? [];
    list.push(toSummary(user));
    usersByRoom.set(user.currentRoomId, list);
  }
  for (const list of usersByRoom.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  const openHandoffsByRoom = new Map<string, number>();
  for (const handoff of handoffs) {
    if (handoff.status === 'OPEN' || handoff.status === 'IN_PROGRESS') {
      openHandoffsByRoom.set(
        handoff.roomId,
        (openHandoffsByRoom.get(handoff.roomId) ?? 0) + 1,
      );
    }
  }

  const pendingPrepByRoom = new Map<string, number>();
  for (const schedule of schedules) {
    if (schedule.roomId && schedule.prepStatus === 'PENDING') {
      pendingPrepByRoom.set(
        schedule.roomId,
        (pendingPrepByRoom.get(schedule.roomId) ?? 0) + 1,
      );
    }
  }

  return floors.map((floor) => {
    const rooms = floor.rooms.map((room) => ({
      ...room,
      users: usersByRoom.get(room.id) ?? [],
      openHandoffsCount: openHandoffsByRoom.get(room.id) ?? 0,
      pendingPrepCount: pendingPrepByRoom.get(room.id) ?? 0,
    }));

    const activeTechniciansCount = rooms.reduce((sum, room) => {
      const activeInRoom = (room.users ?? []).filter((u) => u.status !== 'UNAVAILABLE').length;
      return sum + activeInRoom;
    }, 0);

    return {
      ...floor,
      rooms,
      activeTechniciansCount,
    };
  });
}

function upsertUserInState(prev: AppStateDTO | null, updatedUser: UserDTO): AppStateDTO | null {
  if (!prev) return prev;
  const exists = prev.users.some((u) => u.id === updatedUser.id);
  const users = exists
    ? prev.users.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    : [...prev.users, updatedUser];
  users.sort((a, b) => a.name.localeCompare(b.name));

  return {
    ...prev,
    users,
    floors: reconcileDerivedFloors(prev.floors, users, prev.handoffs, prev.schedules),
  };
}

function upsertHandoffInState(
  prev: AppStateDTO | null,
  handoff: ShiftHandoffDTO,
): AppStateDTO | null {
  if (!prev) return prev;

  let handoffs: ShiftHandoffDTO[];
  if (handoff.status === 'RESOLVED') {
    handoffs = prev.handoffs.filter((item) => item.id !== handoff.id);
  } else {
    const exists = prev.handoffs.some((item) => item.id === handoff.id);
    handoffs = exists
      ? prev.handoffs.map((item) => (item.id === handoff.id ? handoff : item))
      : [handoff, ...prev.handoffs];
  }

  return {
    ...prev,
    handoffs,
    floors: reconcileDerivedFloors(prev.floors, prev.users, handoffs, prev.schedules),
  };
}

function upsertScheduleInState(
  prev: AppStateDTO | null,
  schedule: ScheduleEventDTO,
): AppStateDTO | null {
  if (!prev) return prev;
  const exists = prev.schedules.some((item) => item.id === schedule.id);
  const schedules = exists
    ? prev.schedules.map((item) => (item.id === schedule.id ? schedule : item))
    : [...prev.schedules, schedule];
  schedules.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  return {
    ...prev,
    schedules,
    floors: reconcileDerivedFloors(prev.floors, prev.users, prev.handoffs, schedules),
  };
}

function triggerHapticTap(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // ignore unsupported environments
  }
}

export function useCampusOpsState() {
  const [state, setState] = useState<AppStateDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('reconnecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => Date.now());
  const [scheduleSyncStatus, setScheduleSyncStatus] = useState<ScheduleSyncStatusDTO | null>(null);
  const [knowledgeEntries, setKnowledgeEntries] = useState<KnowledgeEntryDTO[]>([]);
  const [activeFloorNumber, setActiveFloorNumber] = useState<number>(1);
  const [activeUserId, setActiveUserIdState] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [userUpdatedAt, setUserUpdatedAt] = useState<Record<string, number>>(loadStoredTimestamps);
  const [recentHandoffHighlights, setRecentHandoffHighlights] = useState<Record<string, number>>(
    {},
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const socketRef = useRef<CampusClientSocket | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activeFloorRef = useRef(activeFloorNumber);
  activeFloorRef.current = activeFloorNumber;

  const markUserChanged = useCallback((userId: string) => {
    const now = Date.now();
    setUserUpdatedAt((prev) => {
      const next = { ...prev, [userId]: now };
      saveStoredTimestamps(next);
      return next;
    });
  }, []);

  const showToast = useCallback(
    (tone: ToastNotice['tone'], message: string, action?: ToastAction) => {
      const id = Date.now();
      setToast({ id, tone, message, action });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const duration = action ? 5000 : 3200;
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, duration);
    },
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const setActiveUserId = useCallback((userId: string) => {
    setActiveUserIdState(userId);
    try {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
    } catch {
      // ignora em modo privado
    }
  }, []);

  const refreshState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [snapshot, syncStatus, knowledge] = await Promise.all([
        fetchAppState(),
        fetchScheduleSyncStatus().catch(() => null),
        fetchKnowledgeEntries().catch(() => null),
      ]);
      setState(snapshot);
      if (syncStatus) {
        setScheduleSyncStatus(syncStatus);
      }
      if (knowledge) {
        setKnowledgeEntries(knowledge);
      }
      setLastSyncedAt(Date.now());
      setError(null);

      if (snapshot.users.length > 0) {
        setActiveUserIdState((current) => {
          const valid = current && snapshot.users.some((u) => u.id === current);
          const nextId = valid ? current : (snapshot.users[0]?.id ?? null);
          if (nextId) {
            try {
              window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, nextId);
            } catch {
              // ignore
            }
          }
          return nextId;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o estado da API.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState(false);

    const socket = createCampusSocket();
    socketRef.current = socket;

    let hasConnectedOnce = false;

    socket.on('connect', () => {
      setConnectionStatus('connected');
      setLastSyncedAt(Date.now());
      socket.emit('floor:subscribe', activeFloorRef.current);
      if (hasConnectedOnce) {
        void refreshState(true);
      }
      hasConnectedOnce = true;
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('connect_error', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on(WS_EVENTS.TECHNICIAN_UPDATED, (user) => {
      setLastSyncedAt(Date.now());
      markUserChanged(user.id);
      setState((prev) => upsertUserInState(prev, user));
    });

    socket.on(WS_EVENTS.TECHNICIAN_MOVED, ({ user }) => {
      setLastSyncedAt(Date.now());
      markUserChanged(user.id);
      setState((prev) => upsertUserInState(prev, user));
    });

    socket.on(WS_EVENTS.HANDOFF_CREATED, (handoff) => {
      setLastSyncedAt(Date.now());
      const arrivedAt = Date.now();
      setRecentHandoffHighlights((prev) => ({ ...prev, [handoff.id]: arrivedAt }));
      setState((prev) => upsertHandoffInState(prev, handoff));

      window.setTimeout(() => {
        setRecentHandoffHighlights((prev) => {
          if (prev[handoff.id] !== arrivedAt) return prev;
          const copy = { ...prev };
          delete copy[handoff.id];
          return copy;
        });
      }, 10_500);
    });

    socket.on(WS_EVENTS.HANDOFF_UPDATED, (handoff) => {
      setLastSyncedAt(Date.now());
      setState((prev) => upsertHandoffInState(prev, handoff));
    });

    socket.on(WS_EVENTS.SCHEDULE_UPDATED, (schedule) => {
      setLastSyncedAt(Date.now());
      setState((prev) => upsertScheduleInState(prev, schedule));
    });

    socket.on(WS_EVENTS.SCHEDULE_SYNCED, () => {
      setLastSyncedAt(Date.now());
      void refreshState(true);
    });

    socket.on(WS_EVENTS.KNOWLEDGE_UPDATED, ({ action, entry, id }) => {
      setLastSyncedAt(Date.now());
      setKnowledgeEntries((prev) => {
        if (action === 'deleted') {
          return prev.filter((item) => item.id !== id);
        }
        if (!entry) return prev;
        const exists = prev.some((item) => item.id === entry.id);
        const next = exists
          ? prev.map((item) => (item.id === entry.id ? entry : item))
          : [entry, ...prev];
        return next.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
      });
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshState, markUserChanged]);

  useEffect(() => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('floor:subscribe', activeFloorNumber);
    }
  }, [activeFloorNumber]);

  const activeUser = useMemo<UserDTO | null>(() => {
    if (!state || !activeUserId) return null;
    return state.users.find((u) => u.id === activeUserId) ?? state.users[0] ?? null;
  }, [state, activeUserId]);

  const activeFloor = useMemo<FloorWithRoomsDTO | null>(() => {
    if (!state) return null;
    return (
      state.floors.find((f) => f.number === activeFloorNumber) ?? state.floors[0] ?? null
    );
  }, [state, activeFloorNumber]);

  const moveActiveUserToRoom = useCallback(
    async (roomId: string, roomLabel?: string, skipUndo = false) => {
      if (!activeUser) return;
      const previousRoomId = activeUser.currentRoomId;
      const previousRoomCode = activeUser.currentRoom?.code ?? null;

      setBusyAction(`move:${roomId}`);
      try {
        const updated = await moveTechnicianLocation(activeUser.id, roomId);
        markUserChanged(updated.id);
        setState((prev) => upsertUserInState(prev, updated));
        triggerHapticTap();

        const targetCode = roomLabel ?? updated.currentRoom?.code ?? 'sala';
        const canUndo = !skipUndo && previousRoomId && previousRoomId !== roomId;

        showToast(
          'success',
          `Movido para ${targetCode}`,
          canUndo
            ? {
                label: 'Desfazer',
                onClick: () => {
                  dismissToast();
                  void moveActiveUserToRoom(previousRoomId, previousRoomCode ?? undefined, true);
                },
              }
            : undefined,
        );
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao mover técnico.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, markUserChanged, showToast, dismissToast],
  );

  const updateActiveUserStatus = useCallback(
    async (
      payload: { status?: TechnicianStatus; statusText?: string | null },
      toastText = 'Salvo',
    ) => {
      if (!activeUser) return;
      setBusyAction('status');
      try {
        const updated = await updateTechnicianStatus(activeUser.id, payload);
        markUserChanged(updated.id);
        setState((prev) => upsertUserInState(prev, updated));
        showToast('success', toastText);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar status.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, markUserChanged, showToast],
  );

  const updateActiveUserAvatar = useCallback(
    async (avatarConfig: AvatarConfig) => {
      if (!activeUser) return false;
      setBusyAction('avatar');
      try {
        const updated = await updateTechnicianAvatar(activeUser.id, avatarConfig);
        markUserChanged(updated.id);
        setState((prev) => upsertUserInState(prev, updated));
        showToast('success', 'Visual do avatar salvo');
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao salvar visual do avatar.');
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, markUserChanged, showToast],
  );

  const submitHandoff = useCallback(
    async (input: Omit<CreateHandoffPayload, 'createdById'>) => {
      if (!activeUser) return false;
      setBusyAction('handoff:create');
      try {
        const created = await createShiftHandoff({
          ...input,
          createdById: activeUser.id,
        });
        setState((prev) => upsertHandoffInState(prev, created));
        showToast('success', `Card aberto em ${created.room?.code ?? 'sala'}`);
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao criar card.');
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const assumeHandoff = useCallback(
    async (handoffId: string) => {
      if (!activeUser) return;
      setBusyAction(`handoff:${handoffId}`);
      try {
        const updated = await updateShiftHandoff(handoffId, {
          action: 'ASSUME',
          userId: activeUser.id,
        });
        setState((prev) => upsertHandoffInState(prev, updated));
        showToast('info', 'Passagem de turno assumida');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao assumir card.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const reopenHandoff = useCallback(
    async (handoffId: string) => {
      setBusyAction(`handoff:${handoffId}`);
      try {
        const updated = await updateShiftHandoff(handoffId, {
          action: 'REOPEN',
        });
        setState((prev) => upsertHandoffInState(prev, updated));
        showToast('info', 'Card reaberto');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao reabrir card.');
      } finally {
        setBusyAction(null);
      }
    },
    [showToast],
  );

  const resolveHandoff = useCallback(
    async (handoffId: string) => {
      if (!activeUser) return;
      setBusyAction(`handoff:${handoffId}`);
      try {
        const updated = await updateShiftHandoff(handoffId, {
          action: 'RESOLVE',
          userId: activeUser.id,
        });
        setState((prev) => upsertHandoffInState(prev, updated));
        showToast('success', 'Passagem concluída', {
          label: 'Desfazer',
          onClick: () => {
            dismissToast();
            void reopenHandoff(handoffId);
          },
        });
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao concluir card.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast, dismissToast, reopenHandoff],
  );

  const assumeSchedule = useCallback(
    async (scheduleId: string, moveTechnician = true) => {
      if (!activeUser) return;
      setBusyAction(`schedule:${scheduleId}`);
      try {
        const result = await updateSchedulePrep(scheduleId, {
          userId: activeUser.id,
          prepStatus: 'ASSUMED',
          moveTechnician,
        });
        if (result.technician) {
          markUserChanged(result.technician.id);
        }
        setState((prev) => {
          let next = upsertScheduleInState(prev, result.schedule);
          if (result.technician) {
            next = upsertUserInState(next, result.technician);
          }
          return next;
        });

        if (result.technician?.currentRoom && state) {
          const targetFloor = state.floors.find(
            (f) => f.id === result.technician?.currentRoom?.floorId,
          );
          if (targetFloor) {
            setActiveFloorNumber(targetFloor.number);
          }
        }

        showToast(
          'success',
          result.technician
            ? `Preparo assumido · movido para ${result.technician.currentRoom?.code ?? 'sala'}`
            : 'Preparo assumido',
        );
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao assumir preparo.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, state, markUserChanged, showToast],
  );

  const completeSchedule = useCallback(
    async (scheduleId: string) => {
      if (!activeUser) return;
      setBusyAction(`schedule:${scheduleId}`);
      try {
        const result = await updateSchedulePrep(scheduleId, {
          userId: activeUser.id,
          prepStatus: 'DONE',
          moveTechnician: false,
        });
        setState((prev) => upsertScheduleInState(prev, result.schedule));
        showToast('success', 'Preparo concluído');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao concluir preparo.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const syncSchedulesNow = useCallback(async () => {
    setBusyAction('schedule:sync');
    try {
      const res = await triggerScheduleSync();
      if (res.status) {
        setScheduleSyncStatus(res.status);
      } else {
        const freshStatus = await fetchScheduleSyncStatus().catch(() => null);
        if (freshStatus) setScheduleSyncStatus(freshStatus);
      }

      if (res.ok) {
        await refreshState(true);
        showToast(
          'success',
          res.count > 0
            ? `Agenda sincronizada (${res.count} evento(s) importado(s))`
            : 'Agenda sincronizada · nenhum evento novo no portal',
        );
      } else if (res.skipped) {
        showToast('info', 'Sincronização já está em andamento');
      } else {
        showToast('info', 'Portal externo indisponível — agenda local preservada');
      }
    } catch {
      showToast('error', 'Falha ao sincronizar agenda');
    } finally {
      setBusyAction(null);
    }
  }, [refreshState, showToast]);

  const createKnowledge = useCallback(
    async (input: Omit<CreateKnowledgePayload, 'userId'>) => {
      if (!activeUser) return null;
      setBusyAction('knowledge:save');
      try {
        const created = await createKnowledgeEntry({ ...input, userId: activeUser.id });
        setKnowledgeEntries((prev) => [
          created,
          ...prev.filter((item) => item.id !== created.id),
        ]);
        showToast('success', `Guia "${created.title}" publicado`);
        return created;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao salvar guia.');
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const editKnowledge = useCallback(
    async (id: string, input: Omit<UpdateKnowledgePayload, 'userId'>) => {
      if (!activeUser) return null;
      setBusyAction(`knowledge:${id}`);
      try {
        const updated = await updateKnowledgeEntry(id, { ...input, userId: activeUser.id });
        setKnowledgeEntries((prev) =>
          [updated, ...prev.filter((item) => item.id !== updated.id)].sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          ),
        );
        showToast('success', 'Guia atualizado');
        return updated;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar guia.');
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const removeKnowledge = useCallback(
    async (id: string) => {
      setBusyAction(`knowledge:${id}`);
      try {
        await deleteKnowledgeEntry(id);
        setKnowledgeEntries((prev) => prev.filter((item) => item.id !== id));
        showToast('info', 'Guia removido');
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao remover guia.');
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [showToast],
  );

  return {
    state,
    loading,
    error,
    connectionStatus,
    lastSyncedAt,
    scheduleSyncStatus,
    knowledgeEntries,
    activeFloorNumber,
    setActiveFloorNumber,
    activeFloor,
    activeUser,
    activeUserId: activeUser?.id ?? null,
    setActiveUserId,
    userUpdatedAt,
    recentHandoffHighlights,
    busyAction,
    toast,
    dismissToast,
    refreshState,
    moveActiveUserToRoom,
    updateActiveUserStatus,
    updateActiveUserAvatar,
    submitHandoff,
    assumeHandoff,
    resolveHandoff,
    reopenHandoff,
    assumeSchedule,
    completeSchedule,
    syncSchedulesNow,
    createKnowledge,
    editKnowledge,
    removeKnowledge,
  };
}
