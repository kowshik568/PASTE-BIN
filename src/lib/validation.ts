import { z } from 'zod';
import { ALLOWED_LANGUAGES, type PasteLanguage } from '../types/paste.ts';
import { ValidationError } from './errors.ts';

export const MAX_CONTENT_BYTES = 262_144; // 256 KiB UTF-8
export const MAX_TITLE_LENGTH = 120;
export const MAX_TTL_SECONDS = 31_536_000; // 365 days
export const MAX_VIEWS_LIMIT = 1_000_000;

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength;
}

export const createPasteSchema = z.object({
  content: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'content is required.'
          : 'content must be a string.',
    })
    .refine((value) => value.length > 0 && value.trim().length > 0, {
      message: 'content must be a non-empty string.',
    })
    .refine((value) => getUtf8ByteLength(value) <= MAX_CONTENT_BYTES, {
      message: `content exceeds the maximum allowed size of ${MAX_CONTENT_BYTES} bytes (256 KiB).`,
    }),
  title: z
    .string({ error: 'title must be a string.' })
    .max(MAX_TITLE_LENGTH, {
      message: `title must be at most ${MAX_TITLE_LENGTH} characters.`,
    })
    .optional(),
  language: z
    .enum(ALLOWED_LANGUAGES, {
      error: `language must be one of: ${ALLOWED_LANGUAGES.join(', ')}.`,
    })
    .optional(),
  ttl_seconds: z
    .number({
      error: 'ttl_seconds must be a positive integer.',
    })
    .int({ message: 'ttl_seconds must be a positive integer.' })
    .min(1, { message: 'ttl_seconds must be a positive integer.' })
    .max(MAX_TTL_SECONDS, {
      message: `ttl_seconds must not exceed ${MAX_TTL_SECONDS} seconds (365 days).`,
    })
    .optional(),
  max_views: z
    .number({
      error: 'max_views must be a positive integer.',
    })
    .int({ message: 'max_views must be a positive integer.' })
    .min(1, { message: 'max_views must be a positive integer.' })
    .max(MAX_VIEWS_LIMIT, {
      message: `max_views must not exceed ${MAX_VIEWS_LIMIT}.`,
    })
    .optional(),
});

export interface ValidatedCreatePasteInput {
  content: string;
  title: string | null;
  language: PasteLanguage;
  ttlSeconds: number | null;
  maxViews: number | null;
}

export function validateCreatePastePayload(
  payload: unknown
): ValidatedCreatePasteInput {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const parsed = createPasteSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }
    const firstMessage =
      parsed.error.issues[0]?.message ?? 'Invalid request payload.';
    throw new ValidationError(firstMessage, fieldErrors);
  }

  const trimmedTitle = parsed.data.title?.trim();

  return {
    content: parsed.data.content,
    title: trimmedTitle && trimmedTitle.length > 0 ? trimmedTitle : null,
    language: parsed.data.language ?? 'plaintext',
    ttlSeconds: parsed.data.ttl_seconds ?? null,
    maxViews: parsed.data.max_views ?? null,
  };
}
