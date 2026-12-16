import type { RoomType, TechnicianStatus } from '@campusops/shared';

export const THEME_HEX = {
  ink950: '#080C14',
  ink900: '#0E1522',
  ink800: '#16202F',
  line: '#2A3A52',
  alert: '#FF4D5E',
  warn: '#FFB020',
  onsite: '#3AA0FF',
  ok: '#2ED47A',
  accent: '#1FB6A6',
} as const;

export interface StatusPresentation {
  label: string;
  shortLabel: string;
  glyph: string;
  colorHex: string;
}

/**
 * Representação acessível de status: sempre combina cor + glifo + texto.
 * Livre ●, Em Chamado ▲, Bancada ◼, Rotina ◆, Pausa ○
 */
export const STATUS_PRESENTATION: Record<TechnicianStatus, StatusPresentation> = {
  AVAILABLE: {
    label: 'Livre - apoio',
    shortLabel: 'Livre - apoio',
    glyph: '●',
    colorHex: THEME_HEX.ok,
  },
  IN_TICKET: {
    label: 'Em Chamado',
    shortLabel: 'Chamado',
    glyph: '▲',
    colorHex: THEME_HEX.onsite,
  },
  WORKBENCH: {
    label: 'Bancada',
    shortLabel: 'Bancada',
    glyph: '◼',
    colorHex: THEME_HEX.accent,
  },
  ROUTINE: {
    label: 'Rotina',
    shortLabel: 'Rotina',
    glyph: '◆',
    colorHex: THEME_HEX.warn,
  },
  UNAVAILABLE: {
    label: 'Pausa / Indisponível',
    shortLabel: 'Pausa',
    glyph: '○',
    colorHex: '#8A9BB3',
  },
};

export interface AgeBadgeInfo {
  label: string;
  hours: number;
  severity: 'neutral' | 'warn' | 'alert';
  isStalled: boolean;
}

/**
 * Classifica idade de passagem de turno a partir do createdAt existente:
 * <4h neutro | 4-24h warn | >24h alert com rótulo "PARADO"
 */
export function getHandoffAgeInfo(createdAtIso: string, nowMs: number = Date.now()): AgeBadgeInfo {
  const createdMs = new Date(createdAtIso).getTime();
  const diffMs = Math.max(0, nowMs - createdMs);
  const diffMin = Math.floor(diffMs / 60_000);
  const hours = diffMs / 3_600_000;

  let label: string;
  if (diffMin < 1) {
    label = '<1m';
  } else if (diffMin < 60) {
    label = `${diffMin}m`;
  } else {
    label = `${Math.floor(hours)}h`;
  }

  if (hours > 24) {
    return { label, hours, severity: 'alert', isStalled: true };
  }
  if (hours >= 4) {
    return { label, hours, severity: 'warn', isStalled: false };
  }
  return { label, hours, severity: 'neutral', isStalled: false };
}

export function formatTimeAgoCompact(timestampMs: number, nowMs: number = Date.now()): string {
  const diffMin = Math.max(0, Math.floor((nowMs - timestampMs) / 60_000));
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin}m`;
  const hours = Math.floor(diffMin / 60);
  return `há ${hours}h`;
}

/**
 * Remove redundância de rótulo de sala (ex.: code="P1.3", name="Sala P1.3" -> "P1.3").
 */
export function formatCompactRoomLabel(room?: { code: string; name: string } | null): string {
  if (!room) return 'Sem sala';
  const codeNorm = room.code.trim().toLowerCase();
  const nameNorm = room.name.trim().toLowerCase();
  if (
    nameNorm === codeNorm ||
    nameNorm === `sala ${codeNorm}` ||
    nameNorm.replace(/\./g, '').includes(codeNorm.replace(/-/g, ' '))
  ) {
    return room.code;
  }
  return room.code;
}

export interface RoomFurnitureSpec {
  furnitureLabel: string;
  unitLabel: string;
}

export function getRoomFurnitureSpec(type: RoomType, isComputerLab: boolean): RoomFurnitureSpec {
  if (type === 'COMPUTER_LAB' || isComputerLab) {
    return {
      furnitureLabel: 'Bancadas de PC com monitores',
      unitLabel: 'estações',
    };
  }
  if (type === 'AUDITORIUM') {
    return {
      furnitureLabel: 'Poltronas em degraus + palco',
      unitLabel: 'lugares',
    };
  }
  if (type === 'TI_BASE') {
    return {
      furnitureLabel: 'Bancada técnica + rack de rede',
      unitLabel: 'postos',
    };
  }
  return {
    furnitureLabel: 'Carteiras individuais + mesa docente',
    unitLabel: 'cadeiras',
  };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
