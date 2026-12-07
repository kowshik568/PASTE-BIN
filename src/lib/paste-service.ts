import { and, desc, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { pastes, type PasteRecord } from '../db/schema.ts';
import type { PasteLanguage, UserPasteSummary } from '../types/paste.ts';
import {
  computeExpiresAt,
  computeRemainingViews,
  evaluateUnavailableReason,
  isExhaustedByViews,
  isExpiredByTime,
} from './expiration.ts';
import { PasteNotFoundError, ServiceUnavailableError } from './errors.ts';
import { generatePasteId, isValidPasteIdFormat } from './id.ts';
import { buildPasteUrl } from './url.ts';
import type { ValidatedCreatePasteInput } from './validation.ts';

const MAX_ID_COLLISION_RETRIES = 3;

function isPostgresUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === '23505' || err.cause?.code === '23505';
}

export async function checkDatabaseHealth(): Promise<void> {
  try {
    await db.execute(sql`SELECT 1`);
  } catch (error) {
    console.error('Database health check failed:', error);
    throw new ServiceUnavailableError('Database connection unavailable.', error);
  }
}

export async function createPaste(
  input: ValidatedCreatePasteInput,
  now: Date,
  userId?: number | null
): Promise<PasteRecord> {
  const expiresAt = computeExpiresAt(now, input.ttlSeconds);

  for (let attempt = 0; attempt < MAX_ID_COLLISION_RETRIES; attempt++) {
    const id = generatePasteId();
    try {
      const inserted = await db
        .insert(pastes)
        .values({
          id,
          content: input.content,
          title: input.title,
          language: input.language,
          createdAt: now,
          updatedAt: now,
          expiresAt,
          maxViews: input.maxViews,
          viewCount: 0,
          userId: userId ?? null,
        })
        .returning();

      if (!inserted[0]) {
        throw new Error('Insert returned no record.');
      }
      return inserted[0];
    } catch (error) {
      if (isPostgresUniqueViolation(error) && attempt < MAX_ID_COLLISION_RETRIES - 1) {
        continue;
      }
      console.error('Database query failed in createPaste:', error);
      throw new ServiceUnavailableError(
        'Failed to save paste. Please try again later.',
        error
      );
    }
  }

  throw new ServiceUnavailableError('Failed to allocate a unique paste identifier.');
}

export interface RetrievedPasteResult {
  record: PasteRecord;
  remainingViews: number | null;
}

/**
 * Concurrency-safe atomic retrieval and view-count increment.
 *
 * Executes a single conditional PostgreSQL UPDATE ... WHERE ... RETURNING statement
 * so PostgreSQL's row-level locking guarantees two concurrent requests can never
 * exceed max_views and expired/deleted/exhausted pastes are never incremented or returned.
 */
export async function retrievePasteAndIncrementView(
  id: string,
  now: Date
): Promise<RetrievedPasteResult> {
  if (!isValidPasteIdFormat(id)) {
    throw new PasteNotFoundError('NOT_FOUND');
  }

  try {
    const updated = await db
      .update(pastes)
      .set({
        viewCount: sql`${pastes.viewCount} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(pastes.id, id),
          isNull(pastes.deletedAt),
          or(isNull(pastes.expiresAt), gt(pastes.expiresAt, now)),
          or(isNull(pastes.maxViews), lt(pastes.viewCount, pastes.maxViews))
        )
      )
      .returning();

    if (updated[0]) {
      const record = updated[0];
      return {
        record,
        remainingViews: computeRemainingViews(record.viewCount, record.maxViews),
      };
    }

    // No row was updated; inspect metadata (excluding content) to classify the 404 reason.
    const existing = await db
      .select({
        deletedAt: pastes.deletedAt,
        expiresAt: pastes.expiresAt,
        maxViews: pastes.maxViews,
        viewCount: pastes.viewCount,
      })
      .from(pastes)
      .where(eq(pastes.id, id))
      .limit(1);

    const reason = evaluateUnavailableReason(existing[0] ?? null, now);
    throw new PasteNotFoundError(reason);
  } catch (error) {
    if (error instanceof PasteNotFoundError) {
      throw error;
    }
    console.error('Database query failed in retrievePasteAndIncrementView:', error);
    throw new ServiceUnavailableError(
      'Failed to retrieve paste. Please try again later.',
      error
    );
  }
}

export async function listUserPastes(
  userId: number,
  now: Date,
  baseUrl: string
): Promise<UserPasteSummary[]> {
  try {
    const rows = await db
      .select({
        id: pastes.id,
        title: pastes.title,
        language: pastes.language,
        content: pastes.content,
        createdAt: pastes.createdAt,
        expiresAt: pastes.expiresAt,
        maxViews: pastes.maxViews,
        viewCount: pastes.viewCount,
      })
      .from(pastes)
      .where(and(eq(pastes.userId, userId), isNull(pastes.deletedAt)))
      .orderBy(desc(pastes.createdAt))
      .limit(50);

    return rows.map((row) => {
      const expired = isExpiredByTime(row.expiresAt, now);
      const exhausted = isExhaustedByViews(row.viewCount, row.maxViews);
      const status: UserPasteSummary['status'] = expired
        ? 'expired'
        : exhausted
          ? 'exhausted'
          : 'active';

      const singleLinePreview = row.content.replace(/\s+/g, ' ').trim();
      const preview =
        singleLinePreview.length > 100
          ? `${singleLinePreview.slice(0, 100)}…`
          : singleLinePreview;

      return {
        id: row.id,
        url: buildPasteUrl(baseUrl, row.id),
        title: row.title,
        language: row.language as PasteLanguage,
        preview,
        created_at: row.createdAt.toISOString(),
        expires_at: row.expiresAt ? row.expiresAt.toISOString() : null,
        max_views: row.maxViews,
        view_count: row.viewCount,
        remaining_views: computeRemainingViews(row.viewCount, row.maxViews),
        status,
      };
    });
  } catch (error) {
    console.error('Database query failed in listUserPastes:', error);
    throw new ServiceUnavailableError(
      'Failed to load your pastes. Please try again later.',
      error
    );
  }
}

export async function deleteUserPaste(
  id: string,
  userId: number,
  now: Date
): Promise<void> {
  if (!isValidPasteIdFormat(id)) {
    throw new PasteNotFoundError('NOT_FOUND');
  }

  try {
    const deleted = await db
      .update(pastes)
      .set({
        deletedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(pastes.id, id),
          eq(pastes.userId, userId),
          isNull(pastes.deletedAt)
        )
      )
      .returning({ id: pastes.id });

    if (!deleted[0]) {
      throw new PasteNotFoundError('NOT_FOUND');
    }
  } catch (error) {
    if (error instanceof PasteNotFoundError) {
      throw error;
    }
    console.error('Database query failed in deleteUserPaste:', error);
    throw new ServiceUnavailableError(
      'Failed to delete paste. Please try again later.',
      error
    );
  }
}
