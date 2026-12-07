import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WrapText } from 'lucide-react';
import { ApiClientError, fetchPasteApi } from '../lib/api-client.ts';
import {
  formatByteSize,
  formatRelativeExpiry,
  formatRemainingViews,
  formatTimestamp,
} from '../lib/format.ts';
import type { RetrievePasteResponse } from '../types/paste.ts';
import { CopyLinkButton } from './CopyLinkButton.tsx';
import { ErrorState, type ErrorStateKind } from './ErrorState.tsx';
import { LoadingState } from './LoadingState.tsx';

const utf8Encoder = new TextEncoder();

interface PasteViewerProps {
  pasteId: string;
  onCreateNew: () => void;
}

function mapErrorCodeToKind(error: unknown): {
  kind: ErrorStateKind;
  message?: string;
} {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case 'EXPIRED':
        return { kind: 'EXPIRED', message: error.message };
      case 'VIEW_LIMIT_EXHAUSTED':
        return { kind: 'VIEW_LIMIT_EXHAUSTED', message: error.message };
      case 'DELETED':
        return { kind: 'DELETED', message: error.message };
      case 'NOT_FOUND':
        return { kind: 'NOT_FOUND', message: error.message };
      case 'NETWORK_ERROR':
        return { kind: 'NETWORK_ERROR', message: error.message };
      default:
        return error.status === 404
          ? { kind: 'NOT_FOUND', message: error.message }
          : { kind: 'SERVER_ERROR', message: error.message };
    }
  }
  return { kind: 'SERVER_ERROR' };
}

export function PasteViewer({ pasteId, onCreateNew }: PasteViewerProps) {
  const [paste, setPaste] = useState<RetrievePasteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    kind: ErrorStateKind;
    message?: string;
  } | null>(null);
  const [wrapLines, setWrapLines] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

  // One stable visit key per mount + retry ensures StrictMode double-effects never increment view_count twice.
  const visitKeyRef = useRef<string>('');
  if (!visitKeyRef.current || !visitKeyRef.current.startsWith(`${pasteId}:${retryCounter}:`)) {
    visitKeyRef.current = `${pasteId}:${retryCounter}:${Math.random().toString(36).slice(2)}`;
  }

  const loadPaste = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const data = await fetchPasteApi(pasteId, visitKeyRef.current);
      setPaste(data);
    } catch (error) {
      setPaste(null);
      setErrorState(mapErrorCodeToKind(error));
    } finally {
      setLoading(false);
    }
  }, [pasteId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorState(null);

    fetchPasteApi(pasteId, visitKeyRef.current)
      .then((data) => {
        if (active) {
          setPaste(data);
          setLoading(false);
        }
      })
      .catch((error) => {
        if (active) {
          setPaste(null);
          setErrorState(mapErrorCodeToKind(error));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [pasteId, retryCounter]);

  const lines = useMemo(() => {
    if (!paste) return [];
    return paste.content.split('\n');
  }, [paste]);

  const byteSize = useMemo(() => {
    if (!paste) return 0;
    return utf8Encoder.encode(paste.content).byteLength;
  }, [paste]);

  if (loading) {
    return <LoadingState label="Retrieving paste..." />;
  }

  if (errorState || !paste) {
    return (
      <ErrorState
        kind={errorState?.kind ?? 'NOT_FOUND'}
        message={errorState?.message}
        onCreateNew={onCreateNew}
        onRetry={() => {
          setRetryCounter((prev) => prev + 1);
          void loadPaste();
        }}
      />
    );
  }

  const shareableUrl = `${window.location.origin}/paste/${encodeURIComponent(
    paste.id
  )}`;

  const isLastView = paste.remaining_views === 0;

  return (
    <article
      aria-labelledby="paste-viewer-title"
      className="rounded-xl border border-white/[0.09] bg-[#12141A]"
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-white/[0.07] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h1
            id="paste-viewer-title"
            className="truncate text-lg font-semibold text-[#F5F7FA] sm:text-xl"
          >
            {paste.title || 'Untitled paste'}
          </h1>

          {/* Clean unboxed metadata strip with typographic separators */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9AA1B2] tabular-nums">
            <span className="font-mono text-[#CBD0DC]">{paste.id}</span>
            <span aria-hidden="true">·</span>
            <span>{paste.language}</span>
            <span aria-hidden="true">·</span>
            <span>Created {formatTimestamp(paste.created_at)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {lines.length.toLocaleString()} {lines.length === 1 ? 'line' : 'lines'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatByteSize(byteSize)}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
            <span
              className={
                paste.expires_at ? 'text-amber-300' : 'text-[#8C93A4]'
              }
            >
              {paste.expires_at
                ? `${formatRelativeExpiry(paste.expires_at)} (${formatTimestamp(
                    paste.expires_at
                  )})`
                : 'Never expires'}
            </span>
            <span aria-hidden="true" className="text-[#5F6677]">
              ·
            </span>
            <span
              className={
                isLastView
                  ? 'text-rose-300 font-medium'
                  : paste.remaining_views !== null
                    ? 'text-indigo-300'
                    : 'text-[#8C93A4]'
              }
            >
              {formatRemainingViews(paste.remaining_views)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            aria-pressed={wrapLines}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              wrapLines
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                : 'border-white/[0.1] bg-white/[0.04] text-[#CBD0DC] hover:bg-white/[0.08]'
            }`}
          >
            <WrapText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Wrap</span>
          </button>

          <CopyLinkButton
            value={paste.content}
            label="Copy Content"
            copiedLabel="Copied"
            variant="secondary"
            ariaLabel="Copy paste content"
          />

          <CopyLinkButton
            value={shareableUrl}
            label="Copy Link"
            copiedLabel="Copied"
            variant="primary"
            ariaLabel="Copy shareable paste link"
          />
        </div>
      </div>

      {/* Final view notice */}
      {isLastView && (
        <div
          role="status"
          className="border-b border-rose-500/20 bg-rose-500/[0.07] px-5 py-2.5 text-xs text-rose-200 sm:px-6"
        >
          This paste has reached its maximum view limit. Copy the content now before leaving this page.
        </div>
      )}

      {/* Safe Monospace Content Viewer (strictly React text nodes, zero HTML execution) */}
      <div className="overflow-x-auto bg-[#0B0C10] rounded-b-xl">
        <div className="flex min-w-full font-mono text-sm leading-6">
          {/* Line numbers gutter */}
          <div
            aria-hidden="true"
            className="select-none border-r border-white/[0.06] bg-[#0E1016] px-3.5 py-4 text-right text-xs leading-6 text-[#565D6F] tabular-nums"
          >
            {lines.map((_line, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>

          {/* Escaped plain-text content */}
          <pre
            data-testid="paste-content-view"
            className={`m-0 flex-1 p-4 text-[#ECEFF4] ${
              wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
          >
            <code>{paste.content}</code>
          </pre>
        </div>
      </div>
    </article>
  );
}
