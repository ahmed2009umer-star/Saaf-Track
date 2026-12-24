import {useMemo, useState} from 'react';
import {CheckCircle2, Eye, Info, Scale, ShieldCheck, Truck, Warehouse} from 'lucide-react';
import type {FacilityReceipt, ReceiptStatus, UserProfile} from '../../types/saaftrack';
import {REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {
  computeFacilityReceiptMetrics,
  filterFacilityReceipts,
  formatWeightDiscrepancy,
} from '../../utils/facilityReceiving';
import {formatTimestamp} from '../../utils/metrics';
import {Button} from '../ui/Button';
import {Card, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {SearchInput, Select} from '../ui/FormControls';
import {Modal} from '../ui/Modal';
import {StatusBadge} from '../ui/StatusBadge';

interface FacilityReceiptsViewProps {
  receipts: FacilityReceipt[];
  users: UserProfile[];
  loading: boolean;
}

function formatExactKg(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${Number(value.toFixed(2)).toLocaleString('en-US')} kg`;
}

export function FacilityReceiptsView({receipts, users, loading}: FacilityReceiptsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReceiptStatus>('all');
  const [selectedReceipt, setSelectedReceipt] = useState<FacilityReceipt | null>(null);

  const operatorNamesByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.uid, u.displayName);
    }
    return map;
  }, [users]);

  const metrics = useMemo(() => computeFacilityReceiptMetrics(receipts), [receipts]);
  const netDiffDisplay = useMemo(
    () => formatWeightDiscrepancy(metrics.netDifferenceKg),
    [metrics.netDifferenceKg]
  );

  const filtered = useMemo(
    () => filterFacilityReceipts(receipts, {search, status: statusFilter}, operatorNamesByUid),
    [receipts, search, statusFilter, operatorNamesByUid]
  );

  const hasFilters = search.trim() !== '' || statusFilter !== 'all';

  const getOperatorLabel = (rc: FacilityReceipt) => {
    if (rc.operatorName?.trim()) return rc.operatorName;
    const uid = rc.operatorUid ?? rc.operatorId;
    if (!uid) return 'Unknown operator';
    return operatorNamesByUid.get(uid) ?? uid.slice(0, 12);
  };

  const columns: DataTableColumn<FacilityReceipt>[] = [
    {
      key: 'id',
      header: 'Receipt / Task',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">
            {row.id.slice(0, 18)}
          </div>
          <div className="font-mono text-[11px] text-[#68777D]">
            {row.taskId.slice(0, 16)}
            {row.reportId ? ` · ${row.reportId.slice(0, 10)}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'facility',
      header: 'Facility & Category',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">{row.facilityName}</div>
          <div className="text-[12px] text-[#68777D]">
            {REPORT_CATEGORY_LABELS[row.category as keyof typeof REPORT_CATEGORY_LABELS] ?? row.category}
          </div>
        </div>
      ),
    },
    {
      key: 'operator',
      header: 'Receiving Operator',
      render: (row) => (
        <span className="text-[13px] text-[#17242B] whitespace-nowrap">{getOperatorLabel(row)}</span>
      ),
    },
    {
      key: 'collected',
      header: 'Collector Weight',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] text-[#17242B] tabular-nums whitespace-nowrap">
          {formatExactKg(row.collectedWeightKg)}
        </span>
      ),
    },
    {
      key: 'received',
      header: 'Facility Weight',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#0E6B66] tabular-nums whitespace-nowrap">
          {formatExactKg(row.receivedWeightKg)}
        </span>
      ),
    },
    {
      key: 'diff',
      header: 'Weight Difference',
      render: (row) => {
        const diff = formatWeightDiscrepancy(row.weightDifferenceKg);
        const cls =
          diff.tone === 'exact'
            ? 'text-[#285B0A] bg-[#EEFBE2] border-[#A6F56B]'
            : diff.tone === 'positive'
              ? 'text-[#8A5809] bg-[#FDF4E3] border-[#F0B85B]/70'
              : diff.tone === 'negative'
                ? 'text-[#1D5392] bg-[#EBF3FC] border-[#96C0F0]'
                : 'text-[#68777D] bg-[#F0F4F4] border-[#DDE6E5]';
        return (
          <span
            className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-mono rounded-md border whitespace-nowrap ${cls}`}
          >
            {diff.label}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status & Timestamp',
      render: (row) => (
        <div className="space-y-1 whitespace-nowrap">
          <StatusBadge status={row.status} />
          <div className="font-mono text-[11px] text-[#68777D]">
            {formatTimestamp(row.receivedAt ?? row.createdAt)}
          </div>
        </div>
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
            setSelectedReceipt(row);
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Facility Receipts
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Compare collector-reported pickup weights against facility-confirmed receiving weights
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#39D5CB]/60 bg-[#E8FAF8] px-2.5 py-1 text-[12px] font-medium text-[#0E6B66]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Audit-Ready Receipts
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Received Deliveries"
          value={String(metrics.receivedCount)}
          helperText={`${metrics.totalReceipts} total receipts logged`}
          accent="deep"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Collector-Reported Weight"
          value={formatExactKg(metrics.totalCollectedKg)}
          helperText="measured at pickup"
          accent="teal"
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label="Facility-Confirmed Weight"
          value={formatExactKg(metrics.totalReceivedKg)}
          helperText="measured at destination gate"
          accent="lime"
          icon={<Warehouse className="h-4 w-4" />}
        />
        <MetricCard
          label="Net Weight Difference"
          value={
            metrics.netDifferenceKg === 0
              ? '0 kg'
              : `${metrics.netDifferenceKg > 0 ? '+' : '−'}${formatExactKg(Math.abs(metrics.netDifferenceKg))}`
          }
          helperText={netDiffDisplay.label}
          accent="golden"
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] px-3.5 py-2.5 text-[12px] text-[#68777D]">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#158B84]" />
        <span>
          Both weights remain preserved separately (<code className="font-mono">collectedWeightKg</code>{' '}
          and <code className="font-mono">receivedWeightKg</code>). Differences can occur due to moisture
          evaporation, scale calibration tolerance, or transit compaction.
        </span>
      </div>

      <Card padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-8">
            <label htmlFor="facility-receipts-search" className="block text-[12px] font-medium text-[#68777D] mb-1">
              Search receipts
            </label>
            <SearchInput
              id="facility-receipts-search"
              value={search}
              onChange={setSearch}
              placeholder="Search receipt ID, task ID, report ID, facility, or receiving operator..."
            />
          </div>
          <div className="md:col-span-4">
            <Select
              label="Receipt Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ReceiptStatus)}
              options={[
                {value: 'all', label: 'All statuses'},
                {value: 'Received', label: 'Received'},
                {value: 'Pending', label: 'Pending'},
                {value: 'Rejected', label: 'Rejected'},
              ]}
            />
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 pt-2.5 border-t border-[#EAF0F0] flex items-center justify-between text-[12px]">
            <span className="text-[#68777D]">
              Showing <strong className="text-[#17242B] tabular-nums">{filtered.length}</strong> of{' '}
              {receipts.length} receipts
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
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Facility receiving confirmations and weight comparisons"
            columns={columns}
            rows={filtered}
            onRowClick={setSelectedReceipt}
            emptyState={
              <EmptyState
                icon={<Warehouse className="h-5 w-5" />}
                title={receipts.length === 0 ? 'No facility receipts recorded yet' : 'No matching receipts'}
                description={
                  receipts.length === 0
                    ? 'Confirmed facility deliveries appear here once operators weigh in-transit loads.'
                    : 'Clear your search or status filter to inspect other facility receipts.'
                }
              />
            }
          />
        )}
      </Card>

      {/* Read-Only Admin Receipt Inspection Modal */}
      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title={selectedReceipt ? selectedReceipt.facilityName : 'Facility Receipt'}
        subtitle={selectedReceipt ? `Receipt ID: ${selectedReceipt.id}` : undefined}
        size="lg"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setSelectedReceipt(null)}>
            Close
          </Button>
        }
      >
        {selectedReceipt && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={selectedReceipt.status} />
              <span className="font-mono text-[11.5px] text-[#68777D]">
                Received {formatTimestamp(selectedReceipt.receivedAt ?? selectedReceipt.createdAt)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-4">
              <div>
                <div className="text-[11.5px] text-[#68777D]">Collector Weight</div>
                <div className="mt-1 font-mono text-[16px] font-semibold text-[#17242B] tabular-nums">
                  {formatExactKg(selectedReceipt.collectedWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Facility Weight</div>
                <div className="mt-1 font-mono text-[16px] font-semibold text-[#0E6B66] tabular-nums">
                  {formatExactKg(selectedReceipt.receivedWeightKg)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[#68777D]">Weight Difference</div>
                <div className="mt-1 font-mono text-[13.5px] font-medium text-[#17242B]">
                  {formatWeightDiscrepancy(selectedReceipt.weightDifferenceKg).label}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] p-4 text-[13px]">
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Task ID</dt>
                <dd className="mt-0.5 font-mono text-[#17242B] break-all">{selectedReceipt.taskId}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Report ID</dt>
                <dd className="mt-0.5 font-mono text-[#17242B] break-all">
                  {selectedReceipt.reportId ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Facility</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {selectedReceipt.facilityName} ({selectedReceipt.facilityId})
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Receiving Operator</dt>
                <dd className="mt-0.5 font-medium text-[#17242B]">
                  {getOperatorLabel(selectedReceipt)}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Waste Category</dt>
                <dd className="mt-0.5 text-[#17242B]">
                  {REPORT_CATEGORY_LABELS[
                    selectedReceipt.category as keyof typeof REPORT_CATEGORY_LABELS
                  ] ?? selectedReceipt.category}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] text-[#68777D]">Receipt Status</dt>
                <dd className="mt-0.5 text-[#17242B]">Finalized (Immutable)</dd>
              </div>
            </dl>

            {selectedReceipt.receiptNote && (
              <div className="rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] p-3.5 text-[12.5px]">
                <div className="font-semibold text-[#17242B]">Receiving Notes</div>
                <p className="mt-1 text-[#45565D]">{selectedReceipt.receiptNote}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
