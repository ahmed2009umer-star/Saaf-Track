import test from 'node:test';
import assert from 'node:assert/strict';
import type {Timestamp} from 'firebase/firestore';
import type {CollectionTaskStatus} from '../types/saaftrack';
import type {Step5CollectionTask} from './wasteWorkflow';
import {
  canCollectorUpdateTask,
  canTransitionTaskStatus,
  computeCollectorTaskMetrics,
  filterTasksForCollector,
  validatePickupConfirmation,
  validateStartCollection,
  validateStartTransit,
} from './collectorWorkflow';

const FAKE_TS = {toMillis: () => 1700000000000, toDate: () => new Date(1700000000000)} as unknown as Timestamp;

function makeTask(overrides: Partial<Step5CollectionTask> = {}): Step5CollectionTask {
  return {
    id: 'TSK_REP1',
    reportId: 'REP1',
    assignedCollectorUid: 'col-1',
    assignedCollectorName: 'Tariq Mahmood',
    assignedBy: 'admin-1',
    wasteCategory: 'plastic_waste',
    description: 'Plastic pile near market corner.',
    district: 'South',
    area: 'Clifton Block 4',
    locationDescription: 'Beside bus stop',
    priority: 'high',
    status: 'collection_assigned',
    createdAt: FAKE_TS,
    updatedAt: FAKE_TS,
    ...overrides,
  };
}

const VALID_COLLECTOR = {
  uid: 'col-1',
  role: 'collector' as const,
  emailVerified: true,
  isActive: true,
};

test('collector task scoping returns only tasks assigned to that collector', () => {
  const tasks = [
    makeTask({id: 'TSK_1', assignedCollectorUid: 'col-1'}),
    makeTask({id: 'TSK_2', assignedCollectorUid: 'col-2'}),
  ];
  const mine = filterTasksForCollector(tasks, 'col-1');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].id, 'TSK_1');
  assert.equal(filterTasksForCollector(tasks, 'col-3').length, 0);
});

test('collector task transition state machine allows only assigned -> in_progress -> collected -> in_transit', () => {
  const allowed: [CollectionTaskStatus, CollectionTaskStatus][] = [
    ['collection_assigned', 'in_progress'],
    ['in_progress', 'collected'],
    ['collected', 'in_transit'],
  ];
  const statuses: CollectionTaskStatus[] = [
    'collection_assigned',
    'in_progress',
    'collected',
    'in_transit',
    'completed',
    'cancelled',
  ];

  for (const from of statuses) {
    for (const to of statuses) {
      const expected = allowed.some(([a, b]) => a === from && b === to);
      assert.equal(canTransitionTaskStatus(from, to), expected, `${from} -> ${to}`);
    }
  }
  assert.equal(canTransitionTaskStatus('in_transit', 'completed'), false);
  assert.equal(canTransitionTaskStatus('in_transit', 'facility_received' as CollectionTaskStatus), false);
});

test('unauthorized, inactive, unverified, and non-assigned collectors are blocked', () => {
  const task = makeTask();
  assert.equal(canCollectorUpdateTask({...VALID_COLLECTOR, uid: 'col-2'}, task).allowed, false);
  assert.equal(canCollectorUpdateTask({...VALID_COLLECTOR, role: 'public_user'}, task).allowed, false);
  assert.equal(canCollectorUpdateTask({...VALID_COLLECTOR, role: 'admin'}, task).allowed, false);
  assert.equal(canCollectorUpdateTask({...VALID_COLLECTOR, emailVerified: false}, task).allowed, false);
  assert.equal(canCollectorUpdateTask({...VALID_COLLECTOR, isActive: false}, task).allowed, false);
});

test('validateStartCollection allows assigned task and prevents duplicate/invalid starts', () => {
  assert.equal(validateStartCollection(VALID_COLLECTOR, makeTask({status: 'collection_assigned'})).valid, true);
  assert.equal(validateStartCollection(VALID_COLLECTOR, makeTask({status: 'in_progress'})).valid, false);
  assert.equal(validateStartCollection(VALID_COLLECTOR, makeTask({status: 'collected'})).valid, false);
  assert.equal(validateStartCollection(VALID_COLLECTOR, makeTask({status: 'in_transit'})).valid, false);
  assert.equal(
    validateStartCollection(VALID_COLLECTOR, makeTask({status: 'collection_assigned', collectionStartedAt: FAKE_TS})).valid,
    false
  );
});

test('validatePickupConfirmation requires positive numeric weight and rejects duplicate confirmations', () => {
  const inProgress = makeTask({status: 'in_progress', collectionStartedAt: FAKE_TS});

  assert.equal(validatePickupConfirmation(VALID_COLLECTOR, inProgress, {collectedWeightKg: ''}).valid, false);
  assert.equal(validatePickupConfirmation(VALID_COLLECTOR, inProgress, {collectedWeightKg: '0'}).valid, false);
  assert.equal(validatePickupConfirmation(VALID_COLLECTOR, inProgress, {collectedWeightKg: '-15'}).valid, false);
  assert.equal(validatePickupConfirmation(VALID_COLLECTOR, inProgress, {collectedWeightKg: 'abc'}).valid, false);
  assert.equal(validatePickupConfirmation(VALID_COLLECTOR, inProgress, {collectedWeightKg: '999999'}).valid, false);
  assert.equal(
    validatePickupConfirmation(VALID_COLLECTOR, inProgress, {
      collectedWeightKg: '120',
      pickupLatitude: '24.86',
    }).valid,
    false
  );

  // Must start collection first
  assert.equal(
    validatePickupConfirmation(VALID_COLLECTOR, makeTask({status: 'collection_assigned'}), {
      collectedWeightKg: '120',
    }).valid,
    false
  );

  // Already confirmed
  assert.equal(
    validatePickupConfirmation(VALID_COLLECTOR, makeTask({status: 'in_progress', collectedAt: FAKE_TS}), {
      collectedWeightKg: '120',
    }).valid,
    false
  );

  // Valid confirmation
  const ok = validatePickupConfirmation(VALID_COLLECTOR, inProgress, {
    collectedWeightKg: '145.5',
    pickupNote: 'Loaded cleanly near corner bin.',
    vehicleLabel: 'KHI-TRK-12',
    pickupLatitude: '24.8607',
    pickupLongitude: '67.0011',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.value?.collectedWeightKg, 145.5);
  assert.equal(ok.value?.vehicleLabel, 'KHI-TRK-12');
  assert.equal(ok.value?.pickupLatitude, 24.8607);
});

test('validateStartTransit allows only collected tasks and blocks premature/duplicate transit', () => {
  assert.equal(validateStartTransit(VALID_COLLECTOR, makeTask({status: 'collection_assigned'})).valid, false);
  assert.equal(validateStartTransit(VALID_COLLECTOR, makeTask({status: 'in_progress'})).valid, false);
  assert.equal(validateStartTransit(VALID_COLLECTOR, makeTask({status: 'in_transit'})).valid, false);
  assert.equal(
    validateStartTransit(VALID_COLLECTOR, makeTask({status: 'collected', transitStartedAt: FAKE_TS})).valid,
    false
  );

  const ok = validateStartTransit(VALID_COLLECTOR, makeTask({status: 'collected'}), 'KHI-COMP-04');
  assert.equal(ok.valid, true);
  assert.equal(ok.vehicleLabel, 'KHI-COMP-04');
});

test('computeCollectorTaskMetrics aggregates real counts and collected kg accurately', () => {
  const m = computeCollectorTaskMetrics([
    makeTask({id: 'T1', status: 'collection_assigned'}),
    makeTask({id: 'T2', status: 'in_progress'}),
    makeTask({id: 'T3', status: 'collected', collectedWeightKg: 120}),
    makeTask({id: 'T4', status: 'in_transit', collectedWeightKg: 230.5}),
  ]);
  assert.equal(m.total, 4);
  assert.equal(m.assigned, 1);
  assert.equal(m.inProgress, 1);
  assert.equal(m.collected, 1);
  assert.equal(m.inTransit, 1);
  assert.equal(m.totalCollectedKg, 350.5);
});
