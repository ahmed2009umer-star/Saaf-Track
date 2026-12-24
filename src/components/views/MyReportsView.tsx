import {useMemo, useState} from 'react';
import {AlertCircle, CheckCircle2, Clock, Eye, FileSearch, Info, MapPin, Plus} from 'lucide-react';
import type {PublicWasteReport, ReportStatus} from '../../types/saaftrack';
import {
  PILE_SIZE_LABELS,
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_LIST,
} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {filterPublicReports} from '../../utils/wasteReporting';
import {computeWorkflowCounts, getPublicStatusSummary} from '../../utils/wasteWorkflow';
import {Button} from '../ui/Button';
import {Card} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {SearchInput, Select} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {ReportPriorityBadge, StatusBadge} from '../ui/StatusBadge';

interface MyReportsViewProps {
  reports: PublicWasteReport[];
  loading: boolean;
  error: string | null;
  selectedReport: PublicWasteReport | null;
  onSelectReport: (report: PublicWasteReport | null) => void;
  onOpenReportForm: () => void;
  onRetry: () => void;
}

export function MyReportsView({
  reports,
  loading,
  error,
  selectedReport,
  onSelectReport,
  onOpenReportForm,
  onRetry,
}: MyReportsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');

  const counts = useMemo(() => computeWorkflowCounts(reports), [reports]);

  const filtered = useMemo(
    () =>
      filterPublicReports(reports, {
        search,
        category: 'all',
        district: 'all',
        status: statusFilter,
      }),
    [reports, search, statusFilter]
  );

  const hasFilters = search.trim() !== '' || statusFilter !== 'all';

  const columns: DataTableColumn<PublicWasteReport>[] = [
    {
      key: 'id',
      header: 'Report ID',
      render: (row) => (
        <span className="font-mono text-[12px] font-medium text-[#101D24] whitespace-nowrap">
          {row.id.slice(0, 12)}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <span className="font-medium text-[#17242B] whitespace-nowrap">
          {REPORT_CATEGORY_LABELS[row.category] ?? row.category}
        </span>
      ),
    },
    {
      key: 'area',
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
      render: (row) => (
        <div className="space-y-0.5">
          <StatusBadge status={row.status} />
          {row.status === 'collection_assigned' && row.collectionStartedAt && (
            <div className="text-[11px] font-medium text-[#0E6B66] whitespace-nowrap">
              Collection started
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'updatedAt',
      header: 'Last Update',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.updatedAt ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={(e) => {
            e.stopPropagation();
            onSelectReport(row);
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">My Reports</h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Track administrative verification and collector assignment status directly from Cloud
            Firestore
          </p>
        </div>
        <Button
          variant="lime"
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={onOpenReportForm}
        >
          Report Garbage
        </Button>
      </div>

      {/* Live Administrative Status Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {label: 'Under Review', value: counts.underReview, filter: 'under_review' as ReportStatus, tone: 'text-[#1D5392]'},
          {label: 'Verified', value: counts.verified, filter: 'verified' as ReportStatus, tone: 'text-[#0E6B66]'},
          {label: 'Collection Assigned', value: counts.collectionAssigned, filter: 'collection_assigned' as ReportStatus, tone: 'text-[#1D5392]'},
          {label: 'Rejected / Duplicate', value: counts.rejected + counts.duplicate, filter: 'rejected' as ReportStatus, tone: 'text-[#A9322E]'},
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === item.filter ? 'all' : item.filter))
            }
            className={`rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
              statusFilter === item.filter
                ? 'border-[#101D24] bg-[#FFFFFF]'
                : 'border-[#DDE6E5] bg-[#FFFFFF] hover:border-[#39D5CB]'
            }`}
          >
            <div className="text-[12px] text-[#68777D]">{item.label}</div>
            <div className={`mt-1 text-[22px] font-semibold tabular-nums ${item.tone}`}>
              {item.value}
            </div>
          </button>
        ))}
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

      <Card padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-8">
            <label htmlFor="my-reports-search" className="block text-[12px] font-medium text-[#68777D] mb-1">
              Search my reports
            </label>
            <SearchInput
              id="my-reports-search"
              value={search}
              onChange={setSearch}
              placeholder="Search report ID, category, district, area, or landmark..."
            />
          </div>
          <div className="md:col-span-4">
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
        </div>
        {hasFilters && (
          <div className="mt-3 pt-2.5 border-t border-[#EAF0F0] flex items-center justify-between text-[12px]">
            <span className="text-[#68777D]">
              Showing <strong className="text-[#17242B] tabular-nums">{filtered.length}</strong> of{' '}
              {reports.length} reports
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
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
          <LoadingSkeleton rows={5} />
        ) : (
          <DataTable
            caption="My submitted waste reports"
            columns={columns}
            rows={filtered}
            onRowClick={onSelectReport}
            emptyState={
              <EmptyState
                icon={<FileSearch className="h-5 w-5" />}
                title={reports.length === 0 ? 'No waste reports yet' : 'No matching reports'}
                description={
                  reports.length === 0
                    ? 'Submit your first garbage report and it will appear here immediately.'
                    : 'Adjust your search query or clear your status filter.'
                }
                actionLabel={reports.length === 0 ? 'Report Garbage' : 'Clear filters'}
                onAction={
                  reports.length === 0
                    ? onOpenReportForm
                    : () => {
                        setSearch('');
                        setStatusFilter('all');
                      }
                }
              />
            }
          />
        )}
      </Card>

      {/* Read-only Report Details Modal with Administrative Status Visibility */}
      <Modal
        open={Boolean(selectedReport)}
        onClose={() => onSelectReport(null)}
        title={
          selectedReport
            ? REPORT_CATEGORY_LABELS[selectedReport.category] ?? selectedReport.category
            : 'Report Details'
        }
        subtitle={selectedReport ? `Report ID: ${selectedReport.id}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" size="sm" onClick={() => onSelectReport(null)}>
            Close
          </Button>
        }
      >
        {selectedReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedReport.status} />
                {selectedReport.priority && (
                  <>
                    <span className="text-[#DDE6E5]" aria-hidden="true">
                      |
                    </span>
                    <ReportPriorityBadge priority={selectedReport.priority} />
                  </>
                )}
              </div>
              <span className="font-mono text-[11.5px] text-[#68777D]">
                Updated {formatTimestamp(selectedReport.updatedAt ?? selectedReport.createdAt)}
              </span>
            </div>

            {/* In-app Firestore status notification state */}
            <div
              className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] ${
                selectedReport.status === 'rejected'
                  ? 'border-[#E8ABA9] bg-[#FDECEB] text-[#A9322E]'
                  : selectedReport.status === 'duplicate'
                    ? 'border-[#D3DDDD] bg-[#F0F4F4] text-[#45565D]'
                    : selectedReport.status === 'verified' ||
                        selectedReport.status === 'collection_assigned' ||
                        selectedReport.status === 'collected' ||
                        selectedReport.status === 'facility_received' ||
                        selectedReport.status === 'completed'
                      ? 'border-[#39D5CB]/60 bg-[#E8FAF8] text-[#0E6B66]'
                      : 'border-[#DDE6E5] bg-[#F4F7F6] text-[#17242B]'
              }`}
            >
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Status: {REPORT_STATUS_LABELS[selectedReport.status]}
                </div>
                <p className="text-[12.5px]">
                  {getPublicStatusSummary(selectedReport.status, selectedReport.assignedTaskId)}
                </p>
                {selectedReport.reviewNote && (
                  <p className="pt-1 border-t border-current/15 text-[12.5px]">
                    <strong>Admin note:</strong> {selectedReport.reviewNote}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11.5px] font-medium text-[#68777D]">Description</div>
              <p className="text-[13.5px] text-[#17242B] leading-relaxed">
                {selectedReport.description}
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4 text-[13px]">
              <div>
                <dt className="text-[11.5px] text-[#68777D]">District</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  District {selectedReport.district}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Area / Neighbourhood</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">{selectedReport.area}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11.5px] text-[#68777D] flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#158B84]" />
                  <span>Location Description / Landmark</span>
                </dt>
                <dd className="mt-0.5 text-[#17242B]">{selectedReport.locationDescription}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Estimated Pile Size</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {selectedReport.estimatedSize
                    ? PILE_SIZE_LABELS[selectedReport.estimatedSize]
                    : 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">GPS Coordinates</dt>
                <dd className="mt-0.5 font-mono text-[12px] text-[#17242B]">
                  {selectedReport.latitude !== undefined && selectedReport.longitude !== undefined
                    ? `${selectedReport.latitude}, ${selectedReport.longitude}`
                    : 'Not attached'}
                </dd>
              </div>
              {selectedReport.assignedTaskId && (
                <div className="sm:col-span-2">
                  <dt className="text-[11.5px] text-[#68777D]">Collection Reference ID</dt>
                  <dd className="mt-0.5 font-mono text-[12px] font-medium text-[#0E6B66]">
                    {selectedReport.assignedTaskId}
                  </dd>
                </div>
              )}
              {selectedReport.collectionStartedAt && (
                <div>
                  <dt className="text-[11.5px] text-[#68777D]">Collection Started</dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#17242B]">
                    {formatTimestamp(selectedReport.collectionStartedAt)}
                  </dd>
                </div>
              )}
              {selectedReport.collectedAt && (
                <div>
                  <dt className="text-[11.5px] text-[#68777D]">Garbage Collected</dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#285B0A] font-medium">
                    {formatTimestamp(selectedReport.collectedAt)}
                  </dd>
                </div>
              )}
              {selectedReport.facilityReceivedAt && (
                <div>
                  <dt className="text-[11.5px] text-[#68777D]">Facility Received</dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#0D5F5B] font-medium">
                    {formatTimestamp(selectedReport.facilityReceivedAt)}
                  </dd>
                </div>
              )}
              {(selectedReport.completedAt || selectedReport.status === 'completed') && (
                <div>
                  <dt className="text-[11.5px] text-[#68777D]">Processing Completed</dt>
                  <dd className="mt-0.5 font-mono text-[12px] text-[#1D6333] font-medium">
                    {formatTimestamp(selectedReport.completedAt ?? selectedReport.updatedAt)}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2 pt-2 border-t border-[#E6EEEE]">
                <dt className="text-[11.5px] text-[#68777D]">Full Report ID</dt>
                <dd className="mt-0.5 font-mono text-[12px] text-[#17242B] break-all">
                  {selectedReport.id}
                </dd>
              </div>
            </dl>

            {/* Privacy-safe Status History (never displays collector or facility operator PII) */}
            <div className="rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#17242B]">
                <Clock className="h-3.5 w-3.5 text-[#158B84]" />
                <span>Status History</span>
              </div>
              <ol className="space-y-2 text-[12.5px]">
                {[
                  {label: 'Submitted', time: selectedReport.createdAt, done: true},
                  ...(selectedReport.reviewedAt
                    ? [{label: `Reviewed (${REPORT_STATUS_LABELS[selectedReport.status === 'collection_assigned' || selectedReport.status === 'collected' || selectedReport.status === 'facility_received' || selectedReport.status === 'completed' ? 'verified' : selectedReport.status]})`, time: selectedReport.reviewedAt, done: true}]
                    : []),
                  ...(selectedReport.assignedAt
                    ? [{label: 'Collection assigned', time: selectedReport.assignedAt, done: true}]
                    : []),
                  ...(selectedReport.collectionStartedAt
                    ? [{label: 'Collection started', time: selectedReport.collectionStartedAt, done: true}]
                    : []),
                  ...(selectedReport.collectedAt
                    ? [{label: 'Garbage collected', time: selectedReport.collectedAt, done: true}]
                    : []),
                  ...(selectedReport.facilityReceivedAt
                    ? [{label: 'Facility received', time: selectedReport.facilityReceivedAt, done: true}]
                    : []),
                  ...(selectedReport.completedAt || selectedReport.status === 'completed'
                    ? [{label: 'Processing completed', time: selectedReport.completedAt ?? selectedReport.updatedAt, done: true}]
                    : []),
                ].map((step) => (
                  <li key={step.label} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[#17242B]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#158B84] shrink-0" />
                      {step.label}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
                      {formatTimestamp(step.time)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="text-[12px] text-[#68777D] rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] px-3 py-2">
              Submitted reports are read-only for public users. Status updates appear automatically
              as administrators review and assign collection teams.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
