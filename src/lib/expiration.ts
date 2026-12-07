import type { PasteUnavailableReason } from '../types/paste.ts';

export interface PasteAvailabilityState {
  deletedAt: Date | null;
  expiresAt: Date | null;
  maxViews: number | null;
  viewCount: number;
}

export function computeExpiresAt(
  createdAt: Date,
  ttlSeconds?: number | null
): Date | null {
  if (ttlSeconds === undefined || ttlSeconds === null) {
    return null;
  }
  return new Date(createdAt.getTime() + ttlSeconds * 1000);
}

/**
 * Spec: A paste is expired when currentTime >= expiresAt.
 */
export function isExpiredByTime(expiresAt: Date | null, now: Date): boolean {
  if (!expiresAt) {
    return false;
  }
  return now.getTime() >= expiresAt.getTime();
}

/**
 * Spec: A paste is accessible only while viewCount < maxViews.
 */
export function isExhaustedByViews(
  viewCount: number,
  maxViews: number | null
): boolean {
  if (maxViews === null) {
    return false;
  }
  return viewCount >= maxViews;
}

export function computeRemainingViews(
  viewCount: number,
  maxViews: number | null
): number | null {
  if (maxViews === null) {
    return null;
  }
  return Math.max(0, maxViews - viewCount);
}

export function isPasteAccessible(
  state: PasteAvailabilityState,
  now: Date
): boolean {
  if (state.deletedAt !== null) {
    return false;
  }
  if (isExpiredByTime(state.expiresAt, now)) {
    return false;
  }
  if (isExhaustedByViews(state.viewCount, state.maxViews)) {
    return false;
  }
  return true;
}

export function evaluateUnavailableReason(
  state: PasteAvailabilityState | null,
  now: Date
): PasteUnavailableReason {
  if (!state) {
    return 'NOT_FOUND';
  }
  if (state.deletedAt !== null) {
    return 'DELETED';
  }
  if (isExpiredByTime(state.expiresAt, now)) {
    return 'EXPIRED';
  }
  if (isExhaustedByViews(state.viewCount, state.maxViews)) {
    return 'VIEW_LIMIT_EXHAUSTED';
  }
  return 'NOT_FOUND';
}
