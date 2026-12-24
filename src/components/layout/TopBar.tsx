import {Menu, Plus, RefreshCw} from 'lucide-react';
import type {NavSectionId, UserRole} from '../../types/saaftrack';
import {ROLE_LABELS} from '../../utils/constants';
import {Avatar} from '../ui/Avatar';
import {Button} from '../ui/Button';

interface TopBarProps {
  activeSection: NavSectionId;
  userName: string;
  userPhotoUrl?: string | null;
  userRole: UserRole;
  refreshing: boolean;
  onOpenMobileMenu: () => void;
  onOpenNewReport: () => void;
  onRefresh: () => void;
  onOpenProfile: () => void;
}

const sectionMeta: Record<NavSectionId, {title: string; group: string}> = {
  overview: {title: 'Overview', group: 'Operations'},
  report_garbage: {title: 'Report Garbage', group: 'Public Portal'},
  reports: {title: 'Waste Reports', group: 'Operations'},
  my_activity: {title: 'My Activity', group: 'Public Portal'},
  tasks: {title: 'Collection Tasks', group: 'Operations'},
  transportation: {title: 'Transportation', group: 'Operations'},
  stations: {title: 'Transfer Stations', group: 'Facilities & Lifecycle'},
  facility_receipts: {title: 'Facility Receipts', group: 'Facilities & Lifecycle'},
  recycling: {title: 'Recycling & Processing', group: 'Facilities & Lifecycle'},
  disposal: {title: 'Disposal Records', group: 'Facilities & Lifecycle'},
  analytics: {title: 'Waste Analytics', group: 'Intelligence & Admin'},
  teams: {title: 'Users & Teams', group: 'Intelligence & Admin'},
  settings: {title: 'Settings', group: 'Intelligence & Admin'},
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'ST';
}

export function TopBar({
  activeSection,
  userName,
  userPhotoUrl,
  userRole,
  refreshing,
  onOpenMobileMenu,
  onOpenNewReport,
  onRefresh,
  onOpenProfile,
}: TopBarProps) {
  const meta = sectionMeta[activeSection];

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#FFFFFF] border-b border-[#DDE6E5] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDE6E5] text-[#17242B] hover:bg-[#F4F7F6] shrink-0 cursor-pointer"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>

        <div className="flex items-center gap-2 min-w-0 text-[13.5px]">
          <span className="hidden sm:inline text-[#68777D] whitespace-nowrap">{meta.group}</span>
          <span className="hidden sm:inline text-[#B8C7C5]" aria-hidden="true">/</span>
          <h1 className="text-[15px] font-semibold text-[#17242B] truncate whitespace-nowrap">
            {activeSection === 'teams' && userRole !== 'admin'
              ? 'My Profile'
              : activeSection === 'overview' && userRole === 'public_user'
                ? 'Public Overview'
                : activeSection === 'reports' && userRole === 'public_user'
                  ? 'My Reports'
                  : activeSection === 'reports' && userRole === 'admin'
                    ? 'Incoming Reports'
                    : activeSection === 'recycling' && userRole === 'facility_operator'
                      ? 'Waste Processing'
                      : activeSection === 'recycling' && userRole === 'admin'
                        ? 'Processing & Disposal'
                        : meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh Firestore data"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDE6E5] bg-[#FFFFFF] text-[#17242B] hover:bg-[#F4F7F6] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>

        {userRole === 'public_user' && (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4 text-[#A6F56B]" />}
            onClick={onOpenNewReport}
          >
            <span className="hidden sm:inline">Report Garbage</span>
            <span className="sm:hidden">Report</span>
          </Button>
        )}

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile"
          className="inline-flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-[#F4F7F6] transition-colors cursor-pointer"
        >
          <Avatar
            src={userPhotoUrl ?? undefined}
            alt={userName}
            initials={getInitials(userName)}
            size="sm"
          />
          <span className="hidden md:block text-left leading-tight">
            <span className="block text-[12.5px] font-medium text-[#17242B] whitespace-nowrap max-w-[140px] truncate">
              {userName}
            </span>
            <span className="block text-[11px] text-[#68777D] whitespace-nowrap">
              {ROLE_LABELS[userRole]}
            </span>
          </span>
        </button>
      </div>
    </header>
  );
}
