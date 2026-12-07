import { useCallback, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Plus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { ApiClientError, createPasteApi } from '../lib/api-client.ts';
import {
  countLines,
  formatByteSize,
  formatTimestamp,
} from '../lib/format.ts';
import {
  ALLOWED_LANGUAGES,
  type CreatePasteRequest,
  type CreatePasteResponse,
  type PasteLanguage,
} from '../types/paste.ts';
import { CopyLinkButton } from './CopyLinkButton.tsx';
import {
  ExpirationSettings,
  resolveMaxViews,
  resolveTtlSeconds,
  type ExpirationFormState,
} from './ExpirationSettings.tsx';

const MAX_CONTENT_BYTES = 262_144;
const utf8Encoder = new TextEncoder();

const LANGUAGE_LABELS: Record<PasteLanguage, string> = {
  plaintext: 'Plain Text',
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  python: 'Python',
  json: 'JSON',
  sql: 'SQL',
  markdown: 'Markdown',
  bash: 'Bash / Shell',
  html: 'HTML',
  css: 'CSS',
  yaml: 'YAML',
  go: 'Go',
  rust: 'Rust',
};

interface PasteEditorProps {
  onOpenPaste: (id: string) => void;
}

export function PasteEditor({ onOpenPaste }: PasteEditorProps) {
  const { getIdToken } = useAuth();

  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<PasteLanguage>('plaintext');
  const [content, setContent] = useState('');
  const [expiration, setExpiration] = useState<ExpirationFormState>({
    ttlPreset: 'never',
    customValue: '30',
    customUnit: 'minutes',
    maxViews: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
  const [ttlError, setTtlError] = useState<string | null>(null);
  const [maxViewsError, setMaxViewsError] = useState<string | null>(null);
  const [createdPaste, setCreatedPaste] = useState<CreatePasteResponse | null>(
    null
  );

  const metrics = useMemo(() => {
    const bytes = utf8Encoder.encode(content).byteLength;
    const chars = content.length;
    const lines = countLines(content);
    const overLimit = bytes > MAX_CONTENT_BYTES;
    return { bytes, chars, lines, overLimit };
  }, [content]);

  const handleReset = useCallback(() => {
    setCreatedPaste(null);
    setTitle('');
    setLanguage('plaintext');
    setContent('');
    setExpiration({
      ttlPreset: 'never',
      customValue: '30',
      customUnit: 'minutes',
      maxViews: '',
    });
    setFormError(null);
    setContentError(null);
    setTtlError(null);
    setMaxViewsError(null);
  }, []);

  const submitForm = useCallback(async () => {
    setFormError(null);
    setContentError(null);
    setTtlError(null);
    setMaxViewsError(null);

    let hasClientError = false;

    if (!content || content.trim().length === 0) {
      setContentError('Paste content is required and cannot be empty.');
      hasClientError = true;
    } else if (metrics.overLimit) {
      setContentError(
        `Paste exceeds the ${formatByteSize(MAX_CONTENT_BYTES)} size limit.`
      );
      hasClientError = true;
    }

    const ttlResult = resolveTtlSeconds(expiration);
    if (ttlResult.error) {
      setTtlError(ttlResult.error);
      hasClientError = true;
    }

    const maxViewsResult = resolveMaxViews(expiration.maxViews);
    if (maxViewsResult.error) {
      setMaxViewsError(maxViewsResult.error);
      hasClientError = true;
    }

    if (hasClientError) {
      return;
    }

    const payload: CreatePasteRequest = {
      content,
      language,
    };

    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 0) {
      payload.title = trimmedTitle;
    }
    if (ttlResult.seconds !== undefined) {
      payload.ttl_seconds = ttlResult.seconds;
    }
    if (maxViewsResult.maxViews !== undefined) {
      payload.max_views = maxViewsResult.maxViews;
    }

    setSubmitting(true);
    try {
      const token = await getIdToken();
      const created = await createPasteApi(payload, token);
      setCreatedPaste(created);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setFormError(error.message);
        if (error.details?.content?.[0]) {
          setContentError(error.details.content[0]);
        }
        if (error.details?.ttl_seconds?.[0]) {
          setTtlError(error.details.ttl_seconds[0]);
        }
        if (error.details?.max_views?.[0]) {
          setMaxViewsError(error.details.max_views[0]);
        }
      } else {
        setFormError('An unexpected error occurred while creating the paste.');
      }
    } finally {
      setSubmitting(false);
    }
  }, [content, expiration, getIdToken, language, metrics.overLimit, title]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitForm();
  };

  const handleTextareaKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!submitting) {
        void submitForm();
      }
    }
  };

  if (createdPaste) {
    const shareUrl = `${window.location.origin}/paste/${encodeURIComponent(
      createdPaste.id
    )}`;

    return (
      <section
        aria-labelledby="paste-created-heading"
        className="rounded-xl border border-white/[0.09] bg-[#12141A] p-6 sm:p-8"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <h2
              id="paste-created-heading"
              className="text-lg font-semibold text-[#F5F7FA]"
            >
              Paste created
            </h2>
            <p className="mt-1 text-sm text-[#9AA1B2]">
              Share the link below. Opening it will count toward the view limit if configured.
            </p>
          </div>
        </div>

        <div className="mt-6">
          <label
            htmlFor="shareable-paste-url"
            className="mb-2 block text-xs font-medium text-[#9AA1B2]"
          >
            Shareable URL
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="shareable-paste-url"
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2.5 font-mono text-sm text-[#F5F7FA] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <CopyLinkButton
              value={shareUrl}
              label="Copy Link"
              copiedLabel="Copied"
              variant="primary"
            />
          </div>
        </div>

        {/* Clean unboxed metadata strip */}
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/[0.06] pt-4 text-xs text-[#9AA1B2] tabular-nums">
          <span>
            ID: <span className="font-mono text-[#E6E8EE]">{createdPaste.id}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {createdPaste.expires_at
              ? `Expires ${formatTimestamp(createdPaste.expires_at)}`
              : 'Never expires'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {createdPaste.max_views !== null
              ? `Max ${createdPaste.max_views} ${
                  createdPaste.max_views === 1 ? 'view' : 'views'
                }`
              : 'Unlimited views'}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenPaste(createdPaste.id)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-sm font-medium text-[#F5F7FA] transition-colors hover:bg-white/[0.09] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span>Open Paste</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-[#9AA1B2] transition-colors hover:bg-white/[0.04] hover:text-white whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Another</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-white/[0.09] bg-[#12141A] p-5 sm:p-6"
    >
      {formError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {/* Optional Title & Language Toolbar */}
      <div className="grid grid-cols-1 gap-3 pb-4 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label
            htmlFor="paste-title"
            className="mb-1.5 block text-xs font-medium text-[#9AA1B2]"
          >
            Title (optional)
          </label>
          <input
            id="paste-title"
            type="text"
            maxLength={120}
            disabled={submitting}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Production nginx config or error stack trace"
            className="w-full rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2 text-sm text-[#F5F7FA] placeholder-[#5F6677] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
          />
        </div>
        <div className="sm:col-span-4">
          <label
            htmlFor="paste-language"
            className="mb-1.5 block text-xs font-medium text-[#9AA1B2]"
          >
            Format
          </label>
          <select
            id="paste-language"
            disabled={submitting}
            value={language}
            onChange={(e) => setLanguage(e.target.value as PasteLanguage)}
            className="w-full rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2 text-sm text-[#E6E8EE] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
          >
            {ALLOWED_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Monospace Editor */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-4">
          <label
            htmlFor="paste-content"
            className="text-sm font-medium text-[#D5D9E3]"
          >
            Content
          </label>
          <span className="text-xs text-[#7E8596] hidden sm:inline">
            Press Ctrl+Enter to create
          </span>
        </div>
        <textarea
          id="paste-content"
          name="content"
          rows={9}
          required
          disabled={submitting}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (contentError) {
              setContentError(null);
            }
          }}
          onKeyDown={handleTextareaKeyDown}
          spellCheck={false}
          placeholder="Paste your code, logs, JSON payload, or plain text here..."
          aria-invalid={contentError ? true : undefined}
          aria-describedby={contentError ? 'paste-content-error' : 'paste-content-metrics'}
          className={`block min-h-[200px] w-full resize-y rounded-lg border bg-[#0B0C10] p-4 font-mono text-sm leading-6 text-[#F1F3F7] placeholder-[#525866] focus:outline-none focus:ring-2 disabled:opacity-50 ${
            contentError || metrics.overLimit
              ? 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/30'
              : 'border-white/[0.1] focus:border-indigo-500 focus:ring-indigo-500/30'
          }`}
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            {contentError && (
              <p id="paste-content-error" role="alert" className="text-rose-400">
                {contentError}
              </p>
            )}
          </div>
          <div
            id="paste-content-metrics"
            className={`flex items-center gap-2 font-mono tabular-nums ${
              metrics.overLimit ? 'text-rose-400' : 'text-[#7E8596]'
            }`}
          >
            <span>{metrics.chars.toLocaleString()} chars</span>
            <span aria-hidden="true">·</span>
            <span>
              {metrics.lines.toLocaleString()} {metrics.lines === 1 ? 'line' : 'lines'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {formatByteSize(metrics.bytes)} / {formatByteSize(MAX_CONTENT_BYTES)}
            </span>
          </div>
        </div>
      </div>

      {/* Expiration & View Limit Controls */}
      <div className="mt-4 border-t border-white/[0.06]">
        <ExpirationSettings
          value={expiration}
          onChange={(next) => {
            setExpiration(next);
            if (ttlError) setTtlError(null);
            if (maxViewsError) setMaxViewsError(null);
          }}
          ttlError={ttlError}
          maxViewsError={maxViewsError}
          disabled={submitting}
        />
      </div>

      {/* Primary Action Row */}
      <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center">
        <p className="text-xs text-[#7E8596]">
          Stored as plain text. No account required to create or share.
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#12141A]"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? 'Creating Paste...' : 'Create Paste'}</span>
        </button>
      </div>
    </form>
  );
}
