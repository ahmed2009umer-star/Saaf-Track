import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {RoleRequest, UserProfile} from '../types/saaftrack';
import {
  canChangeUserRole,
  canToggleUserActive,
  computeAdminUserMetrics,
  filterUsers,
  hasPendingRequestForRole,
} from './userManagement';

const u = (overrides: Partial<UserProfile>): UserProfile => ({
  uid: 'uid-1',
  displayName: 'Test User',
  email: 'user@example.com',
  role: 'public_user',
  isActive: true,
  ...overrides,
});

const req = (overrides: Partial<RoleRequest>): RoleRequest => ({
  id: 'REQ-1',
  applicantUid: 'uid-2',
  requestedRole: 'collector',
  applicantDetails: {
    fullName: 'Applicant',
    email: 'app@example.com',
    phone: '03001234567',
    district: 'South',
    organization: 'Crew A',
    experience: 'Five years in waste logistics.',
  },
  status: 'pending',
  ...overrides,
});

test('computeAdminUserMetrics returns zeros for empty Firestore lists', () => {
  assert.deepEqual(computeAdminUserMetrics([], []), {
    totalUsers: 0,
    publicUsers: 0,
    activeCollectors: 0,
    activeFacilityOperators: 0,
    activeAdmins: 0,
    inactiveUsers: 0,
    pendingRoleRequests: 0,
  });
});

test('computeAdminUserMetrics counts roles and active/pending states accurately', () => {
  const users = [
    u({uid: 'a1', role: 'admin', isActive: true}),
    u({uid: 'p1', role: 'public_user', isActive: true}),
    u({uid: 'p2', role: 'public_user', isActive: false}),
    u({uid: 'c1', role: 'collector', isActive: true}),
    u({uid: 'c2', role: 'collector', isActive: false}),
    u({uid: 'f1', role: 'facility_operator', isActive: true}),
  ];
  const requests = [
    req({id: 'r1', status: 'pending'}),
    req({id: 'r2', status: 'approved'}),
    req({id: 'r3', status: 'rejected'}),
  ];
  assert.deepEqual(computeAdminUserMetrics(users, requests), {
    totalUsers: 6,
    publicUsers: 2,
    activeCollectors: 1,
    activeFacilityOperators: 1,
    activeAdmins: 1,
    inactiveUsers: 2,
    pendingRoleRequests: 1,
  });
});

test('filterUsers searches name/email and filters by role and active status', () => {
  const users = [
    u({uid: '1', displayName: 'Ali Raza', email: 'ali@karachi.pk', role: 'collector', isActive: true}),
    u({uid: '2', displayName: 'Sara Ahmed', email: 'sara@karachi.pk', role: 'public_user', isActive: false}),
    u({uid: '3', displayName: 'Bilal Khan', email: 'bilal@karachi.pk', role: 'facility_operator', isActive: true}),
  ];

  assert.equal(filterUsers(users, {search: 'ali', role: 'all', status: 'all'}).length, 1);
  assert.equal(filterUsers(users, {search: 'sara@karachi', role: 'all', status: 'all'}).length, 1);
  assert.equal(filterUsers(users, {search: '', role: 'collector', status: 'active'}).length, 1);
  assert.equal(filterUsers(users, {search: '', role: 'all', status: 'inactive'}).length, 1);
  assert.equal(filterUsers(users, {search: 'nomatch', role: 'all', status: 'all'}).length, 0);
});

test('canToggleUserActive prevents self-deactivation and last-admin lockout', () => {
  const admin = u({uid: 'admin-1', role: 'admin', isActive: true});
  const otherAdmin = u({uid: 'admin-2', role: 'admin', isActive: true});
  const citizen = u({uid: 'user-1', role: 'public_user', isActive: true});

  assert.equal(
    canToggleUserActive({targetUser: admin, actorUid: 'admin-1', activeAdminCount: 2}).allowed,
    false
  );
  assert.equal(
    canToggleUserActive({targetUser: otherAdmin, actorUid: 'admin-1', activeAdminCount: 1}).allowed,
    false
  );
  assert.equal(
    canToggleUserActive({targetUser: otherAdmin, actorUid: 'admin-1', activeAdminCount: 2}).allowed,
    true
  );
  assert.equal(
    canToggleUserActive({targetUser: citizen, actorUid: 'admin-1', activeAdminCount: 1}).allowed,
    true
  );
});

test('canChangeUserRole prevents removing last admin or self-demotion', () => {
  const admin = u({uid: 'admin-1', role: 'admin', isActive: true});
  const secondAdmin = u({uid: 'admin-2', role: 'admin', isActive: true});

  assert.equal(
    canChangeUserRole({targetUser: admin, nextRole: 'public_user', actorUid: 'admin-1', activeAdminCount: 2}).allowed,
    false
  );
  assert.equal(
    canChangeUserRole({targetUser: secondAdmin, nextRole: 'collector', actorUid: 'admin-1', activeAdminCount: 1}).allowed,
    false
  );
  assert.equal(
    canChangeUserRole({targetUser: secondAdmin, nextRole: 'collector', actorUid: 'admin-1', activeAdminCount: 2}).allowed,
    true
  );
});

test('hasPendingRequestForRole prevents duplicate pending requests for same role', () => {
  const requests = [
    req({applicantUid: 'u1', requestedRole: 'collector', status: 'pending'}),
    req({applicantUid: 'u1', requestedRole: 'facility_operator', status: 'rejected'}),
  ];
  assert.equal(hasPendingRequestForRole(requests, 'u1', 'collector'), true);
  assert.equal(hasPendingRequestForRole(requests, 'u1', 'facility_operator'), false);
  assert.equal(hasPendingRequestForRole(requests, 'u2', 'collector'), false);
});
