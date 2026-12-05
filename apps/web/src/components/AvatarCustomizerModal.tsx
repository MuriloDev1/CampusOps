import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Glasses,
  HardHat,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  User,
  Wind,
  X,
} from 'lucide-react';
import {
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HAIR_STYLE_LABELS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SKIN_TONES,
  buildDefaultAvatarConfig,
  type AvatarConfig,
  type HairStyle,
  type UserDTO,
} from '@campusops/shared';
import { renderAvatarPreviewToCanvas } from '../pixi/AvatarRenderer.js';
import type { SpriteDirection } from '../pixi/iso.js';

const PREVIEW_DIRECTIONS: readonly SpriteDirection[] = [
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
  'east',
] as const;

interface AvatarCustomizerModalProps {
  open: boolean;
  activeUser: UserDTO | null;
  saving: boolean;
  onClose: () => void;
  onSave: (config: AvatarConfig) => Promise<boolean>;
}

function HairStyleIcon({ style }: { style: HairStyle }) {
  if (style === 'cap') return <HardHat className="h-4 w-4" />;
  if (style === 'curly') return <Sparkles className="h-4 w-4" />;
  if (style === 'ponytail') return <Wind className="h-4 w-4" />;
  return <User className="h-4 w-4" />;
}

export function AvatarCustomizerModal({
  open,
  activeUser,
  saving,
  onClose,
  onSave,
}: AvatarCustomizerModalProps) {
  const [draft, setDraft] = useState<AvatarConfig>(() =>
    activeUser?.avatarConfig ?? buildDefaultAvatarConfig(activeUser?.avatarColor),
  );
  const [directionIndex, setDirectionIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reinicia rascunho sempre que abrir o modal ou trocar o técnico ativo
  useEffect(() => {
    if (open && activeUser) {
      setDraft({
        ...(activeUser.avatarConfig ?? buildDefaultAvatarConfig(activeUser.avatarColor)),
      });
      setDirectionIndex(0);
    }
  }, [open, activeUser]);

  // Atualiza preview pixel art 4x em tempo real
  const currentDirection = PREVIEW_DIRECTIONS[directionIndex] ?? 'south-east';
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let cancelled = false;
    void renderAvatarPreviewToCanvas(canvasRef.current, draft, currentDirection).catch(() => {
      if (!cancelled) {
        // Ignora erro transitório se o sprite ainda estiver carregando
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, draft, currentDirection]);

  // Fechar com Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open || !activeUser) return null;

  const handleRotate = (delta: number) => {
    setDirectionIndex(
      (idx) => (idx + delta + PREVIEW_DIRECTIONS.length) % PREVIEW_DIRECTIONS.length,
    );
  };

  const handleSave = async () => {
    const ok = await onSave(draft);
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-slate-900 shadow-2xl sm:rounded-3xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-5 py-3.5">
          <div>
            <h2 id="avatar-modal-title" className="text-base font-bold text-white sm:text-lg">
              Meu Avatar — Habbo Lite
            </h2>
            <p className="text-xs text-slate-400">
              Personalize o visual de <strong className="text-sky-300">{activeUser.name}</strong> no
              mapa isométrico e na TV Kiosk
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
            title="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conteúdo responsivo: Preview 4x + Seletores */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-12">
          {/* Coluna Esquerda: Preview Pixel Art Ampliado (4x) */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[radial-gradient(circle_at_center,_rgba(56,189,248,0.14),_rgba(15,23,42,0.92))] p-5 md:col-span-5">
            {/* Etiqueta preview acima do boneco */}
            <div
              className="mb-2 inline-flex items-center gap-1.5 rounded-lg border bg-slate-950/90 px-3 py-1 text-xs font-bold text-white shadow"
              style={{ borderColor: draft.shirtColor }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: draft.shirtColor }}
              />
              {activeUser.name.split(' ')[0]}
            </div>

            {/* Palco isométrico com zoom 4x (256x256) e image-rendering: pixelated */}
            <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
              {/* Pedestal isométrico sob os pés */}
              <svg
                viewBox="0 0 120 60"
                className="pointer-events-none absolute bottom-3 h-20 w-40 opacity-85"
              >
                <polygon
                  points="60,6 114,30 60,54 6,30"
                  fill="#1e293b"
                  stroke={draft.shirtColor}
                  strokeWidth="2.5"
                />
                <ellipse cx="60" cy="31" rx="26" ry="12" fill="rgba(2,6,23,0.55)" />
              </svg>

              <canvas
                ref={canvasRef}
                width={64}
                height={64}
                className="relative z-10 h-52 w-52 sm:h-60 sm:w-60"
                style={{ imageRendering: 'pixelated' }}
              />
            </div>

            {/* Botões de rotação do preview */}
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleRotate(-1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                title="Girar para esquerda"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Girar
              </button>
              <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 font-mono text-[11px] uppercase text-slate-400">
                {currentDirection}
              </span>
              <button
                type="button"
                onClick={() => handleRotate(1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                title="Girar para direita"
              >
                Girar
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Coluna Direita: Controles de Customização */}
          <div className="space-y-4 md:col-span-7">
            {/* 1. Cor da Camisa */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                Cor da Camisa (Uniforme)
              </span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_SHIRT_COLORS.map((swatch) => {
                  const selected = draft.shirtColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, shirtColor: swatch.hex }))}
                      className={`group flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15 text-white ring-1 ring-sky-400/50'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                      title={swatch.label}
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full border border-white/25 shadow-inner"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && <Check className="h-3 w-3 text-white drop-shadow" />}
                      </span>
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Tom de Pele */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                Tom de Pele
              </span>
              <div className="flex flex-wrap gap-2.5">
                {AVATAR_SKIN_TONES.map((swatch) => {
                  const selected = draft.skinTone.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, skinTone: swatch.hex }))}
                      className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-2 transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                      }`}
                      title={swatch.label}
                    >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/30"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && <Check className="h-3.5 w-3.5 text-slate-950" />}
                      </span>
                      <span className="text-[10px] font-semibold">{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Estilo de Cabelo / Boné */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                Cabelo / Boné
              </span>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {AVATAR_HAIR_STYLES.map((style) => {
                  const selected = draft.hairStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, hairStyle: style }))}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/20 text-white shadow'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <HairStyleIcon style={style} />
                      <span className="text-[11px] font-semibold leading-tight">
                        {AVATAR_HAIR_STYLE_LABELS[style]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Cor do Cabelo / Boné */}
            <div className={draft.hairStyle === 'bald' ? 'opacity-45' : ''}>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                {draft.hairStyle === 'cap' ? 'Cor do Boné' : 'Cor do Cabelo'}
              </span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_HAIR_COLORS.map((swatch) => {
                  const selected = draft.hairColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      disabled={draft.hairStyle === 'bald'}
                      onClick={() => setDraft((prev) => ({ ...prev, hairColor: swatch.hex }))}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition disabled:cursor-not-allowed ${
                        selected
                          ? 'scale-110 border-sky-400 ring-2 ring-sky-400/50'
                          : 'border-slate-700 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                      title={swatch.label}
                    >
                      {selected && (
                        <Check className="h-4 w-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Óculos (Toggle) */}
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <Glasses className="h-5 w-5 text-sky-400" />
                <div>
                  <p className="text-xs font-bold text-white">Óculos</p>
                  <p className="text-[11px] text-slate-400">Armação pixel art sobre o rosto</p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={draft.glasses}
                onClick={() => setDraft((prev) => ({ ...prev, glasses: !prev.glasses }))}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                  draft.glasses ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    draft.glasses ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 bg-slate-950/80 px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-sky-950/50 transition hover:bg-sky-500 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Salvando…' : 'Salvar Visual'}
          </button>
        </div>
      </div>
    </div>
  );
}
