import {useState, type FormEvent} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import type {PortalId, RequestableRole, RoleRequest} from '../../types/saaftrack';
import {KARACHI_DISTRICTS, ROLE_LABELS} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {
  PORTAL_CONFIG,
  validateRoleRequestInput,
  type PortalAccessResult,
} from '../../utils/portalAuth';
import {Button} from '../ui/Button';
import {Input, Select, Textarea} from '../ui/FormControls';
import {SaafTrackLogo} from '../ui/SaafTrackLogo';
import {StatusBadge} from '../ui/StatusBadge';

interface PortalGateScreenProps {
  portal: PortalId;
  accessResult: Exclude<PortalAccessResult, {status: 'granted'}>;
  onSwitchPortal: (portal: PortalId | null) => void;
  onSubmitRoleRequest: (params: {
    requestedRole: RequestableRole;
    fullName: string;
    email: string;
    phone: string;
    district: string;
    organization: string;
    experience: string;
    notes?: string;
  }) => Promise<void>;
}

export function PortalGateScreen({
  portal,
  accessResult,
  onSwitchPortal,
  onSubmitRoleRequest,
}: PortalGateScreenProps) {
  const {
    user,
    profile,
    effectiveRole,
    signingIn,
    authError,
    authNotice,
    resendVerificationEmail,
    checkEmailVerification,
    refreshProfile,
    signOutUser,
  } = useAuth();

  const meta = PORTAL_CONFIG[portal];
  const [showResubmitForm, setShowResubmitForm] = useState(false);

  /* Access Request Form State */
  const [fullName, setFullName] = useState(profile?.displayName ?? user?.displayName ?? '');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState<string>(KARACHI_DISTRICTS[0]);
  const [organization, setOrganization] = useState('');
  const [experience, setExperience] = useState('');
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleRequestSubmit = async (e: FormEvent, requestedRole: RequestableRole) => {
    e.preventDefault();
    const accountEmail = user?.email ?? profile?.email ?? '';
    const errs = validateRoleRequestInput({
      requestedRole,
      fullName,
      email: accountEmail,
      phone,
      district,
      organization,
      experience,
      notes,
    });
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmitRoleRequest({
        requestedRole,
        fullName,
        email: accountEmail,
        phone,
        district,
        organization,
        experience,
        notes: notes.trim() || undefined,
      });
      setShowResubmitForm(false);
      await refreshProfile();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Could not submit your access request. Confirm your email is verified and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderRequestForm = (requestedRole: RequestableRole, previousRequest?: RoleRequest) => (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0E6B66]">
          <ShieldCheck className="h-4 w-4 text-[#158B84]" />
          <span>Access Application</span>
        </div>
        <h2 className="text-[21px] font-semibold text-[#17242B]">
          Request {requestedRole === 'collector' ? 'Collector' : 'Facility Operator'} Access
        </h2>
        <p className="text-[13px] text-[#68777D] leading-relaxed">
          Your account currently holds the <code className="font-mono text-[#17242B]">public_user</code> role.
          Submit this form to create a pending request. Permissions remain unchanged until an
          administrator reviews and approves your application.
        </p>
      </div>

      {previousRequest?.status === 'rejected' && (
        <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] p-3 text-[12.5px] text-[#A9322E]">
          <div className="font-semibold">Previous request was rejected</div>
          {previousRequest.reviewNote && (
            <p className="mt-1">Reviewer note: {previousRequest.reviewNote}</p>
          )}
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] p-3 text-[12.5px] text-[#A9322E]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleRequestSubmit(e, requestedRole)} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={formErrors.fullName}
            placeholder="Your full name"
            disabled={submitting}
          />
          <Input
            label="Verified Account Email"
            value={user?.email ?? ''}
            disabled
            hint="Locked to your signed-in account"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Phone Number"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={formErrors.phone}
            placeholder="e.g., 0300-1234567"
            disabled={submitting}
          />
          <Select
            label="Operating District"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            error={formErrors.district}
            disabled={submitting}
            options={KARACHI_DISTRICTS.map((d) => ({value: d, label: d}))}
          />
        </div>

        <Input
          label={requestedRole === 'collector' ? 'Crew / Contractor Name' : 'Facility / Organization Name'}
          value={organization}
          onChange={(e) => setOrganization(e.target.value)}
          error={formErrors.organization}
          placeholder={
            requestedRole === 'collector'
              ? 'e.g., Korangi Zone Field Unit'
              : 'e.g., Landhi Transfer Station'
          }
          disabled={submitting}
        />

        <Textarea
          label="Operational Role & Experience"
          rows={3}
          value={experience}
          onChange={(e) => setExperience(e.target.value)}
          error={formErrors.experience}
          placeholder="Briefly describe your assignment, vehicle/facility duties, or prior experience (min 10 characters)."
          disabled={submitting}
        />

        <Textarea
          label="Additional Notes (Optional)"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          error={formErrors.notes}
          placeholder="Supervisor reference or preferred shift timing"
          disabled={submitting}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAF0F0]">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onSwitchPortal('public')}
            disabled={submitting}
          >
            Go to Public Portal
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Submitting Request...' : 'Submit Pending Request'}
          </Button>
        </div>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F6] text-[#17242B]">
      <header className="bg-[#101D24] text-[#EAF0F0] border-b border-[#1F333D]">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
          <SaafTrackLogo tone="light" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchPortal(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C4450] px-3 py-1.5 text-[12px] font-medium text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Portals</span>
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C4450] px-3 py-1.5 text-[12px] font-medium text-[#C8D6DC] hover:bg-[#192C36] hover:text-[#FFFFFF] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-xl bg-[#FFFFFF] border border-[#DDE6E5] rounded-xl p-7 sm:p-8 space-y-5">
          {accessResult.status === 'verify_email' && (
            <div className="space-y-4">
              <div className="h-11 w-11 rounded-lg bg-[#E8FAF8] border border-[#39D5CB]/60 flex items-center justify-center text-[#0E6B66]">
                <MailCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[21px] font-semibold text-[#17242B]">Verify Your Email Address</h2>
                <p className="text-[13.5px] text-[#68777D] leading-relaxed">
                  We require verified email ownership before creating your Firestore profile or
                  granting portal access. Click the verification link sent to{' '}
                  <strong className="text-[#17242B]">{user?.email}</strong>.
                </p>
              </div>
              {authError && (
                <div role="alert" className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] p-3 text-[12.5px] text-[#A9322E]">
                  {authError}
                </div>
              )}
              {authNotice && (
                <div role="status" className="rounded-lg border border-[#39D5CB]/60 bg-[#E8FAF8] p-3 text-[12.5px] text-[#0E6B66]">
                  {authNotice}
                </div>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                <Button
                  variant="primary"
                  disabled={signingIn}
                  leftIcon={<RefreshCw className="h-4 w-4 text-[#A6F56B]" />}
                  onClick={() => void checkEmailVerification()}
                >
                  I&apos;ve Verified — Continue
                </Button>
                <Button
                  variant="secondary"
                  disabled={signingIn}
                  onClick={() => void resendVerificationEmail()}
                >
                  Resend Verification Email
                </Button>
              </div>
            </div>
          )}

          {accessResult.status === 'inactive' && (
            <div className="space-y-4">
              <div className="h-11 w-11 rounded-lg bg-[#FDECEB] border border-[#E8ABA9] flex items-center justify-center text-[#A9322E]">
                <XCircle className="h-5 w-5" />
              </div>
              <h2 className="text-[21px] font-semibold text-[#17242B]">Account Deactivated</h2>
              <p className="text-[13.5px] text-[#68777D] leading-relaxed">
                This SaafTrack account has been deactivated by an administrator. Contact your
                system administrator to restore access.
              </p>
              <Button variant="secondary" onClick={() => void signOutUser()}>
                Sign Out
              </Button>
            </div>
          )}

          {accessResult.status === 'access_denied' && (
            <div className="space-y-5">
              <div className="h-11 w-11 rounded-lg bg-[#FDECEB] border border-[#E8ABA9] flex items-center justify-center text-[#A9322E]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[21px] font-semibold text-[#17242B]">
                  Access Denied for {meta.title}
                </h2>
                <p className="text-[13.5px] text-[#68777D] leading-relaxed">
                  Selecting a portal never grants permissions. Your verified account currently holds
                  the <strong className="text-[#17242B]">{ROLE_LABELS[accessResult.actualRole]}</strong>{' '}
                  role (<code className="font-mono">{accessResult.actualRole}</code>), while this
                  portal requires <strong className="text-[#17242B]">{ROLE_LABELS[accessResult.requiredRole]}</strong>{' '}
                  (<code className="font-mono">{accessResult.requiredRole}</code>).
                </p>
              </div>
              <div className="rounded-lg border border-[#DDE6E5] bg-[#F8FAFA] p-3.5 text-[12.5px] text-[#68777D] space-y-1">
                <div>Signed in as: <span className="font-medium text-[#17242B]">{user?.email}</span></div>
                <div>Account UID: <span className="font-mono text-[#17242B]">{user?.uid}</span></div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  onClick={() => onSwitchPortal(accessResult.recommendedPortal)}
                >
                  Open {PORTAL_CONFIG[accessResult.recommendedPortal].shortTitle} Portal
                </Button>
                <Button variant="secondary" onClick={() => void signOutUser()}>
                  Sign Out &amp; Switch Account
                </Button>
              </div>
            </div>
          )}

          {accessResult.status === 'pending_request' && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="h-11 w-11 rounded-lg bg-[#FDF4E3] border border-[#F0B85B]/70 flex items-center justify-center text-[#8A5809]">
                  <Clock className="h-5 w-5" />
                </div>
                <StatusBadge status="Pending" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[21px] font-semibold text-[#17242B]">
                  Approval Pending
                </h2>
                <p className="text-[13.5px] text-[#68777D] leading-relaxed">
                  Your request for{' '}
                  <strong className="text-[#17242B]">
                    {ROLE_LABELS[accessResult.request.requestedRole]}
                  </strong>{' '}
                  access is awaiting administrator review. Your permissions remain{' '}
                  <code className="font-mono text-[#17242B]">{effectiveRole}</code> until approved.
                </p>
              </div>
              <dl className="rounded-lg border border-[#DDE6E5] bg-[#F8FAFA] divide-y divide-[#EAF0F0] text-[12.5px]">
                <div className="px-4 py-2.5 flex justify-between gap-3">
                  <dt className="text-[#68777D]">Request ID</dt>
                  <dd className="font-mono text-[#17242B]">{accessResult.request.id}</dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-3">
                  <dt className="text-[#68777D]">Organization</dt>
                  <dd className="font-medium text-[#17242B]">{accessResult.request.applicantDetails.organization}</dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-3">
                  <dt className="text-[#68777D]">District</dt>
                  <dd className="text-[#17242B]">{accessResult.request.applicantDetails.district}</dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-3">
                  <dt className="text-[#68777D]">Submitted</dt>
                  <dd className="text-[#17242B]">{formatTimestamp(accessResult.request.createdAt)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  leftIcon={<RefreshCw className="h-4 w-4 text-[#A6F56B]" />}
                  onClick={() => void refreshProfile()}
                  disabled={signingIn}
                >
                  Check Approval Status
                </Button>
                <Button variant="secondary" onClick={() => onSwitchPortal('public')}>
                  Use Public Portal
                </Button>
              </div>
            </div>
          )}

          {accessResult.status === 'rejected_request' && !showResubmitForm && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="h-11 w-11 rounded-lg bg-[#FDECEB] border border-[#E8ABA9] flex items-center justify-center text-[#A9322E]">
                  <XCircle className="h-5 w-5" />
                </div>
                <StatusBadge status="Rejected" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[21px] font-semibold text-[#17242B]">
                  Access Request Rejected
                </h2>
                <p className="text-[13.5px] text-[#68777D] leading-relaxed">
                  An administrator declined your previous request for{' '}
                  <strong className="text-[#17242B]">
                    {ROLE_LABELS[accessResult.requestedRole]}
                  </strong>{' '}
                  access.
                </p>
              </div>
              {accessResult.request.reviewNote && (
                <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] p-3.5 text-[13px] text-[#A9322E]">
                  <div className="text-[11.5px] font-semibold mb-0.5">Reviewer Note</div>
                  {accessResult.request.reviewNote}
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  leftIcon={<CheckCircle2 className="h-4 w-4 text-[#A6F56B]" />}
                  onClick={() => setShowResubmitForm(true)}
                >
                  Submit Updated Request
                </Button>
                <Button variant="secondary" onClick={() => onSwitchPortal('public')}>
                  Go to Public Portal
                </Button>
              </div>
            </div>
          )}

          {accessResult.status === 'rejected_request' &&
            showResubmitForm &&
            renderRequestForm(accessResult.requestedRole, accessResult.request)}

          {accessResult.status === 'needs_request' &&
            renderRequestForm(accessResult.requestedRole)}
        </div>
      </main>
    </div>
  );
}
