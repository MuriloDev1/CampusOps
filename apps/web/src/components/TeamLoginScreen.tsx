import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Delete,
  KeyRound,
  Lock,
  Monitor,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthMemberDTO, UserDTO, UserRole } from '@campusops/shared';
import {
  createAuthMember,
  deleteAuthMember,
  fetchAuthMembers,
  loginWithPin,
  setStoredAuthSession,
  updateAuthMember,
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
        {selectedMember ? (
          /* Teclado Numérico de PIN */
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
        ) : (
          /* Grade de Seleção da Equipe */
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
              <>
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
                      <div className="w-full min-w-0">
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
                </div>

                <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
                  <Lock className="h-3.5 w-3.5" />
                  Para cadastrar, remover técnicos ou resetar PIN, entre com um perfil{' '}
                  <strong className="text-slate-300">Admin TI</strong>.
                </p>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

interface TeamManagerModalProps {
  open: boolean;
  activeUser: UserDTO | null;
  onClose: () => void;
  onMemberChanged: () => void;
}

export function TeamManagerModal({
  open,
  activeUser,
  onClose,
  onMemberChanged,
}: TeamManagerModalProps) {
  const [members, setMembers] = useState<AuthMemberDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('TECHNICIAN');
  const [email, setEmail] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const isAdmin = activeUser?.role === 'ADMIN';

  const refreshMembers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAuthMembers();
      setMembers(list);
    } catch {
      // ignora erro transitório
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    void refreshMembers();
  }, [open, refreshMembers]);

  if (!open) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !name.trim()) return;
    setBusyId('create');
    setFeedback(null);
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
      setFeedback({ tone: 'ok', text: `${created.name} adicionado(a) à equipe.` });
      onMemberChanged();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao cadastrar técnico.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleRole = async (member: AuthMemberDTO) => {
    if (!isAdmin) return;
    const nextRole: UserRole = member.role === 'ADMIN' ? 'TECHNICIAN' : 'ADMIN';
    setBusyId(`role:${member.id}`);
    setFeedback(null);
    try {
      const updated = await updateAuthMember(member.id, { role: nextRole });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
      setFeedback({
        tone: 'ok',
        text: `${updated.name} agora é ${roleLabel(updated.role)}.`,
      });
      onMemberChanged();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao alterar cargo.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPin = async (member: AuthMemberDTO) => {
    if (!isAdmin) return;
    setBusyId(`pin:${member.id}`);
    setFeedback(null);
    try {
      const updated = await updateAuthMember(member.id, { resetPin: true });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
      setFeedback({
        tone: 'ok',
        text: `PIN de ${updated.name} resetado — criará um novo no próximo acesso.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao resetar PIN.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (member: AuthMemberDTO) => {
    if (!isAdmin || member.id === activeUser?.id) return;
    setBusyId(`del:${member.id}`);
    setFeedback(null);
    try {
      const res = await deleteAuthMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setFeedback({
        tone: 'ok',
        text: res.softDeleted
          ? `${member.name} desativado(a) (histórico preservado no banco).`
          : `${member.name} removido(a) da equipe.`,
      });
      onMemberChanged();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao remover membro.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyId) onClose();
      }}
    >
      <div className="panel-surface flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden select-none">
        <div className="flex items-center justify-between border-b-2 border-line bg-ink-950 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" />
            <div>
              <h2 className="font-display text-base font-bold text-white">Gerenciar Equipe</h2>
              <p className="text-xs text-slate-400">
                Controle de membros ativos, cargos e PINs de acesso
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
          {/* Aviso de permissão para Técnico TI */}
          {!isAdmin ? (
            <div className="flex items-start gap-2.5 rounded-[4px] border-2 border-warn/60 bg-warn/10 p-3.5 text-xs text-warn">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Acesso restrito a Admin TI</p>
                <p className="mt-0.5 text-slate-300">
                  Seu perfil atual é <strong>Técnico TI</strong>. Apenas administradores podem
                  cadastrar novos técnicos, alterar cargos, resetar PINs ou desativar perfis.
                </p>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="space-y-3 rounded-[4px] border-2 border-line bg-ink-950 p-3.5"
            >
              <h3 className="font-display flex items-center gap-1.5 text-xs font-bold text-accent">
                <UserPlus className="h-4 w-4" />
                + Novo Técnico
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
                  disabled={busyId !== null}
                  className="btn-hard inline-flex shrink-0 items-center gap-1.5 border-2 border-accent bg-accent px-3.5 py-1.5 text-xs font-bold text-ink-950 transition hover:bg-accent-strong disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {busyId === 'create' ? 'Salvando…' : 'Adicionar'}
                </button>
              </div>
            </form>
          )}

          {feedback && (
            <div
              className={`rounded-[3px] border px-3 py-2 text-xs font-bold ${
                feedback.tone === 'error'
                  ? 'border-alert/60 bg-alert/10 text-alert'
                  : 'border-ok/60 bg-ok/10 text-ok'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div>
            <h3 className="font-display mb-2 text-xs font-bold text-slate-300">
              Equipe ativa ({members.length})
            </h3>
            {loading ? (
              <p className="text-xs text-slate-400">Carregando…</p>
            ) : (
              <div className="space-y-2">
                {members.map((m) => {
                  const isSelf = m.id === activeUser?.id;
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-line bg-ink-950 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MiniAvatar
                          config={m.avatarConfig}
                          fallbackColor={m.avatarColor}
                          size={34}
                          cropHead={true}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-white">{m.name}</p>
                            {isSelf && (
                              <span className="rounded-[2px] bg-accent/20 px-1.5 py-0.5 text-[9px] font-bold text-accent">
                                Você
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span
                              className={
                                m.role === 'ADMIN' ? 'font-bold text-accent' : 'text-slate-400'
                              }
                            >
                              {roleLabel(m.role)}
                            </span>
                            <span>·</span>
                            <span className={m.hasPin ? 'text-ok' : 'text-warn'}>
                              {m.hasPin ? 'PIN ativo' : '1º acesso'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {isAdmin ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void handleToggleRole(m)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-900 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-accent hover:text-accent disabled:opacity-50"
                            title={`Alterar cargo para ${m.role === 'ADMIN' ? 'Técnico TI' : 'Admin TI'}`}
                          >
                            <Shield className="h-3 w-3" />
                            {m.role === 'ADMIN' ? 'Tornar Técnico' : 'Tornar Admin'}
                          </button>

                          <button
                            type="button"
                            disabled={busyId !== null || !m.hasPin}
                            onClick={() => void handleResetPin(m)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-900 px-2 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-warn hover:text-warn disabled:opacity-40"
                            title="Resetar PIN para novo cadastro no próximo acesso"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Resetar PIN
                          </button>

                          <button
                            type="button"
                            disabled={busyId !== null || isSelf}
                            onClick={() => void handleRemove(m)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-line bg-ink-900 px-2 py-1 text-[11px] font-semibold text-alert transition hover:border-alert hover:bg-alert/10 disabled:opacity-35"
                            title={
                              isSelf
                                ? 'Você não pode remover o próprio perfil'
                                : 'Desativar / Remover técnico da equipe'
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Remover
                          </button>
                        </div>
                      ) : (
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
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
