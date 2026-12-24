import type {CollectionTaskStatus, UserRole} from '../types/saaftrack';
import {SCHEMA_LIMITS} from './constants';
import {validateOptionalCoordinates} from './wasteReporting';
import type {Step5CollectionTask} from './wasteWorkflow';

export const ALLOWED_COLLECTOR_TRANSITIONS: Record<CollectionTaskStatus, CollectionTaskStatus[]> = {
  collection_assigned: ['in_progress'],
  in_progress: ['collected'],
  collected: ['in_transit'],
  in_transit: [],
  facility_received: [],
  completed: [],
  cancelled: [],
};

export interface CollectorActorContext {
  uid: string;
  role: UserRole;
  emailVerified: boolean;
  isActive: boolean;
}

export function canCollectorUpdateTask(
  actor: CollectorActorContext,
  task: Pick<Step5CollectionTask, 'assignedCollectorUid'> | null | undefined
): {allowed: boolean; reason?: string} {
  if (!task) {
    return {allowed: false, reason: 'Collection task not found.'};
  }
  if (actor.role !== 'collector') {
    return {allowed: false, reason: 'Only authorized collectors can perform pickup updates.'};
  }
  if (!actor.emailVerified) {
    return {allowed: false, reason: 'Verify your collector email address before updating tasks.'};
  }
  if (!actor.isActive) {
    return {allowed: false, reason: 'Your collector account is inactive.'};
  }
  if (task.assignedCollectorUid !== actor.uid) {
    return {allowed: false, reason: 'You can only update collection tasks assigned to your account.'};
  }
  return {allowed: true};
}

export function canTransitionTaskStatus(
  from: CollectionTaskStatus,
  to: CollectionTaskStatus
): boolean {
  return (ALLOWED_COLLECTOR_TRANSITIONS[from] ?? []).includes(to);
}

export function validateStartCollection(
  actor: CollectorActorContext,
  task: Pick<Step5CollectionTask, 'assignedCollectorUid' | 'status' | 'collectionStartedAt'> | null | undefined
): {valid: boolean; error?: string} {
  const auth = canCollectorUpdateTask(actor, task);
  if (!auth.allowed) {
    return {valid: false, error: auth.reason};
  }
  if (!task) {
    return {valid: false, error: 'Collection task not found.'};
  }
  if (!canTransitionTaskStatus(task.status, 'in_progress')) {
    return {
      valid: false,
      error: `Cannot start collection while task status is "${task.status}".`,
    };
  }
  if (task.collectionStartedAt) {
    return {valid: false, error: 'Collection has already been started for this task.'};
  }
  return {valid: true};
}

export interface PickupConfirmationInput {
  collectedWeightKg: string;
  pickupNote?: string;
  vehicleLabel?: string;
  pickupLatitude?: string;
  pickupLongitude?: string;
}

export interface ValidatedPickupPayload {
  collectedWeightKg: number;
  pickupNote?: string;
  vehicleLabel?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
}

export function validatePickupConfirmation(
  actor: CollectorActorContext,
  task: Pick<Step5CollectionTask, 'assignedCollectorUid' | 'status' | 'collectedAt'> | null | undefined,
  input: PickupConfirmationInput
): {valid: boolean; error?: string; value?: ValidatedPickupPayload} {
  const auth = canCollectorUpdateTask(actor, task);
  if (!auth.allowed) {
    return {valid: false, error: auth.reason};
  }
  if (!task) {
    return {valid: false, error: 'Collection task not found.'};
  }
  if (!canTransitionTaskStatus(task.status, 'collected')) {
    return {
      valid: false,
      error: `Cannot confirm pickup while task status is "${task.status}". Start collection first.`,
    };
  }
  if (task.collectedAt) {
    return {valid: false, error: 'Pickup has already been confirmed for this task.'};
  }

  const rawWeight = input.collectedWeightKg.trim();
  if (!rawWeight) {
    return {valid: false, error: 'Enter the actual collected weight in kilograms.'};
  }
  const weight = Number(rawWeight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return {valid: false, error: 'Actual collected weight must be a number greater than 0 kg.'};
  }
  if (weight > SCHEMA_LIMITS.maxWeightKg) {
    return {
      valid: false,
      error: `Collected weight must be ${SCHEMA_LIMITS.maxWeightKg.toLocaleString()} kg or less.`,
    };
  }

  const note = (input.pickupNote ?? '').trim();
  if (note.length > SCHEMA_LIMITS.maxNote) {
    return {valid: false, error: `Collection notes must be ${SCHEMA_LIMITS.maxNote} characters or fewer.`};
  }

  const vehicle = (input.vehicleLabel ?? '').trim();
  if (vehicle.length > SCHEMA_LIMITS.maxVehicleLabel) {
    return {
      valid: false,
      error: `Vehicle label must be ${SCHEMA_LIMITS.maxVehicleLabel} characters or fewer.`,
    };
  }

  const coords = validateOptionalCoordinates(input.pickupLatitude, input.pickupLongitude);
  if (coords.error) {
    return {valid: false, error: coords.error};
  }

  return {
    valid: true,
    value: {
      collectedWeightKg: Number(weight.toFixed(2)),
      ...(note ? {pickupNote: note} : {}),
      ...(vehicle ? {vehicleLabel: vehicle} : {}),
      ...(coords.value.latitude !== undefined && coords.value.longitude !== undefined
        ? {pickupLatitude: coords.value.latitude, pickupLongitude: coords.value.longitude}
        : {}),
    },
  };
}

export function validateStartTransit(
  actor: CollectorActorContext,
  task: Pick<Step5CollectionTask, 'assignedCollectorUid' | 'status' | 'transitStartedAt'> | null | undefined,
  vehicleLabel?: string
): {valid: boolean; error?: string; vehicleLabel?: string} {
  const auth = canCollectorUpdateTask(actor, task);
  if (!auth.allowed) {
    return {valid: false, error: auth.reason};
  }
  if (!task) {
    return {valid: false, error: 'Collection task not found.'};
  }
  if (!canTransitionTaskStatus(task.status, 'in_transit')) {
    return {
      valid: false,
      error: `Only collected tasks can be marked in transit (current status: "${task.status}").`,
    };
  }
  if (task.transitStartedAt) {
    return {valid: false, error: 'Transit has already started for this task.'};
  }

  const vehicle = (vehicleLabel ?? '').trim();
  if (vehicle.length > SCHEMA_LIMITS.maxVehicleLabel) {
    return {
      valid: false,
      error: `Vehicle label must be ${SCHEMA_LIMITS.maxVehicleLabel} characters or fewer.`,
    };
  }

  return {
    valid: true,
    vehicleLabel: vehicle || undefined,
  };
}

export function computeCollectorTaskMetrics(tasks: Step5CollectionTask[]) {
  const assigned = tasks.filter((t) => t.status === 'collection_assigned').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const collected = tasks.filter((t) => t.status === 'collected').length;
  const inTransit = tasks.filter((t) => t.status === 'in_transit').length;
  const totalCollectedKg = tasks
    .filter(
      (t) =>
        (t.status === 'collected' ||
          t.status === 'in_transit' ||
          t.status === 'facility_received' ||
          t.status === 'completed') &&
        typeof t.collectedWeightKg === 'number' &&
        Number.isFinite(t.collectedWeightKg) &&
        t.collectedWeightKg > 0
    )
    .reduce((sum, t) => sum + (t.collectedWeightKg ?? 0), 0);

  return {
    total: tasks.length,
    assigned,
    inProgress,
    collected,
    inTransit,
    totalCollectedKg,
  };
}

export function filterTasksForCollector(
  tasks: Step5CollectionTask[],
  collectorUid: string
): Step5CollectionTask[] {
  return tasks.filter((t) => t.assignedCollectorUid === collectorUid);
}
