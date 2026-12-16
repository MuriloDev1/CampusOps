import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CheckSquare,
  Edit3,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_CATEGORY_LABELS,
  type CreateKnowledgePayload,
  type FloorWithRoomsDTO,
  type KnowledgeCategory,
  type KnowledgeEntryDTO,
  type UpdateKnowledgePayload,
} from '@campusops/shared';

interface KnowledgeAssistantProps {
  open: boolean;
  entries: KnowledgeEntryDTO[];
  floors: FloorWithRoomsDTO[];
  initialRoomId?: string | null;
  focusEntryId?: string | null;
  busyAction: string | null;
  onClose: () => void;
  onFocusRoom: (roomId: string, floorId: string) => void;
  onCreate: (input: Omit<CreateKnowledgePayload, 'userId'>) => Promise<KnowledgeEntryDTO | null>;
  onUpdate: (
    id: string,
    input: Omit<UpdateKnowledgePayload, 'userId'>,
  ) => Promise<KnowledgeEntryDTO | null>;
  onDelete: (id: string) => Promise<boolean>;
}

const ORDERED_CATEGORIES: KnowledgeCategory[] = [
  'FORMATTING',
  'TROUBLESHOOTING',
  'ROOM_SETUP',
  'NETWORK_INFRA',
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDayMonth(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function KnowledgeAssistant({
  open,
  entries,
  floors,
  initialRoomId = null,
  focusEntryId = null,
  busyAction,
  onClose,
  onFocusRoom,
  onCreate,
  onUpdate,
  onDelete,
}: KnowledgeAssistantProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<KnowledgeCategory | 'ALL'>('ALL');
  const [roomFilterId, setRoomFilterId] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnowledgeEntryDTO | null>(null);

  // Campos do formulário criar/editar
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KnowledgeCategory>('TROUBLESHOOTING');
  const [problemSummary, setProblemSummary] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [roomId, setRoomId] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setRoomFilterId(initialRoomId ?? null);
    if (focusEntryId) {
      setQuery('');
      setCategoryFilter('ALL');
      setRoomFilterId(null);
    }
  }, [open, initialRoomId, focusEntryId]);

  const allRooms = useMemo(() => {
    const list: Array<{ id: string; code: string; name: string; floorName: string }> = [];
    for (const floor of floors) {
      for (const room of floor.rooms) {
        list.push({ id: room.id, code: room.code, name: room.name, floorName: floor.name });
      }
    }
    return list.sort((a, b) => a.code.localeCompare(b.code));
  }, [floors]);

  const filteredEntries = useMemo(() => {
    const qNorm = normalizeText(query);
    const terms = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

    const matched = entries.filter((entry) => {
      if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) return false;
      if (roomFilterId && entry.roomId !== roomFilterId) return false;
      if (terms.length === 0) return true;

      const haystack = normalizeText(
        [
          entry.title,
          entry.problemSummary,
          entry.tags.join(' '),
          entry.steps.join(' '),
          entry.room?.code ?? '',
          entry.room?.name ?? '',
          KNOWLEDGE_CATEGORY_LABELS[entry.category],
        ].join(' '),
      );
      return terms.every((t) => haystack.includes(t));
    });

    if (focusEntryId) {
      return [...matched].sort((a, b) => (a.id === focusEntryId ? -1 : b.id === focusEntryId ? 1 : 0));
    }
    return matched;
  }, [entries, query, categoryFilter, roomFilterId, focusEntryId]);

  if (!open) return null;

  const openCreateForm = () => {
    setEditingEntry(null);
    setTitle('');
    setCategory('TROUBLESHOOTING');
    setProblemSummary('');
    setStepsText('');
    setTagsText('');
    setRoomId(initialRoomId ?? '');
    setFormOpen(true);
  };

  const openEditForm = (entry: KnowledgeEntryDTO) => {
    setEditingEntry(entry);
    setTitle(entry.title);
    setCategory(entry.category);
    setProblemSummary(entry.problemSummary);
    setStepsText(entry.steps.join('\n'));
    setTagsText(entry.tags.join(', '));
    setRoomId(entry.roomId ?? '');
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const steps = stepsText
      .split(/\r?\n/)
      .map((s) => s.replace(/^\d+[.)]\s*/, '').trim())
      .filter(Boolean);
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (!title.trim() || !problemSummary.trim() || steps.length === 0) return;

    const payload = {
      title: title.trim(),
      category,
      problemSummary: problemSummary.trim(),
      steps,
      tags,
      roomId: roomId || null,
    };

    const result = editingEntry
      ? await onUpdate(editingEntry.id, payload)
      : await onCreate(payload);

    if (result) {
      setFormOpen(false);
      setEditingEntry(null);
    }
  };

  const toggleStep = (entryId: string, idx: number) => {
    const key = `${entryId}:${idx}`;
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetChecklist = (entry: KnowledgeEntryDTO) => {
    setCheckedSteps((prev) => {
      const next = { ...prev };
      entry.steps.forEach((_, idx) => {
        delete next[`${entry.id}:${idx}`];
      });
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="panel-surface flex h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-b-none sm:h-[85vh] sm:rounded-[4px]">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-line bg-ink-950 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[3px] border-2 border-accent bg-ink-900">
              <BookOpen className="h-4 w-4 text-accent" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white sm:text-base">
                Manual &amp; Assistente TI
              </h2>
              <p className="text-[11px] text-slate-400">
                Runbooks vivos e soluções colaborativas da equipe ({entries.length})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!formOpen && (
              <button
                type="button"
                onClick={openCreateForm}
                className="btn-hard inline-flex items-center gap-1.5 border-2 border-accent bg-accent px-2.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Nova Solução / Procedimento</span>
                <span className="sm:hidden">Novo Guia</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-[3px] border-2 border-line bg-ink-900 p-1.5 text-slate-300 transition hover:border-slate-400 hover:text-white"
              title="Fechar Assistente TI"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {formOpen ? (
          /* Formulário de Criação / Edição */
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                {editingEntry ? 'Editar Procedimento' : 'Nova Solução / Procedimento'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingEntry(null);
                }}
                className="text-xs font-semibold text-slate-400 hover:text-white"
              >
                Voltar à lista
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">Título *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Formatação Padrão — Laboratório Jobs"
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Categoria</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                >
                  {ORDERED_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {KNOWLEDGE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Sala vinculada (opcional)
                </label>
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                >
                  <option value="">Geral (todas as salas)</option>
                  {allRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name} ({r.floorName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Sintomas / Contexto *
                </label>
                <input
                  type="text"
                  required
                  value={problemSummary}
                  onChange={(e) => setProblemSummary(e.target.value)}
                  placeholder="Quando usar este procedimento ou qual problema ele resolve?"
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Passo a passo (1 passo por linha) *
                </label>
                <textarea
                  required
                  rows={6}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  placeholder={
                    'Conectar pendrive PXE na porta traseira...\nSelecionar imagem LAB-WIN11...\nValidar VS Code e KODU...'
                  }
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs leading-relaxed text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Tags de busca (separadas por vírgula)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="formatacao, lab, imagem, kodu, projetor"
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-auto flex items-center justify-end gap-2 border-t-2 border-line pt-3">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingEntry(null);
                }}
                className="btn-hard border-2 border-line bg-ink-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction?.startsWith('knowledge:')}
                className="btn-hard border-2 border-accent bg-accent px-4 py-2 text-xs font-bold text-ink-950 hover:bg-accent-strong disabled:opacity-60"
              >
                {editingEntry ? 'Salvar Alterações' : 'Publicar Guia'}
              </button>
            </div>
          </form>
        ) : (
          /* Busca tipo Assistente + Lista de Runbooks com Checklist Interativo */
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
            {/* Campo de consulta rápida estilo assistente */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-accent" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Qual o problema ou procedimento? Ex: formatação lab, projetor, áudio..."
                className="w-full rounded-[3px] border-2 border-line bg-ink-950 py-2.5 pr-9 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Chips de categorias rápidas */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setRoomFilterId(null);
                }}
                className={`rounded-[3px] border-2 px-2.5 py-1 text-[11px] font-bold transition ${
                  categoryFilter === 'ALL' && !roomFilterId
                    ? 'border-accent bg-accent text-ink-950'
                    : 'border-line bg-ink-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                Todos ({entries.length})
              </button>
              {ORDERED_CATEGORIES.map((cat) => {
                const count = entries.filter((e) => e.category === cat).length;
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-[3px] border-2 px-2.5 py-1 text-[11px] font-bold transition ${
                      active
                        ? 'border-accent bg-ink-800 text-white'
                        : 'border-line bg-ink-900 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {KNOWLEDGE_CATEGORY_LABELS[cat]} ({count})
                  </button>
                );
              })}
              {roomFilterId && (
                <button
                  type="button"
                  onClick={() => setRoomFilterId(null)}
                  className="inline-flex items-center gap-1 rounded-[3px] border border-accent bg-ink-800 px-2 py-1 text-[11px] font-bold text-accent"
                >
                  Filtro de sala ativo
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Respostas estruturadas com checklist interativo */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {filteredEntries.length === 0 ? (
                <div className="panel-inset p-6 text-center">
                  <BookOpen className="mx-auto mb-2 h-7 w-7 text-slate-500" />
                  <p className="text-xs font-semibold text-slate-300">
                    Nenhum guia encontrado para “{query || 'este filtro'}”.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="btn-hard mt-3 inline-flex items-center gap-1.5 border-2 border-accent bg-accent px-3 py-1.5 text-xs font-bold text-ink-950"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Registrar nova solução
                  </button>
                </div>
              ) : (
                filteredEntries.map((entry) => {
                  const completedCount = entry.steps.reduce(
                    (sum, _, idx) => sum + (checkedSteps[`${entry.id}:${idx}`] ? 1 : 0),
                    0,
                  );
                  const authorName =
                    (entry.updatedBy?.name ?? entry.createdBy?.name ?? 'TI').split(' ')[0];
                  const isFocused = focusEntryId === entry.id;

                  return (
                    <article
                      key={entry.id}
                      className={`rounded-[4px] border-2 bg-ink-900 p-3.5 ${
                        isFocused ? 'border-accent' : 'border-line'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-[2px] border border-accent/50 bg-ink-950 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                              {KNOWLEDGE_CATEGORY_LABELS[entry.category]}
                            </span>
                            {entry.room && (
                              <button
                                type="button"
                                onClick={() => {
                                  onFocusRoom(entry.room!.id, entry.room!.floorId);
                                  onClose();
                                }}
                                className="font-mono-num inline-flex items-center gap-1 rounded-[2px] border border-line bg-ink-950 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-accent"
                              >
                                <MapPin className="h-2.5 w-2.5 text-accent" />
                                {entry.room.code}
                              </button>
                            )}
                          </div>
                          <h3 className="font-display mt-1.5 text-sm font-bold text-white sm:text-base">
                            {entry.title}
                          </h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                            {entry.problemSummary}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(entry)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-accent hover:text-white"
                            title="Editar procedimento"
                          >
                            <Edit3 className="h-3 w-3 text-accent" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={busyAction === `knowledge:${entry.id}`}
                            onClick={() => {
                              if (window.confirm(`Remover o guia "${entry.title}"?`)) {
                                void onDelete(entry.id);
                              }
                            }}
                            className="rounded-[3px] border border-line bg-ink-800 p-1 text-slate-400 hover:border-alert hover:text-alert disabled:opacity-50"
                            title="Remover guia"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Checklist interativo de passos */}
                      <div className="mt-3 rounded-[3px] border border-line bg-ink-950 p-2.5">
                        <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono-num font-bold text-slate-300">
                            Checklist · {completedCount}/{entry.steps.length} concluído(s)
                          </span>
                          {completedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => resetChecklist(entry)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-accent"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reiniciar
                            </button>
                          )}
                        </div>

                        <ol className="space-y-1.5">
                          {entry.steps.map((step, idx) => {
                            const done = Boolean(checkedSteps[`${entry.id}:${idx}`]);
                            return (
                              <li key={`${entry.id}-step-${idx}`}>
                                <button
                                  type="button"
                                  onClick={() => toggleStep(entry.id, idx)}
                                  className={`flex w-full items-start gap-2 rounded-[2px] px-1.5 py-1 text-left text-xs transition hover:bg-ink-800/80 ${
                                    done ? 'text-slate-500 line-through' : 'text-slate-100'
                                  }`}
                                >
                                  {done ? (
                                    <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
                                  ) : (
                                    <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                                  )}
                                  <span className="font-mono-num shrink-0 font-bold text-accent">
                                    {idx + 1}.
                                  </span>
                                  <span className="leading-snug">{step}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      </div>

                      {/* Rodapé: tags + autor e data de atualização */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex flex-wrap gap-1">
                          {entry.tags.map((tag) => (
                            <span
                              key={tag}
                              className="font-mono-num rounded-[2px] border border-line bg-ink-950 px-1.5 py-0.5 text-slate-400"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <span className="text-slate-400">
                          Atualizado por <strong className="text-slate-200">{authorName}</strong> em{' '}
                          <span className="font-mono-num">{formatDayMonth(entry.updatedAt)}</span>
                        </span>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
