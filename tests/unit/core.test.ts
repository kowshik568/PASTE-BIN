import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRequestTime } from '../../src/lib/clock.ts';
import {
  computeExpiresAt,
  computeRemainingViews,
  evaluateUnavailableReason,
  isExhaustedByViews,
  isExpiredByTime,
  isPasteAccessible,
} from '../../src/lib/expiration.ts';
import { ValidationError } from '../../src/lib/errors.ts';
import { generatePasteId, isValidPasteIdFormat } from '../../src/lib/id.ts';
import {
  MAX_CONTENT_BYTES,
  validateCreatePastePayload,
} from '../../src/lib/validation.ts';

test('clock honors x-test-now-ms ONLY when TEST_MODE=1', () => {
  const fixedMs = 1_800_000_000_000;
  const resolved = resolveRequestTime(
    { 'x-test-now-ms': String(fixedMs) },
    { TEST_MODE: '1' }
  );
  assert.equal(resolved.getTime(), fixedMs);

  // In production (TEST_MODE !== "1"), header MUST be completely ignored
  const before = Date.now();
  const prodResolved = resolveRequestTime(
    { 'x-test-now-ms': '1000' },
    { TEST_MODE: '0' }
  );
  const after = Date.now();
  assert.ok(prodResolved.getTime() >= before && prodResolved.getTime() <= after);

  const unsetResolved = resolveRequestTime({ 'x-test-now-ms': '1000' }, {});
  assert.ok(unsetResolved.getTime() >= before);
});

test('clock rejects invalid x-test-now-ms when TEST_MODE=1', () => {
  assert.throws(
    () =>
      resolveRequestTime({ 'x-test-now-ms': 'not-a-number' }, { TEST_MODE: '1' }),
    ValidationError
  );
  assert.throws(
    () => resolveRequestTime({ 'x-test-now-ms': '-500' }, { TEST_MODE: '1' }),
    ValidationError
  );
});

test('expiration engine enforces currentTime >= expiresAt and viewCount < maxViews', () => {
  const created = new Date('2026-12-06T10:00:00.000Z');
  const expires = computeExpiresAt(created, 60);
  assert.ok(expires !== null);
  assert.equal(expires.toISOString(), '2026-12-06T10:01:00.000Z');

  // 1ms before expiration -> accessible
  assert.equal(
    isExpiredByTime(expires, new Date(expires.getTime() - 1)),
    false
  );
  // exact expiration boundary -> expired
  assert.equal(isExpiredByTime(expires, new Date(expires.getTime())), true);
  // after expiration -> expired
  assert.equal(
    isExpiredByTime(expires, new Date(expires.getTime() + 1000)),
    true
  );

  // view count boundary
  assert.equal(isExhaustedByViews(0, 3), false);
  assert.equal(isExhaustedByViews(2, 3), false);
  assert.equal(isExhaustedByViews(3, 3), true);
  assert.equal(isExhaustedByViews(100, null), false);

  assert.equal(computeRemainingViews(1, 3), 2);
  assert.equal(computeRemainingViews(3, 3), 0);
  assert.equal(computeRemainingViews(5, 3), 0);
  assert.equal(computeRemainingViews(5, null), null);

  // combined constraints
  assert.equal(
    isPasteAccessible(
      { deletedAt: null, expiresAt: expires, maxViews: 3, viewCount: 2 },
      new Date(expires.getTime() - 1)
    ),
    true
  );
  assert.equal(
    evaluateUnavailableReason(
      { deletedAt: null, expiresAt: expires, maxViews: 3, viewCount: 1 },
      new Date(expires.getTime())
    ),
    'EXPIRED'
  );
  assert.equal(
    evaluateUnavailableReason(
      { deletedAt: null, expiresAt: expires, maxViews: 3, viewCount: 3 },
      new Date(expires.getTime() - 1000)
    ),
    'VIEW_LIMIT_EXHAUSTED'
  );
  assert.equal(evaluateUnavailableReason(null, created), 'NOT_FOUND');
});

test('validation preserves exact content and rejects invalid constraints', () => {
  const exact = '  leading and trailing \n\t emoji 🚀 <script>alert(1)</script>  ';
  const valid = validateCreatePastePayload({
    content: exact,
    ttl_seconds: 3600,
    max_views: 5,
    title: '  My Snippet  ',
  });
  assert.equal(valid.content, exact);
  assert.equal(valid.title, 'My Snippet');
  assert.equal(valid.ttlSeconds, 3600);
  assert.equal(valid.maxViews, 5);

  // Missing / empty / whitespace content
  assert.throws(() => validateCreatePastePayload({}), ValidationError);
  assert.throws(() => validateCreatePastePayload({ content: '' }), ValidationError);
  assert.throws(
    () => validateCreatePastePayload({ content: '   \n\t  ' }),
    ValidationError
  );
  assert.throws(
    () => validateCreatePastePayload({ content: 12345 }),
    ValidationError
  );

  // Invalid TTL
  for (const badTtl of [0, -1, 1.5, '60', null, true]) {
    assert.throws(
      () => validateCreatePastePayload({ content: 'ok', ttl_seconds: badTtl }),
      ValidationError
    );
  }

  // Invalid max_views
  for (const badMax of [0, -5, 2.5, '5', null, false]) {
    assert.throws(
      () => validateCreatePastePayload({ content: 'ok', max_views: badMax }),
      ValidationError
    );
  }

  // Size limit enforcement
  const oversized = 'a'.repeat(MAX_CONTENT_BYTES + 1);
  assert.throws(
    () => validateCreatePastePayload({ content: oversized }),
    ValidationError
  );
});

test('secure ID generator produces unique URL-safe identifiers', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    const id = generatePasteId();
    assert.equal(id.length, 16);
    assert.equal(isValidPasteIdFormat(id), true);
    ids.add(id);
  }
  assert.equal(ids.size, 1000);
});
