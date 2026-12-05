import { Monitor, Palette, Radio, RefreshCw, UserCheck, WifiOff } from 'lucide-react';
import { STATUS_METADATA, type UserDTO } from '@campusops/shared';
import type { ConnectionStatus } from '../hooks/useCampusOpsState.js';

interface TopBarProps {
  users: UserDTO[];
  activeUser: UserDTO | null;
  onSelectUser: (userId: string) => void;
  connectionStatus: ConnectionStatus;
  onOpenAvatarModal: () => void;
  onOpenKiosk: () => void;
  onRefresh: () => void;
}

export function TopBar({
  users,
  activeUser,
  onSelectUser,
  connectionStatus,
  onOpenAvatarModal,
  onOpenKiosk,
  onRefresh,
}: TopBarProps) {
  const isConnected = connectionStatus === 'connected';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
        {/* Identidade & status em tempo real */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 shadow-lg shadow-blue-950/50">
            <Radio className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                CampusOps
              </h1>
              <span className="hidden rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300 sm:inline">
                ApoioLive
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {isConnected ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  <span>Tempo real conectado</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-400" />
                  <span className="text-amber-300">Reconectando WebSocket…</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Seletor rápido de técnico ativo (localStorage) + ações */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
            <UserCheck className="hidden h-4 w-4 text-sky-400 sm:block" />
            <span
              className="h-3 w-3 shrink-0 rounded-full ring-2 ring-slate-700"
              style={{ backgroundColor: activeUser?.avatarColor ?? '#3B82F6' }}
            />
            <label htmlFor="active-tech-select" className="sr-only">
              Técnico ativo
            </label>
            <select
              id="active-tech-select"
              value={activeUser?.id ?? ''}
              onChange={(e) => onSelectUser(e.target.value)}
              className="max-w-[150px] cursor-pointer bg-transparent text-xs font-semibold text-slate-100 focus:outline-none sm:max-w-[200px] sm:text-sm"
            >
              {users.map((user) => (
                <option key={user.id} value={user.id} className="bg-slate-900 text-slate-100">
                  {user.name} ({STATUS_METADATA[user.status].shortLabel})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={!activeUser}
            onClick={onOpenAvatarModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white disabled:opacity-50"
            title="Customizar visual do meu avatar"
          >
            <Palette className="h-4 w-4" />
            <span className="hidden sm:inline">Meu Avatar</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="rounded-xl border border-slate-800 bg-slate-900/90 p-2 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
            title="Atualizar estado"
          >
            <RefreshCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenKiosk}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-sky-500/60 hover:bg-sky-600/20 hover:text-sky-200"
            title="Abrir tela Modo Kiosk para TV 1080p"
          >
            <Monitor className="h-4 w-4" />
            <span className="hidden sm:inline">Modo Kiosk</span>
          </button>
        </div>
      </div>
    </header>
  );
}
