import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  COORDINATOR_WEEKLY_OCCUPANCY,
  importOccupancyForDate,
  parseOccupancyCsv,
  parseOccupancyJson,
  type OccupancyRow,
  type WeekdayKey,
} from '../services/room-occupancy-importer.service.js';

const prisma = new PrismaClient();

function readArg(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

async function main(): Promise<void> {
  const filePath = readArg('--file=');
  const dateArg = readArg('--date=');
  const dayArg = readArg('--day=') as WeekdayKey | undefined;

  let rows: readonly OccupancyRow[] = COORDINATOR_WEEKLY_OCCUPANCY;

  if (filePath) {
    const raw = await readFile(filePath, 'utf-8');
    const ext = extname(filePath).toLowerCase();
    rows = ext === '.json' ? parseOccupancyJson(raw) : parseOccupancyCsv(raw);
    console.log(`📄 Lido arquivo '${filePath}': ${rows.length} registro(s) semanais.`);
  }

  let targetDate = new Date();
  if (dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg)) {
    const [y, m, d] = dateArg.split('-').map(Number);
    targetDate = new Date(y!, m! - 1, d!, 12, 0, 0, 0);
  }

  const result = await importOccupancyForDate(prisma, rows, {
    targetDate,
    weekdayOverride: dayArg,
  });

  console.log(
    `✅ Ocupação importada para ${result.dateKey} (${result.weekday}): ${result.importedCount} aula(s), ${result.tiPrepCount} com preparo TI, ${result.overCapacityCount} com alerta de lotação excedida.`,
  );
}

main()
  .catch((error) => {
    console.error('❌ Erro ao importar ocupação semanal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
