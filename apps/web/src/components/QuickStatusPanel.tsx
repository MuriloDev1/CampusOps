import { useEffect, useState, type FormEvent } from 'react';
import { Check, MapPin, MessageSquareText, Send, X } from 'lucide-react';
import {
  MAX_STATUS_BUBBLE_LENGTH,
  STATUS_METADATA,
  type TechnicianStatus,
  type UserDTO,
} from '@campusops/shared';

const ORDERED_STATUSES: TechnicianStatus[] = [
  'AVAILABLE',
  'IN_TICKET',
  'WORKBENCH',
  'ROUTINE',
  'UNAVAILABLE',
];

interface QuickStatusPanelProps {
  activeUser: UserDTO | null;
  busy: boolean;
  onUpdateStatus: (payload: { status?: TechnicianStatus; statusText?: string | null }) => void;
}

export function QuickStatusPanel({
  activeUser,
  busy,
  onUpdateStatus,
}: QuickStatusPanelProps) {
  const [bubbleInput, setBubbleInput] = useState(activeUser?.statusText ?? '');

  useEffect(() => {
    setBubbleInput(activeUser?.statusText ?? '');
  }, [activeUser?.id, activeUser?.statusText]);

  if (!activeUser) return null;

  const trimmed = bubbleInput.trim();
  const isBubbleDirty = trimmed !== (activeUser.statusText ?? '');

  const handleBubbleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onUpdateStatus({ statusText: trimmed.length > 0 ? trimmed : null });
  };

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3 shadow-lg sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: STATUS_METADATA[activeUser.status].colorHex }}
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Meu Status Operacional
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800/90 px-2.5 py-1 text-xs font-medium text-slate-300">
          <MapPin className="h-3.5 w-3.5 text-sky-400" />
          {activeUser.currentRoom
            ? `${activeUser.currentRoom.code} · ${activeUser.currentRoom.name}`
            : 'Sem sala definida'}
        </span>
      </div>

      {/* 5 botões grandes mobile-first */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {ORDERED_STATUSES.map((statusKey) => {
          const meta = STATUS_METADATA[statusKey];
          const isSelected = activeUser.status === statusKey;

          return (
            <button
              key={statusKey}
              type="button"
              disabled={busy}
              onClick={() => onUpdateStatus({ status: statusKey })}
              className={`relative flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-60 ${
                isSelected
                  ? 'border-white/50 bg-slate-800 text-white shadow-lg'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70'
              }`}
              style={
                isSelected
                  ? {
                      boxShadow: `0 0 0 1px ${meta.colorHex}, 0 8px 20px -10px ${meta.colorHex}`,
                    }
                  : undefined
              }
            >
              <span className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.colorHex }}
                />
                <span className="text-xs font-semibold leading-tight sm:text-[13px]">
                  {meta.label}
                </span>
              </span>
              {isSelected && <Check className="h-4 w-4 shrink-0 text-white" />}
            </button>
          );
        })}
      </div>

      {/* Campo rápido do balão de contexto (máx. 40 chars) */}
      <form onSubmit={handleBubbleSubmit} className="mt-3 flex items-center gap-2">
        <div className="relative flex-1">
          <MessageSquareText className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            maxLength={MAX_STATUS_BUBBLE_LENGTH}
            value={bubbleInput}
            onChange={(e) => setBubbleInput(e.target.value)}
            placeholder="Balão rápido (ex: Formatando PCs, Testando áudio…)"
            className="w-full rounded-xl border border-slate-800 bg-slate-950/80 py-2.5 pr-16 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-mono text-slate-500">
            {bubbleInput.length}/{MAX_STATUS_BUBBLE_LENGTH}
          </span>
        </div>

        {activeUser.statusText && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBubbleInput('');
              onUpdateStatus({ statusText: null });
            }}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80 text-slate-400 transition hover:border-slate-700 hover:text-white"
            title="Limpar balão"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <button
          type="submit"
          disabled={busy || !isBubbleDirty}
          className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Salvar</span>
        </button>
      </form>
    </section>
  );
}
