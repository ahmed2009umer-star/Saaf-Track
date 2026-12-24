import type {
  CollectionTask,
  FacilityReceipt,
  ProcessingRecord,
  WasteCategory,
  WasteReport,
} from '../types/saaftrack';
import {SCHEMA_LIMITS} from './constants';

export interface LifecycleMetrics {
  reportedCount: number;
  pendingReportsCount: number;
  verifiedReportsCount: number;
  estimatedWasteKg: number;
  verifiedEstimatedKg: number;
  collectedTasksCount: number;
  collectedWasteKg: number;
  receivedReceiptsCount: number;
  receivedWasteKg: number;
  processedRecordsCount: number;
  recycledWasteKg: number;
  compostedWasteKg: number;
  disposedWasteKg: number;
  totalProcessedKg: number;
}

/**
 * Computes strictly separated lifecycle metrics from real Firestore records.
 * Unverified estimates are NEVER counted as collected, received, recycled, composted, or disposed.
 */
export function computeLifecycleMetrics(
  reports: WasteReport[],
  tasks: CollectionTask[],
  receipts: FacilityReceipt[],
  processingRecords: ProcessingRecord[]
): LifecycleMetrics {
  const pendingReportsCount = reports.filter((r) => r.status === 'Pending').length;
  const verifiedReports = reports.filter(
    (r) =>
      r.status === 'Verified' ||
      r.status === 'Assigned' ||
      r.status === 'In Progress' ||
      r.status === 'Collected' ||
      r.status === 'Received' ||
      r.status === 'Processed'
  );

  const estimatedWasteKg = reports
    .filter((r) => r.status !== 'Rejected' && r.status !== 'Cancelled')
    .reduce((sum, r) => sum + (Number.isFinite(r.estimatedWeightKg) ? r.estimatedWeightKg : 0), 0);

  const verifiedEstimatedKg = verifiedReports.reduce(
    (sum, r) => sum + (Number.isFinite(r.estimatedWeightKg) ? r.estimatedWeightKg : 0),
    0
  );

  const collectedTasks = tasks.filter((t) => t.status === 'Collected');
  const collectedWasteKg = collectedTasks.reduce(
    (sum, t) => sum + (typeof t.collectedWeightKg === 'number' && Number.isFinite(t.collectedWeightKg) ? t.collectedWeightKg : 0),
    0
  );

  const receivedReceipts = receipts.filter((rc) => rc.status === 'Received');
  const receivedWasteKg = receivedReceipts.reduce(
    (sum, rc) => sum + (typeof rc.receivedWeightKg === 'number' && Number.isFinite(rc.receivedWeightKg) ? rc.receivedWeightKg : 0),
    0
  );

  const processed = processingRecords.filter((p) => p.status === 'Processed');
  const recycledWasteKg = processed.reduce(
    (sum, p) => sum + (Number.isFinite(p.recycledWeightKg) ? p.recycledWeightKg : 0),
    0
  );
  const compostedWasteKg = processed.reduce(
    (sum, p) => sum + (Number.isFinite(p.compostedWeightKg) ? p.compostedWeightKg : 0),
    0
  );
  const disposedWasteKg = processed.reduce(
    (sum, p) => sum + (Number.isFinite(p.disposedWeightKg) ? p.disposedWeightKg : 0),
    0
  );

  return {
    reportedCount: reports.length,
    pendingReportsCount,
    verifiedReportsCount: verifiedReports.length,
    estimatedWasteKg,
    verifiedEstimatedKg,
    collectedTasksCount: collectedTasks.length,
    collectedWasteKg,
    receivedReceiptsCount: receivedReceipts.length,
    receivedWasteKg,
    processedRecordsCount: processed.length,
    recycledWasteKg,
    compostedWasteKg,
    disposedWasteKg,
    totalProcessedKg: recycledWasteKg + compostedWasteKg + disposedWasteKg,
  };
}

export function groupReportsByCategory(
  reports: WasteReport[]
): {name: WasteCategory; count: number; estimatedKg: number}[] {
  const map = new Map<WasteCategory, {count: number; estimatedKg: number}>();
  for (const r of reports) {
    if (r.status === 'Rejected' || r.status === 'Cancelled') {
      continue;
    }
    const existing = map.get(r.category) ?? {count: 0, estimatedKg: 0};
    map.set(r.category, {
      count: existing.count + 1,
      estimatedKg: existing.estimatedKg + r.estimatedWeightKg,
    });
  }
  return Array.from(map.entries()).map(([name, val]) => ({name, ...val}));
}

export function validateReportPayload(input: {
  category: string;
  description: string;
  district: string;
  area: string;
  addressDescription: string;
  estimatedWeightKg: number;
  gpsLat?: number;
  gpsLng?: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const desc = input.description.trim();
  const area = input.area.trim();
  const addr = input.addressDescription.trim();

  if (desc.length < SCHEMA_LIMITS.minDescription) {
    errors.description = `Description must be at least ${SCHEMA_LIMITS.minDescription} characters.`;
  } else if (desc.length > SCHEMA_LIMITS.maxDescription) {
    errors.description = `Description must be under ${SCHEMA_LIMITS.maxDescription} characters.`;
  }

  if (!area) {
    errors.area = 'Enter an area or neighbourhood.';
  } else if (area.length > SCHEMA_LIMITS.maxArea) {
    errors.area = `Area must be under ${SCHEMA_LIMITS.maxArea} characters.`;
  }

  if (addr.length < SCHEMA_LIMITS.minAddress) {
    errors.addressDescription = 'Enter a street or location landmark.';
  } else if (addr.length > SCHEMA_LIMITS.maxAddress) {
    errors.addressDescription = `Location description must be under ${SCHEMA_LIMITS.maxAddress} characters.`;
  }

  if (!Number.isFinite(input.estimatedWeightKg) || input.estimatedWeightKg < 1 || input.estimatedWeightKg > SCHEMA_LIMITS.maxWeightKg) {
    errors.estimatedWeightKg = `Estimated weight must be between 1 and ${SCHEMA_LIMITS.maxWeightKg.toLocaleString()} kg.`;
  }

  if (input.gpsLat !== undefined && (!Number.isFinite(input.gpsLat) || input.gpsLat < -90 || input.gpsLat > 90)) {
    errors.gps = 'Latitude must be between -90 and 90.';
  }
  if (input.gpsLng !== undefined && (!Number.isFinite(input.gpsLng) || input.gpsLng < -180 || input.gpsLng > 180)) {
    errors.gps = 'Longitude must be between -180 and 180.';
  }

  return errors;
}

export function validateProcessingWeights(input: {
  inputWeightKg: number;
  recycledWeightKg: number;
  compostedWeightKg: number;
  disposedWeightKg: number;
}): string | null {
  const {inputWeightKg, recycledWeightKg, compostedWeightKg, disposedWeightKg} = input;
  if (!Number.isFinite(inputWeightKg) || inputWeightKg <= 0 || inputWeightKg > SCHEMA_LIMITS.maxWeightKg) {
    return `Input weight must be between 1 and ${SCHEMA_LIMITS.maxWeightKg.toLocaleString()} kg.`;
  }
  if (
    !Number.isFinite(recycledWeightKg) || recycledWeightKg < 0 ||
    !Number.isFinite(compostedWeightKg) || compostedWeightKg < 0 ||
    !Number.isFinite(disposedWeightKg) || disposedWeightKg < 0
  ) {
    return 'All output weights must be non-negative numbers in kilograms.';
  }
  const totalOut = recycledWeightKg + compostedWeightKg + disposedWeightKg;
  if (totalOut > inputWeightKg) {
    return `Combined output (${totalOut.toLocaleString()} kg) cannot exceed input weight (${inputWeightKg.toLocaleString()} kg).`;
  }
  return null;
}

export function formatKg(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) {
    return '0 kg';
  }
  return `${Math.round(kg).toLocaleString('en-US')} kg`;
}

export function formatTimestamp(ts?: {toDate?: () => Date} | null): string {
  if (!ts || typeof ts.toDate !== 'function') {
    return 'Pending sync';
  }
  const d = ts.toDate();
  return d.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function createDocumentId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}
