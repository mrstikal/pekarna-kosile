import { LocalDate } from './time';

export interface Holiday {
  date: LocalDate;
  name: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function easterSunday(year: number): LocalDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function shiftDate(date: LocalDate, days: number): LocalDate {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const FIXED_HOLIDAYS: { monthDay: string; name: string }[] = [
  { monthDay: '01-01', name: 'Den obnovy samostatného českého státu, Nový rok' },
  { monthDay: '05-01', name: 'Svátek práce' },
  { monthDay: '05-08', name: 'Den vítězství' },
  { monthDay: '07-05', name: 'Den slovanských věrozvěstů Cyrila a Metoděje' },
  { monthDay: '07-06', name: 'Den upálení mistra Jana Husa' },
  { monthDay: '09-28', name: 'Den české státnosti' },
  { monthDay: '10-28', name: 'Den vzniku samostatného československého státu' },
  { monthDay: '11-17', name: 'Den boje za svobodu a demokracii a Mezinárodní den studentstva' },
  { monthDay: '12-24', name: 'Štědrý den' },
  { monthDay: '12-25', name: '1. svátek vánoční' },
  { monthDay: '12-26', name: '2. svátek vánoční' },
];

export function czechPublicHolidays(year: number): Holiday[] {
  const easter = easterSunday(year);
  const holidays: Holiday[] = FIXED_HOLIDAYS.map((holiday) => ({
    date: `${year}-${holiday.monthDay}`,
    name: holiday.name,
  }));
  holidays.push({ date: shiftDate(easter, -2), name: 'Velký pátek' });
  holidays.push({ date: shiftDate(easter, 1), name: 'Velikonoční pondělí' });
  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}

export function holidayName(date: LocalDate): string | null {
  const year = Number(date.slice(0, 4));
  const holiday = czechPublicHolidays(year).find((item) => item.date === date);
  return holiday ? holiday.name : null;
}
