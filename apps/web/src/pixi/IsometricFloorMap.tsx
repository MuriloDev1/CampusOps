import { useEffect, useRef, useState } from 'react';
import { Application, Container, Graphics, TextureStyle } from 'pixi.js';
import { LocateFixed, MousePointerClick, ZoomIn, ZoomOut } from 'lucide-react';
import type { FloorWithRoomsDTO, RoomDTO, ShiftHandoffDTO } from '@campusops/shared';
import { prefersReducedMotion } from '../lib/statusTokens.js';
import { AvatarLayerManager, loadTechnicianSprites } from './AvatarRenderer.js';
import {
  VISUAL_STATE_COLORS,
  buildRoomAlertMap,
  computeFloorIsoBounds,
  getRoomCenterIso,
  getRoomCorners,
} from './iso.js';
import {
  buildRoomVisual,
  drawFloorPlatform,
  updateRoomLabelScaleAndLod,
  updateRoomPulse,
  type RenderedRoomHandle,
} from './roomRenderer.js';

TextureStyle.defaultOptions.scaleMode = 'nearest';

interface IsometricFloorMapProps {
  floor: FloorWithRoomsDTO | null;
  handoffs: ShiftHandoffDTO[];
  selectedRoomId: string | null;
  activeUserId: string | null;
  userUpdatedAt?: Record<string, number>;
  readOnly?: boolean;
  clickToMoveEnabled?: boolean;
  onToggleClickToMove?: () => void;
  onRoomClick?: (room: RoomDTO) => void;
  backgroundHex?: string;
}

interface ActiveRipple {
  graphics: Graphics;
  room: RoomDTO;
  elapsed: number;
  duration: number;
}

interface CameraTween {
  active: boolean;
  elapsed: number;
  duration: number;
  startX: number;
  startY: number;
  startScale: number;
  targetX: number;
  targetY: number;
  targetScale: number;
}

export function IsometricFloorMap({
  floor,
  handoffs,
  selectedRoomId,
  activeUserId,
  userUpdatedAt = {},
  readOnly = false,
  clickToMoveEnabled = true,
  onToggleClickToMove,
  onRoomClick,
  backgroundHex = '#080C14',
}: IsometricFloorMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const roomLayerRef = useRef<Container | null>(null);
  const rippleLayerRef = useRef<Container | null>(null);
  const avatarManagerRef = useRef<AvatarLayerManager | null>(null);
  const roomHandlesRef = useRef<RenderedRoomHandle[]>([]);
  const ripplesRef = useRef<ActiveRipple[]>([]);

  const selectedRoomIdRef = useRef<string | null>(selectedRoomId);
  const onRoomClickRef = useRef(onRoomClick);
  const floorRef = useRef(floor);
  const activeUserIdRef = useRef(activeUserId);

  const cameraScaleRef = useRef(1);
  const panOffsetRef = useRef({ x: 0, y: 0 });
  const cameraTweenRef = useRef<CameraTween>({
    active: false,
    elapsed: 0,
    duration: 0.25,
    startX: 0,
    startY: 0,
    startScale: 1,
    targetX: 0,
    targetY: 0,
    targetScale: 1,
  });
  const didDragRef = useRef(false);
  const [pixiReady, setPixiReady] = useState(false);
  const [spriteError, setSpriteError] = useState<string | null>(null);

  selectedRoomIdRef.current = selectedRoomId;
  onRoomClickRef.current = onRoomClick;
  floorRef.current = floor;
  activeUserIdRef.current = activeUserId;

  const computeIdealCamera = (focusRoom?: RoomDTO | null) => {
    const app = appRef.current;
    const currentFloor = floorRef.current;
    if (!app || !currentFloor) return null;

    const width = app.screen.width;
    const height = app.screen.height;
    if (width <= 0 || height <= 0) return null;

    const bounds = computeFloorIsoBounds(currentFloor);
    const contentWidth = Math.max(1, bounds.maxX - bounds.minX);
    const contentHeight = Math.max(1, bounds.maxY - bounds.minY);
    const padX = width < 480 ? 12 : readOnly ? 20 : 24;
    const padY = height < 360 ? 10 : readOnly ? 16 : 20;

    const fitScale = Math.min(
      (width - padX * 2) / contentWidth,
      (height - padY * 2) / contentHeight,
    );
    const clampedFit = Math.max(0.38, Math.min(1.65, fitScale));

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    if (focusRoom && !readOnly) {
      const roomCenter = getRoomCenterIso(focusRoom);
      const focusScale = Math.min(1.55, Math.max(clampedFit, clampedFit * 1.12));
      // Combina centro do andar com leve deslocamento suave para a sala selecionada (contexto preservado)
      const targetIsoX = centerX * 0.55 + roomCenter.x * 0.45;
      const targetIsoY = centerY * 0.55 + roomCenter.y * 0.45;
      return {
        scale: focusScale,
        x: Math.round(width / 2 - targetIsoX * focusScale),
        y: Math.round(height / 2 - targetIsoY * focusScale),
      };
    }

    return {
      scale: clampedFit,
      x: Math.round(width / 2 - centerX * clampedFit),
      y: Math.round(height / 2 - centerY * clampedFit),
    };
  };

  const applyCameraImmediate = (x: number, y: number, scale: number) => {
    const world = worldRef.current;
    if (!world) return;
    world.scale.set(scale);
    world.position.set(Math.round(x), Math.round(y));
    cameraScaleRef.current = scale;

    for (const handle of roomHandlesRef.current) {
      updateRoomLabelScaleAndLod(handle, scale);
    }
  };

  const animateCameraTo = (targetX: number, targetY: number, targetScale: number) => {
    const world = worldRef.current;
    if (!world) return;

    if (prefersReducedMotion()) {
      cameraTweenRef.current.active = false;
      applyCameraImmediate(targetX, targetY, targetScale);
      return;
    }

    cameraTweenRef.current = {
      active: true,
      elapsed: 0,
      duration: 0.25,
      startX: world.position.x,
      startY: world.position.y,
      startScale: world.scale.x || 1,
      targetX,
      targetY,
      targetScale,
    };
  };

  const fitCameraToFloor = (resetPan = true, animate = false) => {
    const ideal = computeIdealCamera(null);
    if (!ideal) return;

    if (resetPan) {
      panOffsetRef.current = { x: 0, y: 0 };
      if (animate) {
        animateCameraTo(ideal.x, ideal.y, ideal.scale);
      } else {
        cameraTweenRef.current.active = false;
        applyCameraImmediate(ideal.x, ideal.y, ideal.scale);
      }
      return;
    }

    const app = appRef.current;
    const currentFloor = floorRef.current;
    if (!app || !currentFloor) return;
    const bounds = computeFloorIsoBounds(currentFloor);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const scale = cameraScaleRef.current;
    cameraTweenRef.current.active = false;
    applyCameraImmediate(
      app.screen.width / 2 - centerX * scale + panOffsetRef.current.x,
      app.screen.height / 2 - centerY * scale + panOffsetRef.current.y,
      scale,
    );
  };

  const applyZoom = (factor: number) => {
    cameraScaleRef.current = Math.max(0.4, Math.min(2.2, cameraScaleRef.current * factor));
    fitCameraToFloor(false, false);
  };

  const spawnTileRipple = (room: RoomDTO) => {
    if (prefersReducedMotion() || !rippleLayerRef.current) return;
    const g = new Graphics();
    rippleLayerRef.current.addChild(g);
    ripplesRef.current.push({
      graphics: g,
      room,
      elapsed: 0,
      duration: 0.38,
    });
  };

  // Inicialização única do Application PixiJS v8 (StrictMode-safe)
  useEffect(() => {
    const containerEl = hostRef.current;
    if (!containerEl) return;

    let destroyed = false;
    const app = new Application();

    const init = async () => {
      await app.init({
        resizeTo: containerEl,
        background: backgroundHex,
        antialias: false,
        roundPixels: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      });

      if (destroyed) {
        app.destroy(true, { children: true });
        return;
      }

      containerEl.innerHTML = '';
      app.canvas.style.display = 'block';
      app.canvas.style.width = '100%';
      app.canvas.style.height = '100%';
      app.canvas.style.imageRendering = 'pixelated';
      containerEl.appendChild(app.canvas);

      const world = new Container();
      world.label = 'iso-world';

      const roomLayer = new Container();
      roomLayer.label = 'rooms-layer';

      const rippleLayer = new Container();
      rippleLayer.label = 'ripple-layer';

      world.addChild(roomLayer, rippleLayer);
      app.stage.addChild(world);

      appRef.current = app;
      worldRef.current = world;
      roomLayerRef.current = roomLayer;
      rippleLayerRef.current = rippleLayer;

      try {
        const textures = await loadTechnicianSprites();
        if (destroyed) {
          app.destroy(true, { children: true });
          return;
        }
        const avatarManager = new AvatarLayerManager(textures);
        world.addChild(avatarManager.container);
        avatarManagerRef.current = avatarManager;
      } catch (err) {
        setSpriteError(
          err instanceof Error ? err.message : 'Falha ao carregar sprites dos técnicos.',
        );
      }

      // Loop 60fps: seno suave ~1.8s para alertas OPEN, easing de câmera ~250ms, ripple no tile e avatares
      let elapsedSeconds = 0;
      app.ticker.add((ticker) => {
        const dt = Math.min(0.1, ticker.deltaMS / 1000);
        elapsedSeconds += dt;

        const reducedMotion = prefersReducedMotion();
        // Seno suave de período ~1.8s (2*PI / 1.8 ≈ 3.49 rad/s) — sem piscar brusco
        const pulseWave01 = reducedMotion ? 0.9 : 0.5 + 0.5 * Math.sin(elapsedSeconds * 3.5);

        for (const handle of roomHandlesRef.current) {
          if (handle.alertMeta.kind === 'OPEN') {
            updateRoomPulse(
              handle,
              handle.room.id === selectedRoomIdRef.current,
              pulseWave01,
            );
          }
        }

        // Camera easing (~250ms)
        const tween = cameraTweenRef.current;
        if (tween.active) {
          tween.elapsed = Math.min(tween.duration, tween.elapsed + dt);
          const t = tween.duration > 0 ? tween.elapsed / tween.duration : 1;
          const eased = 1 - Math.pow(1 - t, 3);
          const curX = tween.startX + (tween.targetX - tween.startX) * eased;
          const curY = tween.startY + (tween.targetY - tween.startY) * eased;
          const curScale = tween.startScale + (tween.targetScale - tween.startScale) * eased;
          applyCameraImmediate(curX, curY, curScale);
          if (t >= 1) {
            tween.active = false;
          }
        }

        // Tile click ripples
        if (ripplesRef.current.length > 0) {
          const remaining: ActiveRipple[] = [];
          for (const ripple of ripplesRef.current) {
            ripple.elapsed += dt;
            const progress = Math.min(1, ripple.elapsed / ripple.duration);
            const [n, e, s, w] = getRoomCorners(
              ripple.room.isoX,
              ripple.room.isoY,
              ripple.room.isoWidth,
              ripple.room.isoHeight,
            );
            const cx = (n.x + s.x) / 2;
            const cy = (n.y + s.y) / 2;
            const expand = 0.6 + progress * 0.45;
            const pts = [n, e, s, w].flatMap((p) => [
              cx + (p.x - cx) * expand,
              cy + (p.y - cy) * expand,
            ]);

            ripple.graphics.clear();
            ripple.graphics.poly(pts).stroke({
              width: 3 * (1 - progress * 0.5),
              color: 0x1fb6a6,
              alpha: (1 - progress) * 0.9,
            });

            if (progress < 1) {
              remaining.push(ripple);
            } else {
              ripple.graphics.parent?.removeChild(ripple.graphics);
              ripple.graphics.destroy();
            }
          }
          ripplesRef.current = remaining;
        }

        avatarManagerRef.current?.tick(dt, elapsedSeconds);
      });

      setPixiReady(true);
    };

    void init();

    // Pan e zoom no modo operacional
    let isPointerDown = false;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      if (readOnly) return;
      isPointerDown = true;
      isDragging = false;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      panOriginX = panOffsetRef.current.x;
      panOriginY = panOffsetRef.current.y;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (!isPointerDown || readOnly) return;
      const dx = ev.clientX - dragStartX;
      const dy = ev.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 6) {
        isDragging = true;
        didDragRef.current = true;
      }
      if (isDragging) {
        panOffsetRef.current = {
          x: panOriginX + dx,
          y: panOriginY + dy,
        };
        fitCameraToFloor(false, false);
      }
    };

    const handlePointerUp = () => {
      isPointerDown = false;
      setTimeout(() => {
        isDragging = false;
        didDragRef.current = false;
      }, 50);
    };

    const handleWheel = (ev: WheelEvent) => {
      if (readOnly) return;
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.1 : 0.91;
      applyZoom(factor);
    };

    containerEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    containerEl.addEventListener('wheel', handleWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (appRef.current) {
        appRef.current.resize();
        fitCameraToFloor(true, false);
      }
    });
    resizeObserver.observe(containerEl);

    return () => {
      destroyed = true;
      resizeObserver.disconnect();
      containerEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      containerEl.removeEventListener('wheel', handleWheel);

      roomHandlesRef.current = [];
      ripplesRef.current = [];
      avatarManagerRef.current = null;
      worldRef.current = null;
      roomLayerRef.current = null;
      rippleLayerRef.current = null;

      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
      setPixiReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgroundHex, readOnly]);

  // Re-renderiza o andar e sincroniza avatares sempre que os dados mudam
  useEffect(() => {
    if (!pixiReady || !roomLayerRef.current || !floor) return;

    const roomLayer = roomLayerRef.current;
    const removed = roomLayer.removeChildren();
    for (const child of removed) {
      child.destroy({ children: true });
    }

    const platform = drawFloorPlatform(floor);
    roomLayer.addChild(platform);

    const alertMap = buildRoomAlertMap(handoffs);
    const hasSelectionOnFloor =
      !readOnly && selectedRoomId !== null && floor.rooms.some((r) => r.id === selectedRoomId);

    const sortedRooms = [...floor.rooms].sort(
      (a, b) => a.isoX + a.isoY - (b.isoX + b.isoY),
    );

    const handles: RenderedRoomHandle[] = [];
    for (const room of sortedRooms) {
      const alertMeta = alertMap.get(room.id) ?? {
        kind: 'NONE' as const,
        openCount: 0,
        inProgressCount: 0,
        oldestOpenCreatedAt: null,
      };
      const handle = buildRoomVisual(room, {
        alertMeta,
        isSelected: room.id === selectedRoomId,
        hasSelectionOnFloor,
        readOnly,
        onSelect: (clickedRoom) => {
          if (didDragRef.current) return;
          spawnTileRipple(clickedRoom);
          onRoomClickRef.current?.(clickedRoom);
        },
      });
      updateRoomLabelScaleAndLod(handle, cameraScaleRef.current);
      handles.push(handle);
      roomLayer.addChild(handle.container);
    }

    roomHandlesRef.current = handles;
    avatarManagerRef.current?.sync(
      floor.rooms,
      activeUserId,
      userUpdatedAt,
      hasSelectionOnFloor ? selectedRoomId : null,
    );
  }, [pixiReady, floor, handoffs, selectedRoomId, activeUserId, userUpdatedAt, readOnly]);

  // Ajusta câmera ao trocar de andar ou terminar inicialização
  const floorId = floor?.id ?? null;
  useEffect(() => {
    if (pixiReady && floorId) {
      fitCameraToFloor(true, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixiReady, floorId]);

  // Easing de câmera (~250ms) ao focar ou desfocar uma sala no modo operacional
  useEffect(() => {
    if (!pixiReady || !floor || readOnly) return;
    const focusRoom = selectedRoomId
      ? floor.rooms.find((r) => r.id === selectedRoomId) ?? null
      : null;
    const ideal = computeIdealCamera(focusRoom);
    if (ideal) {
      panOffsetRef.current = { x: 0, y: 0 };
      animateCameraTo(ideal.x, ideal.y, ideal.scale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId]);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[4px] border-2 border-line"
      style={{ backgroundColor: backgroundHex }}
    >
      <div ref={hostRef} className="h-full w-full touch-none select-none" />

      {spriteError && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-[3px] border-2 border-warn bg-ink-900 px-2.5 py-1 text-xs text-warn">
          {spriteError}
        </div>
      )}

      {/* Barra superior do mapa (modo operacional) */}
      {!readOnly && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            {onToggleClickToMove && (
              <button
                type="button"
                onClick={onToggleClickToMove}
                className={`btn-hard inline-flex items-center gap-1.5 border-2 px-2.5 py-1 text-xs font-semibold transition ${
                  clickToMoveEnabled
                    ? 'border-accent bg-ink-900 text-accent hover:bg-ink-800'
                    : 'border-line bg-ink-900 text-slate-300 hover:border-slate-500'
                }`}
                title="Alternar comportamento ao tocar em uma sala"
              >
                <MousePointerClick className="h-3.5 w-3.5" />
                {clickToMoveEnabled ? 'Toque = mover e abrir' : 'Toque = só abrir'}
              </button>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-0.5 rounded-[3px] border-2 border-line bg-ink-900 p-0.5">
            <button
              type="button"
              onClick={() => applyZoom(1.16)}
              className="rounded-[2px] p-1.5 text-slate-300 transition hover:bg-ink-800 hover:text-white"
              title="Aproximar"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => applyZoom(0.86)}
              className="rounded-[2px] p-1.5 text-slate-300 transition hover:bg-ink-800 hover:text-white"
              title="Afastar"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fitCameraToFloor(true, true)}
              className="rounded-[2px] p-1.5 text-slate-300 transition hover:bg-ink-800 hover:text-white"
              title="Centralizar andar"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Legenda de estados do piso (cor + glifo) */}
      <div
        className={`pointer-events-none absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2.5 rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-1 ${
          readOnly ? 'text-xs' : 'text-[11px]'
        }`}
      >
        {(
          [
            { key: 'HANDOFF_ALERT', glyph: '!', hex: VISUAL_STATE_COLORS.HANDOFF_ALERT.hex, label: 'Aberta' },
            { key: 'PREP_PENDING', glyph: '◆', hex: VISUAL_STATE_COLORS.PREP_PENDING.hex, label: 'Preparo TI' },
            { key: 'TECH_ACTIVE', glyph: '▲', hex: VISUAL_STATE_COLORS.TECH_ACTIVE.hex, label: 'Em atuação' },
            { key: 'FREE', glyph: '○', hex: '#64748B', label: 'Livre' },
          ] as const
        ).map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1 font-medium text-slate-200">
            <span className="font-mono-num text-xs font-bold" style={{ color: item.hex }}>
              {item.glyph}
            </span>
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
