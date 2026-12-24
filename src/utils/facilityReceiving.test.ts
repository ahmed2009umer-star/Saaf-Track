import assert from 'node:assert/strict';
import test from 'node:test';
import type {Facility, FacilityReceipt} from '../types/saaftrack';
import {
  buildFacilityReceiptId,
  computeFacilityReceiptMetrics,
  computeWeightDifferenceKg,
  filterFacilityReceipts,
  filterIncomingDeliveriesForOperator,
  formatWeightDiscrepancy,
  validateFacilityDeliveryReceiving,
  type FacilityOperatorActorContext,
} from './facilityReceiving';
import type {Step5CollectionTask} from './wasteWorkflow';

const OP_A: FacilityOperatorActorContext = {
  uid: 'op_a',
  role: 'facility_operator',
  emailVerified: true,
  isActive: true,
  assignedFacilityId: 'FAC_A',
};

const OP_B: FacilityOperatorActorContext = {
  uid: 'op_b',
  role: 'facility_operator',
  emailVerified: true,
  isActive: true,
  assignedFacilityId: 'FAC_B',
};

const FACILITIES: Facility[] = [
  {
    id: 'FAC_A',
    name: 'Korangi Transfer Station',
    type: 'Transfer Station',
    district: 'Korangi',
    area: 'Sector 15',
    addressDescription: 'Plot 12 Korangi Industrial Area',
    capacityKg: 50000,
    operatorUserId: 'op_a',
    operatorName: 'Operator Alpha',
    isActive: true,
    createdBy: 'admin_1',
  },
  {
    id: 'FAC_B',
    name: 'West Sorting Center',
    type: 'Sorting Center',
    district: 'West',
    area: 'SITE Area',
    addressDescription: 'Gate 4 Main Avenue',
    capacityKg: 35000,
    operatorUserId: 'op_b',
    operatorName: 'Operator Beta',
    isActive: true,
    createdBy: 'admin_1',
  },
];

const TASK_A: Step5CollectionTask = {
  id: 'TSK_RPT_1',
  reportId: 'RPT_1',
  assignedCollectorUid: 'col_1',
  assignedCollectorName: 'Collector One',
  assignedBy: 'admin_1',
  wasteCategory: 'plastic_waste',
  description: 'Collected waste mound from market gate',
  district: 'East',
  area: 'Gulshan Block 7',
  locationDescription: 'Near gate 2',
  priority: 'high',
  targetFacilityId: 'FAC_A',
  vehicleLabel: 'KHI-101',
  collectedWeightKg: 48.5,
  status: 'in_transit',
};

test('filterIncomingDeliveriesForOperator shows only in_transit tasks assigned to authorized active verified operator facility', () => {
  const tasks: Step5CollectionTask[] = [
    TASK_A,
    {...TASK_A, id: 'TSK_COL', status: 'collected'},
    {...TASK_A, id: 'TSK_B', targetFacilityId: 'FAC_B'},
    {...TASK_A, id: 'TSK_DONE', status: 'facility_received'},
  ];

  const forA = filterIncomingDeliveriesForOperator(OP_A, tasks, FACILITIES);
  assert.deepEqual(
    forA.map((t) => t.id),
    ['TSK_RPT_1']
  );

  const inactiveA = filterIncomingDeliveriesForOperator({...OP_A, isActive: false}, tasks, FACILITIES);
  assert.equal(inactiveA.length, 0);

  const unverifiedA = filterIncomingDeliveriesForOperator(
    {...OP_A, emailVerified: false},
    tasks,
    FACILITIES
  );
  assert.equal(unverifiedA.length, 0);
});

test('validateFacilityDeliveryReceiving enforces positive numeric weight, authorization, duplicate prevention, and computes weightDifferenceKg', () => {
  const valid = validateFacilityDeliveryReceiving({
    actor: OP_A,
    task: TASK_A,
    facility: FACILITIES[0],
    existingReceipts: [],
    input: {receivedWeightKg: '46.2', receiptNote: 'Scale checked at Gate 1'},
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.value?.receivedWeightKg, 46.2);
  assert.equal(valid.value?.weightDifferenceKg, 2.3);
  assert.equal(buildFacilityReceiptId(TASK_A.id), 'RCP_TSK_RPT_1');

  const invalidZero = validateFacilityDeliveryReceiving({
    actor: OP_A,
    task: TASK_A,
    facility: FACILITIES[0],
    input: {receivedWeightKg: '0'},
  });
  assert.equal(invalidZero.valid, false);

  const invalidNeg = validateFacilityDeliveryReceiving({
    actor: OP_A,
    task: TASK_A,
    facility: FACILITIES[0],
    input: {receivedWeightKg: '-4.5'},
  });
  assert.equal(invalidNeg.valid, false);

  const wrongOperator = validateFacilityDeliveryReceiving({
    actor: OP_B,
    task: TASK_A,
    facility: FACILITIES[0],
    input: {receivedWeightKg: '48.5'},
  });
  assert.equal(wrongOperator.valid, false);

  const collectorActor: FacilityOperatorActorContext = {...OP_A, role: 'collector'};
  const wrongRole = validateFacilityDeliveryReceiving({
    actor: collectorActor,
    task: TASK_A,
    facility: FACILITIES[0],
    input: {receivedWeightKg: '48.5'},
  });
  assert.equal(wrongRole.valid, false);

  const duplicate = validateFacilityDeliveryReceiving({
    actor: OP_A,
    task: TASK_A,
    facility: FACILITIES[0],
    existingReceipts: [
      {
        id: 'RCP_TSK_RPT_1',
        taskId: 'TSK_RPT_1',
      },
    ],
    input: {receivedWeightKg: '48.5'},
  });
  assert.equal(duplicate.valid, false);
});

test('computeWeightDifferenceKg and formatWeightDiscrepancy handle positive, negative, and exact differences cleanly', () => {
  assert.equal(computeWeightDifferenceKg(48.5, 47.2), 1.3);
  assert.equal(computeWeightDifferenceKg(48.5, 50.0), -1.5);
  assert.equal(formatWeightDiscrepancy(1.3).tone, 'positive');
  assert.equal(formatWeightDiscrepancy(-1.5).tone, 'negative');
  assert.equal(formatWeightDiscrepancy(0).tone, 'exact');
});

test('filterFacilityReceipts and computeFacilityReceiptMetrics aggregate weights and filter by search and status', () => {
  const receipts: FacilityReceipt[] = [
    {
      id: 'RCP_TSK_RPT_1',
      taskId: 'TSK_RPT_1',
      reportId: 'RPT_1',
      facilityId: 'FAC_A',
      facilityName: 'Korangi Transfer Station',
      operatorUid: 'op_a',
      operatorName: 'Operator Alpha',
      category: 'plastic_waste',
      collectedWeightKg: 48.5,
      receivedWeightKg: 46.2,
      weightDifferenceKg: 2.3,
      status: 'Received',
    },
    {
      id: 'RCP_TSK_RPT_2',
      taskId: 'TSK_RPT_2',
      reportId: 'RPT_2',
      facilityId: 'FAC_B',
      facilityName: 'West Sorting Center',
      operatorUid: 'op_b',
      category: 'organic_waste',
      collectedWeightKg: 100,
      receivedWeightKg: 100,
      weightDifferenceKg: 0,
      status: 'Received',
    },
  ];

  const metrics = computeFacilityReceiptMetrics(receipts);
  assert.equal(metrics.receivedCount, 2);
  assert.equal(metrics.totalCollectedKg, 148.5);
  assert.equal(metrics.totalReceivedKg, 146.2);
  assert.equal(metrics.netDifferenceKg, 2.3);

  const filtered = filterFacilityReceipts(
    receipts,
    {search: 'Operator Beta', status: 'Received'},
    new Map([['op_b', 'Operator Beta']])
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'RCP_TSK_RPT_2');
});
