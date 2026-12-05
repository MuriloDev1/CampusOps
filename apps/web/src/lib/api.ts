import type {
  AppStateDTO,
  AvatarConfig,
  CreateHandoffPayload,
  ScheduleEventDTO,
  ShiftHandoffDTO,
  TechnicianStatus,
  UpdateHandoffPayload,
  UpdateSchedulePrepPayload,
  UserDTO,
} from '@campusops/shared';

const DEFAULT_API_URL = 'http://localhost:3001';

export const API_BASE_URL = (
  (import.meta.env.VITE_API_URL as string | undefined) ?? DEFAULT_API_URL
).replace(/\/+$/, '');

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const errObj =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as { error?: { code?: string; message?: string } }).error
        : undefined;
    throw new ApiRequestError(
      response.status,
      errObj?.code ?? 'HTTP_ERROR',
      errObj?.message ?? `Erro HTTP ${response.status} ao acessar ${path}`,
    );
  }

  return payload as T;
}

export function fetchAppState(): Promise<AppStateDTO> {
  return requestJson<AppStateDTO>('/api/state');
}

export function moveTechnicianLocation(userId: string, currentRoomId: string): Promise<UserDTO> {
  return requestJson<UserDTO>(`/api/users/${encodeURIComponent(userId)}/location`, {
    method: 'PATCH',
    body: JSON.stringify({ currentRoomId }),
  });
}

export function updateTechnicianStatus(
  userId: string,
  payload: { status?: TechnicianStatus; statusText?: string | null },
): Promise<UserDTO> {
  return requestJson<UserDTO>(`/api/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateTechnicianAvatar(
  userId: string,
  avatarConfig: AvatarConfig,
): Promise<UserDTO> {
  return requestJson<UserDTO>(`/api/users/${encodeURIComponent(userId)}/avatar`, {
    method: 'PATCH',
    body: JSON.stringify({ avatarConfig }),
  });
}

export function fetchHandoffs(params?: {
  status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'ACTIVE' | 'ALL';
}): Promise<ShiftHandoffDTO[]> {
  const qs = params?.status ? `?status=${encodeURIComponent(params.status)}` : '';
  return requestJson<ShiftHandoffDTO[]>(`/api/handoffs${qs}`);
}

export function createShiftHandoff(payload: CreateHandoffPayload): Promise<ShiftHandoffDTO> {
  return requestJson<ShiftHandoffDTO>('/api/handoffs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateShiftHandoff(
  handoffId: string,
  payload: UpdateHandoffPayload,
): Promise<ShiftHandoffDTO> {
  return requestJson<ShiftHandoffDTO>(`/api/handoffs/${encodeURIComponent(handoffId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export interface UpdateSchedulePrepResponse {
  schedule: ScheduleEventDTO;
  technician: UserDTO | null;
}

export function updateSchedulePrep(
  scheduleId: string,
  payload: UpdateSchedulePrepPayload,
): Promise<UpdateSchedulePrepResponse> {
  return requestJson<UpdateSchedulePrepResponse>(
    `/api/schedules/${encodeURIComponent(scheduleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function triggerScheduleSync(): Promise<{
  ok: boolean;
  count: number;
  syncedAt: string;
  error?: string;
}> {
  return requestJson('/api/schedules/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
