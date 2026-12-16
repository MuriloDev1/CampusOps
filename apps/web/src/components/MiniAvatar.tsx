import { useEffect, useRef } from 'react';
import { normalizeAvatarConfig, type AvatarConfig } from '@campusops/shared';
import { renderAvatarPreviewToCanvas } from '../pixi/AvatarRenderer.js';

interface MiniAvatarProps {
  config?: AvatarConfig | null;
  fallbackColor?: string;
  size?: number;
  cropHead?: boolean;
  title?: string;
}

/**
 * Renderiza a cabeça/busto do avatar customizado em pixel art nítido (`image-rendering: pixelated`)
 * reutilizando exatamente a composição em camadas de `AvatarRenderer.ts`.
 */
export function MiniAvatar({
  config,
  fallbackColor = '#1FB6A6',
  size = 24,
  cropHead = true,
  title,
}: MiniAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolved = normalizeAvatarConfig(config, fallbackColor);

  useEffect(() => {
    const target = canvasRef.current;
    if (!target) return;

    let cancelled = false;
    const temp = document.createElement('canvas');
    temp.width = 64;
    temp.height = 64;

    void renderAvatarPreviewToCanvas(temp, resolved, 'south-east')
      .then(() => {
        if (cancelled) return;
        const ctx = target.getContext('2d');
        if (!ctx) return;

        target.width = 32;
        target.height = 32;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 32, 32);

        if (cropHead) {
          // Recorta cabeça + ombros (x:16..48, y:4..36) do sprite 64x64 (compatível com LPC e fallback)
          ctx.drawImage(temp, 16, 4, 32, 32, 0, 0, 32, 32);
        } else {
          ctx.drawImage(temp, 0, 0, 64, 64, 0, 0, 32, 32);
        }
      })
      .catch(() => {
        // Ignora se sprite ainda não terminou de carregar
      });

    return () => {
      cancelled = true;
    };
  }, [
    resolved.skinTone,
    resolved.shirtColor,
    resolved.hairStyle,
    resolved.hairColor,
    resolved.capColor,
    resolved.glasses,
    resolved.facialHair,
    resolved.accessory,
    resolved.handItem,
    cropHead,
  ]);

  return (
    <span
      title={title}
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[3px] border bg-ink-950"
      style={{
        width: size,
        height: size,
        borderColor: resolved.shirtColor,
      }}
    >
      <canvas
        ref={canvasRef}
        width={32}
        height={32}
        className="h-full w-full"
        style={{ imageRendering: 'pixelated' }}
      />
    </span>
  );
}
