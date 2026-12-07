interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = 'Loading paste...' }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="rounded-xl border border-white/[0.08] bg-[#12141A] p-6"
    >
      <div className="flex flex-col gap-4 border-b border-white/[0.06] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-6 w-56 animate-pulse rounded bg-white/[0.07]" />
          <div className="h-4 w-72 animate-pulse rounded bg-white/[0.05]" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 animate-pulse rounded-lg bg-white/[0.06]" />
          <div className="h-9 w-24 animate-pulse rounded-lg bg-white/[0.06]" />
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="h-4 w-11/12 animate-pulse rounded bg-white/[0.05]" />
        <div className="h-4 w-9/12 animate-pulse rounded bg-white/[0.05]" />
        <div className="h-4 w-10/12 animate-pulse rounded bg-white/[0.05]" />
        <div className="h-4 w-7/12 animate-pulse rounded bg-white/[0.05]" />
        <div className="h-4 w-8/12 animate-pulse rounded bg-white/[0.05]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
