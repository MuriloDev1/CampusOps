import type {
  AppStateDTO,
  AuthLoginPayload,
  AuthLoginResponse,
  AuthMemberDTO,
  AvatarConfig,
  CreateHandoffPayload,
  CreateKnowledgePayload,
  CreateMemberPayload,
  KnowledgeCategory,
  KnowledgeEntryDTO,
  ScheduleEventDTO,
  ScheduleSyncStatusDTO,
  ShiftHandoffDTO,
  TechnicianStatus,
  UpdateHandoffPayload,
  UpdateKnowledgePayload,
  UpdateMemberPayload,
  UpdateSchedulePrepPayload,
  UserDTO,
} from '@campusops/shared';

const AUTH_TOKEN_STORAGE_KEY = 'campusops:authToken';
const ACTIVE_USER_STORAGE_KEY = 'campusops:activeUserId';

export function getStoredAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthSession(token: string, userId: string): void {
  try {
    window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
  } catch {
    // ignora storage bloqueado
  }
}

export function clearStoredAuthSession(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
  } catch {
    // ignora storage bloqueado
  }
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function resolveBackendUrl(configuredRaw: string | undefined): string {
  const trimmed = configuredRaw?.trim();
  const browserHost = typeof window !== 'undefined' ? window.location?.hostname : undefined;
  const browserProtocol = typeof window !== 'undefined' ? window.location?.protocol : 'http:';

  if (trimmed && trimmed.length > 0) {
    if (browserHost && !isLoopbackHost(browserHost)) {
      try {
        const parsed = new URL(trimmed);
        if (isLoopbackHost(parsed.hostname)) {
          return `${browserProtocol}//${browserHost}:${parsed.port || '3001'}`;
        }
      } catch {
        // mantém URL configurada caso não seja URL absoluta padrão
      }
    }
    return trimmed.replace(/\/+$/, '');
  }

  if (browserHost) {
    return `${browserProtocol}//${browserHost}:3001`;
  }
  return 'http://localhost:3001';
}

export const API_BASE_URL = resolveBackendUrl(
  import.meta.env.VITE_API_URL as string | undefined,
);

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
  const hasBody = init?.body !== undefined && init?.body !== null;
  const token = getStoredAuthToken();
  const headers: Record<string, string> = {
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init?.headers)
        ? Object.fromEntries(init.headers)
        : (init?.headers ?? {})),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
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

export function fetchAuthMembers(): Promise<AuthMemberDTO[]> {
  return requestJson<AuthMemberDTO[]>('/api/auth/members');
}

export function fetchAuthMe(): Promise<{ user: UserDTO }> {
  return requestJson<{ user: UserDTO }>('/api/auth/me');
}

export function loginWithPin(payload: AuthLoginPayload): Promise<AuthLoginResponse> {
  return requestJson<AuthLoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createAuthMember(payload: CreateMemberPayload): Promise<AuthMemberDTO> {
  return requestJson<AuthMemberDTO>('/api/auth/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAuthMember(
  memberId: string,
  payload: UpdateMemberPayload,
): Promise<AuthMemberDTO> {
  return requestJson<AuthMemberDTO>(`/api/auth/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAuthMember(
  memberId: string,
): Promise<{ deleted: true; softDeleted: boolean; id: string }> {
  return requestJson<{ deleted: true; softDeleted: boolean; id: string }>(
    `/api/auth/members/${encodeURIComponent(memberId)}`,
    { method: 'DELETE' },
  );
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

export function fetchSchedulesByDay(day: 'today' | 'tomorrow'): Promise<ScheduleEventDTO[]> {
  return requestJson<ScheduleEventDTO[]>(`/api/schedules?day=${encodeURIComponent(day)}`);
}

export function fetchScheduleSyncStatus(): Promise<ScheduleSyncStatusDTO> {
  return requestJson<ScheduleSyncStatusDTO>('/api/schedules/sync-status');
}

export function triggerScheduleSync(): Promise<{
  ok: boolean;
  skipped?: boolean;
  count: number;
  syncedAt: string;
  error?: string;
  portalOffline?: boolean;
  status?: ScheduleSyncStatusDTO;
}> {
  return requestJson('/api/schedules/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchKnowledgeEntries(params?: {
  q?: string;
  category?: KnowledgeCategory;
  roomId?: string;
}): Promise<KnowledgeEntryDTO[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.category) qs.set('category', params.category);
  if (params?.roomId) qs.set('roomId', params.roomId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<KnowledgeEntryDTO[]>(`/api/knowledge${suffix}`);
}

export function createKnowledgeEntry(
  payload: CreateKnowledgePayload,
): Promise<KnowledgeEntryDTO> {
  return requestJson<KnowledgeEntryDTO>('/api/knowledge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateKnowledgeEntry(
  id: string,
  payload: UpdateKnowledgePayload,
): Promise<KnowledgeEntryDTO> {
  return requestJson<KnowledgeEntryDTO>(`/api/knowledge/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteKnowledgeEntry(id: string): Promise<{ deleted: true; id: string }> {
  return requestJson<{ deleted: true; id: string }>(`/api/knowledge/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
