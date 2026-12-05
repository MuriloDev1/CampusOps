import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  WS_EVENTS,
  type AppStateDTO,
  type AvatarConfig,
  type CreateHandoffPayload,
  type FloorWithRoomsDTO,
  type ScheduleEventDTO,
  type ShiftHandoffDTO,
  type TechnicianStatus,
  type UserDTO,
  type UserSummaryDTO,
} from '@campusops/shared';
import {
  createShiftHandoff,
  fetchAppState,
  moveTechnicianLocation,
  triggerScheduleSync,
  updateSchedulePrep,
  updateShiftHandoff,
  updateTechnicianAvatar,
  updateTechnicianStatus,
} from '../lib/api.js';
import { createCampusSocket, type CampusClientSocket } from '../lib/socket.js';

const ACTIVE_USER_STORAGE_KEY = 'campusops:activeUserId';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

export interface ToastNotice {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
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

/**
 * Recalcula listas de técnicos por sala, contadores de alertas/preparos e contagem por andar
 * para manter mapa PixiJS, cards e badges 100% sincronizados após qualquer evento WebSocket.
 */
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

export function useCampusOpsState() {
  const [state, setState] = useState<AppStateDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('reconnecting');
  const [activeFloorNumber, setActiveFloorNumber] = useState<number>(1);
  const [activeUserId, setActiveUserIdState] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const socketRef = useRef<CampusClientSocket | null>(null);
  const activeFloorRef = useRef(activeFloorNumber);
  activeFloorRef.current = activeFloorNumber;

  const showToast = useCallback((tone: ToastNotice['tone'], message: string) => {
    const id = Date.now();
    setToast({ id, tone, message });
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3200);
  }, []);

  const setActiveUserId = useCallback((userId: string) => {
    setActiveUserIdState(userId);
    try {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
    } catch {
      // ignora em modo privado sem storage
    }
  }, []);

  const refreshState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const snapshot = await fetchAppState();
      setState(snapshot);
      setError(null);

      // Garante um técnico ativo válido salvo em localStorage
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

  // Carregamento inicial + assinatura WebSocket com reconexão automática
  useEffect(() => {
    void refreshState(false);

    const socket = createCampusSocket();
    socketRef.current = socket;

    let hasConnectedOnce = false;

    socket.on('connect', () => {
      setConnectionStatus('connected');
      socket.emit('floor:subscribe', activeFloorRef.current);
      if (hasConnectedOnce) {
        // Ressincroniza o snapshot após reconexão para não perder eventos offline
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
      setState((prev) => upsertUserInState(prev, user));
    });

    socket.on(WS_EVENTS.TECHNICIAN_MOVED, ({ user }) => {
      setState((prev) => upsertUserInState(prev, user));
    });

    socket.on(WS_EVENTS.HANDOFF_CREATED, (handoff) => {
      setState((prev) => upsertHandoffInState(prev, handoff));
    });

    socket.on(WS_EVENTS.HANDOFF_UPDATED, (handoff) => {
      setState((prev) => upsertHandoffInState(prev, handoff));
    });

    socket.on(WS_EVENTS.SCHEDULE_UPDATED, (schedule) => {
      setState((prev) => upsertScheduleInState(prev, schedule));
    });

    socket.on(WS_EVENTS.SCHEDULE_SYNCED, () => {
      void refreshState(true);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshState]);

  // Atualiza assinatura de andar sempre que o usuário alternar o andar ativo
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
    async (roomId: string, roomLabel?: string) => {
      if (!activeUser) return;
      setBusyAction(`move:${roomId}`);
      try {
        const updated = await moveTechnicianLocation(activeUser.id, roomId);
        setState((prev) => upsertUserInState(prev, updated));
        showToast('success', `${activeUser.name.split(' ')[0]} movido para ${roomLabel ?? updated.currentRoom?.code ?? 'sala'}.`);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao mover técnico.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const updateActiveUserStatus = useCallback(
    async (payload: { status?: TechnicianStatus; statusText?: string | null }) => {
      if (!activeUser) return;
      setBusyAction('status');
      try {
        const updated = await updateTechnicianStatus(activeUser.id, payload);
        setState((prev) => upsertUserInState(prev, updated));
        showToast('success', 'Status atualizado em tempo real.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar status.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
  );

  const updateActiveUserAvatar = useCallback(
    async (avatarConfig: AvatarConfig) => {
      if (!activeUser) return false;
      setBusyAction('avatar');
      try {
        const updated = await updateTechnicianAvatar(activeUser.id, avatarConfig);
        setState((prev) => upsertUserInState(prev, updated));
        showToast('success', 'Visual do avatar salvo e sincronizado no mapa!');
        return true;
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao salvar visual do avatar.');
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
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
        showToast('success', `Card de passagem de turno criado em ${created.room?.code ?? 'sala'}.`);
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
        showToast('info', 'Passagem de turno assumida.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao assumir card.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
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
        showToast('success', 'Passagem de turno concluída e arquivada.');
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao concluir card.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, showToast],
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
        setState((prev) => {
          let next = upsertScheduleInState(prev, result.schedule);
          if (result.technician) {
            next = upsertUserInState(next, result.technician);
          }
          return next;
        });

        // Se o técnico foi movido para uma sala de outro andar, foca automaticamente o andar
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
            ? `Preparo assumido e localização atualizada para ${result.technician.currentRoom?.code ?? 'a sala'}.`
            : 'Preparo assumido com sucesso.',
        );
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Erro ao assumir preparo.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeUser, state, showToast],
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
        showToast('success', 'Preparo de TI marcado como concluído.');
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
      if (res.ok) {
        await refreshState(true);
        showToast('info', `Agenda sincronizada (${res.count} item(ns)).`);
      } else {
        showToast('info', 'Agenda externa indisponível no momento — dados locais mantidos.');
      }
    } catch {
      showToast('error', 'Falha ao acionar sincronização da agenda.');
    } finally {
      setBusyAction(null);
    }
  }, [refreshState, showToast]);

  return {
    state,
    loading,
    error,
    connectionStatus,
    activeFloorNumber,
    setActiveFloorNumber,
    activeFloor,
    activeUser,
    activeUserId: activeUser?.id ?? null,
    setActiveUserId,
    busyAction,
    toast,
    refreshState,
    moveActiveUserToRoom,
    updateActiveUserStatus,
    updateActiveUserAvatar,
    submitHandoff,
    assumeHandoff,
    resolveHandoff,
    assumeSchedule,
    completeSchedule,
    syncSchedulesNow,
  };
}
