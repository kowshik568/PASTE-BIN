import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { ApiDocsView } from './components/ApiDocsView.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type AppRoute } from './components/Header.tsx';
import { MyPastesView } from './components/MyPastesView.tsx';
import { PasteEditor } from './components/PasteEditor.tsx';
import { PasteViewer } from './components/PasteViewer.tsx';

function parseRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/api-docs') {
    return { kind: 'api-docs' };
  }
  if (normalized === '/my-pastes') {
    return { kind: 'my-pastes' };
  }
  const pasteMatch = /^\/paste\/([^/]+)$/.exec(normalized);
  if (pasteMatch && pasteMatch[1]) {
    try {
      return { kind: 'paste', id: decodeURIComponent(pasteMatch[1]) };
    } catch {
      return { kind: 'paste', id: pasteMatch[1] };
    }
  }
  return { kind: 'home' };
}

function AppShell() {
  const { authError } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname)
  );

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenPaste = useCallback(
    (id: string) => {
      navigate(`/paste/${encodeURIComponent(id)}`);
    },
    [navigate]
  );

  const handleCreateNew = useCallback(() => {
    navigate('/');
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C10] text-[#E6E8EE]">
      <Header route={route} onNavigate={navigate} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {authError && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
          >
            {authError}
          </div>
        )}

        {route.kind === 'home' && (
          <div className="space-y-6">
            <section className="max-w-2xl">
              <h1 className="text-balance text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
                Share text. Instantly.
              </h1>
              <p className="mt-2 text-sm leading-6 text-[#9AA1B2] sm:text-base">
                Store plain text, code snippets, or logs with optional time-to-live expiration and view limits. Generate a clean shareable link with no account required.
              </p>
            </section>

            <PasteEditor onOpenPaste={handleOpenPaste} />
          </div>
        )}

        {route.kind === 'paste' && (
          <PasteViewer
            key={route.id}
            pasteId={route.id}
            onCreateNew={handleCreateNew}
          />
        )}

        {route.kind === 'my-pastes' && (
          <MyPastesView
            onOpenPaste={handleOpenPaste}
            onCreateNew={handleCreateNew}
          />
        )}

        {route.kind === 'api-docs' && (
          <ApiDocsView onCreateNew={handleCreateNew} />
        )}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
