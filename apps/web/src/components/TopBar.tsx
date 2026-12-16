import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Monitor,
  Palette,
  Radio,
  RefreshCw,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import type { UserDTO } from '@campusops/shared';
import type { ConnectionStatus } from '../hooks/useCampusOpsState.js';
import { STATUS_PRESENTATION, formatCompactRoomLabel } from '../lib/statusTokens.js';

const SHOW_USER_SWITCHER =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_USER_SWITCHER === 'true';

interface TopBarProps {
  users: UserDTO[];
  activeUser: UserDTO | null;
  onSelectUser: (userId: string) => void;
  connectionStatus: ConnectionStatus;
  onOpenAvatarModal: () => void;
  onOpenKnowledge?: () => void;
  onOpenKiosk: () => void;
  onRefresh: () => void;
}

export function TopBar({
  users,
  activeUser,
  onSelectUser,
  connectionStatus,
  onOpenAvatarModal,
  onOpenKnowledge,
  onOpenKiosk,
  onRefresh,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isConnected = connectionStatus === 'connected';

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activePres = activeUser ? STATUS_PRESENTATION[activeUser.status] : null;

  return (
    <header className="sticky top-0 z-30 border-b-2 border-line bg-ink-950">
      <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-2 px-3 py-2 sm:px-5">
        {/* Identidade */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border-2 border-accent bg-ink-900">
            <Radio className="h-4 w-4 text-accent" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display truncate text-base font-bold tracking-tight text-white sm:text-lg">
                CampusOps
              </h1>
              <span className="hidden rounded-[2px] border border-line bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-accent sm:inline">
                ApoioLive
              </span>
            </div>
          </div>
        </div>

        {/* Direita: Manual TI + Indicador de conexão + Menu de Perfil */}
        <div className="flex shrink-0 items-center gap-2">
          {onOpenKnowledge && (
            <button
              type="button"
              onClick={onOpenKnowledge}
              className="btn-hard inline-flex items-center gap-1.5 border-2 border-accent/70 bg-ink-900 px-2.5 py-1 text-xs font-bold text-accent transition hover:border-accent hover:bg-accent hover:text-ink-950"
              title="Abrir Assistente TI e Base de Conhecimento"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>Manual TI</span>
            </button>
          )}

          {/* Indicador de conexão (substitui botão refresh solto) */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-[3px] border-2 px-2 py-1 text-[11px] font-semibold ${
              isConnected
                ? 'border-line bg-ink-900 text-ok'
                : 'border-warn bg-ink-900 text-warn'
            }`}
            title={isConnected ? 'Conectado em tempo real' : 'Reconectando ao servidor…'}
          >
            {isConnected ? (
              <>
                <span className="h-2 w-2 rounded-full bg-ok" />
                <span className="hidden sm:inline">Ao vivo</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reconectando</span>
              </>
            )}
          </div>

          {/* Menu de Perfil (Meu Avatar, Modo Kiosk, Atualizar e seletor dev) */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="btn-hard inline-flex items-center gap-2 border-2 border-line bg-ink-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:border-accent"
            >
              <span
                className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                style={{ backgroundColor: activeUser?.avatarColor ?? '#1FB6A6' }}
              />
              <span className="max-w-[110px] truncate sm:max-w-[160px]">
                {activeUser ? activeUser.name.split(' ')[0] : 'Perfil'}
              </span>
              {activePres && (
                <span
                  className="hidden text-xs font-bold sm:inline"
                  style={{ color: activePres.colorHex }}
                >
                  {activePres.glyph}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition ${menuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="panel-surface absolute right-0 mt-2 w-64 overflow-hidden p-2"
              >
                {activeUser && (
                  <div className="mb-2 border-b-2 border-line px-2 pb-2">
                    <p className="font-display text-sm font-bold text-white">{activeUser.name}</p>
                    <p className="font-mono-num text-xs text-slate-400">
                      {activePres?.glyph} {activePres?.shortLabel} ·{' '}
                      {formatCompactRoomLabel(activeUser.currentRoom)}
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!activeUser}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAvatarModal();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-2 text-left text-xs font-semibold text-slate-100 transition hover:bg-ink-800 hover:text-accent disabled:opacity-50"
                  >
                    <Palette className="h-4 w-4 text-accent" />
                    Meu Avatar
                  </button>

                  {onOpenKnowledge && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenKnowledge();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-2 text-left text-xs font-semibold text-slate-100 transition hover:bg-ink-800 hover:text-accent"
                    >
                      <BookOpen className="h-4 w-4 text-accent" />
                      Manual / Assistente TI
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenKiosk();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-2 text-left text-xs font-semibold text-slate-100 transition hover:bg-ink-800 hover:text-accent"
                  >
                    <Monitor className="h-4 w-4 text-slate-300" />
                    Modo Kiosk (TV)
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onRefresh();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-2 text-left text-xs font-semibold text-slate-100 transition hover:bg-ink-800 hover:text-accent"
                  >
                    <RefreshCw className="h-4 w-4 text-slate-300" />
                    Atualizar agora
                  </button>
                </div>

                {/* Seletor de usuário oculto atrás da flag de dev */}
                {SHOW_USER_SWITCHER && users.length > 0 && (
                  <div className="mt-2 border-t-2 border-line pt-2">
                    <label
                      htmlFor="dev-tech-select"
                      className="mb-1 flex items-center gap-1.5 px-2 text-[11px] font-semibold text-slate-400"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-accent" />
                      Trocar técnico (dev)
                    </label>
                    <select
                      id="dev-tech-select"
                      value={activeUser?.id ?? ''}
                      onChange={(e) => {
                        onSelectUser(e.target.value);
                        setMenuOpen(false);
                      }}
                      className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-2 py-1.5 text-xs font-semibold text-white focus:border-accent focus:outline-none"
                    >
                      {users.map((user) => (
                        <option key={user.id} value={user.id} className="bg-ink-950 text-white">
                          {user.name} ({STATUS_PRESENTATION[user.status].shortLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
