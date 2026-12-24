import {ArrowRight, CheckCircle2, Clock, FileWarning, Plus, ShieldCheck} from 'lucide-react';
import type {NavSectionId, PublicWasteReport} from '../../types/saaftrack';
import {REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import {computePublicReportMetrics} from '../../utils/wasteReporting';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {StatusBadge} from '../ui/StatusBadge';

interface PublicDashboardViewProps {
  userName: string;
  reports: PublicWasteReport[];
  loading: boolean;
  onNavigate: (section: NavSectionId) => void;
  onSelectReport: (report: PublicWasteReport) => void;
}

export function PublicDashboardView({
  userName,
  reports,
  loading,
  onNavigate,
  onSelectReport,
}: PublicDashboardViewProps) {
  const m = computePublicReportMetrics(reports);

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
      header: 'Category & Area',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">
            {REPORT_CATEGORY_LABELS[row.category] ?? row.category}
          </div>
          <div className="text-[12px] text-[#68777D]">
            {row.area} · District {row.district}
          </div>
        </div>
      ),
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
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Public Overview
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Welcome, {userName} · Live counts calculated strictly from your own Firestore waste
            reports
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigate('my_activity')}>
            My Activity
          </Button>
          <Button
            variant="lime"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => onNavigate('report_garbage')}
          >
            Report Garbage
          </Button>
        </div>
      </div>

      {/* Real Firestore Public Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="My Total Reports"
          value={String(m.total)}
          helperText="all submitted records"
          accent="deep"
          icon={<FileWarning className="h-4 w-4" />}
        />
        <MetricCard
          label="My Submitted Reports"
          value={String(m.submitted)}
          helperText="awaiting admin intake"
          accent="golden"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="My Verified Reports"
          value={String(m.verified)}
          helperText="verified or progressing"
          accent="teal"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="My Completed Reports"
          value={String(m.completed)}
          helperText="closed lifecycle"
          accent="lime"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* Recent Reports */}
      <Card padding="none">
        <div className="px-5 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
          <CardHeader
            title="My Recent Reports"
            subtitle="Only records linked to your authenticated UID are visible here"
            className="mb-0"
          />
          <Button
            variant="secondary"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            onClick={() => onNavigate('reports')}
          >
            View All My Reports
          </Button>
        </div>
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="My recent waste reports"
            columns={columns}
            rows={reports.slice(0, 5)}
            onRowClick={onSelectReport}
            emptyState={
              <EmptyState
                icon={<FileWarning className="h-5 w-5" />}
                title="No reports submitted yet"
                description="Use Report Garbage to log a waste location in Karachi. Your counts remain at 0 until you submit a report."
                actionLabel="Report Garbage"
                onAction={() => onNavigate('report_garbage')}
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
