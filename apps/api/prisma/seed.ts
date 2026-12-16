import 'dotenv/config';
import {
  HandoffStatus,
  KnowledgeCategory,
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
    description: 'Hall de Entrada (CAA, MKT, Atendimento, Sec. Prof.), Pátio (Lanchonete & Auditório), Fund 1 (Coord. & Cozinha), Prédios C, P, E e F',
    gridCols: 34,
    gridRows: 26,
  },
  {
    number: 1,
    name: '1º Andar',
    description: 'Prédio A (Salas, Prof., Diretoria/Sec. & Coord. F2), Prédio B (B1.1), Prédio C, Prédio P e Prédio E · Apoio TI',
    gridCols: 34,
    gridRows: 26,
  },
  {
    number: 2,
    name: '2º Andar',
    description: 'Prédio E (Lab. Jobs & E2.2–E2.9), Prédio A (Salas & Coord. Médio), Prédio C e Prédio P',
    gridCols: 33,
    gridRows: 23,
  },
  {
    number: 3,
    name: '3º Andar',
    description: 'Prédio A (Labs Informática & Auditórios), Prédio C (DP, Compras & TI Infra) e Prédio E (E3.1–E3.6)',
    gridCols: 28,
    gridRows: 20,
  },
];

const ROOMS_SEED: RoomSeedInput[] = [
  // =========================================================================
  // TÉRREO (level: 0) — 18 salas
  // =========================================================================
  // Anexo Fund 1 / Anos Iniciais (com Coordenação Fund 1 e Cozinha do Fund 1)
  { code: 'G4', name: 'Sala G4 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: false, isoX: 0, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'G5', name: 'Sala G5 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 24, isComputerLab: false, isoX: 3, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.3', name: 'Sala d.t.3 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 6, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.4', name: 'Sala d.t.4 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 9, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'COORD-F1', name: 'Coordenação Fund 1', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 12, isoY: 0, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.5', name: 'Sala d.t.5 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 0, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.6', name: 'Sala d.t.6 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 3, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.7', name: 'Sala d.t.7 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 6, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'd.t.8', name: 'Sala d.t.8 (Objetivo)', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 25, isComputerLab: false, isoX: 9, isoY: 3, isoWidth: 3, isoHeight: 3 },
  { code: 'COZINHA-F1', name: 'Cozinha do Fund 1', block: 'Fund 1 / Infantil', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 40, isComputerLab: false, isoX: 12, isoY: 3, isoWidth: 3, isoHeight: 3 },

  // Prédio C (Térreo — ilha separada do Anexo Fund 1 / Infantil)
  { code: 'Ateliê', name: 'Ateliê de Moda', block: 'Prédio C', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 21, isComputerLab: false, isoX: 0, isoY: 10, isoWidth: 4, isoHeight: 3 },

  // Auditório Principal & Pátio Central (Térreo)
  { code: 'AUDITÓRIO', name: 'Auditório Térreo (Projetor · 4 Microfones · 2 Notebooks)', block: 'Auditório', floorNumber: 0, type: RoomType.AUDITORIUM, equipment: RoomEquipment.PROJECTOR, capacity: 166, isComputerLab: false, isoX: 7, isoY: 12, isoWidth: 6, isoHeight: 4 },
  { code: 'LANCHONETE', name: 'Lanchonete (Pátio Central)', block: 'Pátio Central', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 50, isComputerLab: false, isoX: 14, isoY: 13, isoWidth: 4, isoHeight: 3 },

  // Prédio P (Térreo — Ilha separada de Estúdios)
  { code: 'VÍDEO', name: 'Estúdio de Vídeo', block: 'Prédio P', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 30, isComputerLab: false, isoX: 0, isoY: 18, isoWidth: 4, isoHeight: 3 },
  { code: 'ÁUDIO', name: 'Estúdio de Áudio', block: 'Prédio P', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 28, isComputerLab: false, isoX: 4, isoY: 18, isoWidth: 4, isoHeight: 3 },

  // Hall de Entrada / Frente (Rua Penha e Rua Arthur Gomes)
  { code: 'SEC-PROF', name: 'Secretaria dos Professores (Athon/Anhembi)', block: 'Hall de Entrada', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 10, isComputerLab: false, isoX: 11, isoY: 21, isoWidth: 3, isoHeight: 3 },
  { code: 'MKT-ATHON', name: 'Marketing Athon', block: 'Hall de Entrada', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 10, isComputerLab: false, isoX: 14, isoY: 21, isoWidth: 3, isoHeight: 3 },
  { code: 'CAA', name: 'CAA (Central de Atendimento ao Aluno)', block: 'Hall de Entrada', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 18, isComputerLab: false, isoX: 17, isoY: 21, isoWidth: 3, isoHeight: 3 },
  { code: 'MKT-OBJ', name: 'Marketing Objetivo', block: 'Hall de Entrada', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 10, isComputerLab: false, isoX: 20, isoY: 21, isoWidth: 3, isoHeight: 3 },
  { code: 'ATEND-OBJ', name: 'Atendimento Objetivo (Rua Arthur Gomes)', block: 'Hall de Entrada', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 14, isComputerLab: false, isoX: 24, isoY: 21, isoWidth: 3, isoHeight: 3 },

  // Prédio E · Térreo (Ilha própria de Laboratórios & Lab. Cobra)
  { code: 'Maquetaria', name: 'Lab. Maquetaria', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 40, isComputerLab: false, isoX: 17, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Química', name: 'Lab. Química', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 74, isComputerLab: false, isoX: 20, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Hidráulica', name: 'Lab. Hidráulica', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 61, isComputerLab: false, isoX: 23, isoY: 2, isoWidth: 3, isoHeight: 3 },
  { code: 'Cobra', name: 'Lab. Cobra', block: 'Prédio E · Térreo', floorNumber: 0, type: RoomType.COMPUTER_LAB, equipment: RoomEquipment.PROJECTOR, capacity: 16, isComputerLab: true, isoX: 26, isoY: 2, isoWidth: 3, isoHeight: 3 },

  // Prédio F (Térreo — Ilha separada de Engenharias)
  { code: 'Mecânica', name: 'Lab. Mecânica', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 19, isComputerLab: false, isoX: 17, isoY: 10, isoWidth: 4, isoHeight: 3 },
  { code: 'Civil', name: 'Lab. Civil', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 24, isComputerLab: false, isoX: 21, isoY: 10, isoWidth: 4, isoHeight: 3 },
  { code: 'Arquitetura', name: 'Lab. Arquitetura', block: 'Prédio F', floorNumber: 0, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 30, isComputerLab: false, isoX: 25, isoY: 10, isoWidth: 4, isoHeight: 3 },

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
  { code: 'COORD-F2', name: 'Coordenação Fund 2', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 12, isoY: 4, isoWidth: 3, isoHeight: 3 },
  { code: 'SALA-PROF', name: 'Sala dos Professores', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 30, isComputerLab: false, isoX: 0, isoY: 8, isoWidth: 3, isoHeight: 3 },
  { code: 'DIRETORIA-SEC', name: 'Sala da Diretoria e Secretaria', block: 'Prédio A', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 12, isComputerLab: false, isoX: 3, isoY: 8, isoWidth: 3, isoHeight: 3 },

  // Prédio B (Ilha independente — Auditório)
  { code: 'B1.1', name: 'Auditório B1.1', block: 'Prédio B', floorNumber: 1, type: RoomType.AUDITORIUM, equipment: RoomEquipment.PROJECTOR, capacity: 122, isComputerLab: false, isoX: 0, isoY: 15, isoWidth: 5, isoHeight: 4 },

  // Prédio C (Ilha independente — afastamento >= 4 tiles de Prédio A e Prédio B)
  { code: 'C1.1', name: 'Sala C1.1', block: 'Prédio C', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 36, isComputerLab: false, isoX: 9, isoY: 16, isoWidth: 4, isoHeight: 3 },

  // Prédio P (Ilha separada)
  { code: 'FOTO', name: 'Estúdio de Foto', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 36, isComputerLab: false, isoX: 0, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.2', name: 'Sala P1.2', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 38, isComputerLab: false, isoX: 3, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.3', name: 'Sala P1.3', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 27, isComputerLab: false, isoX: 6, isoY: 22, isoWidth: 3, isoHeight: 3 },
  { code: 'P1.4', name: 'Sala P1.4', block: 'Prédio P', floorNumber: 1, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 38, isComputerLab: false, isoX: 9, isoY: 22, isoWidth: 3, isoHeight: 3 },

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
  { code: 'COORD-MED', name: 'Coordenação Médio', block: 'Prédio A', floorNumber: 2, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 15, isoY: 4, isoWidth: 3, isoHeight: 3 },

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

  // Prédio C · 3º Andar (Ilha independente — DP, Compras e TI Infra)
  { code: 'DP', name: 'DP (Departamento Pessoal)', block: 'Prédio C', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 10, isComputerLab: false, isoX: 0, isoY: 17, isoWidth: 3, isoHeight: 3 },
  { code: 'COMPRAS', name: 'Compras', block: 'Prédio C', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.WHITEBOARD, capacity: 8, isComputerLab: false, isoX: 3, isoY: 17, isoWidth: 3, isoHeight: 3 },
  { code: 'TI-INFRA', name: 'TI Infra / Corporativa', block: 'Prédio C', floorNumber: 3, type: RoomType.CLASSROOM, equipment: RoomEquipment.TV, capacity: 10, isComputerLab: false, isoX: 6, isoY: 17, isoWidth: 4, isoHeight: 3 },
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
    statusText: string | null;
    roomCode: string;
    spawnSlotIndex: number;
  }> = [
    {
      username: 'apoio',
      name: 'APOIO',
      role: UserRole.ADMIN,
      avatarColor: '#1E293B',
      avatarConfig: {
        skinTone: '#E5A97C',
        shirtColor: '#1E293B',
        hairStyle: 'SHORT',
        hairColor: '#141416',
        capColor: '#1E293B',
        glasses: false,
        accessory: 'HEADSET',
        facialHair: 'NONE',
        handItem: 'TABLET',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: 'Base de Apoio TI',
      roomCode: 'APOIO',
      spawnSlotIndex: 0,
    },
    {
      username: 'gabriel',
      name: 'Gabriel',
      role: UserRole.TECHNICIAN,
      avatarColor: '#10B981',
      avatarConfig: {
        skinTone: '#C98758',
        shirtColor: '#10B981',
        hairStyle: 'UNDERCUT',
        hairColor: '#141416',
        capColor: '#10B981',
        glasses: false,
        accessory: 'NONE',
        facialHair: 'STUBBLE',
        handItem: 'TABLET',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: null,
      roomCode: 'APOIO',
      spawnSlotIndex: 1,
    },
    {
      username: 'gustavo',
      name: 'Gustavo',
      role: UserRole.ADMIN,
      avatarColor: '#475569',
      avatarConfig: {
        skinTone: '#E5A97C',
        shirtColor: '#475569',
        hairStyle: 'SHORT',
        hairColor: '#4A2C1A',
        capColor: '#475569',
        glasses: false,
        accessory: 'NONE',
        facialHair: 'NONE',
        handItem: 'LAPTOP',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: null,
      roomCode: 'APOIO',
      spawnSlotIndex: 2,
    },
    {
      username: 'hudson',
      name: 'Hudson',
      role: UserRole.TECHNICIAN,
      avatarColor: '#EA580C',
      avatarConfig: {
        skinTone: '#9B603B',
        shirtColor: '#EA580C',
        hairStyle: 'BUZZCUT',
        hairColor: '#141416',
        capColor: '#EA580C',
        glasses: false,
        accessory: 'NONE',
        facialHair: 'GOATEE',
        handItem: 'CABLE',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: null,
      roomCode: 'APOIO',
      spawnSlotIndex: 3,
    },
    {
      username: 'murilo',
      name: 'Murilo Carvalho',
      role: UserRole.ADMIN,
      avatarColor: '#2563EB',
      avatarConfig: {
        skinTone: '#E5A97C',
        shirtColor: '#2563EB',
        hairStyle: 'SHORT',
        hairColor: '#141416',
        capColor: '#2563EB',
        glasses: true,
        accessory: 'GLASSES',
        facialHair: 'STUBBLE',
        handItem: 'TABLET',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: 'Na base acompanhando chamados',
      roomCode: 'APOIO',
      spawnSlotIndex: 0,
    },
    {
      username: 'murilo.franca',
      name: 'Murilo França',
      role: UserRole.TECHNICIAN,
      avatarColor: '#9F1239',
      avatarConfig: {
        skinTone: '#E5A97C',
        shirtColor: '#9F1239',
        hairStyle: 'SIDE_PART',
        hairColor: '#4A2C1A',
        capColor: '#9F1239',
        glasses: false,
        accessory: 'NONE',
        facialHair: 'NONE',
        handItem: 'TABLET',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: null,
      roomCode: 'APOIO',
      spawnSlotIndex: 1,
    },
    {
      username: 'pedro',
      name: 'Pedro',
      role: UserRole.TECHNICIAN,
      avatarColor: '#2563EB',
      avatarConfig: {
        skinTone: '#F6D1B1',
        shirtColor: '#2563EB',
        hairStyle: 'CURLY',
        hairColor: '#4A2C1A',
        capColor: '#2563EB',
        glasses: false,
        accessory: 'NONE',
        facialHair: 'NONE',
        handItem: 'COFFEE',
      },
      status: TechnicianStatus.AVAILABLE,
      statusText: null,
      roomCode: 'APOIO',
      spawnSlotIndex: 2,
    },
  ];

  // Desativa perfis fictícios legados (preservando eventual histórico no banco)
  await prisma.user.updateMany({
    where: { username: { in: ['diego', 'lucas', 'rafaela'] } },
    data: { isActive: false, currentRoomId: null },
  });

  const userByUsername = new Map<string, string>();
  for (const tech of techniciansSeed) {
    const currentRoomId = roomByCode.get(tech.roomCode) ?? null;
    const avatarConfigJson = tech.avatarConfig as unknown as Prisma.InputJsonValue;
    // Idempotente: não sobrescreve PINs, avatares ou status já configurados pela equipe
    const user = await prisma.user.upsert({
      where: { username: tech.username },
      update: {},
      create: {
        username: tech.username,
        name: tech.name,
        role: tech.role,
        isActive: true,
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
  console.log(`✅ ${userByUsername.size} membros reais da equipe sincronizados (PINs e avatares preservados).`);

  // 4. Cards iniciais de Passagem de Turno (cria apenas se o mural estiver vazio)
  const existingHandoffs = await prisma.shiftHandoff.count();
  if (existingHandoffs === 0) {
    const muriloId = userByUsername.get('murilo')!;
    const gabrielId = userByUsername.get('gabriel')!;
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
          createdById: gabrielId,
          assignedToId: muriloId,
        },
      ],
    });
    console.log('✅ 2 cards iniciais de Passagem de Turno criados.');
  } else {
    console.log(`ℹ️ Mural já possui ${existingHandoffs} card(s) de Passagem de Turno — mantidos.`);
  }

  // 5. Base de Conhecimento inicial (cria apenas se estiver vazia, preservando edições da equipe)
  const existingKnowledge = await prisma.knowledgeEntry.count();
  if (existingKnowledge === 0) {
    const muriloId = userByUsername.get('murilo')!;
    const gabrielId = userByUsername.get('gabriel')!;
    const gustavoId = userByUsername.get('gustavo')!;
    const jobsId = roomByCode.get('Jobs') ?? null;
    const auditorioId = roomByCode.get('AUDITÓRIO') ?? null;
    const apoioId = roomByCode.get('APOIO') ?? null;

    await prisma.knowledgeEntry.createMany({
      data: [
        {
          title: 'Formatação Padrão — Laboratórios de Informática',
          category: KnowledgeCategory.FORMATTING,
          problemSummary:
            'Procedimento oficial para restaurar imagem, domínio e softwares pedagógicos (VS Code, KODU, pacote Office) nas estações dos laboratórios.',
          steps: [
            'Conectar o pendrive de imagem PXE/Clonezilla na porta USB traseira e pressionar F12 no boot.',
            'Selecionar a imagem "LAB-ATHON-WIN11-2026" e aguardar a clonagem completa do SSD.',
            'Ingressar a máquina no domínio local com o padrão de hostname do laboratório (ex.: JOBS-PC01).',
            'Validar abertura de VS Code, KODU Game Lab, Chrome e licença do Office com conta aluno.',
            'Ativar o DeepFreeze / restauração automática e reiniciar para confirmar estado congelado.',
          ] as unknown as Prisma.InputJsonValue,
          tags: ['formatacao', 'lab', 'imagem', 'kodu', 'vscode', 'deepfreeze'] as unknown as Prisma.InputJsonValue,
          roomId: jobsId,
          createdById: muriloId,
          updatedById: muriloId,
        },
        {
          title: 'Formatação Padrão — PCs de Sala de Aula',
          category: KnowledgeCategory.FORMATTING,
          problemSummary:
            'Checklist rápido para formatar e preparar notebooks/desktops docentes das salas de aula com drivers HDMI, áudio e atalhos de lousa/projetor.',
          steps: [
            'Realizar backup da pasta Documentos/Área de Trabalho se houver solicitação docente.',
            'Aplicar imagem limpa "SALA-DOCENTE-WIN11" e instalar drivers oficiais de vídeo/áudio HDMI.',
            'Configurar projeção padrão como "Duplicar tela" (Win + P) e saída de áudio HDMI/P2.',
            'Testar abertura de PowerPoint, PDF, navegador e portal do professor sem bloqueios.',
            'Etiquetar patrimônio atualizado e registrar no controle da bancada.',
          ] as unknown as Prisma.InputJsonValue,
          tags: ['formatacao', 'sala', 'docente', 'hdmi', 'drivers', 'office'] as unknown as Prisma.InputJsonValue,
          roomId: null,
          createdById: gabrielId,
          updatedById: gabrielId,
        },
        {
          title: 'Checklist de Áudio e Microfones — Auditório',
          category: KnowledgeCategory.ROOM_SETUP,
          problemSummary:
            'Preparação completa antes de palestras e eventos no Auditório Térreo (projetor, 4 microfones sem fio e 2 notebooks na mesa técnica).',
          steps: [
            'Ligar o rack de som na sequência correta: mesa de som primeiro, amplificadores por último.',
            'Inserir pilhas alcalinas novas nos 4 microfones sem fio e testar ganho sem microfonia no palco.',
            'Conectar os 2 notebooks na chaveadora HDMI da mesa técnica e validar imagem no projetor principal.',
            'Testar reprodução de vídeo com áudio (YouTube/MP4) saindo nas caixas PA esquerda e direita.',
            'Deixar 1 cabo HDMI reserva e passador de slides carregado sobre o púlpito.',
          ] as unknown as Prisma.InputJsonValue,
          tags: ['auditorio', 'audio', 'microfone', 'projetor', 'palestra', 'notebook'] as unknown as Prisma.InputJsonValue,
          roomId: auditorioId,
          createdById: gustavoId,
          updatedById: gustavoId,
        },
        {
          title: 'Projetor / HDMI sem sinal na sala',
          category: KnowledgeCategory.TROUBLESHOOTING,
          problemSummary:
            'Tela azul ou mensagem "Sem sinal" na TV/projetor ao conectar o notebook do professor via cabo HDMI.',
          steps: [
            'Conferir se a entrada Source/Input da TV ou projetor está selecionada na porta HDMI correta (HDMI 1 / HDMI 2).',
            'Pressionar Win + P no notebook e alternar para "Duplicar" ou "Estender".',
            'Testar com o cabo HDMI reserva direto na TV para isolar defeito no extensor da canaleta.',
            'Se o notebook usar adaptador USB-C/HDMI, reiniciar o driver de vídeo com Win + Ctrl + Shift + B.',
            'Caso o extensor da canaleta falhe, abrir card de Passagem de Turno na sala para troca programada.',
          ] as unknown as Prisma.InputJsonValue,
          tags: ['projetor', 'hdmi', 'sem sinal', 'tv', 'cabo', 'adaptador'] as unknown as Prisma.InputJsonValue,
          roomId: null,
          createdById: muriloId,
          updatedById: muriloId,
        },
        {
          title: 'Ponto de Rede Ethernet sem IP / Sem Internet',
          category: KnowledgeCategory.NETWORK_INFRA,
          problemSummary:
            'Estação de laboratório ou sala sem acesso à rede cabeada ou exibindo IP 169.254.x.x (APIPA).',
          steps: [
            'Verificar LED de link na placa de rede da máquina e testar outro patch cord conhecido.',
            'Executar "ipconfig /release && ipconfig /renew" no Prompt de Comando.',
            'Confirmar a etiqueta do ponto na parede e checar o LED da porta correspondente no switch do rack.',
            'Se a porta estiver desligada ou em VLAN incorreta, acionar a TI Infra informando o número do ponto.',
          ] as unknown as Prisma.InputJsonValue,
          tags: ['rede', 'internet', 'ethernet', 'ip', 'switch', 'infra'] as unknown as Prisma.InputJsonValue,
          roomId: apoioId,
          createdById: muriloId,
          updatedById: muriloId,
        },
      ],
    });
    console.log('✅ 5 guias iniciais da Base de Conhecimento criados.');
  } else {
    console.log(`ℹ️ Base de Conhecimento já possui ${existingKnowledge} guia(s) — mantidos.`);
  }

  // 6. Grade semanal real do coordenador (MAPA_SALAS_Noite_26_2_AMS_V13.pdf)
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
