import type {
  Facility,
  FacilityReceipt,
  ProcessingRecord,
  ProcessType,
  UserRole,
} from '../types/saaftrack';
import {SCHEMA_LIMITS} from './constants';
import {
  type FacilityOperatorActorContext,
  getAuthorizedFacilityIds,
  isOperatorAuthorizedForFacility,
} from './facilityReceiving';
import type {Step5CollectionTask} from './wasteWorkflow';

export const PROCESSING_WEIGHT_TOLERANCE_KG = 0.001;

export interface WasteProcessingFormInput {
  recycledWeightKg: string;
  compostedWeightKg: string;
  disposedWeightKg: string;
  processingNotes?: string;
}

export interface ValidatedWasteProcessingPayload {
  recycledWeightKg: number;
  compostedWeightKg: number;
  disposedWeightKg: number;
  processedWeightKg: number;
  differenceKg: number;
  processType: ProcessType;
  processingNotes?: string;
}

export interface AdminProcessingSummary {
  totalProcessedRecords: number;
  totalRecycledKg: number;
  totalCompostedKg: number;
  totalDisposedKg: number;
  totalProcessedKg: number;
}

export function buildProcessingRecordId(receiptId: string): string {
  return `PRC_${receiptId}`;
}

export function inferProcessType(
  recycledWeightKg: number,
  compostedWeightKg: number,
  disposedWeightKg: number
): ProcessType {
  const positiveStreams = [
    recycledWeightKg > 0 ? 'Recycling' : null,
    compostedWeightKg > 0 ? 'Composting' : null,
    disposedWeightKg > 0 ? 'Final Disposal' : null,
  ].filter((x): x is ProcessType => x !== null);

  if (positiveStreams.length === 1) {
    return positiveStreams[0];
  }
  return 'Sorting';
}

export function isReceiptAlreadyProcessed(
  receiptId: string,
  existingRecords: Pick<ProcessingRecord, 'id' | 'receiptId'>[]
): boolean {
  const deterministicId = buildProcessingRecordId(receiptId);
  return existingRecords.some(
    (rec) => rec.id === deterministicId || rec.receiptId === receiptId
  );
}

/**
 * Step 8 Part 1: Filter strictly to facility receipts that:
 * - belong to an active, verified operator's authorized facility
 * - have status 'Received' with positive receivedWeightKg
 * - link to a task with status 'facility_received'
 * - have NOT already been processed
 */
export function filterUnprocessedReceiptsForOperator(
  actor: FacilityOperatorActorContext,
  receipts: FacilityReceipt[],
  tasks: Step5CollectionTask[],
  facilities: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'>[],
  existingRecords: Pick<ProcessingRecord, 'id' | 'receiptId'>[]
): FacilityReceipt[] {
  const authorizedIds = getAuthorizedFacilityIds(actor, facilities);
  if (authorizedIds.size === 0) {
    return [];
  }

  const tasksById = new Map<string, Step5CollectionTask>();
  for (const t of tasks) {
    tasksById.set(t.id, t);
  }

  return receipts.filter((receipt) => {
    if (receipt.status !== 'Received') {
      return false;
    }
    if (!authorizedIds.has(receipt.facilityId)) {
      return false;
    }
    if (
      typeof receipt.receivedWeightKg !== 'number' ||
      !Number.isFinite(receipt.receivedWeightKg) ||
      receipt.receivedWeightKg <= 0
    ) {
      return false;
    }
    if (isReceiptAlreadyProcessed(receipt.id, existingRecords)) {
      return false;
    }
    const linkedTask = tasksById.get(receipt.taskId);
    if (!linkedTask) {
      return false;
    }
    if (linkedTask.status !== 'facility_received') {
      return false;
    }
    if (linkedTask.targetFacilityId !== receipt.facilityId) {
      return false;
    }
    if (linkedTask.receiptId && linkedTask.receiptId !== receipt.id) {
      return false;
    }
    return true;
  });
}

function parseNonNegativeWeight(rawValue: string, label: string): {value?: number; error?: string} {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {error: `Enter ${label} weight in kilograms (enter 0 if none).`};
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {error: `${label} weight must be a non-negative number in kilograms.`};
  }
  if (parsed > SCHEMA_LIMITS.maxWeightKg) {
    return {
      error: `${label} weight must be ${SCHEMA_LIMITS.maxWeightKg.toLocaleString()} kg or less.`,
    };
  }
  return {value: Number(parsed.toFixed(4))};
}

export function validateWasteProcessingInput(params: {
  actor: FacilityOperatorActorContext;
  receipt: FacilityReceipt | null | undefined;
  task: Pick<
    Step5CollectionTask,
    'id' | 'reportId' | 'status' | 'targetFacilityId' | 'receiptId'
  > | null | undefined;
  facility: Pick<Facility, 'id' | 'isActive' | 'operatorUserId'> | null | undefined;
  existingRecords?: Pick<ProcessingRecord, 'id' | 'receiptId'>[];
  input: WasteProcessingFormInput;
}): {valid: boolean; error?: string; value?: ValidatedWasteProcessingPayload} {
  const {actor, receipt, task, facility, existingRecords = [], input} = params;

  if (actor.role !== 'facility_operator') {
    return {valid: false, error: 'Only authorized facility operators can process received waste.'};
  }
  if (!actor.emailVerified) {
    return {
      valid: false,
      error: 'Verify your facility operator email address before processing waste.',
    };
  }
  if (!actor.isActive) {
    return {valid: false, error: 'Your facility operator account is inactive.'};
  }
  if (!receipt) {
    return {valid: false, error: 'Facility receipt not found.'};
  }
  if (receipt.status !== 'Received') {
    return {
      valid: false,
      error: `Only confirmed Received receipts can be processed (current status: "${receipt.status}").`,
    };
  }
  if (
    typeof receipt.receivedWeightKg !== 'number' ||
    !Number.isFinite(receipt.receivedWeightKg) ||
    receipt.receivedWeightKg <= 0
  ) {
    return {valid: false, error: 'Facility received weight is missing or invalid on this receipt.'};
  }
  if (!task || task.id !== receipt.taskId) {
    return {valid: false, error: 'Linked collection task not found for this receipt.'};
  }
  if (task.status !== 'facility_received') {
    return {
      valid: false,
      error: `Only tasks with status facility_received can be processed (current status: "${task.status}").`,
    };
  }
  if (!facility || facility.id !== receipt.facilityId || task.targetFacilityId !== receipt.facilityId) {
    return {valid: false, error: 'Destination facility record does not match this receipt.'};
  }
  if (!isOperatorAuthorizedForFacility(actor, facility)) {
    return {
      valid: false,
      error: 'You are not authorized to process waste for this facility.',
    };
  }
  if (isReceiptAlreadyProcessed(receipt.id, existingRecords)) {
    return {
      valid: false,
      error: `A processing record already exists for receipt ${receipt.id}.`,
    };
  }

  const recycledCheck = parseNonNegativeWeight(input.recycledWeightKg, 'Recycled');
  if (recycledCheck.error || recycledCheck.value === undefined) {
    return {valid: false, error: recycledCheck.error};
  }
  const compostedCheck = parseNonNegativeWeight(input.compostedWeightKg, 'Composted');
  if (compostedCheck.error || compostedCheck.value === undefined) {
    return {valid: false, error: compostedCheck.error};
  }
  const disposedCheck = parseNonNegativeWeight(input.disposedWeightKg, 'Disposed');
  if (disposedCheck.error || disposedCheck.value === undefined) {
    return {valid: false, error: disposedCheck.error};
  }

  const recycledWeightKg = recycledCheck.value;
  const compostedWeightKg = compostedCheck.value;
  const disposedWeightKg = disposedCheck.value;
  const processedWeightKg = Number(
    (recycledWeightKg + compostedWeightKg + disposedWeightKg).toFixed(4)
  );
  const differenceKg = Number((processedWeightKg - receipt.receivedWeightKg).toFixed(4));

  if (Math.abs(differenceKg) > PROCESSING_WEIGHT_TOLERANCE_KG) {
    return {
      valid: false,
      error: `Combined weight (${processedWeightKg} kg) must match received weight (${receipt.receivedWeightKg} kg) within ±${PROCESSING_WEIGHT_TOLERANCE_KG} kg.`,
    };
  }

  const cleanNotes = (input.processingNotes ?? '').trim();
  if (cleanNotes.length > SCHEMA_LIMITS.maxNote) {
    return {
      valid: false,
      error: `Processing notes must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`,
    };
  }

  return {
    valid: true,
    value: {
      recycledWeightKg,
      compostedWeightKg,
      disposedWeightKg,
      processedWeightKg,
      differenceKg,
      processType: inferProcessType(recycledWeightKg, compostedWeightKg, disposedWeightKg),
      ...(cleanNotes ? {processingNotes: cleanNotes} : {}),
    },
  };
}

export function computeAdminProcessingSummary(
  records: ProcessingRecord[]
): AdminProcessingSummary {
  const processed = records.filter((r) => r.status === 'Processed');
  const totalRecycledKg = Number(
    processed
      .reduce(
        (sum, r) =>
          sum + (typeof r.recycledWeightKg === 'number' && Number.isFinite(r.recycledWeightKg) ? r.recycledWeightKg : 0),
        0
      )
      .toFixed(3)
  );
  const totalCompostedKg = Number(
    processed
      .reduce(
        (sum, r) =>
          sum + (typeof r.compostedWeightKg === 'number' && Number.isFinite(r.compostedWeightKg) ? r.compostedWeightKg : 0),
        0
      )
      .toFixed(3)
  );
  const totalDisposedKg = Number(
    processed
      .reduce(
        (sum, r) =>
          sum + (typeof r.disposedWeightKg === 'number' && Number.isFinite(r.disposedWeightKg) ? r.disposedWeightKg : 0),
        0
      )
      .toFixed(3)
  );
  const totalProcessedKg = Number(
    (totalRecycledKg + totalCompostedKg + totalDisposedKg).toFixed(3)
  );

  return {
    totalProcessedRecords: processed.length,
    totalRecycledKg,
    totalCompostedKg,
    totalDisposedKg,
    totalProcessedKg,
  };
}

export function canRoleViewProcessingRecords(role: UserRole): boolean {
  return role === 'admin' || role === 'facility_operator';
}
