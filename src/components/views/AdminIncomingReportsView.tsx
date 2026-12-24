import {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileSearch,
  FileWarning,
  MapPin,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import type {
  PublicWasteReport,
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserProfile,
} from '../../types/saaftrack';
import {
  KARACHI_DISTRICTS,
  PILE_SIZE_LABELS,
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
  REPORT_PRIORITY_OPTIONS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_LIST,
} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {
  computeWorkflowCounts,
  filterAdminReports,
  getEligibleCollectors,
  type Step5CollectionTask,
} from '../../utils/wasteWorkflow';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {SearchInput, Select, Textarea} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {ReportPriorityBadge, StatusBadge} from '../ui/StatusBadge';

interface AdminIncomingReportsViewProps {
  reports: PublicWasteReport[];
  users: UserProfile[];
  tasks: Step5CollectionTask[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSaveTriage: (params: {
    reportId: string;
    priority?: ReportPriority;
    reviewNote?: string;
  }) => Promise<void>;
  onTransitionStatus: (params: {
    reportId: string;
    nextStatus: 'under_review' | 'verified' | 'rejected' | 'duplicate';
    priority?: ReportPriority;
    reviewNote?: string;
  }) => Promise<void>;
  onAssignCollector: (params: {
    reportId: string;
    collectorUid: string;
    priority: ReportPriority;
    reviewNote?: string;
  }) => Promise<void>;
}

const WORKFLOW_STEPS: ReportStatus[] = [
  'submitted',
  'under_review',
  'verified',
  'collection_assigned',
  'collected',
  'facility_received',
  'completed',
];

export function AdminIncomingReportsView({
  reports,
  users,
  tasks,
  loading,
  error,
  onRetry,
  onSaveTriage,
  onTransitionStatus,
  onAssignCollector,
}: AdminIncomingReportsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReportCategory>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'unassigned' | ReportPriority>('all');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const [reviewNote, setReviewNote] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<'' | ReportPriority>('');
  const [selectedCollectorUid, setSelectedCollectorUid] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const usersByUid = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const counts = useMemo(() => computeWorkflowCounts(reports), [reports]);
  const eligibleCollectors = useMemo(
    () => getEligibleCollectors(users, tasks),
    [users, tasks]
  );

  const selectedReport = useMemo(
    () => (selectedReportId ? reports.find((r) => r.id === selectedReportId) ?? null : null),
    [reports, selectedReportId]
  );

  useEffect(() => {
    if (selectedReport) {
      setReviewNote(selectedReport.reviewNote ?? '');
      setPriorityDraft(selectedReport.priority ?? '');
      setSelectedCollectorUid(
        selectedReport.assignedCollectorUid ?? eligibleCollectors[0]?.user.uid ?? ''
      );
      setActionError(null);
    }
  }, [selectedReport?.id, eligibleCollectors]);

  const districtOptions = useMemo(() => {
    const names = new Set<string>([...KARACHI_DISTRICTS]);
    for (const r of reports) {
      if (r.district) names.add(r.district);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [reports]);

  const filtered = useMemo(
    () =>
      filterAdminReports(
        reports,
        {
          search,
          category: categoryFilter,
          district: districtFilter,
          status: statusFilter,
          priority: priorityFilter,
        },
        usersByUid
      ),
    [reports, search, categoryFilter, districtFilter, statusFilter, priorityFilter, usersByUid]
  );

  const hasFilters =
    search.trim() !== '' ||
    categoryFilter !== 'all' ||
    districtFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setDistrictFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
  };

  const handleSaveTriage = async () => {
    if (!selectedReport) return;
    setActionError(null);
    if (!priorityDraft && !reviewNote.trim()) {
      setActionError('Select a priority or enter a review note before saving.');
      return;
    }
    setBusy(true);
    try {
      await onSaveTriage({
        reportId: selectedReport.id,
        priority: priorityDraft || undefined,
        reviewNote: reviewNote.trim() || undefined,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save triage changes.');
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (
    nextStatus: 'under_review' | 'verified' | 'rejected' | 'duplicate'
  ) => {
    if (!selectedReport) return;
    setActionError(null);
    const trimmed = reviewNote.trim();
    if ((nextStatus === 'rejected' || nextStatus === 'duplicate') && trimmed.length < 3) {
      setActionError(
        `Enter an internal review note (at least 3 characters) explaining why this report is ${nextStatus}.`
      );
      return;
    }
    setBusy(true);
    try {
      await onTransitionStatus({
        reportId: selectedReport.id,
        nextStatus,
        priority: priorityDraft || undefined,
        reviewNote: trimmed || undefined,
      });
      if (nextStatus === 'rejected' || nextStatus === 'duplicate') {
        setSelectedReportId(null);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedReport) return;
    setActionError(null);
    if (!priorityDraft) {
      setActionError('Select an explicit administrative priority (low, medium, or high) before assigning.');
      return;
    }
    if (!selectedCollectorUid) {
      setActionError('Select an eligible active collector to assign this task.');
      return;
    }
    setBusy(true);
    try {
      await onAssignCollector({
        reportId: selectedReport.id,
        collectorUid: selectedCollectorUid,
        priority: priorityDraft,
        reviewNote: reviewNote.trim() || undefined,
      });
      setSelectedReportId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Collection assignment failed.');
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<PublicWasteReport>[] = [
    {
      key: 'id',
      header: 'Report ID',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">
            {row.id.slice(0, 12)}
          </div>
          {row.assignedTaskId && (
            <div className="font-mono text-[10.5px] text-[#0E6B66]">
              {row.assignedTaskId.slice(0, 14)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category & Summary',
      render: (row) => (
        <div className="min-w-[190px]">
          <div className="font-medium text-[#17242B]">
            {REPORT_CATEGORY_LABELS[row.category] ?? row.category}
          </div>
          <div className="text-[12px] text-[#68777D] truncate max-w-[240px]">
            {row.description}
          </div>
        </div>
      ),
    },
    {
      key: 'reporter',
      header: 'Reporter',
      render: (row) => {
        const reporter = usersByUid.get(row.reporterUid);
        return (
          <div className="min-w-[150px]">
            <div className="text-[13px] font-medium text-[#17242B] truncate max-w-[170px]">
              {reporter?.displayName || 'Registered User'}
            </div>
            <div className="text-[11.5px] text-[#68777D] truncate max-w-[170px]">
              {reporter?.email || `${row.reporterUid.slice(0, 12)}...`}
            </div>
          </div>
        );
      },
    },
    {
      key: 'location',
      header: 'District & Area',
      render: (row) => (
        <div>
          <div className="text-[#17242B]">{row.area}</div>
          <div className="text-[12px] text-[#68777D]">District {row.district}</div>
        </div>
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
      header: 'Submitted',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Review',
      align: 'right',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedReportId(row.id);
          }}
        >
          {row.status === 'submitted' || row.status === 'under_review' || row.status === 'verified'
            ? 'Review'
            : 'View'}
        </Button>
      ),
    },
  ];

  const selectedReporter = selectedReport ? usersByUid.get(selectedReport.reporterUid) : undefined;
  const selectedReviewer = selectedReport?.reviewedBy
    ? usersByUid.get(selectedReport.reviewedBy)
    : undefined;
  const selectedAssignedCollector = selectedReport?.assignedCollectorUid
    ? usersByUid.get(selectedReport.assignedCollectorUid)
    : undefined;
  const currentStepIdx = selectedReport ? WORKFLOW_STEPS.indexOf(selectedReport.status) : -1;
  const isOpenForTriage =
    selectedReport?.status === 'submitted' ||
    selectedReport?.status === 'under_review' ||
    selectedReport?.status === 'verified';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Waste Verification &amp; Assignment
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Review incoming public reports, assign triage priority, and dispatch verified reports to
            eligible collectors
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#39D5CB]/60 bg-[#E8FAF8] px-2.5 py-1 text-[12px] font-medium text-[#0E6B66]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Review &amp; Dispatch
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8ABA9] bg-[#FDECEB] px-4 py-3 text-[13px] text-[#A9322E]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      {/* Real Workflow Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          label="Total Reports"
          value={String(counts.total)}
          helperText="all live records"
          accent="deep"
          icon={<FileWarning className="h-4 w-4" />}
        />
        <MetricCard
          label="Submitted"
          value={String(counts.submitted)}
          helperText="awaiting review start"
          accent="golden"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Under Review"
          value={String(counts.underReview)}
          helperText="pending decision"
          accent="teal"
          icon={<FileSearch className="h-4 w-4" />}
        />
        <MetricCard
          label="Verified"
          value={String(counts.verified)}
          helperText="ready for collector"
          accent="lime"
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Assigned"
          value={String(counts.collectionAssigned)}
          helperText="collection tasks created"
          accent="teal"
          icon={<Truck className="h-4 w-4" />}
        />
      </div>

      {/* Filters */}
      <Card padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label
              htmlFor="admin-reports-search"
              className="block text-[12px] font-medium text-[#68777D] mb-1"
            >
              Search reports
            </label>
            <SearchInput
              id="admin-reports-search"
              value={search}
              onChange={setSearch}
              placeholder="ID, task ID, reporter, district, or area..."
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReportStatus)}
              options={[
                {value: 'all', label: 'All statuses'},
                ...REPORT_STATUS_LIST.map((s) => ({value: s, label: REPORT_STATUS_LABELS[s]})),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ReportCategory)}
              options={[
                {value: 'all', label: 'All categories'},
                ...REPORT_CATEGORIES.map((c) => ({value: c.value, label: c.label})),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="District"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              options={[
                {value: 'all', label: 'All districts'},
                ...districtOptions.map((d) => ({value: d, label: `District ${d}`})),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Priority"
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'all' | 'unassigned' | ReportPriority)
              }
              options={[
                {value: 'all', label: 'All priorities'},
                {value: 'unassigned', label: 'Unset'},
                ...REPORT_PRIORITY_OPTIONS.map((p) => ({value: p.value, label: p.label})),
              ]}
            />
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 pt-2.5 border-t border-[#EAF0F0] flex items-center justify-between text-[12px]">
            <span className="text-[#68777D]">
              Showing <strong className="text-[#17242B] tabular-nums">{filtered.length}</strong> of{' '}
              {reports.length} reports
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-[#158B84] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        )}
      </Card>

      <Card padding="none">
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : (
          <DataTable
            caption="Waste reports awaiting admin verification and collector assignment"
            columns={columns}
            rows={filtered}
            onRowClick={(row) => setSelectedReportId(row.id)}
            emptyState={
              <EmptyState
                icon={<FileSearch className="h-5 w-5" />}
                title={reports.length === 0 ? 'No incoming reports yet' : 'No matching reports'}
                description={
                  reports.length === 0
                    ? 'Reports submitted through the Public User Portal will appear here for verification and collector assignment.'
                    : 'Adjust your search query or clear filters to inspect other reports.'
                }
                actionLabel={hasFilters ? 'Clear filters' : undefined}
                onAction={hasFilters ? clearFilters : undefined}
              />
            }
          />
        )}
      </Card>

      {/* Review, Priority & Collector Assignment Modal */}
      <Modal
        open={Boolean(selectedReport)}
        onClose={() => !busy && setSelectedReportId(null)}
        title={
          selectedReport
            ? REPORT_CATEGORY_LABELS[selectedReport.category] ?? selectedReport.category
            : 'Report Review'
        }
        subtitle={selectedReport ? `Report ID: ${selectedReport.id}` : undefined}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2 w-full">
            {selectedReport?.status === 'submitted' && (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void handleTransition('under_review')}
              >
                {busy ? 'Updating...' : 'Start Review'}
              </Button>
            )}
            {selectedReport?.status === 'under_review' && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleTransition('duplicate')}
                >
                  Mark Duplicate
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleTransition('rejected')}
                >
                  Reject Report
                </Button>
                <Button
                  variant="lime"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleTransition('verified')}
                >
                  {busy ? 'Saving...' : 'Verify Report'}
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setSelectedReportId(null)}
            >
              Close
            </Button>
          </div>
        }
      >
        {selectedReport && (
          <div className="space-y-4">
            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3 py-2 text-[12.5px] text-[#A9322E]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedReport.status} />
                <span className="text-[#DDE6E5]" aria-hidden="true">
                  |
                </span>
                <span className="text-[12px] text-[#68777D]">Priority:</span>
                <ReportPriorityBadge priority={selectedReport.priority} />
              </div>
              <span className="font-mono text-[11.5px] text-[#68777D]">
                Submitted {formatTimestamp(selectedReport.createdAt)}
              </span>
            </div>

            {/* Workflow Stepper */}
            <div>
              {currentStepIdx >= 0 ? (
                <ol className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const completed = idx < currentStepIdx;
                    const current = idx === currentStepIdx;
                    return (
                      <li
                        key={step}
                        className={`rounded-md border px-2 py-1.5 text-center text-[11px] font-medium ${
                          current
                            ? 'border-[#101D24] bg-[#101D24] text-[#A6F56B]'
                            : completed
                              ? 'border-[#A6F56B] bg-[#EEFBE2] text-[#285B0A]'
                              : 'border-[#DDE6E5] bg-[#FFFFFF] text-[#86969B]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-center gap-1">
                          {completed && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{REPORT_STATUS_LABELS[step]}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="rounded-lg border border-[#E8ABA9] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] text-[#A9322E]">
                  Final review decision: <strong>{REPORT_STATUS_LABELS[selectedReport.status]}</strong>
                  {selectedReport.reviewNote ? ` — ${selectedReport.reviewNote}` : ''}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[11.5px] font-medium text-[#68777D]">Description</div>
              <p className="text-[13.5px] text-[#17242B] leading-relaxed">
                {selectedReport.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 space-y-1.5 text-[12.5px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#17242B]">
                  <User className="h-4 w-4 text-[#158B84]" />
                  <span>Reporter Information</span>
                </div>
                <div className="text-[#17242B] font-medium">
                  {selectedReporter?.displayName || 'Registered Public User'}
                </div>
                {selectedReporter?.email && (
                  <div className="text-[#68777D]">{selectedReporter.email}</div>
                )}
                <div className="font-mono text-[11px] text-[#68777D] break-all">
                  UID: {selectedReport.reporterUid}
                </div>
              </div>

              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3.5 space-y-1.5 text-[12.5px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#17242B]">
                  <MapPin className="h-4 w-4 text-[#158B84]" />
                  <span>Location &amp; Coordinates</span>
                </div>
                <div className="text-[#17242B] font-medium">
                  {selectedReport.area} · District {selectedReport.district}
                </div>
                <div className="text-[#68777D]">{selectedReport.locationDescription}</div>
                <div className="font-mono text-[11.5px] text-[#0E6B66]">
                  {selectedReport.latitude !== undefined && selectedReport.longitude !== undefined
                    ? `GPS: ${selectedReport.latitude}, ${selectedReport.longitude}`
                    : 'No GPS coordinates attached'}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-3.5 text-[12.5px]">
              <div>
                <dt className="text-[#68777D]">Estimated Pile Size</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {selectedReport.estimatedSize
                    ? PILE_SIZE_LABELS[selectedReport.estimatedSize]
                    : 'Not specified'}
                </dd>
                <dd className="text-[11px] text-[#86969B]">Unverified visual estimate</dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Last Updated</dt>
                <dd className="mt-0.5 font-mono text-[11.5px] text-[#17242B]">
                  {formatTimestamp(selectedReport.updatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-[#68777D]">Assigned Task</dt>
                <dd className="mt-0.5 font-mono text-[11.5px] text-[#0E6B66]">
                  {selectedReport.assignedTaskId ?? 'Not assigned'}
                </dd>
                {selectedAssignedCollector && (
                  <dd className="text-[11px] text-[#68777D] truncate">
                    {selectedAssignedCollector.displayName}
                  </dd>
                )}
              </div>
            </dl>

            {/* Open report triage: Priority + Internal Review Note */}
            {isOpenForTriage ? (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4 space-y-3">
                <CardHeader
                  title="Administrative Triage"
                  subtitle="Priority is an administrative dispatch field and does not represent physical waste quantity."
                  className="mb-0"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                  <div className="sm:col-span-1">
                    <Select
                      label="Administrative Priority"
                      value={priorityDraft}
                      onChange={(e) => setPriorityDraft(e.target.value as '' | ReportPriority)}
                      options={[
                        {value: '', label: 'Select priority'},
                        ...REPORT_PRIORITY_OPTIONS.map((p) => ({value: p.value, label: p.label})),
                      ]}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Textarea
                      label="Internal Review Note"
                      rows={2}
                      placeholder={
                        selectedReport.status === 'under_review'
                          ? 'Required when rejecting or marking duplicate (min 3 characters)...'
                          : 'Add verification context or dispatch guidance (max 500 characters)...'
                      }
                      value={reviewNote}
                      onChange={(e) => {
                        setReviewNote(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleSaveTriage()}
                  >
                    Save Priority &amp; Note
                  </Button>
                </div>
              </div>
            ) : (
              (selectedReport.reviewNote || selectedReviewer) && (
                <div className="rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] p-3.5 space-y-1 text-[12.5px]">
                  <div className="font-semibold text-[#17242B]">Recorded Review Decision</div>
                  {selectedReport.reviewNote && (
                    <p className="text-[#45565D]">{selectedReport.reviewNote}</p>
                  )}
                  <div className="text-[11.5px] text-[#68777D]">
                    Reviewed by {selectedReviewer?.displayName || selectedReport.reviewedBy || 'Admin'} ·{' '}
                    {formatTimestamp(selectedReport.reviewedAt)}
                  </div>
                </div>
              )
            )}

            {/* Collector Selection & Atomic Task Assignment (verified reports only) */}
            {selectedReport.status === 'verified' && !selectedReport.assignedTaskId && (
              <div className="rounded-lg border border-[#101D24]/20 bg-[#FFFFFF] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#17242B]">
                      Assign Collection Task
                    </h3>
                    <p className="text-[12px] text-[#68777D]">
                      Showing only active, registered collector accounts from Firestore{' '}
                      <code className="font-mono">users</code>
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#68777D]">
                    {eligibleCollectors.length} eligible
                  </span>
                </div>

                {eligibleCollectors.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#DDE6E5] bg-[#FAFDFC] p-4 text-[12.5px] text-[#68777D]">
                    No active collector accounts are currently eligible. Approve a collector access
                    request or assign the <code className="font-mono">collector</code> role in Roles
                    &amp; Access first.
                  </div>
                ) : (
                  <>
                    <fieldset className="space-y-2">
                      <legend className="sr-only">Select eligible collector</legend>
                      {eligibleCollectors.map(({user: col, assignedTaskCount}) => {
                        const checked = selectedCollectorUid === col.uid;
                        return (
                          <label
                            key={col.uid}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 cursor-pointer transition-colors ${
                              checked
                                ? 'border-[#101D24] bg-[#F4F7F6]'
                                : 'border-[#DDE6E5] bg-[#FFFFFF] hover:border-[#39D5CB]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="radio"
                                name="assignedCollector"
                                value={col.uid}
                                checked={checked}
                                onChange={() => setSelectedCollectorUid(col.uid)}
                                className="h-4 w-4 accent-[#101D24]"
                              />
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[#17242B] truncate">
                                  {col.displayName}
                                </div>
                                <div className="text-[12px] text-[#68777D] truncate">
                                  {col.email}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono text-[11.5px] text-[#45565D] tabular-nums">
                                {assignedTaskCount} assigned
                              </span>
                              <StatusBadge status="Active" />
                            </div>
                          </label>
                        );
                      })}
                    </fieldset>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11.5px] text-[#68777D]">
                        Creates deterministic task <code className="font-mono">TSK_{selectedReport.id.slice(0, 10)}</code>{' '}
                        atomically
                      </span>
                      <Button
                        variant="lime"
                        size="sm"
                        disabled={busy || !selectedCollectorUid || !priorityDraft}
                        onClick={() => void handleAssign()}
                      >
                        {busy ? 'Assigning...' : 'Assign Collector & Create Task'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            <p className="text-[11.5px] text-[#68777D]">
              Waste reports cannot be deleted. Invalid status jumps and duplicate task assignments
              are blocked by both client checks and Firestore Security Rules.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
