import {useCallback, useEffect, useState} from 'react';
import {AlertCircle} from 'lucide-react';
import {AccessErrorScreen, AccessVerifyingScreen} from './components/auth/AccessVerifyingScreen';
import {PortalAuthScreen} from './components/auth/PortalAuthScreen';
import {PortalGateScreen} from './components/auth/PortalGateScreen';
import {PortalSelectorScreen} from './components/auth/PortalSelectorScreen';
import {Sidebar} from './components/layout/Sidebar';
import {TopBar} from './components/layout/TopBar';
import {ToastStack, type ToastMessage} from './components/ui/FeedbackStates';
import {AdminIncomingReportsView} from './components/views/AdminIncomingReportsView';
import {CollectionTasksView} from './components/views/CollectionTasksView';
import {DisposalRecordsView} from './components/views/DisposalRecordsView';
import {FacilityReceiptsView} from './components/views/FacilityReceiptsView';
import {MyReportsView} from './components/views/MyReportsView';
import {OverviewView} from './components/views/OverviewView';
import {PublicActivityView} from './components/views/PublicActivityView';
import {PublicDashboardView} from './components/views/PublicDashboardView';
import {RecyclingView} from './components/views/RecyclingView';
import {ReportGarbageView} from './components/views/ReportGarbageView';
import {SettingsView} from './components/views/SettingsView';
import {TransferStationsView} from './components/views/TransferStationsView';
import {TransportationView} from './components/views/TransportationView';
import {UsersTeamsView} from './components/views/UsersTeamsView';
import {WasteAnalyticsView} from './components/views/WasteAnalyticsView';
import {useAuth} from './context/AuthContext';
import {
  approveRoleRequest,
  assignCollectionTaskFromReport,
  completeWasteProcessing,
  confirmFacilityDelivery,
  confirmFacilityReceipt,
  confirmTaskPickup,
  createFacility,
  createPublicWasteReport,
  listActivityLogs,
  listFacilities,
  listFacilityReceipts,
  listProcessingRecords,
  listPublicWasteReports,
  listRoleRequests,
  listStep5CollectionTasks,
  listUsersForAdmin,
  rejectRoleRequest,
  reviewPublicWasteReport,
  startCollectionTask,
  startTaskTransit,
  submitRoleRequest,
  updatePublicWasteReportTriage,
  updateTaskDispatchMetadata,
  updateUserRole,
} from './services/firestoreService';
import type {
  ActivityLog,
  Facility,
  FacilityReceipt,
  FacilityType,
  NavSectionId,
  PileSize,
  PortalId,
  ProcessingRecord,
  PublicWasteReport,
  ReceiptStatus,
  ReportCategory,
  ReportPriority,
  RequestableRole,
  RoleRequest,
  UserProfile,
  UserRole,
} from './types/saaftrack';
import {
  parsePortalFromHash,
  portalToHash,
  resolveAuthGateState,
} from './utils/portalAuth';
import type {PickupConfirmationInput} from './utils/collectorWorkflow';
import type {WasteProcessingFormInput} from './utils/wasteProcessing';
import type {Step5CollectionTask} from './utils/wasteWorkflow';

export default function App() {
  const {
    authReady,
    authorizationLoading,
    profileLoading,
    profileError,
    user,
    profile,
    resolvedRole,
    effectiveRole,
    myRoleRequests,
    refreshProfile,
    signOutUser,
    clearAuthMessages,
  } = useAuth();

  const [selectedPortal, setSelectedPortal] = useState<PortalId | null>(() =>
    parsePortalFromHash(window.location.hash)
  );
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [publicReports, setPublicReports] = useState<PublicWasteReport[]>([]);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [selectedPublicReport, setSelectedPublicReport] = useState<PublicWasteReport | null>(null);
  const [step5Tasks, setStep5Tasks] = useState<Step5CollectionTask[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [receipts, setReceipts] = useState<FacilityReceipt[]>([]);
  const [processingRecords, setProcessingRecords] = useState<ProcessingRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roleRequests, setRoleRequests] = useState<RoleRequest[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const navigatePortal = useCallback(
    (portal: PortalId | null) => {
      clearAuthMessages();
      setSelectedPortal(portal);
      setActiveSection('overview');
      const nextHash = portalToHash(portal);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    [clearAuthMessages]
  );

  useEffect(() => {
    const handleHashChange = () => {
      setSelectedPortal(parsePortalFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const pushToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, {id, message, tone}]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const gateDecision = selectedPortal
    ? resolveAuthGateState({
        authReady,
        hasUser: Boolean(user),
        emailVerified: Boolean(user?.emailVerified),
        authorizationLoading,
        profileError,
        resolvedRole,
        isActive: profile?.isActive ?? true,
        portal: selectedPortal,
        roleRequests: myRoleRequests,
      })
    : null;

  const isPortalGranted = gateDecision?.kind === 'resolved' && gateDecision.access.status === 'granted';

  const loadWorkspaceData = useCallback(async () => {
    if (!user || !isPortalGranted) return;
    setDataLoading(true);
    setDataError(null);
    setReportsError(null);
    try {
      if (effectiveRole === 'admin' || effectiveRole === 'public_user') {
        try {
          const intakeReports = await listPublicWasteReports(user.uid, effectiveRole);
          setPublicReports(intakeReports);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setPublicReports([]);
          setReportsError(
            msg.includes('permission') || msg.includes('PERMISSION_DENIED')
              ? 'Firestore denied access to waste reports. Confirm your email is verified and your account is active.'
              : 'Failed to load waste reports from Cloud Firestore.'
          );
        }
      } else {
        setPublicReports([]);
      }

      if (effectiveRole !== 'public_user') {
        const facs = await listFacilities(user.uid, effectiveRole, profile?.assignedFacilityId);
        const authorizedFacilityIds = Array.from(
          new Set([
            ...(profile?.assignedFacilityId ? [profile.assignedFacilityId] : []),
            ...facs.filter((f) => f.isActive).map((f) => f.id),
          ])
        );
        const [tsks, rcps, procs] = await Promise.all([
          listStep5CollectionTasks(user.uid, effectiveRole, authorizedFacilityIds),
          listFacilityReceipts(user.uid, effectiveRole, authorizedFacilityIds),
          listProcessingRecords(user.uid, effectiveRole, authorizedFacilityIds),
        ]);
        setFacilities(facs);
        setStep5Tasks(tsks);
        setReceipts(rcps);
        setProcessingRecords(procs);
      } else {
        setStep5Tasks([]);
        setFacilities([]);
        setReceipts([]);
        setProcessingRecords([]);
      }

      if (effectiveRole === 'admin') {
        const [allUsers, allRequests, logs] = await Promise.all([
          listUsersForAdmin(),
          listRoleRequests(user.uid, effectiveRole),
          listActivityLogs(effectiveRole),
        ]);
        setUsers(allUsers);
        setRoleRequests(allRequests);
        setActivityLogs(logs);
      } else {
        setUsers([]);
        setRoleRequests([]);
        setActivityLogs([]);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setDataError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Firestore denied a data read for this account. Verify your email address and confirm your assigned role.'
          : 'Failed to load workspace data from Cloud Firestore.'
      );
    } finally {
      setDataLoading(false);
    }
  }, [user, effectiveRole, isPortalGranted, profile?.assignedFacilityId]);

  useEffect(() => {
    setPublicReports([]);
    setReportsError(null);
    setSelectedPublicReport(null);
    setStep5Tasks([]);
    setFacilities([]);
    setReceipts([]);
    setProcessingRecords([]);
    setUsers([]);
    setRoleRequests([]);
    setActivityLogs([]);
    setDataError(null);
    setToasts([]);
    if (!user?.uid) {
      setActiveSection('overview');
    }
  }, [user?.uid]);

  useEffect(() => {
    if (authReady && user && isPortalGranted) {
      void loadWorkspaceData();
    }
  }, [authReady, user, effectiveRole, isPortalGranted, loadWorkspaceData]);

  /* Wait for Firebase Auth initialization before choosing any screen */
  if (!authReady) {
    return <AccessVerifyingScreen />;
  }

  /* 1. Choose Your Portal Landing Screen (never pass unverified fallback role while loading) */
  if (!selectedPortal) {
    return (
      <PortalSelectorScreen
        signedInEmail={user?.email ?? null}
        currentRole={user && !authorizationLoading ? resolvedRole : null}
        onSelectPortal={navigatePortal}
        onSignOut={user ? () => void signOutUser() : undefined}
      />
    );
  }

  /* 2. Wait for profile + admin registry + role resolution across ALL four portals */
  if (gateDecision?.kind === 'loading') {
    return <AccessVerifyingScreen />;
  }

  /* 3. Unauthenticated users go to the selected portal's login screen */
  if (gateDecision?.kind === 'unauthenticated' || !user) {
    return (
      <PortalAuthScreen
        portal={selectedPortal}
        onBackToPortals={() => navigatePortal(null)}
      />
    );
  }

  /* 4. Firestore profile fetch failed — show retryable error instead of false Access Denied */
  if (gateDecision?.kind === 'error') {
    return (
      <AccessErrorScreen
        message={gateDecision.message}
        retrying={profileLoading}
        onRetry={() => void refreshProfile()}
        onBackToPortals={() => navigatePortal(null)}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  /* 5. Resolved non-granted states (Email Verify / Inactive / Pending / Rejected / Access Denied / Request Form) */
  if (gateDecision && gateDecision.kind === 'resolved' && gateDecision.access.status !== 'granted') {
    return (
      <PortalGateScreen
        portal={selectedPortal}
        accessResult={gateDecision.access}
        onSwitchPortal={navigatePortal}
        onSubmitRoleRequest={async (params: {
          requestedRole: RequestableRole;
          fullName: string;
          email: string;
          phone: string;
          district: string;
          organization: string;
          experience: string;
          notes?: string;
        }) => {
          await submitRoleRequest({
            applicantUid: user.uid,
            actorEmail: user.email ?? undefined,
            actorRole: effectiveRole,
            requestedRole: params.requestedRole,
            applicantDetails: {
              fullName: params.fullName,
              email: params.email,
              phone: params.phone,
              district: params.district,
              organization: params.organization,
              experience: params.experience,
              ...(params.notes ? {notes: params.notes} : {}),
            },
          });
          pushToast('Access request submitted with status pending.', 'success');
        }}
      />
    );
  }

  /* 4. Authorized Role Workspace */
  const displayName = profile?.displayName ?? user.displayName ?? user.email ?? 'SaafTrack User';
  const pendingReportsCount = publicReports.filter(
    (r) => r.status === 'submitted' || r.status === 'under_review'
  ).length;
  const pendingRoleRequestsCount = roleRequests.filter((r) => r.status === 'pending').length;
  const operators = users.filter((u) => u.role === 'facility_operator' && u.isActive);

  const handleSubmitPublicReport = async (payload: {
    category: ReportCategory;
    description: string;
    district: string;
    area: string;
    locationDescription: string;
    latitude?: number;
    longitude?: number;
    estimatedSize?: PileSize;
  }): Promise<string> => {
    const newId = await createPublicWasteReport(payload);
    pushToast(`Report ${newId.slice(0, 12)} submitted with status submitted.`, 'success');
    await loadWorkspaceData();
    return newId;
  };

  const handleSaveReportTriage = async (params: {
    reportId: string;
    priority?: ReportPriority;
    reviewNote?: string;
  }) => {
    await updatePublicWasteReportTriage({
      reportId: params.reportId,
      priority: params.priority,
      reviewNote: params.reviewNote,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast('Saved report priority and review note.', 'success');
    await loadWorkspaceData();
  };

  const handleTransitionPublicReport = async (params: {
    reportId: string;
    nextStatus: 'under_review' | 'verified' | 'rejected' | 'duplicate';
    priority?: ReportPriority;
    reviewNote?: string;
  }) => {
    await reviewPublicWasteReport({
      reportId: params.reportId,
      nextStatus: params.nextStatus,
      priority: params.priority,
      reviewNote: params.reviewNote,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Report updated to ${params.nextStatus.replace('_', ' ')}.`, 'success');
    await loadWorkspaceData();
  };

  const handleAssignCollectorTask = async (params: {
    reportId: string;
    collectorUid: string;
    priority: ReportPriority;
    reviewNote?: string;
  }) => {
    const taskId = await assignCollectionTaskFromReport({
      reportId: params.reportId,
      collectorUid: params.collectorUid,
      priority: params.priority,
      reviewNote: params.reviewNote,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Collection task ${taskId.slice(0, 14)} assigned.`, 'success');
    await loadWorkspaceData();
  };

  const handleStartCollection = async (taskId: string) => {
    await startCollectionTask({
      taskId,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Collection started for task ${taskId.slice(0, 14)}.`, 'success');
    await loadWorkspaceData();
  };

  const handleConfirmPickup = async (params: {
    taskId: string;
    input: PickupConfirmationInput;
  }) => {
    await confirmTaskPickup({
      taskId: params.taskId,
      input: params.input,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Pickup confirmed for task ${params.taskId.slice(0, 14)}.`, 'success');
    await loadWorkspaceData();
  };

  const handleStartTransit = async (params: {taskId: string; vehicleLabel?: string}) => {
    await startTaskTransit({
      taskId: params.taskId,
      vehicleLabel: params.vehicleLabel,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Task ${params.taskId.slice(0, 14)} marked in transit.`, 'success');
    await loadWorkspaceData();
  };

  const handleUpdateTaskDispatch = async (params: {
    taskId: string;
    vehicleLabel?: string;
    targetFacilityId?: string;
  }) => {
    await updateTaskDispatchMetadata({
      taskId: params.taskId,
      vehicleLabel: params.vehicleLabel,
      targetFacilityId: params.targetFacilityId,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
    });
    pushToast(`Dispatch details saved for task ${params.taskId.slice(0, 14)}.`, 'success');
    await loadWorkspaceData();
  };

  const handleCreateFacility = async (params: {
    name: string;
    type: FacilityType;
    district: string;
    area: string;
    addressDescription: string;
    capacityKg: number;
    operatorUserId?: string;
    operatorName?: string;
  }) => {
    const id = await createFacility({...params, actorUid: user.uid});
    pushToast(`Facility ${id} registered.`, 'success');
    await loadWorkspaceData();
  };

  const handleConfirmFacilityDelivery = async (params: {
    taskId: string;
    receivedWeightKg: string;
    receiptNote?: string;
  }) => {
    const receiptId = await confirmFacilityDelivery({
      taskId: params.taskId,
      receivedWeightKg: params.receivedWeightKg,
      receiptNote: params.receiptNote,
      actorUid: user.uid,
      actorName: displayName,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
      assignedFacilityId: profile?.assignedFacilityId,
    });
    pushToast(`Delivery confirmed with receipt ${receiptId}.`, 'success');
    await loadWorkspaceData();
  };

  const handleConfirmReceipt = async (params: {
    receiptId: string;
    status: ReceiptStatus;
    receivedWeightKg?: number;
    receiptNote?: string;
  }) => {
    await confirmFacilityReceipt({
      ...params,
      actorUid: user.uid,
      actorRole: effectiveRole,
    });
    pushToast(`Receipt ${params.receiptId} marked ${params.status}.`, 'success');
    await loadWorkspaceData();
  };

  const handleCompleteWasteProcessing = async (params: {
    receiptId: string;
    input: WasteProcessingFormInput;
  }) => {
    const recordId = await completeWasteProcessing({
      receiptId: params.receiptId,
      input: params.input,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
      actorEmailVerified: Boolean(user.emailVerified),
      actorIsActive: profile?.isActive ?? true,
      assignedFacilityId: profile?.assignedFacilityId,
    });
    pushToast(`Waste processing completed (${recordId}).`, 'success');
    await loadWorkspaceData();
  };

  const handleUpdateUserRole = async (params: {
    targetUid: string;
    role: UserRole;
    isActive: boolean;
    previousRole: UserRole;
    previousIsActive: boolean;
  }) => {
    await updateUserRole({
      targetUid: params.targetUid,
      role: params.role,
      isActive: params.isActive,
      previousRole: params.previousRole,
      previousIsActive: params.previousIsActive,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
    });
    const message =
      params.previousIsActive !== params.isActive
        ? params.isActive
          ? 'Account activated in Firestore.'
          : 'Account deactivated in Firestore.'
        : `Updated role to ${params.role}.`;
    pushToast(message, 'success');
    await loadWorkspaceData();
  };

  const handleApproveRequest = async (params: {
    request: RoleRequest;
    reviewNote?: string;
    assignedFacilityId?: string;
  }) => {
    await approveRoleRequest({
      ...params,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
    });
    pushToast(
      `Approved ${params.request.applicantDetails.fullName} as ${params.request.requestedRole}.`,
      'success'
    );
    await loadWorkspaceData();
  };

  const handleRejectRequest = async (params: {request: RoleRequest; reviewNote?: string}) => {
    await rejectRoleRequest({
      ...params,
      actorUid: user.uid,
      actorEmail: user.email ?? undefined,
      actorRole: effectiveRole,
    });
    pushToast(`Rejected request from ${params.request.applicantDetails.fullName}.`, 'info');
    await loadWorkspaceData();
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-[#17242B]">
      <Sidebar
        activeSection={activeSection}
        activePortal={selectedPortal}
        onSelect={setActiveSection}
        pendingReportsCount={pendingReportsCount}
        pendingRoleRequestsCount={pendingRoleRequestsCount}
        userRole={effectiveRole}
        onSwitchPortal={() => navigatePortal(null)}
        onSignOut={() => void signOutUser()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          userName={displayName}
          userPhotoUrl={user.photoURL}
          userRole={effectiveRole}
          refreshing={dataLoading}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenNewReport={() => setActiveSection('report_garbage')}
          onRefresh={() => void loadWorkspaceData()}
          onOpenProfile={() => setActiveSection('teams')}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-5">
          {dataError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#E8ABA9] bg-[#FDECEB] px-4 py-3 text-[13px] text-[#A9322E]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{dataError}</span>
            </div>
          )}

          {activeSection === 'overview' &&
            (effectiveRole === 'public_user' ? (
              <PublicDashboardView
                userName={displayName}
                reports={publicReports}
                loading={dataLoading}
                onNavigate={setActiveSection}
                onSelectReport={(report) => {
                  setSelectedPublicReport(report);
                  setActiveSection('reports');
                }}
              />
            ) : (
              <OverviewView
                userRole={effectiveRole}
                reports={[]}
                tasks={[]}
                receipts={receipts}
                processingRecords={processingRecords}
                users={users}
                roleRequests={roleRequests}
                loading={dataLoading}
                onNavigate={setActiveSection}
                onSelectReport={() => setActiveSection('reports')}
                onOpenNewReport={() => setActiveSection('reports')}
              />
            ))}
          {activeSection === 'report_garbage' && effectiveRole === 'public_user' && (
            <ReportGarbageView
              onSubmitReport={handleSubmitPublicReport}
              onViewMyReports={() => setActiveSection('reports')}
            />
          )}
          {activeSection === 'reports' &&
            (effectiveRole === 'admin' ? (
              <AdminIncomingReportsView
                reports={publicReports}
                users={users}
                tasks={step5Tasks}
                loading={dataLoading}
                error={reportsError}
                onRetry={() => void loadWorkspaceData()}
                onSaveTriage={handleSaveReportTriage}
                onTransitionStatus={handleTransitionPublicReport}
                onAssignCollector={handleAssignCollectorTask}
              />
            ) : effectiveRole === 'public_user' ? (
              <MyReportsView
                reports={publicReports}
                loading={dataLoading}
                error={reportsError}
                selectedReport={selectedPublicReport}
                onSelectReport={setSelectedPublicReport}
                onOpenReportForm={() => setActiveSection('report_garbage')}
                onRetry={() => void loadWorkspaceData()}
              />
            ) : null)}
          {activeSection === 'my_activity' && effectiveRole === 'public_user' && (
            <PublicActivityView
              reports={publicReports}
              roleRequests={myRoleRequests}
              loading={dataLoading}
            />
          )}
          {activeSection === 'tasks' && (
            <CollectionTasksView
              userRole={effectiveRole}
              currentUserUid={user.uid}
              currentEmailVerified={Boolean(user.emailVerified)}
              currentIsActive={profile?.isActive ?? true}
              tasks={step5Tasks}
              facilities={facilities}
              loading={dataLoading}
              onStartCollection={handleStartCollection}
              onConfirmPickup={handleConfirmPickup}
              onStartTransit={handleStartTransit}
              onUpdateDispatch={handleUpdateTaskDispatch}
            />
          )}
          {activeSection === 'transportation' && (
            <TransportationView
              userRole={effectiveRole}
              currentUserUid={user.uid}
              tasks={step5Tasks}
              facilities={facilities}
              loading={dataLoading}
            />
          )}
          {activeSection === 'stations' && (
            <TransferStationsView
              userRole={effectiveRole}
              currentUserUid={user.uid}
              currentEmailVerified={Boolean(user.emailVerified)}
              currentIsActive={profile?.isActive ?? true}
              assignedFacilityId={profile?.assignedFacilityId}
              facilities={facilities}
              tasks={step5Tasks}
              receipts={receipts}
              operators={operators}
              loading={dataLoading}
              onCreateFacility={handleCreateFacility}
              onConfirmDelivery={handleConfirmFacilityDelivery}
              onConfirmReceipt={handleConfirmReceipt}
            />
          )}
          {activeSection === 'facility_receipts' && effectiveRole === 'admin' && (
            <FacilityReceiptsView
              receipts={receipts}
              users={users}
              loading={dataLoading}
            />
          )}
          {activeSection === 'recycling' && (
            <RecyclingView
              userRole={effectiveRole}
              currentUserUid={user.uid}
              currentEmailVerified={Boolean(user.emailVerified)}
              currentIsActive={profile?.isActive ?? true}
              assignedFacilityId={profile?.assignedFacilityId}
              records={processingRecords}
              facilities={facilities}
              tasks={step5Tasks}
              receipts={receipts}
              loading={dataLoading}
              onCompleteProcessing={handleCompleteWasteProcessing}
            />
          )}
          {activeSection === 'disposal' && (
            <DisposalRecordsView records={processingRecords} loading={dataLoading} />
          )}
          {activeSection === 'analytics' && (
            <WasteAnalyticsView
              reports={[]}
              tasks={[]}
              receipts={receipts}
              processingRecords={processingRecords}
            />
          )}
          {activeSection === 'teams' && (
            <UsersTeamsView
              currentUserUid={user.uid}
              currentUserProfile={profile}
              currentRole={effectiveRole}
              users={users}
              roleRequests={roleRequests}
              facilities={facilities}
              activityLogs={activityLogs}
              loading={dataLoading}
              onUpdateRole={handleUpdateUserRole}
              onApproveRequest={handleApproveRequest}
              onRejectRequest={handleRejectRequest}
            />
          )}
          {activeSection === 'settings' && (
            <SettingsView currentUid={user.uid} onNotify={pushToast} />
          )}
        </main>

        <footer className="border-t border-[#DDE6E5] bg-[#FFFFFF] px-4 sm:px-6 lg:px-8 py-3.5 text-[12px] text-[#68777D] flex flex-wrap items-center justify-between gap-2">
          <span>SaafTrack · Waste Lifecycle Intelligence</span>
          <span>Live Cloud Firestore backend · Multi-portal RBAC</span>
        </footer>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
