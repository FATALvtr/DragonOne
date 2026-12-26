export const DRAGON_EXPERIENCE_PER_LEVEL = 100;
export const DRAGON_POWER_PER_LEVEL = 5;

export function parseServerDate(value: string): number {
  const normalized = value.trim().replace(' ', 'T');
  const hasTimeZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  return Date.parse(hasTimeZone ? normalized : `${normalized}Z`);
}

export function secondsUntilServerTime(target: string, nowMs: number): number {
  const targetMs = parseServerDate(target);

  if (!Number.isFinite(targetMs)) {
    return 0;
  }

  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

export function getCountdownSeconds(
  remainingSeconds: number,
  fetchedAtMs: number,
  nowMs: number,
): number {
  if (!Number.isFinite(remainingSeconds)) {
    return 0;
  }

  const elapsedSeconds = Math.max(0, nowMs - fetchedAtMs) / 1000;
  return Math.max(0, Math.ceil(remainingSeconds - elapsedSeconds));
}

export function getCountdownFromFinishTime(
  finishAt: string | null | undefined,
  fetchedAtMs: number,
  nowMs: number,
): number {
  if (!finishAt) {
    return 0;
  }

  const initialSeconds = secondsUntilServerTime(finishAt, fetchedAtMs);
  return getCountdownSeconds(initialSeconds, fetchedAtMs, nowMs);
}

export function getElapsedProgress(
  startAt: string | null | undefined,
  finishAt: string | null | undefined,
  remainingSeconds: number,
): number {
  if (remainingSeconds <= 0) {
    return 1;
  }

  const startMs = startAt ? parseServerDate(startAt) : Number.NaN;
  const finishMs = finishAt ? parseServerDate(finishAt) : Number.NaN;

  if (!Number.isFinite(startMs) || !Number.isFinite(finishMs) || finishMs <= startMs) {
    return 0;
  }

  const totalSeconds = (finishMs - startMs) / 1000;
  return Math.min(1, Math.max(0, 1 - remainingSeconds / totalSeconds));
}

export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const paddedMinutes = String(minutes).padStart(2, '0');
  const paddedSeconds = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${paddedMinutes}:${paddedSeconds}`;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString();
  let formatted = '';

  for (let index = 0; index < digits.length; index += 1) {
    const remaining = digits.length - index;
    formatted += digits[index];

    if (remaining > 1 && remaining % 3 === 1) {
      formatted += '.';
    }
  }

  return `${sign}${formatted}`;
}

export function dragonPower(basePower: number, level: number): number {
  const safeBasePower = Number.isFinite(basePower) ? basePower : 0;
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  return safeBasePower + (safeLevel - 1) * DRAGON_POWER_PER_LEVEL;
}

export function splitElements(
  primaryElement: string | null | undefined,
  elements: string | string[] | null | undefined,
): string[] {
  const result: string[] = [];

  const add = (value: string | null | undefined) => {
    const normalized = value?.trim();

    if (normalized && !result.includes(normalized)) {
      result.push(normalized);
    }
  };

  add(primaryElement);

  if (Array.isArray(elements)) {
    for (const item of elements) {
      add(item);
    }
  } else if (typeof elements === 'string') {
    for (const item of elements.split(',')) {
      add(item);
    }
  }

  return result;
}
