import {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Info,
  LocateFixed,
  MapPin,
  Play,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import type {
  CollectionTaskStatus,
  Facility,
  ReportPriority,
  UserRole,
} from '../../types/saaftrack';
import {
  computeCollectorTaskMetrics,
  filterTasksForCollector,
  type PickupConfirmationInput,
  validatePickupConfirmation,
  validateStartTransit,
} from '../../utils/collectorWorkflow';
import {
  PILE_SIZE_LABELS,
  REPORT_CATEGORY_LABELS,
  REPORT_PRIORITY_OPTIONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_LIST,
} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import type {Step5CollectionTask} from '../../utils/wasteWorkflow';
import {Button} from '../ui/Button';
import {Card, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {Input, SearchInput, Select, Textarea} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {ReportPriorityBadge, StatusBadge} from '../ui/StatusBadge';

interface CollectionTasksViewProps {
  userRole: UserRole;
  currentUserUid: string;
  currentEmailVerified: boolean;
  currentIsActive: boolean;
  tasks: Step5CollectionTask[];
  facilities: Facility[];
  loading: boolean;
  onStartCollection?: (taskId: string) => Promise<void>;
  onConfirmPickup?: (params: {taskId: string; input: PickupConfirmationInput}) => Promise<void>;
  onStartTransit?: (params: {taskId: string; vehicleLabel?: string}) => Promise<void>;
  onUpdateDispatch?: (params: {
    taskId: string;
    vehicleLabel?: string;
    targetFacilityId?: string;
  }) => Promise<void>;
}

export function CollectionTasksView({
  userRole,
  currentUserUid,
  currentEmailVerified,
  currentIsActive,
  tasks,
  facilities,
  loading,
  onStartCollection,
  onConfirmPickup,
  onStartTransit,
  onUpdateDispatch,
}: CollectionTasksViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CollectionTaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ReportPriority>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  /* Collector pickup & transit form state */
  const [collectedWeightKg, setCollectedWeightKg] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [vehicleLabel, setVehicleLabel] = useState('');
  const [pickupLat, setPickupLat] = useState('');
  const [pickupLng, setPickupLng] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  /* Admin dispatch metadata form state */
  const [adminVehicleLabel, setAdminVehicleLabel] = useState('');
  const [adminFacilityId, setAdminFacilityId] = useState('');

  /* Defense-in-depth: collectors only ever see tasks assigned to their UID */
  const scopedTasks = useMemo(
    () => (userRole === 'collector' ? filterTasksForCollector(tasks, currentUserUid) : tasks),
    [tasks, userRole, currentUserUid]
  );

  const selectedTask = useMemo(
    () => scopedTasks.find((t) => t.id === selectedTaskId) ?? null,
    [scopedTasks, selectedTaskId]
  );

  const facilityMap = useMemo(() => {
    const map = new Map<string, Facility>();
    for (const f of facilities) {
      map.set(f.id, f);
    }
    return map;
  }, [facilities]);

  const activeFacilities = useMemo(() => facilities.filter((f) => f.isActive), [facilities]);

  useEffect(() => {
    if (!selectedTask) return;
    setCollectedWeightKg('');
    setPickupNote('');
    setVehicleLabel(selectedTask.vehicleLabel ?? '');
    setPickupLat('');
    setPickupLng('');
    setGpsStatus(null);
    setActionError(null);
    setAdminVehicleLabel(selectedTask.vehicleLabel ?? '');
    setAdminFacilityId(selectedTask.targetFacilityId ?? '');
  }, [selectedTask?.id, selectedTask?.status]);

  const metrics = useMemo(() => computeCollectorTaskMetrics(scopedTasks), [scopedTasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      const catLabel = REPORT_CATEGORY_LABELS[t.wasteCategory] ?? t.wasteCategory;
      const facilityName = t.targetFacilityId
        ? facilityMap.get(t.targetFacilityId)?.name ?? t.targetFacilityId
        : '';
      return (
        t.id.toLowerCase().includes(q) ||
        t.reportId.toLowerCase().includes(q) ||
        t.district.toLowerCase().includes(q) ||
        t.area.toLowerCase().includes(q) ||
        t.locationDescription.toLowerCase().includes(q) ||
        t.assignedCollectorName.toLowerCase().includes(q) ||
        (t.vehicleLabel ?? '').toLowerCase().includes(q) ||
        facilityName.toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q)
      );
    });
  }, [scopedTasks, search, statusFilter, priorityFilter, facilityMap]);

  const hasFilters = search.trim() !== '' || statusFilter !== 'all' || priorityFilter !== 'all';

  const getFacilityLabel = (facilityId?: string) => {
    if (!facilityId) return 'Not assigned';
    const fac = facilityMap.get(facilityId);
    return fac ? `${fac.name} (${facilityId})` : facilityId;
  };

  const handleCaptureGps = () => {
    setGpsStatus(null);
    setActionError(null);
    if (!navigator.geolocation) {
      setGpsStatus('Browser geolocation is not available on this device.');
      return;
    }
    setGpsStatus('Capturing current GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPickupLat(position.coords.latitude.toFixed(6));
        setPickupLng(position.coords.longitude.toFixed(6));
        setGpsStatus('GPS coordinates attached from browser.');
      },
      (err) => {
        setGpsStatus(err.message || 'Unable to retrieve browser location.');
      },
      {enableHighAccuracy: true, timeout: 10000}
    );
  };

  const handleStartCollectionSubmit = async () => {
    if (!selectedTask || !onStartCollection) return;
    setActionError(null);
    setSubmitting(true);
    try {
      await onStartCollection(selectedTask.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to start collection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPickupSubmit = async () => {
    if (!selectedTask || !onConfirmPickup) return;
    setActionError(null);
    const input: PickupConfirmationInput = {
      collectedWeightKg,
      pickupNote,
      vehicleLabel,
      pickupLatitude: pickupLat,
      pickupLongitude: pickupLng,
    };
    const check = validatePickupConfirmation(
      {
        uid: currentUserUid,
        role: userRole,
        emailVerified: currentEmailVerified,
        isActive: currentIsActive,
      },
      selectedTask,
      input
    );
    if (!check.valid) {
      setActionError(check.error || 'Please check the pickup details.');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmPickup({taskId: selectedTask.id, input});
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to confirm pickup.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartTransitSubmit = async () => {
    if (!selectedTask || !onStartTransit) return;
    setActionError(null);
    const check = validateStartTransit(
      {
        uid: currentUserUid,
        role: userRole,
        emailVerified: currentEmailVerified,
        isActive: currentIsActive,
      },
      selectedTask,
      vehicleLabel
    );
    if (!check.valid) {
      setActionError(check.error || 'Unable to mark task in transit.');
      return;
    }
    setSubmitting(true);
    try {
      await onStartTransit({taskId: selectedTask.id, vehicleLabel: check.vehicleLabel});
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to mark task in transit.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminDispatchSave = async () => {
    if (!selectedTask || !onUpdateDispatch) return;
    setActionError(null);
    if (!adminVehicleLabel.trim() && !adminFacilityId.trim()) {
      setActionError('Enter a vehicle label or choose a target facility to update.');
      return;
    }
    setSubmitting(true);
    try {
      await onUpdateDispatch({
        taskId: selectedTask.id,
        vehicleLabel: adminVehicleLabel.trim() || undefined,
        targetFacilityId: adminFacilityId.trim() || undefined,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update dispatch metadata.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<Step5CollectionTask>[] = [
    {
      key: 'id',
      header: 'Task / Report ID',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">
            {row.id.slice(0, 14)}
          </div>
          <div className="font-mono text-[11px] text-[#68777D]">{row.reportId.slice(0, 12)}</div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Waste Category',
      render: (row) => (
        <div className="min-w-[150px]">
          <div className="font-medium text-[#17242B]">
            {REPORT_CATEGORY_LABELS[row.wasteCategory] ?? row.wasteCategory}
          </div>
          <div className="text-[12px] text-[#68777D] truncate max-w-[200px]">
            {row.locationDescription}
          </div>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'District / Area',
      render: (row) => (
        <div>
          <div className="text-[#17242B]">{row.area}</div>
          <div className="text-[12px] text-[#68777D]">District {row.district}</div>
        </div>
      ),
    },
    ...(userRole === 'admin'
      ? [
          {
            key: 'collector',
            header: 'Collector',
            render: (row: Step5CollectionTask) => (
              <span className="text-[13px] text-[#17242B] whitespace-nowrap">
                {row.assignedCollectorName}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'facility',
      header: 'Target Facility',
      render: (row) => (
        <span className="text-[12px] text-[#45565D] font-mono whitespace-nowrap">
          {row.targetFacilityId
            ? userRole === 'admin'
              ? facilityMap.get(row.targetFacilityId)?.name ?? row.targetFacilityId
              : row.targetFacilityId
            : '—'}
        </span>
      ),
    },
    {
      key: 'weight',
      header: 'Actual Weight',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-[#17242B] whitespace-nowrap tabular-nums">
          {typeof row.collectedWeightKg === 'number' && row.collectedWeightKg > 0
            ? `${row.collectedWeightKg.toLocaleString()} kg`
            : '—'}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <ReportPriorityBadge priority={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'createdAt',
      header: 'Assigned',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedTaskId(row.id);
          }}
        >
          {userRole === 'collector' &&
          (row.status === 'collection_assigned' ||
            row.status === 'in_progress' ||
            row.status === 'collected')
            ? 'Manage'
            : 'View'}
        </Button>
      ),
    },
  ];

  const isAssignedCollector =
    userRole === 'collector' &&
    Boolean(selectedTask) &&
    selectedTask?.assignedCollectorUid === currentUserUid;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Collection Tasks
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            {userRole === 'admin'
              ? 'Monitor assigned pickups, actual collected weights, and in-transit loads across Karachi'
              : 'Start assigned collections, record actual collected weight (kg), and mark loads in transit'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE6E5] bg-[#FFFFFF] px-2.5 py-1 text-[12px] font-medium text-[#45565D]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#158B84]" />
          {userRole === 'admin' ? 'Admin Monitoring' : 'Assigned to You'}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Assigned"
          value={String(metrics.assigned)}
          helperText="awaiting pickup start"
          accent="deep"
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="In Progress"
          value={String(metrics.inProgress)}
          helperText="collection started"
          accent="teal"
          icon={<Play className="h-4 w-4" />}
        />
        <MetricCard
          label="Collected"
          value={String(metrics.collected)}
          helperText={`${metrics.totalCollectedKg.toLocaleString()} kg confirmed`}
          accent="lime"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="In Transit"
          value={String(metrics.inTransit)}
          helperText="en route to facility"
          accent="golden"
          icon={<Truck className="h-4 w-4" />}
        />
      </div>

      <Card padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label htmlFor="tasks-search" className="block text-[12px] font-medium text-[#68777D] mb-1">
              Search tasks
            </label>
            <SearchInput
              id="tasks-search"
              value={search}
              onChange={setSearch}
              placeholder="Search task ID, report ID, category, district, area, vehicle, or facility..."
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | CollectionTaskStatus)}
              options={[
                {value: 'all', label: 'All statuses'},
                ...TASK_STATUS_LIST.map((s) => ({value: s, label: TASK_STATUS_LABELS[s]})),
              ]}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | ReportPriority)}
              options={[
                {value: 'all', label: 'All priorities'},
                ...REPORT_PRIORITY_OPTIONS.map((p) => ({value: p.value, label: p.label})),
              ]}
            />
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 pt-2.5 border-t border-[#EAF0F0] flex items-center justify-between text-[12px]">
            <span className="text-[#68777D]">
              Showing <strong className="text-[#17242B] tabular-nums">{filtered.length}</strong> of{' '}
              {scopedTasks.length} tasks
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setPriorityFilter('all');
              }}
              className="font-medium text-[#158B84] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        )}
      </Card>

      <Card padding="none">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Assigned collection tasks"
            columns={columns}
            rows={filtered}
            onRowClick={(row) => setSelectedTaskId(row.id)}
            emptyState={
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title={scopedTasks.length === 0 ? 'No collection tasks assigned' : 'No matching tasks'}
                description={
                  scopedTasks.length === 0
                    ? userRole === 'admin'
                      ? 'Verify a waste report under Incoming Reports, then assign an eligible collector.'
                      : 'Tasks assigned to your account by an administrator will appear here automatically.'
                    : 'Clear your filters to inspect other assigned tasks.'
                }
              />
            }
          />
        )}
      </Card>

      <div className="flex items-start gap-2 rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] px-3.5 py-2.5 text-[12px] text-[#68777D]">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#158B84]" />
        <span>
          Workflow: <strong>Collection Assigned → In Progress → Collected → In Transit</strong>.
          Actual collected weight (kg) must be entered during pickup confirmation; facility receipt
          confirmation happens in the next operational step.
        </span>
      </div>

      {/* Task Details & Step 6 Pickup / Transit Modal */}
      <Modal
        open={Boolean(selectedTask)}
        onClose={() => {
          if (!submitting) setSelectedTaskId(null);
        }}
        title={
          selectedTask
            ? `${REPORT_CATEGORY_LABELS[selectedTask.wasteCategory] ?? selectedTask.wasteCategory}`
            : 'Task Details'
        }
        subtitle={selectedTask ? `Task ID: ${selectedTask.id}` : undefined}
        size="lg"
        footer={
          <Button
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => setSelectedTaskId(null)}
          >
            Close
          </Button>
        }
      >
        {selectedTask && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedTask.status} />
                <span className="text-[#DDE6E5]" aria-hidden="true">
                  |
                </span>
                <span className="text-[12px] text-[#68777D]">Priority:</span>
                <ReportPriorityBadge priority={selectedTask.priority} />
              </div>
              <span className="font-mono text-[11.5px] text-[#68777D]">
                Assigned {formatTimestamp(selectedTask.createdAt)}
              </span>
            </div>

            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[11.5px] font-medium text-[#68777D]">Waste Description</div>
              <p className="text-[13.5px] text-[#17242B] leading-relaxed">
                {selectedTask.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 space-y-1.5 text-[12.5px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#17242B]">
                  <MapPin className="h-4 w-4 text-[#158B84]" />
                  <span>Pickup Location</span>
                </div>
                <div className="text-[#17242B] font-medium">
                  {selectedTask.area} · District {selectedTask.district}
                </div>
                <div className="text-[#68777D]">{selectedTask.locationDescription}</div>
                <div className="font-mono text-[11.5px] text-[#0E6B66]">
                  {selectedTask.latitude !== undefined && selectedTask.longitude !== undefined
                    ? `Report GPS: ${selectedTask.latitude}, ${selectedTask.longitude}`
                    : 'No report GPS attached'}
                </div>
              </div>

              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 space-y-1.5 text-[12.5px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#17242B]">
                  <User className="h-4 w-4 text-[#158B84]" />
                  <span>Assignment & Facility</span>
                </div>
                <div className="text-[#17242B] font-medium">
                  {selectedTask.assignedCollectorName}
                </div>
                <div className="font-mono text-[11px] text-[#68777D] break-all">
                  Report ID: {selectedTask.reportId}
                </div>
                <div className="flex items-center gap-1.5 text-[11.5px] text-[#45565D]">
                  <Building2 className="h-3.5 w-3.5 text-[#158B84] shrink-0" />
                  <span>
                    Target facility:{' '}
                    <strong className="text-[#17242B] font-mono">
                      {userRole === 'admin'
                        ? getFacilityLabel(selectedTask.targetFacilityId)
                        : selectedTask.targetFacilityId ?? 'Not assigned'}
                    </strong>
                  </span>
                </div>
                <div className="text-[11.5px] text-[#68777D]">
                  Estimated pile size (reference only):{' '}
                  <strong className="text-[#17242B]">
                    {selectedTask.estimatedSize
                      ? PILE_SIZE_LABELS[selectedTask.estimatedSize]
                      : 'Not specified'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Lifecycle Timestamps */}
            <div className="rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#17242B] mb-2">
                <Clock className="h-3.5 w-3.5 text-[#158B84]" />
                <span>Collection & Transit Timeline</span>
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                <div>
                  <dt className="text-[#68777D]">Assigned</dt>
                  <dd className="font-mono text-[#17242B] mt-0.5">
                    {formatTimestamp(selectedTask.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#68777D]">Started</dt>
                  <dd className="font-mono text-[#17242B] mt-0.5">
                    {selectedTask.collectionStartedAt
                      ? formatTimestamp(selectedTask.collectionStartedAt)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#68777D]">Collected</dt>
                  <dd className="font-mono text-[#17242B] mt-0.5">
                    {selectedTask.collectedAt ? formatTimestamp(selectedTask.collectedAt) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#68777D]">In Transit</dt>
                  <dd className="font-mono text-[#17242B] mt-0.5">
                    {selectedTask.transitStartedAt
                      ? formatTimestamp(selectedTask.transitStartedAt)
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Recorded Pickup Summary (visible once collected) */}
            {(selectedTask.status === 'collected' ||
              selectedTask.status === 'in_transit' ||
              selectedTask.status === 'facility_received' ||
              selectedTask.status === 'completed') && (
              <div className="rounded-lg border border-[#A6F56B] bg-[#EEFBE2]/60 p-3.5 space-y-1.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#285B0A] flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmed Pickup Record
                  </span>
                  <span className="font-mono text-[13px] font-semibold text-[#285B0A] tabular-nums">
                    {selectedTask.collectedWeightKg !== undefined
                      ? `${selectedTask.collectedWeightKg.toLocaleString()} kg`
                      : '—'}
                  </span>
                </div>
                {selectedTask.vehicleLabel && (
                  <div className="text-[#285B0A]">
                    Vehicle: <strong className="font-mono">{selectedTask.vehicleLabel}</strong>
                  </div>
                )}
                {selectedTask.pickupLatitude !== undefined &&
                  selectedTask.pickupLongitude !== undefined && (
                    <div className="font-mono text-[11.5px] text-[#285B0A]">
                      Pickup GPS: {selectedTask.pickupLatitude}, {selectedTask.pickupLongitude}
                    </div>
                  )}
                {selectedTask.pickupNote && (
                  <p className="text-[#285B0A] pt-1 border-t border-[#A6F56B]/70">
                    Note: {selectedTask.pickupNote}
                  </p>
                )}
                {selectedTask.facilityReceivedAt && (
                  <div className="pt-1 border-t border-[#A6F56B]/70 text-[#0D5F5B]">
                    Facility Received: <strong>{formatTimestamp(selectedTask.facilityReceivedAt)}</strong>
                    {typeof selectedTask.receivedWeightKg === 'number'
                      ? ` (${selectedTask.receivedWeightKg.toLocaleString()} kg verified)`
                      : ''}
                  </div>
                )}
              </div>
            )}

            {selectedTask.reviewNote && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] p-3.5 text-[12.5px] space-y-1">
                <div className="font-semibold text-[#17242B]">Administrator Note</div>
                <p className="text-[#45565D]">{selectedTask.reviewNote}</p>
              </div>
            )}

            {/* COLLECTOR ACTION 1: START COLLECTION */}
            {isAssignedCollector && selectedTask.status === 'collection_assigned' && (
              <div className="rounded-lg border border-[#39D5CB]/70 bg-[#E8FAF8] p-4 space-y-3">
                <div className="text-[13px] font-semibold text-[#0E6B66]">
                  Step 1 — Start Collection
                </div>
                <p className="text-[12.5px] text-[#0E6B66]">
                  Mark this task as <strong>In Progress</strong> once you begin pickup at{' '}
                  {selectedTask.area}, District {selectedTask.district}. This records the collection
                  start timestamp on both the task and the public report.
                </p>
                <div className="flex justify-end">
                  <Button
                    variant="lime"
                    size="sm"
                    disabled={submitting || !onStartCollection}
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                    onClick={() => void handleStartCollectionSubmit()}
                  >
                    {submitting ? 'Starting...' : 'Start Collection'}
                  </Button>
                </div>
              </div>
            )}

            {/* COLLECTOR ACTION 2: CONFIRM PICKUP */}
            {isAssignedCollector && selectedTask.status === 'in_progress' && (
              <div className="rounded-lg border border-[#39D5CB]/70 bg-[#FAFDFC] p-4 space-y-3.5">
                <div>
                  <div className="text-[13px] font-semibold text-[#17242B]">
                    Step 2 — Confirm Pickup & Record Actual Weight
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#68777D]">
                    Enter the actual measured weight collected in kilograms. Do not use the citizen
                    estimated pile size as actual weight.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Actual collected weight (kg) *"
                    type="number"
                    min="0.01"
                    max="500000"
                    step="0.01"
                    placeholder="e.g. 42.5"
                    value={collectedWeightKg}
                    onChange={(e) => setCollectedWeightKg(e.target.value)}
                    disabled={submitting}
                    required
                  />
                  <Input
                    label="Vehicle label (optional)"
                    placeholder="e.g. KHI-204 Compactor"
                    maxLength={64}
                    value={vehicleLabel}
                    onChange={(e) => setVehicleLabel(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <Textarea
                  label="Collection notes (optional)"
                  rows={2}
                  maxLength={500}
                  placeholder="Condition on arrival, access issues, sorting remarks..."
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  disabled={submitting}
                />

                <div className="rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[#17242B]">
                      Pickup GPS coordinates (optional)
                    </span>
                    <div className="flex items-center gap-2">
                      {(pickupLat || pickupLng) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={submitting}
                          onClick={() => {
                            setPickupLat('');
                            setPickupLng('');
                            setGpsStatus(null);
                          }}
                        >
                          Clear
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={submitting}
                        leftIcon={<LocateFixed className="h-3.5 w-3.5" />}
                        onClick={handleCaptureGps}
                      >
                        Use Browser GPS
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Latitude"
                      type="number"
                      step="0.000001"
                      placeholder="24.860700"
                      value={pickupLat}
                      onChange={(e) => setPickupLat(e.target.value)}
                      disabled={submitting}
                    />
                    <Input
                      label="Longitude"
                      type="number"
                      step="0.000001"
                      placeholder="67.001100"
                      value={pickupLng}
                      onChange={(e) => setPickupLng(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                  {gpsStatus && <p className="text-[11.5px] text-[#0E6B66]">{gpsStatus}</p>}
                </div>

                <div className="flex justify-end">
                  <Button
                    variant="lime"
                    size="sm"
                    disabled={submitting || !onConfirmPickup}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    onClick={() => void handleConfirmPickupSubmit()}
                  >
                    {submitting ? 'Confirming Pickup...' : 'Confirm Pickup'}
                  </Button>
                </div>
              </div>
            )}

            {/* COLLECTOR ACTION 3: MARK IN TRANSIT */}
            {isAssignedCollector && selectedTask.status === 'collected' && (
              <div className="rounded-lg border border-[#39D5CB]/70 bg-[#E8FAF8] p-4 space-y-3">
                <div>
                  <div className="text-[13px] font-semibold text-[#0E6B66]">
                    Step 3 — Mark In Transit
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#0E6B66]">
                    Confirm departure toward target facility:{' '}
                    <strong className="font-mono">
                      {selectedTask.targetFacilityId ?? 'Not yet assigned by admin'}
                    </strong>
                    . Facility assignment is read-only for collectors.
                  </p>
                </div>
                <Input
                  label="Vehicle label (optional)"
                  placeholder="e.g. KHI-204 Compactor"
                  maxLength={64}
                  value={vehicleLabel}
                  onChange={(e) => setVehicleLabel(e.target.value)}
                  disabled={submitting}
                />
                <div className="flex justify-end">
                  <Button
                    variant="lime"
                    size="sm"
                    disabled={submitting || !onStartTransit}
                    leftIcon={<Truck className="h-3.5 w-3.5" />}
                    onClick={() => void handleStartTransitSubmit()}
                  >
                    {submitting ? 'Updating...' : 'Mark In Transit'}
                  </Button>
                </div>
              </div>
            )}

            {isAssignedCollector && selectedTask.status === 'in_transit' && (
              <div className="flex items-start gap-2 rounded-lg border border-[#39D5CB]/70 bg-[#E8FAF8] px-3.5 py-2.5 text-[12.5px] text-[#0E6B66]">
                <Truck className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  This load is marked <strong>In Transit</strong>
                  {selectedTask.targetFacilityId
                    ? ` toward facility ${selectedTask.targetFacilityId}`
                    : ''}
                  . Facility receipt confirmation belongs to the next operational step.
                </span>
              </div>
            )}

            {/* ADMIN DISPATCH METADATA PANEL (Vehicle + Target Facility, read-only status/weight) */}
            {userRole === 'admin' && onUpdateDispatch && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4 space-y-3">
                <div>
                  <div className="text-[13px] font-semibold text-[#17242B]">
                    Admin Dispatch Metadata
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#68777D]">
                    Assign a target facility reference or vehicle label. Collectors cannot modify
                    assigned facility IDs.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Vehicle label"
                    placeholder="e.g. KHI-204 Compactor"
                    maxLength={64}
                    value={adminVehicleLabel}
                    onChange={(e) => setAdminVehicleLabel(e.target.value)}
                    disabled={submitting}
                  />
                  <Select
                    label="Target facility"
                    value={adminFacilityId}
                    onChange={(e) => setAdminFacilityId(e.target.value)}
                    disabled={submitting}
                    options={[
                      {value: '', label: 'Select active facility...'},
                      ...activeFacilities.map((f) => ({
                        value: f.id,
                        label: `${f.name} (${f.id})`,
                      })),
                    ]}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void handleAdminDispatchSave()}
                  >
                    {submitting ? 'Saving...' : 'Save Dispatch Details'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
