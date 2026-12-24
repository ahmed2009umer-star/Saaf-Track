import {ShieldAlert} from 'lucide-react';
import type {ProcessingRecord} from '../../types/saaftrack';
import {REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {Card, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {StatusBadge} from '../ui/StatusBadge';

interface DisposalRecordsViewProps {
  records: ProcessingRecord[];
  loading: boolean;
}

function formatExactKg(value?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0 kg';
  return `${Number(value.toFixed(3)).toLocaleString('en-US')} kg`;
}

export function DisposalRecordsView({records, loading}: DisposalRecordsViewProps) {
  const disposalRecords = records.filter(
    (r) => r.processType === 'Final Disposal' || r.disposedWeightKg > 0
  );
  const confirmedDisposedKg = disposalRecords
    .filter((r) => r.status === 'Processed')
    .reduce((sum, r) => sum + r.disposedWeightKg, 0);

  const columns: DataTableColumn<ProcessingRecord>[] = [
    {
      key: 'id',
      header: 'Record / Receipt',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">{row.id}</div>
          <div className="font-mono text-[11px] text-[#68777D]">
            {row.receiptId ?? 'Direct'}
            {row.taskId ? ` · ${row.taskId}` : ''}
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
            {REPORT_CATEGORY_LABELS[row.category as keyof typeof REPORT_CATEGORY_LABELS] ?? row.category}{' '}
            · {row.processType}
          </div>
        </div>
      ),
    },
    {
      key: 'disposed',
      header: 'Disposed (kg)',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] font-medium text-[#17242B]">
          {formatExactKg(row.disposedWeightKg)}
        </span>
      ),
    },
    {
      key: 'date',
      header: 'Completed At',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D]">
          {formatTimestamp(row.completedAt ?? row.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
          Disposal Records
        </h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Final disposed waste weights extracted strictly from confirmed Firestore processing records
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <MetricCard
          label="Confirmed Final Disposal"
          value={formatExactKg(confirmedDisposedKg)}
          helperText="in kilograms from processed records"
          accent="deep"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <MetricCard
          label="Disposal Log Entries"
          value={String(disposalRecords.length)}
          helperText="matching records in Firestore"
          accent="golden"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      <Card padding="none">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Final disposal records"
            columns={columns}
            rows={disposalRecords}
            emptyState={
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No disposal records logged yet"
                description="Final disposal weights appear here when a processing record logs disposed kilograms."
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
