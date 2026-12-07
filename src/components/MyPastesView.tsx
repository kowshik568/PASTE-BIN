import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  ApiClientError,
  deletePasteApi,
  fetchMyPastesApi,
} from '../lib/api-client.ts';
import { formatRemainingViews, formatTimestamp } from '../lib/format.ts';
import type { UserPasteSummary } from '../types/paste.ts';
import { CopyLinkButton } from './CopyLinkButton.tsx';
import { LoadingState } from './LoadingState.tsx';

interface MyPastesViewProps {
  onOpenPaste: (id: string) => void;
  onCreateNew: () => void;
}

export function MyPastesView({ onOpenPaste, onCreateNew }: MyPastesViewProps) {
  const { user, getIdToken, signInWithGoogle } = useAuth();
  const [pastes, setPastes] = useState<UserPasteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPastes = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Unable to verify session. Please sign in again.');
        return;
      }
      const items = await fetchMyPastesApi(token);
      setPastes(items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to load your pastes.'
      );
    } finally {
      setLoading(false);
    }
  }, [getIdToken, user]);

  useEffect(() => {
    void loadPastes();
  }, [loadPastes]);

  const handleDelete = async (id: string) => {
    const token = await getIdToken();
    if (!token) return;
    setDeletingId(id);
    try {
      await deletePasteApi(id, token);
      setPastes((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not delete paste.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-xl rounded-xl border border-white/[0.08] bg-[#12141A] px-6 py-12 text-center">
        <h1 className="text-xl font-semibold text-[#F5F7FA]">My Pastes</h1>
        <p className="mt-2 text-sm text-[#9AA1B2]">
          Sign in with Google to keep track of pastes you create and revoke them at any time.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 cursor-pointer"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-[#E6E8EE] hover:bg-white/[0.08] cursor-pointer"
          >
            Continue anonymously
          </button>
        </div>
      </section>
    );
  }

  if (loading) {
    return <LoadingState label="Loading your pastes..." />;
  }

  return (
    <section aria-labelledby="my-pastes-heading">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="my-pastes-heading"
            className="text-2xl font-semibold tracking-tight text-[#F5F7FA]"
          >
            My Pastes
          </h1>
          <p className="mt-1 text-sm text-[#9AA1B2]">
            Signed in as {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 whitespace-nowrap cursor-pointer"
        >
          New Paste
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {pastes.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#12141A] px-6 py-12 text-center">
          <h2 className="text-base font-medium text-[#F5F7FA]">No saved pastes yet</h2>
          <p className="mt-1.5 text-sm text-[#9AA1B2]">
            Pastes created while signed in appear here so you can copy links or revoke access.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 cursor-pointer"
          >
            Create your first paste
          </button>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12141A]">
          {pastes.map((item) => {
            const shareUrl = `${window.location.origin}/paste/${encodeURIComponent(
              item.id
            )}`;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-sm font-semibold text-[#F5F7FA]">
                      {item.title || 'Untitled paste'}
                    </h2>
                    <span
                      className={`text-xs font-medium ${
                        item.status === 'active'
                          ? 'text-emerald-400'
                          : item.status === 'expired'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {item.status === 'active'
                        ? 'Active'
                        : item.status === 'expired'
                          ? 'Expired'
                          : 'View limit reached'}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-[#8C93A4]">
                    {item.preview}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#7E8596] tabular-nums">
                    <span className="font-mono">{item.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimestamp(item.created_at)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRemainingViews(item.remaining_views)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <CopyLinkButton
                    value={shareUrl}
                    label="Copy"
                    copiedLabel="Copied"
                    ariaLabel={`Copy link for ${item.title || item.id}`}
                  />
                  <button
                    type="button"
                    onClick={() => onOpenPaste(item.id)}
                    aria-label={`Open paste ${item.title || item.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#E6E8EE] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete paste ${item.title || item.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{deletingId === item.id ? 'Deleting...' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
