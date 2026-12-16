import { useCallback, useEffect, useState } from 'react';
import type { UserDTO } from '@campusops/shared';
import { TeamLoginScreen } from './components/TeamLoginScreen.js';
import { useCampusOpsState } from './hooks/useCampusOpsState.js';
import {
  clearStoredAuthSession,
  fetchAuthMe,
  getStoredAuthToken,
} from './lib/api.js';
import { KioskPage } from './pages/KioskPage.js';
import { OperationsPage } from './pages/OperationsPage.js';

function isKioskPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === '/kiosk';
}

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const ops = useCampusOpsState();

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const kioskMode = isKioskPath(pathname);

  // Valida sessão salva no localStorage ao abrir a rota operacional "/" (Kiosk é 100% público)
  useEffect(() => {
    if (kioskMode) {
      setAuthChecked(true);
      return;
    }

    const token = getStoredAuthToken();
    if (!token) {
      setIsAuthenticated(false);
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    void fetchAuthMe()
      .then(({ user }) => {
        if (cancelled) return;
        ops.setActiveUserId(user.id);
        setIsAuthenticated(true);
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredAuthSession();
        setIsAuthenticated(false);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kioskMode]);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  }, []);

  const handleAuthenticated = useCallback(
    (user: UserDTO) => {
      ops.setActiveUserId(user.id);
      setIsAuthenticated(true);
      void ops.refreshState(false);
    },
    [ops],
  );

  const handleLogout = useCallback(() => {
    clearStoredAuthSession();
    setIsAuthenticated(false);
  }, []);

  // Rota /kiosk sempre 100% pública (somente leitura) sem exigir login
  if (kioskMode) {
    return <KioskPage ops={ops} />;
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-950 text-slate-300">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <TeamLoginScreen
        onAuthenticated={handleAuthenticated}
        onOpenKiosk={() => navigate('/kiosk')}
      />
    );
  }

  return (
    <OperationsPage
      ops={ops}
      onOpenKiosk={() => navigate('/kiosk')}
      onLogout={handleLogout}
    />
  );
}
