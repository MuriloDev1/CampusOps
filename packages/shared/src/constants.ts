import type {
  AvatarAccessory,
  AvatarConfig,
  AvatarHandItem,
  FacialHairStyle,
  HairStyle,
  KnowledgeCategory,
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
  'abrir o app',
  'abrir app',
  'instalar',
  'configurar',
  'kodu',
  'vs code',
  'vscode',
  'autocad',
] as const;

export const STATUS_METADATA: Record<
  TechnicianStatus,
  { label: string; shortLabel: string; colorHex: string }
> = {
  AVAILABLE: {
    label: 'Livre - apoio',
    shortLabel: 'Livre - apoio',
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

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  FORMATTING: 'Formatação',
  TROUBLESHOOTING: 'Soluções Rápidas',
  ROOM_SETUP: 'Salas & Auditório',
  NETWORK_INFRA: 'Rede & Infra',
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
  { label: 'Preto Profundo', hex: '#141416' },
  { label: 'Castanho Escuro', hex: '#4A2C1A' },
  { label: 'Castanho Claro', hex: '#8B5A2B' },
  { label: 'Loiro Dourado', hex: '#D9A441' },
  { label: 'Ruivo Acobreado', hex: '#B54321' },
  { label: 'Platinado / Grisalho', hex: '#CBD5E1' },
  { label: 'Azul Ciano', hex: '#06B6D4' },
  { label: 'Roxo', hex: '#9333EA' },
] as const;

export const AVATAR_CAP_COLORS: readonly AvatarColorSwatch[] = [
  { label: 'Azul Royal', hex: '#2563EB' },
  { label: 'Preto', hex: '#1E293B' },
  { label: 'Vermelho', hex: '#DC2626' },
  { label: 'Verde', hex: '#10B981' },
  { label: 'Laranja', hex: '#EA580C' },
  { label: 'Grafite', hex: '#475569' },
  { label: 'Roxo', hex: '#7C3AED' },
  { label: 'Amarelo', hex: '#EAB308' },
] as const;

export const AVATAR_HAIR_STYLES: readonly HairStyle[] = [
  'SHORT',
  'UNDERCUT',
  'SIDE_PART',
  'CURLY',
  'AFRO',
  'MEDIUM',
  'LONG',
  'PONYTAIL',
  'BUN',
  'TWISTS_STRAIGHT',
  'BEDHEAD',
  'JEWFRO',
  'BUZZCUT',
  'CAP',
  'BALD',
] as const;

export const AVATAR_HAIR_STYLE_LABELS: Record<HairStyle, string> = {
  SHORT: 'Curto Clássico',
  UNDERCUT: 'Topete',
  SIDE_PART: 'Franja Lateral',
  CURLY: 'Cacheado',
  AFRO: 'Black Power',
  MEDIUM: 'Médio',
  LONG: 'Longo Solto',
  PONYTAIL: 'Rabo de Cavalo',
  BUN: 'Coque',
  TWISTS_STRAIGHT: 'Twists / Tranças',
  BEDHEAD: 'Repicado',
  JEWFRO: 'Volumoso',
  BUZZCUT: 'Raspado / Buzzcut',
  CAP: 'Boné',
  BALD: 'Careca',
};

export const AVATAR_FACIAL_HAIR_STYLES: readonly FacialHairStyle[] = [
  'NONE',
  'STUBBLE',
  'GOATEE',
  'FULL_BEARD',
] as const;

export const AVATAR_FACIAL_HAIR_LABELS: Record<FacialHairStyle, string> = {
  NONE: 'Sem barba',
  STUBBLE: 'Barba feita',
  GOATEE: 'Cavanhaque',
  FULL_BEARD: 'Barba cheia',
};

export const AVATAR_ACCESSORIES: readonly AvatarAccessory[] = [
  'NONE',
  'GLASSES',
  'HEADSET',
  'BEANIE',
  'SANTA_HAT',
] as const;

export const AVATAR_ACCESSORY_LABELS: Record<AvatarAccessory, string> = {
  NONE: 'Nenhum',
  GLASSES: 'Óculos',
  HEADSET: 'Headset TI',
  BEANIE: 'Gorro',
  SANTA_HAT: 'Gorro de Natal',
};

export const AVATAR_HAND_ITEMS: readonly AvatarHandItem[] = [
  'TABLET',
  'COFFEE',
  'LAPTOP',
  'CABLE',
] as const;

export const AVATAR_HAND_ITEM_LABELS: Record<AvatarHandItem, string> = {
  TABLET: 'Tablet',
  COFFEE: 'Café',
  LAPTOP: 'Notebook',
  CABLE: 'Cabo de Rede',
};

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function normalizeHairStyle(value: unknown): HairStyle {
  if (typeof value !== 'string') return 'SHORT';
  const upper = value.trim().toUpperCase();
  if ((AVATAR_HAIR_STYLES as readonly string[]).includes(upper)) {
    return upper as HairStyle;
  }
  return 'SHORT';
}

export function normalizeFacialHair(value: unknown): FacialHairStyle {
  if (typeof value !== 'string') return 'NONE';
  const upper = value.trim().toUpperCase();
  if ((AVATAR_FACIAL_HAIR_STYLES as readonly string[]).includes(upper)) {
    return upper as FacialHairStyle;
  }
  return 'NONE';
}

export function normalizeAvatarAccessory(value: unknown, legacyGlasses?: boolean): AvatarAccessory {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if ((AVATAR_ACCESSORIES as readonly string[]).includes(upper)) {
      return upper as AvatarAccessory;
    }
  }
  return legacyGlasses ? 'GLASSES' : 'NONE';
}

export function normalizeAvatarHandItem(value: unknown): AvatarHandItem {
  if (typeof value !== 'string') return 'TABLET';
  const upper = value.trim().toUpperCase();
  if (upper === 'CABLES') return 'CABLE';
  if ((AVATAR_HAND_ITEMS as readonly string[]).includes(upper)) {
    return upper as AvatarHandItem;
  }
  return 'TABLET';
}

export function buildDefaultAvatarConfig(avatarColor?: string | null): AvatarConfig {
  const validShirt =
    avatarColor && HEX_COLOR_REGEX.test(avatarColor.trim())
      ? avatarColor.trim().toUpperCase()
      : '#2563EB';

  return {
    skinTone: '#E5A97C',
    shirtColor: validShirt,
    hairStyle: 'SHORT',
    hairColor: '#141416',
    capColor: validShirt,
    glasses: false,
    facialHair: 'NONE',
    accessory: 'NONE',
    handItem: 'TABLET',
  };
}

export function normalizeAvatarConfig(
  raw: unknown,
  avatarColor?: string | null,
): AvatarConfig {
  const fallback = buildDefaultAvatarConfig(avatarColor);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  const obj = raw as Record<string, unknown>;
  const skinTone =
    typeof obj.skinTone === 'string' && HEX_COLOR_REGEX.test(obj.skinTone.trim())
      ? obj.skinTone.trim().toUpperCase()
      : fallback.skinTone;
  const shirtColor =
    typeof obj.shirtColor === 'string' && HEX_COLOR_REGEX.test(obj.shirtColor.trim())
      ? obj.shirtColor.trim().toUpperCase()
      : fallback.shirtColor;
  const hairStyle = normalizeHairStyle(obj.hairStyle);
  const hairColor =
    typeof obj.hairColor === 'string' && HEX_COLOR_REGEX.test(obj.hairColor.trim())
      ? obj.hairColor.trim().toUpperCase()
      : fallback.hairColor;
  const capColor =
    typeof obj.capColor === 'string' && HEX_COLOR_REGEX.test(obj.capColor.trim())
      ? obj.capColor.trim().toUpperCase()
      : hairStyle === 'CAP'
        ? hairColor
        : shirtColor;

  const legacyGlasses =
    typeof obj.glasses === 'boolean'
      ? obj.glasses
      : typeof obj.hasGlasses === 'boolean'
        ? obj.hasGlasses
        : false;
  const accessory = normalizeAvatarAccessory(obj.accessory, legacyGlasses);
  const glasses = accessory === 'GLASSES';
  const facialHair = normalizeFacialHair(obj.facialHair);
  const handItem = normalizeAvatarHandItem(obj.handItem);

  return {
    skinTone,
    shirtColor,
    hairStyle,
    hairColor,
    capColor,
    glasses,
    facialHair,
    accessory,
    handItem,
  };
}
