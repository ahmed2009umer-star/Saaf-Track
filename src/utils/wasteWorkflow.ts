import type {
  CollectionTaskStatus,
  PileSize,
  PublicWasteReport,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserProfile,
  UserRole,
} from '../types/saaftrack';
import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  SCHEMA_LIMITS,
} from './constants';

/**
 * Step 5 canonical collection task record stored in collectionTasks/{taskId}.
 * Uses deterministic document ID `TSK_${reportId}` so Firestore rules guarantee
 * at most one task per waste report.
 */
export interface Step5CollectionTask {
  id: string;
  reportId: string;
  assignedCollectorUid: string;
  assignedCollectorName: string;
  assignedBy: string;
  wasteCategory: ReportCategory;
  description: string;
  district: string;
  area: string;
  locationDescription: string;
  latitude?: number;
  longitude?: number;
  estimatedSize?: PileSize;
  priority: ReportPriority;
  reviewNote?: string;
  vehicleLabel?: string;
  targetFacilityId?: string;
  status: CollectionTaskStatus;
  collectionStartedAt?: PublicWasteReport['createdAt'];
  collectedWeightKg?: number;
  pickupNote?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  collectedAt?: PublicWasteReport['createdAt'];
  transitStartedAt?: PublicWasteReport['createdAt'];
  receivedWeightKg?: number;
  receiptId?: string;
  facilityReceivedAt?: PublicWasteReport['createdAt'];
  processingRecordId?: string;
  completedAt?: PublicWasteReport['createdAt'];
  createdAt?: PublicWasteReport['createdAt'];
  updatedAt?: PublicWasteReport['updatedAt'];
}

export const ALLOWED_ADMIN_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  submitted: ['under_review'],
  under_review: ['verified', 'rejected', 'duplicate'],
  verified: ['collection_assigned'],
  rejected: [],
  duplicate: [],
  collection_assigned: [],
  collected: [],
  facility_received: [],
  completed: [],
};

export const VALID_PRIORITIES = new Set<string>(['low', 'medium', 'high']);

export function buildCollectionTaskId(reportId: string): string {
  return `TSK_${reportId}`;
}

export function isValidPriority(val?: string | null): val is ReportPriority {
  return typeof val === 'string' && VALID_PRIORITIES.has(val);
}

export function getAllowedNextStatuses(current: ReportStatus): ReportStatus[] {
  return ALLOWED_ADMIN_TRANSITIONS[current] ?? [];
}

export function canTransitionReportStatus(from: ReportStatus, to: ReportStatus): boolean {
  return getAllowedNextStatuses(from).includes(to);
}

export function requiresReviewNote(status: ReportStatus): boolean {
  return status === 'rejected' || status === 'duplicate';
}

export function canPerformAdminAction(actor: {
  role: UserRole;
  emailVerified: boolean;
  isActive: boolean;
}): {allowed: boolean; reason?: string} {
  if (actor.role !== 'admin') {
    return {allowed: false, reason: 'Only authorized administrators can perform this action.'};
  }
  if (!actor.emailVerified) {
    return {allowed: false, reason: 'Verify your administrator email address before reviewing reports.'};
  }
  if (!actor.isActive) {
    return {allowed: false, reason: 'Your administrator account is inactive.'};
  }
  return {allowed: true};
}

export function validateReviewTransition(params: {
  currentStatus: ReportStatus;
  nextStatus: ReportStatus;
  reviewNote?: string;
  priority?: string;
  actor: {
    role: UserRole;
    emailVerified: boolean;
    isActive: boolean;
  };
}): {valid: boolean; error?: string; cleanNote?: string; priority?: ReportPriority} {
  const authCheck = canPerformAdminAction(params.actor);
  if (!authCheck.allowed) {
    return {valid: false, error: authCheck.reason};
  }

  if (!canTransitionReportStatus(params.currentStatus, params.nextStatus)) {
    return {
      valid: false,
      error: `Invalid status transition from "${params.currentStatus}" to "${params.nextStatus}".`,
    };
  }

  const trimmedNote = (params.reviewNote ?? '').trim();
  if (requiresReviewNote(params.nextStatus) && trimmedNote.length < 3) {
    return {
      valid: false,
      error: `A review note (at least 3 characters) is required when marking a report as ${params.nextStatus}.`,
    };
  }
  if (trimmedNote.length > SCHEMA_LIMITS.maxNote) {
    return {
      valid: false,
      error: `Review note must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`,
    };
  }

  let validatedPriority: ReportPriority | undefined;
  if (params.priority !== undefined && params.priority !== '') {
    if (!isValidPriority(params.priority)) {
      return {valid: false, error: 'Priority must be low, medium, or high.'};
    }
    validatedPriority = params.priority;
  }

  return {
    valid: true,
    cleanNote: trimmedNote || undefined,
    priority: validatedPriority,
  };
}

export function validateTriageUpdate(params: {
  currentStatus: ReportStatus;
  priority?: string;
  reviewNote?: string;
  actor: {
    role: UserRole;
    emailVerified: boolean;
    isActive: boolean;
  };
}): {valid: boolean; error?: string; priority?: ReportPriority; cleanNote?: string} {
  const authCheck = canPerformAdminAction(params.actor);
  if (!authCheck.allowed) {
    return {valid: false, error: authCheck.reason};
  }
  if (
    params.currentStatus !== 'submitted' &&
    params.currentStatus !== 'under_review' &&
    params.currentStatus !== 'verified'
  ) {
    return {
      valid: false,
      error: `Triage fields cannot be modified once a report is ${params.currentStatus}.`,
    };
  }

  const trimmedNote = (params.reviewNote ?? '').trim();
  if (trimmedNote.length > SCHEMA_LIMITS.maxNote) {
    return {
      valid: false,
      error: `Review note must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`,
    };
  }

  let validatedPriority: ReportPriority | undefined;
  if (params.priority !== undefined && params.priority !== '') {
    if (!isValidPriority(params.priority)) {
      return {valid: false, error: 'Priority must be low, medium, or high.'};
    }
    validatedPriority = params.priority;
  }

  if (!validatedPriority && !trimmedNote) {
    return {valid: false, error: 'Select a priority or enter a review note before saving.'};
  }

  return {
    valid: true,
    priority: validatedPriority,
    cleanNote: trimmedNote || undefined,
  };
}

export interface EligibleCollectorOption {
  user: UserProfile;
  assignedTaskCount: number;
}

export function isCollectorEligible(user: UserProfile | null | undefined): user is UserProfile {
  if (!user) return false;
  if (user.role !== 'collector') return false;
  if (user.isActive !== true) return false;
  const hasCompleteProfile = Boolean(
    user.uid?.trim() &&
      user.email?.trim() &&
      user.displayName?.trim() &&
      user.createdAt !== undefined
  );
  return hasCompleteProfile;
}

export function getEligibleCollectors(
  users: UserProfile[],
  tasks: Pick<Step5CollectionTask, 'assignedCollectorUid' | 'status'>[]
): EligibleCollectorOption[] {
  const counts = new Map<string, number>();
  for (const task of tasks) {
    if (task.status !== 'cancelled' && task.assignedCollectorUid) {
      counts.set(task.assignedCollectorUid, (counts.get(task.assignedCollectorUid) ?? 0) + 1);
    }
  }

  return users
    .filter((u): u is UserProfile => isCollectorEligible(u))
    .map((user) => ({
      user,
      assignedTaskCount: counts.get(user.uid) ?? 0,
    }))
    .sort(
      (a, b) =>
        a.assignedTaskCount - b.assignedTaskCount ||
        a.user.displayName.localeCompare(b.user.displayName)
    );
}

export function validateCollectionTaskAssignment(params: {
  report: PublicWasteReport | null | undefined;
  collector: UserProfile | null | undefined;
  existingTasks: Pick<Step5CollectionTask, 'id' | 'reportId'>[];
  priority: string;
  reviewNote?: string;
  actor: {
    role: UserRole;
    emailVerified: boolean;
    isActive: boolean;
  };
}): {valid: boolean; error?: string; taskId?: string; priority?: ReportPriority; cleanNote?: string} {
  const authCheck = canPerformAdminAction(params.actor);
  if (!authCheck.allowed) {
    return {valid: false, error: authCheck.reason};
  }

  if (!params.report) {
    return {valid: false, error: 'Waste report not found.'};
  }
  if (params.report.status !== 'verified') {
    return {
      valid: false,
      error: `Only verified reports can be assigned for collection (current status: ${params.report.status}).`,
    };
  }
  if (params.report.assignedTaskId) {
    return {
      valid: false,
      error: `This report is already assigned to task ${params.report.assignedTaskId}.`,
    };
  }

  const taskId = buildCollectionTaskId(params.report.id);
  const duplicate = params.existingTasks.some(
    (t) => t.reportId === params.report!.id || t.id === taskId
  );
  if (duplicate) {
    return {
      valid: false,
      error: `A collection task already exists for report ${params.report.id}.`,
    };
  }

  if (!isCollectorEligible(params.collector)) {
    return {
      valid: false,
      error: 'Selected account is not an active, fully registered collector.',
    };
  }

  if (!isValidPriority(params.priority)) {
    return {
      valid: false,
      error: 'Select an explicit priority (low, medium, or high) before assigning.',
    };
  }

  const cleanNote = (params.reviewNote ?? '').trim();
  if (cleanNote.length > SCHEMA_LIMITS.maxNote) {
    return {
      valid: false,
      error: `Review note must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`,
    };
  }

  return {
    valid: true,
    taskId,
    priority: params.priority,
    cleanNote: cleanNote || undefined,
  };
}

export function buildTaskDataFromReport(params: {
  taskId: string;
  report: PublicWasteReport;
  collector: UserProfile;
  assignedByUid: string;
  priority: ReportPriority;
  reviewNote?: string;
}): Omit<Step5CollectionTask, 'createdAt' | 'updatedAt'> {
  const payload: Omit<Step5CollectionTask, 'createdAt' | 'updatedAt'> = {
    id: params.taskId,
    reportId: params.report.id,
    assignedCollectorUid: params.collector.uid,
    assignedCollectorName: params.collector.displayName.trim().slice(0, 120),
    assignedBy: params.assignedByUid,
    wasteCategory: params.report.category,
    description: params.report.description,
    district: params.report.district,
    area: params.report.area,
    locationDescription: params.report.locationDescription,
    priority: params.priority,
    status: 'collection_assigned',
  };

  if (
    typeof params.report.latitude === 'number' &&
    typeof params.report.longitude === 'number'
  ) {
    payload.latitude = params.report.latitude;
    payload.longitude = params.report.longitude;
  }
  if (params.report.estimatedSize) {
    payload.estimatedSize = params.report.estimatedSize;
  }
  const note = (params.reviewNote ?? params.report.reviewNote ?? '').trim();
  if (note) {
    payload.reviewNote = note.slice(0, SCHEMA_LIMITS.maxNote);
  }

  return payload;
}

export interface AdminReportFilterOptions {
  search: string;
  category: 'all' | ReportCategory;
  district: 'all' | string;
  status: 'all' | ReportStatus;
  priority: 'all' | 'unassigned' | ReportPriority;
}

export function filterAdminReports(
  reports: PublicWasteReport[],
  filters: AdminReportFilterOptions,
  usersByUid?: Map<string, UserProfile>
): PublicWasteReport[] {
  const q = filters.search.trim().toLowerCase();
  return reports.filter((r) => {
    if (filters.category !== 'all' && r.category !== filters.category) return false;
    if (filters.district !== 'all' && r.district !== filters.district) return false;
    if (filters.status !== 'all' && r.status !== filters.status) return false;
    if (filters.priority === 'unassigned' && r.priority) return false;
    if (
      filters.priority !== 'all' &&
      filters.priority !== 'unassigned' &&
      r.priority !== filters.priority
    ) {
      return false;
    }
    if (!q) return true;

    const reporter = usersByUid?.get(r.reporterUid);
    const categoryLabel = REPORT_CATEGORY_LABELS[r.category] ?? r.category;
    const statusLabel = REPORT_STATUS_LABELS[r.status] ?? r.status;

    return (
      r.id.toLowerCase().includes(q) ||
      categoryLabel.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.district.toLowerCase().includes(q) ||
      r.area.toLowerCase().includes(q) ||
      r.locationDescription.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      statusLabel.toLowerCase().includes(q) ||
      (r.assignedTaskId?.toLowerCase().includes(q) ?? false) ||
      r.reporterUid.toLowerCase().includes(q) ||
      (reporter?.displayName.toLowerCase().includes(q) ?? false) ||
      (reporter?.email.toLowerCase().includes(q) ?? false)
    );
  });
}

export function computeWorkflowCounts(reports: PublicWasteReport[]) {
  return {
    total: reports.length,
    submitted: reports.filter((r) => r.status === 'submitted').length,
    underReview: reports.filter((r) => r.status === 'under_review').length,
    verified: reports.filter((r) => r.status === 'verified').length,
    collectionAssigned: reports.filter((r) => r.status === 'collection_assigned').length,
    rejected: reports.filter((r) => r.status === 'rejected').length,
    duplicate: reports.filter((r) => r.status === 'duplicate').length,
    collected: reports.filter((r) => r.status === 'collected').length,
    facilityReceived: reports.filter((r) => r.status === 'facility_received').length,
    completed: reports.filter((r) => r.status === 'completed').length,
  };
}

export function getPublicStatusSummary(status: ReportStatus, assignedTaskId?: string): string {
  switch (status) {
    case 'submitted':
      return 'Received and awaiting initial review by the SaafTrack administration team.';
    case 'under_review':
      return 'Currently under review by an administrator to verify location and report details.';
    case 'verified':
      return 'Verified by an administrator and queued for collection team assignment.';
    case 'collection_assigned':
      return assignedTaskId
        ? `Collection team assigned (Task ID: ${assignedTaskId}). Pickup scheduling is underway.`
        : 'Collection team has been assigned for this waste report.';
    case 'rejected':
      return 'This report was rejected during administrative review. See the review note below for details.';
    case 'duplicate':
      return 'This report was marked as a duplicate of an existing report. See the review note below for details.';
    case 'collected':
      return 'Waste pickup has been confirmed by the assigned collection team.';
    case 'facility_received':
      return 'Waste delivery has been received and weighed at the destination waste facility.';
    case 'completed':
      return 'Processing completed — final recycling, composting, or disposal has been confirmed.';
  }
}
