import type {Facility, FacilityReceipt, ReceiptStatus, UserRole} from '../types/saaftrack';
import {SCHEMA_LIMITS} from './constants';
import type {Step5CollectionTask} from './wasteWorkflow';

export interface FacilityOperatorActorContext {
  uid: string;
  role: UserRole;
  emailVerified: boolean;
  isActive: boolean;
  assignedFacilityId?: string;
}

export interface FacilityDeliveryConfirmationInput {
  receivedWeightKg: string;
  receiptNote?: string;
}

export interface ValidatedFacilityDeliveryPayload {
  receivedWeightKg: number;
  weightDifferenceKg: number;
  receiptNote?: string;
}

export function buildFacilityReceiptId(taskId: string): string {
  return `RCP_${taskId}`;
}

export function isOperatorAuthorizedForFacility(
  actor: FacilityOperatorActorContext,
  facility: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'> | null | undefined
): boolean {
  if (actor.role !== 'facility_operator' || !actor.emailVerified || !actor.isActive) {
    return false;
  }
  if (!facility || !facility.isActive) {
    return false;
  }
  return (
    facility.operatorUserId === actor.uid ||
    Boolean(actor.assignedFacilityId && actor.assignedFacilityId === facility.id)
  );
}

export function getAuthorizedFacilityIds(
  actor: FacilityOperatorActorContext,
  facilities: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'>[]
): Set<string> {
  const ids = new Set<string>();
  if (actor.role !== 'facility_operator' || !actor.emailVerified || !actor.isActive) {
    return ids;
  }
  for (const fac of facilities) {
    if (isOperatorAuthorizedForFacility(actor, fac)) {
      ids.add(fac.id);
    }
  }
  return ids;
}

export function filterIncomingDeliveriesForOperator(
  actor: FacilityOperatorActorContext,
  tasks: Step5CollectionTask[],
  facilities: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'>[]
): Step5CollectionTask[] {
  const authorizedIds = getAuthorizedFacilityIds(actor, facilities);
  if (authorizedIds.size === 0) {
    return [];
  }
  return tasks.filter(
    (task) =>
      task.status === 'in_transit' &&
      Boolean(task.targetFacilityId) &&
      authorizedIds.has(task.targetFacilityId!)
  );
}

export function computeWeightDifferenceKg(
  collectedWeightKg: number,
  receivedWeightKg: number
): number {
  return Number((collectedWeightKg - receivedWeightKg).toFixed(2));
}

export function validateFacilityDeliveryReceiving(params: {
  actor: FacilityOperatorActorContext;
  task: Pick<
    Step5CollectionTask,
    'id' | 'reportId' | 'status' | 'targetFacilityId' | 'collectedWeightKg'
  > | null | undefined;
  facility: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'> | null | undefined;
  existingReceipts?: Pick<FacilityReceipt, 'id' | 'taskId'>[];
  input: FacilityDeliveryConfirmationInput;
}): {valid: boolean; error?: string; value?: ValidatedFacilityDeliveryPayload} {
  const {actor, task, facility, existingReceipts = [], input} = params;

  if (actor.role !== 'facility_operator') {
    return {valid: false, error: 'Only authorized facility operators can confirm deliveries.'};
  }
  if (!actor.emailVerified) {
    return {
      valid: false,
      error: 'Verify your facility operator email address before receiving deliveries.',
    };
  }
  if (!actor.isActive) {
    return {valid: false, error: 'Your facility operator account is inactive.'};
  }
  if (!task) {
    return {valid: false, error: 'Collection task not found.'};
  }
  if (task.status !== 'in_transit') {
    return {
      valid: false,
      error: `Only in-transit deliveries can be received (current task status: "${task.status}").`,
    };
  }
  if (!task.targetFacilityId) {
    return {valid: false, error: 'This task has no assigned destination facility.'};
  }
  if (!facility || facility.id !== task.targetFacilityId) {
    return {valid: false, error: 'Destination facility record does not match the task.'};
  }
  if (!isOperatorAuthorizedForFacility(actor, facility)) {
    return {
      valid: false,
      error: 'You are not authorized to confirm deliveries for this facility.',
    };
  }

  const expectedReceiptId = buildFacilityReceiptId(task.id);
  if (existingReceipts.some((r) => r.id === expectedReceiptId || r.taskId === task.id)) {
    return {valid: false, error: `A facility receipt already exists for task ${task.id}.`};
  }

  if (
    typeof task.collectedWeightKg !== 'number' ||
    !Number.isFinite(task.collectedWeightKg) ||
    task.collectedWeightKg <= 0
  ) {
    return {valid: false, error: 'Collector pickup weight is missing on this task.'};
  }

  const rawWeight = input.receivedWeightKg.trim();
  if (!rawWeight) {
    return {valid: false, error: 'Enter the actual received weight in kilograms.'};
  }
  const received = Number(rawWeight);
  if (!Number.isFinite(received) || received <= 0) {
    return {valid: false, error: 'Actual received weight must be a number greater than 0 kg.'};
  }
  if (received > SCHEMA_LIMITS.maxWeightKg) {
    return {
      valid: false,
      error: `Received weight must be ${SCHEMA_LIMITS.maxWeightKg.toLocaleString()} kg or less.`,
    };
  }

  const note = (input.receiptNote ?? '').trim();
  if (note.length > SCHEMA_LIMITS.maxNote) {
    return {
      valid: false,
      error: `Receiving notes must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`,
    };
  }

  const cleanReceived = Number(received.toFixed(2));
  return {
    valid: true,
    value: {
      receivedWeightKg: cleanReceived,
      weightDifferenceKg: computeWeightDifferenceKg(task.collectedWeightKg, cleanReceived),
      ...(note ? {receiptNote: note} : {}),
    },
  };
}

export function formatWeightDiscrepancy(diffKg?: number): {
  label: string;
  tone: 'neutral' | 'positive' | 'negative' | 'exact';
} {
  if (typeof diffKg !== 'number' || !Number.isFinite(diffKg)) {
    return {label: '—', tone: 'neutral'};
  }
  const rounded = Number(diffKg.toFixed(2));
  if (rounded === 0) {
    return {label: '0 kg (Exact match)', tone: 'exact'};
  }
  if (rounded > 0) {
    return {label: `+${rounded.toLocaleString()} kg (Pickup > Received)`, tone: 'positive'};
  }
  return {label: `${rounded.toLocaleString()} kg (Received > Pickup)`, tone: 'negative'};
}

export function filterFacilityReceipts(
  receipts: FacilityReceipt[],
  filters: {search: string; status: 'all' | ReceiptStatus},
  operatorNamesByUid?: Map<string, string>
): FacilityReceipt[] {
  const q = filters.search.trim().toLowerCase();
  return receipts.filter((rc) => {
    if (filters.status !== 'all' && rc.status !== filters.status) {
      return false;
    }
    if (!q) return true;
    const opUid = rc.operatorUid ?? rc.operatorId ?? '';
    const opName = rc.operatorName ?? operatorNamesByUid?.get(opUid) ?? '';
    return (
      rc.id.toLowerCase().includes(q) ||
      rc.taskId.toLowerCase().includes(q) ||
      (rc.reportId ?? '').toLowerCase().includes(q) ||
      rc.facilityName.toLowerCase().includes(q) ||
      rc.facilityId.toLowerCase().includes(q) ||
      opName.toLowerCase().includes(q) ||
      opUid.toLowerCase().includes(q) ||
      (rc.receiptNote ?? '').toLowerCase().includes(q)
    );
  });
}

export function computeFacilityReceiptMetrics(receipts: FacilityReceipt[]) {
  const received = receipts.filter((r) => r.status === 'Received');
  const totalCollectedKg = Number(
    received
      .reduce(
        (sum, r) =>
          sum + (typeof r.collectedWeightKg === 'number' && Number.isFinite(r.collectedWeightKg) ? r.collectedWeightKg : 0),
        0
      )
      .toFixed(2)
  );
  const totalReceivedKg = Number(
    received
      .reduce(
        (sum, r) =>
          sum + (typeof r.receivedWeightKg === 'number' && Number.isFinite(r.receivedWeightKg) ? r.receivedWeightKg : 0),
        0
      )
      .toFixed(2)
  );
  const netDifferenceKg = Number((totalCollectedKg - totalReceivedKg).toFixed(2));
  return {
    totalReceipts: receipts.length,
    receivedCount: received.length,
    pendingCount: receipts.filter((r) => r.status === 'Pending').length,
    rejectedCount: receipts.filter((r) => r.status === 'Rejected').length,
    totalCollectedKg,
    totalReceivedKg,
    netDifferenceKg,
  };
}
