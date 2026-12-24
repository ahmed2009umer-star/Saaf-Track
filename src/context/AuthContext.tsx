import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth, googleProvider} from '../lib/firebase';
import {
  checkConsoleAdminDoc,
  createDefaultUserProfile,
  fetchUserProfile,
  listRoleRequests,
} from '../services/firestoreService';
import type {RoleRequest, UserProfile, UserRole} from '../types/saaftrack';
import {mapFirebaseAuthError} from '../utils/portalAuth';

interface AuthContextValue {
  authReady: boolean;
  authInitialized: boolean;
  authLoading: boolean;
  profileLoading: boolean;
  profileLoaded: boolean;
  authorizationLoading: boolean;
  profileError: string | null;
  user: User | null;
  profile: UserProfile | null;
  resolvedRole: UserRole | null;
  effectiveRole: UserRole;
  myRoleRequests: RoleRequest[];
  authError: string | null;
  authNotice: string | null;
  signingIn: boolean;
  clearAuthMessages: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  checkEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({children}: {children: ReactNode}) {
  const [authInitialized, setAuthInitialized] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isConsoleAdmin, setIsConsoleAdmin] = useState(false);
  const [resolvedUid, setResolvedUid] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [myRoleRequests, setMyRoleRequests] = useState<RoleRequest[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const requestSeqRef = useRef(0);

  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const loadUserProfile = useCallback(async (firebaseUser: User) => {
    const seq = ++requestSeqRef.current;
    setProfileLoading(true);
    setProfileLoaded(false);
    setProfileError(null);
    setAuthError(null);

    /* Unverified email/password accounts cannot write users/{uid} yet under strict isVerified() rules */
    if (!firebaseUser.emailVerified) {
      if (seq !== requestSeqRef.current) return;
      setProfile(null);
      setIsConsoleAdmin(false);
      setMyRoleRequests([]);
      setResolvedUid(firebaseUser.uid);
      setProfileLoading(false);
      setProfileLoaded(true);
      return;
    }

    try {
      const [adminFlag, existingInitial] = await Promise.all([
        checkConsoleAdminDoc(firebaseUser.uid),
        fetchUserProfile(firebaseUser.uid),
      ]);

      if (seq !== requestSeqRef.current) return;

      let existing = existingInitial;
      if (!existing && firebaseUser.email) {
        existing = await createDefaultUserProfile({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName ?? firebaseUser.email.split('@')[0],
          email: firebaseUser.email,
        });
      }

      if (seq !== requestSeqRef.current) return;

      if (!existing && !adminFlag) {
        setProfile(null);
        setIsConsoleAdmin(false);
        setMyRoleRequests([]);
        setResolvedUid(firebaseUser.uid);
        setProfileLoaded(false);
        setProfileError(
          'Your account profile could not be found or created in Cloud Firestore. Please retry or sign out and sign in again.'
        );
        return;
      }

      const nextRole: UserRole = adminFlag ? 'admin' : existing?.role ?? 'public_user';

      let ownRequests: RoleRequest[] = [];
      try {
        const reqs = await listRoleRequests(firebaseUser.uid, nextRole);
        ownRequests = reqs.filter((r) => r.applicantUid === firebaseUser.uid);
      } catch {
        ownRequests = [];
      }

      if (seq !== requestSeqRef.current) return;

      setIsConsoleAdmin(adminFlag);
      setProfile(existing);
      setMyRoleRequests(ownRequests);
      setResolvedUid(firebaseUser.uid);
      setProfileError(null);
      setProfileLoaded(true);
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      const msg = error instanceof Error ? error.message : String(error);
      setProfile(null);
      setIsConsoleAdmin(false);
      setMyRoleRequests([]);
      setResolvedUid(firebaseUser.uid);
      setProfileLoaded(false);
      setProfileError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Could not load your account permissions from Cloud Firestore. Confirm your email is verified and retry.'
          : 'Could not reach Cloud Firestore to verify your account permissions. Check your connection and try again.'
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setProfileLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        /* Immediately mark profile loading BEFORE exposing user so UI never flashes Access Denied */
        setProfileLoading(true);
        setProfileLoaded(false);
        setProfileError(null);
        setUser(firebaseUser);
        await loadUserProfile(firebaseUser);
      } else {
        requestSeqRef.current += 1;
        setUser(null);
        setProfile(null);
        setIsConsoleAdmin(false);
        setResolvedUid(null);
        setMyRoleRequests([]);
        setProfileLoading(false);
        setProfileLoaded(false);
        setProfileError(null);
      }
      setAuthInitialized(true);
    });
    return unsubscribe;
  }, [loadUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (error) {
      const code = (error as {code?: string})?.code ?? '';
      const mapped = mapFirebaseAuthError(code);
      if (mapped) setAuthError(mapped);
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (error) {
      const code = (error as {code?: string})?.code ?? '';
      setAuthError(mapFirebaseAuthError(code));
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (params: {displayName: string; email: string; password: string}): Promise<boolean> => {
      setSigningIn(true);
      setAuthError(null);
      setAuthNotice(null);
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          params.email.trim(),
          params.password
        );
        const cleanName = params.displayName.trim().slice(0, 120);
        if (cleanName) {
          await updateProfile(cred.user, {displayName: cleanName});
        }
        try {
          await sendEmailVerification(cred.user);
          setAuthNotice(
            'Account created. Check your inbox and click the verification link before continuing.'
          );
        } catch {
          setAuthNotice(
            'Account created. Use "Resend verification email" if you did not receive a verification link.'
          );
        }
        return true;
      } catch (error) {
        const code = (error as {code?: string})?.code ?? '';
        setAuthError(mapFirebaseAuthError(code));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice(
        'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.'
      );
      return true;
    } catch (error) {
      const code = (error as {code?: string})?.code ?? '';
      if (code === 'auth/user-not-found') {
        setAuthNotice(
          'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.'
        );
        return true;
      }
      setAuthError(mapFirebaseAuthError(code));
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('Verification email sent. Click the link in your inbox, then press "I\'ve verified".');
      return true;
    } catch (error) {
      const code = (error as {code?: string})?.code ?? '';
      setAuthError(mapFirebaseAuthError(code));
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const checkEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed.emailVerified) {
        await refreshed.getIdToken(true);
        setUser(refreshed);
        await loadUserProfile(refreshed);
        return true;
      }
      setAuthError('Email is still unverified. Click the link sent to your inbox and try again.');
      return false;
    } catch {
      setAuthError('Unable to refresh verification status. Please try again.');
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [loadUserProfile]);

  const signOutUser = useCallback(async () => {
    requestSeqRef.current += 1;
    await signOut(auth);
    setProfile(null);
    setIsConsoleAdmin(false);
    setResolvedUid(null);
    setMyRoleRequests([]);
    setProfileLoading(false);
    setProfileLoaded(false);
    setProfileError(null);
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      setProfileLoading(true);
      setProfileError(null);
      try {
        await auth.currentUser.reload();
        await auth.currentUser.getIdToken(true);
      } catch {
        /* Proceed to retry Firestore fetch even if token reload hits transient error */
      }
      await loadUserProfile(auth.currentUser);
    }
  }, [loadUserProfile]);

  const profileMatchesUser = Boolean(user && resolvedUid === user.uid);
  const authorizationLoading =
    !authInitialized ||
    Boolean(user && (profileLoading || !profileMatchesUser || (!profileLoaded && !profileError)));

  /* NEVER fall back to 'public_user' while loading or when profile fetch failed */
  const resolvedRole: UserRole | null =
    user && user.emailVerified && profileMatchesUser && profileLoaded && !profileError
      ? isConsoleAdmin
        ? 'admin'
        : profile?.role ?? null
      : null;

  const effectiveRole: UserRole = resolvedRole ?? 'public_user';

  return (
    <AuthContext.Provider
      value={{
        authReady: authInitialized,
        authInitialized,
        authLoading: !authInitialized,
        profileLoading,
        profileLoaded: profileMatchesUser && profileLoaded,
        authorizationLoading,
        profileError,
        user,
        profile,
        resolvedRole,
        effectiveRole,
        myRoleRequests,
        authError,
        authNotice,
        signingIn,
        clearAuthMessages,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        checkEmailVerification,
        signOutUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
