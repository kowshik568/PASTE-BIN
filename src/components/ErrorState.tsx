import {
  AlertTriangle,
  Clock,
  EyeOff,
  FileQuestion,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';

export type ErrorStateKind =
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'VIEW_LIMIT_EXHAUSTED'
  | 'DELETED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

interface ErrorStateProps {
  kind: ErrorStateKind;
  message?: string;
  onCreateNew: () => void;
  onRetry?: () => void;
}

const ERROR_CONFIG: Record<
  ErrorStateKind,
  {
    title: string;
    description: string;
    Icon: typeof FileQuestion;
    tone: string;
  }
> = {
  NOT_FOUND: {
    title: 'Paste not found',
    description:
      'No paste exists at this link. Check that the URL is complete or create a new paste.',
    Icon: FileQuestion,
    tone: 'text-[#9AA1B2]',
  },
  EXPIRED: {
    title: 'Paste expired',
    description:
      'This paste has passed its time-to-live deadline and is no longer accessible.',
    Icon: Clock,
    tone: 'text-amber-400',
  },
  VIEW_LIMIT_EXHAUSTED: {
    title: 'View limit exhausted',
    description:
      'This paste has reached the maximum number of permitted views and can no longer be opened.',
    Icon: EyeOff,
    tone: 'text-rose-400',
  },
  DELETED: {
    title: 'Paste deleted',
    description:
      'This paste was removed by its author and is no longer available.',
    Icon: Trash2,
    tone: 'text-[#9AA1B2]',
  },
  NETWORK_ERROR: {
    title: 'Connection error',
    description:
      'Could not reach the server. Check your internet connection and try again.',
    Icon: WifiOff,
    tone: 'text-amber-400',
  },
  SERVER_ERROR: {
    title: 'Unable to load paste',
    description:
      'A temporary server error prevented loading this paste. Please try again in a moment.',
    Icon: AlertTriangle,
    tone: 'text-rose-400',
  },
};

export function ErrorState({
  kind,
  message,
  onCreateNew,
  onRetry,
}: ErrorStateProps) {
  const config = ERROR_CONFIG[kind] ?? ERROR_CONFIG.NOT_FOUND;
  const Icon = config.Icon;

  return (
    <section
      role="alert"
      aria-labelledby="error-state-title"
      className="mx-auto max-w-xl rounded-xl border border-white/[0.08] bg-[#12141A] px-6 py-12 text-center sm:px-10"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0B0C10]">
        <Icon className={`h-5 w-5 ${config.tone}`} aria-hidden="true" />
      </div>

      <h1
        id="error-state-title"
        className="mt-5 text-xl font-semibold text-[#F5F7FA]"
      >
        {config.title}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#9AA1B2]">
        {message || config.description}
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onCreateNew}
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          Create a new paste
        </button>

        {onRetry && (kind === 'NETWORK_ERROR' || kind === 'SERVER_ERROR') && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-[#E6E8EE] transition-colors hover:bg-white/[0.08] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>
        )}
      </div>
    </section>
  );
}
