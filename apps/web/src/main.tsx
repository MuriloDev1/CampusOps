import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Etapa 1: Shell inicial do frontend.
// A interface operacional, o mapa isométrico PixiJS e o modo /kiosk serão construídos nas Etapas 3 e 4.
function App() {
  return (
    <main style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>CampusOps (ApoioLive)</h1>
      <p>Monorepo inicializado — aguardando Etapa 2 (API) e Etapa 3 (Mapa Isométrico PixiJS).</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
