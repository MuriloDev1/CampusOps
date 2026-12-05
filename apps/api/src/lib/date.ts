export interface DayBounds {
  startOfDay: Date;
  endOfDay: Date;
}

/**
 * Calcula o intervalo [00:00:00.000, 23:59:59.999] para o dia informado
 * (ou o dia local atual do servidor).
 */
export function getDayBounds(dateInput?: string | Date): DayBounds {
  let base: Date;

  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [yearStr, monthStr, dayStr] = dateInput.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    base = new Date(year, month - 1, day, 12, 0, 0, 0);
  } else if (dateInput instanceof Date && !Number.isNaN(dateInput.getTime())) {
    base = new Date(dateInput.getTime());
  } else {
    base = new Date();
  }

  const startOfDay = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    0,
    0,
    0,
    0,
  );

  const endOfDay = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    23,
    59,
    59,
    999,
  );

  return { startOfDay, endOfDay };
}

export function formatIsoDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
