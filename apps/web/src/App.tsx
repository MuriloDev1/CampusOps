import { useCallback, useEffect, useState } from 'react';
import { useCampusOpsState } from './hooks/useCampusOpsState.js';
import { KioskPage } from './pages/KioskPage.js';
import { OperationsPage } from './pages/OperationsPage.js';

function isKioskPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === '/kiosk';
}

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const ops = useCampusOpsState();

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  }, []);

  if (isKioskPath(pathname)) {
    return <KioskPage ops={ops} />;
  }

  return <OperationsPage ops={ops} onOpenKiosk={() => navigate('/kiosk')} />;
}
