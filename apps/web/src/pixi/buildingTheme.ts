export type BuildingKey =
  | 'A'
  | 'B'
  | 'C'
  | 'E'
  | 'F'
  | 'P'
  | 'FUND1'
  | 'AUD'
  | 'PATIO'
  | 'ENTRADA';

export interface BuildingTheme {
  id: BuildingKey;
  /** Cor hex de identidade arquitetônica (nunca conflita com vermelho/laranja/azul-claro de status) */
  accentHex: string;
  /** Cor numérica Pixi da borda frontal da laje */
  accent: number;
  /** Tint sutil da laje/plataforma do prédio */
  tint: number;
  /** Rótulo da placa de fachada */
  label: string;
  /** Rótulo curto para chips mobile */
  shortLabel: string;
}

/**
 * Identidade visual arquitetônica por prédio.
 * Propositalmente evita cores de status operacional (#FF4D5E, #FFB020, #3AA0FF, #2ED47A).
 */
export const BUILDING_THEMES: Record<BuildingKey, BuildingTheme> = {
  A: {
    id: 'A',
    accentHex: '#818CF8',
    accent: 0x818cf8,
    tint: 0x191d34,
    label: 'PRÉDIO A',
    shortLabel: 'Prédio A',
  },
  B: {
    id: 'B',
    accentHex: '#A78BFA',
    accent: 0xa78bfa,
    tint: 0x1e1a33,
    label: 'PRÉDIO B',
    shortLabel: 'Prédio B',
  },
  C: {
    id: 'C',
    accentHex: '#D946EF',
    accent: 0xd946ef,
    tint: 0x261830,
    label: 'PRÉDIO C',
    shortLabel: 'Prédio C',
  },
  E: {
    id: 'E',
    accentHex: '#14B8A6',
    accent: 0x14b8a6,
    tint: 0x132429,
    label: 'PRÉDIO E · APOIO',
    shortLabel: 'Prédio E',
  },
  F: {
    id: 'F',
    accentHex: '#C08457',
    accent: 0xc08457,
    tint: 0x241d19,
    label: 'PRÉDIO F',
    shortLabel: 'Prédio F',
  },
  P: {
    id: 'P',
    accentHex: '#5EEAD4',
    accent: 0x5eead4,
    tint: 0x142625,
    label: 'PRÉDIO P',
    shortLabel: 'Prédio P',
  },
  FUND1: {
    id: 'FUND1',
    accentHex: '#C4B5FD',
    accent: 0xc4b5fd,
    tint: 0x201c31,
    label: 'FUND 1',
    shortLabel: 'Fund 1',
  },
  AUD: {
    id: 'AUD',
    accentHex: '#C084FC',
    accent: 0xc084fc,
    tint: 0x241830,
    label: 'AUDITÓRIO',
    shortLabel: 'Auditório',
  },
  PATIO: {
    id: 'PATIO',
    accentHex: '#D6B37C',
    accent: 0xd6b37c,
    tint: 0x231f19,
    label: 'PÁTIO',
    shortLabel: 'Pátio',
  },
  ENTRADA: {
    id: 'ENTRADA',
    accentHex: '#94A3B8',
    accent: 0x94a3b8,
    tint: 0x1a212c,
    label: 'ENTRADA',
    shortLabel: 'Entrada',
  },
};

const FALLBACK_THEME: BuildingTheme = {
  id: 'A',
  accentHex: '#94A3B8',
  accent: 0x94a3b8,
  tint: 0x162131,
  label: 'BLOCO',
  shortLabel: 'Bloco',
};

export function resolveBuildingKey(blockOrId: string): BuildingKey | null {
  const norm = blockOrId
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (norm === 'a' || norm.includes('predio a')) return 'A';
  if (norm === 'b' || norm.includes('predio b')) return 'B';
  if (norm === 'c' || norm.includes('predio c')) return 'C';
  if (norm === 'e' || norm.includes('predio e')) return 'E';
  if (norm === 'f' || norm.includes('predio f')) return 'F';
  if (norm === 'p' || norm.includes('predio p')) return 'P';
  if (norm === 'fund1' || norm.includes('fund 1')) return 'FUND1';
  if (norm === 'aud' || norm.includes('auditorio')) return 'AUD';
  if (norm === 'patio' || norm.includes('patio central')) return 'PATIO';
  if (norm === 'entrada' || norm.includes('hall de entrada')) return 'ENTRADA';
  return null;
}

export function getBuildingTheme(blockOrId: string): BuildingTheme {
  const key = resolveBuildingKey(blockOrId);
  return key ? BUILDING_THEMES[key] : FALLBACK_THEME;
}
