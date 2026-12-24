import test from 'node:test';
import assert from 'node:assert/strict';
import type {Facility, FacilityReceipt, ProcessingRecord} from '../types/saaftrack';
import type {FacilityOperatorActorContext} from './facilityReceiving';
import type {Step5CollectionTask} from './wasteWorkflow';
import {
  PROCESSING_WEIGHT_TOLERANCE_KG,
  buildProcessingRecordId,
  computeAdminProcessingSummary,
  filterUnprocessedReceiptsForOperator,
  validateWasteProcessingInput,
} from './wasteProcessing';

const OP_A: FacilityOperatorActorContext = {
  uid: 'op-a',
  role: 'facility_operator',
  emailVerified: true,
  isActive: true,
  assignedFacilityId: 'FAC_A',
};

const OP_B: FacilityOperatorActorContext = {
  uid: 'op-b',
  role: 'facility_operator',
  emailVerified: true,
  isActive: true,
  assignedFacilityId: 'FAC_B',
};

const FAC_A: Facility = {
  id: 'FAC_A',
  name: 'Korangi Transfer Station',
  type: 'Transfer Station',
  district: 'Korangi',
  area: 'Sector 15',
  addressDescription: 'Gate 2 Plot 14',
  capacityKg: 50000,
  operatorUserId: 'op-a',
  operatorName: 'Operator A',
  isActive: true,
  createdBy: 'admin-1',
};

const FAC_B: Facility = {
  id: 'FAC_B',
  name: 'Malir Compost Plant',
  type: 'Composting Plant',
  district: 'Malir',
  area: 'Landhi',
  addressDescription: 'Road 4',
  capacityKg: 35000,
  operatorUserId: 'op-b',
  operatorName: 'Operator B',
  isActive: true,
  createdBy: 'admin-1',
};

const TASK_A: Step5CollectionTask = {
  id: 'TSK_RPT_1',
  reportId: 'RPT_1',
  assignedCollectorUid: 'col-1',
  assignedCollectorName: 'Collector 1',
  assignedBy: 'admin-1',
  wasteCategory: 'plastic_waste',
  description: 'Large plastic accumulation near commercial block',
  district: 'Korangi',
  area: 'Sector 15',
  locationDescription: 'Main market corner',
  priority: 'high',
  targetFacilityId: 'FAC_A',
  collectedWeightKg: 48.0,
  receivedWeightKg: 46.2,
  receiptId: 'RCP_TSK_RPT_1',
  status: 'facility_received',
};

const RECEIPT_A: FacilityReceipt = {
  id: 'RCP_TSK_RPT_1',
  taskId: 'TSK_RPT_1',
  reportId: 'RPT_1',
  facilityId: 'FAC_A',
  facilityName: 'Korangi Transfer Station',
  operatorUid: 'op-a',
  operatorId: 'op-a',
  category: 'plastic_waste',
  collectedWeightKg: 48.0,
  receivedWeightKg: 46.2,
  weightDifferenceKg: 1.8,
  status: 'Received',
};

test('buildProcessingRecordId is deterministic per facility receipt', () => {
  assert.equal(buildProcessingRecordId('RCP_TSK_RPT_1'), 'PRC_RCP_TSK_RPT_1');
});

test('filterUnprocessedReceiptsForOperator returns only authorized unprocessed facility_received receipts', () => {
  const receiptOtherFacility: FacilityReceipt = {
    ...RECEIPT_A,
    id: 'RCP_TSK_RPT_2',
    taskId: 'TSK_RPT_2',
    reportId: 'RPT_2',
    facilityId: 'FAC_B',
    facilityName: 'Malir Compost Plant',
  };
  const taskOtherFacility: Step5CollectionTask = {
    ...TASK_A,
    id: 'TSK_RPT_2',
    reportId: 'RPT_2',
    targetFacilityId: 'FAC_B',
    receiptId: 'RCP_TSK_RPT_2',
  };
  const receiptAlreadyDone: FacilityReceipt = {
    ...RECEIPT_A,
    id: 'RCP_TSK_RPT_3',
    taskId: 'TSK_RPT_3',
    reportId: 'RPT_3',
  };
  const taskCompleted: Step5CollectionTask = {
    ...TASK_A,
    id: 'TSK_RPT_3',
    reportId: 'RPT_3',
    receiptId: 'RCP_TSK_RPT_3',
    status: 'completed',
  };
  const receiptInTransit: FacilityReceipt = {
    ...RECEIPT_A,
    id: 'RCP_TSK_RPT_4',
    taskId: 'TSK_RPT_4',
    reportId: 'RPT_4',
    status: 'Pending',
  };
  const taskInTransit: Step5CollectionTask = {
    ...TASK_A,
    id: 'TSK_RPT_4',
    reportId: 'RPT_4',
    status: 'in_transit',
  };

  const existingRecords: ProcessingRecord[] = [
    {
      id: 'PRC_RCP_TSK_RPT_3',
      receiptId: 'RCP_TSK_RPT_3',
      taskId: 'TSK_RPT_3',
      reportId: 'RPT_3',
      facilityId: 'FAC_A',
      facilityName: 'Korangi Transfer Station',
      operatorUid: 'op-a',
      operatorId: 'op-a',
      processType: 'Sorting',
      category: 'plastic_waste',
      inputWeightKg: 46.2,
      processedWeightKg: 46.2,
      recycledWeightKg: 30,
      compostedWeightKg: 10,
      disposedWeightKg: 6.2,
      status: 'Processed',
    },
  ];

  const queue = filterUnprocessedReceiptsForOperator(
    OP_A,
    [RECEIPT_A, receiptOtherFacility, receiptAlreadyDone, receiptInTransit],
    [TASK_A, taskOtherFacility, taskCompleted, taskInTransit],
    [FAC_A, FAC_B],
    existingRecords
  );

  assert.deepEqual(
    queue.map((r) => r.id),
    ['RCP_TSK_RPT_1']
  );

  // Inactive or unverified operators receive nothing
  assert.deepEqual(
    filterUnprocessedReceiptsForOperator(
      {...OP_A, isActive: false},
      [RECEIPT_A],
      [TASK_A],
      [FAC_A],
      []
    ),
    []
  );
  assert.deepEqual(
    filterUnprocessedReceiptsForOperator(
      {...OP_A, emailVerified: false},
      [RECEIPT_A],
      [TASK_A],
      [FAC_A],
      []
    ),
    []
  );
});

test('validateWasteProcessingInput accepts exact sum and within 0.001 kg tolerance', () => {
  const exact = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: '25.2',
      compostedWeightKg: '11',
      disposedWeightKg: '10',
      processingNotes: 'Baled PET plastic & compostables',
    },
  });
  assert.equal(exact.valid, true);
  assert.equal(exact.value?.recycledWeightKg, 25.2);
  assert.equal(exact.value?.compostedWeightKg, 11);
  assert.equal(exact.value?.disposedWeightKg, 10);
  assert.equal(exact.value?.processedWeightKg, 46.2);
  assert.equal(exact.value?.processType, 'Sorting');
  assert.equal(exact.value?.processingNotes, 'Baled PET plastic & compostables');

  // Within tolerance: 46.2 - 0.0005 = 46.1995
  const withinTol = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: '25.1995',
      compostedWeightKg: '11',
      disposedWeightKg: '10',
    },
  });
  assert.equal(withinTol.valid, true);
  assert.ok(Math.abs((withinTol.value?.differenceKg ?? 99)) <= PROCESSING_WEIGHT_TOLERANCE_KG);
});

test('validateWasteProcessingInput rejects weight sum outside 0.001 kg tolerance, negatives, non-numeric, and partial inputs', () => {
  const overTol = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: '25.202',
      compostedWeightKg: '11',
      disposedWeightKg: '10',
    },
  });
  assert.equal(overTol.valid, false);
  assert.match(overTol.error ?? '', /0\.001 kg/i);

  const partialBlank = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: '46.2',
      compostedWeightKg: '',
      disposedWeightKg: '0',
    },
  });
  assert.equal(partialBlank.valid, false);

  const negativeVal = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: '-1',
      compostedWeightKg: '27.2',
      disposedWeightKg: '20',
    },
  });
  assert.equal(negativeVal.valid, false);

  const nonNumeric = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {
      recycledWeightKg: 'abc',
      compostedWeightKg: '26.2',
      disposedWeightKg: '20',
    },
  });
  assert.equal(nonNumeric.valid, false);
});

test('validateWasteProcessingInput rejects duplicate records, wrong facility, non-operator, and non-facility_received tasks', () => {
  const dup = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [{id: 'PRC_RCP_TSK_RPT_1', receiptId: 'RCP_TSK_RPT_1'}],
    input: {recycledWeightKg: '46.2', compostedWeightKg: '0', disposedWeightKg: '0'},
  });
  assert.equal(dup.valid, false);
  assert.match(dup.error ?? '', /already exists/i);

  const wrongOperator = validateWasteProcessingInput({
    actor: OP_B,
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {recycledWeightKg: '46.2', compostedWeightKg: '0', disposedWeightKg: '0'},
  });
  assert.equal(wrongOperator.valid, false);

  const collectorActor = validateWasteProcessingInput({
    actor: {...OP_A, role: 'collector'},
    receipt: RECEIPT_A,
    task: TASK_A,
    facility: FAC_A,
    existingRecords: [],
    input: {recycledWeightKg: '46.2', compostedWeightKg: '0', disposedWeightKg: '0'},
  });
  assert.equal(collectorActor.valid, false);

  const wrongTaskStatus = validateWasteProcessingInput({
    actor: OP_A,
    receipt: RECEIPT_A,
    task: {...TASK_A, status: 'completed'},
    facility: FAC_A,
    existingRecords: [],
    input: {recycledWeightKg: '46.2', compostedWeightKg: '0', disposedWeightKg: '0'},
  });
  assert.equal(wrongTaskStatus.valid, false);
});

test('computeAdminProcessingSummary computes exact totals strictly from Processed records', () => {
  const summary = computeAdminProcessingSummary([
    {
      id: 'PRC_1',
      facilityId: 'FAC_A',
      facilityName: 'Station A',
      operatorId: 'op-a',
      processType: 'Sorting',
      category: 'plastic_waste',
      inputWeightKg: 46.2,
      processedWeightKg: 46.2,
      recycledWeightKg: 25.2,
      compostedWeightKg: 11.0,
      disposedWeightKg: 10.0,
      status: 'Processed',
    },
    {
      id: 'PRC_2',
      facilityId: 'FAC_B',
      facilityName: 'Station B',
      operatorId: 'op-b',
      processType: 'Composting',
      category: 'organic_waste',
      inputWeightKg: 20,
      processedWeightKg: 20,
      recycledWeightKg: 0,
      compostedWeightKg: 15.5,
      disposedWeightKg: 4.5,
      status: 'Processed',
    },
    {
      id: 'PRC_3',
      facilityId: 'FAC_A',
      facilityName: 'Station A',
      operatorId: 'op-a',
      processType: 'Sorting',
      category: 'Mixed Municipal',
      inputWeightKg: 99,
      processedWeightKg: 99,
      recycledWeightKg: 99,
      compostedWeightKg: 0,
      disposedWeightKg: 0,
      status: 'In Progress',
    },
  ]);

  assert.equal(summary.totalProcessedRecords, 2);
  assert.equal(summary.totalRecycledKg, 25.2);
  assert.equal(summary.totalCompostedKg, 26.5);
  assert.equal(summary.totalDisposedKg, 14.5);
  assert.equal(summary.totalProcessedKg, 66.2);
});
