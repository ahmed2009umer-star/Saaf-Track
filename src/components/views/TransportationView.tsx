import {useMemo} from 'react';
import {CheckCircle2, Scale, Truck} from 'lucide-react';
import type {Facility, UserRole} from '../../types/saaftrack';
import {
  computeCollectorTaskMetrics,
  filterTasksForCollector,
} from '../../utils/collectorWorkflow';
import {REPORT_CATEGORY_LABELS} from '../../utils/constants';
import {formatTimestamp} from '../../utils/metrics';
import type {Step5CollectionTask} from '../../utils/wasteWorkflow';
import {Card, MetricCard} from '../ui/Card';
import {DataTable, type DataTableColumn} from '../ui/DataTable';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {StatusBadge} from '../ui/StatusBadge';

interface TransportationViewProps {
  userRole: UserRole;
  currentUserUid: string;
  tasks: Step5CollectionTask[];
  facilities: Facility[];
  loading: boolean;
}

export function TransportationView({
  userRole,
  currentUserUid,
  tasks,
  facilities,
  loading,
}: TransportationViewProps) {
  const scopedTasks = useMemo(
    () => (userRole === 'collector' ? filterTasksForCollector(tasks, currentUserUid) : tasks),
    [tasks, userRole, currentUserUid]
  );

  const facilityMap = useMemo(() => {
    const map = new Map<string, Facility>();
    for (const f of facilities) {
      map.set(f.id, f);
    }
    return map;
  }, [facilities]);

  const metrics = useMemo(() => computeCollectorTaskMetrics(scopedTasks), [scopedTasks]);

  const columns: DataTableColumn<Step5CollectionTask>[] = [
    {
      key: 'id',
      header: 'Task / Report',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-mono text-[12px] font-medium text-[#101D24]">
            {row.id.slice(0, 14)}
          </div>
          <div className="font-mono text-[11px] text-[#68777D]">{row.reportId.slice(0, 12)}</div>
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
      key: 'route',
      header: 'Pickup Zone & Category',
      render: (row) => (
        <div>
          <div className="font-medium text-[#17242B]">
            {row.area} · District {row.district}
          </div>
          <div className="text-[12px] text-[#68777D]">
            {REPORT_CATEGORY_LABELS[row.wasteCategory] ?? row.wasteCategory}
          </div>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (row) => (
        <span className="font-mono text-[12px] text-[#45565D] whitespace-nowrap">
          {row.vehicleLabel || '—'}
        </span>
      ),
    },
    {
      key: 'facility',
      header: 'Target Facility',
      render: (row) => {
        if (!row.targetFacilityId) {
          return <span className="text-[12px] text-[#86969B]">Unassigned</span>;
        }
        const fac = userRole === 'admin' ? facilityMap.get(row.targetFacilityId) : undefined;
        return (
          <div className="text-[12px]">
            {fac ? (
              <>
                <div className="text-[#17242B] font-medium">{fac.name}</div>
                <div className="font-mono text-[11px] text-[#68777D]">{row.targetFacilityId}</div>
              </>
            ) : (
              <span className="font-mono text-[#45565D]">{row.targetFacilityId}</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'weight',
      header: 'Collected (kg)',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-[12px] text-[#17242B] tabular-nums whitespace-nowrap">
          {typeof row.collectedWeightKg === 'number' && row.collectedWeightKg > 0
            ? `${row.collectedWeightKg.toLocaleString()} kg`
            : '—'}
        </span>
      ),
    },
    {
      key: 'transitAt',
      header: 'Last Step Time',
      render: (row) => (
        <span className="font-mono text-[11.5px] text-[#68777D] whitespace-nowrap">
          {formatTimestamp(
            row.facilityReceivedAt ?? row.transitStartedAt ?? row.collectedAt ?? row.collectionStartedAt ?? row.createdAt
          )}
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
          Transportation
        </h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Live collection, actual collected weight, and in-transit status from Cloud Firestore — no
          simulated vehicles or fake routes
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Dispatches"
          value={String(metrics.total)}
          helperText="assigned tasks in Firestore"
          accent="deep"
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label="Collected"
          value={String(metrics.collected)}
          deltaTone="teal"
          helperText="awaiting departure"
          accent="teal"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="In Transit"
          value={String(metrics.inTransit)}
          deltaTone="warning"
          helperText="en route to facility"
          accent="golden"
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label="Confirmed Load"
          value={`${metrics.totalCollectedKg.toLocaleString()} kg`}
          helperText="actual collected weight"
          accent="lime"
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      <Card padding="none">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <DataTable
            caption="Active transportation assignments"
            columns={columns}
            rows={scopedTasks}
            emptyState={
              <EmptyState
                icon={<Truck className="h-5 w-5" />}
                title="No active transport assignments"
                description="Dispatch entries appear automatically when verified waste reports are assigned to eligible collectors."
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
