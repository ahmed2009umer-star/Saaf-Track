import {Activity, FileWarning, UserCheck} from 'lucide-react';
import type {PublicWasteReport, ReportStatus, RoleRequest} from '../../types/saaftrack';
import {formatTimestamp} from '../../utils/metrics';
import {buildPublicActivityFeed} from '../../utils/wasteReporting';
import {Card, CardHeader} from '../ui/Card';
import {EmptyState, LoadingSkeleton} from '../ui/FeedbackStates';
import {StatusBadge} from '../ui/StatusBadge';

interface PublicActivityViewProps {
  reports: PublicWasteReport[];
  roleRequests: RoleRequest[];
  loading: boolean;
}

const REQ_STATUS_MAP = {
  pending: 'Pending',
  approved: 'Processed',
  rejected: 'Rejected',
} as const;

export function PublicActivityView({reports, roleRequests, loading}: PublicActivityViewProps) {
  const feed = buildPublicActivityFeed(reports, roleRequests);

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-[#17242B]">My Activity</h2>
        <p className="mt-1 text-[13.5px] text-[#68777D]">
          Chronological activity derived from your own submitted reports and portal access requests
        </p>
      </div>

      <Card>
        <CardHeader
          title={`Recent Activity (${feed.length})`}
          subtitle="Admin-wide audit logs remain strictly restricted to administrators"
        />
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : feed.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No activity recorded yet"
            description="Submit a waste report to start tracking your civic activity timeline."
          />
        ) : (
          <ol className="divide-y divide-[#EAF0F0]">
            {feed.map((item) => {
              const Icon = item.kind === 'report' ? FileWarning : UserCheck;
              return (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DDE6E5] bg-[#F4F7F6] text-[#158B84]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[#17242B]">{item.title}</div>
                      <div className="text-[12px] text-[#68777D] break-words">{item.detail}</div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <StatusBadge
                      status={
                        item.kind === 'report'
                          ? (item.status as ReportStatus)
                          : REQ_STATUS_MAP[item.status as keyof typeof REQ_STATUS_MAP] ?? 'Pending'
                      }
                    />
                    <span className="font-mono text-[11px] text-[#68777D]">
                      {formatTimestamp(item.createdAt)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
