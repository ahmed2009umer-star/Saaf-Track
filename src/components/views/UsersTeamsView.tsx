import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Info,
  Power,
  Shield,
  Truck,
  UserCheck,
  Users,
  Warehouse,
  XCircle,
} from 'lucide-react';
import type {
  ActivityLog,
  Facility,
  RoleRequest,
  UserProfile,
  UserRole,
} from '../../types/saaftrack';
import {ROLE_LABELS} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {
  canChangeUserRole,
  canToggleUserActive,
  computeAdminUserMetrics,
  filterUsers,
} from '../../utils/userManagement';
import {Avatar} from '../ui/Avatar';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {SearchInput, Select, Textarea} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {StatusBadge} from '../ui/StatusBadge';

interface UsersTeamsViewProps {
  currentUserUid: string;
  currentUserProfile: UserProfile | null;
  currentRole: UserRole;
  users: UserProfile[];
  roleRequests: RoleRequest[];
  facilities: Facility[];
  activityLogs: ActivityLog[];
  loading: boolean;
  onUpdateRole: (params: {
    targetUid: string;
    role: UserRole;
    isActive: boolean;
    previousRole: UserRole;
    previousIsActive: boolean;
  }) => Promise<void>;
  onApproveRequest: (params: {
    request: RoleRequest;
    reviewNote?: string;
    assignedFacilityId?: string;
  }) => Promise<void>;
  onRejectRequest: (params: {request: RoleRequest; reviewNote?: string}) => Promise<void>;
}

const REQUEST_STATUS_MAP = {
  pending: 'Pending',
  approved: 'Processed',
  rejected: 'Rejected',
} as const;

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  admin: 'border-[#101D24]/25 bg-[#101D24] text-[#EAF0F0]',
  collector: 'border-[#39D5CB]/60 bg-[#E8FAF8] text-[#0E6B66]',
  facility_operator: 'border-[#F0B85B]/70 bg-[#FDF4E3] text-[#8A5809]',
  public_user: 'border-[#DDE6E5] bg-[#F4F7F6] text-[#45565D]',
};

function RoleTag({role}: {role: UserRole}) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ${ROLE_BADGE_CLASSES[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

function formatMetadata(metadata?: string): string {
  if (!metadata) return '—';
  try {
    const parsed = JSON.parse(metadata) as Record<string, unknown>;
    const entries = Object.entries(parsed).filter(([, v]) => v !== null && v !== undefined && v !== '');
    if (entries.length === 0) return '—';
    return entries.map(([k, v]) => `${k}: ${String(v)}`).join(' · ');
  } catch {
    return metadata;
  }
}

export function UsersTeamsView({
  currentUserUid,
  currentUserProfile,
  currentRole,
  users,
  roleRequests,
  facilities,
  activityLogs,
  loading,
  onUpdateRole,
  onApproveRequest,
  onRejectRequest,
}: UsersTeamsViewProps) {
  const [tab, setTab] = useState<'users' | 'requests' | 'logs'>('users');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  /* User detail + role change state */
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [draftRole, setDraftRole] = useState<UserRole>('public_user');
  const [confirmRoleSave, setConfirmRoleSave] = useState(false);
  const [savingUserAction, setSavingUserAction] = useState(false);
  const [userActionError, setUserActionError] = useState<string | null>(null);

  /* Activate / deactivate confirmation modal state */
  const [statusTarget, setStatusTarget] = useState<UserProfile | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  /* Role request review modal state */
  const [reviewingRequest, setReviewingRequest] = useState<RoleRequest | null>(null);
  const [pendingDecision, setPendingDecision] = useState<'approve' | 'reject' | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [facilityChoices, setFacilityChoices] = useState<Record<string, string>>({});
  const [actingReqId, setActingReqId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const metrics = useMemo(() => computeAdminUserMetrics(users, roleRequests), [users, roleRequests]);
  const pendingRequests = useMemo(
    () => roleRequests.filter((r) => r.status === 'pending'),
    [roleRequests]
  );
  const reviewedRequests = useMemo(
    () => roleRequests.filter((r) => r.status !== 'pending'),
    [roleRequests]
  );
  const filteredUsers = useMemo(
    () => filterUsers(users, {search, role: roleFilter, status: statusFilter}),
    [users, search, roleFilter, statusFilter]
  );
  const facilityMap = useMemo(
    () => new Map(facilities.map((f) => [f.id, `${f.name} (${f.district})`])),
    [facilities]
  );

  if (currentRole !== 'admin') {
    return (
      <div className="space-y-5 max-w-2xl">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">My Profile</h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Your role is enforced server-side by Firestore Security Rules and cannot be self-elevated
          </p>
        </div>

        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar
              alt={currentUserProfile?.displayName ?? 'User'}
              initials={(currentUserProfile?.displayName ?? 'U').slice(0, 2).toUpperCase()}
              size="lg"
            />
            <div>
              <h3 className="text-[16px] font-semibold text-[#17242B]">
                {currentUserProfile?.displayName ?? 'Authenticated User'}
              </h3>
              <p className="text-[13px] text-[#68777D]">{currentUserProfile?.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#EAF0F0] text-[13px]">
            <div>
              <div className="text-[#68777D] text-[12px]">Assigned Role</div>
              <div className="font-semibold text-[#101D24] mt-0.5">{ROLE_LABELS[currentRole]}</div>
            </div>
            <div>
              <div className="text-[#68777D] text-[12px]">Firebase UID</div>
              <div className="font-mono text-[12px] text-[#17242B] mt-0.5 break-all">
                {currentUserProfile?.uid}
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const activeFilters =
    search.trim().length > 0 || roleFilter !== 'all' || statusFilter !== 'all';

  const openUserDetails = (userRow: UserProfile) => {
    setSelectedUser(userRow);
    setDraftRole(userRow.role);
    setConfirmRoleSave(false);
    setUserActionError(null);
  };

  const openStatusConfirmation = (userRow: UserProfile) => {
    setStatusTarget(userRow);
    setStatusError(null);
  };

  const openReviewModal = (req: RoleRequest, decision: 'approve' | 'reject' | null = null) => {
    setReviewingRequest(req);
    setPendingDecision(decision);
    setRequestError(null);
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    const guard = canToggleUserActive({
      targetUser: statusTarget,
      actorUid: currentUserUid,
      activeAdminCount: metrics.activeAdmins,
    });
    if (!guard.allowed) {
      setStatusError(guard.reason ?? 'Status change is not permitted.');
      return;
    }

    setSavingUserAction(true);
    setStatusError(null);
    try {
      const nextActive = !statusTarget.isActive;
      await onUpdateRole({
        targetUid: statusTarget.uid,
        role: statusTarget.role,
        isActive: nextActive,
        previousRole: statusTarget.role,
        previousIsActive: statusTarget.isActive,
      });
      if (selectedUser && selectedUser.uid === statusTarget.uid) {
        setSelectedUser({...selectedUser, isActive: nextActive});
      }
      setStatusTarget(null);
    } catch (error) {
      setStatusError(
        error instanceof Error ? error.message : 'Failed to update account status in Firestore.'
      );
    } finally {
      setSavingUserAction(false);
    }
  };

  const handleConfirmRoleUpdate = async () => {
    if (!selectedUser) return;
    const guard = canChangeUserRole({
      targetUser: selectedUser,
      nextRole: draftRole,
      actorUid: currentUserUid,
      activeAdminCount: metrics.activeAdmins,
    });
    if (!guard.allowed) {
      setUserActionError(guard.reason ?? 'Role change is not permitted.');
      setConfirmRoleSave(false);
      return;
    }

    setSavingUserAction(true);
    setUserActionError(null);
    try {
      await onUpdateRole({
        targetUid: selectedUser.uid,
        role: draftRole,
        isActive: selectedUser.isActive,
        previousRole: selectedUser.role,
        previousIsActive: selectedUser.isActive,
      });
      setSelectedUser({...selectedUser, role: draftRole});
      setConfirmRoleSave(false);
    } catch (error) {
      setUserActionError(
        error instanceof Error ? error.message : 'Failed to update user role in Firestore.'
      );
    } finally {
      setSavingUserAction(false);
    }
  };

  const executeRequestDecision = async (req: RoleRequest, decision: 'approve' | 'reject') => {
    setActingReqId(req.id);
    setRequestError(null);
    try {
      if (decision === 'approve') {
        await onApproveRequest({
          request: req,
          reviewNote: reviewNotes[req.id],
          assignedFacilityId: facilityChoices[req.id] || undefined,
        });
      } else {
        await onRejectRequest({
          request: req,
          reviewNote: reviewNotes[req.id],
        });
      }
      setReviewingRequest(null);
      setPendingDecision(null);
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : `Failed to ${decision} access request.`
      );
    } finally {
      setActingReqId(null);
    }
  };

  const userColumns: DataTableColumn<UserProfile & {id: string}>[] = [
    {
      key: 'user',
      header: 'User',
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-[200px]">
          <Avatar
            alt={row.displayName}
            initials={(row.displayName || row.email || 'U').slice(0, 2).toUpperCase()}
            size="sm"
          />
          <div className="min-w-0">
            <div className="font-medium text-[#17242B] truncate flex items-center gap-1.5">
              <span className="truncate">{row.displayName || 'Unnamed User'}</span>
              {row.uid === currentUserUid && (
                <span className="text-[10.5px] font-mono text-[#68777D]">(you)</span>
              )}
            </div>
            <div className="text-[12px] text-[#68777D] truncate">{row.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <RoleTag role={row.role} />,
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (row) => <StatusBadge status={row.isActive ? 'Active' : 'Inactive'} />,
    },
    {
      key: 'createdAt',
      header: 'Registered',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const toggleGuard = canToggleUserActive({
          targetUser: row,
          actorUid: currentUserUid,
          activeAdminCount: metrics.activeAdmins,
        });
        return (
          <div
            className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => openUserDetails(row)}
            >
              Details
            </Button>
            <Button
              variant={row.isActive ? 'danger' : 'secondary'}
              size="sm"
              disabled={!toggleGuard.allowed}
              title={toggleGuard.reason}
              leftIcon={<Power className="h-3.5 w-3.5" />}
              onClick={() => openStatusConfirmation(row)}
            >
              {row.isActive ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        );
      },
    },
  ];

  const historyColumns: DataTableColumn<RoleRequest>[] = [
    {
      key: 'applicant',
      header: 'Applicant',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">{row.applicantDetails.fullName}</div>
          <div className="text-[12px] text-[#68777D]">{row.applicantDetails.email}</div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Requested Role',
      render: (row) => <RoleTag role={row.requestedRole} />,
    },
    {
      key: 'submitted',
      header: 'Submitted',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) => (
        <div className="space-y-0.5">
          <StatusBadge status={REQUEST_STATUS_MAP[row.status]} />
          {row.reviewNote && (
            <div className="text-[11.5px] text-[#68777D] max-w-[220px] truncate">
              {row.reviewNote}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'reviewed',
      header: 'Reviewed By / Time',
      render: (row) => (
        <div className="text-[12px] whitespace-nowrap">
          <div className="font-mono text-[#17242B]">
            {row.reviewedBy ? `${row.reviewedBy.slice(0, 10)}...` : '—'}
          </div>
          <div className="text-[#68777D]">{formatTimestamp(row.reviewedAt)}</div>
        </div>
      ),
    },
  ];

  const logColumns: DataTableColumn<ActivityLog>[] = [
    {
      key: 'time',
      header: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <div className="min-w-[200px]">
          <div className="font-medium text-[#17242B]">{row.action}</div>
          <div className="text-[12px] text-[#68777D]">{row.summary}</div>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => (
        <div className="text-[12px]">
          <div className="font-medium text-[#101D24] truncate max-w-[200px]">
            {row.actorEmail || `${row.actorUid.slice(0, 12)}...`}
          </div>
          <div className="text-[#68777D] font-mono text-[11px]">{row.actorRole}</div>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Target / Details',
      render: (row) => (
        <div className="text-[12px] max-w-[260px]">
          <div className="font-mono text-[11.5px] text-[#17242B] truncate">
            {row.targetUid
              ? `uid: ${row.targetUid.slice(0, 14)}...`
              : `${row.targetCollection}/${row.targetId.slice(0, 12)}`}
          </div>
          <div className="text-[11px] text-[#68777D] truncate">
            {formatMetadata(row.metadata)}
          </div>
        </div>
      ),
    },
  ];

  const selectedRoleGuard = selectedUser
    ? canChangeUserRole({
        targetUser: selectedUser,
        nextRole: draftRole,
        actorUid: currentUserUid,
        activeAdminCount: metrics.activeAdmins,
      })
    : {allowed: true};

  const selectedToggleGuard = selectedUser
    ? canToggleUserActive({
        targetUser: selectedUser,
        actorUid: currentUserUid,
        activeAdminCount: metrics.activeAdmins,
      })
    : {allowed: true};

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
          User &amp; Role Management
        </h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Manage registered Firestore users, review Collector and Facility Operator applications, and inspect admin audit logs
        </p>
      </div>

      {/* Live Firestore User Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <MetricCard
          label="Total Users"
          value={String(metrics.totalUsers)}
          helperText={`${metrics.inactiveUsers} inactive`}
          accent="deep"
          icon={<Users className="h-4 w-4" />}
        />
        <MetricCard
          label="Public Users"
          value={String(metrics.publicUsers)}
          helperText="citizen reporters"
          accent="lime"
          icon={<Users className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Collectors"
          value={String(metrics.activeCollectors)}
          helperText="enabled field crew"
          accent="teal"
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label="Facility Operators"
          value={String(metrics.activeFacilityOperators)}
          helperText="active operators"
          accent="deep"
          icon={<Warehouse className="h-4 w-4" />}
        />
        <MetricCard
          label="Pending Requests"
          value={String(metrics.pendingRoleRequests)}
          delta={metrics.pendingRoleRequests > 0 ? 'Needs review' : undefined}
          deltaTone="warning"
          helperText="role applications"
          accent="golden"
          icon={<UserCheck className="h-4 w-4" />}
        />
      </div>

      <div
        role="tablist"
        aria-label="Admin user and role management sections"
        className="flex flex-wrap items-center gap-1 rounded-lg bg-[#E9EFEF] p-1 w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'users'}
          onClick={() => setTab('users')}
          className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium cursor-pointer ${
            tab === 'users'
              ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
              : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
          }`}
        >
          All Users ({users.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          onClick={() => setTab('requests')}
          className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium cursor-pointer inline-flex items-center gap-2 ${
            tab === 'requests'
              ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
              : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
          }`}
        >
          <span>Role Requests</span>
          {pendingRequests.length > 0 && (
            <span className="inline-flex min-w-[20px] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums bg-[#FDF4E3] text-[#8A5809] border border-[#F0B85B]/60">
              {pendingRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'logs'}
          onClick={() => setTab('logs')}
          className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium cursor-pointer ${
            tab === 'logs'
              ? 'bg-[#FFFFFF] text-[#101D24] border border-[#DDE6E5]'
              : 'text-[#68777D] hover:text-[#17242B] border border-transparent'
          }`}
        >
          Activity Logs ({activityLogs.length})
        </button>
      </div>

      {tab === 'users' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6">
                <label className="block text-[12.5px] font-medium text-[#17242B] mb-1.5">
                  Search Users
                </label>
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search by name, email, or UID..."
                  aria-label="Search users by name, email, or UID"
                />
              </div>
              <div className="md:col-span-3">
                <Select
                  label="Role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                  options={[
                    {value: 'all', label: 'All roles'},
                    {value: 'admin', label: 'Administrator'},
                    {value: 'public_user', label: 'Public User'},
                    {value: 'collector', label: 'Collector'},
                    {value: 'facility_operator', label: 'Facility Operator'},
                  ]}
                />
              </div>
              <div className="md:col-span-3">
                <Select
                  label="Account Status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  options={[
                    {value: 'all', label: 'All statuses'},
                    {value: 'active', label: 'Active'},
                    {value: 'inactive', label: 'Inactive'},
                  ]}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#68777D]">
              <span>
                Showing <strong className="text-[#17242B]">{filteredUsers.length}</strong> of{' '}
                {users.length} registered Firestore users
              </span>
              {activeFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setRoleFilter('all');
                    setStatusFilter('all');
                  }}
                  className="text-[#0E6B66] font-medium hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          </Card>

          <Card padding="none">
            {loading ? (
              <LoadingSkeleton rows={4} />
            ) : (
              <DataTable
                caption="Registered SaafTrack users"
                columns={userColumns}
                rows={filteredUsers.map((u) => ({...u, id: u.uid}))}
                onRowClick={(row) => openUserDetails(row)}
                emptyState={
                  <EmptyState
                    icon={<Users className="h-5 w-5" />}
                    title={activeFilters ? 'No matching users' : 'No users registered yet'}
                    description={
                      activeFilters
                        ? 'Try adjusting your search text, role filter, or account status filter.'
                        : 'Real accounts appear here automatically once users register and verify their email or sign in with Google.'
                    }
                    actionLabel={activeFilters ? 'Clear Filters' : undefined}
                    onAction={
                      activeFilters
                        ? () => {
                            setSearch('');
                            setRoleFilter('all');
                            setStatusFilter('all');
                          }
                        : undefined
                    }
                  />
                }
              />
            )}
          </Card>
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-5">
          {requestError && !reviewingRequest && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#E8ABA9] bg-[#FDECEB] px-4 py-3 text-[13px] text-[#A9322E]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{requestError}</span>
            </div>
          )}

          <Card className="space-y-4">
            <CardHeader
              title={`Pending Requests (${pendingRequests.length})`}
              subtitle="Approving uses an atomic Firestore transaction to update roleRequests, promote users/{uid}, and append an audit log"
              className="mb-0"
            />
            {loading ? (
              <LoadingSkeleton rows={3} />
            ) : pendingRequests.length === 0 ? (
              <EmptyState
                icon={<UserCheck className="h-5 w-5" />}
                title="No pending role requests"
                description="Applications submitted through the Collector or Facility Operator portals will appear here for review."
              />
            ) : (
              <div className="space-y-4">
                {pendingRequests.map((req) => {
                  const isBusy = actingReqId === req.id;
                  return (
                    <article
                      key={req.id}
                      className="rounded-xl border border-[#DDE6E5] bg-[#F8FAFA] p-5 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-[15.5px] font-semibold text-[#17242B]">
                              {req.applicantDetails.fullName}
                            </h3>
                            <StatusBadge status="Pending" />
                            <RoleTag role={req.requestedRole} />
                          </div>
                          <p className="text-[12.5px] text-[#68777D]">
                            {req.applicantDetails.email} · {req.applicantDetails.phone}
                          </p>
                        </div>
                        <div className="text-[12px] text-[#68777D] inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{formatTimestamp(req.createdAt)}</span>
                        </div>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px] bg-[#FFFFFF] border border-[#DDE6E5] rounded-lg p-3.5">
                        <div>
                          <dt className="text-[#68777D]">District</dt>
                          <dd className="font-medium text-[#17242B] mt-0.5">
                            {req.applicantDetails.district}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#68777D]">Organization / Unit</dt>
                          <dd className="font-medium text-[#17242B] mt-0.5">
                            {req.applicantDetails.organization}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#68777D]">Applicant UID</dt>
                          <dd className="font-mono text-[11.5px] text-[#17242B] mt-0.5 truncate">
                            {req.applicantUid}
                          </dd>
                        </div>
                        <div className="sm:col-span-3 pt-2 border-t border-[#EAF0F0]">
                          <dt className="text-[#68777D]">Application Details</dt>
                          <dd className="text-[#17242B] mt-0.5 leading-relaxed line-clamp-2">
                            {req.applicantDetails.experience}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => openReviewModal(req, null)}
                        >
                          Review
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isBusy}
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          onClick={() => openReviewModal(req, 'reject')}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-[#A6F56B]" />}
                          onClick={() => openReviewModal(req, 'approve')}
                        >
                          Approve
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>

          <Card padding="none">
            <div className="px-5 pt-4 pb-2">
              <CardHeader
                title={`Reviewed Requests History (${reviewedRequests.length})`}
                subtitle="Finalized decisions cannot be overwritten or deleted"
                className="mb-0"
              />
            </div>
            <DataTable
              caption="Reviewed role access requests"
              columns={historyColumns}
              rows={reviewedRequests}
              emptyState={
                <EmptyState
                  icon={<UserCheck className="h-5 w-5" />}
                  title="No reviewed requests yet"
                  description="Approved and rejected requests remain recorded here for audit history."
                />
              }
            />
          </Card>
        </div>
      )}

      {tab === 'logs' && (
        <Card padding="none">
          <div className="px-5 pt-4 pb-2">
            <CardHeader
              title="Append-Only Activity Logs"
              subtitle="Records role approvals, rejections, activations, and deactivations · Client updates and deletes are denied"
              className="mb-0"
            />
          </div>
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <DataTable
              caption="Activity audit logs"
              columns={logColumns}
              rows={activityLogs}
              emptyState={
                <EmptyState
                  icon={<Shield className="h-5 w-5" />}
                  title="No activity logged yet"
                  description="Administrative actions will appear here automatically once performed."
                />
              }
            />
          )}
        </Card>
      )}

      {/* Individual User Details & Role Management Modal */}
      <Modal
        open={Boolean(selectedUser)}
        onClose={() => {
          if (!savingUserAction) {
            setSelectedUser(null);
            setConfirmRoleSave(false);
            setUserActionError(null);
          }
        }}
        title={selectedUser?.displayName || 'User Details'}
        subtitle={selectedUser?.email}
        size="lg"
        footer={
          selectedUser && (
            <div className="flex w-full items-center justify-between gap-2">
              <Button
                variant={selectedUser.isActive ? 'danger' : 'secondary'}
                size="sm"
                disabled={savingUserAction || !selectedToggleGuard.allowed}
                title={selectedToggleGuard.reason}
                leftIcon={<Power className="h-3.5 w-3.5" />}
                onClick={() => openStatusConfirmation(selectedUser)}
              >
                {selectedUser.isActive ? 'Deactivate Account' : 'Activate Account'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={savingUserAction}
                onClick={() => {
                  setSelectedUser(null);
                  setConfirmRoleSave(false);
                  setUserActionError(null);
                }}
              >
                Close
              </Button>
            </div>
          )
        }
      >
        {selectedUser && (
          <div className="space-y-5">
            {userActionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{userActionError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <RoleTag role={selectedUser.role} />
              <StatusBadge status={selectedUser.isActive ? 'Active' : 'Inactive'} />
              {selectedUser.uid === currentUserUid && (
                <span className="rounded border border-[#DDE6E5] bg-[#F4F7F6] px-2 py-0.5 text-[11px] font-mono text-[#68777D]">
                  Current session
                </span>
              )}
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4 text-[13px]">
              <div className="sm:col-span-2">
                <dt className="text-[11.5px] text-[#68777D]">Firebase UID</dt>
                <dd className="mt-0.5 font-mono text-[12px] text-[#17242B] break-all">
                  {selectedUser.uid}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Registration Date</dt>
                <dd className="mt-0.5 text-[#17242B]">{formatTimestamp(selectedUser.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Last Updated</dt>
                <dd className="mt-0.5 text-[#17242B]">{formatTimestamp(selectedUser.updatedAt)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">District / Zone</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {selectedUser.district || selectedUser.zone
                    ? [selectedUser.district, selectedUser.zone].filter(Boolean).join(' · ')
                    : 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Assigned Facility</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {selectedUser.assignedFacilityId
                    ? facilityMap.get(selectedUser.assignedFacilityId) ??
                      selectedUser.assignedFacilityId
                    : 'None assigned'}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-[#DDE6E5] p-4 space-y-3">
              <div>
                <h3 className="text-[13.5px] font-semibold text-[#17242B]">Role Assignment</h3>
                <p className="text-[12px] text-[#68777D]">
                  Changes update <code className="font-mono">users/{selectedUser.uid.slice(0, 8)}...</code> and append an audit log.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <Select
                    label="Assigned Role"
                    value={draftRole}
                    disabled={savingUserAction}
                    onChange={(e) => {
                      setDraftRole(e.target.value as UserRole);
                      setConfirmRoleSave(false);
                      setUserActionError(null);
                    }}
                    options={[
                      {value: 'public_user', label: 'Public User (public_user)'},
                      {value: 'collector', label: 'Collector (collector)'},
                      {value: 'facility_operator', label: 'Facility Operator (facility_operator)'},
                      {value: 'admin', label: 'Administrator (admin)'},
                    ]}
                  />
                </div>
                {!confirmRoleSave ? (
                  <Button
                    variant="primary"
                    size="md"
                    disabled={
                      savingUserAction ||
                      draftRole === selectedUser.role ||
                      !selectedRoleGuard.allowed
                    }
                    onClick={() => setConfirmRoleSave(true)}
                  >
                    Update Role
                  </Button>
                ) : (
                  <Button
                    variant="lime"
                    size="md"
                    disabled={savingUserAction}
                    onClick={() => void handleConfirmRoleUpdate()}
                  >
                    {savingUserAction ? 'Saving...' : 'Confirm Change'}
                  </Button>
                )}
              </div>
              {!selectedRoleGuard.allowed && (
                <p className="text-[12px] text-[#A9322E]">{selectedRoleGuard.reason}</p>
              )}
              {confirmRoleSave && selectedRoleGuard.allowed && (
                <p className="text-[12px] text-[#8A5809] bg-[#FDF4E3] border border-[#F0B85B]/60 rounded-lg px-3 py-2">
                  Confirm changing <strong>{selectedUser.displayName}</strong> from{' '}
                  <code className="font-mono">{selectedUser.role}</code> to{' '}
                  <code className="font-mono">{draftRole}</code>.
                </p>
              )}
            </div>

            {!selectedToggleGuard.allowed && (
              <p className="flex items-start gap-2 text-[12px] text-[#68777D] bg-[#F4F7F6] border border-[#DDE6E5] rounded-lg px-3 py-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#158B84]" />
                <span>{selectedToggleGuard.reason}</span>
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!savingUserAction) {
            setStatusTarget(null);
            setStatusError(null);
          }
        }}
        title={statusTarget?.isActive ? 'Deactivate Account' : 'Activate Account'}
        subtitle={statusTarget ? `${statusTarget.displayName} (${statusTarget.email})` : undefined}
        footer={
          statusTarget && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={savingUserAction}
                onClick={() => {
                  setStatusTarget(null);
                  setStatusError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant={statusTarget.isActive ? 'danger' : 'primary'}
                size="sm"
                disabled={savingUserAction}
                onClick={() => void handleConfirmStatusToggle()}
              >
                {savingUserAction
                  ? 'Saving...'
                  : statusTarget.isActive
                    ? 'Confirm Deactivation'
                    : 'Confirm Activation'}
              </Button>
            </>
          )
        }
      >
        {statusTarget && (
          <div className="space-y-3.5 text-[13px] text-[#17242B]">
            {statusError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{statusError}</span>
              </div>
            )}

            <p>
              {statusTarget.isActive ? (
                <>
                  This will set <code className="font-mono">isActive: false</code> on the user&apos;s
                  Firestore profile. Their account will be blocked from SaafTrack portals and
                  protected Firestore Security Rules operations immediately.
                </>
              ) : (
                <>
                  This will set <code className="font-mono">isActive: true</code> on the user&apos;s
                  Firestore profile, restoring portal access for their assigned role (
                  <code className="font-mono">{statusTarget.role}</code>).
                </>
              )}
            </p>

            {statusTarget.isActive && (
              <div className="flex items-start gap-2 rounded-lg border border-[#F0B85B]/70 bg-[#FDF4E3] px-3.5 py-2.5 text-[12px] text-[#8A5809]">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Deactivating sets <strong>isActive: false</strong> in Cloud Firestore only. It
                  does <strong>not</strong> disable or delete the user&apos;s Firebase
                  Authentication credentials.
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Role Request Review / Approve / Reject Modal */}
      <Modal
        open={Boolean(reviewingRequest)}
        onClose={() => {
          if (!actingReqId) {
            setReviewingRequest(null);
            setPendingDecision(null);
            setRequestError(null);
          }
        }}
        title={
          reviewingRequest
            ? `Review ${ROLE_LABELS[reviewingRequest.requestedRole]} Request`
            : 'Review Role Request'
        }
        subtitle={
          reviewingRequest
            ? `${reviewingRequest.applicantDetails.fullName} · ${reviewingRequest.applicantDetails.email}`
            : undefined
        }
        size="lg"
        footer={
          reviewingRequest && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(actingReqId)}
                onClick={() => {
                  setReviewingRequest(null);
                  setPendingDecision(null);
                  setRequestError(null);
                }}
              >
                Close
              </Button>
              <div className="flex items-center gap-2">
                {pendingDecision === null ? (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={Boolean(actingReqId)}
                      leftIcon={<XCircle className="h-3.5 w-3.5" />}
                      onClick={() => setPendingDecision('reject')}
                    >
                      Reject Request
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={Boolean(actingReqId)}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-[#A6F56B]" />}
                      onClick={() => setPendingDecision('approve')}
                    >
                      Approve Request
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(actingReqId)}
                      onClick={() => setPendingDecision(null)}
                    >
                      Back
                    </Button>
                    <Button
                      variant={pendingDecision === 'reject' ? 'danger' : 'lime'}
                      size="sm"
                      disabled={Boolean(actingReqId)}
                      onClick={() =>
                        void executeRequestDecision(reviewingRequest, pendingDecision)
                      }
                    >
                      {actingReqId === reviewingRequest.id
                        ? 'Processing...'
                        : pendingDecision === 'approve'
                          ? 'Confirm Approval'
                          : 'Confirm Rejection'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )
        }
      >
        {reviewingRequest && (
          <div className="space-y-4">
            {requestError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{requestError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={REQUEST_STATUS_MAP[reviewingRequest.status]} />
              <RoleTag role={reviewingRequest.requestedRole} />
              <span className="text-[12px] text-[#68777D] inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Submitted {formatTimestamp(reviewingRequest.createdAt)}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px] rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4">
              <div>
                <dt className="text-[#68777D]">Applicant Name</dt>
                <dd className="font-medium text-[#17242B] mt-0.5">
                  {reviewingRequest.applicantDetails.fullName}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Email</dt>
                <dd className="font-medium text-[#17242B] mt-0.5">
                  {reviewingRequest.applicantDetails.email}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Phone</dt>
                <dd className="text-[#17242B] mt-0.5">{reviewingRequest.applicantDetails.phone}</dd>
              </div>
              <div>
                <dt className="text-[#68777D]">District</dt>
                <dd className="text-[#17242B] mt-0.5">
                  {reviewingRequest.applicantDetails.district}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Organization / Unit</dt>
                <dd className="text-[#17242B] mt-0.5">
                  {reviewingRequest.applicantDetails.organization}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Applicant UID</dt>
                <dd className="font-mono text-[11.5px] text-[#17242B] mt-0.5 break-all">
                  {reviewingRequest.applicantUid}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-[#E6EEEE]">
                <dt className="text-[#68777D]">Experience &amp; Duties</dt>
                <dd className="text-[#17242B] mt-0.5 leading-relaxed">
                  {reviewingRequest.applicantDetails.experience}
                </dd>
              </div>
              {reviewingRequest.applicantDetails.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-[#68777D]">Applicant Notes</dt>
                  <dd className="text-[#17242B] mt-0.5">
                    {reviewingRequest.applicantDetails.notes}
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-3">
              <Textarea
                label="Reviewer Note (Optional)"
                placeholder="Record rationale for approval or rejection..."
                rows={2}
                value={reviewNotes[reviewingRequest.id] ?? ''}
                onChange={(e) =>
                  setReviewNotes((prev) => ({...prev, [reviewingRequest.id]: e.target.value}))
                }
                disabled={Boolean(actingReqId)}
              />

              {reviewingRequest.requestedRole === 'facility_operator' && (
                <Select
                  label="Assign Facility (Optional)"
                  value={facilityChoices[reviewingRequest.id] ?? ''}
                  onChange={(e) =>
                    setFacilityChoices((prev) => ({
                      ...prev,
                      [reviewingRequest.id]: e.target.value,
                    }))
                  }
                  disabled={Boolean(actingReqId)}
                  options={[
                    {value: '', label: 'Assign later in Transfer Stations'},
                    ...facilities.map((f) => ({
                      value: f.id,
                      label: `${f.name} (${f.district})`,
                    })),
                  ]}
                />
              )}
            </div>

            {pendingDecision === 'approve' && (
              <div className="rounded-lg border border-[#39D5CB]/60 bg-[#E8FAF8] px-3.5 py-2.5 text-[12.5px] text-[#0E6B66]">
                Confirming approval atomically verifies this request is still pending and the
                applicant profile exists, promotes{' '}
                <strong>{reviewingRequest.applicantDetails.fullName}</strong> to{' '}
                <code className="font-mono">{reviewingRequest.requestedRole}</code>, records your
                review metadata, and appends a <strong>User role approved</strong> audit log.
              </div>
            )}

            {pendingDecision === 'reject' && (
              <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]">
                Confirming rejection marks this request as <strong>rejected</strong> and appends a{' '}
                <strong>User role rejected</strong> audit log. The applicant&apos;s existing{' '}
                <code className="font-mono">public_user</code> role remains unchanged.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
