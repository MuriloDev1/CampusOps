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

export type KnowledgeCategory =
  | 'FORMATTING'
  | 'TROUBLESHOOTING'
  | 'ROOM_SETUP'
  | 'NETWORK_INFRA';

export type RoomVisualState =
  | 'FREE'
  | 'PREP_PENDING'
  | 'TECH_ACTIVE'
  | 'HANDOFF_ALERT';

export type HairStyle =
  | 'SHORT'
  | 'UNDERCUT'
  | 'SIDE_PART'
  | 'CURLY'
  | 'AFRO'
  | 'MEDIUM'
  | 'LONG'
  | 'PONYTAIL'
  | 'BUN'
  | 'TWISTS_STRAIGHT'
  | 'BEDHEAD'
  | 'JEWFRO'
  | 'BUZZCUT'
  | 'CAP'
  | 'BALD';

export type FacialHairStyle = 'NONE' | 'STUBBLE' | 'GOATEE' | 'FULL_BEARD';

export type AvatarAccessory = 'NONE' | 'GLASSES' | 'HEADSET' | 'BEANIE' | 'SANTA_HAT';

export type AvatarHandItem = 'TABLET' | 'COFFEE' | 'LAPTOP' | 'CABLE';

export interface AvatarConfig {
  skinTone: string;
  shirtColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  capColor?: string;
  glasses: boolean;
  facialHair?: FacialHairStyle;
  accessory?: AvatarAccessory;
  handItem?: AvatarHandItem;
}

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
  avatarConfig: AvatarConfig;
  status: TechnicianStatus;
  statusText: string | null;
  currentRoomId: string | null;
  spawnSlotIndex: number;
}

export interface UserDTO extends UserSummaryDTO {
  role: UserRole;
  email?: string | null;
  currentRoom?: {
    id: string;
    code: string;
    name: string;
    floorId: string;
  } | null;
}

export interface AuthMemberDTO {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  email?: string | null;
  avatarColor: string;
  avatarConfig: AvatarConfig;
  hasPin: boolean;
}

export interface AuthLoginPayload {
  userId: string;
  pin: string;
}

export interface AuthLoginResponse {
  token: string;
  user: UserDTO;
}

export interface CreateMemberPayload {
  name: string;
  role?: UserRole;
  email?: string | null;
}

export interface UpdateMemberPayload {
  name?: string;
  role?: UserRole;
  isActive?: boolean;
  resetPin?: boolean;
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
    floorNumber?: number;
    floorName?: string;
  } | null;
  startsAt: string;
  endsAt: string;
  timeRangeLabel?: string;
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

export interface UpdateAvatarPayload {
  avatarConfig: AvatarConfig;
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

export interface UpdateHandoffPayload {
  action?: 'ASSUME' | 'RESOLVE' | 'REOPEN';
  status?: HandoffStatus;
  userId?: string;
  assignedToId?: string | null;
  resolvedById?: string | null;
  problem?: string;
  alreadyTried?: string;
  nextStep?: string;
}

export interface UpdateSchedulePrepPayload {
  userId?: string;
  prepStatus?: PrepStatus;
  moveTechnician?: boolean;
}

export interface AppStateDTO {
  floors: FloorWithRoomsDTO[];
  users: UserDTO[];
  handoffs: ShiftHandoffDTO[];
  schedules: ScheduleEventDTO[];
  serverTime: string;
}

export interface ScheduleSyncStatusDTO {
  enabled: boolean;
  running: boolean;
  sourceUrl: string;
  intervalMs: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  lastSyncedCount: number;
  portalOffline: boolean;
}

export interface KnowledgeEntryDTO {
  id: string;
  title: string;
  category: KnowledgeCategory;
  problemSummary: string;
  steps: string[];
  tags: string[];
  roomId: string | null;
  room?: {
    id: string;
    code: string;
    name: string;
    floorId: string;
  } | null;
  createdById: string;
  createdBy?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'>;
  updatedById: string | null;
  updatedBy?: Pick<UserSummaryDTO, 'id' | 'name' | 'username' | 'avatarColor'> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateKnowledgePayload {
  title: string;
  category: KnowledgeCategory;
  problemSummary: string;
  steps: string[];
  tags: string[];
  roomId?: string | null;
  userId: string;
}

export interface UpdateKnowledgePayload {
  title?: string;
  category?: KnowledgeCategory;
  problemSummary?: string;
  steps?: string[];
  tags?: string[];
  roomId?: string | null;
  userId?: string;
}
