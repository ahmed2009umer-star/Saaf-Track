import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLifecycleMetrics,
  formatKg,
  validateProcessingWeights,
  validateReportPayload,
} from './metrics';
import type {
  CollectionTask,
  FacilityReceipt,
  ProcessingRecord,
  WasteReport,
} from '../types/saaftrack';

test('computeLifecycleMetrics returns all zeros when no Firestore records exist', () => {
  const result = computeLifecycleMetrics([], [], [], []);
  assert.equal(result.reportedCount, 0);
  assert.equal(result.pendingReportsCount, 0);
  assert.equal(result.verifiedReportsCount, 0);
  assert.equal(result.estimatedWasteKg, 0);
  assert.equal(result.collectedWasteKg, 0);
  assert.equal(result.receivedWasteKg, 0);
  assert.equal(result.recycledWasteKg, 0);
  assert.equal(result.compostedWasteKg, 0);
  assert.equal(result.disposedWasteKg, 0);
  assert.equal(result.totalProcessedKg, 0);
});

test('computeLifecycleMetrics keeps unverified estimates strictly separate from confirmed weights', () => {
  const reports: WasteReport[] = [
    {
      id: 'RPT-1',
      reporterId: 'u1',
      reporterName: 'Citizen A',
      category: 'Organic',
      description: 'Market organic pile awaiting verification',
      district: 'East',
      area: 'Gulshan',
      addressDescription: 'Block 10 lane',
      estimatedWeightKg: 500,
      status: 'Pending',
      priority: 'High',
    },
    {
      id: 'RPT-2',
      reporterId: 'u2',
      reporterName: 'Citizen B',
      category: 'Plastic',
      description: 'Duplicate rejected report entry',
      district: 'South',
      area: 'Clifton',
      addressDescription: 'Block 4 road',
      estimatedWeightKg: 300,
      status: 'Rejected',
      priority: 'Low',
    },
  ];
  const result = computeLifecycleMetrics(reports, [], [], []);
  assert.equal(result.reportedCount, 2);
  assert.equal(result.pendingReportsCount, 1);
  assert.equal(result.verifiedReportsCount, 0);
  assert.equal(result.estimatedWasteKg, 500);
  assert.equal(result.collectedWasteKg, 0);
  assert.equal(result.receivedWasteKg, 0);
  assert.equal(result.recycledWasteKg, 0);
  assert.equal(result.compostedWasteKg, 0);
  assert.equal(result.disposedWasteKg, 0);
});

test('computeLifecycleMetrics sums collected, received, and processed weights independently', () => {
  const tasks: CollectionTask[] = [
    {
      id: 'TSK-1',
      reportId: 'RPT-1',
      assignedCollectorId: 'c1',
      assignedCollectorName: 'Collector 1',
      vehicleLabel: 'Truck-1',
      district: 'South',
      area: 'Saddar',
      addressDescription: 'Main Rd',
      category: 'Mixed Municipal',
      estimatedWeightKg: 500,
      collectedWeightKg: 420,
      status: 'Collected',
      createdBy: 'admin1',
    },
    {
      id: 'TSK-2',
      reportId: 'RPT-2',
      assignedCollectorId: 'c1',
      assignedCollectorName: 'Collector 1',
      vehicleLabel: 'Truck-1',
      district: 'South',
      area: 'Saddar',
      addressDescription: 'Side St',
      category: 'Plastic',
      estimatedWeightKg: 200,
      collectedWeightKg: 150,
      status: 'In Progress',
      createdBy: 'admin1',
    },
  ];
  const receipts: FacilityReceipt[] = [
    {
      id: 'RCP-1',
      taskId: 'TSK-1',
      facilityId: 'FAC-1',
      facilityName: 'Central GTS',
      operatorId: 'op1',
      category: 'Mixed Municipal',
      collectedWeightKg: 420,
      receivedWeightKg: 410,
      status: 'Received',
      createdBy: 'admin1',
    },
  ];
  const processing: ProcessingRecord[] = [
    {
      id: 'PRC-1',
      facilityId: 'FAC-1',
      facilityName: 'Central GTS',
      operatorId: 'op1',
      processType: 'Sorting',
      category: 'Mixed Municipal',
      inputWeightKg: 410,
      processedWeightKg: 400,
      recycledWeightKg: 120,
      compostedWeightKg: 180,
      disposedWeightKg: 100,
      status: 'Processed',
    },
  ];

  const m = computeLifecycleMetrics([], tasks, receipts, processing);
  assert.equal(m.collectedWasteKg, 420);
  assert.equal(m.receivedWasteKg, 410);
  assert.equal(m.recycledWasteKg, 120);
  assert.equal(m.compostedWasteKg, 180);
  assert.equal(m.disposedWasteKg, 100);
  assert.equal(m.totalProcessedKg, 400);
});

test('validateReportPayload enforces description, location, and kg boundaries', () => {
  const invalid = validateReportPayload({
    category: 'Organic',
    description: 'short',
    district: 'South',
    area: '',
    addressDescription: 'x',
    estimatedWeightKg: 0,
    gpsLat: 99,
  });
  assert.ok(invalid.description);
  assert.ok(invalid.area);
  assert.ok(invalid.addressDescription);
  assert.ok(invalid.estimatedWeightKg);
  assert.ok(invalid.gps);

  const valid = validateReportPayload({
    category: 'Plastic',
    description: 'Clear description of accumulated plastic waste near park gate',
    district: 'East',
    area: 'PECHS Block 6',
    addressDescription: 'Service lane behind corner plaza',
    estimatedWeightKg: 85,
    gpsLat: 24.8607,
    gpsLng: 67.0011,
  });
  assert.equal(Object.keys(valid).length, 0);
});

test('validateProcessingWeights blocks output exceeding input', () => {
  assert.ok(
    validateProcessingWeights({
      inputWeightKg: 100,
      recycledWeightKg: 60,
      compostedWeightKg: 30,
      disposedWeightKg: 20,
    })
  );
  assert.equal(
    validateProcessingWeights({
      inputWeightKg: 100,
      recycledWeightKg: 40,
      compostedWeightKg: 35,
      disposedWeightKg: 20,
    }),
    null
  );
});

test('formatKg prints explicit kilogram values and handles zeros', () => {
  assert.equal(formatKg(0), '0 kg');
  assert.equal(formatKg(1240), '1,240 kg');
});
