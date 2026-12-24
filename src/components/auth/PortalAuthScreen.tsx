import {useState, type FormEvent} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import type {PortalId} from '../../types/saaftrack';
import {PORTAL_CONFIG, validateEmailAuthInput} from '../../utils/portalAuth';
import {Button} from '../ui/Button';
import {Input} from '../ui/FormControls';
import {SaafTrackLogo} from '../ui/SaafTrackLogo';

interface PortalAuthScreenProps {
  portal: PortalId;
  onBackToPortals: () => void;
}

type AuthMode = 'login' | 'register' | 'reset';

const PORTAL_ICONS: Record<PortalId, typeof Users> = {
  public: Users,
  collector: Truck,
  facility: Warehouse,
  admin: ShieldCheck,
};

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#17242B"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
      />
    </svg>
  );
}

export function PortalAuthScreen({portal, onBackToPortals}: PortalAuthScreenProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    signingIn,
    authError,
    authNotice,
    clearAuthMessages,
  } = useAuth();

  const meta = PORTAL_CONFIG[portal];
  const Icon = PORTAL_ICONS[portal];
  const isAdminPortal = portal === 'admin';

  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const switchMode = (next: AuthMode) => {
    /* Admin portal strictly forbids registration mode even programmatically */
    if (next === 'register' && !meta.allowRegistration) return;
    setMode(next);
    setFieldErrors({});
    clearAuthMessages();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateEmailAuthInput(mode, {
      email,
      password,
      confirmPassword: mode === 'register' ? confirmPassword : undefined,
      displayName: mode === 'register' ? displayName : undefined,
    });
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    if (mode === 'login') {
      await signInWithEmail(email, password);
    } else if (mode === 'register' && meta.allowRegistration) {
      await registerWithEmail({displayName, email, password});
    } else if (mode === 'reset') {
      await sendPasswordReset(email);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F7F6]">
      {/* Left Deep Tech Brand Panel */}
      <aside className="lg:col-span-5 bg-[#101D24] text-[#EAF0F0] p-6 sm:p-8 lg:p-12 flex flex-col justify-between gap-6 lg:gap-10">
        <div>
          <div className="flex items-center justify-between gap-4">
            <SaafTrackLogo tone="light" />
            <button
              type="button"
              onClick={() => {
                clearAuthMessages();
                onBackToPortals();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C4450] px-3 py-1.5 text-[12px] font-medium text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Portals</span>
            </button>
          </div>

          <div className="mt-7 lg:mt-12 space-y-3 lg:space-y-4 max-w-md">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#2C4450] bg-[#162730] px-2.5 py-1 text-[12px] font-medium text-[#A6F56B]">
              <Icon className="h-3.5 w-3.5" />
              <span>{meta.title}</span>
            </div>
            <h1 className="text-[24px] sm:text-[28px] lg:text-[32px] font-semibold tracking-tight leading-tight text-[#FFFFFF]">
              {isAdminPortal
                ? 'Restricted Administrator Access'
                : portal === 'collector'
                  ? 'Field Collection Operations'
                  : portal === 'facility'
                    ? 'Facility Receiving & Processing'
                    : 'Report & Track Civic Waste'}
            </h1>
            <p className="text-[13.5px] lg:text-[14px] text-[#A9BCC4] leading-relaxed">
              {meta.description}
            </p>
          </div>

          <ul className="mt-6 lg:mt-8 space-y-2.5 text-[13px] text-[#C8D6DC]">
            {meta.capabilities.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#A6F56B] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {meta.allowAccessRequest && (
            <div className="mt-6 rounded-lg border border-[#F0B85B]/40 bg-[#F0B85B]/10 p-3.5 text-[12.5px] text-[#F5D69E] leading-relaxed">
              <strong className="font-semibold text-[#FFFFFF]">Need {meta.shortTitle} access?</strong>{' '}
              Sign in or create a free basic account first, then submit an access request. Permissions
              stay locked as <code className="font-mono">public_user</code> until an admin approves you.
            </div>
          )}

          {isAdminPortal && (
            <div className="mt-6 rounded-lg border border-[#39D5CB]/35 bg-[#39D5CB]/10 p-3.5 text-[12.5px] text-[#C2EFEA] leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-[#FFFFFF] mb-1">
                <Lock className="h-3.5 w-3.5 text-[#39D5CB]" />
                <span>No Public Admin Registration</span>
              </div>
              Only existing authorized admin accounts verified in Firestore can open this dashboard.
            </div>
          )}
        </div>

        <div className="hidden lg:block border-t border-[#1F333D] pt-4 text-[12px] text-[#7F959F]">
          SaafTrack · Single Firebase Authentication project across all portals
        </div>
      </aside>

      {/* Right Authentication Card */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-[#FFFFFF] border border-[#DDE6E5] rounded-xl p-7 sm:p-8 space-y-5">
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold text-[#17242B]">
              {mode === 'login'
                ? `Sign in to ${meta.shortTitle}`
                : mode === 'register'
                  ? meta.allowAccessRequest
                    ? `Create Account to Request ${meta.shortTitle} Access`
                    : 'Create Public User Account'
                  : 'Reset Password'}
            </h2>
            <p className="text-[13px] text-[#68777D] leading-relaxed">
              {mode === 'login'
                ? `Authenticate using your SaafTrack credentials to verify ${meta.requiredRole} access.`
                : mode === 'register'
                  ? 'New accounts always start with the public_user role and require email verification.'
                  : 'Enter your registered email address and we will send a password reset link.'}
            </p>
          </div>

          {/* Mode Tabs (Registration strictly hidden on Admin portal) */}
          {mode !== 'reset' && meta.allowRegistration && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 rounded-lg bg-[#EAF0F0] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`rounded-md py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
                    : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`rounded-md py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
                    : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
                }`}
              >
                {meta.allowAccessRequest ? 'Request Access' : 'Create Account'}
              </button>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] p-3 text-[12.5px] text-[#A9322E]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authNotice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-[#39D5CB]/60 bg-[#E8FAF8] p-3 text-[12.5px] text-[#0E6B66]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && meta.allowRegistration && (
              <Input
                label="Full Name"
                type="text"
                autoComplete="name"
                placeholder="e.g., Ahmed Khan"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                error={fieldErrors.displayName}
                disabled={signingIn}
              />
            )}

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              disabled={signingIn}
            />

            {mode !== 'reset' && (
              <Input
                label="Password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                disabled={signingIn}
              />
            )}

            {mode === 'register' && meta.allowRegistration && (
              <Input
                label="Confirm Password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirmPassword}
                disabled={signingIn}
              />
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-[12.5px] font-medium text-[#0E6B66] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={signingIn}
              leftIcon={
                mode === 'reset' ? (
                  <Mail className="h-4 w-4 text-[#A6F56B]" />
                ) : (
                  <KeyRound className="h-4 w-4 text-[#A6F56B]" />
                )
              }
              className="w-full h-10"
            >
              {signingIn
                ? 'Please wait...'
                : mode === 'login'
                  ? isAdminPortal
                    ? 'Verify & Sign In as Admin'
                    : 'Sign In'
                  : mode === 'register'
                    ? 'Create Free Account'
                    : 'Send Reset Link'}
            </Button>
          </form>

          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="flex w-full items-center justify-center gap-1.5 text-[13px] font-medium text-[#68777D] hover:text-[#17242B] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </button>
          ) : (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#DDE6E5]" />
                <span className="mx-3 text-[11.5px] text-[#68777D]">or continue with</span>
                <div className="flex-grow border-t border-[#DDE6E5]" />
              </div>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                leftIcon={<GoogleIcon />}
                className="w-full h-10"
              >
                {signingIn ? 'Opening Google...' : 'Continue with Google'}
              </Button>
            </>
          )}

          {meta.allowAccessRequest && mode === 'login' && (
            <div className="rounded-lg border border-[#DDE6E5] bg-[#F8FAFA] px-3.5 py-2.5 text-[12px] text-[#68777D]">
              Don&apos;t have approved {meta.shortTitle.toLowerCase()} access yet?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-semibold text-[#0E6B66] hover:underline cursor-pointer"
              >
                Request {meta.shortTitle} Access
              </button>
            </div>
          )}

          {isAdminPortal && (
            <p className="text-[11.5px] text-center text-[#68777D]">
              Initial admin setup is performed manually in Firebase Console via{' '}
              <code className="font-mono text-[#17242B]">users/{'{uid}'}</code>.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
