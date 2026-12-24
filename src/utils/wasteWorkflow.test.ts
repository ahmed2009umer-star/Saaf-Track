import test from 'node:test';
import assert from 'node:assert/strict';
import type {Timestamp} from 'firebase/firestore';
import type {PublicWasteReport, ReportStatus, UserProfile} from '../types/saaftrack';
import {
  buildCollectionTaskId,
  buildTaskDataFromReport,
  canPerformAdminAction,
  canTransitionReportStatus,
  computeWorkflowCounts,
  filterAdminReports,
  getEligibleCollectors,
  isCollectorEligible,
  validateCollectionTaskAssignment,
  validateReviewTransition,
  validateTriageUpdate,
} from './wasteWorkflow';

const FAKE_TS = {toMillis: () => 1700000000000, toDate: () => new Date(1700000000000)} as unknown as Timestamp;

function makeReport(overrides: Partial<PublicWasteReport> = {}): PublicWasteReport {
  return {
    id: 'RPT123ABC',
    reporterUid: 'pub-user-1',
    category: 'plastic_waste',
    description: 'Plastic bottles and packaging piled near main market corner.',
    district: 'South',
    area: 'Clifton Block 4',
    locationDescription: 'Beside bus stop opposite pharmacy',
    estimatedSize: 'medium',
    status: 'submitted',
    createdAt: FAKE_TS,
    updatedAt: FAKE_TS,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'col-1',
    displayName: 'Tariq Mahmood',
    email: 'tariq@example.com',
    role: 'collector',
    isActive: true,
    createdAt: FAKE_TS,
    updatedAt: FAKE_TS,
    ...overrides,
  };
}

const VALID_ADMIN = {role: 'admin' as const, emailVerified: true, isActive: true};

test('status transition state machine allows only required Step 5 transitions', () => {
  const allowedPairs: [ReportStatus, ReportStatus][] = [
    ['submitted', 'under_review'],
    ['under_review', 'verified'],
    ['under_review', 'rejected'],
    ['under_review', 'duplicate'],
    ['verified', 'collection_assigned'],
  ];

  const allStatuses: ReportStatus[] = [
    'submitted',
    'under_review',
    'verified',
    'rejected',
    'duplicate',
    'collection_assigned',
    'collected',
    'completed',
  ];

  for (const from of allStatuses) {
    for (const to of allStatuses) {
      const expected = allowedPairs.some(([a, b]) => a === from && b === to);
      assert.equal(
        canTransitionReportStatus(from, to),
        expected,
        `Transition ${from} -> ${to} should be ${expected}`
      );
    }
  }
});

test('validateReviewTransition requires review notes for rejected and duplicate decisions', () => {
  const rejectNoNote = validateReviewTransition({
    currentStatus: 'under_review',
    nextStatus: 'rejected',
    reviewNote: '  ',
    actor: VALID_ADMIN,
  });
  assert.equal(rejectNoNote.valid, false);
  assert.match(rejectNoNote.error ?? '', /review note/i);

  const dupShortNote = validateReviewTransition({
    currentStatus: 'under_review',
    nextStatus: 'duplicate',
    reviewNote: 'no',
    actor: VALID_ADMIN,
  });
  assert.equal(dupShortNote.valid, false);

  const validReject = validateReviewTransition({
    currentStatus: 'under_review',
    nextStatus: 'rejected',
    reviewNote: 'Location outside municipal service boundary.',
    priority: 'low',
    actor: VALID_ADMIN,
  });
  assert.equal(validReject.valid, true);
  assert.equal(validReject.priority, 'low');

  const validDup = validateReviewTransition({
    currentStatus: 'under_review',
    nextStatus: 'duplicate',
    reviewNote: 'Duplicate of report RPT000XYZ.',
    actor: VALID_ADMIN,
  });
  assert.equal(validDup.valid, true);
});

test('validateReviewTransition blocks unauthorized, unverified, and inactive admins', () => {
  assert.equal(
    canPerformAdminAction({role: 'public_user', emailVerified: true, isActive: true}).allowed,
    false
  );
  assert.equal(
    canPerformAdminAction({role: 'collector', emailVerified: true, isActive: true}).allowed,
    false
  );
  assert.equal(
    canPerformAdminAction({role: 'facility_operator', emailVerified: true, isActive: true}).allowed,
    false
  );
  assert.equal(
    canPerformAdminAction({role: 'admin', emailVerified: false, isActive: true}).allowed,
    false
  );
  assert.equal(
    canPerformAdminAction({role: 'admin', emailVerified: true, isActive: false}).allowed,
    false
  );

  const unverifiedAttempt = validateReviewTransition({
    currentStatus: 'submitted',
    nextStatus: 'under_review',
    actor: {role: 'admin', emailVerified: false, isActive: true},
  });
  assert.equal(unverifiedAttempt.valid, false);

  const publicAttempt = validateReviewTransition({
    currentStatus: 'submitted',
    nextStatus: 'under_review',
    actor: {role: 'public_user', emailVerified: true, isActive: true},
  });
  assert.equal(publicAttempt.valid, false);
});

test('validateTriageUpdate rejects invalid priority and closed statuses', () => {
  assert.equal(
    validateTriageUpdate({
      currentStatus: 'under_review',
      priority: 'High',
      actor: VALID_ADMIN,
    }).valid,
    false
  );
  assert.equal(
    validateTriageUpdate({
      currentStatus: 'rejected',
      priority: 'high',
      actor: VALID_ADMIN,
    }).valid,
    false
  );
  assert.equal(
    validateTriageUpdate({
      currentStatus: 'collection_assigned',
      reviewNote: 'Should fail',
      actor: VALID_ADMIN,
    }).valid,
    false
  );
  const valid = validateTriageUpdate({
    currentStatus: 'verified',
    priority: 'high',
    reviewNote: 'Blocks main pedestrian walkway.',
    actor: VALID_ADMIN,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.priority, 'high');
});

test('collector eligibility filtering keeps only active, registered collectors with task counts', () => {
  const users: UserProfile[] = [
    makeUser({uid: 'c1', displayName: 'Zain', email: 'zain@example.com'}),
    makeUser({uid: 'c2', displayName: 'Ali', email: 'ali@example.com'}),
    makeUser({uid: 'c3', displayName: 'Inactive', isActive: false}),
    makeUser({uid: 'c4', displayName: 'Incomplete', createdAt: undefined}),
    makeUser({uid: 'u1', displayName: 'Citizen', role: 'public_user'}),
    makeUser({uid: 'a1', displayName: 'Admin', role: 'admin'}),
    makeUser({uid: 'f1', displayName: 'Operator', role: 'facility_operator'}),
  ];

  assert.equal(isCollectorEligible(users[0]), true);
  assert.equal(isCollectorEligible(users[2]), false);
  assert.equal(isCollectorEligible(users[3]), false);
  assert.equal(isCollectorEligible(users[4]), false);

  const eligible = getEligibleCollectors(users, [
    {assignedCollectorUid: 'c1', status: 'collection_assigned'},
    {assignedCollectorUid: 'c1', status: 'in_progress'},
    {assignedCollectorUid: 'c2', status: 'cancelled'},
  ]);

  assert.equal(eligible.length, 2);
  assert.equal(eligible[0].user.uid, 'c2');
  assert.equal(eligible[0].assignedTaskCount, 0);
  assert.equal(eligible[1].user.uid, 'c1');
  assert.equal(eligible[1].assignedTaskCount, 2);
});

test('validateCollectionTaskAssignment prevents non-verified, duplicate, and unauthorized assignments', () => {
  const collector = makeUser({uid: 'c1'});
  const verified = makeReport({id: 'REP1', status: 'verified', priority: 'high'});

  // Non-verified rejected
  for (const status of ['submitted', 'under_review', 'rejected', 'duplicate', 'collection_assigned', 'collected', 'completed'] as ReportStatus[]) {
    const res = validateCollectionTaskAssignment({
      report: makeReport({id: 'REP1', status}),
      collector,
      existingTasks: [],
      priority: 'medium',
      actor: VALID_ADMIN,
    });
    assert.equal(res.valid, false, `Status ${status} must not be assignable`);
  }

  // Already assignedTaskId on report rejected
  assert.equal(
    validateCollectionTaskAssignment({
      report: makeReport({id: 'REP1', status: 'verified', assignedTaskId: 'TSK_REP1'}),
      collector,
      existingTasks: [],
      priority: 'high',
      actor: VALID_ADMIN,
    }).valid,
    false
  );

  // Duplicate in collectionTasks rejected
  assert.equal(
    validateCollectionTaskAssignment({
      report: verified,
      collector,
      existingTasks: [{id: 'TSK_REP1', reportId: 'REP1'}],
      priority: 'high',
      actor: VALID_ADMIN,
    }).valid,
    false
  );

  // Inactive collector rejected
  assert.equal(
    validateCollectionTaskAssignment({
      report: verified,
      collector: makeUser({uid: 'c2', isActive: false}),
      existingTasks: [],
      priority: 'high',
      actor: VALID_ADMIN,
    }).valid,
    false
  );

  // Unauthorized actor rejected
  assert.equal(
    validateCollectionTaskAssignment({
      report: verified,
      collector,
      existingTasks: [],
      priority: 'high',
      actor: {role: 'collector', emailVerified: true, isActive: true},
    }).valid,
    false
  );

  // Valid assignment builds canonical Step 5 task payload
  const ok = validateCollectionTaskAssignment({
    report: verified,
    collector,
    existingTasks: [],
    priority: 'high',
    reviewNote: 'Dispatch compactor early morning.',
    actor: VALID_ADMIN,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.taskId, buildCollectionTaskId('REP1'));

  const taskData = buildTaskDataFromReport({
    taskId: ok.taskId!,
    report: verified,
    collector,
    assignedByUid: 'admin-1',
    priority: ok.priority!,
    reviewNote: ok.cleanNote,
  });
  assert.equal(taskData.id, 'TSK_REP1');
  assert.equal(taskData.reportId, 'REP1');
  assert.equal(taskData.assignedCollectorUid, 'c1');
  assert.equal(taskData.assignedBy, 'admin-1');
  assert.equal(taskData.wasteCategory, 'plastic_waste');
  assert.equal(taskData.priority, 'high');
  assert.equal(taskData.status, 'collection_assigned');
  assert.equal(taskData.locationDescription, verified.locationDescription);
});

test('filterAdminReports and computeWorkflowCounts filter accurately', () => {
  const reports = [
    makeReport({id: 'R1', status: 'submitted', district: 'South', area: 'Saddar', priority: undefined}),
    makeReport({id: 'R2', status: 'under_review', district: 'East', area: 'Gulshan', priority: 'high', category: 'organic_waste'}),
    makeReport({id: 'R3', status: 'verified', district: 'East', area: 'PECHS', priority: 'medium'}),
    makeReport({id: 'R4', status: 'collection_assigned', district: 'Korangi', area: 'Sector 15', priority: 'low', assignedTaskId: 'TSK_R4'}),
  ];
  const counts = computeWorkflowCounts(reports);
  assert.equal(counts.total, 4);
  assert.equal(counts.submitted, 1);
  assert.equal(counts.underReview, 1);
  assert.equal(counts.verified, 1);
  assert.equal(counts.collectionAssigned, 1);

  assert.equal(
    filterAdminReports(reports, {
      search: 'gulshan',
      category: 'all',
      district: 'all',
      status: 'all',
      priority: 'all',
    }).length,
    1
  );
  assert.equal(
    filterAdminReports(reports, {
      search: '',
      category: 'all',
      district: 'all',
      status: 'all',
      priority: 'unassigned',
    })[0].id,
    'R1'
  );
  assert.equal(
    filterAdminReports(reports, {
      search: 'TSK_R4',
      category: 'all',
      district: 'all',
      status: 'all',
      priority: 'all',
    })[0].id,
    'R4'
  );
});
