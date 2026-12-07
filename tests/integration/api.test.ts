import dotenv from 'dotenv';
dotenv.config();

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inArray, eq } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import { pastes } from '../../src/db/schema.ts';
import { createApiApp } from '../../src/server-app.ts';

let server: Server;
let baseUrl = '';
const createdIds: string[] = [];

async function apiRequest(
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {}
) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: options.headers,
    body: options.body,
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, headers: response.headers, json };
}

before(async () => {
  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (createdIds.length > 0) {
    await db.delete(pastes).where(inArray(pastes.id, createdIds));
  }
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  await pool.end();
});

test('1. GET /api/healthz returns 200 { ok: true } with no-store cache headers', async () => {
  const res = await apiRequest('/api/healthz');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { ok: true });
  assert.match(res.headers.get('cache-control') ?? '', /no-store/i);
});

test('2 & 5. Create paste without expiration and retrieve it multiple times', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'Persistent paste content' }),
  });

  assert.equal(created.status, 201);
  const body = created.json as {
    id: string;
    url: string;
    expires_at: string | null;
    max_views: number | null;
  };
  assert.ok(typeof body.id === 'string' && body.id.length >= 16);
  assert.ok(body.url.endsWith(`/paste/${body.id}`));
  assert.equal(body.expires_at, null);
  assert.equal(body.max_views, null);
  createdIds.push(body.id);

  const first = await apiRequest(`/api/pastes/${body.id}`);
  assert.equal(first.status, 200);
  const firstBody = first.json as {
    id: string;
    content: string;
    remaining_views: number | null;
    expires_at: string | null;
    view_count: number;
  };
  assert.equal(firstBody.id, body.id);
  assert.equal(firstBody.content, 'Persistent paste content');
  assert.equal(firstBody.remaining_views, null);
  assert.equal(firstBody.expires_at, null);
  assert.equal(firstBody.view_count, 1);

  const second = await apiRequest(`/api/pastes/${body.id}`);
  assert.equal(second.status, 200);
  assert.equal((second.json as { view_count: number }).view_count, 2);
});

test('6. Retrieving nonexistent paste returns HTTP 404', async () => {
  const res = await apiRequest('/api/pastes/nonexistent-id-000000');
  assert.equal(res.status, 404);
  assert.equal((res.json as { code: string }).code, 'NOT_FOUND');

  const shortRes = await apiRequest('/api/pastes/abc');
  assert.equal(shortRes.status, 404);
});

test('3 & 7. TTL expiration with deterministic TEST_MODE=1 clock override', async () => {
  const prevTestMode = process.env.TEST_MODE;
  process.env.TEST_MODE = '1';
  try {
    const t0 = 1_800_000_000_000;
    const created = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-now-ms': String(t0),
      },
      body: JSON.stringify({
        content: 'TTL test payload',
        ttl_seconds: 60,
      }),
    });

    assert.equal(created.status, 201);
    const { id, expires_at } = created.json as { id: string; expires_at: string };
    createdIds.push(id);
    assert.equal(new Date(expires_at).getTime(), t0 + 60_000);

    // 1ms before expiration -> 200
    const beforeExpiry = await apiRequest(`/api/pastes/${id}`, {
      headers: { 'x-test-now-ms': String(t0 + 59_999) },
    });
    assert.equal(beforeExpiry.status, 200);

    // Exact expiration timestamp (currentTime >= expiresAt) -> 404 EXPIRED
    const atExpiry = await apiRequest(`/api/pastes/${id}`, {
      headers: { 'x-test-now-ms': String(t0 + 60_000) },
    });
    assert.equal(atExpiry.status, 404);
    assert.equal((atExpiry.json as { code: string }).code, 'EXPIRED');
  } finally {
    process.env.TEST_MODE = prevTestMode;
  }
});

test('4 & 8. Max views limit succeeds through Nth view and returns 404 on (N+1)th', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: 'Three view secret',
      max_views: 3,
    }),
  });
  assert.equal(created.status, 201);
  const { id } = created.json as { id: string };
  createdIds.push(id);

  const v1 = await apiRequest(`/api/pastes/${id}`);
  assert.equal(v1.status, 200);
  assert.equal((v1.json as { remaining_views: number }).remaining_views, 2);

  const v2 = await apiRequest(`/api/pastes/${id}`);
  assert.equal(v2.status, 200);
  assert.equal((v2.json as { remaining_views: number }).remaining_views, 1);

  const v3 = await apiRequest(`/api/pastes/${id}`);
  assert.equal(v3.status, 200);
  assert.equal((v3.json as { remaining_views: number }).remaining_views, 0);

  const v4 = await apiRequest(`/api/pastes/${id}`);
  assert.equal(v4.status, 404);
  assert.equal((v4.json as { code: string }).code, 'VIEW_LIMIT_EXHAUSTED');

  // Verify failed request did not increment view_count beyond max_views
  const rows = await db
    .select({ viewCount: pastes.viewCount })
    .from(pastes)
    .where(eq(pastes.id, id));
  assert.equal(rows[0]?.viewCount, 3);
});

test('Combined TTL and max_views expires on whichever limit is reached first', async () => {
  const prevTestMode = process.env.TEST_MODE;
  process.env.TEST_MODE = '1';
  try {
    const t0 = 1_800_100_000_000;
    const p1 = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-now-ms': String(t0),
      },
      body: JSON.stringify({
        content: 'TTL hits first',
        ttl_seconds: 30,
        max_views: 5,
      }),
    });
    assert.equal(p1.status, 201);
    const id1 = (p1.json as { id: string }).id;
    createdIds.push(id1);

    // 1 view before TTL -> 200
    assert.equal(
      (
        await apiRequest(`/api/pastes/${id1}`, {
          headers: { 'x-test-now-ms': String(t0 + 10_000) },
        })
      ).status,
      200
    );
    // Past TTL even with 4 views remaining -> 404 EXPIRED
    const expiredRes = await apiRequest(`/api/pastes/${id1}`, {
      headers: { 'x-test-now-ms': String(t0 + 35_000) },
    });
    assert.equal(expiredRes.status, 404);
    assert.equal((expiredRes.json as { code: string }).code, 'EXPIRED');

    // View limit hits first before TTL
    const p2 = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-now-ms': String(t0),
      },
      body: JSON.stringify({
        content: 'Views hit first',
        ttl_seconds: 3600,
        max_views: 1,
      }),
    });
    assert.equal(p2.status, 201);
    const id2 = (p2.json as { id: string }).id;
    createdIds.push(id2);

    assert.equal(
      (
        await apiRequest(`/api/pastes/${id2}`, {
          headers: { 'x-test-now-ms': String(t0 + 1_000) },
        })
      ).status,
      200
    );
    const exhaustedRes = await apiRequest(`/api/pastes/${id2}`, {
      headers: { 'x-test-now-ms': String(t0 + 2_000) },
    });
    assert.equal(exhaustedRes.status, 404);
    assert.equal(
      (exhaustedRes.json as { code: string }).code,
      'VIEW_LIMIT_EXHAUSTED'
    );
  } finally {
    process.env.TEST_MODE = prevTestMode;
  }
});

test('9-13. Validation rejects empty/missing content, invalid TTL, invalid max_views, and malformed JSON with HTTP 400', async () => {
  const invalidBodies = [
    JSON.stringify({}),
    JSON.stringify({ content: '' }),
    JSON.stringify({ content: '   \n\t ' }),
    JSON.stringify({ content: 'ok', ttl_seconds: 0 }),
    JSON.stringify({ content: 'ok', ttl_seconds: -10 }),
    JSON.stringify({ content: 'ok', ttl_seconds: 1.5 }),
    JSON.stringify({ content: 'ok', ttl_seconds: '60' }),
    JSON.stringify({ content: 'ok', max_views: 0 }),
    JSON.stringify({ content: 'ok', max_views: -3 }),
    JSON.stringify({ content: 'ok', max_views: 2.2 }),
    JSON.stringify({ content: 'ok', max_views: '3' }),
    '{"content": "broken json',
  ];

  for (const rawBody of invalidBodies) {
    const res = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: rawBody,
    });
    assert.equal(
      res.status,
      400,
      `Expected 400 for body ${rawBody}, got ${res.status}`
    );
  }
});

test('14-17. Preserves Unicode, emojis, multiline, special chars, and independent pastes', async () => {
  const specialContent =
    'Line 1: Hello 🌍🚀✨\n\tLine 2: <script>alert("xss")</script> & \'quotes\' "double"\nLine 3: 日本語 العربية Ελληνικά\nLine 4: SELECT * FROM pastes; -- ';

  const [pA, pB] = await Promise.all([
    apiRequest('/api/pastes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: specialContent, title: 'Special UTF-8' }),
    }),
    apiRequest('/api/pastes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Independent paste B' }),
    }),
  ]);

  assert.equal(pA.status, 201);
  assert.equal(pB.status, 201);

  const idA = (pA.json as { id: string }).id;
  const idB = (pB.json as { id: string }).id;
  createdIds.push(idA, idB);
  assert.notEqual(idA, idB);

  const getA = await apiRequest(`/api/pastes/${idA}`);
  const getB = await apiRequest(`/api/pastes/${idB}`);
  assert.equal(getA.status, 200);
  assert.equal(getB.status, 200);
  assert.equal((getA.json as { content: string }).content, specialContent);
  assert.equal(
    (getB.json as { content: string }).content,
    'Independent paste B'
  );
});

test('18 & 19. Concurrency: 15 parallel requests against max_views=3 allow EXACTLY 3 successes', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: 'Concurrency stress payload',
      max_views: 3,
    }),
  });
  assert.equal(created.status, 201);
  const { id } = created.json as { id: string };
  createdIds.push(id);

  const responses = await Promise.all(
    Array.from({ length: 15 }, () => apiRequest(`/api/pastes/${id}`))
  );

  const successes = responses.filter((r) => r.status === 200);
  const notFounds = responses.filter((r) => r.status === 404);

  assert.equal(successes.length, 3, `Expected 3 successes, got ${successes.length}`);
  assert.equal(notFounds.length, 12, `Expected 12 404s, got ${notFounds.length}`);

  const remainingValues = successes
    .map((r) => (r.json as { remaining_views: number }).remaining_views)
    .sort((a, b) => a - b);
  assert.deepEqual(remainingValues, [0, 1, 2]);

  const rows = await db
    .select({ viewCount: pastes.viewCount })
    .from(pastes)
    .where(eq(pastes.id, id));
  assert.equal(rows[0]?.viewCount, 3);
});

test('Production clock security: x-test-now-ms is ignored when TEST_MODE is not "1"', async () => {
  const prevTestMode = process.env.TEST_MODE;
  process.env.TEST_MODE = '0';
  try {
    const created = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'Should ignore test clock header in prod',
        ttl_seconds: 3600,
      }),
    });
    assert.equal(created.status, 201);
    const { id } = created.json as { id: string };
    createdIds.push(id);

    // Attempt to forge timestamp 10 years into the future
    const forgedFuture = Date.now() + 10 * 365 * 86400 * 1000;
    const res = await apiRequest(`/api/pastes/${id}`, {
      headers: { 'x-test-now-ms': String(forgedFuture) },
    });
    assert.equal(res.status, 200);
  } finally {
    process.env.TEST_MODE = prevTestMode;
  }
});

test('Authenticated management routes reject unauthenticated calls with 401', async () => {
  const listRes = await apiRequest('/api/my-pastes');
  assert.equal(listRes.status, 401);

  const delRes = await apiRequest('/api/pastes/some-id-12345678', {
    method: 'DELETE',
  });
  assert.equal(delRes.status, 401);
});

test('Burn-after-reading (max_views=1) under 10 concurrent requests allows EXACTLY 1 view', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: 'One-time secret token',
      max_views: 1,
    }),
  });
  assert.equal(created.status, 201);
  const { id } = created.json as { id: string };
  createdIds.push(id);

  const results = await Promise.all(
    Array.from({ length: 10 }, () => apiRequest(`/api/pastes/${id}`))
  );

  const okList = results.filter((r) => r.status === 200);
  const missingList = results.filter((r) => r.status === 404);

  assert.equal(okList.length, 1);
  assert.equal(missingList.length, 9);
  assert.equal((okList[0]?.json as { remaining_views: number }).remaining_views, 0);
  assert.equal(okList[0]?.headers.get('etag'), null);
});

test('Real-time 1-second TTL expiration without TEST_MODE override', async () => {
  const prevTestMode = process.env.TEST_MODE;
  process.env.TEST_MODE = '0';
  try {
    const created = await apiRequest('/api/pastes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: 'Short-lived real-time paste',
        ttl_seconds: 1,
      }),
    });
    assert.equal(created.status, 201);
    const { id } = created.json as { id: string };
    createdIds.push(id);

    await new Promise((resolve) => setTimeout(resolve, 1150));

    const afterExpiry = await apiRequest(`/api/pastes/${id}`);
    assert.equal(afterExpiry.status, 404);
    assert.equal((afterExpiry.json as { code: string }).code, 'EXPIRED');
  } finally {
    process.env.TEST_MODE = prevTestMode;
  }
});

test('Enforces 256 KiB UTF-8 content limit (400) and 320 KiB body limit (413)', async () => {
  const over256KiB = 'x'.repeat(262_145);
  const res400 = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: over256KiB }),
  });
  assert.equal(res400.status, 400);

  const over320KiB = 'y'.repeat(340_000);
  const res413 = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: over320KiB }),
  });
  assert.equal(res413.status, 413);
});

test('Data persists across independent server instances backed by PostgreSQL', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: 'Survives server restart',
      max_views: 2,
    }),
  });
  assert.equal(created.status, 201);
  const { id } = created.json as { id: string };
  createdIds.push(id);

  // Spin up a brand new Express app instance simulating a restart
  const secondApp = createApiApp();
  let secondServer: Server | null = null;
  try {
    const secondUrl = await new Promise<string>((resolve) => {
      secondServer = secondApp.listen(0, '127.0.0.1', () => {
        const addr = secondServer!.address() as AddressInfo;
        resolve(`http://127.0.0.1:${addr.port}`);
      });
    });

    const fetched = await fetch(`${secondUrl}/api/pastes/${id}`);
    assert.equal(fetched.status, 200);
    const body = (await fetched.json()) as {
      content: string;
      remaining_views: number;
    };
    assert.equal(body.content, 'Survives server restart');
    assert.equal(body.remaining_views, 1);
  } finally {
    if (secondServer) {
      await new Promise<void>((resolve, reject) => {
        secondServer!.close((err) => (err ? reject(err) : resolve()));
      });
    }
  }
});

test('Rejects forged X-Forwarded-Proto/Host schemes and prevents conditional 304 responses', async () => {
  const created = await apiRequest('/api/pastes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-Proto': 'javascript',
      'X-Forwarded-Host': 'evil.com/steal?x=',
    },
    body: JSON.stringify({ content: 'Safe URL test', max_views: 2 }),
  });

  assert.equal(created.status, 201);
  const body = created.json as { id: string; url: string };
  createdIds.push(body.id);

  assert.match(body.url, /^https?:\/\/127\.0\.0\.1:\d+\/paste\/[A-Za-z0-9_-]+$/);
  assert.ok(!body.url.startsWith('javascript:'));
  assert.ok(!body.url.includes('evil.com'));

  // Verify If-None-Match never triggers 304 Not Modified
  const res = await apiRequest(`/api/pastes/${body.id}`, {
    headers: { 'If-None-Match': '*' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('etag'), null);
});
