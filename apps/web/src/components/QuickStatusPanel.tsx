import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronUp, MapPin, MessageSquareText } from 'lucide-react';
import {
  MAX_STATUS_BUBBLE_LENGTH,
  type TechnicianStatus,
  type UserDTO,
} from '@campusops/shared';
import { STATUS_PRESENTATION, formatCompactRoomLabel } from '../lib/statusTokens.js';

const ORDERED_STATUSES: TechnicianStatus[] = [
  'AVAILABLE',
  'IN_TICKET',
  'WORKBENCH',
  'ROUTINE',
  'UNAVAILABLE',
];

const QUICK_STATUS_PHRASES = [
  'Formatando PCs',
  'Testando projetor',
  'Testando áudio',
  'Trocando cabo HDMI',
  'Acompanhando evento',
] as const;

interface QuickStatusPanelProps {
  activeUser: UserDTO | null;
  busy: boolean;
  onUpdateStatus: (
    payload: { status?: TechnicianStatus; statusText?: string | null },
    toastText?: string,
  ) => void;
  variant?: 'desktop' | 'mobile-thumb';
}

export function QuickStatusPanel({
  activeUser,
  busy,
  onUpdateStatus,
  variant = 'desktop',
}: QuickStatusPanelProps) {
  const [bubbleInput, setBubbleInput] = useState(activeUser?.statusText ?? '');
  const [mobileNoteOpen, setMobileNoteOpen] = useState(false);

  useEffect(() => {
    setBubbleInput(activeUser?.statusText ?? '');
  }, [activeUser?.id, activeUser?.statusText]);

  if (!activeUser) return null;

  const currentRoomChip = formatCompactRoomLabel(activeUser.currentRoom);

  const commitBubbleText = (rawText: string) => {
    const trimmed = rawText.trim().slice(0, MAX_STATUS_BUBBLE_LENGTH);
    const normalized = trimmed.length > 0 ? trimmed : null;
    if (normalized === (activeUser.statusText ?? null)) return;
    onUpdateStatus({ statusText: normalized }, 'Salvo');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitBubbleText(bubbleInput);
      (e.currentTarget as HTMLInputElement).blur();
    }
  };

  const handleChipClick = (phrase: string) => {
    setBubbleInput(phrase);
    commitBubbleText(phrase);
  };

  if (variant === 'mobile-thumb') {
    return (
      <section
        aria-label="Barra rápida de status"
        className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-ink-950 px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {/* Gaveta leve de mensagem rápida + chips acima dos botões do polegar */}
        {mobileNoteOpen && (
          <div className="mb-2 rounded-[3px] border-2 border-line bg-ink-900 p-2.5">
            <div className="relative">
              <MessageSquareText className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                maxLength={MAX_STATUS_BUBBLE_LENGTH}
                value={bubbleInput}
                onChange={(e) => setBubbleInput(e.target.value)}
                onBlur={() => commitBubbleText(bubbleInput)}
                onKeyDown={handleKeyDown}
                placeholder="Mensagem rápida (salva ao sair ou Enter)…"
                className="w-full rounded-[3px] border-2 border-line bg-ink-950 py-2 pr-12 pl-8 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
              />
              <span className="font-mono-num pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-slate-400">
                {bubbleInput.length}/{MAX_STATUS_BUBBLE_LENGTH}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_STATUS_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={busy}
                  onClick={() => handleChipClick(phrase)}
                  className="rounded-[2px] border border-line bg-ink-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-accent hover:text-white"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Linha superior compacta: chip de local sem redundância + toggle de frase */}
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="font-mono-num inline-flex items-center gap-1 rounded-[2px] border border-line bg-ink-900 px-2 py-0.5 text-[11px] font-bold text-slate-200">
            <MapPin className="h-3 w-3 text-accent" />
            {currentRoomChip}
          </span>

          <button
            type="button"
            onClick={() => setMobileNoteOpen((v) => !v)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-[2px] border border-line bg-ink-900 px-2 py-0.5 text-[11px] text-slate-300"
          >
            <MessageSquareText className="h-3 w-3 shrink-0 text-accent" />
            <span className="max-w-[180px] truncate">
              {activeUser.statusText ? activeUser.statusText : 'Adicionar frase…'}
            </span>
            <ChevronUp
              className={`h-3 w-3 shrink-0 transition ${mobileNoteOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* 5 botões de status fixos na zona do polegar (glifo + rótulo, nunca só cor) */}
        <div className="grid grid-cols-5 gap-1">
          {ORDERED_STATUSES.map((statusKey) => {
            const pres = STATUS_PRESENTATION[statusKey];
            const isSelected = activeUser.status === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                disabled={busy}
                onClick={() => onUpdateStatus({ status: statusKey }, 'Salvo')}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-[3px] border-2 px-1 py-1 text-center transition active:scale-[0.97] disabled:opacity-60 ${
                  isSelected
                    ? 'bg-ink-800 text-white'
                    : 'border-line bg-ink-900 text-slate-400'
                }`}
                style={isSelected ? { borderColor: pres.colorHex } : undefined}
              >
                <span className="text-sm leading-none" style={{ color: pres.colorHex }}>
                  {pres.glyph}
                </span>
                <span className="truncate text-[10px] font-bold leading-tight">
                  {pres.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  // Variante desktop
  return (
    <section className="panel-surface p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="text-sm font-bold"
            style={{ color: STATUS_PRESENTATION[activeUser.status].colorHex }}
          >
            {STATUS_PRESENTATION[activeUser.status].glyph}
          </span>
          <h2 className="font-display text-sm font-bold text-white">Status operacional</h2>
        </div>

        <span className="font-mono-num inline-flex items-center gap-1.5 rounded-[3px] border border-line bg-ink-950 px-2.5 py-1 text-xs font-bold text-slate-200">
          <MapPin className="h-3.5 w-3.5 text-accent" />
          {currentRoomChip}
        </span>
      </div>

      {/* 5 botões com glifo + cor + texto */}
      <div className="grid grid-cols-5 gap-2">
        {ORDERED_STATUSES.map((statusKey) => {
          const pres = STATUS_PRESENTATION[statusKey];
          const isSelected = activeUser.status === statusKey;

          return (
            <button
              key={statusKey}
              type="button"
              disabled={busy}
              onClick={() => onUpdateStatus({ status: statusKey }, 'Salvo')}
              className={`btn-hard flex min-h-[44px] items-center justify-center gap-2 border-2 px-3 py-2 text-xs font-bold transition active:scale-[0.98] disabled:opacity-60 ${
                isSelected
                  ? 'bg-ink-800 text-white'
                  : 'border-line bg-ink-950 text-slate-300 hover:border-slate-500'
              }`}
              style={isSelected ? { borderColor: pres.colorHex } : undefined}
            >
              <span className="text-sm leading-none" style={{ color: pres.colorHex }}>
                {pres.glyph}
              </span>
              <span className="truncate">{pres.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mensagem de status com autosave (Enter/blur) + chips de frases rápidas (sem botões X e Salvar) */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <MessageSquareText className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            maxLength={MAX_STATUS_BUBBLE_LENGTH}
            value={bubbleInput}
            onChange={(e) => setBubbleInput(e.target.value)}
            onBlur={() => commitBubbleText(bubbleInput)}
            onKeyDown={handleKeyDown}
            placeholder="Frase do balão (salva automaticamente com Enter ou ao sair)…"
            className="w-full rounded-[3px] border-2 border-line bg-ink-950 py-2 pr-14 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
          />
          <span className="font-mono-num pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400">
            {bubbleInput.length}/{MAX_STATUS_BUBBLE_LENGTH}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_STATUS_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              disabled={busy}
              onClick={() => handleChipClick(phrase)}
              className={`rounded-[3px] border px-2 py-1 text-[11px] font-semibold transition ${
                activeUser.statusText === phrase
                  ? 'border-accent bg-ink-800 text-accent'
                  : 'border-line bg-ink-950 text-slate-300 hover:border-accent hover:text-white'
              }`}
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
