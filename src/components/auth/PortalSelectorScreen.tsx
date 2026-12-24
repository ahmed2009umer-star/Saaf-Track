import {
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import type {PortalId, UserRole} from '../../types/saaftrack';
import {ROLE_LABELS} from '../../utils/constants';
import {getDefaultPortalForRole, PORTAL_CONFIG, PORTAL_ORDER} from '../../utils/portalAuth';
import {SaafTrackLogo} from '../ui/SaafTrackLogo';

interface PortalSelectorScreenProps {
  signedInEmail?: string | null;
  currentRole?: UserRole | null;
  onSelectPortal: (portal: PortalId) => void;
  onSignOut?: () => void;
}

const PORTAL_ICONS: Record<PortalId, typeof Users> = {
  public: Users,
  collector: Truck,
  facility: Warehouse,
  admin: ShieldCheck,
};

export function PortalSelectorScreen({
  signedInEmail,
  currentRole,
  onSelectPortal,
  onSignOut,
}: PortalSelectorScreenProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F6] text-[#17242B]">
      {/* Deep Tech Header Band */}
      <header className="bg-[#101D24] text-[#EAF0F0] border-b border-[#1F333D]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
          <SaafTrackLogo tone="light" />
          <div className="flex items-center gap-3 text-[12.5px]">
            {signedInEmail && currentRole ? (
              <>
                <span className="hidden sm:inline text-[#9FB2BA]">
                  Signed in as <strong className="text-[#FFFFFF] font-medium">{signedInEmail}</strong>{' '}
                  <span className="text-[#A6F56B]">({ROLE_LABELS[currentRole]})</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectPortal(getDefaultPortalForRole(currentRole))}
                  className="rounded-lg bg-[#A6F56B] text-[#101D24] px-3 py-1.5 font-semibold hover:bg-[#95E45A] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open My Portal
                </button>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="rounded-lg border border-[#2C4450] px-3 py-1.5 text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[#9FB2BA]">
                <Lock className="h-3.5 w-3.5 text-[#39D5CB]" />
                <span>Karachi Waste Lifecycle Platform</span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-5">
        <div className="max-w-2xl space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-wide text-[#0E6B66]">
            <ShieldCheck className="h-4 w-4 text-[#158B84]" />
            <span>Role-Verified Access Control</span>
          </div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight leading-tight text-[#17242B]">
            Choose Your SaafTrack Portal
          </h1>
          <p className="text-[13.5px] text-[#68777D] leading-relaxed">
            Select the workspace matching your assigned role. All four portals share a single
            verified Firebase Authentication project — selecting a portal never grants permissions.
          </p>
        </div>

        {/* Four Distinct Portal Cards */}
        <section
          aria-label="Available access portals"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {PORTAL_ORDER.map((portalId) => {
            const meta = PORTAL_CONFIG[portalId];
            const Icon = PORTAL_ICONS[portalId];
            const isAdmin = portalId === 'admin';
            const isCurrentAuthorized = currentRole === meta.requiredRole;

            return (
              <article
                key={portalId}
                className={`group flex flex-col justify-between rounded-xl border p-5 transition-colors duration-150 ${
                  isAdmin
                    ? 'bg-[#101D24] border-[#1F333D] text-[#EAF0F0]'
                    : 'bg-[#FFFFFF] border-[#DDE6E5] text-[#17242B] hover:border-[#39D5CB]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div
                      className={`h-9 w-9 rounded-lg flex items-center justify-center border ${
                        isAdmin
                          ? 'bg-[#182A34] border-[#2C4450] text-[#A6F56B]'
                          : 'bg-[#F4F7F6] border-[#DDE6E5] text-[#101D24]'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <div className="flex items-center gap-2">
                      {isCurrentAuthorized && (
                        <span className="rounded-md bg-[#EEFBE2] border border-[#A6F56B] px-2 py-0.5 text-[11px] font-semibold text-[#285B0A]">
                          Your Role
                        </span>
                      )}
                      {isAdmin && (
                        <span className="rounded-md bg-[#F0B85B]/15 border border-[#F0B85B]/50 px-2 py-0.5 text-[11px] font-medium text-[#F0B85B]">
                          Restricted
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`text-[11.5px] font-medium ${
                        isAdmin ? 'text-[#39D5CB]' : 'text-[#0E6B66]'
                      }`}
                    >
                      {meta.subtitle}
                    </div>
                    <h2
                      className={`text-[18px] font-semibold tracking-tight ${
                        isAdmin ? 'text-[#FFFFFF]' : 'text-[#17242B]'
                      }`}
                    >
                      {meta.title}
                    </h2>
                    <p
                      className={`text-[12.5px] leading-relaxed ${
                        isAdmin ? 'text-[#A9BCC4]' : 'text-[#68777D]'
                      }`}
                    >
                      {meta.description}
                    </p>
                  </div>

                  <ul className="space-y-1.5">
                    {meta.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className={`flex items-start gap-2 text-[12px] ${
                          isAdmin ? 'text-[#C8D6DC]' : 'text-[#4F6168]'
                        }`}
                      >
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                            isAdmin ? 'text-[#A6F56B]' : 'text-[#158B84]'
                          }`}
                        />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-between gap-3">
                  <span
                    className={`font-mono text-[11.5px] ${
                      isAdmin ? 'text-[#8FA3AC]' : 'text-[#68777D]'
                    }`}
                  >
                    role: {meta.requiredRole}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectPortal(portalId)}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 h-9 text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isAdmin
                        ? 'bg-[#A6F56B] text-[#101D24] hover:bg-[#95E45A]'
                        : 'bg-[#101D24] text-[#FFFFFF] hover:bg-[#192C36]'
                    }`}
                  >
                    <span>
                      {isAdmin ? 'Admin Sign In' : `Open ${meta.shortTitle}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Compact Security Notice Bar */}
        <section className="rounded-xl border border-[#DDE6E5] bg-[#FFFFFF] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12.5px] text-[#68777D]">
          <div className="flex items-start sm:items-center gap-2.5">
            <Lock className="h-4 w-4 text-[#158B84] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              New accounts always receive the <code className="font-mono text-[#17242B]">public_user</code> role by default.{' '}
              <strong className="font-medium text-[#17242B]">collector</strong> and{' '}
              <strong className="font-medium text-[#17242B]">facility_operator</strong> roles require admin approval.
            </span>
          </div>
          <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
            Karachi · Eco Circuit
          </span>
        </section>
      </main>
    </div>
  );
}
