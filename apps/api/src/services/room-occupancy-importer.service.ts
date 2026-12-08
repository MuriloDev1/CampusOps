import { PrepStatus, RoomType, type PrismaClient } from '@prisma/client';
import { formatIsoDateLocal } from '../lib/date.js';
import { extractTiPrepKeywords } from './centroapoio-parser.service.js';

export type WeekdayKey = 'SEGUNDA' | 'TERCA' | 'QUARTA' | 'QUINTA' | 'SEXTA';

export interface OccupancyRow {
  roomCode: string;
  capacity: number;
  weekday: WeekdayKey;
  turma: string;
  qtde: number;
  sobra: number;
}

const STUDIO_ROOM_CODES = new Set(['VÍDEO', 'VIDEO', 'ÁUDIO', 'AUDIO', 'FOTO']);

export function getWeekdayKeyForDate(date: Date, fallback: WeekdayKey = 'SEGUNDA'): WeekdayKey {
  const day = date.getDay(); // 0=Dom, 1=Seg ... 5=Sex, 6=Sab
  if (day === 1) return 'SEGUNDA';
  if (day === 2) return 'TERCA';
  if (day === 3) return 'QUARTA';
  if (day === 4) return 'QUINTA';
  if (day === 5) return 'SEXTA';
  return fallback;
}

export function normalizeRoomCodeKey(code: string): string {
  return code
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

/**
 * Grade semanal real extraída de MAPA_SALAS_Noite_26_2_AMS_V13.pdf (ATHON — Noite, 19:00–22:30).
 */
export const COORDINATOR_WEEKLY_OCCUPANCY: readonly OccupancyRow[] = [
  // =========================================================================
  // PRÉDIO P (Térreo + 1º/2º Andar)
  // =========================================================================
  { roomCode: 'VÍDEO', capacity: 30, weekday: 'SEXTA', turma: '7PP', qtde: 10, sobra: 20 },
  { roomCode: 'ÁUDIO', capacity: 28, weekday: 'SEGUNDA', turma: '3AUDION/4AUDION', qtde: 20, sobra: 8 },
  { roomCode: 'ÁUDIO', capacity: 28, weekday: 'TERCA', turma: '3AUDION/4AUDION', qtde: 20, sobra: 8 },
  { roomCode: 'ÁUDIO', capacity: 28, weekday: 'QUINTA', turma: '8PPN/8DGN', qtde: 21, sobra: 7 },
  { roomCode: 'ÁUDIO', capacity: 28, weekday: 'SEXTA', turma: '7PP', qtde: 10, sobra: 18 },
  { roomCode: 'FOTO', capacity: 36, weekday: 'SEGUNDA', turma: '4FOTON', qtde: 2, sobra: 34 },
  { roomCode: 'FOTO', capacity: 36, weekday: 'TERCA', turma: '4FOTON', qtde: 2, sobra: 34 },
  { roomCode: 'FOTO', capacity: 36, weekday: 'QUINTA', turma: '1AUDIO/2AUDIO', qtde: 22, sobra: 14 },
  { roomCode: 'FOTO', capacity: 36, weekday: 'SEXTA', turma: '1AUDIO/2AUDIO', qtde: 22, sobra: 14 },
  { roomCode: 'P1.2', capacity: 38, weekday: 'SEGUNDA', turma: 'EMBRAER', qtde: 20, sobra: 18 },
  { roomCode: 'P1.2', capacity: 38, weekday: 'TERCA', turma: 'EMBRAER', qtde: 20, sobra: 18 },
  { roomCode: 'P1.2', capacity: 38, weekday: 'QUARTA', turma: 'EMBRAER', qtde: 20, sobra: 18 },
  { roomCode: 'P1.2', capacity: 38, weekday: 'QUINTA', turma: 'EMBRAER', qtde: 20, sobra: 18 },
  { roomCode: 'P1.2', capacity: 38, weekday: 'SEXTA', turma: 'EMBRAER', qtde: 20, sobra: 18 },

  // =========================================================================
  // PRÉDIO C (Térreo + 1º/2º Andar)
  // =========================================================================
  { roomCode: 'Ateliê', capacity: 21, weekday: 'SEGUNDA', turma: '1SMODN/2SMODN', qtde: 10, sobra: 11 },
  { roomCode: 'Ateliê', capacity: 21, weekday: 'TERCA', turma: '1SMODN/2SMODN', qtde: 10, sobra: 11 },
  { roomCode: 'Ateliê', capacity: 21, weekday: 'QUINTA', turma: '4SMODN', qtde: 3, sobra: 18 },
  { roomCode: 'Ateliê', capacity: 21, weekday: 'SEXTA', turma: '4SMODN', qtde: 3, sobra: 18 },
  { roomCode: 'C1.1', capacity: 36, weekday: 'SEGUNDA', turma: 'MBA', qtde: 18, sobra: 18 },
  { roomCode: 'C1.1', capacity: 36, weekday: 'QUARTA', turma: 'MBA', qtde: 18, sobra: 18 },
  { roomCode: 'C1.1', capacity: 36, weekday: 'QUINTA', turma: '6ARQN', qtde: 16, sobra: 20 },
  { roomCode: 'C1.1', capacity: 36, weekday: 'SEXTA', turma: '3AUDION/4AUDION', qtde: 20, sobra: 16 },
  { roomCode: 'C2.1', capacity: 36, weekday: 'SEGUNDA', turma: 'MBA', qtde: 18, sobra: 18 },
  { roomCode: 'C2.1', capacity: 36, weekday: 'TERCA', turma: '6ADMN/6CCN', qtde: 25, sobra: 11 },
  { roomCode: 'C2.1', capacity: 36, weekday: 'QUARTA', turma: 'MBA', qtde: 18, sobra: 18 },
  { roomCode: 'C2.1', capacity: 36, weekday: 'QUINTA', turma: '1GF/2GF/2GC/1GCE/2GCE', qtde: 22, sobra: 14 },
  { roomCode: 'C2.1', capacity: 36, weekday: 'SEXTA', turma: '1GF/2GF/2GC/1GCE/2GCE', qtde: 22, sobra: 14 },
  { roomCode: 'C2.2', capacity: 15, weekday: 'SEGUNDA', turma: '5ADMN', qtde: 2, sobra: 13 },
  { roomCode: 'C2.2', capacity: 15, weekday: 'TERCA', turma: '10ARQN/10ARQN-B', qtde: 20, sobra: -5 },
  { roomCode: 'C2.2', capacity: 15, weekday: 'QUARTA', turma: '6DGN', qtde: 3, sobra: 12 },
  { roomCode: 'C2.2', capacity: 15, weekday: 'QUINTA', turma: '3ARQN/4ARQN', qtde: 10, sobra: 5 },
  { roomCode: 'C2.2', capacity: 15, weekday: 'SEXTA', turma: '3ARQN/4ARQN', qtde: 10, sobra: 5 },
  { roomCode: 'C2.3', capacity: 24, weekday: 'QUARTA', turma: '2FISIO', qtde: 19, sobra: 5 },
  { roomCode: 'C2.3', capacity: 24, weekday: 'QUINTA', turma: '6PRODN/6MEC/6COMP · 9COMPN/9MECN', qtde: 17, sobra: 7 },
  { roomCode: 'C2.4', capacity: 15, weekday: 'SEGUNDA', turma: '4ARQN/3ARQN', qtde: 10, sobra: 5 },
  { roomCode: 'C2.4', capacity: 15, weekday: 'TERCA', turma: '4ARQN/3ARQN', qtde: 10, sobra: 5 },
  { roomCode: 'C2.4', capacity: 15, weekday: 'QUARTA', turma: '9PPN', qtde: 9, sobra: 6 },
  { roomCode: 'C2.4', capacity: 15, weekday: 'QUINTA', turma: '2LOG', qtde: 4, sobra: 11 },
  { roomCode: 'C2.4', capacity: 15, weekday: 'SEXTA', turma: '2LOG', qtde: 4, sobra: 11 },
  { roomCode: 'C2.5', capacity: 20, weekday: 'SEGUNDA', turma: '6ARQN', qtde: 16, sobra: 4 },
  { roomCode: 'C2.5', capacity: 20, weekday: 'TERCA', turma: '8CEN/8RIN', qtde: 10, sobra: 10 },
  { roomCode: 'C2.5', capacity: 20, weekday: 'QUARTA', turma: '6COMP', qtde: 12, sobra: 8 },
  { roomCode: 'C2.5', capacity: 20, weekday: 'QUINTA', turma: '2NUTRI', qtde: 9, sobra: 11 },
  { roomCode: 'C2.5', capacity: 20, weekday: 'SEXTA', turma: '2FAR', qtde: 3, sobra: 17 },

  // =========================================================================
  // PRÉDIO E (1º, 2º e 3º Andar)
  // =========================================================================
  { roomCode: 'Eletrônica', capacity: 53, weekday: 'SEGUNDA', turma: '4ADSN', qtde: 7, sobra: 46 },
  { roomCode: 'Eletrônica', capacity: 53, weekday: 'TERCA', turma: '4ADSN', qtde: 7, sobra: 46 },
  { roomCode: 'Física', capacity: 60, weekday: 'SEGUNDA', turma: '1MEC/2MEC/3MEC/1COMP/2COMP', qtde: 25, sobra: 35 },
  { roomCode: 'Física', capacity: 60, weekday: 'QUINTA', turma: '1MEC/2MEC/3MEC/4MEC/1COMP/2COMP', qtde: 28, sobra: 32 },
  { roomCode: 'Física', capacity: 60, weekday: 'SEXTA', turma: '1MEC/2MEC/3MEC/4MEC/1COMP/2COMP', qtde: 28, sobra: 32 },
  { roomCode: 'Fortran', capacity: 40, weekday: 'TERCA', turma: '6PPN/6DGN', qtde: 32, sobra: 8 },
  { roomCode: 'Fortran', capacity: 40, weekday: 'QUARTA', turma: '8DGN', qtde: 3, sobra: 37 },
  { roomCode: 'Fortran', capacity: 40, weekday: 'QUINTA', turma: '2DG/4DG', qtde: 5, sobra: 35 },
  { roomCode: 'Fortran', capacity: 40, weekday: 'SEXTA', turma: '5PPN', qtde: 10, sobra: 30 },
  { roomCode: 'E1.4', capacity: 74, weekday: 'SEGUNDA', turma: '4DIN', qtde: 39, sobra: 35 },
  { roomCode: 'E1.4', capacity: 74, weekday: 'TERCA', turma: '4DIN', qtde: 39, sobra: 35 },
  { roomCode: 'E1.4', capacity: 74, weekday: 'QUARTA', turma: '4DIN', qtde: 39, sobra: 35 },
  { roomCode: 'E1.4', capacity: 74, weekday: 'QUINTA', turma: '4DIN', qtde: 39, sobra: 35 },
  { roomCode: 'E1.4', capacity: 74, weekday: 'SEXTA', turma: '4DIN', qtde: 39, sobra: 35 },
  { roomCode: 'E1.6', capacity: 36, weekday: 'TERCA', turma: '8ARQN/7ADMN/7PP', qtde: 23, sobra: 13 },
  { roomCode: 'E1.6', capacity: 36, weekday: 'QUARTA', turma: '8ADMN/8RIN/8PRODN', qtde: 22, sobra: 14 },
  { roomCode: 'E1.6', capacity: 36, weekday: 'QUINTA', turma: '8ADMN/8PPN/8DGN', qtde: 26, sobra: 10 },
  { roomCode: 'E1.6', capacity: 36, weekday: 'SEXTA', turma: '6ARQN', qtde: 16, sobra: 20 },
  { roomCode: 'E1.8', capacity: 50, weekday: 'SEGUNDA', turma: '1AUDIO/2AUDIO', qtde: 22, sobra: 28 },
  { roomCode: 'E1.8', capacity: 50, weekday: 'TERCA', turma: '1AUDIO/2AUDIO', qtde: 22, sobra: 28 },
  { roomCode: 'E1.8', capacity: 50, weekday: 'QUARTA', turma: '8CEN', qtde: 6, sobra: 44 },
  { roomCode: 'E1.8', capacity: 50, weekday: 'QUINTA', turma: '6CCN', qtde: 5, sobra: 45 },
  { roomCode: 'Jobs', capacity: 50, weekday: 'SEGUNDA', turma: '6PPN/6ADMN/6CCN', qtde: 54, sobra: -4 },
  { roomCode: 'Jobs', capacity: 50, weekday: 'QUINTA', turma: '8PRODN', qtde: 7, sobra: 43 },
  { roomCode: 'E2.2', capacity: 50, weekday: 'SEGUNDA', turma: '2DIN', qtde: 41, sobra: 9 },
  { roomCode: 'E2.2', capacity: 50, weekday: 'TERCA', turma: '2DIN', qtde: 41, sobra: 9 },
  { roomCode: 'E2.2', capacity: 50, weekday: 'QUARTA', turma: '2DIN', qtde: 41, sobra: 9 },
  { roomCode: 'E2.2', capacity: 50, weekday: 'QUINTA', turma: '2DIN', qtde: 41, sobra: 9 },
  { roomCode: 'E2.2', capacity: 50, weekday: 'SEXTA', turma: '2DIN', qtde: 41, sobra: 9 },
  { roomCode: 'E2.3', capacity: 72, weekday: 'SEGUNDA', turma: '3GCN/4GCN/3MKTN/4MKTN/3PGN', qtde: 26, sobra: 46 },
  { roomCode: 'E2.3', capacity: 72, weekday: 'TERCA', turma: '3GCN/4GCN/3MKTN/4MKTN/3PGN', qtde: 26, sobra: 46 },
  { roomCode: 'E2.3', capacity: 72, weekday: 'QUARTA', turma: '4GFN/4GCEN/4GCN/4MKTN/4GRHN/4LOGN', qtde: 40, sobra: 32 },
  { roomCode: 'E2.3', capacity: 72, weekday: 'QUINTA', turma: '3GCN/4GCN/3MKTN/4MKTN', qtde: 25, sobra: 47 },
  { roomCode: 'E2.3', capacity: 72, weekday: 'SEXTA', turma: '3GCN/4GCN/3MKTN/4MKTN', qtde: 25, sobra: 47 },
  { roomCode: 'E2.4', capacity: 60, weekday: 'QUINTA', turma: '2JOR/3JOR/4JOR', qtde: 11, sobra: 49 },
  { roomCode: 'E2.4', capacity: 60, weekday: 'SEXTA', turma: '2JOR/3JOR/4JOR', qtde: 11, sobra: 49 },
  { roomCode: 'E2.5', capacity: 97, weekday: 'SEXTA', turma: '2DIN/5PPN/6DGN', qtde: 54, sobra: 43 },
  { roomCode: 'E2.6', capacity: 60, weekday: 'SEGUNDA', turma: '8ADMN/8CEN/8RIN/8PPN/8DGN/8JON/9COMPN/9MECN', qtde: 45, sobra: 15 },
  { roomCode: 'E2.6', capacity: 60, weekday: 'QUINTA', turma: '5ADSN/10ARQN/10ARQN-B', qtde: 41, sobra: 19 },
  { roomCode: 'E2.7', capacity: 97, weekday: 'SEGUNDA', turma: '6DIN', qtde: 49, sobra: 48 },
  { roomCode: 'E2.7', capacity: 97, weekday: 'TERCA', turma: '6DIN', qtde: 49, sobra: 48 },
  { roomCode: 'E2.7', capacity: 97, weekday: 'QUARTA', turma: '6DIN', qtde: 49, sobra: 48 },
  { roomCode: 'E2.7', capacity: 97, weekday: 'QUINTA', turma: '6DIN', qtde: 49, sobra: 48 },
  { roomCode: 'E2.7', capacity: 97, weekday: 'SEXTA', turma: '6DIN', qtde: 49, sobra: 48 },
  { roomCode: 'E2.8', capacity: 52, weekday: 'QUARTA', turma: '4AUDION/4FOTON/4SMODN', qtde: 23, sobra: 29 },
  { roomCode: 'E2.8', capacity: 52, weekday: 'QUINTA', turma: '4GRHN', qtde: 7, sobra: 45 },
  { roomCode: 'E2.8', capacity: 52, weekday: 'SEXTA', turma: '4GRHN', qtde: 7, sobra: 45 },
  { roomCode: 'E2.9', capacity: 54, weekday: 'SEGUNDA', turma: '4GRHN', qtde: 7, sobra: 47 },
  { roomCode: 'E2.9', capacity: 54, weekday: 'TERCA', turma: '4GRHN', qtde: 7, sobra: 47 },
  { roomCode: 'E2.9', capacity: 54, weekday: 'QUARTA', turma: '6ARQN/6ADMN/6CCN', qtde: 41, sobra: 13 },
  { roomCode: 'E2.9', capacity: 54, weekday: 'QUINTA', turma: '1GRH/2GRH', qtde: 5, sobra: 49 },
  { roomCode: 'E2.9', capacity: 54, weekday: 'SEXTA', turma: '1GRH/2GRH', qtde: 5, sobra: 49 },
  { roomCode: 'E3.1', capacity: 89, weekday: 'SEGUNDA', turma: 'ADM/4ADM/1CC/2CC/3CC/4CC/3CE/4CE/3GF', qtde: 59, sobra: 30 },
  { roomCode: 'E3.1', capacity: 89, weekday: 'TERCA', turma: 'ADM/4ADM/1CC/2CC/3CC/4CC/3CE/4CE/3GF', qtde: 59, sobra: 30 },
  { roomCode: 'E3.1', capacity: 89, weekday: 'QUINTA', turma: '2ADM/3ADM/4ADM/1CC/2CC/3CC/4CC/3CE/4CE', qtde: 56, sobra: 33 },
  { roomCode: 'E3.1', capacity: 89, weekday: 'SEXTA', turma: '2ADM/3ADM/4ADM/1CC/2CC/3CC/4CC/3CE/4CE', qtde: 56, sobra: 33 },
  { roomCode: 'E3.2', capacity: 65, weekday: 'TERCA', turma: '6ADMN/6PPN/6DGN/6JON', qtde: 56, sobra: 9 },
  { roomCode: 'E3.2', capacity: 65, weekday: 'QUARTA', turma: '1ADSN/1CC/1PP/1ARQN/1MEC/1COMP/1PROD/1GF/1GCE/1GRH/1MKT/1AUDIO/1SMODN/1LOG', qtde: 62, sobra: 3 },
  { roomCode: 'E3.2', capacity: 65, weekday: 'QUINTA', turma: '6ADMN/6PPN/6DGN/6JON', qtde: 56, sobra: 9 },
  { roomCode: 'E3.2', capacity: 65, weekday: 'SEXTA', turma: '5ADSN/6ADMN/6CCN/6PPN/6DGN/6JON', qtde: 60, sobra: 5 },
  { roomCode: 'E3.3', capacity: 66, weekday: 'SEXTA', turma: '10ARQN/6COMP/6MEC/6PRODN/10ARQN-B', qtde: 59, sobra: 7 },
  { roomCode: 'E3.4', capacity: 87, weekday: 'QUARTA', turma: '4ADSN/3MEC/4MEC/3PROD/4PROD/3ARQN/4ARQN/3PP/4PP/3JOR/4JOR/4DG/3ADM/4ADM/3CC/4CC/3CE/4CE', qtde: 88, sobra: -1 },
  { roomCode: 'E3.5', capacity: 63, weekday: 'SEGUNDA', turma: '1GF/2GF/2GC/1GCE/2GCE/1GRH/2GRH/2LOG/1MKT/2MKT/2GQ', qtde: 53, sobra: 10 },
  { roomCode: 'E3.5', capacity: 63, weekday: 'TERCA', turma: '1GF/2GF/2GC/1GCE/2GCE/1GRH/2GRH/2LOG/1MKT/2MKT/2GQ', qtde: 53, sobra: 10 },
  { roomCode: 'E3.5', capacity: 63, weekday: 'QUARTA', turma: '2ADM/2CC/2GF/2GCE/2GRH/2MKT/2GQ/2ADSN/2GC', qtde: 40, sobra: 23 },
  { roomCode: 'E3.6', capacity: 63, weekday: 'QUARTA', turma: '2PP/2JOR/2DG/2ARQN/2MEC/2COMP', qtde: 35, sobra: 28 },
  { roomCode: 'E3.5', capacity: 63, weekday: 'QUINTA', turma: '1PP/2PP/3PP/4PP · 1MKT/2MKT', qtde: 50, sobra: 13 },
  { roomCode: 'E3.5', capacity: 63, weekday: 'SEXTA', turma: '1PP/2PP/3PP/4PP · 1MKT/2MKT', qtde: 50, sobra: 13 },

  // =========================================================================
  // PRÉDIO A (1º, 2º e 3º Andar + Labs de Informática)
  // =========================================================================
  { roomCode: 'Jüri', capacity: 44, weekday: 'SEGUNDA', turma: '1DIN', qtde: 11, sobra: 33 },
  { roomCode: 'Jüri', capacity: 44, weekday: 'TERCA', turma: '1DIN', qtde: 11, sobra: 33 },
  { roomCode: 'Jüri', capacity: 44, weekday: 'QUARTA', turma: '10DIN/T-22.2', qtde: 26, sobra: 18 },
  { roomCode: 'Jüri', capacity: 44, weekday: 'QUINTA', turma: '1DIN', qtde: 11, sobra: 33 },
  { roomCode: 'Jüri', capacity: 44, weekday: 'SEXTA', turma: '1DIN', qtde: 11, sobra: 33 },
  { roomCode: 'A1.4', capacity: 30, weekday: 'SEGUNDA', turma: '9ADMN/9PPN', qtde: 18, sobra: 12 },
  { roomCode: 'A1.4', capacity: 30, weekday: 'TERCA', turma: '8CEN', qtde: 6, sobra: 24 },
  { roomCode: 'A1.4', capacity: 30, weekday: 'QUARTA', turma: '1DIN', qtde: 11, sobra: 19 },
  { roomCode: 'A1.4', capacity: 30, weekday: 'QUINTA', turma: '5ADMN/6ADMN', qtde: 22, sobra: 8 },
  { roomCode: 'A1.4', capacity: 30, weekday: 'SEXTA', turma: '5ADMN', qtde: 2, sobra: 28 },
  { roomCode: 'A1.5', capacity: 30, weekday: 'SEGUNDA', turma: '7ADMN/7PP', qtde: 5, sobra: 25 },
  { roomCode: 'A1.5', capacity: 30, weekday: 'TERCA', turma: '5ADMN', qtde: 2, sobra: 28 },
  { roomCode: 'A1.5', capacity: 30, weekday: 'QUARTA', turma: '3ADSN/3AUDION/3GFN/3GCN/3MKTN/3PGN', qtde: 14, sobra: 16 },
  { roomCode: 'A1.5', capacity: 30, weekday: 'QUINTA', turma: '4ADSN', qtde: 7, sobra: 23 },
  { roomCode: 'A1.5', capacity: 30, weekday: 'SEXTA', turma: '4ADSN', qtde: 7, sobra: 23 },
  { roomCode: 'A1.8', capacity: 36, weekday: 'SEGUNDA', turma: '10DIN/T-22.2', qtde: 26, sobra: 10 },
  { roomCode: 'A1.8', capacity: 36, weekday: 'TERCA', turma: '9COMPN/5ADSN', qtde: 24, sobra: 12 },
  { roomCode: 'A1.8', capacity: 36, weekday: 'QUARTA', turma: '8ARQN', qtde: 18, sobra: 18 },
  { roomCode: 'A1.8', capacity: 36, weekday: 'QUINTA', turma: '10DIN/T-22.2', qtde: 26, sobra: 10 },
  { roomCode: 'A1.8', capacity: 36, weekday: 'SEXTA', turma: '10DIN/T-22.2', qtde: 26, sobra: 10 },
  { roomCode: 'A1.9', capacity: 32, weekday: 'SEGUNDA', turma: '9DIN', qtde: 24, sobra: 8 },
  { roomCode: 'A1.9', capacity: 32, weekday: 'TERCA', turma: '9DIN', qtde: 24, sobra: 8 },
  { roomCode: 'A1.9', capacity: 32, weekday: 'QUARTA', turma: '9DIN', qtde: 24, sobra: 8 },
  { roomCode: 'A1.9', capacity: 32, weekday: 'QUINTA', turma: '9DIN', qtde: 24, sobra: 8 },
  { roomCode: 'A1.10', capacity: 34, weekday: 'SEGUNDA', turma: '8DIN', qtde: 33, sobra: 1 },
  { roomCode: 'A1.10', capacity: 34, weekday: 'TERCA', turma: '8DIN', qtde: 33, sobra: 1 },
  { roomCode: 'A1.10', capacity: 34, weekday: 'QUARTA', turma: '8DIN', qtde: 33, sobra: 1 },
  { roomCode: 'A1.10', capacity: 34, weekday: 'QUINTA', turma: '8DIN', qtde: 33, sobra: 1 },
  { roomCode: 'A1.10', capacity: 34, weekday: 'SEXTA', turma: '8DIN', qtde: 33, sobra: 1 },
  { roomCode: 'A1.11', capacity: 36, weekday: 'SEGUNDA', turma: '7DIN', qtde: 17, sobra: 19 },
  { roomCode: 'A1.11', capacity: 36, weekday: 'TERCA', turma: '7DIN', qtde: 17, sobra: 19 },
  { roomCode: 'A1.11', capacity: 36, weekday: 'QUARTA', turma: '7DIN', qtde: 17, sobra: 19 },
  { roomCode: 'A1.11', capacity: 36, weekday: 'QUINTA', turma: '7DIN', qtde: 17, sobra: 19 },
  { roomCode: 'A1.11', capacity: 36, weekday: 'SEXTA', turma: '7DIN', qtde: 17, sobra: 19 },
  { roomCode: 'A1.12', capacity: 33, weekday: 'SEGUNDA', turma: '3DIN', qtde: 13, sobra: 20 },
  { roomCode: 'A1.12', capacity: 33, weekday: 'TERCA', turma: '3DIN', qtde: 13, sobra: 20 },
  { roomCode: 'A1.12', capacity: 33, weekday: 'QUARTA', turma: '3DIN', qtde: 13, sobra: 20 },
  { roomCode: 'A1.12', capacity: 33, weekday: 'QUINTA', turma: '3DIN', qtde: 13, sobra: 20 },
  { roomCode: 'A1.12', capacity: 33, weekday: 'SEXTA', turma: '3DIN', qtde: 13, sobra: 20 },
  { roomCode: 'A1.13', capacity: 36, weekday: 'SEGUNDA', turma: '5DIN', qtde: 13, sobra: 23 },
  { roomCode: 'A1.13', capacity: 36, weekday: 'TERCA', turma: '5DIN', qtde: 13, sobra: 23 },
  { roomCode: 'A1.13', capacity: 36, weekday: 'QUARTA', turma: '5DIN', qtde: 13, sobra: 23 },
  { roomCode: 'A1.13', capacity: 36, weekday: 'QUINTA', turma: '5DIN', qtde: 13, sobra: 23 },
  { roomCode: 'A1.13', capacity: 36, weekday: 'SEXTA', turma: '5DIN', qtde: 13, sobra: 23 },
  { roomCode: 'A2.2', capacity: 42, weekday: 'SEGUNDA', turma: '4SMODN', qtde: 3, sobra: 39 },
  { roomCode: 'A2.2', capacity: 42, weekday: 'TERCA', turma: '4SMODN', qtde: 3, sobra: 39 },
  { roomCode: 'A2.2', capacity: 42, weekday: 'QUINTA', turma: '1SMODN/2SMODN', qtde: 10, sobra: 32 },
  { roomCode: 'A2.2', capacity: 42, weekday: 'SEXTA', turma: '1SMODN/2SMODN', qtde: 10, sobra: 32 },
  { roomCode: 'A2.3', capacity: 42, weekday: 'SEGUNDA', turma: '4LOGN', qtde: 4, sobra: 38 },
  { roomCode: 'A2.3', capacity: 42, weekday: 'TERCA', turma: '4LOGN', qtde: 4, sobra: 38 },
  { roomCode: 'A2.3', capacity: 42, weekday: 'QUINTA', turma: '4FOTON', qtde: 2, sobra: 40 },
  { roomCode: 'A2.3', capacity: 42, weekday: 'SEXTA', turma: '3GFN/4GFN', qtde: 3, sobra: 39 },
  { roomCode: 'A2.4', capacity: 42, weekday: 'SEGUNDA', turma: '8PRODN', qtde: 7, sobra: 35 },
  { roomCode: 'A2.4', capacity: 42, weekday: 'TERCA', turma: '8PRODN · 8PPN', qtde: 12, sobra: 30 },
  { roomCode: 'A2.4', capacity: 42, weekday: 'QUINTA', turma: '3PGN', qtde: 1, sobra: 41 },
  { roomCode: 'A2.4', capacity: 42, weekday: 'SEXTA', turma: '3PGN', qtde: 1, sobra: 41 },
  { roomCode: 'A2.5', capacity: 42, weekday: 'QUINTA', turma: '1PROD/2PROD', qtde: 4, sobra: 38 },
  { roomCode: 'A2.5', capacity: 42, weekday: 'SEXTA', turma: '1PROD/2PROD', qtde: 4, sobra: 38 },
  { roomCode: 'A2.8', capacity: 44, weekday: 'SEGUNDA', turma: '1PROD/2PROD/3PROD/4PROD', qtde: 14, sobra: 30 },
  { roomCode: 'A2.8', capacity: 44, weekday: 'TERCA', turma: '1PROD/2PROD/3PROD/4PROD', qtde: 14, sobra: 30 },
  { roomCode: 'A2.8', capacity: 44, weekday: 'QUARTA', turma: '9COMPN/9MECN', qtde: 6, sobra: 38 },
  { roomCode: 'A2.8', capacity: 44, weekday: 'QUINTA', turma: '3PROD/4PROD', qtde: 10, sobra: 34 },
  { roomCode: 'A2.9', capacity: 41, weekday: 'SEGUNDA', turma: '6PRODN/6MEC', qtde: 9, sobra: 32 },
  { roomCode: 'A2.9', capacity: 41, weekday: 'TERCA', turma: '6PRODN/6MEC/9MECN', qtde: 12, sobra: 29 },
  { roomCode: 'A2.9', capacity: 41, weekday: 'QUARTA', turma: '6PRODN/6MEC', qtde: 9, sobra: 32 },
  { roomCode: 'A2.9', capacity: 41, weekday: 'QUINTA', turma: '7PP', qtde: 4, sobra: 37 },
  { roomCode: 'A2.10', capacity: 42, weekday: 'SEGUNDA', turma: '8JON', qtde: 3, sobra: 39 },
  { roomCode: 'A2.10', capacity: 42, weekday: 'TERCA', turma: '8PPN/8DGN/8JON/9PPN', qtde: 24, sobra: 18 },
  { roomCode: 'A2.10', capacity: 42, weekday: 'QUARTA', turma: '8PPN/8DGN/8JON', qtde: 18, sobra: 24 },
  { roomCode: 'A2.10', capacity: 42, weekday: 'QUINTA', turma: '6PPN/6DGN/6JON', qtde: 36, sobra: 6 },
  { roomCode: 'A2.11', capacity: 42, weekday: 'SEGUNDA', turma: '5PPN', qtde: 10, sobra: 32 },
  { roomCode: 'A2.11', capacity: 42, weekday: 'TERCA', turma: '5ADMN/5PPN', qtde: 12, sobra: 30 },
  { roomCode: 'A2.11', capacity: 42, weekday: 'QUARTA', turma: '5PPN', qtde: 10, sobra: 32 },
  { roomCode: 'A2.11', capacity: 42, weekday: 'QUINTA', turma: '9COMPN/9MECN · 5PPN', qtde: 10, sobra: 32 },
  { roomCode: 'A2.11', capacity: 42, weekday: 'SEXTA', turma: '2DG/4DG', qtde: 5, sobra: 37 },
  { roomCode: 'A2.12', capacity: 42, weekday: 'SEGUNDA', turma: '2DG/4DG', qtde: 5, sobra: 37 },
  { roomCode: 'A2.12', capacity: 42, weekday: 'TERCA', turma: '2DG/4DG', qtde: 5, sobra: 37 },
  { roomCode: 'A2.13', capacity: 42, weekday: 'SEGUNDA', turma: '8ADMN/8CEN/8RIN', qtde: 21, sobra: 21 },
  { roomCode: 'A2.13', capacity: 42, weekday: 'QUARTA', turma: '6PPN', qtde: 29, sobra: 13 },
  { roomCode: 'A2.13', capacity: 42, weekday: 'QUINTA', turma: '1ARQN/2ARQN', qtde: 12, sobra: 30 },
  { roomCode: 'A2.13', capacity: 42, weekday: 'SEXTA', turma: '1ARQN/2ARQN', qtde: 12, sobra: 30 },
  { roomCode: 'A3.1', capacity: 78, weekday: 'QUINTA', turma: '4LOGN', qtde: 4, sobra: 74 },
  { roomCode: 'A3.1', capacity: 78, weekday: 'SEXTA', turma: '4LOGN', qtde: 4, sobra: 74 },
  { roomCode: 'A3.3', capacity: 44, weekday: 'QUINTA', turma: '2GQ', qtde: 4, sobra: 40 },
  { roomCode: 'A3.3', capacity: 44, weekday: 'SEXTA', turma: '2GQ', qtde: 4, sobra: 40 },
  { roomCode: 'A3.4', capacity: 50, weekday: 'SEGUNDA', turma: '4GCEN', qtde: 10, sobra: 40 },
  { roomCode: 'A3.4', capacity: 50, weekday: 'TERCA', turma: '4GCEN', qtde: 10, sobra: 40 },
  { roomCode: 'A3.4', capacity: 50, weekday: 'QUINTA', turma: '4GCEN', qtde: 10, sobra: 40 },
  { roomCode: 'A3.4', capacity: 50, weekday: 'SEXTA', turma: '4GCEN', qtde: 10, sobra: 40 },

  // =========================================================================
  // PRÉDIO F (Térreo — Laboratórios de Engenharia / Arquitetura + Cobra)
  // =========================================================================
  { roomCode: 'Maquetaria', capacity: 40, weekday: 'SEGUNDA', turma: '8ARQN', qtde: 18, sobra: 22 },
  { roomCode: 'Maquetaria', capacity: 40, weekday: 'TERCA', turma: '6ARQN', qtde: 19, sobra: 21 },
  { roomCode: 'Maquetaria', capacity: 40, weekday: 'QUARTA', turma: '10ARQN-B', qtde: 10, sobra: 30 },
  { roomCode: 'Maquetaria', capacity: 40, weekday: 'SEXTA', turma: '6PRODN/6MEC/9MECN', qtde: 12, sobra: 28 },
  { roomCode: 'Química', capacity: 74, weekday: 'QUARTA', turma: '1BIO/2BIO/2FAR/1FAR', qtde: 27, sobra: 47 },
  { roomCode: 'Química', capacity: 74, weekday: 'SEXTA', turma: '2FISIO/2NUTRI', qtde: 14, sobra: 60 },
  { roomCode: 'Hidráulica', capacity: 61, weekday: 'SEGUNDA', turma: '4MEC', qtde: 3, sobra: 58 },
  { roomCode: 'Hidráulica', capacity: 61, weekday: 'TERCA', turma: '4MEC', qtde: 3, sobra: 58 },
  { roomCode: 'Hidráulica', capacity: 61, weekday: 'QUINTA', turma: '2BIO', qtde: 14, sobra: 47 },
  { roomCode: 'Hidráulica', capacity: 61, weekday: 'SEXTA', turma: '8ARQN', qtde: 18, sobra: 43 },
  { roomCode: 'Civil', capacity: 24, weekday: 'SEGUNDA', turma: '9COMPN/9MECN', qtde: 6, sobra: 18 },
  { roomCode: 'Civil', capacity: 24, weekday: 'SEXTA', turma: '6COMP', qtde: 8, sobra: 16 },
  { roomCode: 'Arquitetura', capacity: 30, weekday: 'SEGUNDA', turma: '1ARQN/2ARQN', qtde: 12, sobra: 18 },
  { roomCode: 'Arquitetura', capacity: 30, weekday: 'TERCA', turma: '1ARQN/2ARQN', qtde: 12, sobra: 18 },
  { roomCode: 'Arquitetura', capacity: 30, weekday: 'QUARTA', turma: '10ARQN', qtde: 10, sobra: 20 },
  { roomCode: 'Arquitetura', capacity: 30, weekday: 'QUINTA', turma: '8ARQN', qtde: 18, sobra: 12 },
  { roomCode: 'Cobra', capacity: 16, weekday: 'SEGUNDA', turma: '1ADSN', qtde: 6, sobra: 10 },
  { roomCode: 'Cobra', capacity: 16, weekday: 'TERCA', turma: '1ADSN', qtde: 6, sobra: 10 },
  { roomCode: 'Cobra', capacity: 16, weekday: 'QUARTA', turma: '5ADMN', qtde: 2, sobra: 14 },
  { roomCode: 'Cobra', capacity: 16, weekday: 'QUINTA', turma: '3GFN/4GFN', qtde: 3, sobra: 13 },

  // =========================================================================
  // LABORATÓRIOS DE INFORMÁTICA (3º Andar — Prédio A)
  // =========================================================================
  { roomCode: 'Pascal', capacity: 58, weekday: 'SEGUNDA', turma: '1PP/2PP/3PP/4PP/2JOR/3JOR/4JOR', qtde: 61, sobra: -3 },
  { roomCode: 'Pascal', capacity: 58, weekday: 'TERCA', turma: '1PP/2PP/3PP/4PP/2JOR/3JOR/4JOR', qtde: 61, sobra: -3 },
  { roomCode: 'Boole', capacity: 24, weekday: 'SEGUNDA', turma: '5ADSN', qtde: 21, sobra: 3 },
  { roomCode: 'Boole', capacity: 24, weekday: 'TERCA', turma: '8COMPN', qtde: 2, sobra: 22 },
  { roomCode: 'Boole', capacity: 24, weekday: 'QUARTA', turma: '5ADSN', qtde: 21, sobra: 3 },
  { roomCode: 'Boole', capacity: 24, weekday: 'QUINTA', turma: '5ADSN', qtde: 21, sobra: 3 },
  { roomCode: 'Boole', capacity: 24, weekday: 'SEXTA', turma: '5ADSN', qtde: 21, sobra: 3 },
  { roomCode: 'Eniac', capacity: 16, weekday: 'SEGUNDA', turma: '6COMP', qtde: 8, sobra: 8 },
  { roomCode: 'Eniac', capacity: 16, weekday: 'TERCA', turma: '6COMP', qtde: 8, sobra: 8 },
  { roomCode: 'Eniac', capacity: 16, weekday: 'QUARTA', turma: '8COMPN', qtde: 2, sobra: 14 },
  { roomCode: 'Eniac', capacity: 16, weekday: 'QUINTA', turma: '6PRODN/6MEC/6COMP', qtde: 17, sobra: -1 },
  { roomCode: 'Eniac', capacity: 16, weekday: 'SEXTA', turma: '3PROD/4PROD', qtde: 10, sobra: 6 },
  { roomCode: 'Holerith', capacity: 24, weekday: 'SEGUNDA', turma: '2ADSN/3ADSN', qtde: 15, sobra: 9 },
  { roomCode: 'Holerith', capacity: 24, weekday: 'TERCA', turma: '2ADSN/3ADSN', qtde: 15, sobra: 9 },
  { roomCode: 'Holerith', capacity: 24, weekday: 'QUARTA', turma: '6DGN/6JON', qtde: 7, sobra: 17 },
  { roomCode: 'Holerith', capacity: 24, weekday: 'QUINTA', turma: '1ADSN/2ADSN', qtde: 19, sobra: 5 },
  { roomCode: 'Holerith', capacity: 24, weekday: 'SEXTA', turma: '1ADSN/2ADSN', qtde: 19, sobra: 5 },
  { roomCode: 'Ada', capacity: 20, weekday: 'SEGUNDA', turma: '10ARQN-B', qtde: 20, sobra: 0 },
  { roomCode: 'Ada', capacity: 20, weekday: 'TERCA', turma: '1MEC/2MEC/3MEC/1COMP/2COMP', qtde: 25, sobra: -5 },
  { roomCode: 'Ada', capacity: 20, weekday: 'QUINTA', turma: '3AUDION/4AUDION', qtde: 20, sobra: 0 },
  { roomCode: 'Ada', capacity: 20, weekday: 'SEXTA', turma: '4FOTON', qtde: 2, sobra: 18 },
];

function parseWeekdayHeader(raw: string): WeekdayKey | null {
  const norm = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (norm.startsWith('SEG')) return 'SEGUNDA';
  if (norm.startsWith('TER')) return 'TERCA';
  if (norm.startsWith('QUA')) return 'QUARTA';
  if (norm.startsWith('QUI')) return 'QUINTA';
  if (norm.startsWith('SEX')) return 'SEXTA';
  return null;
}

/**
 * Faz parsing de arquivo CSV exportado da planilha do coordenador.
 * Aceita formato longo: SALA;CAPACIDADE;DIA;TURMA;QTDE;SOBRA (separador `,` ou `;`).
 */
export function parseOccupancyCsv(csvText: string): OccupancyRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const delimiter = (lines[0] ?? '').includes(';') ? ';' : ',';
  const rows: OccupancyRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = (lines[i] ?? '').split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 5) continue;

    const roomCode = cols[0] ?? '';
    const capacity = Number(cols[1] ?? 0);
    const weekday = parseWeekdayHeader(cols[2] ?? '');
    const turma = cols[3] ?? '';
    const qtde = Number(cols[4] ?? 0);
    const sobra = cols[5] !== undefined && cols[5] !== '' ? Number(cols[5]) : capacity - qtde;

    if (!roomCode || !weekday || !turma || !Number.isFinite(capacity) || !Number.isFinite(qtde)) {
      continue;
    }

    rows.push({ roomCode, capacity, weekday, turma, qtde, sobra });
  }

  return rows;
}

export function parseOccupancyJson(jsonText: string): OccupancyRow[] {
  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) return [];
  const rows: OccupancyRow[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const roomCode = typeof obj.roomCode === 'string' ? obj.roomCode.trim() : '';
    const weekday = typeof obj.weekday === 'string' ? parseWeekdayHeader(obj.weekday) : null;
    const turma = typeof obj.turma === 'string' ? obj.turma.trim() : '';
    const capacity = Number(obj.capacity ?? 0);
    const qtde = Number(obj.qtde ?? 0);
    const sobra = obj.sobra !== undefined ? Number(obj.sobra) : capacity - qtde;
    if (roomCode && weekday && turma && Number.isFinite(capacity) && Number.isFinite(qtde)) {
      rows.push({ roomCode, capacity, weekday, turma, qtde, sobra });
    }
  }
  return rows;
}

export interface ImportOccupancyResult {
  dateKey: string;
  weekday: WeekdayKey;
  importedCount: number;
  tiPrepCount: number;
  overCapacityCount: number;
}

/**
 * Gera/atualiza os ScheduleEvent do período Noturno (19:00–22:30) para o dia da semana informado,
 * preservando preparos já assumidos/concluídos (`ASSUMED`/`DONE`).
 */
export async function importOccupancyForDate(
  prisma: PrismaClient,
  rows: readonly OccupancyRow[] = COORDINATOR_WEEKLY_OCCUPANCY,
  options?: {
    targetDate?: Date;
    weekdayOverride?: WeekdayKey;
  },
): Promise<ImportOccupancyResult> {
  const targetDate = options?.targetDate ?? new Date();
  const dateKey = formatIsoDateLocal(targetDate);
  const weekday = options?.weekdayOverride ?? getWeekdayKeyForDate(targetDate, 'SEGUNDA');

  const startsAt = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    19,
    0,
    0,
    0,
  );
  const endsAt = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    22,
    30,
    0,
    0,
  );

  const dayRows = rows.filter((r) => r.weekday === weekday);
  const rooms = await prisma.room.findMany({
    select: { id: true, code: true, name: true, type: true, capacity: true },
  });

  const roomByNorm = new Map(rooms.map((r) => [normalizeRoomCodeKey(r.code), r]));

  const externalIds = dayRows.map(
    (r) => `occupancy-${dateKey}-${normalizeRoomCodeKey(r.roomCode)}`,
  );
  const existingEvents = await prisma.scheduleEvent.findMany({
    where: { externalId: { in: externalIds } },
    select: { externalId: true, prepStatus: true },
  });
  const existingPrepByExt = new Map(
    existingEvents
      .filter((e): e is typeof e & { externalId: string } => e.externalId !== null)
      .map((e) => [e.externalId, e.prepStatus]),
  );

  let importedCount = 0;
  let tiPrepCount = 0;
  let overCapacityCount = 0;

  for (const row of dayRows) {
    const normKey = normalizeRoomCodeKey(row.roomCode);
    let room = roomByNorm.get(normKey) ?? null;
    if (!room && row.roomCode.includes('/')) {
      for (const part of row.roomCode.split('/')) {
        const candidate = roomByNorm.get(normalizeRoomCodeKey(part));
        if (candidate) {
          room = candidate;
          break;
        }
      }
    }
    const effectiveCap = room?.capacity ?? row.capacity;
    const isOverCapacity = row.qtde > effectiveCap;
    const isComputerLab = room?.type === RoomType.COMPUTER_LAB;
    const isStudio = STUDIO_ROOM_CODES.has(row.roomCode.toUpperCase()) || STUDIO_ROOM_CODES.has(normKey);

    const baseKeywords = extractTiPrepKeywords(`${row.roomCode} ${row.turma}`);
    const matchedKeywords = new Set<string>(baseKeywords);
    if (isComputerLab) matchedKeywords.add('lab');
    if (isStudio) matchedKeywords.add('estúdio');
    if (isOverCapacity) matchedKeywords.add('lotação');

    const requiresTiPrep = isComputerLab || isStudio || isOverCapacity || matchedKeywords.size > 0;
    const externalId = `occupancy-${dateKey}-${normKey}`;
    const existingPrep = existingPrepByExt.get(externalId);

    const prepStatus: PrepStatus =
      existingPrep === PrepStatus.ASSUMED || existingPrep === PrepStatus.DONE
        ? existingPrep
        : requiresTiPrep
          ? PrepStatus.PENDING
          : PrepStatus.NONE;

    const sobraReal = effectiveCap - row.qtde;
    const capacitySummary = isOverCapacity
      ? `⚠ LOTAÇÃO EXCEDIDA (${row.qtde}/${effectiveCap} alunos · déficit de ${Math.abs(sobraReal)})`
      : `Previstos: ${row.qtde}/${effectiveCap} alunos (${sobraReal} livres)`;

    const tiNote = isComputerLab
      ? ' · Ligar estações e validar softwares do laboratório.'
      : isStudio
        ? ' · Conferir áudio/iluminação/equipamentos de estúdio.'
        : '';

    const title = `Noturno · ${row.turma}`;
    const description = `${capacitySummary}${tiNote}`;

    await prisma.scheduleEvent.upsert({
      where: { externalId },
      update: {
        title,
        description,
        roomNameRaw: row.roomCode,
        roomId: room?.id ?? null,
        startsAt,
        endsAt,
        requiresTiPrep,
        matchedKeywords: Array.from(matchedKeywords),
        prepStatus,
      },
      create: {
        externalId,
        title,
        description,
        source: 'mapa-salas-noite',
        roomNameRaw: row.roomCode,
        roomId: room?.id ?? null,
        startsAt,
        endsAt,
        requiresTiPrep,
        matchedKeywords: Array.from(matchedKeywords),
        prepStatus,
      },
    });

    importedCount += 1;
    if (requiresTiPrep) tiPrepCount += 1;
    if (isOverCapacity) overCapacityCount += 1;
  }

  return {
    dateKey,
    weekday,
    importedCount,
    tiPrepCount,
    overCapacityCount,
  };
}
