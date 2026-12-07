import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyLinkButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: 'primary' | 'secondary';
  className?: string;
  ariaLabel?: string;
}

export function CopyLinkButton({
  value,
  label = 'Copy Link',
  copiedLabel = 'Copied',
  variant = 'secondary',
  className = '',
  ariaLabel,
}: CopyLinkButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement('textarea');
        helper.value = value;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2200);
    } catch {
      setCopied(false);
    }
  }, [value]);

  const baseStyles =
    'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C10]';

  const variantStyles =
    variant === 'primary'
      ? copied
        ? 'bg-emerald-600 text-white'
        : 'bg-indigo-600 text-white hover:bg-indigo-500'
      : copied
        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
        : 'bg-white/[0.04] text-[#E6E8EE] border border-white/[0.1] hover:bg-white/[0.08]';

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel ?? label}
      className={`${baseStyles} ${variantStyles} ${className}`}
    >
      {copied ? (
        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
