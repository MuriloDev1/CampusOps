import 'dotenv/config';
import {
  HandoffStatus,
  PrepStatus,
  Prisma,
  PrismaClient,
  RoomEquipment,
  RoomType,
  TechnicianStatus,
  UserRole,
} from '@prisma/client';
import { TI_PREP_KEYWORDS, type AvatarConfig, type SpawnOffset } from '@campusops/shared';

const prisma = new PrismaClient();

function extractTiKeywords(text: string): string[] {
  const normalized = text.toLowerCase();
  return TI_PREP_KEYWORDS.filter((keyword) => normalized.includes(keyword));
}

function defaultSpawnOffsets(width: number, height: number): SpawnOffset[] {
  const offsets: SpawnOffset[] = [];
  for (let y = 1; y < Math.max(2, height - 1); y++) {
    for (let x = 1; x < Math.max(2, width - 1); x++) {
      offsets.push({ x, y });
    }
  }
  return offsets.length > 0 ? offsets : [{ x: 1, y: 1 }];
}

function relativeTimeFromNow(offsetMinutes: number): Date {
  return new Date(Date.now() + offsetMinutes * 60 * 1000);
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
    number: 1,
    name: '1º Andar',
    description: 'Térreo — Base TI, Auditório Principal, Blocos A/E/P e Lab. Cobra',
    gridCols: 16,
    gridRows: 12,
  },
  {
    number: 2,
    name: '2º Andar',
    description: 'Laboratórios Pascal/Boole/Ada e Salas Temáticas Blocos A/C/E',
    gridCols: 16,
    gridRows: 12,
  },
  {
    number: 3,
    name: '3º Andar',
    description: 'Laboratórios Jobs/Holerith/Fortran e Salas de Grande Porte Blocos A/E',
    gridCols: 16,
    gridRows: 12,
  },
];

const ROOMS_SEED: RoomSeedInput[] = [
  // =========================================================================
  // 1º ANDAR
  // =========================================================================
  {
    code: 'BASE-TI',
    name: 'Base TI (Apoio)',
    block: 'Bloco A',
    floorNumber: 1,
    type: RoomType.TI_BASE,
    equipment: RoomEquipment.TV,
    capacity: 8,
    isComputerLab: false,
    isoX: 0,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
    spawnOffsets: [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
    ],
  },
  {
    code: 'AUDITORIO',
    name: 'Auditório Principal',
    block: 'Bloco E',
    floorNumber: 1,
    type: RoomType.AUDITORIUM,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 150,
    isComputerLab: false,
    isoX: 5,
    isoY: 0,
    isoWidth: 5,
    isoHeight: 4,
    spawnOffsets: [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ],
  },
  {
    code: 'E1.4',
    name: 'Sala E1.4',
    block: 'Bloco E',
    floorNumber: 1,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.TV,
    capacity: 74,
    isComputerLab: false,
    isoX: 11,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'P1.3',
    name: 'Sala P1.3',
    block: 'Bloco P',
    floorNumber: 1,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.TV,
    capacity: 27,
    isComputerLab: false,
    isoX: 0,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'A1.8',
    name: 'Sala A1.8',
    block: 'Bloco A',
    floorNumber: 1,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.WHITEBOARD,
    capacity: 36,
    isComputerLab: false,
    isoX: 5,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'LAB-COBRA',
    name: 'Lab. Cobra',
    block: 'Labs TI',
    floorNumber: 1,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 16,
    isComputerLab: true,
    isoX: 10,
    isoY: 6,
    isoWidth: 5,
    isoHeight: 4,
  },

  // =========================================================================
  // 2º ANDAR
  // =========================================================================
  {
    code: 'LAB-PASCAL',
    name: 'Lab. Pascal',
    block: 'Labs TI',
    floorNumber: 2,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 50,
    isComputerLab: true,
    isoX: 0,
    isoY: 0,
    isoWidth: 5,
    isoHeight: 4,
  },
  {
    code: 'LAB-BOOLE',
    name: 'Lab. Boole',
    block: 'Labs TI',
    floorNumber: 2,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.TV,
    capacity: 24,
    isComputerLab: true,
    isoX: 6,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'LAB-ADA',
    name: 'Lab. Ada',
    block: 'Labs TI',
    floorNumber: 2,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 20,
    isComputerLab: true,
    isoX: 11,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'E2.2',
    name: 'Sala E2.2',
    block: 'Bloco E',
    floorNumber: 2,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.TV,
    capacity: 50,
    isComputerLab: false,
    isoX: 0,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'C2.1',
    name: 'Sala C2.1',
    block: 'Bloco C',
    floorNumber: 2,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.TV,
    capacity: 36,
    isComputerLab: false,
    isoX: 5,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'A2.8',
    name: 'Sala A2.8',
    block: 'Bloco A',
    floorNumber: 2,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.WHITEBOARD,
    capacity: 44,
    isComputerLab: false,
    isoX: 10,
    isoY: 6,
    isoWidth: 5,
    isoHeight: 4,
  },

  // =========================================================================
  // 3º ANDAR
  // =========================================================================
  {
    code: 'LAB-JOBS',
    name: 'Lab. Jobs',
    block: 'Labs TI',
    floorNumber: 3,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 50,
    isComputerLab: true,
    isoX: 0,
    isoY: 0,
    isoWidth: 5,
    isoHeight: 4,
  },
  {
    code: 'LAB-HOLERITH',
    name: 'Lab. Holerith',
    block: 'Labs TI',
    floorNumber: 3,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.TV,
    capacity: 24,
    isComputerLab: true,
    isoX: 6,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'LAB-FORTRAN',
    name: 'Lab. Fortran',
    block: 'Labs TI',
    floorNumber: 3,
    type: RoomType.COMPUTER_LAB,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 40,
    isComputerLab: true,
    isoX: 11,
    isoY: 0,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'E3.1',
    name: 'Sala E3.1',
    block: 'Bloco E',
    floorNumber: 3,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.WHITEBOARD,
    capacity: 89,
    isComputerLab: false,
    isoX: 0,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'E3.2',
    name: 'Sala E3.2',
    block: 'Bloco E',
    floorNumber: 3,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.PROJECTOR,
    capacity: 131,
    isComputerLab: false,
    isoX: 5,
    isoY: 6,
    isoWidth: 4,
    isoHeight: 4,
  },
  {
    code: 'A3.4',
    name: 'Sala A3.4',
    block: 'Bloco A',
    floorNumber: 3,
    type: RoomType.CLASSROOM,
    equipment: RoomEquipment.TV,
    capacity: 50,
    isComputerLab: false,
    isoX: 10,
    isoY: 6,
    isoWidth: 5,
    isoHeight: 4,
  },
];

async function main() {
  console.log('🌱 Iniciando seed do CampusOps...');

  // 1. Andares (1º, 2º e 3º)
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
  console.log(`✅ ${floorByNumber.size} andares sincronizados.`);

  // 2. Salas com metadados visuais e coordenadas isométricas
  const roomByCode = new Map<string, string>();
  for (const roomData of ROOMS_SEED) {
    const floorId = floorByNumber.get(roomData.floorNumber);
    if (!floorId) {
      throw new Error(`Andar ${roomData.floorNumber} não encontrado para sala ${roomData.code}`);
    }

    const spawnOffsets =
      roomData.spawnOffsets ?? defaultSpawnOffsets(roomData.isoWidth, roomData.isoHeight);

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
  console.log(`✅ ${roomByCode.size} salas sincronizadas nos 3 andares.`);

  // 3. Técnicos de TI iniciais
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
      roomCode: 'BASE-TI',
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
      roomCode: 'LAB-PASCAL',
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
      roomCode: 'AUDITORIO',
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
      roomCode: 'BASE-TI',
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

  // 4. Cards iniciais de Passagem de Turno (Handoff) — cria apenas se o mural estiver vazio
  const existingHandoffs = await prisma.shiftHandoff.count();
  if (existingHandoffs === 0) {
    const muriloId = userByUsername.get('murilo')!;
    const lucasId = userByUsername.get('lucas')!;
    const labBooleId = roomByCode.get('LAB-BOOLE')!;
    const salaE22Id = roomByCode.get('E2.2')!;

    await prisma.shiftHandoff.createMany({
      data: [
        {
          roomId: labBooleId,
          problem: 'Imagem da TV da parede piscando com perda intermitente de sinal HDMI.',
          alreadyTried: 'Trocado o cabo HDMI da mesa do professor e testado na porta HDMI 2 da TV.',
          nextStep: 'Testar com notebook reserva para isolar se o defeito é no extensor da canaleta.',
          status: HandoffStatus.OPEN,
          createdById: muriloId,
        },
        {
          roomId: salaE22Id,
          problem: 'Áudio não sai na caixa de som da sala ao conectar notebook na TV.',
          alreadyTried: 'Validado volume físico e reiniciado serviço de áudio do Windows.',
          nextStep: 'Verificar seleção do dispositivo de saída HDMI padrão e testar cabo P2 reserva.',
          status: HandoffStatus.IN_PROGRESS,
          createdById: lucasId,
          assignedToId: muriloId,
        },
      ],
    });
    console.log('✅ 2 cards de Passagem de Turno criados.');
  } else {
    console.log(`ℹ️ Mural já possui ${existingHandoffs} card(s) de Passagem de Turno — mantidos.`);
  }

  // 5. Agendamentos do dia (simulação do scraper centroapoio.com.br)
  const muriloId = userByUsername.get('murilo')!;
  const scheduleSeeds = [
    {
      externalId: 'seed-auditorio-palestra',
      title: 'Palestra Magna — Engenharia & Inovação',
      description:
        'Evento no auditório com 2 microfones sem fio, caixa de som ativa e teste de projetor HDMI com notebook do palestrante.',
      roomCode: 'AUDITORIO',
      roomNameRaw: 'Auditório',
      startOffsetMin: 25,
      endOffsetMin: 145,
      prepStatusOverride: PrepStatus.PENDING,
      preparedById: null,
    },
    {
      externalId: 'seed-lab-pascal-ads',
      title: 'Aula Prática ADS — 2ADSN/3ADSN',
      description:
        'Uso do lab de informática com 24 estações ligadas, software VS Code e acesso à internet validado.',
      roomCode: 'LAB-PASCAL',
      roomNameRaw: 'Lab. Pascal',
      startOffsetMin: 45,
      endOffsetMin: 180,
      prepStatusOverride: PrepStatus.PENDING,
      preparedById: null,
    },
    {
      externalId: 'seed-e14-coordenacao',
      title: 'Reunião de Coordenação de Curso',
      description: 'Apresentação na TV da sala E1.4 usando notebook institucional.',
      roomCode: 'E1.4',
      roomNameRaw: 'E1.4',
      startOffsetMin: 60,
      endOffsetMin: 150,
      prepStatusOverride: PrepStatus.ASSUMED,
      preparedById: muriloId,
    },
    {
      externalId: 'seed-lab-jobs-bd',
      title: 'Oficina de Banco de Dados — 5ADSN',
      description: 'Laboratório com software PostgreSQL e pgAdmin abertos para turma de graduação.',
      roomCode: 'LAB-JOBS',
      roomNameRaw: 'Lab. Jobs',
      startOffsetMin: 110,
      endOffsetMin: 230,
      prepStatusOverride: PrepStatus.PENDING,
      preparedById: null,
    },
    {
      externalId: 'seed-a18-direito',
      title: 'Aula Expositiva — Direito Civil (10DIN)',
      description: 'Aula teórica utilizando apenas lousa de canetão e carteiras padrão.',
      roomCode: 'A1.8',
      roomNameRaw: 'A1.8',
      startOffsetMin: 75,
      endOffsetMin: 195,
      prepStatusOverride: null,
      preparedById: null,
    },
  ];

  for (const item of scheduleSeeds) {
    const matchedKeywords = extractTiKeywords(`${item.title} ${item.description}`);
    const requiresTiPrep = matchedKeywords.length > 0;
    const prepStatus =
      item.prepStatusOverride ?? (requiresTiPrep ? PrepStatus.PENDING : PrepStatus.NONE);
    const roomId = roomByCode.get(item.roomCode) ?? null;

    await prisma.scheduleEvent.upsert({
      where: { externalId: item.externalId },
      update: {
        title: item.title,
        description: item.description,
        roomNameRaw: item.roomNameRaw,
        roomId,
        startsAt: relativeTimeFromNow(item.startOffsetMin),
        endsAt: relativeTimeFromNow(item.endOffsetMin),
        requiresTiPrep,
        matchedKeywords,
        prepStatus,
        preparedById: item.preparedById,
      },
      create: {
        externalId: item.externalId,
        title: item.title,
        description: item.description,
        source: 'centroapoio',
        roomNameRaw: item.roomNameRaw,
        roomId,
        startsAt: relativeTimeFromNow(item.startOffsetMin),
        endsAt: relativeTimeFromNow(item.endOffsetMin),
        requiresTiPrep,
        matchedKeywords,
        prepStatus,
        preparedById: item.preparedById,
      },
    });
  }
  console.log(`✅ ${scheduleSeeds.length} agendamentos do dia sincronizados.`);
  console.log('🚀 Seed do CampusOps concluído com sucesso!');
}

main()
  .catch((error) => {
    console.error('❌ Erro ao executar seed do CampusOps:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
