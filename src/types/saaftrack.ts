import type {Timestamp} from 'firebase/firestore';

export type UserRole = 'admin' | 'public_user' | 'collector' | 'facility_operator';
export type PortalId = 'public' | 'admin' | 'collector' | 'facility';
export type RequestableRole = 'collector' | 'facility_operator';
export type RoleRequestStatus = 'pending' | 'approved' | 'rejected';

export type NavSectionId =
  | 'overview'
  | 'report_garbage'
  | 'reports'
  | 'my_activity'
  | 'tasks'
  | 'transportation'
  | 'stations'
  | 'facility_receipts'
  | 'recycling'
  | 'disposal'
  | 'analytics'
  | 'teams'
  | 'settings';

export type ReportCategory =
  | 'organic_waste'
  | 'plastic_waste'
  | 'paper_cardboard'
  | 'construction_waste'
  | 'electronic_waste'
  | 'mixed_waste'
  | 'other';

export type PileSize = 'small' | 'medium' | 'large' | 'unknown';

export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'duplicate'
  | 'collection_assigned'
  | 'collected'
  | 'facility_received'
  | 'completed';

export type ReportPriority = 'low' | 'medium' | 'high';

export type CollectionTaskStatus =
  | 'collection_assigned'
  | 'in_progress'
  | 'collected'
  | 'in_transit'
  | 'facility_received'
  | 'completed'
  | 'cancelled';

export interface PublicWasteReport {
  id: string;
  reporterUid: string;
  category: ReportCategory;
  description: string;
  district: string;
  area: string;
  locationDescription: string;
  latitude?: number;
  longitude?: number;
  estimatedSize?: PileSize;
  status: ReportStatus;
  priority?: ReportPriority;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  assignedTaskId?: string;
  assignedCollectorUid?: string;
  assignedAt?: Timestamp;
  collectionStartedAt?: Timestamp;
  collectedAt?: Timestamp;
  facilityReceivedAt?: Timestamp;
  completedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** @deprecated Legacy pre-Step-4 uppercase lifecycle status union. */
export type LifecycleStatus =
  | 'Pending'
  | 'Verified'
  | 'Assigned'
  | 'In Progress'
  | 'Collected'
  | 'Received'
  | 'Processed'
  | 'Rejected'
  | 'Cancelled';

/** @deprecated Legacy uppercase task status union. Use CollectionTaskStatus for Step 5+. */
export type TaskStatus = 'Assigned' | 'In Progress' | 'Collected' | 'Cancelled';
export type ReceiptStatus = 'Pending' | 'Received' | 'Rejected';
export type ProcessingStatus = 'In Progress' | 'Processed' | 'Rejected';

export type WasteCategory =
  | 'Organic'
  | 'Plastic'
  | 'Mixed Municipal'
  | 'Construction'
  | 'E-Waste'
  | 'Paper & Cardboard'
  | 'Hazardous';

export type FacilityType =
  | 'Transfer Station'
  | 'Sorting Center'
  | 'Recycling Facility'
  | 'Composting Plant'
  | 'Engineered Disposal Site';

export type ProcessType = 'Sorting' | 'Recycling' | 'Composting' | 'Final Disposal';
export type PriorityLevel = 'High' | 'Medium' | 'Low';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedFacilityId?: string;
  district?: string;
  zone?: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WasteReport {
  id: string;
  reporterId: string;
  reporterName: string;
  category: WasteCategory;
  description: string;
  district: string;
  area: string;
  addressDescription: string;
  gpsLat?: number;
  gpsLng?: number;
  estimatedWeightKg: number;
  status: LifecycleStatus;
  priority: PriorityLevel;
  assignedTaskId?: string;
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CollectionTask {
  id: string;
  reportId: string;
  assignedCollectorId: string;
  assignedCollectorName: string;
  targetFacilityId?: string;
  vehicleLabel: string;
  district: string;
  area: string;
  addressDescription: string;
  category: WasteCategory;
  estimatedWeightKg: number;
  collectedWeightKg?: number;
  pickupNote?: string;
  status: TaskStatus;
  createdBy: string;
  collectedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  district: string;
  area: string;
  addressDescription: string;
  capacityKg: number;
  operatorUserId?: string;
  operatorName?: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FacilityReceipt {
  id: string;
  taskId: string;
  reportId?: string;
  facilityId: string;
  facilityName: string;
  operatorUid?: string;
  operatorId?: string;
  operatorName?: string;
  category: WasteCategory | ReportCategory;
  collectedWeightKg: number;
  receivedWeightKg?: number;
  weightDifferenceKg?: number;
  receiptNote?: string;
  status: ReceiptStatus;
  receivedAt?: Timestamp;
  createdBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProcessingRecord {
  id: string;
  receiptId?: string;
  taskId?: string;
  reportId?: string;
  facilityId: string;
  facilityName: string;
  operatorUid?: string;
  operatorId: string;
  processType: ProcessType;
  category: WasteCategory | ReportCategory;
  inputWeightKg: number;
  processedWeightKg: number;
  recycledWeightKg: number;
  compostedWeightKg: number;
  disposedWeightKg: number;
  processingNotes?: string;
  notes?: string;
  status: ProcessingStatus;
  completedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: UserRole;
  action: string;
  targetCollection:
    | 'users'
    | 'roleRequests'
    | 'wasteReports'
    | 'collectionTasks'
    | 'facilities'
    | 'facilityReceipts'
    | 'processingRecords';
  targetId: string;
  targetUid?: string;
  summary: string;
  metadata?: string;
  createdAt?: Timestamp;
}

export interface ApplicantDetails {
  fullName: string;
  email: string;
  phone: string;
  district: string;
  organization: string;
  experience: string;
  preferredFacilityId?: string;
  notes?: string;
}

export interface RoleRequest {
  id: string;
  applicantUid: string;
  requestedRole: RequestableRole;
  applicantDetails: ApplicantDetails;
  status: RoleRequestStatus;
  reviewNote?: string;
  assignedFacilityId?: string;
  createdAt?: Timestamp;
  reviewedAt?: Timestamp;
  reviewedBy?: string;
}
