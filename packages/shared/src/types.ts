export type TechnicianStatus =
  | 'AVAILABLE'
  | 'IN_TICKET'
  | 'WORKBENCH'
  | 'ROUTINE'
  | 'UNAVAILABLE';

export type UserRole = 'TECHNICIAN' | 'ADMIN';

export type RoomType = 'CLASSROOM' | 'COMPUTER_LAB' | 'AUDITORIUM' | 'TI_BASE';

export type RoomEquipment = 'TV' | 'WHITEBOARD' | 'PROJECTOR';

export type HandoffStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export type PrepStatus = 'NONE' | 'PENDING' | 'ASSUMED' | 'DONE';

export type RoomVisualState =
  | 'FREE'
  | 'PREP_PENDING'
  | 'TECH_ACTIVE'
  | 'HANDOFF_ALERT';

export interface SpawnOffset {
  x: number;
  y: number;
}

export interface FloorDTO {
  id: string;
  number: number;
  name: string;
  description: string | null;
  gridCols: number;
  gridRows: number;
}

export interface UserSummaryDTO {
  id: string;
  name: string;
  username: string;
  avatarColor: string;
  status: TechnicianStatus;
  statusText: string | null;
  currentRoomId: string | null;
  spawnSlotIndex: number;
}

export interface UserDTO extends UserSummaryDTO {
  role: UserRole;
  currentRoom?: {
    id: string;
    code: string;
    name: string;
    floorId: string;
  } | null;
}

export interface ShiftHandoffDTO {
  id: string;
  roomId: string;
  room?: {
    id: string;
    code: string;
    name: string;
    floorId: string;
  };
  problem: string;
  alreadyTried: string;
  nextStep: string;
  status: HandoffStatus;
  createdById: string;
  createdBy?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'>;
  assignedToId: string | null;
  assignedTo?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'> | null;
  resolvedById: string | null;
  resolvedBy?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'> | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleEventDTO {
  id: string;
  externalId: string | null;
  title: string;
  description: string;
  source: string;
  roomNameRaw: string;
  roomId: string | null;
  room?: {
    id: string;
    code: string;
    name: string;
    floorId: string;
  } | null;
  startsAt: string;
  endsAt: string;
  requiresTiPrep: boolean;
  matchedKeywords: string[];
  prepStatus: PrepStatus;
  preparedById: string | null;
  preparedBy?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'> | null;
}

export interface RoomDTO {
  id: string;
  code: string;
  name: string;
  block: string;
  floorId: string;
  type: RoomType;
  equipment: RoomEquipment;
  capacity: number;
  isComputerLab: boolean;
  isoX: number;
  isoY: number;
  isoWidth: number;
  isoHeight: number;
  spawnOffsets: SpawnOffset[];
  users?: UserSummaryDTO[];
  openHandoffsCount?: number;
  pendingPrepCount?: number;
}

export interface FloorWithRoomsDTO extends FloorDTO {
  rooms: RoomDTO[];
  activeTechniciansCount: number;
}

export interface UpdateStatusPayload {
  userId: string;
  status: TechnicianStatus;
  statusText?: string | null;
}

export interface MoveTechnicianPayload {
  userId: string;
  roomId: string;
}

export interface CreateHandoffPayload {
  roomId: string;
  problem: string;
  alreadyTried: string;
  nextStep: string;
  createdById: string;
}

export interface AssumePrepPayload {
  userId: string;
}
