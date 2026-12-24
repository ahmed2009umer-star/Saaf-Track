import test from 'node:test';
import assert from 'node:assert/strict';
import {computeAdvancedWasteAnalytics} from './wasteAnalytics';
import type {WasteReport, Step5CollectionTask, FacilityReceipt, ProcessingRecord} from '../types/saaftrack';

test('computeAdvancedWasteAnalytics handles empty database correctly with zeros', () => {
  const result = computeAdvancedWasteAnalytics([], [], [], []);
  assert.equal(result.totalWasteReports, 0);
  assert.equal(result.totalCollectedWeightKg, 0);
  assert.equal(result.totalFacilityReceivedWeightKg, 0);
  assert.equal(result.totalRecycledWeightKg, 0);
  assert.equal(result.totalCompostedWeightKg, 0);
  assert.equal(result.totalDisposedWeightKg, 0);
  assert.equal(result.unprocessedReceivedWasteKg, 0);
  assert.equal(result.totalWeightDiscrepancyKg, 0);
  assert.deepEqual(result.districtSummary, []);
  assert.deepEqual(result.categoryBreakdown, []);
  assert.deepEqual(result.monthlyTrend, []);
});

test('computeAdvancedWasteAnalytics computes exact KPI metrics and handles missing processing records & discrepancies', () => {
  const reports: WasteReport[] = [
    {
      id: 'RPT_1',
      reporterUid: 'u1',
      category: 'plastic_waste',
      description: 'Plastic dump',
      district: 'South',
      area: 'Clifton',
      locationDescription: 'Beach road',
      status: 'completed',
      estimatedWeightKg: 50,
      createdAt: { toDate: () => new Date('2026-06-01T10:00:00Z') },
      updatedAt: { toDate: () => new Date('2026-06-01T10:00:00Z') },
    },
    {
      id: 'RPT_2',
      reporterUid: 'u2',
      category: 'organic_waste',
      description: 'Organic waste',
      district: 'East',
      area: 'Gulshan',
      locationDescription: 'Park gate',
      status: 'facility_received',
      estimatedWeightKg: 100,
      createdAt: { toDate: () => new Date('2026-06-02T10:00:00Z') },
      updatedAt: { toDate: () => new Date('2026-06-02T10:00:00Z') },
    },
  ];

  const tasks: Step5CollectionTask[] = [
    {
      id: 'TSK_RPT_1',
      reportId: 'RPT_1',
      assignedCollectorUid: 'c1',
      assignedCollectorName: 'Collector 1',
      assignedBy: 'admin',
      wasteCategory: 'plastic_waste',
      description: 'Plastic dump',
      district: 'South',
      area: 'Clifton',
      locationDescription: 'Beach road',
      priority: 'high',
      status: 'completed',
      collectedWeightKg: 48.0,
      targetFacilityId: 'FAC_1',
      receiptId: 'RCP_TSK_RPT_1',
    },
    {
      id: 'TSK_RPT_2',
      reportId: 'RPT_2',
      assignedCollectorUid: 'c1',
      assignedCollectorName: 'Collector 1',
      assignedBy: 'admin',
      wasteCategory: 'organic_waste',
      description: 'Organic waste',
      district: 'East',
      area: 'Gulshan',
      locationDescription: 'Park gate',
      priority: 'medium',
      status: 'facility_received',
      collectedWeightKg: 95.0,
      targetFacilityId: 'FAC_1',
      receiptId: 'RCP_TSK_RPT_2',
    },
  ];

  const receipts: FacilityReceipt[] = [
    {
      id: 'RCP_TSK_RPT_1',
      taskId: 'TSK_RPT_1',
      reportId: 'RPT_1',
      facilityId: 'FAC_1',
      facilityName: 'Fac 1',
      operatorId: 'op1',
      category: 'plastic_waste',
      collectedWeightKg: 48.0,
      receivedWeightKg: 46.2, // 1.8 kg discrepancy
      weightDifferenceKg: 1.8,
      status: 'Received',
    },
    {
      id: 'RCP_TSK_RPT_2',
      taskId: 'TSK_RPT_2',
      reportId: 'RPT_2',
      facilityId: 'FAC_1',
      facilityName: 'Fac 1',
      operatorId: 'op1',
      category: 'organic_waste',
      collectedWeightKg: 95.0,
      receivedWeightKg: 94.0, // 1.0 kg discrepancy, unprocessed
      weightDifferenceKg: 1.0,
      status: 'Received',
    },
  ];

  const processingRecords: ProcessingRecord[] = [
    {
      id: 'PRC_RCP_TSK_RPT_1',
      receiptId: 'RCP_TSK_RPT_1',
      taskId: 'TSK_RPT_1',
      reportId: 'RPT_1',
      facilityId: 'FAC_1',
      facilityName: 'Fac 1',
      operatorId: 'op1',
      processType: 'Recycling',
      category: 'plastic_waste',
      inputWeightKg: 46.2,
      processedWeightKg: 46.2,
      recycledWeightKg: 35.0,
      compostedWeightKg: 0,
      disposedWeightKg: 11.2,
      status: 'Processed',
      completedAt: { toDate: () => new Date('2026-06-03T10:00:00Z') },
    },
  ];

  const res = computeAdvancedWasteAnalytics(reports, tasks, receipts, processingRecords);
  assert.equal(res.totalWasteReports, 2);
  assert.equal(res.totalCollectedWeightKg, 143.0); // 48 + 95
  assert.equal(res.totalFacilityReceivedWeightKg, 140.2); // 46.2 + 94.0
  assert.equal(res.totalRecycledWeightKg, 35.0);
  assert.equal(res.totalCompostedWeightKg, 0);
  assert.equal(res.totalDisposedWeightKg, 11.2);
  assert.equal(res.unprocessedReceivedWasteKg, 94.0); // RCP_2 received but no processing record
  assert.equal(res.totalWeightDiscrepancyKg, 2.8); // |46.2 - 48.0| + |94.0 - 95.0| = 1.8 + 1.0 = 2.8
});

test('computeAdvancedWasteAnalytics respects date and district filters', () => {
  const reports: WasteReport[] = [
    {
      id: 'RPT_1',
      reporterUid: 'u1',
      category: 'plastic_waste',
      description: 'Desc 1',
      district: 'South',
      area: 'A',
      locationDescription: 'L1',
      status: 'submitted',
      estimatedWeightKg: 50,
      createdAt: { toDate: () => new Date('2026-06-01T10:00:00Z') },
    },
    {
      id: 'RPT_2',
      reporterUid: 'u2',
      category: 'organic_waste',
      description: 'Desc 2',
      district: 'East',
      area: 'B',
      locationDescription: 'L2',
      status: 'submitted',
      estimatedWeightKg: 80,
      createdAt: { toDate: () => new Date('2026-06-15T10:00:00Z') },
    },
  ];

  const southRes = computeAdvancedWasteAnalytics(reports, [], [], [], { district: 'South' });
  assert.equal(southRes.totalWasteReports, 1);

  const dateRes = computeAdvancedWasteAnalytics(reports, [], [], [], {
    startDate: '2026-06-10',
    endDate: '2026-06-20',
  });
  assert.equal(dateRes.totalWasteReports, 1);
});
