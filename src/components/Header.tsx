import { useAuth } from '../contexts/AuthContext.tsx';

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'paste'; id: string }
  | { kind: 'my-pastes' }
  | { kind: 'api-docs' };

interface HeaderProps {
  route: AppRoute;
  onNavigate: (path: string) => void;
}

export function Header({ route, onNavigate }: HeaderProps) {
  const { user, signInWithGoogle, signOut } = useAuth();

  const handleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    path: string
  ) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0C10]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="text-base font-semibold tracking-tight text-[#F5F7FA] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
        >
          Pastebin Lite
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-4 text-xs font-medium sm:gap-6 sm:text-sm"
        >
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            aria-current={route.kind === 'home' ? 'page' : undefined}
            className={`hidden sm:inline whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
              route.kind === 'home'
                ? 'text-white'
                : 'text-[#9AA1B2] hover:text-white'
            }`}
          >
            New Paste
          </a>
          <a
            href="/api-docs"
            onClick={(e) => handleLinkClick(e, '/api-docs')}
            aria-current={route.kind === 'api-docs' ? 'page' : undefined}
            className={`whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
              route.kind === 'api-docs'
                ? 'text-white'
                : 'text-[#9AA1B2] hover:text-white'
            }`}
          >
            API Docs
          </a>
          {user && (
            <a
              href="/my-pastes"
              onClick={(e) => handleLinkClick(e, '/my-pastes')}
              aria-current={route.kind === 'my-pastes' ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
                route.kind === 'my-pastes'
                  ? 'text-white'
                  : 'text-[#9AA1B2] hover:text-white'
              }`}
            >
              My Pastes
            </a>
          )}
        </nav>

        {/* Zone 3: Single primary/account action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E6E8EE] transition-colors duration-150 hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:px-3.5 sm:py-2"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#E6E8EE] transition-colors duration-150 hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:px-3.5 sm:py-2"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
