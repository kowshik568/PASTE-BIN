interface ApiDocsViewProps {
  onCreateNew: () => void;
}

export function ApiDocsView({ onCreateNew }: ApiDocsViewProps) {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com';

  return (
    <section aria-labelledby="api-docs-heading" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            id="api-docs-heading"
            className="text-2xl font-semibold tracking-tight text-[#F5F7FA] sm:text-3xl"
          >
            API Reference
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#9AA1B2]">
            REST endpoints for anonymous paste creation, concurrency-safe retrieval, and health monitoring. All API responses set strict no-store cache headers.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 whitespace-nowrap cursor-pointer"
        >
          Back to Editor
        </button>
      </div>

      <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-[#12141A]">
        {/* Health endpoint */}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs font-semibold text-emerald-400">
              GET
            </span>
            <code className="font-mono text-sm text-[#F5F7FA]">/api/healthz</code>
          </div>
          <p className="mt-2 text-sm text-[#9AA1B2]">
            Verifies application readiness and PostgreSQL connectivity. Returns HTTP 200 when healthy or HTTP 503 when unavailable.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#0B0C10] p-4 font-mono text-xs leading-6 text-[#D5D9E3]">
            <code>{`{ "ok": true }`}</code>
          </pre>
        </div>

        {/* Create paste */}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs font-semibold text-indigo-400">
              POST
            </span>
            <code className="font-mono text-sm text-[#F5F7FA]">/api/pastes</code>
          </div>
          <p className="mt-2 text-sm text-[#9AA1B2]">
            Creates a new paste with optional time-to-live (<code>ttl_seconds</code>) and maximum view limit (<code>max_views</code>). Maximum content size is 256 KiB UTF-8. Returns HTTP 201 on success or HTTP 400 on invalid input.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#0B0C10] p-4 font-mono text-xs leading-6 text-[#D5D9E3]">
            <code>{`curl -X POST ${origin}/api/pastes \\
  -H "Content-Type: application/json" \\
  -d '{
    "content": "Hello from Pastebin Lite",
    "ttl_seconds": 3600,
    "max_views": 5
  }'`}</code>
          </pre>
        </div>

        {/* Retrieve paste */}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs font-semibold text-emerald-400">
              GET
            </span>
            <code className="font-mono text-sm text-[#F5F7FA]">/api/pastes/:id</code>
          </div>
          <p className="mt-2 text-sm text-[#9AA1B2]">
            Atomically validates expiration and view limits, increments the view counter once in PostgreSQL, and returns HTTP 200 with content and metadata. Returns HTTP 404 when missing, expired, deleted, or exhausted.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#0B0C10] p-4 font-mono text-xs leading-6 text-[#D5D9E3]">
            <code>{`{
  "id": "unique-paste-id",
  "content": "Hello from Pastebin Lite",
  "remaining_views": 4,
  "expires_at": "2026-12-06T18:45:00.000Z"
}`}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
