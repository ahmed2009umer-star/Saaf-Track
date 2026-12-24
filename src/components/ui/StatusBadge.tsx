import type {
  CollectionTaskStatus,
  LifecycleStatus,
  PriorityLevel,
  ReportPriority,
  ReportStatus,
} from '../../types/saaftrack';
import {
  REPORT_PRIORITY_LABELS,
  REPORT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from '../../utils/constants';

interface StatusBadgeProps {
  status:
    | LifecycleStatus
    | ReportStatus
    | CollectionTaskStatus
    | 'Active'
    | 'Inactive'
    | 'On Leave'
    | 'Shift Off';
}

const statusStyles: Record<string, string> = {
  Pending: 'bg-[#FDF4E3] text-[#8A5809] border-[#F0B85B]/60',
  Verified: 'bg-[#E8FAF8] text-[#0E6B66] border-[#39D5CB]/60',
  Assigned: 'bg-[#EBF3FC] text-[#1D5392] border-[#96C0F0]',
  'In Progress': 'bg-[#E8FAF8] text-[#0E6B66] border-[#39D5CB]/70',
  Collected: 'bg-[#EEFBE2] text-[#285B0A] border-[#A6F56B]',
  Received: 'bg-[#E4F4F3] text-[#0D5F5B] border-[#6BCAC4]',
  Processed: 'bg-[#E8F6EC] text-[#1D6333] border-[#9BD6AE]',
  Rejected: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
  Cancelled: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
  Active: 'bg-[#EEFBE2] text-[#285B0A] border-[#A6F56B]',
  Inactive: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
  'On Leave': 'bg-[#FDF4E3] text-[#8A5809] border-[#F0B85B]/60',
  'Shift Off': 'bg-[#F0F4F4] text-[#55656B] border-[#D3DDDD]',
  submitted: 'bg-[#FDF4E3] text-[#8A5809] border-[#F0B85B]/70',
  under_review: 'bg-[#EBF3FC] text-[#1D5392] border-[#96C0F0]',
  verified: 'bg-[#E8FAF8] text-[#0E6B66] border-[#39D5CB]/70',
  rejected: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
  duplicate: 'bg-[#F0F4F4] text-[#55656B] border-[#D3DDDD]',
  collection_assigned: 'bg-[#EBF3FC] text-[#1D5392] border-[#96C0F0]',
  in_progress: 'bg-[#E8FAF8] text-[#0E6B66] border-[#39D5CB]/70',
  collected: 'bg-[#EEFBE2] text-[#285B0A] border-[#A6F56B]',
  in_transit: 'bg-[#E8FAF8] text-[#0E6B66] border-[#39D5CB]/80',
  facility_received: 'bg-[#E4F4F3] text-[#0D5F5B] border-[#6BCAC4]',
  completed: 'bg-[#E8F6EC] text-[#1D6333] border-[#9BD6AE]',
  cancelled: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
};

export function StatusBadge({status}: StatusBadgeProps) {
  const style = statusStyles[status] ?? 'bg-[#F0F4F4] text-[#55656B] border-[#DDE6E5]';
  const label =
    status in REPORT_STATUS_LABELS
      ? REPORT_STATUS_LABELS[status as ReportStatus]
      : status in TASK_STATUS_LABELS
        ? TASK_STATUS_LABELS[status as CollectionTaskStatus]
        : status;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-medium rounded-md border whitespace-nowrap ${style}`}
    >
      {label}
    </span>
  );
}

interface PriorityLabelProps {
  priority: PriorityLevel;
}

const priorityText: Record<PriorityLevel, string> = {
  High: 'text-[#A9322E]',
  Medium: 'text-[#8A5809]',
  Low: 'text-[#68777D]',
};

export function PriorityLabel({priority}: PriorityLabelProps) {
  return (
    <span className={`text-[12px] font-medium whitespace-nowrap ${priorityText[priority]}`}>
      {priority}
    </span>
  );
}

interface ReportPriorityBadgeProps {
  priority?: ReportPriority;
}

const reportPriorityStyles: Record<ReportPriority, string> = {
  high: 'bg-[#FDECEB] text-[#A9322E] border-[#E8ABA9]',
  medium: 'bg-[#FDF4E3] text-[#8A5809] border-[#F0B85B]/70',
  low: 'bg-[#F0F4F4] text-[#55656B] border-[#D3DDDD]',
};

export function ReportPriorityBadge({priority}: ReportPriorityBadgeProps) {
  if (!priority) {
    return <span className="text-[12px] text-[#86969B] whitespace-nowrap">Unset</span>;
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-medium rounded-md border whitespace-nowrap ${reportPriorityStyles[priority]}`}
    >
      {REPORT_PRIORITY_LABELS[priority]}
    </span>
  );
}
