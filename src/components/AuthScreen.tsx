import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateRegistrationPassword } from '../lib/security';
import { FocusLogo, FocusSymbolSvg } from './FocusLogo';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  onBackToLanding?: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'O provedor E-mail/Senha ainda não está ativado no Firebase Console (Authentication → Sign-in method → Email/Password). Você pode entrar agora mesmo com sua conta Google abaixo.';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'E-mail ou senha incorretos. Verifique seus dados ou utilize a recuperação de senha.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'A senha deve possuir no mínimo 6 caracteres.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Formato de e-mail inválido.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'A janela de login Google foi fechada antes da conclusão.';
  }
  if (raw.includes('auth/too-many-requests') || raw.includes('Muitas tentativas') || raw.includes('Muitas solicitações')) {
    return 'Muitas tentativas recentes. Por segurança, aguarde alguns minutos e tente novamente.';
  }
  return 'Não foi possível concluir a autenticação. Verifique seus dados e tente novamente.';
}

export function AuthScreen({ initialMode = 'login', onBackToLanding }: AuthScreenProps) {
  const {
    firebaseUser,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationState,
    logout,
    syncError,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberAccess, setRememberAccess] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        if (!password) {
          setError('Informe sua senha.');
          return;
        }
        await signInWithEmail(email, password, rememberAccess);
      } else if (mode === 'register') {
        if (name.trim().length < 2) {
          setError('Informe seu nome completo (mínimo 2 caracteres).');
          return;
        }
        const pwdCheck = validateRegistrationPassword(password);
        if (!pwdCheck.valid) {
          setError(pwdCheck.reason || 'A senha não atende aos requisitos mínimos de segurança.');
          return;
        }
        if (password !== confirmPassword) {
          setError('As senhas informadas não conferem.');
          return;
        }
        await registerWithEmail(name, email, password);
        setNotice(
          'Cadastro criado! Enviamos um link de confirmação para o seu e-mail. Valide sua conta para acessar a comunidade.'
        );
      } else {
        await sendPasswordReset(email);
        setNotice(
          'Se houver uma conta associada a este e-mail, você receberá as instruções de redefinição de senha em instantes.'
        );
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const ok = await refreshVerificationState();
      if (!ok) {
        setError(
          'Seu e-mail ainda não foi confirmado. Clique no link enviado à sua caixa de entrada.'
        );
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await resendVerificationEmail();
      setNotice('Novo e-mail de validação enviado com sucesso.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // Email verification gate for newly registered email/password accounts
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#0A0B0E] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111216] border border-[#23262F] rounded-2xl p-8">
          <div className="mb-6">
            <FocusLogo />
          </div>

          <h1 className="text-2xl font-bold mb-2">Valide seu e-mail</h1>
          <p className="text-sm text-[#9CA3AF] leading-relaxed mb-6">
            Enviamos um link de confirmação para{' '}
            <strong className="text-white">{firebaseUser.email}</strong>. Por segurança, valide seu
            endereço antes de acessar o Hub e seu Tech ID.
          </p>

          {error && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-950/40 border border-red-800/60 text-red-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckVerified}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FF5A00] hover:bg-[#FF6D1A] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              <span>Já confirmei meu e-mail</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleResend}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#16181F] hover:bg-[#1E212B] border border-[#262934] text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Mail className="w-4 h-4 text-[#FF5A00]" />
              <span>Reenviar link de validação</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[#9CA3AF] hover:text-white text-sm transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair desta conta</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-white grid lg:grid-cols-2 items-stretch">
      {/* Left Brand Panel — Solid Vibrant Focus Orange */}
      <section className="relative hidden lg:flex flex-col justify-between bg-[#F25000] px-14 py-12 xl:px-20 xl:py-16 select-none">
        <div>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar para página inicial</span>
            </button>
          )}
        </div>

        <div className="max-w-lg my-auto py-8">
          {/* Focus Swirl + Community Brand Lockup */}
          <div className="flex items-center gap-3.5 mb-12">
            <img
              src="/assets/aistudio/image_76e586ab.png"
              alt="Focus Comunidade"
              className="w-12 h-12 object-contain"
            />
            <div className="flex flex-col leading-none">
              <span className="font-display font-extrabold text-[1.95rem] tracking-tight text-white uppercase">
                FOCUS TECH
              </span>
              <span className="text-xs text-white/95 mt-1.5 tracking-wider uppercase font-normal italic">
         Comunidade
           </span>
            </div>
          </div>

          <h1 className="font-display text-[2.75rem] xl:text-[3.1rem] font-bold tracking-tight leading-[1.08] text-white">
            Evolução técnica para o futuro da tecnologia.
          </h1>

          <div className="w-10 h-[3px] bg-white my-8 rounded-full" />

          <p className="text-base text-white/95 leading-relaxed max-w-md font-normal">
  Um espaço para aprender, criar e evoluir em tecnologia.
  Explore diferentes áreas, desenvolva projetos e transforme
  seus conhecimentos em experiências reais.
        </p>
        </div>

        <div className="text-xs text-white/75">
          Análise de Dados · Cybersecurity · Front-end · Back-end
        </div>
      </section>

      {/* Right Authentication Column — Deep Obsidian */}
      <section className="flex flex-col justify-center bg-[#0A0B0E] px-6 py-10 sm:px-12 lg:px-16 xl:px-24">
        <div className="w-full max-w-[420px] mx-auto">
          {/* Mobile Brand Header */}
          <div className="flex items-center justify-between gap-4 mb-8 lg:hidden">
            <FocusLogo />
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Início</span>
              </button>
            )}
          </div>

          <div className="mb-8">
            <h2 className="font-display text-[1.85rem] font-bold tracking-tight text-white">
              {mode === 'login' && 'Entre na sua conta'}
              {mode === 'register' && 'Crie sua conta'}
              {mode === 'reset' && 'Recuperar senha'}
            </h2>
            <p className="text-sm text-[#9CA3AF] leading-relaxed mt-2">
              {mode === 'login' &&
                'Acesse seus projetos e acompanhe sua evolução na Focus.'}
              {mode === 'register' &&
                'Cadastre-se para participar do Hub de projetos, validar repositórios e construir seu Tech ID.'}
              {mode === 'reset' &&
                'Informe seu e-mail cadastrado para receber o link seguro de redefinição de senha.'}
            </p>
          </div>

          {(error || syncError) && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-950/40 border border-red-800/60 text-red-200 text-xs leading-relaxed flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error || syncError}</span>
            </div>
          )}

          {notice && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 text-xs leading-relaxed flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="relative">
                <label htmlFor="auth-name" className="sr-only">
                  Nome completo
                </label>
                <User className="w-[18px] h-[18px] text-[#FF5A00] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full h-[52px] pl-12 pr-4 rounded-xl bg-[#101217] border border-[#242730] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#FF5A00] transition-colors"
                />
              </div>
            )}

            <div className="relative">
              <label htmlFor="auth-email" className="sr-only">
                Seu e-mail
              </label>
              <Mail className="w-[18px] h-[18px] text-[#FF5A00] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Seu e-mail"
                className="w-full h-[52px] pl-12 pr-4 rounded-xl bg-[#101217] border border-[#242730] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#FF5A00] transition-colors"
              />
            </div>

            {mode !== 'reset' && (
              <div className="relative">
                <label htmlFor="auth-password" className="sr-only">
                  Sua senha
                </label>
                <Lock className="w-[18px] h-[18px] text-[#FF5A00] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Sua senha"
                  className="w-full h-[52px] pl-12 pr-12 rounded-xl bg-[#101217] border border-[#242730] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#FF5A00] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            )}

            {mode === 'register' && (
              <div className="relative">
                <label htmlFor="auth-confirm" className="sr-only">
                  Confirmar senha
                </label>
                <Lock className="w-[18px] h-[18px] text-[#FF5A00] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirme sua senha"
                  className="w-full h-[52px] pl-12 pr-12 rounded-xl bg-[#101217] border border-[#242730] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#FF5A00] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Ocultar confirmação' : 'Visualizar confirmação'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-white transition-colors"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between pt-1 pb-1">
                <label className="inline-flex items-center gap-2.5 text-xs text-[#E5E7EB] cursor-pointer select-none">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={rememberAccess}
                    onClick={() => setRememberAccess((prev) => !prev)}
                    className={`w-4 h-4 rounded flex items-center justify-center transition-colors border ${
                      rememberAccess
                        ? 'bg-[#FF5A00] border-[#FF5A00] text-white'
                        : 'bg-[#101217] border-[#343846] text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </button>
                  <span>Lembrar meu acesso</span>
                </label>

                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-xs font-semibold text-[#FF5A00] hover:text-[#FF782E] transition-colors"
                >
                  Esqueceu a senha?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-[52px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#FF5A00] hover:bg-[#FF6D1A] text-white font-semibold text-sm transition-colors shadow-[0_8px_24px_rgba(255,90,0,0.24)] disabled:opacity-60"
            >
              <span>
                {busy
                  ? 'Processando...'
                  : mode === 'login'
                    ? 'Entrar na Comunidade'
                    : mode === 'register'
                      ? 'Criar conta na Comunidade'
                      : 'Enviar link de recuperação'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </form>

          {/* Divider + Google Sign-In */}
          <div className="relative my-7">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#1F222B]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#0A0B0E] px-3.5 text-[#6B7280]">
                {mode === 'reset' ? 'Ambiente Seguro da Comunidade' : 'Acesso Seguro da Comunidade'}
              </span>
            </div>
          </div>

          {mode !== 'reset' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full h-[46px] inline-flex items-center justify-center gap-3 px-4 rounded-xl bg-[#13151B] hover:bg-[#1B1E27] border border-[#242730] text-white font-medium text-xs transition-colors disabled:opacity-60 mb-6"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Continuar com Google</span>
            </button>
          )}

          {/* Switch Mode Footer Link */}
          <div className="text-center text-xs text-[#9CA3AF]">
            {mode === 'login' ? (
              <>
                Ainda não tem uma conta?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-[#FF5A00] hover:text-[#FF782E] transition-colors"
                >
                  Criar agora
                </button>
              </>
            ) : (
              <>
                Já possui uma conta?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#FF5A00] hover:text-[#FF782E] transition-colors"
                >
                  Acessar agora
                </button>
              </>
            )}
          </div>

          <p className="mt-8 text-center text-[11px] text-[#525866] leading-relaxed">
            Focus Comunidade • Projetos práticos, Tech Analyzer e Tech ID verificado para
            membros e curadores.
          </p>
        </div>
      </section>
    </div>
  );
}
