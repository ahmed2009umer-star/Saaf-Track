import type {
  PortalId,
  RequestableRole,
  RoleRequest,
  UserRole,
} from '../types/saaftrack';

export interface PortalMeta {
  id: PortalId;
  requiredRole: UserRole;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  accentHex: string;
  allowRegistration: boolean;
  allowAccessRequest: boolean;
  requestedRole?: RequestableRole;
  capabilities: string[];
}

export const PORTAL_ORDER: PortalId[] = ['public', 'collector', 'facility', 'admin'];

export const PORTAL_CONFIG: Record<PortalId, PortalMeta> = {
  public: {
    id: 'public',
    requiredRole: 'public_user',
    title: 'Public User Portal',
    shortTitle: 'Public User',
    subtitle: 'Civic Reporting & Tracking',
    description:
      'Report illegal dumping, overflowing bins, or hazardous waste in Karachi and track the status of your submissions.',
    accentHex: '#A6F56B',
    allowRegistration: true,
    allowAccessRequest: false,
    capabilities: [
      'Register free account or sign in with Google',
      'Submit waste reports with district & optional GPS',
      'Track verification and collection status',
    ],
  },
  collector: {
    id: 'collector',
    requiredRole: 'collector',
    title: 'Collector Portal',
    shortTitle: 'Collector',
    subtitle: 'Field Pickup Operations',
    description:
      'View your assigned pickup routes, start collections, and log verified pickup weights in kilograms.',
    accentHex: '#39D5CB',
    allowRegistration: true,
    allowAccessRequest: true,
    requestedRole: 'collector',
    capabilities: [
      'Sign in for approved field collectors',
      'Submit a pending Collector Access Request',
      'Update assigned task progress & collected kg',
    ],
  },
  facility: {
    id: 'facility',
    requiredRole: 'facility_operator',
    title: 'Facility Operator Portal',
    shortTitle: 'Facility Operator',
    subtitle: 'Transfer, Sorting & Recycling',
    description:
      'Confirm incoming deliveries at your assigned transfer station and log recycling, composting, or disposal weights.',
    accentHex: '#F0B85B',
    allowRegistration: true,
    allowAccessRequest: true,
    requestedRole: 'facility_operator',
    capabilities: [
      'Sign in for approved facility operators',
      'Submit a pending Facility Access Request',
      'Confirm receipts & record processed outputs',
    ],
  },
  admin: {
    id: 'admin',
    requiredRole: 'admin',
    title: 'Admin Portal',
    shortTitle: 'Admin',
    subtitle: 'Governance & Dispatch',
    description:
      'Restricted access for authorized SaafTrack administrators to review reports, dispatch tasks, manage facilities, and approve roles.',
    accentHex: '#101D24',
    allowRegistration: false,
    allowAccessRequest: false,
    capabilities: [
      'Authorized administrator accounts only',
      'No public registration or self-promotion',
      'Approve role requests & monitor audit logs',
    ],
  },
};

export function getDefaultPortalForRole(role: UserRole): PortalId {
  switch (role) {
    case 'admin':
      return 'admin';
    case 'collector':
      return 'collector';
    case 'facility_operator':
      return 'facility';
    case 'public_user':
    default:
      return 'public';
  }
}

export function parsePortalFromHash(hash: string): PortalId | null {
  const clean = hash.replace(/^#\/?/, '').trim().toLowerCase();
  if (clean === 'portal/public' || clean === 'public') return 'public';
  if (clean === 'portal/admin' || clean === 'admin') return 'admin';
  if (clean === 'portal/collector' || clean === 'collector') return 'collector';
  if (clean === 'portal/facility' || clean === 'facility') return 'facility';
  return null;
}

export function portalToHash(portal: PortalId | null): string {
  return portal ? `#/portal/${portal}` : '#/portals';
}

export type PortalAccessResult =
  | {status: 'granted'}
  | {status: 'verify_email'}
  | {status: 'inactive'}
  | {status: 'pending_request'; request: RoleRequest}
  | {status: 'rejected_request'; request: RoleRequest; requestedRole: RequestableRole}
  | {status: 'needs_request'; requestedRole: RequestableRole}
  | {status: 'access_denied'; requiredRole: UserRole; actualRole: UserRole; recommendedPortal: PortalId};

/**
 * Pure server-mirrored portal access evaluator.
 * Never grants portal access based merely on portal selection.
 */
export function evaluatePortalAccess(params: {
  portal: PortalId;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
  roleRequests: RoleRequest[];
}): PortalAccessResult {
  const {portal, role, isActive, emailVerified, roleRequests} = params;
  const meta = PORTAL_CONFIG[portal];

  if (!emailVerified) {
    return {status: 'verify_email'};
  }
  if (!isActive) {
    return {status: 'inactive'};
  }
  if (role === meta.requiredRole) {
    return {status: 'granted'};
  }

  /* For Collector / Facility portals, allow public_user accounts to request access or check status */
  if (meta.allowAccessRequest && meta.requestedRole && role === 'public_user') {
    const matching = roleRequests
      .filter((r) => r.requestedRole === meta.requestedRole)
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

    const pending = matching.find((r) => r.status === 'pending');
    if (pending) {
      return {status: 'pending_request', request: pending};
    }
    const latestRejected = matching.find((r) => r.status === 'rejected');
    if (latestRejected) {
      return {
        status: 'rejected_request',
        request: latestRejected,
        requestedRole: meta.requestedRole,
      };
    }
    return {status: 'needs_request', requestedRole: meta.requestedRole};
  }

  return {
    status: 'access_denied',
    requiredRole: meta.requiredRole,
    actualRole: role,
    recommendedPortal: getDefaultPortalForRole(role),
  };
}

export function validateEmailAuthInput(
  mode: 'login' | 'register' | 'reset',
  input: {
    email: string;
    password?: string;
    confirmPassword?: string;
    displayName?: string;
  }
): Record<string, string> {
  const errors: Record<string, string> = {};
  const email = input.email.trim();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !emailRegex.test(email) || email.length > 254) {
    errors.email = 'Enter a valid email address.';
  }

  if (mode === 'reset') {
    return errors;
  }

  const password = input.password ?? '';
  if (mode === 'login') {
    if (!password) {
      errors.password = 'Enter your password.';
    }
  } else {
    const name = (input.displayName ?? '').trim();
    if (name.length < 2 || name.length > 120) {
      errors.displayName = 'Full name must be between 2 and 120 characters.';
    }
    if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    } else if (password.length > 128) {
      errors.password = 'Password must be 128 characters or fewer.';
    }
    if (input.confirmPassword !== undefined && password !== input.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }
  }

  return errors;
}

export function validateRoleRequestInput(input: {
  requestedRole: string;
  fullName: string;
  email: string;
  phone: string;
  district: string;
  organization: string;
  experience: string;
  notes?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.requestedRole !== 'collector' && input.requestedRole !== 'facility_operator') {
    errors.requestedRole = 'Only collector or facility_operator access can be requested.';
  }
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = 'Full name must be between 2 and 120 characters.';
  }
  const email = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    errors.email = 'A valid verified account email is required.';
  }
  const phone = input.phone.trim();
  if (phone.length < 7 || phone.length > 32) {
    errors.phone = 'Enter a valid contact phone number (7–32 characters).';
  }
  if (!input.district.trim() || input.district.trim().length > 64) {
    errors.district = 'Select a Karachi district.';
  }
  const org = input.organization.trim();
  if (org.length < 2 || org.length > 120) {
    errors.organization = 'Enter your team, contractor, or facility name (2–120 characters).';
  }
  const exp = input.experience.trim();
  if (exp.length < 10 || exp.length > 1000) {
    errors.experience = 'Describe your operational role or experience (10–1,000 characters).';
  }
  if (input.notes && input.notes.trim().length > 500) {
    errors.notes = 'Additional notes must be under 500 characters.';
  }

  return errors;
}

export function mapFirebaseAuthError(errorCode: string): string {
  switch (errorCode) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet allowlisted in Firebase Authentication Authorized Domains.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not yet enabled in Firebase Console (Authentication → Sign-in method).';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In or reset your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Double-check your credentials or reset your password.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your connection.';
    default:
      return 'Authentication failed. Please try again.';
  }
}

export function canRoleApproveRequests(role: UserRole): boolean {
  return role === 'admin';
}

export function canRoleSelfPromote(currentRole: UserRole, targetRole: UserRole): boolean {
  return currentRole === targetRole;
}

export type AuthGateDecision =
  | {kind: 'loading'}
  | {kind: 'unauthenticated'}
  | {kind: 'error'; message: string}
  | {kind: 'resolved'; access: PortalAccessResult};

/**
 * Pure gate resolver preventing any premature Access Denied flash while
 * authentication, Firestore profile fetch, or admin registry checks are in flight.
 * Never grants access while loading and never treats an unloaded profile as public_user.
 */
export function resolveAuthGateState(params: {
  authReady: boolean;
  hasUser: boolean;
  emailVerified: boolean;
  authorizationLoading: boolean;
  profileError: string | null;
  resolvedRole: UserRole | null;
  isActive: boolean;
  portal: PortalId;
  roleRequests: RoleRequest[];
}): AuthGateDecision {
  if (!params.authReady) {
    return {kind: 'loading'};
  }
  if (!params.hasUser) {
    return {kind: 'unauthenticated'};
  }
  if (params.authorizationLoading) {
    return {kind: 'loading'};
  }
  if (params.profileError) {
    return {kind: 'error', message: params.profileError};
  }
  if (!params.emailVerified) {
    return {kind: 'resolved', access: {status: 'verify_email'}};
  }
  if (!params.resolvedRole) {
    return {kind: 'loading'};
  }
  return {
    kind: 'resolved',
    access: evaluatePortalAccess({
      portal: params.portal,
      role: params.resolvedRole,
      isActive: params.isActive,
      emailVerified: params.emailVerified,
      roleRequests: params.roleRequests,
    }),
  };
}

