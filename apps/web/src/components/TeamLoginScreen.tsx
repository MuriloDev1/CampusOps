import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Delete,
  KeyRound,
  Monitor,
  Radio,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthMemberDTO, UserDTO, UserRole } from '@campusops/shared';
import {
  createAuthMember,
  fetchAuthMembers,
  loginWithPin,
  setStoredAuthSession,
} from '../lib/api.js';
import { MiniAvatar } from './MiniAvatar.js';

interface TeamLoginScreenProps {
  onAuthenticated: (user: UserDTO, token: string) => void;
  onOpenKiosk: () => void;
}

function roleLabel(role: UserRole): string {
  return role === 'ADMIN' ? 'Admin TI' : 'Técnico TI';
}

export function TeamLoginScreen({ onAuthenticated, onOpenKiosk }: TeamLoginScreenProps) {
  const [members, setMembers] = useState<AuthMemberDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMember, setSelectedMember] = useState<AuthMemberDTO | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [submittingPin, setSubmittingPin] = useState(false);

  const [creatingMember, setCreatingMember] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('TECHNICIAN');
  const [newEmail, setNewEmail] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [savingMember, setSavingMember] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAuthMembers();
      setMembers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar equipe.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const submitPin = useCallback(
    async (member: AuthMemberDTO, code: string) => {
      setSubmittingPin(true);
      setPinError(null);
      try {
        const res = await loginWithPin({ userId: member.id, pin: code });
        setStoredAuthSession(res.token, res.user.id);
        onAuthenticated(res.user, res.token);
      } catch (err) {
        setPin('');
        setPinError(err instanceof Error ? err.message : 'PIN incorreto. Tente novamente.');
      } finally {
        setSubmittingPin(false);
      }
    },
    [onAuthenticated],
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (!selectedMember || submittingPin) return;
      setPinError(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          void submitPin(selectedMember, next);
        }
        return next;
      });
    },
    [selectedMember, submittingPin, submitPin],
  );

  const handleBackspace = useCallback(() => {
    if (submittingPin) return;
    setPinError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [submittingPin]);

  // Suporte a teclado físico quando o teclado PIN estiver aberto
  useEffect(() => {
    if (!selectedMember) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' && !submittingPin) {
        setSelectedMember(null);
        setPin('');
        setPinError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMember, submittingPin, handleDigit, handleBackspace]);

  const handleCreateMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setCreateError('Informe o nome do técnico.');
      return;
    }
    setSavingMember(true);
    setCreateError(null);
    try {
      const created = await createAuthMember({
        name: newName.trim(),
        role: newRole,
        email: newEmail.trim() || null,
      });
      setMembers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNewName('');
      setNewEmail('');
      setNewRole('TECHNICIAN');
      setCreatingMember(false);
      // Já abre o teclado de criação de PIN para o novo técnico entrar na hora
      setSelectedMember(created);
      setPin('');
      setPinError(null);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erro ao cadastrar técnico.');
    } finally {
      setSavingMember(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-ink-950 text-slate-100 select-none">
      {/* Topo */}
      <header className="border-b-2 border-line bg-ink-900 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[3px] border-2 border-accent bg-ink-950">
              <Radio className="h-5 w-5 text-accent" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                CampusOps
              </h1>
              <p className="text-[11px] text-slate-400">Acesso rápido da equipe de TI</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenKiosk}
            className="btn-hard inline-flex items-center gap-1.5 border-2 border-line bg-ink-950 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-accent hover:text-accent"
          >
            <Monitor className="h-3.5 w-3.5" />
            Modo Kiosk (TV)
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {/* Tela 2: Teclado Numérico de PIN */}
        {selectedMember ? (
          <div className="panel-surface mx-auto w-full max-w-sm p-5">
            <button
              type="button"
              disabled={submittingPin}
              onClick={() => {
                setSelectedMember(null);
                setPin('');
                setPinError(null);
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar para equipe
            </button>

            <div className="flex flex-col items-center text-center">
              <MiniAvatar
                config={selectedMember.avatarConfig}
                fallbackColor={selectedMember.avatarColor}
                size={64}
                cropHead={true}
              />
              <h2 className="font-display mt-3 text-lg font-bold text-white">
                {selectedMember.name}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-accent">
                <KeyRound className="h-3.5 w-3.5" />
                {selectedMember.hasPin
                  ? 'Digite seu PIN de 4 dígitos'
                  : 'Primeiro acesso · Crie seu PIN de 4 dígitos'}
              </p>

              {/* Indicadores dos 4 dígitos */}
              <div className="mt-4 flex items-center gap-3">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = idx < pin.length;
                  return (
                    <span
                      key={idx}
                      className={`h-4 w-4 rounded-full border-2 transition ${
                        filled
                          ? 'scale-110 border-accent bg-accent'
                          : pinError
                            ? 'border-alert bg-ink-950'
                            : 'border-line bg-ink-950'
                      }`}
                    />
                  );
                })}
              </div>

              {pinError && (
                <p className="mt-3 rounded-[3px] border border-alert/60 bg-alert/10 px-3 py-1.5 text-xs font-bold text-alert">
                  {pinError}
                </p>
              )}

              {/* Teclado numérico grande (mobile-first) */}
              <div className="mt-5 grid w-full grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={submittingPin}
                    onClick={() => handleDigit(digit)}
                    className="btn-hard font-mono-num flex h-14 items-center justify-center border-2 border-line bg-ink-900 text-xl font-bold text-white transition hover:border-accent hover:bg-ink-800 active:scale-95 disabled:opacity-50"
                  >
                    {digit}
                  </button>
                ))}
                <div />
                <button
                  type="button"
                  disabled={submittingPin}
                  onClick={() => handleDigit('0')}
                  className="btn-hard font-mono-num flex h-14 items-center justify-center border-2 border-line bg-ink-900 text-xl font-bold text-white transition hover:border-accent hover:bg-ink-800 active:scale-95 disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={submittingPin || pin.length === 0}
                  onClick={handleBackspace}
                  className="btn-hard flex h-14 items-center justify-center border-2 border-line bg-ink-950 text-slate-300 transition hover:border-slate-400 hover:text-white active:scale-95 disabled:opacity-40"
                  title="Apagar dígito"
                >
                  <Delete className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        ) : creatingMember ? (
          /* Tela 3: Cadastro Rápido de Novo Técnico */
          <div className="panel-surface mx-auto w-full max-w-md p-5">
            <div className="mb-4 flex items-center justify-between border-b-2 border-line pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-accent" />
                <h2 className="font-display text-base font-bold text-white">Novo Técnico</h2>
              </div>
              <button
                type="button"
                onClick={() => setCreatingMember(false)}
                className="rounded-[3px] border border-line bg-ink-900 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateMember(e)} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Ana Paula Silva"
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Cargo</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['TECHNICIAN', 'ADMIN'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setNewRole(r)}
                      className={`rounded-[3px] border-2 px-3 py-2 text-xs font-bold transition ${
                        newRole === r
                          ? 'border-accent bg-ink-800 text-white'
                          : 'border-line bg-ink-950 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      {roleLabel(r)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  E-mail (opcional)
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="tecnico@escola.edu.br"
                  className="w-full rounded-[3px] border-2 border-line bg-ink-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
                />
              </div>

              {createError && (
                <p className="rounded-[3px] border border-alert/60 bg-alert/10 px-3 py-2 text-xs font-bold text-alert">
                  {createError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingMember}
                  onClick={() => setCreatingMember(false)}
                  className="btn-hard border-2 border-line bg-ink-800 px-3.5 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="btn-hard inline-flex items-center gap-1.5 border-2 border-accent bg-accent px-4 py-2 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {savingMember ? 'Cadastrando…' : 'Cadastrar e criar PIN'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* Tela 1: Grade de Seleção da Equipe */
          <div>
            <div className="mb-5 text-center">
              <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                Quem está operando agora?
              </h2>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                Toque no seu perfil e informe seu PIN de 4 dígitos
              </p>
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : error ? (
              <div className="panel-surface mx-auto max-w-md border-alert p-5 text-center">
                <p className="text-sm font-bold text-alert">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadMembers()}
                  className="btn-hard mt-3 border-2 border-accent bg-accent px-4 py-1.5 text-xs font-bold text-ink-950"
                >
                  Tentar novamente
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      setSelectedMember(member);
                      setPin('');
                      setPinError(null);
                    }}
                    className="panel-surface group flex flex-col items-center gap-2.5 p-4 text-center transition hover:border-accent hover:bg-ink-800 active:scale-[0.98]"
                  >
                    <MiniAvatar
                      config={member.avatarConfig}
                      fallbackColor={member.avatarColor}
                      size={56}
                      cropHead={true}
                    />
                    <div className="min-w-0 w-full">
                      <p className="font-display truncate text-sm font-bold text-white group-hover:text-accent">
                        {member.name}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                        {roleLabel(member.role)}
                      </p>
                    </div>
                    {!member.hasPin && (
                      <span className="rounded-[2px] border border-accent/50 bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                        Criar PIN
                      </span>
                    )}
                  </button>
                ))}

                {/* Botão + Novo Técnico */}
                <button
                  type="button"
                  onClick={() => {
                    setCreateError(null);
                    setCreatingMember(true);
                  }}
                  className="flex flex-col items-center justify-center gap-2 rounded-[4px] border-2 border-dashed border-line bg-ink-900/60 p-4 text-center text-slate-300 transition hover:border-accent hover:bg-ink-900 hover:text-accent"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-line bg-ink-950">
                    <UserPlus className="h-5 w-5" />
                  </div>
                  <span className="font-display text-xs font-bold">+ Novo Técnico</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

interface TeamManagerModalProps {
  open: boolean;
  onClose: () => void;
  onMemberCreated: () => void;
}

export function TeamManagerModal({ open, onClose, onMemberCreated }: TeamManagerModalProps) {
  const [members, setMembers] = useState<AuthMemberDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('TECHNICIAN');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void fetchAuthMembers()
      .then((list) => setMembers(list))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const created = await createAuthMember({
        name: name.trim(),
        role,
        email: email.trim() || null,
      });
      setMembers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
      setEmail('');
      setRole('TECHNICIAN');
      onMemberCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar técnico.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="panel-surface flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden select-none">
        <div className="flex items-center justify-between border-b-2 border-line bg-ink-950 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" />
            <div>
              <h2 className="font-display text-base font-bold text-white">Gerenciar Equipe</h2>
              <p className="text-xs text-slate-400">
                Cadastre novos técnicos para acesso rápido por PIN
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[3px] border-2 border-line bg-ink-800 p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-3 rounded-[4px] border-2 border-line bg-ink-950 p-3.5"
          >
            <h3 className="font-display flex items-center gap-1.5 text-xs font-bold text-accent">
              <UserPlus className="h-4 w-4" />
              Adicionar técnico à equipe
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome completo *"
                className="rounded-[3px] border-2 border-line bg-ink-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="rounded-[3px] border-2 border-line bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white focus:border-accent focus:outline-none"
              >
                <option value="TECHNICIAN">Técnico TI</option>
                <option value="ADMIN">Admin TI</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail (opcional)"
                className="flex-1 rounded-[3px] border-2 border-line bg-ink-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="btn-hard inline-flex shrink-0 items-center gap-1.5 border-2 border-accent bg-accent px-3.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {saving ? 'Salvando…' : 'Adicionar'}
              </button>
            </div>
            {error && <p className="text-xs font-bold text-alert">{error}</p>}
          </form>

          <div>
            <h3 className="font-display mb-2 text-xs font-bold text-slate-300">
              Equipe ativa ({members.length})
            </h3>
            {loading ? (
              <p className="text-xs text-slate-400">Carregando…</p>
            ) : (
              <div className="space-y-1.5">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-[3px] border border-line bg-ink-950 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MiniAvatar
                        config={m.avatarConfig}
                        fallbackColor={m.avatarColor}
                        size={32}
                        cropHead={true}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{m.name}</p>
                        <p className="truncate text-[11px] text-slate-400">
                          {roleLabel(m.role)}
                          {m.email ? ` · ${m.email}` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] px-2 py-0.5 text-[10px] font-bold ${
                        m.hasPin
                          ? 'bg-ok/15 text-ok'
                          : 'border border-accent/40 bg-accent/10 text-accent'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {m.hasPin ? 'PIN ativo' : '1º acesso'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
