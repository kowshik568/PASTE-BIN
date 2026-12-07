export interface TtlPreset {
  id: string;
  label: string;
  seconds: number | null;
}

export const TTL_PRESETS: readonly TtlPreset[] = [
  { id: 'never', label: 'Never', seconds: null },
  { id: '5m', label: '5 minutes', seconds: 300 },
  { id: '1h', label: '1 hour', seconds: 3600 },
  { id: '1d', label: '1 day', seconds: 86400 },
  { id: '7d', label: '7 days', seconds: 604800 },
  { id: 'custom', label: 'Custom', seconds: null },
] as const;

export type CustomDurationUnit = 'seconds' | 'minutes' | 'hours' | 'days';

export const DURATION_UNIT_MULTIPLIERS: Record<CustomDurationUnit, number> = {
  seconds: 1,
  minutes: 60,
  hours: 3600,
  days: 86400,
};

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kib = bytes / 1024;
  if (kib < 1024) {
    return `${kib.toFixed(kib >= 100 ? 0 : 1)} KiB`;
  }
  return `${(kib / 1024).toFixed(2)} MiB`;
}

export function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeExpiry(isoString: string, nowMs = Date.now()): string {
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) {
    return 'Unknown expiration';
  }
  const diffSeconds = Math.floor((targetMs - nowMs) / 1000);
  if (diffSeconds <= 0) {
    return 'Expired';
  }
  if (diffSeconds < 60) {
    return `Expires in ${diffSeconds}s`;
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `Expires in ${diffMinutes}m`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    const remMins = diffMinutes % 60;
    return remMins > 0 ? `Expires in ${diffHours}h ${remMins}m` : `Expires in ${diffHours}h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  const remHours = diffHours % 24;
  return remHours > 0 ? `Expires in ${diffDays}d ${remHours}h` : `Expires in ${diffDays}d`;
}

export function formatRemainingViews(remainingViews: number | null): string {
  if (remainingViews === null) {
    return 'Unlimited views';
  }
  if (remainingViews === 0) {
    return 'Final view (0 remaining)';
  }
  if (remainingViews === 1) {
    return '1 view remaining';
  }
  return `${remainingViews} views remaining`;
}

export function countLines(text: string): number {
  if (text.length === 0) {
    return 1;
  }
  return text.split('\n').length;
}
