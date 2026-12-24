import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {RoleRequest} from '../types/saaftrack';
import {
  canRoleApproveRequests,
  evaluatePortalAccess,
  getDefaultPortalForRole,
  mapFirebaseAuthError,
  parsePortalFromHash,
  PORTAL_CONFIG,
  portalToHash,
  resolveAuthGateState,
  validateEmailAuthInput,
  validateRoleRequestInput,
} from './portalAuth';

const makeRequest = (overrides: Partial<RoleRequest>): RoleRequest => ({
  id: 'REQ-1',
  applicantUid: 'user-1',
  requestedRole: 'collector',
  applicantDetails: {
    fullName: 'Ali Raza',
    email: 'ali@example.com',
    phone: '03001234567',
    district: 'South',
    organization: 'Karachi South Crew',
    experience: 'Three years of municipal waste pickup.',
  },
  status: 'pending',
  ...overrides,
});

test('Admin portal strictly disables public registration and access requests', () => {
  assert.equal(PORTAL_CONFIG.admin.allowRegistration, false);
  assert.equal(PORTAL_CONFIG.admin.allowAccessRequest, false);
  assert.equal(PORTAL_CONFIG.public.allowRegistration, true);
  assert.equal(PORTAL_CONFIG.collector.allowAccessRequest, true);
  assert.equal(PORTAL_CONFIG.facility.allowAccessRequest, true);
});

test('Public registration validation enforces email, name, password, and confirm match', () => {
  const errs = validateEmailAuthInput('register', {
    displayName: 'A',
    email: 'bad-email',
    password: '123',
    confirmPassword: '456',
  });
  assert.ok(errs.displayName);
  assert.ok(errs.email);
  assert.ok(errs.password);
  assert.ok(errs.confirmPassword);

  const ok = validateEmailAuthInput('register', {
    displayName: 'Ahmed Khan',
    email: 'ahmed@example.com',
    password: 'strong-password',
    confirmPassword: 'strong-password',
  });
  assert.deepEqual(ok, {});
});

test('Role request validation strictly rejects admin or public_user escalation requests', () => {
  const adminAttempt = validateRoleRequestInput({
    requestedRole: 'admin',
    fullName: 'Ahmed Khan',
    email: 'ahmed@example.com',
    phone: '03001234567',
    district: 'East',
    organization: 'Ops',
    experience: 'Testing escalation block.',
  });
  assert.ok(adminAttempt.requestedRole);

  const publicAttempt = validateRoleRequestInput({
    requestedRole: 'public_user',
    fullName: 'Ahmed Khan',
    email: 'ahmed@example.com',
    phone: '03001234567',
    district: 'East',
    organization: 'Ops',
    experience: 'Testing escalation block.',
  });
  assert.ok(publicAttempt.requestedRole);

  const validCollector = validateRoleRequestInput({
    requestedRole: 'collector',
    fullName: 'Ahmed Khan',
    email: 'ahmed@example.com',
    phone: '03001234567',
    district: 'East',
    organization: 'East Zone Dispatch',
    experience: 'Municipal pickup team supervisor in Gulshan.',
  });
  assert.deepEqual(validCollector, {});
});

test('Portal access check blocks unverified emails and inactive accounts', () => {
  const unverified = evaluatePortalAccess({
    portal: 'public',
    role: 'public_user',
    isActive: true,
    emailVerified: false,
    roleRequests: [],
  });
  assert.equal(unverified.status, 'verify_email');

  const inactive = evaluatePortalAccess({
    portal: 'admin',
    role: 'admin',
    isActive: false,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(inactive.status, 'inactive');
});

test('Unauthorized portal selection is denied regardless of chosen portal', () => {
  const pubTryingAdmin = evaluatePortalAccess({
    portal: 'admin',
    role: 'public_user',
    isActive: true,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(pubTryingAdmin.status, 'access_denied');
  if (pubTryingAdmin.status === 'access_denied') {
    assert.equal(pubTryingAdmin.requiredRole, 'admin');
    assert.equal(pubTryingAdmin.recommendedPortal, 'public');
  }

  const collectorTryingAdmin = evaluatePortalAccess({
    portal: 'admin',
    role: 'collector',
    isActive: true,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(collectorTryingAdmin.status, 'access_denied');

  const collectorTryingFacility = evaluatePortalAccess({
    portal: 'facility',
    role: 'collector',
    isActive: true,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(collectorTryingFacility.status, 'access_denied');
});

test('Collector and Facility portals return needs_request, pending_request, rejected_request, and granted accurately', () => {
  const needs = evaluatePortalAccess({
    portal: 'collector',
    role: 'public_user',
    isActive: true,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(needs.status, 'needs_request');

  const pending = evaluatePortalAccess({
    portal: 'collector',
    role: 'public_user',
    isActive: true,
    emailVerified: true,
    roleRequests: [makeRequest({requestedRole: 'collector', status: 'pending'})],
  });
  assert.equal(pending.status, 'pending_request');

  const rejected = evaluatePortalAccess({
    portal: 'facility',
    role: 'public_user',
    isActive: true,
    emailVerified: true,
    roleRequests: [makeRequest({requestedRole: 'facility_operator', status: 'rejected', reviewNote: 'Incomplete info'})],
  });
  assert.equal(rejected.status, 'rejected_request');

  const approved = evaluatePortalAccess({
    portal: 'facility',
    role: 'facility_operator',
    isActive: true,
    emailVerified: true,
    roleRequests: [],
  });
  assert.equal(approved.status, 'granted');
});

test('Only admin role can approve requests and hash routing maps cleanly', () => {
  assert.equal(canRoleApproveRequests('admin'), true);
  assert.equal(canRoleApproveRequests('public_user'), false);
  assert.equal(canRoleApproveRequests('collector'), false);
  assert.equal(canRoleApproveRequests('facility_operator'), false);

  assert.equal(parsePortalFromHash('#/portal/admin'), 'admin');
  assert.equal(parsePortalFromHash('#/portal/collector'), 'collector');
  assert.equal(parsePortalFromHash('#/portal/facility'), 'facility');
  assert.equal(parsePortalFromHash('#/portal/public'), 'public');
  assert.equal(parsePortalFromHash('#/portals'), null);
  assert.equal(portalToHash('facility'), '#/portal/facility');
  assert.equal(portalToHash(null), '#/portals');
  assert.equal(getDefaultPortalForRole('facility_operator'), 'facility');
});

test('Firebase auth error codes map to safe user-facing messages', () => {
  assert.equal(mapFirebaseAuthError('auth/popup-closed-by-user'), '');
  assert.ok(mapFirebaseAuthError('auth/invalid-credential').includes('Invalid email or password'));
  assert.ok(mapFirebaseAuthError('auth/operation-not-allowed').includes('Firebase Console'));
});

test('resolveAuthGateState keeps loading during auth init, slow profile fetch, and refresh (never flashes Access Denied)', () => {
  /* Auth initializing on refresh */
  assert.equal(
    resolveAuthGateState({
      authReady: false,
      hasUser: false,
      emailVerified: false,
      authorizationLoading: true,
      profileError: null,
      resolvedRole: null,
      isActive: true,
      portal: 'admin',
      roleRequests: [],
    }).kind,
    'loading'
  );

  /* Admin just logged in — authReady=true, user exists, Firestore profile still loading */
  assert.equal(
    resolveAuthGateState({
      authReady: true,
      hasUser: true,
      emailVerified: true,
      authorizationLoading: true,
      profileError: null,
      resolvedRole: null,
      isActive: true,
      portal: 'admin',
      roleRequests: [],
    }).kind,
    'loading'
  );

  /* Defensive: resolvedRole still null even if authorizationLoading flag cleared */
  assert.equal(
    resolveAuthGateState({
      authReady: true,
      hasUser: true,
      emailVerified: true,
      authorizationLoading: false,
      profileError: null,
      resolvedRole: null,
      isActive: true,
      portal: 'collector',
      roleRequests: [],
    }).kind,
    'loading'
  );

  /* Firestore profile load failure shows retryable error, NEVER Access Denied */
  const errDecision = resolveAuthGateState({
    authReady: true,
    hasUser: true,
    emailVerified: true,
    authorizationLoading: false,
    profileError: 'Network failure',
    resolvedRole: null,
    isActive: true,
    portal: 'admin',
    roleRequests: [],
  });
  assert.equal(errDecision.kind, 'error');
});

test('resolveAuthGateState grants authorized roles and denies unauthorized roles only after full resolution', () => {
  const adminGranted = resolveAuthGateState({
    authReady: true,
    hasUser: true,
    emailVerified: true,
    authorizationLoading: false,
    profileError: null,
    resolvedRole: 'admin',
    isActive: true,
    portal: 'admin',
    roleRequests: [],
  });
  assert.deepEqual(adminGranted, {kind: 'resolved', access: {status: 'granted'}});

  const publicDeniedAdmin = resolveAuthGateState({
    authReady: true,
    hasUser: true,
    emailVerified: true,
    authorizationLoading: false,
    profileError: null,
    resolvedRole: 'public_user',
    isActive: true,
    portal: 'admin',
    roleRequests: [],
  });
  assert.equal(publicDeniedAdmin.kind, 'resolved');
  if (publicDeniedAdmin.kind === 'resolved') {
    assert.equal(publicDeniedAdmin.access.status, 'access_denied');
  }

  const collectorGranted = resolveAuthGateState({
    authReady: true,
    hasUser: true,
    emailVerified: true,
    authorizationLoading: false,
    profileError: null,
    resolvedRole: 'collector',
    isActive: true,
    portal: 'collector',
    roleRequests: [],
  });
  assert.deepEqual(collectorGranted, {kind: 'resolved', access: {status: 'granted'}});

  const facilityGranted = resolveAuthGateState({
    authReady: true,
    hasUser: true,
    emailVerified: true,
    authorizationLoading: false,
    profileError: null,
    resolvedRole: 'facility_operator',
    isActive: true,
    portal: 'facility',
    roleRequests: [],
  });
  assert.deepEqual(facilityGranted, {kind: 'resolved', access: {status: 'granted'}});

  const signedOut = resolveAuthGateState({
    authReady: true,
    hasUser: false,
    emailVerified: false,
    authorizationLoading: false,
    profileError: null,
    resolvedRole: null,
    isActive: true,
    portal: 'admin',
    roleRequests: [],
  });
  assert.deepEqual(signedOut, {kind: 'unauthenticated'});
});
