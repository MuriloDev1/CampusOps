import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Application, Container, Graphics, TextureStyle } from 'pixi.js';
import { FileText, LocateFixed, MousePointerClick, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ROOM_EQUIPMENT_LABELS,
  type FloorWithRoomsDTO,
  type RoomDTO,
  type ShiftHandoffDTO,
  type UserSummaryDTO,
} from '@campusops/shared';
import {
  STATUS_PRESENTATION,
  getHandoffAgeInfo,
  prefersReducedMotion,
} from '../lib/statusTokens.js';
import { AvatarLayerManager, loadTechnicianSprites } from './AvatarRenderer.js';
import {
  VISUAL_STATE_COLORS,
  buildRoomAlertMap,
  computeBuildingBlockLabels,
  computeRoomsIsoBounds,
  filterAndSpaceFloorRooms,
  getRoomCenterIso,
  getRoomCorners,
  getRoomVisualState,
  getRoomsForBuildingFocus,
  resolveRoomAvatarPosition,
  resolveSpreadRoomPositions,
  type BuildingBlockBounds,
  type RoomAlertMeta,
} from './iso.js';
import {
  buildRoomVisual,
  drawFloorPlatform,
  updateRoomPulse,
  type RenderedRoomHandle,
} from './roomRenderer.js';

TextureStyle.defaultOptions.scaleMode = 'nearest';

const CLOSE_ZOOM_THRESHOLD = 1.35;
const MEDIUM_ZOOM_THRESHOLD = 0.62;
const HIGH_ZOOM_THRESHOLD = 0.92;

type ZoomLodLevel = 'low' | 'medium' | 'high';

function getZoomLod(scale: number): ZoomLodLevel {
  if (scale < MEDIUM_ZOOM_THRESHOLD) return 'low';
  if (scale < HIGH_ZOOM_THRESHOLD) return 'medium';
  return 'high';
}

interface IsometricFloorMapProps {
  floor: FloorWithRoomsDTO | null;
  handoffs: ShiftHandoffDTO[];
  selectedRoomId: string | null;
  activeUserId: string | null;
  userUpdatedAt?: Record<string, number>;
  buildingFilterId?: string | null;
  readOnly?: boolean;
  clickToMoveEnabled?: boolean;
  onToggleClickToMove?: () => void;
  onRoomClick?: (room: RoomDTO) => void;
  onOpenRoomDetails?: (room: RoomDTO) => void;
  onBackgroundClick?: () => void;
  backgroundHex?: string;
  /** Slot opcional para barra de busca (RoomSearch) sobreposta ao canvas */
  topOverlaySlot?: ReactNode;
  /** Token incremental para disparar pulso visual de ~2s na sala selecionada (ex.: resultado de busca) */
  pulseRoomToken?: number;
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

interface RoomOverlayModel {
  room: RoomDTO;
  displayCode: string;
  detailLine: string;
  borderHex: string;
  isSelected: boolean;
  isRelevantStatus: boolean;
  priority: number;
  labelWorldX: number;
  labelWorldY: number;
  alertMeta: RoomAlertMeta;
  pinWorldX: number;
  pinWorldY: number;
}

interface AvatarOverlayModel {
  user: UserSummaryDTO;
  roomId: string;
  firstName: string;
  accentHex: string;
  statusGlyph: string;
  statusColorHex: string;
  bubbleText: string | null;
  fallbackWorldX: number;
  fallbackWorldY: number;
}

function getRoomDisplayCode(code: string): string {
  return code === 'AUDITORIO' ? 'AUDITÓRIO' : code;
}

function getRoomDetailLine(room: RoomDTO): string {
  const equip =
    room.equipment === 'TV'
      ? 'TV'
      : room.equipment === 'PROJECTOR'
        ? 'Projetor'
        : 'Lousa';
  const mob =
    room.type === 'COMPUTER_LAB'
      ? 'PCs'
      : room.type === 'AUDITORIUM'
        ? 'Auditório'
        : room.type === 'TI_BASE'
          ? 'Base TI'
          : 'Carteiras';
  return `${equip} · ${mob}`;
}

export function IsometricFloorMap({
  floor,
  handoffs,
  selectedRoomId,
  activeUserId,
  userUpdatedAt = {},
  buildingFilterId = 'ALL',
  readOnly = false,
  clickToMoveEnabled = true,
  onToggleClickToMove,
  onRoomClick,
  onOpenRoomDetails,
  onBackgroundClick,
  backgroundHex = '#080C14',
  topOverlaySlot,
  pulseRoomToken = 0,
}: IsometricFloorMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const roomLayerRef = useRef<Container | null>(null);
  const rippleLayerRef = useRef<Container | null>(null);
  const avatarManagerRef = useRef<AvatarLayerManager | null>(null);
  const roomHandlesRef = useRef<RenderedRoomHandle[]>([]);
  const ripplesRef = useRef<ActiveRipple[]>([]);

  // Refs DOM para atualização 60fps via translate3d sem re-renderizar React
  const blockLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const roomLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const roomLeaderElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const alertPinElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const avatarLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const selectedRoomIdRef = useRef<string | null>(selectedRoomId);
  const onRoomClickRef = useRef(onRoomClick);
  const onBackgroundClickRef = useRef(onBackgroundClick);
  const floorRef = useRef(floor);
  const activeUserIdRef = useRef(activeUserId);

  // Mantém TODOS os prédios do andar renderizados; buildingFilterId enquadra a câmera sem esconder os demais
  const visibleRooms = useMemo<RoomDTO[]>(() => {
    if (!floor) return [];
    return filterAndSpaceFloorRooms(floor, buildingFilterId, false);
  }, [floor, buildingFilterId]);

  const visibleRoomsRef = useRef<RoomDTO[]>(visibleRooms);
  visibleRoomsRef.current = visibleRooms;
  const buildingFilterIdRef = useRef<string | null>(buildingFilterId);
  buildingFilterIdRef.current = buildingFilterId;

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
  const isCloseZoomRef = useRef(false);
  const zoomLodRef = useRef<ZoomLodLevel>('high');

  const [pixiReady, setPixiReady] = useState(false);
  const [isCloseZoom, setIsCloseZoom] = useState(false);
  const [zoomLod, setZoomLod] = useState<ZoomLodLevel>('high');
  const [spriteError, setSpriteError] = useState<string | null>(null);

  selectedRoomIdRef.current = selectedRoomId;
  onRoomClickRef.current = onRoomClick;
  onBackgroundClickRef.current = onBackgroundClick;
  floorRef.current = floor;
  activeUserIdRef.current = activeUserId;

  // Modelos declarativos para o overlay HTML/CSS nítido
  const { blockOverlays, roomOverlays, avatarOverlays } = useMemo<{
    blockOverlays: BuildingBlockBounds[];
    roomOverlays: RoomOverlayModel[];
    avatarOverlays: AvatarOverlayModel[];
  }>(() => {
    if (!floor || visibleRooms.length === 0) {
      return { blockOverlays: [], roomOverlays: [], avatarOverlays: [] };
    }

    const alertMap = buildRoomAlertMap(handoffs);
    const blocksList = computeBuildingBlockLabels(visibleRooms, alertMap);

    const roomsList: RoomOverlayModel[] = [];
    const avatarsList: AvatarOverlayModel[] = [];

    for (const room of visibleRooms) {
      const alertMeta: RoomAlertMeta = alertMap.get(room.id) ?? {
        kind: 'NONE',
        openCount: 0,
        inProgressCount: 0,
        oldestOpenCreatedAt: null,
      };
      const visualState = getRoomVisualState(room, alertMeta);
      const [, east, south] = getRoomCorners(
        room.isoX,
        room.isoY,
        room.isoWidth,
        room.isoHeight,
      );

      const borderHex =
        alertMeta.kind === 'OPEN'
          ? '#FF4D5E'
          : alertMeta.kind === 'IN_PROGRESS'
            ? '#3AA0FF'
            : visualState === 'PREP_PENDING'
              ? '#FFB020'
              : visualState === 'TECH_ACTIVE'
                ? '#3AA0FF'
                : '#334155';

      const isSelected = !readOnly && room.id === selectedRoomId;
      const isRelevantStatus =
        alertMeta.kind === 'OPEN' ||
        alertMeta.kind === 'IN_PROGRESS' ||
        visualState === 'PREP_PENDING' ||
        visualState === 'TECH_ACTIVE';

      // Prioridade AABB: selecionada (0) > aberta (1) > em atuação/preparo (2) > demais (3)
      const priority = isSelected
        ? 0
        : alertMeta.kind === 'OPEN'
          ? 1
          : isRelevantStatus
            ? 2
            : 3;

      roomsList.push({
        room,
        displayCode: getRoomDisplayCode(room.code),
        detailLine: getRoomDetailLine(room),
        borderHex,
        isSelected,
        isRelevantStatus,
        priority,
        labelWorldX: south.x,
        labelWorldY: south.y - 4,
        alertMeta,
        pinWorldX: east.x - 8,
        pinWorldY: east.y - 40,
      });

      const occupants = room.users ?? [];
      if (occupants.length > 0) {
        const spreadTargets = resolveSpreadRoomPositions(room, occupants);
        for (const user of occupants) {
          const target =
            spreadTargets.get(user.id) ??
            resolveRoomAvatarPosition(room, user.spawnSlotIndex, 0);
          const pres = STATUS_PRESENTATION[user.status];
          const trimmedText = user.statusText?.trim() ?? '';
          // Balão de status apenas para técnico selecionado ou "Em Chamado" (IN_TICKET)
          const showFull =
            (user.id === activeUserId || user.status === 'IN_TICKET') && trimmedText.length > 0;

          avatarsList.push({
            user,
            roomId: room.id,
            firstName: user.name.trim().split(/\s+/)[0] ?? user.username,
            accentHex: user.avatarConfig?.shirtColor ?? user.avatarColor,
            statusGlyph: pres.glyph,
            statusColorHex: pres.colorHex,
            bubbleText: showFull
              ? trimmedText.length > 40
                ? `${trimmedText.slice(0, 39)}…`
                : trimmedText
              : null,
            fallbackWorldX: target.isoPos.x,
            fallbackWorldY: target.isoPos.y,
          });
        }
      }
    }

    return { blockOverlays: blocksList, roomOverlays: roomsList, avatarOverlays: avatarsList };
  }, [floor, visibleRooms, handoffs, selectedRoomId, activeUserId, readOnly]);

  const blockOverlaysRef = useRef(blockOverlays);
  const roomOverlaysRef = useRef(roomOverlays);
  const avatarOverlaysRef = useRef(avatarOverlays);
  blockOverlaysRef.current = blockOverlays;
  roomOverlaysRef.current = roomOverlays;
  avatarOverlaysRef.current = avatarOverlays;

  /**
   * Projeta coordenadas do mundo isométrico para coordenadas de tela (CSS pixels)
   * aplicando translate3d diretamente no DOM a 60fps + declutter em pixels reais de tela.
   */
  const syncOverlayPositions = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;

    const camX = world.position.x;
    const camY = world.position.y;
    const scale = world.scale.x || 1;

    // Atualiza LOD de 3 níveis + detalhe próximo somente ao cruzar limiares
    const nextClose = scale > CLOSE_ZOOM_THRESHOLD;
    if (nextClose !== isCloseZoomRef.current) {
      isCloseZoomRef.current = nextClose;
      setIsCloseZoom(nextClose);
    }
    const nextLod = getZoomLod(scale);
    if (nextLod !== zoomLodRef.current) {
      zoomLodRef.current = nextLod;
      setZoomLod(nextLod);
    }

    const occupiedBoxes: Array<{
      left: number;
      right: number;
      top: number;
      bottom: number;
    }> = [];

    // 0. Placas de fachada por prédio (prioridade máxima no AABB)
    for (const block of blockOverlaysRef.current) {
      const el = blockLabelElsRef.current.get(block.block);
      if (el) {
        const bx = Math.round(camX + block.labelWorldX * scale);
        const by = Math.round(camY + block.labelWorldY * scale);
        el.style.transform = `translate3d(${bx}px, ${by}px, 0) translate(-50%, -100%)`;
        const halfW = Math.max(48, block.facadeLabel.length * 4.5 + 16);
        occupiedBoxes.push({
          left: bx - halfW,
          right: bx + halfW,
          top: by - 26,
          bottom: by,
        });
      }
    }

    // 1. Etiquetas de sala com LOD (baixo/médio/alto) + colisão AABB por prioridade + leader line
    const prioritizedRooms = [...roomOverlaysRef.current].sort(
      (a, b) => a.priority - b.priority || a.labelWorldY - b.labelWorldY,
    );

    const candidateOffsets: ReadonlyArray<[number, number]> = [
      [0, 0],
      [0, -22],
      [0, 22],
      [-34, -14],
      [34, -14],
    ];

    for (const item of prioritizedRooms) {
      const labelEl = roomLabelElsRef.current.get(item.room.id);
      const leaderEl = roomLeaderElsRef.current.get(item.room.id);

      const visibleAtLod =
        item.isSelected ||
        (nextLod === 'high') ||
        (nextLod === 'medium' && item.isRelevantStatus);

      if (labelEl) {
        if (!visibleAtLod) {
          labelEl.style.opacity = '0';
          if (leaderEl) leaderEl.style.opacity = '0';
        } else {
          const sx = Math.round(camX + item.labelWorldX * scale);
          const sy = Math.round(camY + item.labelWorldY * scale);
          const halfW = Math.max(24, item.displayCode.length * 3.8 + 10);
          const halfH = isCloseZoomRef.current ? 15 : 10;

          let placedX = sx;
          let placedY = sy;
          let didPlace = false;

          for (const [ox, oy] of candidateOffsets) {
            const cx = sx + ox;
            const cy = sy + oy;
            const left = cx - halfW;
            const right = cx + halfW;
            const top = cy - halfH;
            const bottom = cy + halfH;

            const collides = occupiedBoxes.some(
              (b) => left < b.right + 4 && right > b.left - 4 && top < b.bottom + 3 && bottom > b.top - 3,
            );
            if (!collides) {
              placedX = cx;
              placedY = cy;
              didPlace = true;
              break;
            }
          }

          if (!didPlace && item.priority >= 3) {
            labelEl.style.opacity = '0';
            if (leaderEl) leaderEl.style.opacity = '0';
          } else {
            labelEl.style.opacity = '1';
            labelEl.style.transform = `translate3d(${placedX}px, ${placedY}px, 0) translate(-50%, -50%)`;
            occupiedBoxes.push({
              left: placedX - halfW,
              right: placedX + halfW,
              top: placedY - halfH,
              bottom: placedY + halfH,
            });

            if (leaderEl) {
              const dx = placedX - sx;
              const dy = placedY - sy;
              const dist = Math.hypot(dx, dy);
              if (dist > 6) {
                const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
                leaderEl.style.opacity = '0.85';
                leaderEl.style.width = `${Math.round(dist)}px`;
                leaderEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) rotate(${angleDeg.toFixed(1)}deg)`;
              } else {
                leaderEl.style.opacity = '0';
              }
            }
          }
        }
      }

      if (item.alertMeta.kind === 'OPEN') {
        const pinEl = alertPinElsRef.current.get(item.room.id);
        if (pinEl) {
          const px = Math.round(camX + item.pinWorldX * scale);
          const py = Math.round(camY + item.pinWorldY * scale);
          pinEl.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
        }
      }
    }

    // 2. Balões e pontos de status dos técnicos acima do avatar, respeitando AABB dos rótulos de sala
    const liveAnchors = avatarManagerRef.current?.getLiveAnchors();
    const projectedAvatars = avatarOverlaysRef.current.map((av) => {
      const live = liveAnchors?.get(av.user.id);
      const wx = live ? live.worldX : av.fallbackWorldX;
      const wy = live ? live.worldY : av.fallbackWorldY;
      const headClearancePx = Math.max(42, Math.round(64 * scale));
      return {
        av,
        sx: camX + wx * scale,
        sy: camY + wy * scale - headClearancePx,
      };
    });

    projectedAvatars.sort((a, b) => b.sy - a.sy || a.sx - b.sx);

    for (const item of projectedAvatars) {
      const el = avatarLabelElsRef.current.get(item.av.user.id);
      if (!el) continue;

      const hasBubble = Boolean(item.av.bubbleText);
      const isNamed =
        item.av.user.id === activeUserIdRef.current || item.av.user.status === 'IN_TICKET';
      const halfW = hasBubble ? 102 : isNamed ? 42 : 10;
      const boxH = hasBubble ? 52 : isNamed ? 24 : 16;
      let lift = 0;

      for (let attempt = 0; attempt < 6; attempt++) {
        const bottom = item.sy - lift;
        const top = bottom - boxH;
        const left = item.sx - halfW;
        const right = item.sx + halfW;

        const collides = occupiedBoxes.some(
          (b) => left < b.right + 6 && right > b.left - 6 && top < b.bottom + 6 && bottom > b.top - 6,
        );
        if (!collides) break;
        lift += 26;
      }

      const finalBottom = item.sy - lift;
      occupiedBoxes.push({
        left: item.sx - halfW,
        right: item.sx + halfW,
        top: finalBottom - boxH,
        bottom: finalBottom,
      });

      el.style.transform = `translate3d(${Math.round(item.sx)}px, ${Math.round(finalBottom)}px, 0) translate(-50%, -100%)`;
    }
  }, []);

  const syncOverlayPositionsRef = useRef(syncOverlayPositions);
  syncOverlayPositionsRef.current = syncOverlayPositions;

  const clampPanOffset = (
    rawPanX: number,
    rawPanY: number,
    scale: number,
  ): { x: number; y: number } => {
    const app = appRef.current;
    const currentFloor = floorRef.current;
    if (!app || !currentFloor) return { x: rawPanX, y: rawPanY };
    const bounds = computeRoomsIsoBounds(
      visibleRoomsRef.current,
      currentFloor.gridCols,
      currentFloor.gridRows,
      app.screen.width < 640,
    );
    const halfContentW = ((bounds.maxX - bounds.minX) * scale) / 2;
    const halfContentH = ((bounds.maxY - bounds.minY) * scale) / 2;
    const margin = 120;
    const maxPanX = Math.max(margin, halfContentW + app.screen.width * 0.25);
    const maxPanY = Math.max(margin, halfContentH + app.screen.height * 0.25);
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, rawPanX)),
      y: Math.max(-maxPanY, Math.min(maxPanY, rawPanY)),
    };
  };

  const computeIdealCamera = (
    focusRoom?: RoomDTO | null,
    overrideBuildingId?: string | null,
  ) => {
    const app = appRef.current;
    const currentFloor = floorRef.current;
    const allRooms = visibleRoomsRef.current;
    if (!app || !currentFloor) return null;

    const width = app.screen.width;
    const height = app.screen.height;
    if (width <= 0 || height <= 0) return null;

    const narrowViewport = width < 640;
    const targetBuilding =
      overrideBuildingId !== undefined ? overrideBuildingId : buildingFilterIdRef.current;
    const targetRooms = getRoomsForBuildingFocus(allRooms, targetBuilding);

    const bounds = computeRoomsIsoBounds(
      targetRooms,
      currentFloor.gridCols,
      currentFloor.gridRows,
      narrowViewport,
    );
    const contentWidth = Math.max(1, bounds.maxX - bounds.minX);
    const contentHeight = Math.max(1, bounds.maxY - bounds.minY);
    const padX = 24;
    const padY = 24;

    const fitScale = Math.min(
      (width - padX * 2) / contentWidth,
      (height - padY * 2) / contentHeight,
    );
    const clampedFit = Math.max(0.32, Math.min(1.65, fitScale));

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    if (focusRoom && !readOnly) {
      const roomCenter = getRoomCenterIso(focusRoom);
      const focusScale = Math.min(1.55, Math.max(clampedFit, Math.min(1.22, clampedFit * 1.15)));
      const targetIsoX = narrowViewport ? roomCenter.x : centerX * 0.25 + roomCenter.x * 0.75;
      const targetIsoY = narrowViewport ? roomCenter.y : centerY * 0.25 + roomCenter.y * 0.75;
      const verticalLift = narrowViewport ? -18 : 0;
      return {
        scale: focusScale,
        x: Math.round(width / 2 - targetIsoX * focusScale),
        y: Math.round(height / 2 + verticalLift - targetIsoY * focusScale),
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
    syncOverlayPositionsRef.current();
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
      duration: 0.3,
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
    const bounds = computeRoomsIsoBounds(
      visibleRoomsRef.current,
      currentFloor.gridCols,
      currentFloor.gridRows,
      app.screen.width < 640,
    );
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const scale = cameraScaleRef.current;
    const clamped = clampPanOffset(panOffsetRef.current.x, panOffsetRef.current.y, scale);
    panOffsetRef.current = clamped;
    cameraTweenRef.current.active = false;
    applyCameraImmediate(
      app.screen.width / 2 - centerX * scale + clamped.x,
      app.screen.height / 2 - centerY * scale + clamped.y,
      scale,
    );
  };

  const applyZoom = (factor: number) => {
    cameraScaleRef.current = Math.max(0.4, Math.min(2.2, cameraScaleRef.current * factor));
    fitCameraToFloor(false, false);
  };

  const spawnTileRipple = (room: RoomDTO, duration = 0.38) => {
    if (prefersReducedMotion() || !rippleLayerRef.current) return;
    const g = new Graphics();
    rippleLayerRef.current.addChild(g);
    ripplesRef.current.push({
      graphics: g,
      room,
      elapsed: 0,
      duration,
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
        antialias: true,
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
      containerEl.appendChild(app.canvas);

      const world = new Container();
      world.label = 'iso-world';

      const roomLayer = new Container();
      roomLayer.label = 'rooms-layer';

      const rippleLayer = new Container();
      rippleLayer.label = 'ripple-layer';

      world.addChild(roomLayer, rippleLayer);
      app.stage.addChild(world);

      // Clicar no fundo vazio do mapa limpa a sala selecionada imediatamente
      if (!readOnly) {
        app.stage.eventMode = 'static';
        app.stage.hitArea = app.screen;
        app.stage.on('pointertap', () => {
          if (!didDragRef.current) {
            onBackgroundClickRef.current?.();
          }
        });
      }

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

      let elapsedSeconds = 0;
      app.ticker.add((ticker) => {
        const dt = Math.min(0.1, ticker.deltaMS / 1000);
        elapsedSeconds += dt;

        const reducedMotion = prefersReducedMotion();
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
        // Mantém o overlay HTML sincronizado a 60fps durante animações de avatares e câmera
        syncOverlayPositionsRef.current();
      });

      setPixiReady(true);
    };

    void init();

    const activePointers = new Map<number, { x: number; y: number }>();
    let isDragging = false;
    let isPinching = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let pinchAnchorWorldX = 0;
    let pinchAnchorWorldY = 0;
    let lastTapAt = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    const getTwoPointers = (): [{ x: number; y: number }, { x: number; y: number }] | null => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return null;
      return [pts[0]!, pts[1]!];
    };

    const startPinchIfReady = () => {
      const pair = getTwoPointers();
      const world = worldRef.current;
      if (!pair || !world) return;
      const rect = containerEl.getBoundingClientRect();
      const [p1, p2] = pair;
      pinchStartDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      pinchStartScale = world.scale.x || cameraScaleRef.current || 1;
      const midX = (p1.x + p2.x) / 2 - rect.left;
      const midY = (p1.y + p2.y) / 2 - rect.top;
      pinchAnchorWorldX = (midX - world.position.x) / pinchStartScale;
      pinchAnchorWorldY = (midY - world.position.y) / pinchStartScale;
      isPinching = true;
      isDragging = false;
      didDragRef.current = true;
      cameraTweenRef.current.active = false;
    };

    const syncPanOffsetFromWorld = (worldX: number, worldY: number, scale: number) => {
      const currentApp = appRef.current;
      const currentFloor = floorRef.current;
      if (!currentApp || !currentFloor) return;
      const bounds = computeRoomsIsoBounds(
        visibleRoomsRef.current,
        currentFloor.gridCols,
        currentFloor.gridRows,
        currentApp.screen.width < 640,
      );
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;
      panOffsetRef.current = {
        x: worldX - (currentApp.screen.width / 2 - centerX * scale),
        y: worldY - (currentApp.screen.height / 2 - centerY * scale),
      };
    };

    const handlePointerDown = (ev: PointerEvent) => {
      if (readOnly) return;
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (activePointers.size >= 2) {
        startPinchIfReady();
        return;
      }

      isDragging = false;
      isPinching = false;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      panOriginX = panOffsetRef.current.x;
      panOriginY = panOffsetRef.current.y;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (readOnly || !activePointers.has(ev.pointerId)) return;
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (activePointers.size >= 2) {
        if (!isPinching) {
          startPinchIfReady();
          return;
        }
        const pair = getTwoPointers();
        if (!pair) return;
        const rect = containerEl.getBoundingClientRect();
        const [p1, p2] = pair;
        const curDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
        const curMidX = (p1.x + p2.x) / 2 - rect.left;
        const curMidY = (p1.y + p2.y) / 2 - rect.top;

        const nextScale = Math.max(
          0.35,
          Math.min(2.2, pinchStartScale * (curDist / pinchStartDist)),
        );
        const nextX = curMidX - pinchAnchorWorldX * nextScale;
        const nextY = curMidY - pinchAnchorWorldY * nextScale;

        cameraTweenRef.current.active = false;
        applyCameraImmediate(nextX, nextY, nextScale);
        syncPanOffsetFromWorld(nextX, nextY, nextScale);
        return;
      }

      if (isPinching) return;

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

    const handlePointerUp = (ev: PointerEvent) => {
      activePointers.delete(ev.pointerId);

      if (activePointers.size === 1) {
        // Transição suave de pinça (2 dedos) para arraste com o dedo restante
        const remaining = Array.from(activePointers.values())[0]!;
        isPinching = false;
        isDragging = false;
        dragStartX = remaining.x;
        dragStartY = remaining.y;
        panOriginX = panOffsetRef.current.x;
        panOriginY = panOffsetRef.current.y;
        return;
      }

      if (activePointers.size === 0) {
        const wasGesture = isDragging || isPinching;
        isPinching = false;

        // Duplo toque rápido recentra a câmera no andar/prédio ativo
        if (!wasGesture && !readOnly) {
          const now = Date.now();
          if (now - lastTapAt < 300 && Math.hypot(ev.clientX - lastTapX, ev.clientY - lastTapY) < 28) {
            lastTapAt = 0;
            fitCameraToFloor(true, true);
          } else {
            lastTapAt = now;
            lastTapX = ev.clientX;
            lastTapY = ev.clientY;
          }
        }

        setTimeout(() => {
          isDragging = false;
          didDragRef.current = false;
        }, 60);
      }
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
    window.addEventListener('pointercancel', handlePointerUp);
    containerEl.addEventListener('wheel', handleWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (appRef.current) {
        appRef.current.resize();
        if (!readOnly) {
          appRef.current.stage.hitArea = appRef.current.screen;
        }
        fitCameraToFloor(true, false);
      }
    });
    resizeObserver.observe(containerEl);

    // Pulso visual de ~2s na sala selecionada ao vir de uma busca (RoomSearch)
  useEffect(() => {
    if (!pixiReady || !selectedRoomId || pulseRoomToken <= 0) return;
    const target = visibleRooms.find((r) => r.id === selectedRoomId);
    if (!target) return;
    spawnTileRipple(target, 0.9);
    const t1 = window.setTimeout(() => spawnTileRipple(target, 0.9), 550);
    const t2 = window.setTimeout(() => spawnTileRipple(target, 0.9), 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseRoomToken]);

  return () => {
      destroyed = true;
      resizeObserver.disconnect();
      containerEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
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

  // Re-renderiza as ilhas/salas visíveis e sincroniza avatares sempre que os dados mudam
  useEffect(() => {
    if (!pixiReady || !roomLayerRef.current || !floor) return;

    const roomLayer = roomLayerRef.current;
    const removed = roomLayer.removeChildren();
    for (const child of removed) {
      child.destroy({ children: true });
    }

    const platform = drawFloorPlatform(visibleRooms);
    roomLayer.addChild(platform);

    const alertMap = buildRoomAlertMap(handoffs);

    const sortedRooms = [...visibleRooms].sort(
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
        isSelected: !readOnly && room.id === selectedRoomId,
        readOnly,
        onSelect: (clickedRoom) => {
          if (didDragRef.current) return;
          spawnTileRipple(clickedRoom);
          onRoomClickRef.current?.(clickedRoom);
        },
      });
      handles.push(handle);
      roomLayer.addChild(handle.container);
    }

    roomHandlesRef.current = handles;
    avatarManagerRef.current?.sync(visibleRooms, activeUserId);
    syncOverlayPositions();
  }, [pixiReady, floor, visibleRooms, handoffs, selectedRoomId, activeUserId, readOnly, syncOverlayPositions]);

  // Re-sincroniza overlay sempre que os elementos React do overlay forem montados/atualizados
  useEffect(() => {
    if (pixiReady) {
      syncOverlayPositions();
    }
  }, [pixiReady, blockOverlays, roomOverlays, avatarOverlays, isCloseZoom, zoomLod, syncOverlayPositions]);

  const floorId = floor?.id ?? null;
  useEffect(() => {
    if (pixiReady && floorId) {
      fitCameraToFloor(true, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixiReady, floorId]);

  // Enquadra suavemente ao trocar o filtro de prédio
  useEffect(() => {
    if (pixiReady && floorId) {
      fitCameraToFloor(true, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingFilterId]);

  useEffect(() => {
    if (!pixiReady || !floor || readOnly) return;
    const focusRoom = selectedRoomId
      ? visibleRooms.find((r) => r.id === selectedRoomId) ?? null
      : null;
    const ideal = computeIdealCamera(focusRoom);
    if (ideal) {
      panOffsetRef.current = { x: 0, y: 0 };
      animateCameraTo(ideal.x, ideal.y, ideal.scale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId]);

  // Pulso visual de ~2s na sala selecionada ao vir de uma busca (RoomSearch)
  useEffect(() => {
    if (!pixiReady || !selectedRoomId || pulseRoomToken <= 0) return;
    const target = visibleRooms.find((r) => r.id === selectedRoomId);
    if (!target) return;
    spawnTileRipple(target, 0.9);
    const t1 = window.setTimeout(() => spawnTileRipple(target, 0.9), 550);
    const t2 = window.setTimeout(() => spawnTileRipple(target, 0.9), 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseRoomToken]);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[4px] border-2 border-line"
      style={{ backgroundColor: backgroundHex }}
    >
      {/* Canvas WebGL PixiJS v8 */}
      <div ref={hostRef} className="h-full w-full touch-none select-none" />

      {/* Camada HTML/CSS screen-space nítida (fontes nativas sem borrado/serrilhado) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
        {/* 0. Placas de fachada por prédio ancoradas no canto frontal-esquerdo da plataforma */}
        {blockOverlays.map((block) => (
          <div
            key={`block-label-${block.block}`}
            ref={(el) => {
              if (el) blockLabelElsRef.current.set(block.block, el);
              else blockLabelElsRef.current.delete(block.block);
            }}
            className="absolute top-0 left-0 will-change-transform"
          >
            <div
              className={`font-display inline-flex items-center gap-2 whitespace-nowrap rounded-[3px] border-2 bg-ink-950/95 font-bold uppercase tracking-[0.12em] text-white shadow-[3px_3px_0px_#04070D] ${
                readOnly ? 'px-3.5 py-1.5 text-sm sm:text-base' : 'px-2.5 py-0.5 text-xs'
              }`}
              style={{
                borderColor: block.accentHex,
                borderLeftWidth: readOnly ? '6px' : '5px',
              }}
            >
              <span>{block.facadeLabel}</span>
              {block.pendingCount > 0 && (
                <span
                  className={`font-mono-num rounded-[2px] bg-alert font-bold tracking-normal text-ink-950 ${
                    readOnly ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[10px]'
                  }`}
                >
                  {block.pendingCount}!
                </span>
              )}
            </div>
          </div>
        ))}

        {/* 1. Etiquetas das salas com leader lines curtas quando deslocadas por colisão AABB */}
        {roomOverlays.map((item) => (
          <div key={`room-wrap-${item.room.id}`}>
            <div
              ref={(el) => {
                if (el) roomLeaderElsRef.current.set(item.room.id, el);
                else roomLeaderElsRef.current.delete(item.room.id);
              }}
              className="absolute top-0 left-0 h-[1.5px] origin-left bg-slate-400/75 will-change-transform"
              style={{ opacity: 0 }}
            />
            <div
              ref={(el) => {
                if (el) roomLabelElsRef.current.set(item.room.id, el);
                else roomLabelElsRef.current.delete(item.room.id);
              }}
              className="absolute top-0 left-0 transition-opacity duration-150 will-change-transform"
            >
              <div
                className={`rounded-[3px] px-1.5 py-0.5 text-center ${
                  item.isSelected
                    ? 'border-2 border-sky-400 bg-ink-800 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                    : 'border border-line/80 bg-ink-950/90 shadow-[2px_2px_0px_#04070D]'
                }`}
              >
                <div className="font-mono-num whitespace-nowrap text-[11px] font-bold leading-tight text-slate-100">
                  {item.displayCode}
                </div>
                {isCloseZoom && (
                  <div className="mt-0.5 whitespace-nowrap text-[9px] font-semibold leading-tight text-slate-300">
                    {item.detailLine}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* 2. Pins de alerta (! 24m) com haste ancorada no canto da parede da sala (longe dos bonecos) */}
        {roomOverlays
          .filter((item) => item.alertMeta.kind === 'OPEN')
          .map((item) => {
            const age = item.alertMeta.oldestOpenCreatedAt
              ? getHandoffAgeInfo(item.alertMeta.oldestOpenCreatedAt)
              : null;
            // Pulso visual de ~2s na sala selecionada ao vir de uma busca (RoomSearch)
  useEffect(() => {
    if (!pixiReady || !selectedRoomId || pulseRoomToken <= 0) return;
    const target = visibleRooms.find((r) => r.id === selectedRoomId);
    if (!target) return;
    spawnTileRipple(target, 0.9);
    const t1 = window.setTimeout(() => spawnTileRipple(target, 0.9), 550);
    const t2 = window.setTimeout(() => spawnTileRipple(target, 0.9), 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseRoomToken]);

  return (
              <div
                key={`alert-pin-${item.room.id}`}
                ref={(el) => {
                  if (el) alertPinElsRef.current.set(item.room.id, el);
                  else alertPinElsRef.current.delete(item.room.id);
                }}
                className="absolute top-0 left-0 flex flex-col items-center will-change-transform"
              >
                <div className="font-mono-num whitespace-nowrap rounded-[3px] border border-ink-950 bg-alert px-2 py-0.5 text-[11px] font-bold leading-tight text-ink-950 shadow-[2px_2px_0px_#04070D]">
                  ! {age ? age.label : ''}
                </div>
                <div className="h-3.5 w-[2px] bg-alert shadow-[1px_0px_0px_#080C14]" />
                <div className="h-2 w-2 rounded-full border border-ink-950 bg-alert" />
              </div>
            );
          })}

        {/* 3. Nameplates + Balões de status dos técnicos (com declutter em pixels reais de tela) */}
        {avatarOverlays.map((av) => (
          <div
            key={`avatar-label-${av.user.id}`}
            ref={(el) => {
              if (el) avatarLabelElsRef.current.set(av.user.id, el);
              else avatarLabelElsRef.current.delete(av.user.id);
            }}
            className="absolute top-0 left-0 flex flex-col items-center will-change-transform"
          >
            {av.bubbleText && (
              <div className="relative mb-1.5 max-w-[200px] rounded-[3px] border border-line bg-slate-100 px-2 py-0.5 text-center text-[11px] font-semibold leading-tight text-ink-950 shadow-[2px_2px_0px_#04070D]">
                <span className="block truncate">{av.bubbleText}</span>
                <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b border-line bg-slate-100" />
              </div>
            )}

            {/* Por padrão mostra apenas o ponto de status compacto; nome completo para técnico selecionado ou Em Chamado */}
            {av.user.id === activeUserId || av.user.status === 'IN_TICKET' ? (
              <div
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border bg-ink-950/95 px-1.5 py-0.5 shadow-[2px_2px_0px_#04070D]"
                style={{ borderColor: av.accentHex }}
              >
                <span
                  className="text-[10px] font-bold leading-none"
                  style={{ color: av.statusColorHex }}
                >
                  {av.statusGlyph}
                </span>
                <span className="font-display text-[11px] font-bold leading-tight text-slate-50">
                  {av.firstName}
                </span>
              </div>
            ) : (
              <span
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-ink-950 shadow-[1px_1px_0px_#04070D]"
                style={{ backgroundColor: av.statusColorHex }}
                title={`${av.firstName}`}
              />
            )}
          </div>
        ))}
      </div>

      {spriteError && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-[3px] border-2 border-warn bg-ink-900 px-2.5 py-1 text-xs text-warn">
          {spriteError}
        </div>
      )}

      {/* Barra superior do mapa (modo operacional) */}
      {!readOnly && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-start gap-2">
            {topOverlaySlot}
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
                {clickToMoveEnabled ? 'Toque = mover' : 'Toque = selecionar'}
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

      {/* Pílula flutuante compacta da sala selecionada (exibida apenas em mobile/tablet; desktop já exibe a ficha na lateral) */}
      {!readOnly &&
        selectedRoomId &&
        (() => {
          const selectedOverlay = roomOverlays.find((r) => r.room.id === selectedRoomId);
          if (!selectedOverlay) return null;
          const sr = selectedOverlay.room;
          const equipLabel = ROOM_EQUIPMENT_LABELS[sr.equipment];
          const openAlerts = selectedOverlay.alertMeta.openCount;
          const pendingPrep = sr.pendingPrepCount ?? 0;

          // Pulso visual de ~2s na sala selecionada ao vir de uma busca (RoomSearch)
  useEffect(() => {
    if (!pixiReady || !selectedRoomId || pulseRoomToken <= 0) return;
    const target = visibleRooms.find((r) => r.id === selectedRoomId);
    if (!target) return;
    spawnTileRipple(target, 0.9);
    const t1 = window.setTimeout(() => spawnTileRipple(target, 0.9), 550);
    const t2 = window.setTimeout(() => spawnTileRipple(target, 0.9), 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseRoomToken]);

  return (
            <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-10 flex items-center justify-between gap-2 rounded-[4px] border-2 border-sky-400/80 bg-ink-950/95 px-2.5 py-2 shadow-[0_6px_18px_rgba(4,7,13,0.85)] backdrop-blur-xs md:hidden">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-num text-xs font-bold text-white">
                    {selectedOverlay.displayCode}
                  </span>
                  <span className="text-[11px] text-slate-300">
                    · {equipLabel} · {sr.capacity} lug.
                  </span>
                  {openAlerts > 0 && (
                    <span className="font-mono-num rounded-[2px] bg-alert px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                      ! {openAlerts}
                    </span>
                  )}
                  {pendingPrep > 0 && (
                    <span className="font-mono-num rounded-[2px] bg-warn px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
                      ◆ TI
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {onOpenRoomDetails && (
                  <button
                    type="button"
                    onClick={() => onOpenRoomDetails(sr)}
                    className="btn-hard inline-flex items-center gap-1 border-2 border-accent bg-accent px-2.5 py-1 text-[11px] font-bold text-ink-950 transition hover:bg-accent-strong"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Ver ficha da sala
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onBackgroundClickRef.current?.()}
                  className="rounded-[3px] border border-line bg-ink-900 p-1 text-slate-400 transition hover:border-slate-400 hover:text-white"
                  title="Limpar seleção"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

      {/* Legenda de estados do piso (oculta no mobile quando a pílula da sala está ativa) */}
      <div
        className={`pointer-events-none absolute bottom-2.5 left-2.5 flex-wrap items-center gap-2.5 rounded-[3px] border-2 border-line bg-ink-950 px-2.5 py-1 ${
          readOnly ? 'flex text-xs' : selectedRoomId ? 'hidden text-[11px] md:flex' : 'flex text-[11px]'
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
