import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdminIncomingReportMetrics,
  computePublicReportMetrics,
  filterPublicReports,
  validateOptionalCoordinates,
  validatePublicWasteReport,
} from './wasteReporting';
import type {PublicWasteReport, UserProfile} from '../types/saaftrack';

function makeReport(overrides: Partial<PublicWasteReport> = {}): PublicWasteReport {
  return {
    id: 'auto-id-1',
    reporterUid: 'user-1',
    category: 'plastic_waste',
    description: 'Accumulated plastic bottles and packaging near the park entrance.',
    district: 'East',
    area: 'Gulshan-e-Iqbal Block 7',
    locationDescription: 'Service lane beside corner grocery shop',
    status: 'submitted',
    ...overrides,
  };
}

test('validateOptionalCoordinates accepts empty pair, rejects partial or out-of-range values', () => {
  assert.deepEqual(validateOptionalCoordinates('', '').value, {});
  assert.equal(validateOptionalCoordinates('', '').error, undefined);

  assert.ok(validateOptionalCoordinates('24.86', '').error);
  assert.ok(validateOptionalCoordinates('', '67.01').error);
  assert.ok(validateOptionalCoordinates('95', '67.01').error);
  assert.ok(validateOptionalCoordinates('24.86', '190').error);
  assert.ok(validateOptionalCoordinates('abc', '67.01').error);

  const ok = validateOptionalCoordinates('24.8607123', '67.0011234');
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.value, {latitude: 24.860712, longitude: 67.001123});
});

test('validatePublicWasteReport checks required fields, meaningful description, and optional fields', () => {
  const invalid = validatePublicWasteReport({
    category: 'invalid_cat',
    description: '   !!! ???  ',
    district: '',
    area: '',
    locationDescription: 'a',
    estimatedSize: 'huge',
    latitude: '120',
    longitude: '67',
  });
  assert.ok(invalid.category);
  assert.ok(invalid.description);
  assert.ok(invalid.district);
  assert.ok(invalid.area);
  assert.ok(invalid.locationDescription);
  assert.ok(invalid.estimatedSize);
  assert.ok(invalid.coordinates);

  const validManual = validatePublicWasteReport({
    category: 'organic_waste',
    description: 'Vegetable market waste overflowing beside the drainage culvert.',
    district: 'South',
    area: 'Saddar',
    locationDescription: 'Opposite Empress Market east gate',
    estimatedSize: '',
    latitude: '',
    longitude: '',
  });
  assert.equal(Object.keys(validManual).length, 0);
});

test('validatePublicWasteReport rejects unapproved districts outside KARACHI_DISTRICTS', () => {
  const unapproved = validatePublicWasteReport({
    category: 'mixed_waste',
    description: 'Large pile of mixed waste blocking the side street.',
    district: 'UnknownDistrict',
    area: 'Test Area',
    locationDescription: 'Near main intersection',
  });
  assert.ok(unapproved.district);

  const otherCity = validatePublicWasteReport({
    category: 'mixed_waste',
    description: 'Large pile of mixed waste blocking the side street.',
    district: 'Lahore',
    area: 'Gulberg',
    locationDescription: 'Near main road',
  });
  assert.ok(otherCity.district);
});

test('computePublicReportMetrics and computeAdminIncomingReportMetrics return zeros when empty', () => {
  assert.deepEqual(computePublicReportMetrics([]), {
    total: 0,
    submitted: 0,
    verified: 0,
    completed: 0,
  });

  const adminEmpty = computeAdminIncomingReportMetrics([]);
  assert.equal(adminEmpty.total, 0);
  assert.equal(adminEmpty.submitted, 0);
  assert.equal(adminEmpty.byDistrict.length, 0);
  assert.ok(adminEmpty.byCategory.every((c) => c.count === 0));
});

test('computePublicReportMetrics and computeAdminIncomingReportMetrics aggregate real reports accurately', () => {
  const reports: PublicWasteReport[] = [
    makeReport({id: 'r1', category: 'organic_waste', district: 'South', status: 'submitted'}),
    makeReport({id: 'r2', category: 'organic_waste', district: 'South', status: 'verified'}),
    makeReport({id: 'r3', category: 'plastic_waste', district: 'East', status: 'completed'}),
    makeReport({id: 'r4', category: 'mixed_waste', district: 'Korangi', status: 'rejected'}),
  ];

  assert.deepEqual(computePublicReportMetrics(reports), {
    total: 4,
    submitted: 1,
    verified: 2,
    completed: 1,
  });

  const admin = computeAdminIncomingReportMetrics(reports);
  assert.equal(admin.total, 4);
  assert.equal(admin.submitted, 1);
  assert.equal(admin.byCategory.find((c) => c.key === 'organic_waste')?.count, 2);
  assert.equal(admin.byCategory.find((c) => c.key === 'plastic_waste')?.count, 1);
  assert.equal(admin.byDistrict.find((d) => d.key === 'South')?.count, 2);
  assert.equal(admin.byDistrict.find((d) => d.key === 'Korangi')?.count, 1);
});

test('filterPublicReports filters by category, district, status, and reporter metadata search', () => {
  const reports: PublicWasteReport[] = [
    makeReport({id: 'abc123', reporterUid: 'u1', category: 'organic_waste', district: 'South', area: 'Clifton', status: 'submitted'}),
    makeReport({id: 'xyz789', reporterUid: 'u2', category: 'electronic_waste', district: 'Malir', area: 'Model Colony', status: 'verified'}),
  ];
  const users = new Map<string, UserProfile>([
    [
      'u2',
      {
        uid: 'u2',
        displayName: 'Sara Khan',
        email: 'sara@example.com',
        role: 'public_user',
        isActive: true,
      },
    ],
  ]);

  assert.equal(
    filterPublicReports(reports, {search: 'sara@example.com', category: 'all', district: 'all', status: 'all'}, users).length,
    1
  );
  assert.equal(
    filterPublicReports(reports, {search: '', category: 'organic_waste', district: 'South', status: 'submitted'}, users)[0].id,
    'abc123'
  );
  assert.equal(
    filterPublicReports(reports, {search: '', category: 'plastic_waste', district: 'all', status: 'all'}, users).length,
    0
  );
});
