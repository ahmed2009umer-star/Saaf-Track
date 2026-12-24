import type {
  PileSize,
  PublicWasteReport,
  ReportCategory,
  ReportStatus,
  RoleRequest,
  UserProfile,
} from '../types/saaftrack';
import {
  KARACHI_DISTRICTS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  SCHEMA_LIMITS,
} from './constants';

const VALID_CATEGORIES = new Set<string>(REPORT_CATEGORIES.map((c) => c.value));
const VALID_DISTRICTS = new Set<string>(KARACHI_DISTRICTS);
const VALID_SIZES = new Set<string>(['small', 'medium', 'large', 'unknown']);

export interface PublicReportFormInput {
  category: string;
  description: string;
  district: string;
  area: string;
  locationDescription: string;
  latitude?: string;
  longitude?: string;
  estimatedSize?: string;
}

export interface ValidatedCoordinates {
  latitude?: number;
  longitude?: number;
}

/**
 * Parses and validates optional manual or browser GPS coordinates.
 * Rejects invalid numbers, out-of-range values, and half-entered lat/lng pairs.
 */
export function validateOptionalCoordinates(
  rawLat?: string,
  rawLng?: string
): {value: ValidatedCoordinates; error?: string} {
  const latStr = (rawLat ?? '').trim();
  const lngStr = (rawLng ?? '').trim();

  if (!latStr && !lngStr) {
    return {value: {}};
  }
  if (!latStr || !lngStr) {
    return {
      value: {},
      error: 'Provide both latitude and longitude, or leave both empty.',
    };
  }

  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return {
      value: {},
      error: 'Latitude must be a valid number between -90 and 90.',
    };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return {
      value: {},
      error: 'Longitude must be a valid number between -180 and 180.',
    };
  }

  return {
    value: {
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    },
  };
}

export function validatePublicWasteReport(input: PublicReportFormInput): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!VALID_CATEGORIES.has(input.category)) {
    errors.category = 'Select a valid waste category.';
  }

  const description = input.description.trim();
  const meaningfulChars = description.replace(/[\s\p{P}\p{S}]+/gu, '');
  if (description.length < SCHEMA_LIMITS.minDescription || meaningfulChars.length < 6) {
    errors.description = `Describe the waste issue clearly (at least ${SCHEMA_LIMITS.minDescription} characters).`;
  } else if (description.length > SCHEMA_LIMITS.maxDescription) {
    errors.description = `Description must be ${SCHEMA_LIMITS.maxDescription} characters or fewer.`;
  }

  const district = input.district.trim();
  if (!district || !VALID_DISTRICTS.has(district)) {
    errors.district = 'Select an approved Karachi district.';
  }

  const area = input.area.trim();
  if (!area) {
    errors.area = 'Enter an area or neighbourhood.';
  } else if (area.length > SCHEMA_LIMITS.maxArea) {
    errors.area = `Area must be ${SCHEMA_LIMITS.maxArea} characters or fewer.`;
  }

  const locationDescription = input.locationDescription.trim();
  if (locationDescription.length < SCHEMA_LIMITS.minAddress) {
    errors.locationDescription = 'Enter a detailed location description or nearby landmark.';
  } else if (locationDescription.length > SCHEMA_LIMITS.maxAddress) {
    errors.locationDescription = `Location description must be ${SCHEMA_LIMITS.maxAddress} characters or fewer.`;
  }

  const size = (input.estimatedSize ?? '').trim();
  if (size && !VALID_SIZES.has(size)) {
    errors.estimatedSize = 'Select a valid pile size option.';
  }

  const coordCheck = validateOptionalCoordinates(input.latitude, input.longitude);
  if (coordCheck.error) {
    errors.coordinates = coordCheck.error;
  }

  return errors;
}

export interface PublicReportMetrics {
  total: number;
  submitted: number;
  verified: number;
  completed: number;
}

export function computePublicReportMetrics(reports: PublicWasteReport[]): PublicReportMetrics {
  return {
    total: reports.length,
    submitted: reports.filter((r) => r.status === 'submitted').length,
    verified: reports.filter(
      (r) =>
        r.status === 'verified' ||
        r.status === 'collection_assigned' ||
        r.status === 'collected' ||
        r.status === 'completed'
    ).length,
    completed: reports.filter((r) => r.status === 'completed').length,
  };
}

export interface CountDatum {
  key: string;
  label: string;
  count: number;
}

export interface AdminIncomingReportMetrics {
  total: number;
  submitted: number;
  byCategory: CountDatum[];
  byDistrict: CountDatum[];
}

export function computeAdminIncomingReportMetrics(
  reports: PublicWasteReport[]
): AdminIncomingReportMetrics {
  const categoryCounts = new Map<ReportCategory, number>();
  const districtCounts = new Map<string, number>();

  for (const r of reports) {
    categoryCounts.set(r.category, (categoryCounts.get(r.category) ?? 0) + 1);
    districtCounts.set(r.district, (districtCounts.get(r.district) ?? 0) + 1);
  }

  const byCategory: CountDatum[] = REPORT_CATEGORIES.map((c) => ({
    key: c.value,
    label: c.label,
    count: categoryCounts.get(c.value) ?? 0,
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const byDistrict: CountDatum[] = Array.from(districtCounts.entries())
    .map(([district, count]) => ({
      key: district,
      label: district,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    total: reports.length,
    submitted: reports.filter((r) => r.status === 'submitted').length,
    byCategory,
    byDistrict,
  };
}

export interface ReportFilterOptions {
  search: string;
  category: 'all' | ReportCategory;
  district: 'all' | string;
  status: 'all' | ReportStatus;
}

export function filterPublicReports(
  reports: PublicWasteReport[],
  filters: ReportFilterOptions,
  usersByUid?: Map<string, UserProfile>
): PublicWasteReport[] {
  const q = filters.search.trim().toLowerCase();
  return reports.filter((r) => {
    if (filters.category !== 'all' && r.category !== filters.category) return false;
    if (filters.district !== 'all' && r.district !== filters.district) return false;
    if (filters.status !== 'all' && r.status !== filters.status) return false;
    if (!q) return true;

    const reporter = usersByUid?.get(r.reporterUid);
    const categoryLabel = REPORT_CATEGORY_LABELS[r.category] ?? r.category;
    const statusLabel = REPORT_STATUS_LABELS[r.status] ?? r.status;

    return (
      r.id.toLowerCase().includes(q) ||
      categoryLabel.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.district.toLowerCase().includes(q) ||
      r.area.toLowerCase().includes(q) ||
      r.locationDescription.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      statusLabel.toLowerCase().includes(q) ||
      r.reporterUid.toLowerCase().includes(q) ||
      (reporter?.displayName.toLowerCase().includes(q) ?? false) ||
      (reporter?.email.toLowerCase().includes(q) ?? false)
    );
  });
}

export interface PublicActivityItem {
  id: string;
  kind: 'report' | 'role_request';
  title: string;
  detail: string;
  status: string;
  timestampMs: number;
  createdAt?: PublicWasteReport['createdAt'];
}

/**
 * Builds a real-data activity timeline solely from the signed-in user's own
 * Firestore waste reports and role requests (without weakening admin-only activityLogs rules).
 */
export function buildPublicActivityFeed(
  reports: PublicWasteReport[],
  roleRequests: RoleRequest[]
): PublicActivityItem[] {
  const items: PublicActivityItem[] = [];

  for (const r of reports) {
    const effectiveTs = r.updatedAt ?? r.createdAt;
    items.push({
      id: `report-${r.id}`,
      kind: 'report',
      title: `Reported ${REPORT_CATEGORY_LABELS[r.category] ?? r.category}`,
      detail: `${r.area}, District ${r.district} · ID ${r.id}${r.assignedTaskId ? ` · Task ${r.assignedTaskId}` : ''}`,
      status: r.status,
      timestampMs: effectiveTs?.toMillis?.() ?? 0,
      createdAt: effectiveTs,
    });
  }

  for (const req of roleRequests) {
    items.push({
      id: `request-${req.id}`,
      kind: 'role_request',
      title: `Access request for ${req.requestedRole.replace('_', ' ')}`,
      detail: `${req.applicantDetails.organization} · District ${req.applicantDetails.district}`,
      status: req.status,
      timestampMs: req.createdAt?.toMillis?.() ?? 0,
      createdAt: req.createdAt,
    });
  }

  return items.sort((a, b) => b.timestampMs - a.timestampMs);
}

export function normalizePileSize(raw?: string): PileSize | undefined {
  const trimmed = (raw ?? '').trim();
  if (trimmed === 'small' || trimmed === 'medium' || trimmed === 'large' || trimmed === 'unknown') {
    return trimmed;
  }
  return undefined;
}
