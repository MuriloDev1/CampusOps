import type {
  KnowledgeEntryDTO,
  ScheduleEventDTO,
  ShiftHandoffDTO,
  UserDTO,
} from './types.js';

export const WS_EVENTS = {
  TECHNICIAN_UPDATED: 'technician:updated',
  TECHNICIAN_MOVED: 'technician:moved',
  HANDOFF_CREATED: 'handoff:created',
  HANDOFF_UPDATED: 'handoff:updated',
  SCHEDULE_UPDATED: 'schedule:updated',
  SCHEDULE_SYNCED: 'schedule:synced',
  KNOWLEDGE_UPDATED: 'knowledge:updated',
} as const;

export interface ServerToClientEvents {
  [WS_EVENTS.TECHNICIAN_UPDATED]: (user: UserDTO) => void;
  [WS_EVENTS.TECHNICIAN_MOVED]: (payload: {
    user: UserDTO;
    previousRoomId: string | null;
  }) => void;
  [WS_EVENTS.HANDOFF_CREATED]: (handoff: ShiftHandoffDTO) => void;
  [WS_EVENTS.HANDOFF_UPDATED]: (handoff: ShiftHandoffDTO) => void;
  [WS_EVENTS.SCHEDULE_UPDATED]: (event: ScheduleEventDTO) => void;
  [WS_EVENTS.SCHEDULE_SYNCED]: (payload: { count: number; syncedAt: string }) => void;
  [WS_EVENTS.KNOWLEDGE_UPDATED]: (payload: {
    action: 'created' | 'updated' | 'deleted';
    entry?: KnowledgeEntryDTO;
    id: string;
  }) => void;
}

export interface ClientToServerEvents {
  'floor:subscribe': (floorNumber: number) => void;
}
