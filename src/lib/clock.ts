import { ValidationError } from './errors.ts';

export interface ClockHeaders {
  [key: string]: string | string[] | undefined;
}

export interface ClockEnv {
  TEST_MODE?: string;
}

/**
 * Centralized clock abstraction for deterministic expiration evaluation.
 *
 * When TEST_MODE === "1", callers may supply the `x-test-now-ms` header containing
 * a non-negative integer Unix timestamp in milliseconds. In normal production mode
 * (any value other than "1"), the header is completely ignored and system time is used.
 */
export function resolveRequestTime(
  headers: ClockHeaders = {},
  env: ClockEnv = process.env
): Date {
  if (env.TEST_MODE !== '1') {
    return new Date();
  }

  const rawHeader = headers['x-test-now-ms'] ?? headers['X-Test-Now-Ms'];
  if (rawHeader === undefined) {
    return new Date();
  }

  const value = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const trimmed = value.trim();

  if (!/^\d+$/.test(trimmed)) {
    throw new ValidationError('Invalid x-test-now-ms header: must be a Unix timestamp in milliseconds.');
  }

  const ms = Number(trimmed);
  if (!Number.isSafeInteger(ms) || ms < 0) {
    throw new ValidationError('Invalid x-test-now-ms header: timestamp out of safe range.');
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError('Invalid x-test-now-ms header: invalid date value.');
  }

  return date;
}
