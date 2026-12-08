import 'dotenv/config';
import {
  HandoffStatus,
  Prisma,
  PrismaClient,
  RoomEquipment,
  RoomType,
  TechnicianStatus,
  UserRole,
} from '@prisma/client';
import type { AvatarConfig, SpawnOffset } from '@campusops/shared';
import { importOccupancyForDate } from '../src/services/room-occupancy-importer.service.js';

const prisma = new PrismaClient();

function buildSpawnOffsets(width: number, height: number): SpawnOffset[] {
  if (width >= 5) {
    return [
      { x: 1.0, y: 0.9 },
      { x: 2.3, y: 0.9 },
      { x: 3.6, y: 0.9 },
      { x: 1.5, y: Math.max(1.8, height - 1.2) },
      { x: 3.1, y: Math.max(1.8, height - 1.2) },
    ];
  }
  if (width >= 4) {
    return [
      { x: 0.9, y: 0.9 },
      { x: 2.0, y: 0.9 },
      { x: 3.0, y: 0.9 },
      { x: 1.3, y: Math.max(1.8, height - 1.0) },
      { x: 2.6, y: Math.max(1.8, height - 1.0) },
    ];
  }
  return [
    { x: 0.8, y: 0.9 },
    { x: 2.0, y: 0.9 },
    { x: 0.8, y: Math.max(1.8, height - 1.0) },
    { x: 2.0, y: Math.max(1.8, height - 1.0) },
  ];
}

interface RoomSeedInput {
  code: string;
  name: string;
  block: string;
  floorNumber: number;
  type: RoomType;
  equipment: RoomEquipment;
  capacity: number;
  isComputerLab: boolean;
  isoX: number;
  isoY: number;
  isoWidth: number;
  isoHeight: number;
  spawnOffsets?: SpawnOffset[];
}

const FLOORS_SEED = [
  {
    number: 0,
    name: 'Térreo',
    description: 'Auditório (166 lug.), Prédios E/F/P/C, Fund 1 e Ilha Provisória (SETORES A DEFINIR)',
    gridCols: 35,
    gridRows: 26,
  },
  {
    number: 1,
    name: '1º Andar',
    description: 'Prédio E · Apoio TI, Fortran & Jüri, Prédio A, B (Auditório B1.1), C e P (Foto)',
    gridCols: 34,
    gridRows: 22,
  },
  {
    number: 2,
    name: '2º Andar',
    description: 'Prédio E (Lab. Jobs & E2.2–E2.9), Prédio A, Prédio C e Prédio P',
    gridCols: 33,
    gridRows: 23,
  },
  {
    number: 3,
    name: '3º Andar',
    description: 'Prédio A (Labs Pascal, Boole, Eniac, Holerith, Ada & Auditórios) e Prédio E (E3.1–E3.6)',
    gridCols: 28,
    gridRows: 15,
  },
];

const ROOMS_SEED: RoomSeedInput[] = [
  // =========================================================================
  // TÉRREO (level: 0) — 18 salas
  // =========================================================================
  // Anexo Fund 1 / Anos Iniciais (colado atrás do complexo A/B/C)
  { code: 'G4', name: 'Sala G4 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: false, isoX: 0, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'G5', name: 'Sala G5 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: false, isoX: 3, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.3', name: 'Sala d.t.3 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 6, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.4', name: 'Sala d.t.4 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 9, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.5', name: 'Sala d.t.5 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 0, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.6', name: 'Sala d.t.6 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 3, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.7', name: 'Sala d.t.7 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 6, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.8', name: 'Sala d.t.8 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 9, isoY: 3, isoWidth: 3, isoHeight: 3 },

  // Prédio C (Térreo — ilha separada do Anexo Fund 1 / Infantil)
  { code: 'Ateliê', name: 'Ateliê de Moda', block: 'Prédio C', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 21, isComputerLab: false, isoX: 0, isoY: 10, isoWidth: 4, isoHeight: 3 },

  // Auditório Principal (Térreo — 166 cadeiras, Projetor, 4 microfones, 2 notebooks)
  { code: 'AUDITÓRIO', name: 'Auditório Térreo (Projetor · 4 Microfones · 2 Notebooks)', block: 'Auditório', floorNumber: 0, type: RoomType.AUDITORIUM, equipment: RoomEquipment.PROJECTOR, capacity: 166, isComputerLab: false, isoX: 7, isoY: 10, isoWidth: 6, isoHeight: 4 },

  // Prédio P (Térreo — Ilha separada de Estúdios)
  { code: 'VÍDEO', name: 'Estúdio de Vídeo', block: 'Prédio P', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 30, isComputerLab: false, isoX: 0, isoY: 16, isoWidth: 4, isoHeight: 3 },
  { code: 'ÁUDIO', name: 'Estúdio de Áudio', block: 'Prédio P', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 28, isComputerLab: false, isoX: 4, isoY: 16, isoWidth: 4, isoHeight: 3 },

  // Prédio E · Térreo (Ilha própria de Laboratórios & Lab. Cobra)
  { code: 'Maquetaria', name: 'Lab. Maquetaria', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 40, isComputerLab: false, isoX: 15, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Química', name: 'Lab. Química', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 74, isComputerLab: false, isoX: 18, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Hidráulica', name: 'Lab. Hidráulica', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 61, isComputerLab: false, isoX: 21, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Cobra', name: 'Lab. Cobra', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 16, isComputerLab: true, isoX: 24, isoY: 2, isoWidth: 3, isoHeight: 3 },

  // Prédio F (Térreo — Ilha separada de Engenharias)
  { code: 'Mecânica', name: 'Lab. Mecânica', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 19, isComputerLab: false, isoX: 15, isoY: 10, isoWidth: 4, isoHeight: 3 },
  { code: 'Civil', name: 'Lab. Civil', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 24, isComputerLab: false, isoX: 19, isoY: 10, isoWidth: 4, isoHeight: 3 },
  { code: 'Arquitetura', name: 'Lab. Arquitetura', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 30, isComputerLab: false, isoX: 23, isoY: 10, isoWidth: 4, isoHeight: 3 },

  // Ilha Provisória: SETORES A DEFINIR (13 setores agrupados para posicionamento futuro)
  { code: 'CAA', name: 'CAA', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 18, isComputerLab: false, isoX: 13, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'ATEND-OBJ', name: 'Atendimento Obj', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 14, isComputerLab: false, isoX: 16, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'MKT', name: 'Marketing (Obj/Athon)', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 12, isComputerLab: false, isoX: 19, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'DP', name: 'DP', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 10, isComputerLab: false, isoX: 22, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'COMPRAS', name: 'Compras', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 25, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'TI-INFRA', name: 'TI Infra', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 10, isComputerLab: false, isoX: 28, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'CANTINA', name: 'Cantina', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 60, isComputerLab: false, isoX: 31, isoY: 19, isoWidth: 3, isoHeight: 3 },

  { code: 'LANCHONETE', name: 'Lanchonete', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 40, isComputerLab: false, isoX: 13, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'SALA-PROF', name: 'Sala Professores', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 30, isComputerLab: false, isoX: 16, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'SEC-PROF', name: 'Sec. Professores', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 10, isComputerLab: false, isoX: 19, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'COORD-F1', name: 'Coord. Fund 1', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 22, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'COORD-F2', name: 'Coord. Fund 2', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 25, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'COORD-MED', name: 'Coord. Médio', block: 'SETORES A DEFINIR', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 28, isoY: 22, isoWidth: 3, isoHeight: 3 },

  // =========================================================================
  // 1º ANDAR (level: 1) — 22 salas
  // =========================================================================
  // Prédio A (1º Andar)
  { code: 'A1.3', name: 'Sala A1.3', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 30, isComputerLab: false, isoX: 0, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.4', name: 'Sala A1.4', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 30, isComputerLab: false, isoX: 3, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.5', name: 'Sala A1.5', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 30, isComputerLab: false, isoX: 6, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.8', name: 'Sala A1.8', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 36, isComputerLab: false, isoX: 9, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.9', name: 'Sala A1.9', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 32, isComputerLab: false, isoX: 12, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.10', name: 'Sala A1.10', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 34, isComputerLab: false, isoX: 0, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.11', name: 'Sala A1.11', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 36, isComputerLab: false, isoX: 3, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.12', name: 'Sala A1.12', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 33, isComputerLab: false, isoX: 6, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A1.13', name: 'Sala A1.13', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 36, isComputerLab: false, isoX: 9, isoY: 4, isoWidth: 3, isoHeight: 3 },

  // Prédio B (Ilha independente — Auditório)
  { code: 'B1.1', name: 'Auditório B1.1', block: 'Prédio B', floorNumber: 1, type: RoomType.AUDITORIUM, equipment: RoomEquipment.PROJECTOR, capacity: 122, isComputerLab: false, isoX: 0, isoY: 10, isoWidth: 5, isoHeight: 4 },

  // Prédio C (Ilha independente — afastamento >= 4 tiles de Prédio A e Prédio B)
  { code: 'C1.1', name: 'Sala C1.1', block: 'Prédio C', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 36, isComputerLab: false, isoX: 9, isoY: 11, isoWidth: 4, isoHeight: 3 },

  // Prédio P (Ilha separada)
  { code: 'FOTO', name: 'Estúdio de Foto', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 36, isComputerLab: false, isoX: 0, isoY: 18, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.2', name: 'Sala P1.2', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 38, isComputerLab: false, isoX: 3, isoY: 18, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.3', name: 'Sala P1.3', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 27, isComputerLab: false, isoX: 6, isoY: 18, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.4', name: 'Sala P1.4', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 38, isComputerLab: false, isoX: 9, isoY: 18, isoWidth: 3, isoHeight: 3 },

  // Prédio E · Apoio TI (Ilha separada)
  { code: 'APOIO', name: 'Apoio (Base TI)', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.TI_BASE, equipment: RoomEquipment.TV, capacity: 8, isComputerLab: false, isoX: 18, isoY: 2, isoWidth: 4, isoHeight: 3 },
  { code: 'Eletrônica', name: 'Lab. Eletrônica', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 53, isComputerLab: false, isoX: 22, isoY: 2, isoWidth: 4, isoHeight: 3 },
  { code: 'Física', name: 'Lab. Física', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 60, isComputerLab: false, isoX: 26, isoY: 2, isoWidth: 4, isoHeight: 3 },
  { code: 'Jüri', name: 'Sala do Jüri', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 44, isComputerLab: false, isoX: 30, isoY: 2, isoWidth: 4, isoHeight: 3 },
  { code: 'Fortran', name: 'Lab. Fortran', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 40, isComputerLab: true, isoX: 18, isoY: 7, isoWidth: 3, isoHeight: 3 },
  { code: 'E1.4', name: 'Sala E1.4', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 74, isComputerLab: false, isoX: 21, isoY: 7, isoWidth: 3, isoHeight: 3 },
  { code: 'E1.6', name: 'Sala E1.6', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 36, isComputerLab: false, isoX: 24, isoY: 7, isoWidth: 3, isoHeight: 3 },
  { code: 'E1.8', name: 'Sala E1.8', block: 'Prédio E · Apoio TI', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 50, isComputerLab: false, isoX: 27, isoY: 7, isoWidth: 3, isoHeight: 3 },

  // =========================================================================
  // 2º ANDAR (level: 2) — 29 salas
  // =========================================================================
  // Prédio A (Complexo principal A/B/C)
  { code: 'A2.2', name: 'Sala A2.2', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 42, isComputerLab: false, isoX: 0, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.3', name: 'Sala A2.3', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 42, isComputerLab: false, isoX: 3, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.4', name: 'Sala A2.4', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 42, isComputerLab: false, isoX: 6, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.5', name: 'Sala A2.5', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 42, isComputerLab: false, isoX: 9, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.8', name: 'Sala A2.8', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 44, isComputerLab: false, isoX: 12, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.9', name: 'Sala A2.9', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 41, isComputerLab: false, isoX: 15, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.10', name: 'Sala A2.10', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 42, isComputerLab: false, isoX: 0, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.11', name: 'Sala A2.11', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 42, isComputerLab: false, isoX: 3, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.12', name: 'Sala A2.12', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 42, isComputerLab: false, isoX: 6, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.13', name: 'Sala A2.13', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 42, isComputerLab: false, isoX: 9, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'A2.14', name: 'Sala A2.14', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 52, isComputerLab: false, isoX: 12, isoY: 4, isoWidth: 3, isoHeight: 3 },

  // Prédio C (Ilha independente — afastamento de 5 tiles em relação ao Prédio A)
  { code: 'C2.1', name: 'Sala C2.1', block: 'Prédio C', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 36, isComputerLab: false, isoX: 0, isoY: 12, isoWidth: 3, isoHeight: 3 },
  { code: 'C2.2', name: 'Sala C2.2', block: 'Prédio C', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 15, isComputerLab: false, isoX: 3, isoY: 12, isoWidth: 3, isoHeight: 3 },
  { code: 'C2.3', name: 'Sala C2.3', block: 'Prédio C', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 24, isComputerLab: false, isoX: 6, isoY: 12, isoWidth: 3, isoHeight: 3 },
  { code: 'C2.4', name: 'Sala C2.4', block: 'Prédio C', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 15, isComputerLab: false, isoX: 9, isoY: 12, isoWidth: 3, isoHeight: 3 },
  { code: 'C2.5', name: 'Sala C2.5', block: 'Prédio C', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 20, isComputerLab: false, isoX: 12, isoY: 12, isoWidth: 3, isoHeight: 3 },

  // Prédio P (Ilha separada)
  { code: 'P2.1', name: 'Sala P2.1', block: 'Prédio P', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 52, isComputerLab: false, isoX: 0, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'P2.2', name: 'Sala P2.2', block: 'Prédio P', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 43, isComputerLab: false, isoX: 3, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'P2.3', name: 'Sala P2.3', block: 'Prédio P', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 32, isComputerLab: false, isoX: 6, isoY: 19, isoWidth: 3, isoHeight: 3 },
  { code: 'P2.4', name: 'Sala P2.4', block: 'Prédio P', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 32, isComputerLab: false, isoX: 9, isoY: 19, isoWidth: 3, isoHeight: 3 },

  // Prédio E (Ilha separada)
  { code: 'Jobs', name: 'Lab. Jobs', block: 'Prédio E', floorNumber: 2, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 50, isComputerLab: true, isoX: 21, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E2.2', name: 'Sala E2.2', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 50, isComputerLab: false, isoX: 24, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E2.3', name: 'Sala E2.3', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 72, isComputerLab: false, isoX: 27, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E2.4', name: 'Sala E2.4', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 60, isComputerLab: false, isoX: 30, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E2.5', name: 'Sala E2.5', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 97, isComputerLab: false, isoX: 21, isoY: 6, isoWidth: 4, isoHeight: 3 },
  { code: 'E2.6', name: 'Sala E2.6', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 60, isComputerLab: false, isoX: 25, isoY: 6, isoWidth: 4, isoHeight: 3 },
  { code: 'E2.7', name: 'Sala E2.7', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 97, isComputerLab: false, isoX: 29, isoY: 6, isoWidth: 4, isoHeight: 3 },
  { code: 'E2.8', name: 'Sala E2.8', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 52, isComputerLab: false, isoX: 21, isoY: 11, isoWidth: 4, isoHeight: 3 },
  { code: 'E2.9', name: 'Sala E2.9', block: 'Prédio E', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 54, isComputerLab: false, isoX: 25, isoY: 11, isoWidth: 4, isoHeight: 3 },

  // =========================================================================
  // 3º ANDAR (level: 3) — 17 salas
  // =========================================================================
  // Prédio A (Labs de Informática + Salas + Auditórios)
  { code: 'Pascal', name: 'Lab. Pascal', block: 'Prédio A', floorNumber: 3, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 58, isComputerLab: true, isoX: 0, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'Boole', name: 'Lab. Boole', block: 'Prédio A', floorNumber: 3, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: true, isoX: 3, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'Eniac', name: 'Lab. Eniac', block: 'Prédio A', floorNumber: 3, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 16, isComputerLab: true, isoX: 6, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'Holerith', name: 'Lab. Holerith', block: 'Prédio A', floorNumber: 3, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: true, isoX: 9, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'Ada', name: 'Lab. Ada', block: 'Prédio A', floorNumber: 3, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 20, isComputerLab: true, isoX: 12, isoY: 0, isoWidth: 3, isoHeight: 3 },

  { code: 'A3.1', name: 'Sala A3.1', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 78, isComputerLab: false, isoX: 0, isoY: 5, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.2', name: 'Sala A3.2', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 78, isComputerLab: false, isoX: 3, isoY: 5, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.3', name: 'Sala A3.3', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 44, isComputerLab: false, isoX: 6, isoY: 5, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.4', name: 'Sala A3.4', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 50, isComputerLab: false, isoX: 9, isoY: 5, isoWidth: 3, isoHeight: 3 },

  { code: 'A3.8', name: 'Auditório A3.8', block: 'Prédio A', floorNumber: 3, type: RoomType.AUDITORIUM, equipment: RoomEquipment.WHITEBOARD, capacity: 109, isComputerLab: false, isoX: 0, isoY: 10, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.10', name: 'Auditório A3.10', block: 'Prédio A', floorNumber: 3, type: RoomType.AUDITORIUM, equipment: RoomEquipment.WHITEBOARD, capacity: 101, isComputerLab: false, isoX: 3, isoY: 10, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.11', name: 'Sala A3.11', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 72, isComputerLab: false, isoX: 6, isoY: 10, isoWidth: 3, isoHeight: 3 },
  { code: 'A3.12', name: 'Sala A3.12', block: 'Prédio A', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 75, isComputerLab: false, isoX: 9, isoY: 10, isoWidth: 3, isoHeight: 3 },

  // Prédio E (Ilha separada — 6 salas independentes E3.1–E3.6)
  { code: 'E3.1', name: 'Sala E3.1', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 89, isComputerLab: false, isoX: 19, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E3.2', name: 'Sala E3.2', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 65, isComputerLab: false, isoX: 22, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E3.3', name: 'Sala E3.3', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 66, isComputerLab: false, isoX: 25, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'E3.4', name: 'Sala E3.4', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 87, isComputerLab: false, isoX: 19, isoY: 7, isoWidth: 3, isoHeight: 3 },
  { code: 'E3.5', name: 'Sala E3.5', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 63, isComputerLab: false, isoX: 22, isoY: 7, isoWidth: 3, isoHeight: 3 },
  { code: 'E3.6', name: 'Sala E3.6', block: 'Prédio E', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.PROJECTOR, capacity: 63, isComputerLab: false, isoX: 25, isoY: 7, isoWidth: 3, isoHeight: 3 },
];

/**
 * Valida matematicamente que nenhuma sala sobrepõe outra no mesmo andar
 * e que todas respeitam gridCols e gridRows (skill campusops-map-editor).
 */
function assertNoRoomOverlaps(rooms: readonly RoomSeedInput[]): void {
  const floorMetaByNum = new Map(FLOORS_SEED.map((f) => [f.number, f]));

  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i]!;
    const floor = floorMetaByNum.get(a.floorNumber);
    if (!floor) {
      throw new Error(`Andar ${a.floorNumber} não definido para sala ${a.code}`);
    }
    if (
      a.isoX < 0 ||
      a.isoY < 0 ||
      a.isoX + a.isoWidth > floor.gridCols ||
      a.isoY + a.isoHeight > floor.gridRows
    ) {
      throw new Error(
        `Sala ${a.code} (andar ${a.floorNumber}) ultrapassa os limites ${floor.gridCols}x${floor.gridRows}`,
      );
    }

    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j]!;
      if (a.floorNumber !== b.floorNumber) continue;

      const overlapsX = a.isoX < b.isoX + b.isoWidth && a.isoX + a.isoWidth > b.isoX;
      const overlapsY = a.isoY < b.isoY + b.isoHeight && a.isoY + a.isoHeight > b.isoY;
      if (overlapsX && overlapsY) {
        throw new Error(
          `Sobreposição detectada no andar ${a.floorNumber}: ${a.code} e ${b.code}`,
        );
      }
    }
  }
}

async function main() {
  console.log('🌱 Iniciando seed da planta real do CampusOps...');
  assertNoRoomOverlaps(ROOMS_SEED);
  console.log(`✅ Validação geométrica OK: ${ROOMS_SEED.length} salas sem sobreposição.`);

  // 1. Pavimentos (0: Térreo, 1: 1º Andar, 2: 2º Andar, 3: 3º Andar)
  const floorByNumber = new Map<number, string>();
  for (const floorData of FLOORS_SEED) {
    const floor = await prisma.floor.upsert({
      where: { number: floorData.number },
      update: {
        name: floorData.name,
        description: floorData.description,
        gridCols: floorData.gridCols,
        gridRows: floorData.gridRows,
      },
      create: floorData,
    });
    floorByNumber.set(floor.number, floor.id);
  }
  console.log(`✅ ${floorByNumber.size} pavimentos sincronizados (Térreo ao 3º Andar).`);

  // 2. Salas reais com metadados visuais e coordenadas em ilhas por prédio
  const roomByCode = new Map<string, string>();
  for (const roomData of ROOMS_SEED) {
    const floorId = floorByNumber.get(roomData.floorNumber)!;
    const spawnOffsets =
      roomData.spawnOffsets ?? buildSpawnOffsets(roomData.isoWidth, roomData.isoHeight);

    const room = await prisma.room.upsert({
      where: { code: roomData.code },
      update: {
        name: roomData.name,
        block: roomData.block,
        floorId,
        type: roomData.type,
        equipment: roomData.equipment,
        capacity: roomData.capacity,
        isComputerLab: roomData.isComputerLab,
        isoX: roomData.isoX,
        isoY: roomData.isoY,
        isoWidth: roomData.isoWidth,
        isoHeight: roomData.isoHeight,
        spawnOffsets: spawnOffsets as unknown as Prisma.InputJsonValue,
      },
      create: {
        code: roomData.code,
        name: roomData.name,
        block: roomData.block,
        floorId,
        type: roomData.type,
        equipment: roomData.equipment,
        capacity: roomData.capacity,
        isComputerLab: roomData.isComputerLab,
        isoX: roomData.isoX,
        isoY: roomData.isoY,
        isoWidth: roomData.isoWidth,
        isoHeight: roomData.isoHeight,
        spawnOffsets: spawnOffsets as unknown as Prisma.InputJsonValue,
      },
    });
    roomByCode.set(room.code, room.id);
  }

  // Remove códigos de salas legadas da Etapa 1 substituídos pelos códigos reais do campus
  const validCodes = Array.from(roomByCode.keys());
  const legacyRooms = await prisma.room.findMany({
    where: { code: { notIn: validCodes } },
    select: { id: true, code: true },
  });
  if (legacyRooms.length > 0) {
    const baseTiId = roomByCode.get('APOIO') ?? null;
    const legacyIds = legacyRooms.map((r) => r.id);
    await prisma.user.updateMany({
      where: { currentRoomId: { in: legacyIds } },
      data: { currentRoomId: baseTiId, spawnSlotIndex: 0 },
    });
    await prisma.scheduleEvent.deleteMany({
      where: {
        roomId: { in: legacyIds },
        OR: [{ externalId: { startsWith: 'seed-' } }, { externalId: { startsWith: 'occupancy-' } }],
      },
    });
    await prisma.scheduleEvent.updateMany({
      where: { roomId: { in: legacyIds } },
      data: { roomId: null },
    });
    await prisma.room.deleteMany({
      where: { id: { in: legacyIds } },
    });
    console.log(
      `🧹 ${legacyRooms.length} sala(s) legada(s) removida(s): ${legacyRooms.map((r) => r.code).join(', ')}`,
    );
  }

  console.log(`✅ ${roomByCode.size} salas reais sincronizadas nos 4 pavimentos.`);

  // 3. Técnicos de TI iniciais (spawn inicial na BASE-TI no 1º Andar — Prédio E)
  const techniciansSeed: Array<{
    username: string;
    name: string;
    role: UserRole;
    avatarColor: string;
    avatarConfig: AvatarConfig;
    status: TechnicianStatus;
    statusText: string;
    roomCode: string;
    spawnSlotIndex: number;
  }> = [
    {
      username: 'murilo',
      name: 'Murilo Carvalho',
      role: UserRole.ADMIN,
      avatarColor: '#2563EB',
      avatarConfig: {
        skinTone: '#E5A97C',
        shirtColor: '#2563EB',
        hairStyle: 'short',
        hairColor: '#1C1917',
        glasses: true,
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: 'Na base acompanhando chamados',
      roomCode: 'APOIO',
      spawnSlotIndex: 0,
    },
    {
      username: 'lucas',
      name: 'Lucas Almeida',
      role: UserRole.TECHNICIAN,
      avatarColor: '#10B981',
      avatarConfig: {
        skinTone: '#C98758',
        shirtColor: '#10B981',
        hairStyle: 'cap',
        hairColor: '#1E293B',
        glasses: false,
      },
      status: TechnicianStatus.IN_TICKET,
      statusText: 'Ligando 20 PCs e abrindo VS Code',
      roomCode: 'Pascal',
      spawnSlotIndex: 0,
    },
    {
      username: 'rafaela',
      name: 'Rafaela Souza',
      role: UserRole.TECHNICIAN,
      avatarColor: '#9F1239',
      avatarConfig: {
        skinTone: '#F6D1B1',
        shirtColor: '#9F1239',
        hairStyle: 'ponytail',
        hairColor: '#4A2C1A',
        glasses: true,
      },
      status: TechnicianStatus.ROUTINE,
      statusText: 'Testando microfone e projetor',
      roomCode: 'B1.1',
      spawnSlotIndex: 1,
    },
    {
      username: 'diego',
      name: 'Diego Martins',
      role: UserRole.TECHNICIAN,
      avatarColor: '#475569',
      avatarConfig: {
        skinTone: '#9B603B',
        shirtColor: '#475569',
        hairStyle: 'curly',
        hairColor: '#1C1917',
        glasses: false,
      },
      status: TechnicianStatus.WORKBENCH,
      statusText: 'Formatando notebook de docente',
      roomCode: 'APOIO',
      spawnSlotIndex: 2,
    },
  ];

  const userByUsername = new Map<string, string>();
  for (const tech of techniciansSeed) {
    const currentRoomId = roomByCode.get(tech.roomCode) ?? null;
    const avatarConfigJson = tech.avatarConfig as unknown as Prisma.InputJsonValue;
    const user = await prisma.user.upsert({
      where: { username: tech.username },
      update: {
        name: tech.name,
        role: tech.role,
        avatarColor: tech.avatarColor,
        avatarConfig: avatarConfigJson,
        status: tech.status,
        statusText: tech.statusText,
        currentRoomId,
        spawnSlotIndex: tech.spawnSlotIndex,
      },
      create: {
        username: tech.username,
        name: tech.name,
        role: tech.role,
        avatarColor: tech.avatarColor,
        avatarConfig: avatarConfigJson,
        status: tech.status,
        statusText: tech.statusText,
        currentRoomId,
        spawnSlotIndex: tech.spawnSlotIndex,
      },
    });
    userByUsername.set(user.username, user.id);
  }
  console.log(`✅ ${userByUsername.size} técnicos de TI sincronizados.`);

  // 4. Cards iniciais de Passagem de Turno (cria apenas se o mural estiver vazio)
  const existingHandoffs = await prisma.shiftHandoff.count();
  if (existingHandoffs === 0) {
    const muriloId = userByUsername.get('murilo')!;
    const lucasId = userByUsername.get('lucas')!;
    const booleId = roomByCode.get('Boole')!;
    const e22Id = roomByCode.get('E2.2')!;

    await prisma.shiftHandoff.createMany({
      data: [
        {
          roomId: booleId,
          problem: 'Imagem da TV da parede piscando com perda intermitente de sinal HDMI.',
          alreadyTried: 'Trocado o cabo HDMI da mesa do professor e testado na porta HDMI 2 da TV.',
          nextStep: 'Testar com notebook reserva para isolar se o defeito é no extensor da canaleta.',
          status: HandoffStatus.OPEN,
          createdById: muriloId,
        },
        {
          roomId: e22Id,
          problem: 'Áudio não sai na caixa de som da sala ao conectar notebook na TV.',
          alreadyTried: 'Validado volume físico e reiniciado serviço de áudio do Windows.',
          nextStep: 'Verificar seleção do dispositivo de saída HDMI padrão e testar cabo P2 reserva.',
          status: HandoffStatus.IN_PROGRESS,
          createdById: lucasId,
          assignedToId: muriloId,
        },
      ],
    });
    console.log('✅ 2 cards iniciais de Passagem de Turno criados.');
  } else {
    console.log(`ℹ️ Mural já possui ${existingHandoffs} card(s) de Passagem de Turno — mantidos.`);
  }

  // 5. Grade semanal real do coordenador (MAPA_SALAS_Noite_26_2_AMS_V13.pdf)
  const occupancyResult = await importOccupancyForDate(prisma);
  console.log(
    `✅ Ocupação Noturna (${occupancyResult.weekday} · ${occupancyResult.dateKey}): ${occupancyResult.importedCount} aula(s) importada(s), ${occupancyResult.tiPrepCount} com preparo TI, ${occupancyResult.overCapacityCount} com alerta de lotação.`,
  );

  console.log('🚀 Seed da planta real do CampusOps concluído com sucesso!');
}

main()
  .catch((error) => {
    console.error('❌ Erro ao executar seed do CampusOps:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
