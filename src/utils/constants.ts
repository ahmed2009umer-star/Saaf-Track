import type {
  CollectionTaskStatus,
  FacilityType,
  PileSize,
  ProcessType,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserRole,
  WasteCategory,
} from '../types/saaftrack';

export const KARACHI_DISTRICTS = [
  'South',
  'East',
  'Central',
  'Korangi',
  'Malir',
  'West',
  'Keamari',
] as const;

export const REPORT_CATEGORIES: {value: ReportCategory; label: string}[] = [
  {value: 'organic_waste', label: 'Organic Waste'},
  {value: 'plastic_waste', label: 'Plastic Waste'},
  {value: 'paper_cardboard', label: 'Paper & Cardboard'},
  {value: 'construction_waste', label: 'Construction Waste'},
  {value: 'electronic_waste', label: 'Electronic Waste'},
  {value: 'mixed_waste', label: 'Mixed Waste'},
  {value: 'other', label: 'Other'},
];

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  organic_waste: 'Organic Waste',
  plastic_waste: 'Plastic Waste',
  paper_cardboard: 'Paper & Cardboard',
  construction_waste: 'Construction Waste',
  electronic_waste: 'Electronic Waste',
  mixed_waste: 'Mixed Waste',
  other: 'Other',
};

export const PILE_SIZE_OPTIONS: {value: PileSize; label: string}[] = [
  {value: 'small', label: 'Small (fits in 1–2 bags)'},
  {value: 'medium', label: 'Medium (wheelbarrow / corner pile)'},
  {value: 'large', label: 'Large (cart / truckload pile)'},
  {value: 'unknown', label: 'Unknown / Not sure'},
];

export const PILE_SIZE_LABELS: Record<PileSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  unknown: 'Unknown',
};

export const REPORT_STATUS_LIST: ReportStatus[] = [
  'submitted',
  'under_review',
  'verified',
  'rejected',
  'duplicate',
  'collection_assigned',
  'collected',
  'facility_received',
  'completed',
];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  verified: 'Verified',
  rejected: 'Rejected',
  duplicate: 'Duplicate',
  collection_assigned: 'Collection Assigned',
  collected: 'Collected',
  facility_received: 'Facility Received',
  completed: 'Completed',
};

export const REPORT_PRIORITY_OPTIONS: {value: ReportPriority; label: string}[] = [
  {value: 'low', label: 'Low'},
  {value: 'medium', label: 'Medium'},
  {value: 'high', label: 'High'},
];

export const REPORT_PRIORITY_LABELS: Record<ReportPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const TASK_STATUS_LIST: CollectionTaskStatus[] = [
  'collection_assigned',
  'in_progress',
  'collected',
  'in_transit',
  'facility_received',
  'completed',
  'cancelled',
];

export const TASK_STATUS_LABELS: Record<CollectionTaskStatus, string> = {
  collection_assigned: 'Collection Assigned',
  in_progress: 'In Progress',
  collected: 'Collected',
  in_transit: 'In Transit',
  facility_received: 'Facility Received',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const WASTE_CATEGORIES: WasteCategory[] = [
  'Organic',
  'Plastic',
  'Mixed Municipal',
  'Construction',
  'E-Waste',
  'Paper & Cardboard',
  'Hazardous',
];

export const FACILITY_TYPES: FacilityType[] = [
  'Transfer Station',
  'Sorting Center',
  'Recycling Facility',
  'Composting Plant',
  'Engineered Disposal Site',
];

export const PROCESS_TYPES: ProcessType[] = [
  'Sorting',
  'Recycling',
  'Composting',
  'Final Disposal',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  public_user: 'Public User',
  collector: 'Collector',
  facility_operator: 'Facility Operator',
};

export const OFFICIAL_COLOR_TOKENS = [
  {name: 'Deep Tech', hex: '#101D24', role: 'Sidebar, dark primary actions, contrast anchor'},
  {name: 'Neon Lime', hex: '#A6F56B', role: 'Active indicators, primary highlights, collected state'},
  {name: 'Electric Teal', hex: '#39D5CB', role: 'Charts, links, verified & active workflow states'},
  {name: 'Golden Accent', hex: '#F0B85B', role: 'Pending tasks, warnings, review states'},
  {name: 'Ice White', hex: '#EAF0F0', role: 'Subtle dark-surface text, soft structural tint'},
  {name: 'Main Background', hex: '#F4F7F6', role: 'Dashboard canvas surface'},
  {name: 'Card Background', hex: '#FFFFFF', role: 'Elevated content cards and tables'},
  {name: 'Main Text', hex: '#17242B', role: 'Primary charcoal headings and body text'},
  {name: 'Secondary Text', hex: '#68777D', role: 'Supporting metadata and muted labels'},
  {name: 'Border', hex: '#DDE6E5', role: '1px hairline structural card & table dividers'},
  {name: 'Error', hex: '#D9534F', role: 'Critical alerts, rejected and cancelled states'},
];

/* Schema limits mirrored directly from firebase-blueprint.json */
export const SCHEMA_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  maxId: 128,
  maxDisplayName: 120,
  minDescription: 10,
  maxDescription: 2000,
  maxArea: 120,
  minAddress: 3,
  maxAddress: 240,
  maxNote: 500,
  maxVehicleLabel: 64,
  maxWeightKg: 500000,
  maxCapacityKg: 10000000,
} as const;
