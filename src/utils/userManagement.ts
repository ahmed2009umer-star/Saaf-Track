import type {RoleRequest, UserProfile, UserRole} from '../types/saaftrack';

export interface AdminUserMetrics {
  totalUsers: number;
  publicUsers: number;
  activeCollectors: number;
  activeFacilityOperators: number;
  activeAdmins: number;
  inactiveUsers: number;
  pendingRoleRequests: number;
}

/**
 * Computes real dashboard user and access counts from live Firestore records.
 * Returns zero for every metric when no records exist.
 */
export function computeAdminUserMetrics(
  users: UserProfile[],
  roleRequests: RoleRequest[]
): AdminUserMetrics {
  return {
    totalUsers: users.length,
    publicUsers: users.filter((u) => u.role === 'public_user').length,
    activeCollectors: users.filter((u) => u.role === 'collector' && u.isActive).length,
    activeFacilityOperators: users.filter((u) => u.role === 'facility_operator' && u.isActive)
      .length,
    activeAdmins: users.filter((u) => u.role === 'admin' && u.isActive).length,
    inactiveUsers: users.filter((u) => !u.isActive).length,
    pendingRoleRequests: roleRequests.filter((r) => r.status === 'pending').length,
  };
}

export interface UserFilterOptions {
  search: string;
  role: 'all' | UserRole;
  status: 'all' | 'active' | 'inactive';
}

export function filterUsers(users: UserProfile[], filters: UserFilterOptions): UserProfile[] {
  const q = filters.search.trim().toLowerCase();
  return users.filter((user) => {
    if (filters.role !== 'all' && user.role !== filters.role) {
      return false;
    }
    if (filters.status === 'active' && !user.isActive) {
      return false;
    }
    if (filters.status === 'inactive' && user.isActive) {
      return false;
    }
    if (q) {
      const matchName = user.displayName.toLowerCase().includes(q);
      const matchEmail = user.email.toLowerCase().includes(q);
      const matchUid = user.uid.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchUid) {
        return false;
      }
    }
    return true;
  });
}

export function canToggleUserActive(params: {
  targetUser: UserProfile;
  actorUid: string;
  activeAdminCount: number;
}): {allowed: boolean; reason?: string} {
  const {targetUser, actorUid, activeAdminCount} = params;
  if (targetUser.isActive && targetUser.uid === actorUid) {
    return {
      allowed: false,
      reason: 'You cannot deactivate your own currently signed-in admin account.',
    };
  }
  if (targetUser.isActive && targetUser.role === 'admin' && activeAdminCount <= 1) {
    return {
      allowed: false,
      reason: 'Cannot deactivate the last remaining active administrator.',
    };
  }
  return {allowed: true};
}

export function canChangeUserRole(params: {
  targetUser: UserProfile;
  nextRole: UserRole;
  actorUid: string;
  activeAdminCount: number;
}): {allowed: boolean; reason?: string} {
  const {targetUser, nextRole, actorUid, activeAdminCount} = params;
  if (targetUser.role === nextRole) {
    return {allowed: true};
  }
  if (
    targetUser.role === 'admin' &&
    targetUser.isActive &&
    nextRole !== 'admin' &&
    activeAdminCount <= 1
  ) {
    return {
      allowed: false,
      reason: 'Cannot remove admin role from the last remaining active administrator.',
    };
  }
  if (targetUser.uid === actorUid && targetUser.role === 'admin' && nextRole !== 'admin') {
    return {
      allowed: false,
      reason: 'Switch to another admin account before changing your own administrator role.',
    };
  }
  return {allowed: true};
}

export function hasPendingRequestForRole(
  requests: RoleRequest[],
  applicantUid: string,
  requestedRole: 'collector' | 'facility_operator'
): boolean {
  return requests.some(
    (r) =>
      r.applicantUid === applicantUid &&
      r.requestedRole === requestedRole &&
      r.status === 'pending'
  );
}
