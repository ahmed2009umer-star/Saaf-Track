import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../lib/firebase';
import type {
  ActivityLog,
  ApplicantDetails,
  CollectionTask,
  Facility,
  FacilityReceipt,
  FacilityType,
  LifecycleStatus,
  PileSize,
  PriorityLevel,
  ProcessType,
  ProcessingRecord,
  ProcessingStatus,
  PublicWasteReport,
  ReceiptStatus,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  RequestableRole,
  RoleRequest,
  TaskStatus,
  UserProfile,
  UserRole,
  WasteCategory,
  WasteReport,
} from '../types/saaftrack';
import {createDocumentId} from '../utils/metrics';
import {
  type CollectorActorContext,
  type PickupConfirmationInput,
  validatePickupConfirmation,
  validateStartCollection,
  validateStartTransit,
} from '../utils/collectorWorkflow';
import {
  buildFacilityReceiptId,
  type FacilityOperatorActorContext,
  validateFacilityDeliveryReceiving,
} from '../utils/facilityReceiving';
import {
  buildProcessingRecordId,
  type WasteProcessingFormInput,
  validateWasteProcessingInput,
} from '../utils/wasteProcessing';
import {
  buildCollectionTaskId,
  buildTaskDataFromReport,
  isCollectorEligible,
  type Step5CollectionTask,
  validateReviewTransition,
  validateTriageUpdate,
} from '../utils/wasteWorkflow';

const DEFAULT_LIMIT = 50;

export async function logActivity(params: {
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  action: string;
  targetCollection: ActivityLog['targetCollection'];
  targetId: string;
  targetUid?: string;
  summary: string;
  metadata?: string;
}): Promise<void> {
  const id = createDocumentId('LOG');
  const path = `activityLogs/${id}`;
  const docData: Record<string, unknown> = {
    id,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    action: params.action.slice(0, 100),
    targetCollection: params.targetCollection,
    targetId: params.targetId,
    summary: params.summary.slice(0, 300),
    createdAt: serverTimestamp(),
  };
  if (params.actorEmail?.trim()) {
    docData.actorEmail = params.actorEmail.trim().slice(0, 254);
  }
  if (params.targetUid?.trim()) {
    docData.targetUid = params.targetUid.trim().slice(0, 128);
  }
  if (params.metadata?.trim()) {
    docData.metadata = params.metadata.trim().slice(0, 500);
  }
  try {
    await setDoc(doc(db, 'activityLogs', id), docData);
  } catch (error) {
    console.error('Activity log write skipped:', error instanceof Error ? error.message : String(error), path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkConsoleAdminDoc(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createDefaultUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const cleanName = (params.displayName || 'SaafTrack User').trim().slice(0, 120);
  try {
    await setDoc(doc(db, 'users', params.uid), {
      uid: params.uid,
      displayName: cleanName,
      email: params.email,
      role: 'public_user',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created = await getDoc(doc(db, 'users', params.uid));
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserRole(params: {
  targetUid: string;
  role: UserRole;
  isActive: boolean;
  previousRole?: UserRole;
  previousIsActive?: boolean;
  assignedFacilityId?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  const updateData: Record<string, unknown> = {
    role: params.role,
    isActive: params.isActive,
    updatedAt: serverTimestamp(),
  };
  if (params.assignedFacilityId) {
    updateData.assignedFacilityId = params.assignedFacilityId;
  }

  const statusChanged =
    params.previousIsActive !== undefined && params.previousIsActive !== params.isActive;
  const action = statusChanged
    ? params.isActive
      ? 'Account activated'
      : 'Account deactivated'
    : 'Updated user role';
  const summary = statusChanged
    ? params.isActive
      ? `Activated account (${params.role})`
      : `Deactivated Firestore profile (${params.role})`
    : `Changed role from ${params.previousRole ?? 'unknown'} to ${params.role}`;
  const metadata = JSON.stringify({
    previousRole: params.previousRole ?? null,
    nextRole: params.role,
    previousIsActive: params.previousIsActive ?? null,
    nextIsActive: params.isActive,
  });

  try {
    await updateDoc(doc(db, 'users', params.targetUid), updateData);
    await logActivity({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action,
      targetCollection: 'users',
      targetId: params.targetUid,
      targetUid: params.targetUid,
      summary,
      metadata,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listPublicWasteReports(
  uid: string,
  role: UserRole
): Promise<PublicWasteReport[]> {
  const path = 'wasteReports';
  if (role !== 'admin' && role !== 'public_user') {
    return [];
  }
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(DEFAULT_LIMIT))
        : query(collection(db, path), where('reporterUid', '==', uid), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    const items: PublicWasteReport[] = snap.docs.map((d) => {
      const data = d.data() as Omit<PublicWasteReport, 'id'>;
      return {...data, id: d.id};
    });
    return items.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPublicWasteReport(params: {
  category: ReportCategory;
  description: string;
  district: string;
  area: string;
  locationDescription: string;
  latitude?: number;
  longitude?: number;
  estimatedSize?: PileSize;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to submit a waste report.');
  }

  const docData: Record<string, unknown> = {
    reporterUid: currentUser.uid,
    category: params.category,
    description: params.description.trim().slice(0, 2000),
    district: params.district.trim().slice(0, 64),
    area: params.area.trim().slice(0, 120),
    locationDescription: params.locationDescription.trim().slice(0, 240),
    status: 'submitted',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    typeof params.latitude === 'number' &&
    Number.isFinite(params.latitude) &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.longitude)
  ) {
    docData.latitude = Number(params.latitude.toFixed(6));
    docData.longitude = Number(params.longitude.toFixed(6));
  }

  if (params.estimatedSize) {
    docData.estimatedSize = params.estimatedSize;
  }

  try {
    const docRef = await addDoc(collection(db, 'wasteReports'), docData);
    try {
      await logActivity({
        actorUid: currentUser.uid,
        actorEmail: currentUser.email ?? undefined,
        actorRole: 'public_user',
        action: 'Submitted waste report',
        targetCollection: 'wasteReports',
        targetId: docRef.id,
        targetUid: currentUser.uid,
        summary: `Submitted ${params.category} report in ${params.area.trim()}, District ${params.district.trim()}`,
        metadata: JSON.stringify({
          category: params.category,
          district: params.district.trim(),
          status: 'submitted',
        }),
      });
    } catch (logErr) {
      console.warn('Secondary activity log write skipped:', logErr);
    }
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'wasteReports');
  }
}

/**
 * Step 5: Atomically save administrative priority and/or review note on an open waste report
 * without changing its status.
 */
export async function updatePublicWasteReportTriage(params: {
  reportId: string;
  priority?: ReportPriority;
  reviewNote?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  const path = `wasteReports/${params.reportId}`;
  const reportRef = doc(db, 'wasteReports', params.reportId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reportRef);
      if (!snap.exists()) {
        throw new Error('This waste report no longer exists.');
      }
      const existing = {...(snap.data() as Omit<PublicWasteReport, 'id'>), id: snap.id};
      const check = validateTriageUpdate({
        currentStatus: existing.status,
        priority: params.priority,
        reviewNote: params.reviewNote,
        actor: {
          role: params.actorRole,
          emailVerified: params.actorEmailVerified,
          isActive: params.actorIsActive,
        },
      });
      if (!check.valid) {
        throw new Error(check.error || 'Unable to save triage changes.');
      }

      const updateData: Record<string, unknown> = {
        reviewedBy: params.actorUid,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.priority) {
        updateData.priority = check.priority;
      }
      if (check.cleanNote !== undefined) {
        updateData.reviewNote = check.cleanNote;
      }

      tx.update(reportRef, updateData);

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Updated report triage',
        targetCollection: 'wasteReports',
        targetId: params.reportId,
        targetUid: existing.reporterUid,
        summary: `Updated triage on report ${params.reportId.slice(0, 12)}${check.priority ? ` (priority: ${check.priority})` : ''}`,
        metadata: JSON.stringify({
          status: existing.status,
          priority: check.priority ?? existing.priority ?? null,
          hasNote: Boolean(check.cleanNote),
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Triage fields') ||
        error.message.includes('Priority must') ||
        error.message.includes('Review note') ||
        error.message.includes('Select a priority'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Step 5: Atomically transition a waste report along the allowed verification workflow:
 * submitted -> under_review -> verified | rejected | duplicate.
 * Requires a reviewNote (>= 3 chars) for rejected and duplicate decisions.
 */
export async function reviewPublicWasteReport(params: {
  reportId: string;
  nextStatus: Exclude<ReportStatus, 'submitted' | 'collection_assigned' | 'collected' | 'completed'>;
  priority?: ReportPriority;
  reviewNote?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  const path = `wasteReports/${params.reportId}`;
  const reportRef = doc(db, 'wasteReports', params.reportId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reportRef);
      if (!snap.exists()) {
        throw new Error('This waste report no longer exists.');
      }
      const existing = {...(snap.data() as Omit<PublicWasteReport, 'id'>), id: snap.id};
      const check = validateReviewTransition({
        currentStatus: existing.status,
        nextStatus: params.nextStatus,
        reviewNote: params.reviewNote,
        priority: params.priority,
        actor: {
          role: params.actorRole,
          emailVerified: params.actorEmailVerified,
          isActive: params.actorIsActive,
        },
      });
      if (!check.valid) {
        throw new Error(check.error || 'Status transition is not allowed.');
      }

      const updateData: Record<string, unknown> = {
        status: params.nextStatus,
        reviewedBy: params.actorUid,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.priority) {
        updateData.priority = check.priority;
      }
      if (check.cleanNote !== undefined) {
        updateData.reviewNote = check.cleanNote;
      }

      tx.update(reportRef, updateData);

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: `Report marked ${params.nextStatus}`,
        targetCollection: 'wasteReports',
        targetId: params.reportId,
        targetUid: existing.reporterUid,
        summary: check.cleanNote
          ? `${params.nextStatus}: ${check.cleanNote}`.slice(0, 300)
          : `Transitioned report ${params.reportId.slice(0, 12)} from ${existing.status} to ${params.nextStatus}`,
        metadata: JSON.stringify({
          previousStatus: existing.status,
          nextStatus: params.nextStatus,
          priority: check.priority ?? existing.priority ?? null,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Invalid status') ||
        error.message.includes('review note') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Verify your administrator') ||
        error.message.includes('inactive'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Step 5-7: List canonical collection tasks scoped by role.
 * Admins see all tasks (bounded); collectors query assignedCollectorUid == uid;
 * facility operators query ONLY in_transit deliveries assigned to their authorized facilities.
 */
export async function listStep5CollectionTasks(
  uid: string,
  role: UserRole,
  authorizedFacilityIds?: string[]
): Promise<Step5CollectionTask[]> {
  const path = 'collectionTasks';
  if (role !== 'admin' && role !== 'collector' && role !== 'facility_operator') {
    return [];
  }
  try {
    if (role === 'facility_operator') {
      const facIds = Array.from(new Set((authorizedFacilityIds ?? []).filter(Boolean)));
      if (facIds.length === 0) {
        return [];
      }
      const snaps = await Promise.all(
        facIds.map((fid) =>
          getDocs(
            query(
              collection(db, path),
              where('targetFacilityId', '==', fid),
              where('status', 'in', ['in_transit', 'facility_received', 'completed']),
              limit(DEFAULT_LIMIT)
            )
          )
        )
      );
      const byId = new Map<string, Step5CollectionTask>();
      for (const snap of snaps) {
        for (const d of snap.docs) {
          byId.set(d.id, {...(d.data() as Omit<Step5CollectionTask, 'id'>), id: d.id});
        }
      }
      return Array.from(byId.values()).sort(
        (a, b) =>
          (b.transitStartedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
          (a.transitStartedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
      );
    }

    const q =
      role === 'admin'
        ? query(collection(db, path), limit(DEFAULT_LIMIT))
        : query(collection(db, path), where('assignedCollectorUid', '==', uid), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({...(d.data() as Omit<Step5CollectionTask, 'id'>), id: d.id}))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Step 5: Atomically create collectionTasks/TSK_<reportId> and update wasteReports/{reportId}
 * to collection_assigned with assignedTaskId. Prevents duplicate tasks and unauthorized assignment.
 */
export async function assignCollectionTaskFromReport(params: {
  reportId: string;
  collectorUid: string;
  priority: ReportPriority;
  reviewNote?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<string> {
  if (params.actorRole !== 'admin' || !params.actorEmailVerified || !params.actorIsActive) {
    throw new Error('Only verified, active administrators can assign collection tasks.');
  }

  const taskId = buildCollectionTaskId(params.reportId);
  const reportRef = doc(db, 'wasteReports', params.reportId);
  const taskRef = doc(db, 'collectionTasks', taskId);
  const collectorRef = doc(db, 'users', params.collectorUid);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);

  try {
    await runTransaction(db, async (tx) => {
      const [reportSnap, taskSnap, collectorSnap] = await Promise.all([
        tx.get(reportRef),
        tx.get(taskRef),
        tx.get(collectorRef),
      ]);

      if (!reportSnap.exists()) {
        throw new Error('Waste report no longer exists.');
      }
      const report = {...(reportSnap.data() as Omit<PublicWasteReport, 'id'>), id: reportSnap.id};

      if (report.status !== 'verified') {
        throw new Error(`Only verified reports can be assigned (current status: ${report.status}).`);
      }
      if (report.assignedTaskId || taskSnap.exists()) {
        throw new Error(`A collection task has already been assigned for report ${report.id}.`);
      }

      if (!collectorSnap.exists()) {
        throw new Error('Selected collector account was not found in Firestore.');
      }
      const collector = collectorSnap.data() as UserProfile;
      if (!isCollectorEligible(collector)) {
        throw new Error('Selected account is not an active, registered collector.');
      }

      const taskPayload = buildTaskDataFromReport({
        taskId,
        report,
        collector,
        assignedByUid: params.actorUid,
        priority: params.priority,
        reviewNote: params.reviewNote,
      });

      tx.set(taskRef, {
        ...taskPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const reportUpdate: Record<string, unknown> = {
        status: 'collection_assigned',
        priority: params.priority,
        reviewedBy: params.actorUid,
        reviewedAt: serverTimestamp(),
        assignedTaskId: taskId,
        assignedCollectorUid: collector.uid,
        assignedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const cleanNote = params.reviewNote?.trim();
      if (cleanNote) {
        reportUpdate.reviewNote = cleanNote.slice(0, 500);
      }
      tx.update(reportRef, reportUpdate);

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Assigned collection task',
        targetCollection: 'collectionTasks',
        targetId: taskId,
        targetUid: collector.uid,
        summary: `Assigned report ${report.id.slice(0, 12)} to collector ${collector.displayName} (${params.priority} priority)`,
        metadata: JSON.stringify({
          reportId: report.id,
          taskId,
          collectorUid: collector.uid,
          priority: params.priority,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });

    return taskId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('verified') ||
        error.message.includes('already been assigned') ||
        error.message.includes('not found') ||
        error.message.includes('not an active') ||
        error.message.includes('Only verified'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `collectionTasks/${taskId}`);
  }
}

/**
 * Step 6: Atomically start collection for an assigned task.
 * Transitions collectionTasks/{taskId} from collection_assigned -> in_progress,
 * sets wasteReports/{reportId}.collectionStartedAt, and logs activity.
 */
export async function startCollectionTask(params: {
  taskId: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  const path = `collectionTasks/${params.taskId}`;
  const taskRef = doc(db, 'collectionTasks', params.taskId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const actor: CollectorActorContext = {
    uid: params.actorUid,
    role: params.actorRole,
    emailVerified: params.actorEmailVerified,
    isActive: params.actorIsActive,
  };

  try {
    await runTransaction(db, async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) {
        throw new Error('Collection task no longer exists.');
      }
      const task = {...(taskSnap.data() as Omit<Step5CollectionTask, 'id'>), id: taskSnap.id};
      const check = validateStartCollection(actor, task);
      if (!check.valid) {
        throw new Error(check.error || 'Unable to start collection for this task.');
      }

      const reportRef = doc(db, 'wasteReports', task.reportId);
      const reportSnap = await tx.get(reportRef);
      if (!reportSnap.exists()) {
        throw new Error('Linked waste report no longer exists.');
      }
      const report = reportSnap.data() as Omit<PublicWasteReport, 'id'>;
      if (report.status !== 'collection_assigned') {
        throw new Error(`Linked waste report is not awaiting collection (status: ${report.status}).`);
      }
      if (report.collectionStartedAt) {
        throw new Error('Collection has already been started for the linked report.');
      }

      tx.update(taskRef, {
        status: 'in_progress',
        collectionStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reportRef, {
        collectionStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Collection started',
        targetCollection: 'collectionTasks',
        targetId: task.id,
        targetUid: task.assignedCollectorUid,
        summary: `Started collection for task ${task.id.slice(0, 16)} (${task.area}, District ${task.district})`,
        metadata: JSON.stringify({
          taskId: task.id,
          reportId: task.reportId,
          previousStatus: task.status,
          nextStatus: 'in_progress',
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Verify your collector') ||
        error.message.includes('inactive') ||
        error.message.includes('only update collection tasks') ||
        error.message.includes('Cannot start collection') ||
        error.message.includes('already been started') ||
        error.message.includes('not awaiting collection'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Step 6: Atomically confirm garbage pickup with actual collected weight (> 0 kg).
 * Transitions collectionTasks/{taskId} from in_progress -> collected,
 * transitions wasteReports/{reportId} from collection_assigned -> collected with collectedAt,
 * and creates an append-only activity log entry.
 */
export async function confirmTaskPickup(params: {
  taskId: string;
  input: PickupConfirmationInput;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  const path = `collectionTasks/${params.taskId}`;
  const taskRef = doc(db, 'collectionTasks', params.taskId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const actor: CollectorActorContext = {
    uid: params.actorUid,
    role: params.actorRole,
    emailVerified: params.actorEmailVerified,
    isActive: params.actorIsActive,
  };

  try {
    await runTransaction(db, async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) {
        throw new Error('Collection task no longer exists.');
      }
      const task = {...(taskSnap.data() as Omit<Step5CollectionTask, 'id'>), id: taskSnap.id};
      const check = validatePickupConfirmation(actor, task, params.input);
      if (!check.valid || !check.value) {
        throw new Error(check.error || 'Unable to confirm pickup for this task.');
      }

      const reportRef = doc(db, 'wasteReports', task.reportId);
      const reportSnap = await tx.get(reportRef);
      if (!reportSnap.exists()) {
        throw new Error('Linked waste report no longer exists.');
      }
      const report = reportSnap.data() as Omit<PublicWasteReport, 'id'>;
      if (report.status !== 'collection_assigned') {
        throw new Error(`Linked waste report cannot be marked collected (status: ${report.status}).`);
      }
      if (report.collectedAt) {
        throw new Error('Pickup has already been recorded for the linked report.');
      }

      const taskUpdate: Record<string, unknown> = {
        status: 'collected',
        collectedWeightKg: check.value.collectedWeightKg,
        collectedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.value.pickupNote !== undefined) {
        taskUpdate.pickupNote = check.value.pickupNote;
      }
      if (check.value.vehicleLabel !== undefined) {
        taskUpdate.vehicleLabel = check.value.vehicleLabel;
      }
      if (
        check.value.pickupLatitude !== undefined &&
        check.value.pickupLongitude !== undefined
      ) {
        taskUpdate.pickupLatitude = check.value.pickupLatitude;
        taskUpdate.pickupLongitude = check.value.pickupLongitude;
      }

      tx.update(taskRef, taskUpdate);

      tx.update(reportRef, {
        status: 'collected',
        collectedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Pickup confirmed',
        targetCollection: 'collectionTasks',
        targetId: task.id,
        targetUid: task.assignedCollectorUid,
        summary: `Confirmed pickup of ${check.value.collectedWeightKg} kg for task ${task.id.slice(0, 16)}`,
        metadata: JSON.stringify({
          taskId: task.id,
          reportId: task.reportId,
          collectedWeightKg: check.value.collectedWeightKg,
          hasPickupNote: Boolean(check.value.pickupNote),
          hasGps: Boolean(check.value.pickupLatitude !== undefined),
          vehicleLabel: check.value.vehicleLabel ?? task.vehicleLabel ?? null,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Verify your collector') ||
        error.message.includes('inactive') ||
        error.message.includes('only update collection tasks') ||
        error.message.includes('Cannot confirm pickup') ||
        error.message.includes('already been confirmed') ||
        error.message.includes('already been recorded') ||
        error.message.includes('actual collected weight') ||
        error.message.includes('Actual collected weight') ||
        error.message.includes('Collected weight') ||
        error.message.includes('Collection notes') ||
        error.message.includes('Vehicle label') ||
        error.message.includes('latitude') ||
        error.message.includes('longitude') ||
        error.message.includes('coordinates') ||
        error.message.includes('cannot be marked collected'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Step 6: Atomically mark a collected task as in transit toward its assigned facility (read-only targetFacilityId).
 */
export async function startTaskTransit(params: {
  taskId: string;
  vehicleLabel?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  const path = `collectionTasks/${params.taskId}`;
  const taskRef = doc(db, 'collectionTasks', params.taskId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const actor: CollectorActorContext = {
    uid: params.actorUid,
    role: params.actorRole,
    emailVerified: params.actorEmailVerified,
    isActive: params.actorIsActive,
  };

  try {
    await runTransaction(db, async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) {
        throw new Error('Collection task no longer exists.');
      }
      const task = {...(taskSnap.data() as Omit<Step5CollectionTask, 'id'>), id: taskSnap.id};
      const check = validateStartTransit(actor, task, params.vehicleLabel);
      if (!check.valid) {
        throw new Error(check.error || 'Unable to mark task in transit.');
      }

      const taskUpdate: Record<string, unknown> = {
        status: 'in_transit',
        transitStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.vehicleLabel) {
        taskUpdate.vehicleLabel = check.vehicleLabel;
      }

      tx.update(taskRef, taskUpdate);

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Task marked in transit',
        targetCollection: 'collectionTasks',
        targetId: task.id,
        targetUid: task.assignedCollectorUid,
        summary: `Marked task ${task.id.slice(0, 16)} in transit${task.targetFacilityId ? ` toward facility ${task.targetFacilityId}` : ''}`,
        metadata: JSON.stringify({
          taskId: task.id,
          reportId: task.reportId,
          targetFacilityId: task.targetFacilityId ?? null,
          vehicleLabel: check.vehicleLabel ?? task.vehicleLabel ?? null,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Verify your collector') ||
        error.message.includes('inactive') ||
        error.message.includes('only update collection tasks') ||
        error.message.includes('Only collected tasks') ||
        error.message.includes('already started') ||
        error.message.includes('Vehicle label'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Admin-only helper to update task vehicleLabel or targetFacilityId without modifying status or collector ownership.
 */
export async function updateTaskDispatchMetadata(params: {
  taskId: string;
  vehicleLabel?: string;
  targetFacilityId?: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
}): Promise<void> {
  if (params.actorRole !== 'admin' || !params.actorEmailVerified || !params.actorIsActive) {
    throw new Error('Only verified, active administrators can update dispatch metadata.');
  }
  const path = `collectionTasks/${params.taskId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const cleanVehicle = params.vehicleLabel?.trim();
  if (cleanVehicle) {
    updateData.vehicleLabel = cleanVehicle.slice(0, 64);
  }
  const cleanFacilityId = params.targetFacilityId?.trim();
  if (cleanFacilityId) {
    updateData.targetFacilityId = cleanFacilityId.slice(0, 128);
  }

  try {
    await updateDoc(doc(db, 'collectionTasks', params.taskId), updateData);
    await logActivity({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: 'Updated task dispatch metadata',
      targetCollection: 'collectionTasks',
      targetId: params.taskId,
      summary: `Updated dispatch details on task ${params.taskId.slice(0, 16)}${cleanFacilityId ? ` (target facility: ${cleanFacilityId})` : ''}`,
      metadata: JSON.stringify({
        vehicleLabel: cleanVehicle ?? null,
        targetFacilityId: cleanFacilityId ?? null,
      }),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listWasteReports(uid: string, role: UserRole): Promise<WasteReport[]> {
  const path = 'wasteReports';
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(DEFAULT_LIMIT))
        : query(collection(db, path), where('reporterId', '==', uid), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as WasteReport);
    return items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * @deprecated Legacy pre-Step-4 schema writer (uses reporterId/addressDescription/estimatedWeightKg/Pending).
 * Not allowed by current Step 4 wasteReports rules. Use createPublicWasteReport for citizen intake.
 */
export async function createWasteReport(params: {
  reporterId: string;
  reporterName: string;
  reporterRole: UserRole;
  category: WasteCategory;
  description: string;
  district: string;
  area: string;
  addressDescription: string;
  estimatedWeightKg: number;
  priority: PriorityLevel;
  gpsLat?: number;
  gpsLng?: number;
}): Promise<string> {
  const id = createDocumentId('RPT');
  const path = `wasteReports/${id}`;
  const docData: Record<string, unknown> = {
    id,
    reporterId: params.reporterId,
    reporterName: params.reporterName.trim().slice(0, 120),
    category: params.category,
    description: params.description.trim().slice(0, 2000),
    district: params.district.trim().slice(0, 64),
    area: params.area.trim().slice(0, 120),
    addressDescription: params.addressDescription.trim().slice(0, 240),
    estimatedWeightKg: Number(params.estimatedWeightKg),
    status: 'Pending',
    priority: params.priority,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (typeof params.gpsLat === 'number' && Number.isFinite(params.gpsLat)) {
    docData.gpsLat = Number(params.gpsLat.toFixed(6));
  }
  if (typeof params.gpsLng === 'number' && Number.isFinite(params.gpsLng)) {
    docData.gpsLng = Number(params.gpsLng.toFixed(6));
  }

  try {
    await setDoc(doc(db, 'wasteReports', id), docData);
    await logActivity({
      actorUid: params.reporterId,
      actorRole: params.reporterRole,
      action: 'Created waste report',
      targetCollection: 'wasteReports',
      targetId: id,
      summary: `${params.category} report in ${params.area}, District ${params.district}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * @deprecated Legacy pre-Step-4 reviewer (writes reviewedBy/reviewNote/Cancelled/uppercase statuses).
 * Must be migrated to the Step 4 lowercase status lifecycle before use in Step 5 triage.
 */
export async function reviewWasteReport(params: {
  reportId: string;
  status: LifecycleStatus;
  reviewNote?: string;
  actorUid: string;
  actorRole: UserRole;
  isOwnerCancel?: boolean;
}): Promise<void> {
  const path = `wasteReports/${params.reportId}`;
  const payload: Record<string, unknown> = params.isOwnerCancel
    ? {status: 'Cancelled', updatedAt: serverTimestamp()}
    : {
        status: params.status,
        reviewedBy: params.actorUid,
        ...(params.reviewNote?.trim() ? {reviewNote: params.reviewNote.trim().slice(0, 500)} : {}),
        updatedAt: serverTimestamp(),
      };
  try {
    await updateDoc(doc(db, 'wasteReports', params.reportId), payload);
    await logActivity({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: params.isOwnerCancel ? 'Cancelled report' : `Updated report to ${params.status}`,
      targetCollection: 'wasteReports',
      targetId: params.reportId,
      summary: params.reviewNote?.trim() || `Report status changed to ${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCollectionTasks(uid: string, role: UserRole): Promise<CollectionTask[]> {
  const path = 'collectionTasks';
  if (role !== 'admin' && role !== 'collector') {
    return [];
  }
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(DEFAULT_LIMIT))
        : query(collection(db, path), where('assignedCollectorId', '==', uid), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CollectionTask)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * @deprecated Legacy task creator (updates wasteReports with assignedTaskId/reviewedBy/status='Assigned'
 * and reads legacy report.addressDescription/estimatedWeightKg/category). Migrate before Step 5 dispatch.
 */
export async function createCollectionTask(params: {
  report: WasteReport;
  assignedCollectorId: string;
  assignedCollectorName: string;
  vehicleLabel: string;
  targetFacilityId?: string;
  actorUid: string;
}): Promise<string> {
  const id = createDocumentId('TSK');
  const path = `collectionTasks/${id}`;
  const docData: Record<string, unknown> = {
    id,
    reportId: params.report.id,
    assignedCollectorId: params.assignedCollectorId,
    assignedCollectorName: params.assignedCollectorName.trim().slice(0, 120),
    vehicleLabel: params.vehicleLabel.trim().slice(0, 64),
    district: params.report.district,
    area: params.report.area,
    addressDescription: params.report.addressDescription,
    category: params.report.category,
    estimatedWeightKg: params.report.estimatedWeightKg,
    status: 'Assigned',
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.targetFacilityId) {
    docData.targetFacilityId = params.targetFacilityId;
  }

  try {
    await setDoc(doc(db, 'collectionTasks', id), docData);
    await updateDoc(doc(db, 'wasteReports', params.report.id), {
      status: 'Assigned',
      assignedTaskId: id,
      reviewedBy: params.actorUid,
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: params.actorUid,
      actorRole: 'admin',
      action: 'Assigned collection task',
      targetCollection: 'collectionTasks',
      targetId: id,
      summary: `Assigned report ${params.report.id} to ${params.assignedCollectorName}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCollectionTaskStatus(params: {
  taskId: string;
  status: TaskStatus;
  collectedWeightKg?: number;
  pickupNote?: string;
  actorUid: string;
  actorRole: UserRole;
}): Promise<void> {
  const path = `collectionTasks/${params.taskId}`;
  const payload: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (typeof params.collectedWeightKg === 'number' && Number.isFinite(params.collectedWeightKg)) {
    payload.collectedWeightKg = params.collectedWeightKg;
  }
  if (params.pickupNote?.trim()) {
    payload.pickupNote = params.pickupNote.trim().slice(0, 500);
  }
  if (params.status === 'Collected') {
    payload.collectedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, 'collectionTasks', params.taskId), payload);
    await logActivity({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `Updated task to ${params.status}`,
      targetCollection: 'collectionTasks',
      targetId: params.taskId,
      summary:
        typeof params.collectedWeightKg === 'number'
          ? `Collected ${params.collectedWeightKg} kg`
          : `Task status updated to ${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listFacilities(
  uid: string,
  role: UserRole,
  assignedFacilityId?: string
): Promise<Facility[]> {
  const path = 'facilities';
  if (role !== 'admin' && role !== 'facility_operator') {
    return [];
  }
  try {
    if (role === 'admin') {
      const snap = await getDocs(query(collection(db, path), limit(DEFAULT_LIMIT)));
      return snap.docs.map((d) => d.data() as Facility);
    }

    const byId = new Map<string, Facility>();
    const snap = await getDocs(
      query(collection(db, path), where('operatorUserId', '==', uid), limit(DEFAULT_LIMIT))
    );
    for (const d of snap.docs) {
      byId.set(d.id, d.data() as Facility);
    }
    if (assignedFacilityId?.trim() && !byId.has(assignedFacilityId.trim())) {
      try {
        const assignedSnap = await getDoc(doc(db, path, assignedFacilityId.trim()));
        if (assignedSnap.exists()) {
          byId.set(assignedSnap.id, assignedSnap.data() as Facility);
        }
      } catch {
        // Ignore if assigned facility document cannot be read independently
      }
    }
    return Array.from(byId.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFacility(params: {
  name: string;
  type: FacilityType;
  district: string;
  area: string;
  addressDescription: string;
  capacityKg: number;
  operatorUserId?: string;
  operatorName?: string;
  actorUid: string;
}): Promise<string> {
  const id = createDocumentId('FAC');
  const path = `facilities/${id}`;
  const docData: Record<string, unknown> = {
    id,
    name: params.name.trim().slice(0, 120),
    type: params.type,
    district: params.district.trim().slice(0, 64),
    area: params.area.trim().slice(0, 120),
    addressDescription: params.addressDescription.trim().slice(0, 240),
    capacityKg: Number(params.capacityKg),
    isActive: true,
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.operatorUserId) {
    docData.operatorUserId = params.operatorUserId;
  }
  if (params.operatorName?.trim()) {
    docData.operatorName = params.operatorName.trim().slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'facilities', id), docData);
    await logActivity({
      actorUid: params.actorUid,
      actorRole: 'admin',
      action: 'Registered facility',
      targetCollection: 'facilities',
      targetId: id,
      summary: `${params.name} (${params.type}) in District ${params.district}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listFacilityReceipts(
  uid: string,
  role: UserRole,
  authorizedFacilityIds?: string[]
): Promise<FacilityReceipt[]> {
  const path = 'facilityReceipts';
  if (role !== 'admin' && role !== 'facility_operator') {
    return [];
  }
  try {
    if (role === 'admin') {
      const snap = await getDocs(query(collection(db, path), limit(DEFAULT_LIMIT)));
      return snap.docs
        .map((d) => ({...(d.data() as FacilityReceipt), id: d.id}))
        .sort(
          (a, b) =>
            (b.receivedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
            (a.receivedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
        );
    }

    const queries = [
      query(collection(db, path), where('operatorUid', '==', uid), limit(DEFAULT_LIMIT)),
      query(collection(db, path), where('operatorId', '==', uid), limit(DEFAULT_LIMIT)),
      ...Array.from(new Set((authorizedFacilityIds ?? []).filter(Boolean))).map((fid) =>
        query(collection(db, path), where('facilityId', '==', fid), limit(DEFAULT_LIMIT))
      ),
    ];
    const snaps = await Promise.all(queries.map((q) => getDocs(q)));
    const byId = new Map<string, FacilityReceipt>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        byId.set(d.id, {...(d.data() as FacilityReceipt), id: d.id});
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) =>
        (b.receivedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
        (a.receivedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Step 7: Atomically receive an in-transit delivery at the assigned destination facility.
 * Creates deterministic facilityReceipts/RCP_<taskId>, updates collectionTasks/{taskId} and
 * wasteReports/{reportId} to facility_received, and logs an activity audit event.
 */
export async function confirmFacilityDelivery(params: {
  taskId: string;
  receivedWeightKg: string;
  receiptNote?: string;
  actorUid: string;
  actorName?: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
  assignedFacilityId?: string;
}): Promise<string> {
  const receiptId = buildFacilityReceiptId(params.taskId);
  const taskRef = doc(db, 'collectionTasks', params.taskId);
  const receiptRef = doc(db, 'facilityReceipts', receiptId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const actor: FacilityOperatorActorContext = {
    uid: params.actorUid,
    role: params.actorRole,
    emailVerified: params.actorEmailVerified,
    isActive: params.actorIsActive,
    assignedFacilityId: params.assignedFacilityId,
  };

  try {
    await runTransaction(db, async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) {
        throw new Error('Collection task no longer exists.');
      }
      const task = {...(taskSnap.data() as Omit<Step5CollectionTask, 'id'>), id: taskSnap.id};
      if (!task.targetFacilityId) {
        throw new Error('This task has no assigned destination facility.');
      }

      const facilityRef = doc(db, 'facilities', task.targetFacilityId);
      const reportRef = doc(db, 'wasteReports', task.reportId);
      const [facilitySnap, reportSnap, existingReceiptSnap] = await Promise.all([
        tx.get(facilityRef),
        tx.get(reportRef),
        tx.get(receiptRef),
      ]);

      const facility = facilitySnap.exists() ? (facilitySnap.data() as Facility) : null;
      const check = validateFacilityDeliveryReceiving({
        actor,
        task,
        facility,
        existingReceipts: existingReceiptSnap.exists()
          ? [{id: existingReceiptSnap.id, taskId: task.id}]
          : [],
        input: {
          receivedWeightKg: params.receivedWeightKg,
          receiptNote: params.receiptNote,
        },
      });
      if (!check.valid || !check.value || !facility) {
        throw new Error(check.error || 'Unable to confirm delivery.');
      }

      if (!reportSnap.exists()) {
        throw new Error('Linked waste report no longer exists.');
      }
      const report = reportSnap.data() as Omit<PublicWasteReport, 'id'>;
      if (report.status !== 'collected' || report.facilityReceivedAt) {
        throw new Error(
          `Linked waste report cannot be marked facility_received (status: ${report.status}).`
        );
      }

      const cleanOperatorName = (
        params.actorName ||
        facility.operatorName ||
        params.actorEmail ||
        'Facility Operator'
      )
        .trim()
        .slice(0, 120);

      const receiptDoc: Record<string, unknown> = {
        id: receiptId,
        taskId: task.id,
        reportId: task.reportId,
        facilityId: facility.id,
        facilityName: facility.name.trim().slice(0, 120),
        operatorUid: params.actorUid,
        operatorId: params.actorUid,
        operatorName: cleanOperatorName,
        category: task.wasteCategory,
        collectedWeightKg: task.collectedWeightKg,
        receivedWeightKg: check.value.receivedWeightKg,
        weightDifferenceKg: check.value.weightDifferenceKg,
        status: 'Received',
        receivedAt: serverTimestamp(),
        createdBy: params.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.value.receiptNote) {
        receiptDoc.receiptNote = check.value.receiptNote;
      }

      tx.set(receiptRef, receiptDoc);

      tx.update(taskRef, {
        status: 'facility_received',
        receivedWeightKg: check.value.receivedWeightKg,
        receiptId,
        facilityReceivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reportRef, {
        status: 'facility_received',
        facilityReceivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Facility delivery received',
        targetCollection: 'facilityReceipts',
        targetId: receiptId,
        targetUid: task.assignedCollectorUid,
        summary: `Received delivery ${receiptId} at ${facility.name}: ${check.value.receivedWeightKg} kg received vs ${task.collectedWeightKg} kg picked up`,
        metadata: JSON.stringify({
          receiptId,
          taskId: task.id,
          reportId: task.reportId,
          facilityId: facility.id,
          collectedWeightKg: task.collectedWeightKg,
          receivedWeightKg: check.value.receivedWeightKg,
          weightDifferenceKg: check.value.weightDifferenceKg,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });

    return receiptId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Verify your facility') ||
        error.message.includes('inactive') ||
        error.message.includes('Only in-transit') ||
        error.message.includes('assigned destination') ||
        error.message.includes('Destination facility') ||
        error.message.includes('not authorized') ||
        error.message.includes('already exists') ||
        error.message.includes('pickup weight') ||
        error.message.includes('received weight') ||
        error.message.includes('Received weight') ||
        error.message.includes('Receiving notes') ||
        error.message.includes('cannot be marked facility_received'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `facilityReceipts/${receiptId}`);
  }
}

export async function createFacilityReceipt(params: {
  task: CollectionTask;
  facility: Facility;
  actorUid: string;
}): Promise<string> {
  if (!params.facility.operatorUserId) {
    throw new Error('Assign a facility operator to this facility before dispatching a receipt.');
  }
  const id = createDocumentId('RCP');
  const path = `facilityReceipts/${id}`;
  try {
    await setDoc(doc(db, 'facilityReceipts', id), {
      id,
      taskId: params.task.id,
      facilityId: params.facility.id,
      facilityName: params.facility.name,
      operatorId: params.facility.operatorUserId,
      category: params.task.category,
      collectedWeightKg: params.task.collectedWeightKg ?? 0,
      status: 'Pending',
      createdBy: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: params.actorUid,
      actorRole: 'admin',
      action: 'Created facility receipt',
      targetCollection: 'facilityReceipts',
      targetId: id,
      summary: `Dispatched task ${params.task.id} to ${params.facility.name}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function confirmFacilityReceipt(params: {
  receiptId: string;
  status: ReceiptStatus;
  receivedWeightKg?: number;
  receiptNote?: string;
  actorUid: string;
  actorRole: UserRole;
}): Promise<void> {
  const path = `facilityReceipts/${params.receiptId}`;
  const payload: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (typeof params.receivedWeightKg === 'number' && Number.isFinite(params.receivedWeightKg)) {
    payload.receivedWeightKg = params.receivedWeightKg;
  }
  if (params.receiptNote?.trim()) {
    payload.receiptNote = params.receiptNote.trim().slice(0, 500);
  }
  if (params.status === 'Received') {
    payload.receivedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, 'facilityReceipts', params.receiptId), payload);
    await logActivity({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `Facility receipt ${params.status}`,
      targetCollection: 'facilityReceipts',
      targetId: params.receiptId,
      summary:
        typeof params.receivedWeightKg === 'number'
          ? `Received ${params.receivedWeightKg} kg at facility`
          : `Marked receipt ${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listProcessingRecords(
  uid: string,
  role: UserRole,
  authorizedFacilityIds?: string[]
): Promise<ProcessingRecord[]> {
  const path = 'processingRecords';
  if (role !== 'admin' && role !== 'facility_operator') {
    return [];
  }
  try {
    if (role === 'admin') {
      const snap = await getDocs(query(collection(db, path), limit(DEFAULT_LIMIT)));
      return snap.docs
        .map((d) => ({...(d.data() as ProcessingRecord), id: d.id}))
        .sort(
          (a, b) =>
            (b.completedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
            (a.completedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
        );
    }

    const queries = [
      query(collection(db, path), where('operatorUid', '==', uid), limit(DEFAULT_LIMIT)),
      query(collection(db, path), where('operatorId', '==', uid), limit(DEFAULT_LIMIT)),
      ...Array.from(new Set((authorizedFacilityIds ?? []).filter(Boolean))).map((fid) =>
        query(collection(db, path), where('facilityId', '==', fid), limit(DEFAULT_LIMIT))
      ),
    ];
    const snaps = await Promise.all(queries.map((q) => getDocs(q)));
    const byId = new Map<string, ProcessingRecord>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        byId.set(d.id, {...(d.data() as ProcessingRecord), id: d.id});
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) =>
        (b.completedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
        (a.completedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Step 8: Atomically process a facility_received receipt into recycled, composted, and disposed weights.
 * Creates deterministic processingRecords/PRC_<receiptId>, updates collectionTasks/{taskId} and
 * wasteReports/{reportId} to completed, and logs an activity audit event.
 */
export async function completeWasteProcessing(params: {
  receiptId: string;
  input: WasteProcessingFormInput;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  actorEmailVerified: boolean;
  actorIsActive: boolean;
  assignedFacilityId?: string;
}): Promise<string> {
  const recordId = buildProcessingRecordId(params.receiptId);
  const receiptRef = doc(db, 'facilityReceipts', params.receiptId);
  const procRef = doc(db, 'processingRecords', recordId);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const actor: FacilityOperatorActorContext = {
    uid: params.actorUid,
    role: params.actorRole,
    emailVerified: params.actorEmailVerified,
    isActive: params.actorIsActive,
    assignedFacilityId: params.assignedFacilityId,
  };

  try {
    await runTransaction(db, async (tx) => {
      const receiptSnap = await tx.get(receiptRef);
      if (!receiptSnap.exists()) {
        throw new Error('Facility receipt no longer exists.');
      }
      const receipt = {...(receiptSnap.data() as Omit<FacilityReceipt, 'id'>), id: receiptSnap.id};

      const taskRef = doc(db, 'collectionTasks', receipt.taskId);
      const facilityRef = doc(db, 'facilities', receipt.facilityId);

      const [taskSnap, facilitySnap, existingProcSnap] = await Promise.all([
        tx.get(taskRef),
        tx.get(facilityRef),
        tx.get(procRef),
      ]);

      const task = taskSnap.exists()
        ? ({...(taskSnap.data() as Omit<Step5CollectionTask, 'id'>), id: taskSnap.id})
        : null;
      const facility = facilitySnap.exists() ? (facilitySnap.data() as Facility) : null;

      const reportId = receipt.reportId || task?.reportId;
      if (!reportId) {
        throw new Error('Linked waste report reference is missing.');
      }
      const reportRef = doc(db, 'wasteReports', reportId);
      const reportSnap = await tx.get(reportRef);

      const check = validateWasteProcessingInput({
        actor,
        receipt,
        task,
        facility,
        existingRecords: existingProcSnap.exists()
          ? [{id: existingProcSnap.id, receiptId: receipt.id}]
          : [],
        input: params.input,
      });

      if (!check.valid || !check.value || !task || !facility) {
        throw new Error(check.error || 'Unable to complete waste processing.');
      }

      if (!reportSnap.exists()) {
        throw new Error('Linked waste report no longer exists.');
      }
      const report = reportSnap.data() as Omit<PublicWasteReport, 'id'>;
      if (report.status !== 'facility_received' || report.completedAt) {
        throw new Error(
          `Linked waste report cannot be marked completed (status: ${report.status}).`
        );
      }

      const procDoc: Record<string, unknown> = {
        id: recordId,
        receiptId: receipt.id,
        taskId: task.id,
        reportId: task.reportId,
        facilityId: facility.id,
        facilityName: facility.name.trim().slice(0, 120),
        operatorUid: params.actorUid,
        operatorId: params.actorUid,
        processType: check.value.processType,
        category: receipt.category,
        inputWeightKg: receipt.receivedWeightKg,
        processedWeightKg: check.value.processedWeightKg,
        recycledWeightKg: check.value.recycledWeightKg,
        compostedWeightKg: check.value.compostedWeightKg,
        disposedWeightKg: check.value.disposedWeightKg,
        status: 'Processed',
        completedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (check.value.processingNotes) {
        procDoc.processingNotes = check.value.processingNotes;
      }

      tx.set(procRef, procDoc);

      tx.update(taskRef, {
        status: 'completed',
        processingRecordId: recordId,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reportRef, {
        status: 'completed',
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'Waste processing completed',
        targetCollection: 'processingRecords',
        targetId: recordId,
        targetUid: task.assignedCollectorUid,
        summary: `Processed ${receipt.receivedWeightKg} kg (${receipt.id}) at ${facility.name}: R:${check.value.recycledWeightKg} C:${check.value.compostedWeightKg} D:${check.value.disposedWeightKg} kg`,
        metadata: JSON.stringify({
          recordId,
          receiptId: receipt.id,
          taskId: task.id,
          reportId: task.reportId,
          facilityId: facility.id,
          recycledWeightKg: check.value.recycledWeightKg,
          compostedWeightKg: check.value.compostedWeightKg,
          disposedWeightKg: check.value.disposedWeightKg,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });

    return recordId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('not found') ||
        error.message.includes('Only authorized') ||
        error.message.includes('Only confirmed') ||
        error.message.includes('Only tasks') ||
        error.message.includes('Verify your facility') ||
        error.message.includes('inactive') ||
        error.message.includes('Destination facility') ||
        error.message.includes('not authorized') ||
        error.message.includes('already exists') ||
        error.message.includes('received weight') ||
        error.message.includes('Combined weight') ||
        error.message.includes('weight in kilograms') ||
        error.message.includes('weight must be') ||
        error.message.includes('Processing notes') ||
        error.message.includes('missing') ||
        error.message.includes('cannot be marked completed'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `processingRecords/${recordId}`);
  }
}

export async function createProcessingRecord(params: {
  facility: Facility;
  receiptId?: string;
  processType: ProcessType;
  category: WasteCategory;
  inputWeightKg: number;
  recycledWeightKg: number;
  compostedWeightKg: number;
  disposedWeightKg: number;
  notes?: string;
  status: ProcessingStatus;
  actorUid: string;
  actorRole: UserRole;
}): Promise<string> {
  const id = createDocumentId('PRC');
  const path = `processingRecords/${id}`;
  const processedWeightKg =
    params.recycledWeightKg + params.compostedWeightKg + params.disposedWeightKg;
  const docData: Record<string, unknown> = {
    id,
    facilityId: params.facility.id,
    facilityName: params.facility.name,
    operatorId: params.actorRole === 'admin' && params.facility.operatorUserId ? params.facility.operatorUserId : params.actorUid,
    processType: params.processType,
    category: params.category,
    inputWeightKg: params.inputWeightKg,
    processedWeightKg,
    recycledWeightKg: params.recycledWeightKg,
    compostedWeightKg: params.compostedWeightKg,
    disposedWeightKg: params.disposedWeightKg,
    status: params.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.receiptId) {
    docData.receiptId = params.receiptId;
  }
  if (params.notes?.trim()) {
    docData.notes = params.notes.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'processingRecords', id), docData);
    await logActivity({
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      action: `Logged ${params.processType.toLowerCase()} record`,
      targetCollection: 'processingRecords',
      targetId: id,
      summary: `Input ${params.inputWeightKg} kg → R:${params.recycledWeightKg} C:${params.compostedWeightKg} D:${params.disposedWeightKg} kg`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listActivityLogs(role: UserRole): Promise<ActivityLog[]> {
  if (role !== 'admin') {
    return [];
  }
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ActivityLog)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listRoleRequests(uid: string, role: UserRole): Promise<RoleRequest[]> {
  const path = 'roleRequests';
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), limit(DEFAULT_LIMIT))
        : query(collection(db, path), where('applicantUid', '==', uid), limit(DEFAULT_LIMIT));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RoleRequest)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitRoleRequest(params: {
  applicantUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  requestedRole: RequestableRole;
  applicantDetails: ApplicantDetails;
}): Promise<string> {
  if (params.requestedRole !== 'collector' && params.requestedRole !== 'facility_operator') {
    throw new Error('Only collector or facility_operator access can be requested.');
  }

  /* Prevent duplicate pending requests for the same role */
  const dupQuery = query(
    collection(db, 'roleRequests'),
    where('applicantUid', '==', params.applicantUid),
    where('requestedRole', '==', params.requestedRole),
    where('status', '==', 'pending'),
    limit(1)
  );
  const dupSnap = await getDocs(dupQuery);
  if (!dupSnap.empty) {
    throw new Error(
      `You already have a pending ${params.requestedRole} access request awaiting administrator review.`
    );
  }

  const id = createDocumentId('REQ');
  const path = `roleRequests/${id}`;

  const cleanDetails: Record<string, string> = {
    fullName: params.applicantDetails.fullName.trim().slice(0, 120),
    email: params.applicantDetails.email.trim().slice(0, 254),
    phone: params.applicantDetails.phone.trim().slice(0, 32),
    district: params.applicantDetails.district.trim().slice(0, 64),
    organization: params.applicantDetails.organization.trim().slice(0, 120),
    experience: params.applicantDetails.experience.trim().slice(0, 1000),
  };
  if (params.applicantDetails.preferredFacilityId?.trim()) {
    cleanDetails.preferredFacilityId = params.applicantDetails.preferredFacilityId.trim();
  }
  if (params.applicantDetails.notes?.trim()) {
    cleanDetails.notes = params.applicantDetails.notes.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'roleRequests', id), {
      id,
      applicantUid: params.applicantUid,
      requestedRole: params.requestedRole,
      applicantDetails: cleanDetails,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    await logActivity({
      actorUid: params.applicantUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: `Submitted ${params.requestedRole} access request`,
      targetCollection: 'roleRequests',
      targetId: id,
      targetUid: params.applicantUid,
      summary: `${cleanDetails.fullName} requested ${params.requestedRole} access (${cleanDetails.district})`,
      metadata: JSON.stringify({requestedRole: params.requestedRole, district: cleanDetails.district}),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveRoleRequest(params: {
  request: RoleRequest;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  reviewNote?: string;
  assignedFacilityId?: string;
}): Promise<void> {
  if (params.actorRole !== 'admin') {
    throw new Error('Only administrators can approve access requests.');
  }
  const path = `roleRequests/${params.request.id}`;
  const reqRef = doc(db, 'roleRequests', params.request.id);
  const userRef = doc(db, 'users', params.request.applicantUid);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);
  const facilityId = params.assignedFacilityId?.trim();

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('This access request no longer exists.');
      }
      const reqData = reqSnap.data() as RoleRequest;
      if (reqData.status !== 'pending') {
        throw new Error(`This request has already been ${reqData.status}.`);
      }

      const applicantSnap = await tx.get(userRef);
      if (!applicantSnap.exists()) {
        throw new Error('Applicant user profile was not found in Firestore.');
      }
      const applicantData = applicantSnap.data() as UserProfile;

      const reqUpdate: Record<string, unknown> = {
        status: 'approved',
        reviewedBy: params.actorUid,
        reviewedAt: serverTimestamp(),
      };
      if (params.reviewNote?.trim()) {
        reqUpdate.reviewNote = params.reviewNote.trim().slice(0, 500);
      }
      if (facilityId) {
        reqUpdate.assignedFacilityId = facilityId;
      }

      const userUpdate: Record<string, unknown> = {
        role: reqData.requestedRole,
        updatedAt: serverTimestamp(),
      };
      if (facilityId) {
        userUpdate.assignedFacilityId = facilityId;
      }

      tx.update(reqRef, reqUpdate);
      tx.update(userRef, userUpdate);

      if (reqData.requestedRole === 'facility_operator' && facilityId) {
        tx.update(doc(db, 'facilities', facilityId), {
          operatorUserId: reqData.applicantUid,
          operatorName: reqData.applicantDetails.fullName.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'User role approved',
        targetCollection: 'roleRequests',
        targetId: reqData.id,
        targetUid: reqData.applicantUid,
        summary: `Approved ${reqData.applicantDetails.fullName} as ${reqData.requestedRole}`,
        metadata: JSON.stringify({
          previousRole: applicantData.role,
          approvedRole: reqData.requestedRole,
          assignedFacilityId: facilityId ?? null,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already been') || error.message.includes('not found') || error.message.includes('no longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectRoleRequest(params: {
  request: RoleRequest;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  reviewNote?: string;
}): Promise<void> {
  if (params.actorRole !== 'admin') {
    throw new Error('Only administrators can reject access requests.');
  }
  const path = `roleRequests/${params.request.id}`;
  const reqRef = doc(db, 'roleRequests', params.request.id);
  const logId = createDocumentId('LOG');
  const logRef = doc(db, 'activityLogs', logId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('This access request no longer exists.');
      }
      const reqData = reqSnap.data() as RoleRequest;
      if (reqData.status !== 'pending') {
        throw new Error(`This request has already been ${reqData.status}.`);
      }

      const reqUpdate: Record<string, unknown> = {
        status: 'rejected',
        reviewedBy: params.actorUid,
        reviewedAt: serverTimestamp(),
      };
      if (params.reviewNote?.trim()) {
        reqUpdate.reviewNote = params.reviewNote.trim().slice(0, 500);
      }

      tx.update(reqRef, reqUpdate);

      const logDoc: Record<string, unknown> = {
        id: logId,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        action: 'User role rejected',
        targetCollection: 'roleRequests',
        targetId: reqData.id,
        targetUid: reqData.applicantUid,
        summary: params.reviewNote?.trim() || `Rejected ${reqData.requestedRole} request from ${reqData.applicantDetails.fullName}`,
        metadata: JSON.stringify({
          requestedRole: reqData.requestedRole,
          reviewNote: params.reviewNote?.trim() || null,
        }),
        createdAt: serverTimestamp(),
      };
      if (params.actorEmail?.trim()) {
        logDoc.actorEmail = params.actorEmail.trim().slice(0, 254);
      }
      tx.set(logRef, logDoc);
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already been') || error.message.includes('no longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
