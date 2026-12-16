import { useEffect, useRef, useState } from 'react';
import {
  Cable,
  Check,
  Coffee,
  Dices,
  Gift,
  Glasses,
  HardHat,
  Headphones,
  Laptop,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Tablet,
  User,
  Wind,
  X,
} from 'lucide-react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_ACCESSORY_LABELS,
  AVATAR_CAP_COLORS,
  AVATAR_FACIAL_HAIR_LABELS,
  AVATAR_FACIAL_HAIR_STYLES,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HAIR_STYLE_LABELS,
  AVATAR_HAND_ITEMS,
  AVATAR_HAND_ITEM_LABELS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SKIN_TONES,
  normalizeAvatarConfig,
  type AvatarAccessory,
  type AvatarConfig,
  type AvatarHandItem,
  type HairStyle,
  type UserDTO,
} from '@campusops/shared';
import { renderAvatarPreviewToCanvas } from '../pixi/AvatarRenderer.js';
import type { SpriteDirection } from '../pixi/iso.js';

const PREVIEW_DIRECTIONS: readonly SpriteDirection[] = [
  'south-east',
  'south-west',
  'north-west',
  'north-east',
] as const;

const DIRECTION_LABELS: Record<string, string> = {
  'south-east': 'Frente (Sul)',
  'south-west': 'Esquerda (Oeste)',
  'north-west': 'Costas (Norte)',
  'north-east': 'Direita (Leste)',
};

interface AvatarCustomizerModalProps {
  open: boolean;
  activeUser: UserDTO | null;
  saving: boolean;
  onClose: () => void;
  onSave: (config: AvatarConfig) => Promise<boolean>;
}

function HairStyleIcon({ style }: { style: HairStyle }) {
  if (style === 'CAP') return <HardHat className="h-3.5 w-3.5 shrink-0" />;
  if (style === 'CURLY' || style === 'AFRO' || style === 'JEWFRO' || style === 'TWISTS_STRAIGHT') {
    return <Sparkles className="h-3.5 w-3.5 shrink-0" />;
  }
  if (style === 'PONYTAIL' || style === 'LONG' || style === 'MEDIUM' || style === 'BUN' || style === 'BEDHEAD') {
    return <Wind className="h-3.5 w-3.5 shrink-0" />;
  }
  return <User className="h-3.5 w-3.5 shrink-0" />;
}

function AccessoryIcon({ accessory }: { accessory: AvatarAccessory }) {
  if (accessory === 'GLASSES') return <Glasses className="h-3.5 w-3.5 shrink-0" />;
  if (accessory === 'HEADSET') return <Headphones className="h-3.5 w-3.5 shrink-0" />;
  if (accessory === 'BEANIE') return <HardHat className="h-3.5 w-3.5 shrink-0" />;
  if (accessory === 'SANTA_HAT') return <Gift className="h-3.5 w-3.5 shrink-0 text-red-400" />;
  return <X className="h-3.5 w-3.5 shrink-0 opacity-60" />;
}

function HandItemIcon({ item }: { item: AvatarHandItem }) {
  if (item === 'COFFEE') return <Coffee className="h-3.5 w-3.5 shrink-0" />;
  if (item === 'LAPTOP') return <Laptop className="h-3.5 w-3.5 shrink-0" />;
  if (item === 'CABLE') return <Cable className="h-3.5 w-3.5 shrink-0" />;
  return <Tablet className="h-3.5 w-3.5 shrink-0" />;
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

export function AvatarCustomizerModal({
  open,
  activeUser,
  saving,
  onClose,
  onSave,
}: AvatarCustomizerModalProps) {
  const [draft, setDraft] = useState<AvatarConfig>(() =>
    normalizeAvatarConfig(activeUser?.avatarConfig, activeUser?.avatarColor),
  );
  const [directionIndex, setDirectionIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reinicia rascunho sempre que abrir o modal ou trocar o técnico ativo
  useEffect(() => {
    if (open && activeUser) {
      setDraft(normalizeAvatarConfig(activeUser.avatarConfig, activeUser.avatarColor));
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

  const handleRandomize = () => {
    const accessory = pickRandom(AVATAR_ACCESSORIES);
    const shirtColor = pickRandom(AVATAR_SHIRT_COLORS).hex;
    setDraft({
      skinTone: pickRandom(AVATAR_SKIN_TONES).hex,
      shirtColor,
      hairStyle: pickRandom(AVATAR_HAIR_STYLES),
      hairColor: pickRandom(AVATAR_HAIR_COLORS).hex,
      capColor: pickRandom(AVATAR_CAP_COLORS).hex,
      facialHair: pickRandom(AVATAR_FACIAL_HAIR_STYLES),
      accessory,
      glasses: accessory === 'GLASSES',
      handItem: pickRandom(AVATAR_HAND_ITEMS),
    });
  };

  const handleSave = async () => {
    const normalized = normalizeAvatarConfig(draft, draft.shirtColor);
    const ok = await onSave(normalized);
    if (ok) {
      onClose();
    }
  };

  const activeAccessory = draft.accessory ?? (draft.glasses ? 'GLASSES' : 'NONE');
  const activeFacialHair = draft.facialHair ?? 'NONE';
  const activeHandItem = draft.handItem ?? 'TABLET';
  const activeCapColor = draft.capColor ?? draft.shirtColor;
  const showCapColorPicker = draft.hairStyle === 'CAP' || activeAccessory === 'BEANIE';
  const hairColorEnabled = draft.hairStyle !== 'BALD' || activeFacialHair !== 'NONE';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="panel-surface flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden select-none">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b-2 border-line bg-ink-950 px-5 py-3.5">
          <div>
            <h2
              id="avatar-modal-title"
              className="font-display text-base font-bold text-white sm:text-lg"
            >
              Meu Avatar
            </h2>
            <p className="text-xs text-slate-400">
              Visual de <strong className="text-accent">{activeUser.name}</strong> no mapa e na TV
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-[3px] border-2 border-line bg-ink-800 p-1.5 text-slate-300 transition hover:border-slate-400 hover:text-white disabled:opacity-50"
            title="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Conteúdo responsivo: Preview 4x + Seletores */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-12">
          {/* Coluna Esquerda: Preview Pixel Art Ampliado (4x) */}
          <div className="panel-inset flex flex-col items-center justify-between gap-3 p-4 md:col-span-5">
            {/* Topo do preview: Etiqueta + Botão Aleatório */}
            <div className="flex w-full items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1.5 rounded-[3px] border-2 bg-ink-950 px-2.5 py-1 text-xs font-bold text-white"
                style={{ borderColor: draft.shirtColor }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: draft.shirtColor }}
                />
                {activeUser.name.split(' ')[0]}
              </div>

              <button
                type="button"
                onClick={handleRandomize}
                className="btn-hard inline-flex items-center gap-1.5 border-2 border-accent/70 bg-ink-900 px-2.5 py-1 text-xs font-bold text-accent transition hover:border-accent hover:bg-accent hover:text-ink-950"
                title="Gerar combinação aleatória"
              >
                <Dices className="h-3.5 w-3.5" />
                Aleatório
              </button>
            </div>

            {/* Palco isométrico com zoom 4x e image-rendering: pixelated */}
            <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
              <svg
                viewBox="0 0 120 60"
                className="pointer-events-none absolute bottom-3 h-20 w-40 opacity-90"
              >
                <polygon
                  points="60,6 114,30 60,54 6,30"
                  fill="#0E1522"
                  stroke={draft.shirtColor}
                  strokeWidth="2.5"
                />
                <ellipse cx="60" cy="31" rx="26" ry="12" fill="rgba(4,7,13,0.65)" />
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleRotate(-1)}
                className="btn-hard inline-flex items-center gap-1 border-2 border-line bg-ink-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent"
                title="Girar para esquerda"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Girar
              </button>
              <span className="font-mono-num rounded-[3px] border border-line bg-ink-950 px-2.5 py-1 text-[11px] text-slate-400">
                {DIRECTION_LABELS[currentDirection] ?? currentDirection}
              </span>
              <button
                type="button"
                onClick={() => handleRotate(1)}
                className="btn-hard inline-flex items-center gap-1 border-2 border-line bg-ink-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-accent"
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
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Cor da camisa
              </span>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_SHIRT_COLORS.map((swatch) => {
                  const selected = draft.shirtColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, shirtColor: swatch.hex }))}
                      className={`group flex items-center gap-1.5 rounded-[3px] border-2 px-2 py-1 text-xs font-semibold transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-300 hover:border-slate-500'
                      }`}
                      title={swatch.label}
                    >
                      <span
                        className="flex h-4 w-4 items-center justify-center rounded-full border border-white/30"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && <Check className="h-2.5 w-2.5 text-white" />}
                      </span>
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Tom de Pele */}
            <div>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Tom de pele
              </span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_SKIN_TONES.map((swatch) => {
                  const selected = draft.skinTone.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, skinTone: swatch.hex }))}
                      className={`flex items-center gap-1.5 rounded-[3px] border-2 px-2.5 py-1.5 transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500'
                      }`}
                      title={swatch.label}
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white/30"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && <Check className="h-3 w-3 text-ink-950" />}
                      </span>
                      <span className="text-[11px] font-semibold">{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Estilo de Cabelo (11 opções em grade compacta) */}
            <div>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Estilo de cabelo
              </span>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {AVATAR_HAIR_STYLES.map((style) => {
                  const selected = draft.hairStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, hairStyle: style }))}
                      className={`flex items-center gap-1.5 rounded-[3px] border-2 px-2 py-1.5 text-left transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <HairStyleIcon style={style} />
                      <span className="truncate text-[11px] font-semibold">
                        {AVATAR_HAIR_STYLE_LABELS[style]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Cor do Cabelo (e Barba) — 8 tons */}
            <div className={!hairColorEnabled ? 'opacity-45' : ''}>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                {draft.hairStyle === 'BALD' && activeFacialHair !== 'NONE'
                  ? 'Cor da barba'
                  : 'Cor do cabelo e barba'}
              </span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_HAIR_COLORS.map((swatch) => {
                  const selected = draft.hairColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      disabled={!hairColorEnabled}
                      onClick={() => setDraft((prev) => ({ ...prev, hairColor: swatch.hex }))}
                      className={`flex h-8 w-8 items-center justify-center rounded-[3px] border-2 transition disabled:cursor-not-allowed ${
                        selected
                          ? 'scale-105 border-accent'
                          : 'border-line hover:border-slate-400'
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

            {/* 4b. Cor do Boné / Gorro (exibida quando Boné ou Gorro estiver selecionado) */}
            {showCapColorPicker && (
              <div>
                <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                  {activeAccessory === 'BEANIE' ? 'Cor do gorro / boné' : 'Cor do boné'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_CAP_COLORS.map((swatch) => {
                    const selected = activeCapColor.toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, capColor: swatch.hex }))}
                        className={`flex h-8 w-8 items-center justify-center rounded-[3px] border-2 transition ${
                          selected
                            ? 'scale-105 border-accent'
                            : 'border-line hover:border-slate-400'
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
            )}

            {/* 5. Barba / Bigode */}
            <div>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Barba / bigode
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {AVATAR_FACIAL_HAIR_STYLES.map((style) => {
                  const selected = activeFacialHair === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, facialHair: style }))}
                      className={`rounded-[3px] border-2 px-2 py-1.5 text-center text-[11px] font-semibold transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      {AVATAR_FACIAL_HAIR_LABELS[style]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6. Acessório */}
            <div>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Acessório
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {AVATAR_ACCESSORIES.map((acc) => {
                  const selected = activeAccessory === acc;
                  return (
                    <button
                      key={acc}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          accessory: acc,
                          glasses: acc === 'GLASSES',
                        }))
                      }
                      className={`flex items-center justify-center gap-1.5 rounded-[3px] border-2 px-2 py-1.5 text-[11px] font-semibold transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <AccessoryIcon accessory={acc} />
                      <span>{AVATAR_ACCESSORY_LABELS[acc]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7. Item na Mão */}
            <div>
              <span className="font-display mb-1.5 block text-xs font-bold text-slate-300">
                Item na mão
              </span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {AVATAR_HAND_ITEMS.map((item) => {
                  const selected = activeHandItem === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, handItem: item }))}
                      className={`flex items-center justify-center gap-1.5 rounded-[3px] border-2 px-2 py-1.5 text-[11px] font-semibold transition ${
                        selected
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <HandItemIcon item={item} />
                      <span>{AVATAR_HAND_ITEM_LABELS[item]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end gap-2.5 border-t-2 border-line bg-ink-950 px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="btn-hard border-2 border-line bg-ink-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-400 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="btn-hard inline-flex items-center gap-2 border-2 border-accent bg-accent px-5 py-2 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Salvando…' : 'Salvar visual'}
          </button>
        </div>
      </div>
    </div>
  );
}
