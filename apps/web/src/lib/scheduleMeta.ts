import type { ScheduleEventDTO } from '@campusops/shared';

export type ScheduleCategory = 'TI_PREP' | 'WELLNESS' | 'REGULAR';

export interface ParsedScheduleMeta {
  turma: string | null;
  solicitante: string | null;
  responsavel: string | null;
  extra: string | null;
}

function normalizeStr(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const WELLNESS_PATTERNS: readonly RegExp[] = [
  /(?<![a-z0-9])limpeza(?![a-z0-9])/,
  /(?<![a-z0-9])bem[\s-]?estar(?![a-z0-9])/,
  /(?<![a-z0-9])higienizacao(?![a-z0-9])/,
  /(?<![a-z0-9])zeladoria(?![a-z0-9])/,
  /(?<![a-z0-9])faxina(?![a-z0-9])/,
  /(?<![a-z0-9])dedetizacao(?![a-z0-9])/,
];

export function isHousekeepingSchedule(ev: ScheduleEventDTO): boolean {
  const combined = normalizeStr(`${ev.title} ${ev.description}`);
  return WELLNESS_PATTERNS.some((p) => p.test(combined));
}

export function getScheduleCategory(ev: ScheduleEventDTO): ScheduleCategory {
  if (isHousekeepingSchedule(ev)) return 'WELLNESS';
  if (ev.requiresTiPrep) return 'TI_PREP';
  return 'REGULAR';
}

export function getScheduleResourceTag(ev: ScheduleEventDTO): string {
  const norm = normalizeStr(`${ev.room?.code ?? ''} ${ev.roomNameRaw}`);
  if (norm.includes('auditorio') || norm.includes('b1.1')) return 'Auditório';
  if (norm.includes('quadra')) return 'Quadra';
  if (norm.includes('vitrine')) return 'Vitrine';
  return 'Sala';
}

export function formatTiKeywordTag(keyword: string): string {
  const norm = normalizeStr(keyword);

  if (norm === 'lab' || norm.includes('laboratorio')) return 'Lab PC';
  if (norm.includes('projetor') || norm.includes('datashow')) return 'Projetor';
  if (
    norm.includes('audio') ||
    norm.includes('som') ||
    norm.includes('microfone') ||
    norm.includes('caixa')
  ) {
    return 'Áudio';
  }
  if (norm.includes('estudio') || norm.includes('video') || norm.includes('camera')) return 'Estúdio';
  if (norm.includes('lotacao')) return 'Lotação';
  if (norm.includes('notebook') || norm.includes('computador') || norm === 'pc') return 'PC / Notebook';
  if (
    norm.includes('hdmi') ||
    norm.includes('vga') ||
    norm.includes('cabo') ||
    norm.includes('adaptador')
  ) {
    return 'HDMI / Cabos';
  }
  if (
    norm.includes('zoom') ||
    norm.includes('meet') ||
    norm.includes('teams') ||
    norm.includes('transmissao')
  ) {
    return 'Transmissão';
  }
  if (norm.includes('tv')) return 'TV';
  if (norm.includes('kodu')) return 'KODU';
  if (norm.includes('vs code') || norm.includes('vscode')) return 'VS Code';
  if (norm.includes('autocad')) return 'AutoCAD';
  if (norm.includes('abrir o app') || norm.includes('abrir app')) return 'Abrir App';
  if (norm.includes('configurar')) return 'Configurar';
  if (norm.includes('software') || norm.includes('instal')) return 'Software';

  return keyword.charAt(0).toUpperCase() + keyword.slice(1);
}

/**
 * Extrai metadados estruturados (Turma/Curso, Solicitante e Depto. Responsável)
 * da descrição dos eventos vindos do centroapoio.com.br ou da grade noturna.
 */
export function parseScheduleMetaFields(ev: ScheduleEventDTO): ParsedScheduleMeta {
  const desc = ev.description.trim();
  const title = ev.title.trim();

  let turma: string | null = null;
  let solicitante: string | null = null;
  let responsavel: string | null = null;
  let extra: string | null = null;

  // Grade noturna: título "Noturno · TURMA"
  if (title.startsWith('Noturno ·')) {
    turma = title.replace(/^Noturno\s*·\s*/i, '').trim() || null;
  }

  // Campos do centroapoio.com.br
  const turmaMatch = /Turma\/P[úu]blico:\s*(.+?)(?=(?:\s+Solicitante:|\s+Respons[áa]vel:|\s*·\s*Resp\.:|$))/i.exec(desc);
  if (turmaMatch?.[1]) {
    turma = turmaMatch[1].replace(/[-–—·\s]+$/, '').trim();
  }

  const solMatch = /Solicitante:\s*(.+?)(?=(?:\s*[-–—]\s*Respons[áa]vel:|\s+Respons[áa]vel:|\s*·\s*Resp\.:|$))/i.exec(desc);
  if (solMatch?.[1]) {
    solicitante = solMatch[1].replace(/[-–—·\s]+$/, '').trim();
  }

  const respMatch = /(?:Respons[áa]vel|Resp\.):\s*(.+?)(?=(?:\s*·\s*Resp\.:|$))/i.exec(desc);
  if (respMatch?.[1]) {
    responsavel = respMatch[1].replace(/[-–—·\s]+$/, '').trim();
  }

  // Se nenhum campo estruturado do portal foi extraído, exibe a descrição como resumo curto
  if (!solicitante && !responsavel && desc !== title) {
    extra = desc;
  }

  return { turma, solicitante, responsavel, extra };
}

export function formatScheduleTime(iso: string | number): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getScheduleTimingMeta(
  ev: ScheduleEventDTO,
  nowMs: number,
): {
  isNow: boolean;
  isUpcoming60: boolean;
  minutesUntilStart: number;
  isPast: boolean;
} {
  const startMs = new Date(ev.startsAt).getTime();
  const endMs = new Date(ev.endsAt).getTime();
  const isNow = nowMs >= startMs && nowMs <= endMs;
  const isPast = nowMs > endMs;
  const minutesUntilStart = Math.max(0, Math.ceil((startMs - nowMs) / 60_000));
  const isUpcoming60 = !isNow && !isPast && startMs > nowMs && startMs - nowMs <= 60 * 60_000;

  return { isNow, isUpcoming60, minutesUntilStart, isPast };
}
