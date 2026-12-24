import {
  ArrowRight,
  ClipboardList,
  FileWarning,
  Recycle,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  Warehouse,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CollectionTask,
  FacilityReceipt,
  NavSectionId,
  ProcessingRecord,
  RoleRequest,
  UserProfile,
  UserRole,
  WasteReport,
} from '../../types/saaftrack';
import {computeLifecycleMetrics, formatKg, formatTimestamp} from '../../utils/metrics';
import {computeAdminUserMetrics} from '../../utils/userManagement';
import {Button} from '../ui/Button';
import {Card, CardHeader, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {PriorityLabel, StatusBadge} from '../ui/StatusBadge';

interface OverviewViewProps {
  userRole: UserRole;
  reports: WasteReport[];
  tasks: CollectionTask[];
  receipts: FacilityReceipt[];
  processingRecords: ProcessingRecord[];
  users?: UserProfile[];
  roleRequests?: RoleRequest[];
  loading: boolean;
  onNavigate: (section: NavSectionId) => void;
  onSelectReport: (report: WasteReport) => void;
  onOpenNewReport: () => void;
}

export function OverviewView({
  userRole,
  reports,
  tasks,
  receipts,
  processingRecords,
  users = [],
  roleRequests = [],
  loading,
  onNavigate,
  onSelectReport,
  onOpenNewReport,
}: OverviewViewProps) {
  const m = computeLifecycleMetrics(reports, tasks, receipts, processingRecords);
  const userMetrics = computeAdminUserMetrics(users, roleRequests);

  const stageChartData = [
    {stage: 'Estimated', kg: m.estimatedWasteKg},
    {stage: 'Collected', kg: m.collectedWasteKg},
    {stage: 'Received', kg: m.receivedWasteKg},
    {stage: 'Recycled', kg: m.recycledWasteKg},
    {stage: 'Composted', kg: m.compostedWasteKg},
    {stage: 'Disposed', kg: m.disposedWasteKg},
  ];
  const hasAnyWeight = stageChartData.some((d) => d.kg > 0);

  const columns: DataTableColumn<WasteReport>[] = [
    {
      key: 'id',
      header: 'Report ID',
      render: (row) => (
        <span className="font-mono text-[12px] font-medium text-[#101D24] whitespace-nowrap">
          {row.id}
        </span>
      ),
    },
    {
      key: 'location',
      header: 'Location & Category',
      render: (row) => (
        <div className="min-w-[190px]">
          <div className="font-medium text-[#17242B]">{row.category}</div>
          <div className="text-[12px] text-[#68777D]">
            {row.area} · District {row.district}
          </div>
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
      key: 'createdAt',
      header: 'Logged',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'weight',
      header: 'Estimated (kg)',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12.5px] whitespace-nowrap">
          {formatKg(row.estimatedWeightKg)}
        </span>
      ),
    },
  ];

  const lifecycleLinks: {id: string; label: string; detail: string; target: NavSectionId; icon: typeof FileWarning}[] = [
    {id: '01', label: 'Reports', detail: `${m.reportedCount} logged`, target: 'reports', icon: FileWarning},
    ...(userRole === 'admin' || userRole === 'collector'
      ? [{id: '02', label: 'Collection', detail: `${m.collectedTasksCount} collected`, target: 'tasks' as NavSectionId, icon: ClipboardList}]
      : []),
    ...(userRole === 'admin' || userRole === 'collector'
      ? [{id: '03', label: 'Transport', detail: `${tasks.length} assigned`, target: 'transportation' as NavSectionId, icon: Truck}]
      : []),
    ...(userRole === 'admin' || userRole === 'facility_operator'
      ? [{id: '04', label: 'Receipts', detail: `${m.receivedReceiptsCount} received`, target: (userRole === 'admin' ? 'facility_receipts' : 'stations') as NavSectionId, icon: Warehouse}]
      : []),
    ...(userRole === 'admin' || userRole === 'facility_operator'
      ? [{id: '05', label: 'Processing', detail: formatKg(m.recycledWasteKg + m.compostedWasteKg), target: 'recycling' as NavSectionId, icon: Recycle}]
      : []),
    ...(userRole === 'admin' || userRole === 'facility_operator'
      ? [{id: '06', label: 'Disposal', detail: formatKg(m.disposedWasteKg), target: 'disposal' as NavSectionId, icon: ShieldCheck}]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">
            Waste Lifecycle Overview
          </h2>
          <p className="mt-1 text-[13.5px] text-[#68777D]">
            Live Firestore metrics in kilograms · Estimated, collected, received, and processed weights tracked separately
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigate('analytics')}>
            View Analytics
          </Button>
          <Button
            variant="lime"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            onClick={() => onNavigate('reports')}
          >
            Waste Reports
          </Button>
        </div>
      </div>

      {/* Separated Lifecycle KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Estimated Waste (Reported)"
          value={formatKg(m.estimatedWasteKg)}
          delta={`${m.reportedCount} reports`}
          deltaTone="warning"
          helperText={`${m.pendingReportsCount} pending · unverified`}
          accent="golden"
          icon={<FileWarning className="h-4 w-4" />}
        />
        <MetricCard
          label="Collected Waste (Confirmed)"
          value={formatKg(m.collectedWasteKg)}
          delta={`${m.collectedTasksCount} tasks`}
          deltaTone="teal"
          helperText="logged by collectors"
          accent="teal"
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label="Facility-Received Waste"
          value={formatKg(m.receivedWasteKg)}
          delta={`${m.receivedReceiptsCount} receipts`}
          deltaTone="neutral"
          helperText="confirmed at gate"
          accent="deep"
          icon={<Warehouse className="h-4 w-4" />}
        />
        <MetricCard
          label="Recycled + Composted"
          value={formatKg(m.recycledWasteKg + m.compostedWasteKg)}
          delta={`${formatKg(m.disposedWasteKg)} disposed`}
          deltaTone="positive"
          helperText="processed records only"
          accent="lime"
          icon={<Recycle className="h-4 w-4" />}
        />
      </div>

      {userRole === 'admin' && (
        <Card padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14.5px] font-semibold text-[#17242B]">
                Users &amp; Role Access Summary
              </h3>
              <p className="text-[12px] text-[#68777D]">
                Live counts from Firestore <code className="font-mono">users</code> and{' '}
                <code className="font-mono">roleRequests</code> collections
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('teams')}>
              Manage Users &amp; Roles
            </Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              {
                label: 'Total Users',
                value: userMetrics.totalUsers,
                icon: Users,
                tone: 'text-[#101D24]',
              },
              {
                label: 'Public Users',
                value: userMetrics.publicUsers,
                icon: Users,
                tone: 'text-[#45565D]',
              },
              {
                label: 'Active Collectors',
                value: userMetrics.activeCollectors,
                icon: Truck,
                tone: 'text-[#0E6B66]',
              },
              {
                label: 'Active Operators',
                value: userMetrics.activeFacilityOperators,
                icon: Warehouse,
                tone: 'text-[#8A5809]',
              },
              {
                label: 'Pending Requests',
                value: userMetrics.pendingRoleRequests,
                icon: UserCheck,
                tone: userMetrics.pendingRoleRequests > 0 ? 'text-[#8A5809]' : 'text-[#68777D]',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate('teams')}
                  className="rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] px-3.5 py-3 text-left transition-colors hover:border-[#39D5CB] hover:bg-[#FFFFFF] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] text-[#68777D]">
                    <span>{item.label}</span>
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                  </div>
                  <div className={`mt-1 text-[22px] font-semibold tabular-nums ${item.tone}`}>
                    {item.value}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* Lifecycle Stage Links */}
      <Card padding="md">
        <CardHeader
          title="Accessible Lifecycle Stages"
          subtitle="Stages shown reflect your authenticated Firestore role permissions"
          className="mb-3"
        />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {lifecycleLinks.map((stage) => {
            const Icon = stage.icon;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => onNavigate(stage.target)}
                className="group flex flex-col items-start gap-2 rounded-lg border border-[#DDE6E5] bg-[#FAFDFC] p-3 text-left transition-colors hover:border-[#39D5CB] hover:bg-[#FFFFFF] cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-[11px] text-[#68777D]">{stage.id}</span>
                  <Icon className="h-4 w-4 text-[#158B84] group-hover:text-[#101D24]" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold text-[#17242B]">{stage.label}</div>
                  <div className="text-[11.5px] font-mono text-[#68777D] tabular-nums">
                    {stage.detail}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Weight Separation Bar Chart */}
      <Card>
        <CardHeader
          title="Lifecycle Weight Breakdown (kg)"
          subtitle="Calculated strictly from available Firestore records — never mixes unverified estimates with confirmed processing"
        />
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : !hasAnyWeight ? (
          <EmptyState
            icon={<Recycle className="h-5 w-5" />}
            title="No verified weight records yet"
            description="Submit a waste report to begin logging real records in Cloud Firestore. Values stay at 0 kg until recorded."
            actionLabel="Submit First Report"
            onAction={onOpenNewReport}
          />
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageChartData} margin={{top: 8, right: 12, left: 0, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EEED" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{fill: '#68777D', fontSize: 12}}
                  axisLine={{stroke: '#DDE6E5'}}
                  tickLine={false}
                />
                <YAxis
                  tick={{fill: '#68777D', fontSize: 12}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [formatKg(Number(v)), 'Recorded']}
                  contentStyle={{
                    backgroundColor: '#101D24',
                    border: '1px solid #233640',
                    borderRadius: '8px',
                    color: '#EAF0F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="kg" name="Weight (kg)" fill="#39D5CB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Recent Reports Table */}
      <Card padding="none">
        <div className="px-5 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#17242B]">
              {userRole === 'admin' ? 'Recent Waste Reports' : 'My Waste Reports'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#68777D]">
              Live records from Cloud Firestore scoped to your permissions
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('reports')}>
            View All Reports
          </Button>
        </div>
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Firestore waste reports"
            columns={columns}
            rows={reports.slice(0, 6)}
            onRowClick={onSelectReport}
            emptyState={
              <EmptyState
                icon={<FileWarning className="h-5 w-5" />}
                title="No waste reports found"
                description="Create your first report with district, area, description, and optional browser GPS coordinates."
                actionLabel="Submit Report"
                onAction={onOpenNewReport}
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
