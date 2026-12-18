export const IST_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (fixed offset, no DST)

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface KolkataDateRange {
  period: ReportPeriod;
  startDateStr: string;
  endDateStr: string;
  startUtc: Date;
  endUtc: Date;
  timezone: 'Asia/Kolkata';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getKolkataDateString(date: Date = new Date()): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = pad2(ist.getUTCMonth() + 1);
  const day = pad2(ist.getUTCDate());
  return `${year}-${month}-${day}`;
}

export function formatKolkataDateTime(date: Date | string | undefined | null): string {
  if (!date) return '-';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '-';
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = pad2(ist.getUTCMonth() + 1);
  const dd = pad2(ist.getUTCDate());
  const hh = pad2(ist.getUTCHours());
  const min = pad2(ist.getUTCMinutes());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatKolkataDateOnly(date: Date | string | undefined | null): string {
  if (!date) return '-';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '-';
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = pad2(ist.getUTCMonth() + 1);
  const dd = pad2(ist.getUTCDate());
  return `${dd}/${mm}/${yyyy}`;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function istDayStartUtc(ymd: string): Date {
  const parsed = parseYmd(ymd);
  if (!parsed) throw new Error(`Invalid date string: ${ymd}`);
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function istDayEndUtc(ymd: string): Date {
  const parsed = parseYmd(ymd);
  if (!parsed) throw new Error(`Invalid date string: ${ymd}`);
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

function shiftKolkataDate(ymd: string, deltaDays: number): string {
  const parsed = parseYmd(ymd);
  if (!parsed) throw new Error(`Invalid date string: ${ymd}`);
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function resolveKolkataDateRange(
  rawPeriod: unknown,
  rawStartDate?: unknown,
  rawEndDate?: unknown,
  now: Date = new Date()
): KolkataDateRange {
  const todayStr = getKolkataDateString(now);
  const periodStr = typeof rawPeriod === 'string' ? rawPeriod.trim().toLowerCase() : 'monthly';
  const period: ReportPeriod =
    periodStr === 'daily' ||
    periodStr === 'weekly' ||
    periodStr === 'monthly' ||
    periodStr === 'custom'
      ? periodStr
      : 'monthly';

  let startDateStr: string;
  let endDateStr: string;

  if (period === 'daily') {
    startDateStr = todayStr;
    endDateStr = todayStr;
  } else if (period === 'weekly') {
    startDateStr = shiftKolkataDate(todayStr, -6);
    endDateStr = todayStr;
  } else if (period === 'monthly') {
    const parsed = parseYmd(todayStr)!;
    startDateStr = `${parsed.year}-${pad2(parsed.month)}-01`;
    endDateStr = todayStr;
  } else {
    const s = typeof rawStartDate === 'string' ? rawStartDate.trim() : '';
    const e = typeof rawEndDate === 'string' ? rawEndDate.trim() : '';
    if (!parseYmd(s) || !parseYmd(e)) {
      throw new Error('Custom range requires valid YYYY-MM-DD startDate and endDate.');
    }
    if (s > e) {
      throw new Error('startDate cannot be after endDate.');
    }
    startDateStr = s;
    endDateStr = e;
  }

  return {
    period,
    startDateStr,
    endDateStr,
    startUtc: istDayStartUtc(startDateStr),
    endUtc: istDayEndUtc(endDateStr),
    timezone: IST_TIMEZONE,
  };
}
