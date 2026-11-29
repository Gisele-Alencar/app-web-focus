import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { dataRepository } from '../repositories';
import {
  checkAuthSecurityGuard,
  fetchServerSession,
  recordLogoutAudit,
} from '../services/apiClient';
import type { PublicTechProfile, UserAccount } from '../types/domain';

const IDLE_SESSION_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours idle timeout

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccount | null;
  profile: PublicTechProfile | null;
  isAdmin: boolean;
  loading: boolean;
  syncError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string, rememberAccess?: boolean) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationState: () => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  logout: (reason?: 'manual' | 'idle_timeout') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<PublicTechProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const hydrateUserSession = useCallback(async (user: User | null) => {
    setSyncError(null);
    if (!user) {
      setAccount(null);
      setProfile(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    // Gate unverified email/password accounts before writing to Firestore
    if (!user.emailVerified) {
      setAccount(null);
      setProfile(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    try {
      const emailLower = (user.email || '').toLowerCase();
      // Server-authoritative Firebase token & BOOTSTRAP_ADMIN_EMAIL check + Firestore /admins/{uid}
      const [serverSession, hasAdminDoc] = await Promise.all([
        fetchServerSession(),
        dataRepository.checkIsAdminDocument(user.uid),
      ]);
      const adminStatus = Boolean(
        (serverSession && serverSession.role === 'admin') || hasAdminDoc
      );
      setIsAdmin(adminStatus);

      const { account: acc, profile: prof } = await dataRepository.ensureUserRecords({
        uid: user.uid,
        email: user.email || '',
        emailVerified: user.emailVerified,
        displayName: user.displayName || emailLower.split('@')[0] || 'Membro Focus',
        photoUrl: user.photoURL || '',
        isAdmin: adminStatus,
      });

      setAccount(acc);
      setProfile(prof);

      // If Admin signs in and catalog is empty, auto-seed demo catalog seamlessly once
      if (adminStatus) {
        const existingCats = await dataRepository.listCategories(true);
        if (existingCats.length === 0) {
          await dataRepository.seedDemoCatalogAndCommunity(user.uid);
        }
      }
    } catch (err) {
      console.error('Failed to hydrate user session:', err);
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Erro ao sincronizar sua conta com o Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      lastActivityRef.current = Date.now();
      void hydrateUserSession(user);
    });
    return () => unsubscribe();
  }, [hydrateUserSession]);

  const logout = useCallback(async (reason: 'manual' | 'idle_timeout' = 'manual') => {
    await recordLogoutAudit(reason);
    await signOut(auth);
    setAccount(null);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  // OWASP Session Management: enforce idle session expiration while signed in
  useEffect(() => {
    if (!firebaseUser) return;
    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }));

    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= IDLE_SESSION_TIMEOUT_MS) {
        void logout('idle_timeout');
      }
    }, 60_000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, markActivity));
      window.clearInterval(interval);
    };
  }, [firebaseUser, logout]);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, rememberAccess = true) => {
      setSyncError(null);
      const cleanEmail = email.trim().toLowerCase();
      const preCheck = await checkAuthSecurityGuard({
        action: 'login',
        outcome: 'attempt',
        identifier: cleanEmail,
      });
      if (!preCheck.allowed) {
        throw new Error(preCheck.error || 'Muitas tentativas inválidas recentes.');
      }

      await setPersistence(
        auth,
        rememberAccess ? browserLocalPersistence : browserSessionPersistence
      );

      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        void checkAuthSecurityGuard({
          action: 'login',
          outcome: 'succeeded',
          identifier: cleanEmail,
        });
      } catch (err) {
        const failCheck = await checkAuthSecurityGuard({
          action: 'login',
          outcome: 'failed',
          identifier: cleanEmail,
        });
        if (!failCheck.allowed && failCheck.error) {
          throw new Error(failCheck.error);
        }
        throw err;
      }
    },
    []
  );

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setSyncError(null);
    const cleanEmail = email.trim().toLowerCase();
    const guard = await checkAuthSecurityGuard({
      action: 'register',
      outcome: 'attempt',
      identifier: cleanEmail,
    });
    if (!guard.allowed) {
      throw new Error(guard.error || 'Muitas tentativas de cadastro recentes.');
    }

    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
    await sendEmailVerification(cred.user);
    setFirebaseUser(cred.user);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const guard = await checkAuthSecurityGuard({
      action: 'password_reset',
      outcome: 'attempt',
      identifier: cleanEmail,
    });
    if (!guard.allowed) {
      throw new Error(guard.error || 'Muitas solicitações de recuperação de senha.');
    }
    await sendPasswordResetEmail(auth, cleanEmail);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Nenhuma sessão ativa.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationState = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const verified = auth.currentUser.emailVerified;
    setFirebaseUser({ ...auth.currentUser });
    if (verified) {
      setLoading(true);
      await hydrateUserSession(auth.currentUser);
    }
    return verified;
  }, [hydrateUserSession]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    const [acc, prof] = await Promise.all([
      dataRepository.getUserAccount(auth.currentUser.uid),
      dataRepository.getPublicProfile(auth.currentUser.uid),
    ]);
    if (acc) setAccount(acc);
    if (prof) setProfile(prof);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        account,
        profile,
        isAdmin,
        loading,
        syncError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationState,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
