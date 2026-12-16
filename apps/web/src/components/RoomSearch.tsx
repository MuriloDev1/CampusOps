import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, User, X } from 'lucide-react';
import type { FloorWithRoomsDTO, RoomDTO, UserDTO } from '@campusops/shared';
import { STATUS_PRESENTATION } from '../lib/statusTokens.js';
import { getBuildingTheme } from '../pixi/buildingTheme.js';

interface RoomSearchProps {
  floors: FloorWithRoomsDTO[];
  users: UserDTO[];
  onSelectRoom: (room: RoomDTO, floor: FloorWithRoomsDTO) => void;
}

function normalizeQuery(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function RoomSearch({ floors, users, onSelectRoom }: RoomSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const roomIndex = useMemo(() => {
    const items: Array<{ room: RoomDTO; floor: FloorWithRoomsDTO; haystack: string }> = [];
    for (const floor of floors) {
      for (const room of floor.rooms) {
        items.push({
          room,
          floor,
          haystack: normalizeQuery(`${room.code} ${room.name} ${room.block} ${floor.name}`),
        });
      }
    }
    return items;
  }, [floors]);

  const roomById = useMemo(() => {
    const map = new Map<string, { room: RoomDTO; floor: FloorWithRoomsDTO }>();
    for (const entry of roomIndex) {
      map.set(entry.room.id, { room: entry.room, floor: entry.floor });
    }
    return map;
  }, [roomIndex]);

  const normQuery = normalizeQuery(query);

  const matchingUsers = useMemo(() => {
    if (!normQuery) return [];
    return users
      .filter((u) => {
        const roomLabel = u.currentRoom ? `${u.currentRoom.code} ${u.currentRoom.name}` : '';
        return normalizeQuery(`${u.name} ${u.username} ${roomLabel}`).includes(normQuery);
      })
      .slice(0, 4);
  }, [users, normQuery]);

  const matchingRooms = useMemo(() => {
    if (!normQuery) return [];
    return roomIndex
      .filter((entry) => entry.haystack.includes(normQuery))
      .sort((a, b) => {
        const aCode = normalizeQuery(a.room.code);
        const bCode = normalizeQuery(b.room.code);
        const aExact = aCode === normQuery ? 0 : aCode.startsWith(normQuery) ? 1 : 2;
        const bExact = bCode === normQuery ? 0 : bCode.startsWith(normQuery) ? 1 : 2;
        return aExact - bExact || a.room.code.localeCompare(b.room.code);
      })
      .slice(0, 8);
  }, [roomIndex, normQuery]);

  const handlePickRoom = (room: RoomDTO, floor: FloorWithRoomsDTO) => {
    onSelectRoom(room, floor);
    setQuery('');
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-hard inline-flex items-center gap-1.5 border-2 border-line bg-ink-900/95 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition hover:border-accent hover:text-white"
        title="Buscar sala ou técnico"
        aria-label="Buscar sala ou técnico"
      >
        <Search className="h-3.5 w-3.5 text-accent" />
        <span className="hidden sm:inline">Buscar</span>
      </button>
    );
  }

  return (
    <div className="w-[260px] max-w-[calc(100vw-48px)] rounded-[4px] border-2 border-accent bg-ink-950/95 shadow-[4px_4px_0px_#04070D] sm:w-[300px]">
      <div className="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-accent" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
            } else if (e.key === 'Enter') {
              const firstRoom = matchingRooms[0];
              if (firstRoom) {
                handlePickRoom(firstRoom.room, firstRoom.floor);
                return;
              }
              const firstUser = matchingUsers[0];
              if (firstUser?.currentRoomId) {
                const loc = roomById.get(firstUser.currentRoomId);
                if (loc) handlePickRoom(loc.room, loc.floor);
              }
            }
          }}
          placeholder="Buscar sala (A1.11) ou técnico…"
          className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setQuery('');
          }}
          className="rounded-[2px] p-0.5 text-slate-400 hover:text-white"
          title="Fechar busca"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {normQuery.length > 0 && (
        <div className="max-h-[240px] overflow-y-auto p-1.5">
          {matchingRooms.length === 0 && matchingUsers.length === 0 ? (
            <p className="px-2 py-3 text-center text-[11px] text-slate-400">
              Nenhuma sala ou técnico encontrado.
            </p>
          ) : (
            <div className="space-y-1">
              {matchingUsers.map((u) => {
                const loc = u.currentRoomId ? roomById.get(u.currentRoomId) : null;
                const pres = STATUS_PRESENTATION[u.status];
                return (
                  <button
                    key={`user-${u.id}`}
                    type="button"
                    disabled={!loc}
                    onClick={() => loc && handlePickRoom(loc.room, loc.floor)}
                    className="flex w-full items-center justify-between gap-2 rounded-[3px] border border-transparent bg-ink-900 px-2 py-1.5 text-left transition hover:border-accent hover:bg-ink-800 disabled:opacity-50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <User className="h-3.5 w-3.5 shrink-0 text-onsite" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{u.name}</p>
                        <p className="truncate text-[10px] text-slate-400">
                          {pres.glyph} {pres.shortLabel}
                          {loc ? ` · ${loc.room.code} (${loc.floor.name})` : ' · Sem sala'}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}

              {matchingRooms.map(({ room, floor }) => {
                const theme = getBuildingTheme(room.block);
                return (
                  <button
                    key={`room-${room.id}`}
                    type="button"
                    onClick={() => handlePickRoom(room, floor)}
                    className="flex w-full items-center justify-between gap-2 rounded-[3px] border border-transparent bg-ink-900 px-2 py-1.5 text-left transition hover:border-accent hover:bg-ink-800"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                      <div className="min-w-0">
                        <p className="font-mono-num truncate text-xs font-bold text-white">
                          {room.code}
                          <span className="font-sans font-normal text-slate-400">
                            {' '}
                            · {room.name}
                          </span>
                        </p>
                        <p className="truncate text-[10px] text-slate-400">
                          {floor.name} · {room.block}
                        </p>
                      </div>
                    </div>
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
