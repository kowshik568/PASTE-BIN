interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="mt-auto border-t border-white/[0.06] py-8">
      <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-4 px-4 text-xs text-[#7E8596] sm:flex-row sm:items-center sm:px-6">
        <p>Pastebin Lite · Anonymous text sharing with deterministic expiration</p>
        <div className="flex items-center gap-5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="transition-colors hover:text-[#D5D9E3] whitespace-nowrap"
          >
            Create Paste
          </a>
          <a
            href="/api-docs"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/api-docs');
            }}
            className="transition-colors hover:text-[#D5D9E3] whitespace-nowrap"
          >
            API Docs
          </a>
        </div>
      </div>
    </footer>
  );
}
