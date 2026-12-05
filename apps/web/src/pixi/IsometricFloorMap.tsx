import { useEffect, useRef, useState } from 'react';
import { Application, Container } from 'pixi.js';
import { LocateFixed, MousePointerClick, ZoomIn, ZoomOut } from 'lucide-react';
import type { FloorWithRoomsDTO, RoomDTO } from '@campusops/shared';
import { AvatarLayerManager, loadTechnicianSprites } from './AvatarRenderer.js';
import { VISUAL_STATE_COLORS, gridToIso } from './iso.js';
import {
  buildRoomVisual,
  drawFloorPlatform,
  updateRoomPulse,
  type RenderedRoomHandle,
} from './roomRenderer.js';

interface IsometricFloorMapProps {
  floor: FloorWithRoomsDTO | null;
  selectedRoomId: string | null;
  activeUserId: string | null;
  readOnly?: boolean;
  clickToMoveEnabled?: boolean;
  onToggleClickToMove?: () => void;
  onRoomClick?: (room: RoomDTO) => void;
  backgroundHex?: string;
}

export function IsometricFloorMap({
  floor,
  selectedRoomId,
  activeUserId,
  readOnly = false,
  clickToMoveEnabled = true,
  onToggleClickToMove,
  onRoomClick,
  backgroundHex = '#0f172a',
}: IsometricFloorMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const roomLayerRef = useRef<Container | null>(null);
  const avatarManagerRef = useRef<AvatarLayerManager | null>(null);
  const roomHandlesRef = useRef<RenderedRoomHandle[]>([]);
  const selectedRoomIdRef = useRef<string | null>(selectedRoomId);
  const onRoomClickRef = useRef(onRoomClick);
  const floorRef = useRef(floor);
  const activeUserIdRef = useRef(activeUserId);

  const cameraScaleRef = useRef(1);
  const panOffsetRef = useRef({ x: 0, y: 0 });
  const didDragRef = useRef(false);
  const [pixiReady, setPixiReady] = useState(false);
  const [spriteError, setSpriteError] = useState<string | null>(null);

  selectedRoomIdRef.current = selectedRoomId;
  onRoomClickRef.current = onRoomClick;
  floorRef.current = floor;
  activeUserIdRef.current = activeUserId;

  const fitCameraToFloor = (resetPan = true) => {
    const app = appRef.current;
    const world = worldRef.current;
    const currentFloor = floorRef.current;
    if (!app || !world || !currentFloor) return;

    const width = app.screen.width;
    const height = app.screen.height;
    if (width <= 0 || height <= 0) return;

    const north = gridToIso(0, 0);
    const east = gridToIso(currentFloor.gridCols, 0);
    const south = gridToIso(currentFloor.gridCols, currentFloor.gridRows);
    const west = gridToIso(0, currentFloor.gridRows);

    const minX = west.x - 42;
    const maxX = east.x + 42;
    const minY = north.y - 108; // espaço para paredes + balões acima das cabeças
    const maxY = south.y + 42;

    const contentWidth = maxX - minX;
    const contentHeight = maxY - minY;
    const padding = readOnly ? 24 : 28;

    const fitScale = Math.min(
      (width - padding * 2) / contentWidth,
      (height - padding * 2) / contentHeight,
    );
    const clampedScale = Math.max(0.45, Math.min(1.6, fitScale));

    if (resetPan) {
      cameraScaleRef.current = clampedScale;
      panOffsetRef.current = { x: 0, y: 0 };
    }

    const activeScale = cameraScaleRef.current;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    world.scale.set(activeScale);
    world.position.set(
      width / 2 - centerX * activeScale + panOffsetRef.current.x,
      height / 2 - centerY * activeScale + panOffsetRef.current.y,
    );
  };

  const applyZoom = (factor: number) => {
    cameraScaleRef.current = Math.max(0.45, Math.min(2.2, cameraScaleRef.current * factor));
    fitCameraToFloor(false);
  };

  // Inicialização única do Application PixiJS v8 (seguro contra React StrictMode)
  useEffect(() => {
    const containerEl = hostRef.current;
    if (!containerEl) return;

    let destroyed = false;
    const app = new Application();

    const init = async () => {
      await app.init({
        resizeTo: containerEl,
        background: backgroundHex,
        antialias: true,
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
      containerEl.appendChild(app.canvas);

      const world = new Container();
      world.label = 'iso-world';
      const roomLayer = new Container();
      roomLayer.label = 'rooms-layer';
      world.addChild(roomLayer);
      app.stage.addChild(world);

      appRef.current = app;
      worldRef.current = world;
      roomLayerRef.current = roomLayer;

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

      // Loop 60fps para pulsação de alertas de passagem de turno e deslizamento suave dos avatares
      let elapsedSeconds = 0;
      app.ticker.add((ticker) => {
        const dt = Math.min(0.1, ticker.deltaMS / 1000);
        elapsedSeconds += dt;
        const pulseWave01 = 0.5 + 0.5 * Math.sin(elapsedSeconds * 5.2);

        for (const handle of roomHandlesRef.current) {
          if (handle.visualState === 'HANDOFF_ALERT') {
            updateRoomPulse(
              handle,
              handle.room.id === selectedRoomIdRef.current,
              pulseWave01,
            );
          }
        }

        avatarManagerRef.current?.tick(dt, elapsedSeconds);
      });

      setPixiReady(true);
    };

    void init();

    // Pan (arrastar mapa) e zoom com roda do mouse no modo operacional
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
        fitCameraToFloor(false);
      }
    };

    const handlePointerUp = () => {
      isPointerDown = false;
      // Limpa o flag de drag no próximo frame para distinguir clique de arrasto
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
        fitCameraToFloor(true);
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
      avatarManagerRef.current = null;
      worldRef.current = null;
      roomLayerRef.current = null;

      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
      setPixiReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgroundHex, readOnly]);

  // Re-renderiza o andar e sincroniza avatares sempre que os dados mudam em tempo real
  useEffect(() => {
    if (!pixiReady || !roomLayerRef.current || !floor) return;

    const roomLayer = roomLayerRef.current;
    const removed = roomLayer.removeChildren();
    for (const child of removed) {
      child.destroy({ children: true });
    }

    const platform = drawFloorPlatform(floor.gridCols, floor.gridRows);
    roomLayer.addChild(platform);

    // Ordena salas por profundidade isométrica (isoX + isoY) para oclusão correta das paredes
    const sortedRooms = [...floor.rooms].sort(
      (a, b) => a.isoX + a.isoY - (b.isoX + b.isoY),
    );

    const handles: RenderedRoomHandle[] = [];
    for (const room of sortedRooms) {
      const handle = buildRoomVisual(room, {
        isSelected: room.id === selectedRoomId,
        readOnly,
        onSelect: (clickedRoom) => {
          if (didDragRef.current) return;
          onRoomClickRef.current?.(clickedRoom);
        },
      });
      handles.push(handle);
      roomLayer.addChild(handle.container);
    }

    roomHandlesRef.current = handles;
    avatarManagerRef.current?.sync(floor.rooms, activeUserId);
  }, [pixiReady, floor, selectedRoomId, activeUserId, readOnly]);

  // Ajusta câmera ao trocar de andar ou terminar inicialização do PixiJS
  const floorId = floor?.id ?? null;
  useEffect(() => {
    if (pixiReady && floorId) {
      fitCameraToFloor(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixiReady, floorId]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0f172a]">
      <div ref={hostRef} className="h-full w-full touch-none select-none" />

      {spriteError && (
        <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-amber-500/40 bg-amber-950/85 px-3 py-1.5 text-xs text-amber-200">
          {spriteError}
        </div>
      )}

      {/* Barra superior do mapa (modo operacional) */}
      {!readOnly && (
        <div className="pointer-events-none absolute top-3 right-3 left-3 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            {onToggleClickToMove && (
              <button
                type="button"
                onClick={onToggleClickToMove}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition ${
                  clickToMoveEnabled
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                    : 'border-slate-700 bg-slate-900/85 text-slate-300 hover:bg-slate-800'
                }`}
                title="Alternar entre movimentação imediata em 1 clique ou apenas inspecionar sala"
              >
                <MousePointerClick className="h-3.5 w-3.5" />
                {clickToMoveEnabled ? '1-Clique: Mover & Abrir' : '1-Clique: Só Inspecionar'}
              </button>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/85 p-1 shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={() => applyZoom(1.16)}
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              title="Aproximar"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => applyZoom(0.86)}
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              title="Afastar"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fitCameraToFloor(true)}
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              title="Centralizar andar"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Legenda de estados do piso */}
      <div
        className={`pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/80 px-3 py-1.5 backdrop-blur-md ${
          readOnly ? 'text-xs' : 'text-[11px]'
        }`}
      >
        {(Object.keys(VISUAL_STATE_COLORS) as Array<keyof typeof VISUAL_STATE_COLORS>).map(
          (stateKey) => {
            const item = VISUAL_STATE_COLORS[stateKey];
            return (
              <span key={stateKey} className="inline-flex items-center gap-1.5 text-slate-200">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    stateKey === 'HANDOFF_ALERT' ? 'animate-pulse' : ''
                  }`}
                  style={{ backgroundColor: item.hex }}
                />
                {item.label}
              </span>
            );
          },
        )}
      </div>
    </div>
  );
}
