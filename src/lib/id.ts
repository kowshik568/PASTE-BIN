import { randomBytes } from 'node:crypto';

/**
 * Generates a cryptographically secure, URL-safe 16-character paste identifier
 * (12 random bytes = 96 bits of entropy, base64url encoded).
 */
export function generatePasteId(): string {
  return randomBytes(12).toString('base64url');
}

const PASTE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function isValidPasteIdFormat(id: string): boolean {
  return PASTE_ID_PATTERN.test(id);
}
