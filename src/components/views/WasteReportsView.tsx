import {useMemo, useState} from 'react';
import {FileSearch, Plus} from 'lucide-react';
import type {
  LifecycleStatus,
  PriorityLevel,
  UserRole,
  WasteCategory,
  WasteReport,
} from '../../types/saaftrack';
import {WASTE_CATEGORIES} from '../../utils/constants';
import {formatKg, formatTimestamp} from '../../utils/metrics';
import {Button} from '../ui/Button';
import {Card} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {SearchInput, Select} from '../ui/FormControls';
import {PriorityLabel, StatusBadge} from '../ui/StatusBadge';

interface WasteReportsViewProps {
  userRole: UserRole;
  reports: WasteReport[];
  loading: boolean;
  onSelectReport: (report: WasteReport) => void;
  onOpenNewReport: () => void;
}

const STATUS_OPTIONS = [
  'All',
  'Pending',
  'Verified',
  'Assigned',
  'In Progress',
  'Collected',
  'Received',
  'Processed',
  'Rejected',
  'Cancelled',
] as const;

export function WasteReportsView({
  userRole,
  reports,
  loading,
  onSelectReport,
  onOpenNewReport,
}: WasteReportsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | LifecycleStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | WasteCategory>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | PriorityLevel>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (priorityFilter !== 'All' && r.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.area.toLowerCase().includes(q) ||
        r.addressDescription.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter, categoryFilter, priorityFilter]);

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== 'All' ||
    categoryFilter !== 'All' ||
    priorityFilter !== 'All';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setPriorityFilter('All');
  };

  const columns: DataTableColumn<WasteReport>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (row) => (
        <span className="font-mono text-[12px] font-medium text-[#101D24] whitespace-nowrap">
          {row.id}
        </span>
      ),
    },
    {
      key: 'location',
      header: 'Location & Description',
      render: (row) => (
        <div className="min-w-[220px]">
          <div className="font-medium text-[#17242B] truncate max-w-[300px]">{row.description}</div>
          <div className="text-[12px] text-[#68777D]">
            {row.area} · District {row.district}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => <span className="whitespace-nowrap">{row.category}</span>,
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="text-[#17242B] text-[12.5px]">{row.reporterName}</div>
          <div className="font-mono text-[11px] text-[#68777D]">{formatTimestamp(row.createdAt)}</div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <PriorityLabel priority={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'estimatedWeightKg',
      header: 'Estimated (kg)',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] whitespace-nowrap">
          {formatKg(row.estimatedWeightKg)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            {userRole === 'admin' ? 'All Waste Reports' : 'My Waste Reports'}
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            {filtered.length} of {reports.length} live Firestore record(s) · No images or Base64 data stored
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus className="h-4 w-4 text-[#A6F56B]" />}
          onClick={onOpenNewReport}
        >
          New Waste Report
        </Button>
      </div>

      <Card padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label htmlFor="report-search" className="block text-[12px] font-medium text-[#68777D] mb-1">
              Search reports
            </label>
            <SearchInput
              id="report-search"
              value={search}
              onChange={setSearch}
              placeholder="Search ID, district, area, or description..."
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | LifecycleStatus)}
              options={STATUS_OPTIONS.map((s) => ({value: s, label: s === 'All' ? 'All statuses' : s}))}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | WasteCategory)}
              options={[
                {value: 'All', label: 'All categories'},
                ...WASTE_CATEGORIES.map((c) => ({value: c, label: c})),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'All' | PriorityLevel)}
              options={[
                {value: 'All', label: 'All priorities'},
                {value: 'High', label: 'High'},
                {value: 'Medium', label: 'Medium'},
                {value: 'Low', label: 'Low'},
              ]}
            />
          </div>
        </div>
        {hasActiveFilters && filtered.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-[#EAF0F0] flex items-center justify-between text-[12px]">
            <span className="text-[#68777D]">
              Showing <strong className="text-[#17242B] tabular-nums">{filtered.length}</strong> matching reports
            </span>
            <button
              type="button"
              onClick={resetFilters}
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
            caption="Firestore waste reports table"
            columns={columns}
            rows={filtered}
            onRowClick={onSelectReport}
            emptyState={
              <EmptyState
                icon={<FileSearch className="h-5 w-5" />}
                title={reports.length === 0 ? 'No waste reports submitted yet' : 'No matching waste reports'}
                description={
                  reports.length === 0
                    ? 'Click New Waste Report to create a real record stored in Cloud Firestore.'
                    : 'Adjust your search query or clear filters to view other reports.'
                }
                actionLabel={reports.length === 0 ? 'Submit First Report' : 'Clear filters'}
                onAction={reports.length === 0 ? onOpenNewReport : resetFilters}
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
