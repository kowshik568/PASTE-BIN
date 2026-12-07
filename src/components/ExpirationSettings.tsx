import {
  DURATION_UNIT_MULTIPLIERS,
  TTL_PRESETS,
  type CustomDurationUnit,
} from '../lib/format.ts';

export interface ExpirationFormState {
  ttlPreset: string;
  customValue: string;
  customUnit: CustomDurationUnit;
  maxViews: string;
}

interface ExpirationSettingsProps {
  value: ExpirationFormState;
  onChange: (next: ExpirationFormState) => void;
  ttlError?: string | null;
  maxViewsError?: string | null;
  disabled?: boolean;
}

export function resolveTtlSeconds(state: ExpirationFormState): {
  seconds?: number;
  error?: string;
} {
  if (state.ttlPreset === 'never') {
    return { seconds: undefined };
  }

  if (state.ttlPreset !== 'custom') {
    const preset = TTL_PRESETS.find((item) => item.id === state.ttlPreset);
    return { seconds: preset?.seconds ?? undefined };
  }

  const trimmed = state.customValue.trim();
  if (!trimmed) {
    return { error: 'Enter a custom duration value.' };
  }

  if (!/^\d+$/.test(trimmed)) {
    return { error: 'Custom duration must be a positive whole number.' };
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { error: 'Custom duration must be at least 1.' };
  }

  const totalSeconds = parsed * DURATION_UNIT_MULTIPLIERS[state.customUnit];
  if (totalSeconds > 31_536_000) {
    return { error: 'Maximum allowed expiration is 365 days.' };
  }

  return { seconds: totalSeconds };
}

export function resolveMaxViews(rawMaxViews: string): {
  maxViews?: number;
  error?: string;
} {
  const trimmed = rawMaxViews.trim();
  if (!trimmed) {
    return { maxViews: undefined };
  }

  if (!/^\d+$/.test(trimmed)) {
    return { error: 'Maximum views must be a positive whole number.' };
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { error: 'Maximum views must be at least 1.' };
  }

  if (parsed > 1_000_000) {
    return { error: 'Maximum views cannot exceed 1,000,000.' };
  }

  return { maxViews: parsed };
}

export function ExpirationSettings({
  value,
  onChange,
  ttlError,
  maxViewsError,
  disabled = false,
}: ExpirationSettingsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 pt-5 md:grid-cols-12">
      {/* TTL Selection */}
      <div className="md:col-span-8">
        <fieldset disabled={disabled}>
          <legend className="mb-2.5 text-sm font-medium text-[#D5D9E3]">
            Time to live
          </legend>
          <div
            role="radiogroup"
            aria-label="Time to live presets"
            className="flex flex-wrap gap-1.5 rounded-lg border border-white/[0.08] bg-[#0B0C10] p-1"
          >
            {TTL_PRESETS.map((preset) => {
              const active = value.ttlPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onChange({
                      ...value,
                      ttlPreset: preset.id,
                    })
                  }
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-[#9AA1B2] hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {value.ttlPreset === 'custom' && (
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <label htmlFor="custom-ttl-value" className="sr-only">
                Custom duration value
              </label>
              <input
                id="custom-ttl-value"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={value.customValue}
                onChange={(e) =>
                  onChange({
                    ...value,
                    customValue: e.target.value,
                  })
                }
                placeholder="e.g. 30"
                className="w-28 rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3 py-2 font-mono text-sm text-[#F5F7FA] placeholder-[#5F6677] tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <label htmlFor="custom-ttl-unit" className="sr-only">
                Custom duration unit
              </label>
              <select
                id="custom-ttl-unit"
                value={value.customUnit}
                onChange={(e) =>
                  onChange({
                    ...value,
                    customUnit: e.target.value as CustomDurationUnit,
                  })
                }
                className="rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3 py-2 text-sm text-[#E6E8EE] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                <option value="seconds">Seconds</option>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
                <option value="days">Days</option>
              </select>
            </div>
          )}

          {ttlError ? (
            <p role="alert" className="mt-2 text-xs text-rose-400">
              {ttlError}
            </p>
          ) : (
            <p className="mt-2 text-xs text-[#7E8596]">
              Leave as Never for a permanent paste, or combine with a view limit.
            </p>
          )}
        </fieldset>
      </div>

      {/* Max Views Input */}
      <div className="md:col-span-4">
        <label
          htmlFor="max-views-input"
          className="mb-2.5 block text-sm font-medium text-[#D5D9E3]"
        >
          Maximum views
        </label>
        <input
          id="max-views-input"
          type="number"
          inputMode="numeric"
          min={1}
          max={1000000}
          step={1}
          disabled={disabled}
          value={value.maxViews}
          onChange={(e) =>
            onChange({
              ...value,
              maxViews: e.target.value,
            })
          }
          placeholder="Unlimited"
          aria-invalid={maxViewsError ? true : undefined}
          aria-describedby={maxViewsError ? 'max-views-error' : 'max-views-hint'}
          className="w-full rounded-lg border border-white/[0.1] bg-[#0B0C10] px-3.5 py-2 font-mono text-sm text-[#F5F7FA] placeholder-[#5F6677] tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
        />
        {maxViewsError ? (
          <p id="max-views-error" role="alert" className="mt-2 text-xs text-rose-400">
            {maxViewsError}
          </p>
        ) : (
          <p id="max-views-hint" className="mt-2 text-xs text-[#7E8596]">
            Optional burn-after-reading cap (1 to 1,000,000).
          </p>
        )}
      </div>
    </div>
  );
}
