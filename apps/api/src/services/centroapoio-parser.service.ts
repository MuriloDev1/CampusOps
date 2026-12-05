import { createHash } from 'node:crypto';
import { TI_PREP_KEYWORDS } from '@campusops/shared';
import { formatIsoDateLocal } from '../lib/date.js';

export interface ParsedScheduleItem {
  externalId: string;
  title: string;
  description: string;
  roomNameRaw: string;
  startsAt: Date;
  endsAt: Date;
  source: string;
}

export interface RoomMatchCandidate {
  id: string;
  code: string;
  name: string;
}

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&aacute;': 'á',
  '&agrave;': 'à',
  '&acirc;': 'â',
  '&atilde;': 'ã',
  '&eacute;': 'é',
  '&ecirc;': 'ê',
  '&iacute;': 'í',
  '&oacute;': 'ó',
  '&ocirc;': 'ô',
  '&otilde;': 'õ',
  '&uacute;': 'ú',
  '&ccedil;': 'ç',
  '&Aacute;': 'Á',
  '&Acirc;': 'Â',
  '&Atilde;': 'Ã',
  '&Eacute;': 'É',
  '&Ecirc;': 'Ê',
  '&Iacute;': 'Í',
  '&Oacute;': 'Ó',
  '&Ocirc;': 'Ô',
  '&Otilde;': 'Õ',
  '&Uacute;': 'Ú',
  '&Ccedil;': 'Ç',
};

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Identifica palavras-chave de preparo de TI (TI_PREP_KEYWORDS) no texto do agendamento,
 * ignorando acentuação e evitando falsos positivos em palavras curtas (ex.: "atividade" != "tv").
 */
export function extractTiPrepKeywords(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const matched: string[] = [];
  for (const keyword of TI_PREP_KEYWORDS) {
    const normalizedKeyword = normalizeText(keyword);
    let pattern: RegExp;

    if (normalizedKeyword === 'tv') {
      pattern = /(?<![a-z0-9])tvs?(?![a-z0-9])/;
    } else if (normalizedKeyword === 'som') {
      pattern = /(?<![a-z0-9])som(?![a-z0-9])/;
    } else if (normalizedKeyword === 'lab') {
      pattern = /(?<![a-z0-9])lab(?:s|oratorios?)?(?![a-z0-9])/;
    } else {
      pattern = new RegExp(`(?<![a-z0-9])${escapeRegExp(normalizedKeyword)}`);
    }

    if (pattern.test(normalized)) {
      matched.push(keyword);
    }
  }

  return matched;
}

function normalizeRoomToken(value: string): string {
  return normalizeText(value)
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripRoomPrefixes(normalized: string): string {
  return normalized
    .replace(/^(sala|laboratorio|lab)\s+/i, '')
    .trim();
}

/**
 * Mapeia o nome bruto da sala vindo do centroapoio.com.br para uma sala cadastrada no banco.
 */
export function matchRoomFromRawName(
  roomNameRaw: string,
  rooms: RoomMatchCandidate[],
): string | null {
  const rawNorm = normalizeRoomToken(roomNameRaw);
  if (!rawNorm) return null;

  const rawStripped = stripRoomPrefixes(rawNorm);

  // 1. Correspondência exata por código ou nome normalizado
  for (const room of rooms) {
    const codeNorm = normalizeRoomToken(room.code);
    const nameNorm = normalizeRoomToken(room.name);
    if (rawNorm === codeNorm || rawNorm === nameNorm) {
      return room.id;
    }
  }

  // 2. Correspondência exata removendo prefixos comuns ("Sala", "Lab", "Laboratório")
  for (const room of rooms) {
    const codeStripped = stripRoomPrefixes(normalizeRoomToken(room.code));
    const nameStripped = stripRoomPrefixes(normalizeRoomToken(room.name));
    if (
      rawStripped.length >= 2 &&
      (rawStripped === codeStripped || rawStripped === nameStripped)
    ) {
      return room.id;
    }
  }

  // 3. Correspondência por contenção (escolhe o candidato mais específico)
  let bestMatch: { id: string; score: number } | null = null;
  for (const room of rooms) {
    const candidates = [
      normalizeRoomToken(room.code),
      normalizeRoomToken(room.name),
      stripRoomPrefixes(normalizeRoomToken(room.code)),
      stripRoomPrefixes(normalizeRoomToken(room.name)),
    ].filter((token) => token.length >= 3);

    for (const token of candidates) {
      if (rawNorm.includes(token) || token.includes(rawStripped)) {
        const score = Math.min(token.length, rawNorm.length);
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { id: room.id, score };
        }
      }
    }
  }

  return bestMatch?.id ?? null;
}

export function buildDeterministicExternalId(parts: {
  source: string;
  dateKey: string;
  startsAt: Date;
  endsAt: Date;
  roomNameRaw: string;
  title: string;
}): string {
  const fingerprint = [
    parts.source,
    parts.dateKey,
    parts.startsAt.toISOString(),
    parts.endsAt.toISOString(),
    normalizeRoomToken(parts.roomNameRaw),
    normalizeText(parts.title),
  ].join('|');

  const hash = createHash('sha256').update(fingerprint).digest('hex').slice(0, 16);
  return `${parts.source}-${parts.dateKey}-${hash}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_match, dec: string) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity);
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDateWithTime(referenceDate: Date, hours: number, minutes: number): Date {
  return new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    hours,
    minutes,
    0,
    0,
  );
}

function parseTimeRangeFromText(
  text: string,
  referenceDate: Date,
): { startsAt: Date; endsAt: Date } | null {
  const rangeRegex =
    /(\d{1,2})[:h](\d{2})\s*(?:-|–|—|a|as|às|ate|até)\s*(\d{1,2})[:h](\d{2})/i;
  const rangeMatch = rangeRegex.exec(text);
  if (rangeMatch) {
    const startH = Number(rangeMatch[1]);
    const startM = Number(rangeMatch[2]);
    const endH = Number(rangeMatch[3]);
    const endM = Number(rangeMatch[4]);
    if (startH <= 23 && startM <= 59 && endH <= 23 && endM <= 59) {
      const startsAt = buildDateWithTime(referenceDate, startH, startM);
      const endsAt = buildDateWithTime(referenceDate, endH, endM);
      if (endsAt <= startsAt) {
        endsAt.setMinutes(startsAt.getMinutes() + 60);
      }
      return { startsAt, endsAt };
    }
  }

  const singleTimeRegex = /(\d{1,2})[:h](\d{2})/i;
  const singleMatch = singleTimeRegex.exec(text);
  if (singleMatch) {
    const startH = Number(singleMatch[1]);
    const startM = Number(singleMatch[2]);
    if (startH <= 23 && startM <= 59) {
      const startsAt = buildDateWithTime(referenceDate, startH, startM);
      const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
      return { startsAt, endsAt };
    }
  }

  return null;
}

function parseFlexibleDate(value: unknown, referenceDate: Date): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const timeOnly = /^(\d{1,2})[:h](\d{2})$/i.exec(trimmed);
    if (timeOnly) {
      const h = Number(timeOnly[1]);
      const m = Number(timeOnly[2]);
      if (h <= 23 && m <= 59) {
        return buildDateWithTime(referenceDate, h, m);
      }
    }
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function readStringField(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return null;
}

function parseJsonSchedule(rawBody: string, referenceDate: Date): ParsedScheduleItem[] {
  const parsedJson: unknown = JSON.parse(rawBody);
  const rawList: unknown[] = Array.isArray(parsedJson)
    ? parsedJson
    : parsedJson && typeof parsedJson === 'object'
      ? ((parsedJson as Record<string, unknown>).data ??
          (parsedJson as Record<string, unknown>).events ??
          (parsedJson as Record<string, unknown>).agendamentos ??
          (parsedJson as Record<string, unknown>).schedules ??
          (parsedJson as Record<string, unknown>).items ??
          []) as unknown[]
      : [];

  if (!Array.isArray(rawList)) return [];

  const dateKey = formatIsoDateLocal(referenceDate);
  const results: ParsedScheduleItem[] = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;

    const title =
      readStringField(record, ['title', 'titulo', 'evento', 'atividade', 'disciplina', 'name']) ??
      'Agendamento sem título';
    const description =
      readStringField(record, ['description', 'descricao', 'observacao', 'obs', 'detalhes']) ??
      title;
    const roomNameRaw =
      readStringField(record, ['roomNameRaw', 'room', 'sala', 'local', 'ambiente', 'espaco']) ??
      'Não informada';

    let startsAt = parseFlexibleDate(
      record.startsAt ?? record.inicio ?? record.start ?? record.horaInicio,
      referenceDate,
    );
    let endsAt = parseFlexibleDate(
      record.endsAt ?? record.fim ?? record.end ?? record.horaFim,
      referenceDate,
    );

    if (!startsAt) {
      const horarioStr = readStringField(record, ['horario', 'periodo', 'time']);
      if (horarioStr) {
        const range = parseTimeRangeFromText(horarioStr, referenceDate);
        if (range) {
          startsAt = range.startsAt;
          endsAt = range.endsAt;
        }
      }
    }

    if (!startsAt) continue;
    if (!endsAt || endsAt <= startsAt) {
      endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
    }

    const explicitId = readStringField(record, ['externalId', 'id', 'codigo']);
    const externalId = explicitId
      ? `centroapoio-${explicitId}`
      : buildDeterministicExternalId({
          source: 'centroapoio',
          dateKey,
          startsAt,
          endsAt,
          roomNameRaw,
          title,
        });

    results.push({
      externalId,
      title,
      description,
      roomNameRaw,
      startsAt,
      endsAt,
      source: 'centroapoio',
    });
  }

  return results;
}

function parseHtmlTableSchedules(html: string, referenceDate: Date): ParsedScheduleItem[] {
  const dateKey = formatIsoDateLocal(referenceDate);
  const results: ParsedScheduleItem[] = [];
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const rowContent = rowMatch[1] ?? '';
    const cells: string[] = [];

    let cellMatch: RegExpExecArray | null;
    cellRegex.lastIndex = 0;
    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const text = stripHtmlTags(cellMatch[1] ?? '');
      if (text.length > 0) {
        cells.push(text);
      }
    }

    if (cells.length < 2) continue;

    // Procura célula com horário (ex.: "08:00 - 10:00" ou "19h00 às 22h30")
    let timeIndex = -1;
    let timeRange: { startsAt: Date; endsAt: Date } | null = null;
    for (let i = 0; i < cells.length; i++) {
      const parsed = parseTimeRangeFromText(cells[i] ?? '', referenceDate);
      if (parsed) {
        timeIndex = i;
        timeRange = parsed;
        break;
      }
    }

    // Fallback: duas células consecutivas de início e fim ("19:00", "22:00")
    if (!timeRange && cells.length >= 3) {
      for (let i = 0; i < cells.length - 1; i++) {
        const combined = `${cells[i]} - ${cells[i + 1]}`;
        const parsed = parseTimeRangeFromText(combined, referenceDate);
        if (parsed) {
          timeIndex = i;
          timeRange = parsed;
          cells.splice(i + 1, 1);
          break;
        }
      }
    }

    if (!timeRange) continue;

    const remainingCells = cells.filter((_, idx) => idx !== timeIndex);
    if (remainingCells.length === 0) continue;

    const roomNameRaw = remainingCells[0] ?? 'Não informada';
    const title = remainingCells[1] ?? remainingCells[0] ?? 'Agendamento';
    const description =
      remainingCells.length >= 3 ? remainingCells.slice(2).join(' — ') : title;

    const externalId = buildDeterministicExternalId({
      source: 'centroapoio',
      dateKey,
      startsAt: timeRange.startsAt,
      endsAt: timeRange.endsAt,
      roomNameRaw,
      title,
    });

    results.push({
      externalId,
      title,
      description,
      roomNameRaw,
      startsAt: timeRange.startsAt,
      endsAt: timeRange.endsAt,
      source: 'centroapoio',
    });
  }

  return results;
}

/**
 * Faz o parsing do payload retornado por centroapoio.com.br (JSON ou HTML de tabela),
 * retornando eventos estruturados prontos para upsert idempotente.
 */
export function parseCentroApoioPayload(
  rawBody: string,
  contentType: string | null,
  referenceDate: Date = new Date(),
): ParsedScheduleItem[] {
  const trimmed = rawBody.trim();
  if (!trimmed) return [];

  const looksLikeJson =
    (contentType !== null && contentType.toLowerCase().includes('application/json')) ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('{');

  if (looksLikeJson) {
    try {
      return parseJsonSchedule(trimmed, referenceDate);
    } catch {
      // Se não for JSON válido, tenta seguir como HTML
    }
  }

  return parseHtmlTableSchedules(trimmed, referenceDate);
}
