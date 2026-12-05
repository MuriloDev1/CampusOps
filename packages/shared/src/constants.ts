import type {
  AvatarConfig,
  HairStyle,
  RoomEquipment,
  RoomType,
  TechnicianStatus,
} from './types.js';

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

// ============================================================================
// Customização de Avatar (Habbo Lite — Paletas & Opções Permitidas)
// ============================================================================

export interface AvatarColorSwatch {
  label: string;
  hex: string;
}

export const AVATAR_SKIN_TONES: readonly AvatarColorSwatch[] = [
  { label: 'Claro', hex: '#F6D1B1' },
  { label: 'Pêssego', hex: '#E5A97C' },
  { label: 'Dourado', hex: '#C98758' },
  { label: 'Castanho', hex: '#9B603B' },
  { label: 'Ébano', hex: '#633A22' },
] as const;

export const AVATAR_SHIRT_COLORS: readonly AvatarColorSwatch[] = [
  { label: 'Azul Royal', hex: '#2563EB' },
  { label: 'Cinza Grafite', hex: '#475569' },
  { label: 'Verde Esmeralda', hex: '#10B981' },
  { label: 'Vinho', hex: '#9F1239' },
  { label: 'Preto', hex: '#1E293B' },
  { label: 'Laranja', hex: '#EA580C' },
] as const;

export const AVATAR_HAIR_COLORS: readonly AvatarColorSwatch[] = [
  { label: 'Preto', hex: '#1C1917' },
  { label: 'Castanho Escuro', hex: '#4A2C1A' },
  { label: 'Castanho Claro', hex: '#8B5A2B' },
  { label: 'Loiro', hex: '#D4A34A' },
  { label: 'Ruivo', hex: '#A83C20' },
  { label: 'Grisalho', hex: '#94A3B8' },
] as const;

export const AVATAR_HAIR_STYLES: readonly HairStyle[] = [
  'short',
  'ponytail',
  'curly',
  'cap',
  'bald',
] as const;

export const AVATAR_HAIR_STYLE_LABELS: Record<HairStyle, string> = {
  short: 'Curto',
  ponytail: 'Rabo de Cavalo',
  curly: 'Cacheado',
  cap: 'Boné',
  bald: 'Careca',
};

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function buildDefaultAvatarConfig(avatarColor?: string | null): AvatarConfig {
  const validShirt =
    avatarColor && HEX_COLOR_REGEX.test(avatarColor.trim())
      ? avatarColor.trim().toUpperCase()
      : '#2563EB';

  return {
    skinTone: '#E5A97C',
    shirtColor: validShirt,
    hairStyle: 'short',
    hairColor: '#1C1917',
    glasses: false,
  };
}
