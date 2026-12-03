import type { RoomEquipment, RoomType, TechnicianStatus } from './types.js';

export const MAX_STATUS_BUBBLE_LENGTH = 40;

export const ISO_TILE_WIDTH = 64;
export const ISO_TILE_HEIGHT = 32;

export const TI_PREP_KEYWORDS = [
  'informática',
  'lab',
  'som',
  'microfone',
  'projetor',
  'tv',
  'notebook',
  'evento',
  'auditório',
  'internet',
  'software',
] as const;

export const STATUS_METADATA: Record<
  TechnicianStatus,
  { label: string; shortLabel: string; colorHex: string }
> = {
  AVAILABLE: {
    label: 'Livre na Base',
    shortLabel: 'Livre',
    colorHex: '#22C55E',
  },
  IN_TICKET: {
    label: 'Em Chamado',
    shortLabel: 'Chamado',
    colorHex: '#3B82F6',
  },
  WORKBENCH: {
    label: 'Bancada',
    shortLabel: 'Bancada',
    colorHex: '#A855F7',
  },
  ROUTINE: {
    label: 'Rotina',
    shortLabel: 'Rotina',
    colorHex: '#06B6D4',
  },
  UNAVAILABLE: {
    label: 'Pausa / Indisponível',
    shortLabel: 'Pausa',
    colorHex: '#94A3B8',
  },
};

export const ROOM_EQUIPMENT_LABELS: Record<RoomEquipment, string> = {
  TV: 'TV',
  WHITEBOARD: 'Lousa',
  PROJECTOR: 'Projetor',
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  CLASSROOM: 'Sala de Aula',
  COMPUTER_LAB: 'Laboratório de Informática',
  AUDITORIUM: 'Auditório',
  TI_BASE: 'Base TI',
};
