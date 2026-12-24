import {
  Activity,
  BarChart3,
  ClipboardCheck,
  FileWarning,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Recycle,
  Repeat2,
  Settings,
  ShieldAlert,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import type {NavSectionId, PortalId, UserRole} from '../../types/saaftrack';
import {ROLE_LABELS} from '../../utils/constants';
import {PORTAL_CONFIG} from '../../utils/portalAuth';
import {SaafTrackLogo} from '../ui/SaafTrackLogo';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface SidebarProps {
  activeSection: NavSectionId;
  activePortal: PortalId;
  onSelect: (id: NavSectionId) => void;
  pendingReportsCount: number;
  pendingRoleRequestsCount: number;
  userRole: UserRole;
  onSwitchPortal: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  activePortal,
  onSelect,
  pendingReportsCount,
  pendingRoleRequestsCount,
  userRole,
  onSwitchPortal,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const groups: NavGroup[] =
    userRole === 'public_user'
      ? [
          {
            label: 'Public Portal',
            items: [
              {id: 'overview', label: 'Public Overview', icon: LayoutDashboard},
              {id: 'report_garbage', label: 'Report Garbage', icon: PlusCircle},
              {
                id: 'reports',
                label: 'My Reports',
                icon: FileWarning,
                badge: pendingReportsCount > 0 ? pendingReportsCount : undefined,
              },
              {id: 'my_activity', label: 'My Activity', icon: Activity},
            ],
          },
          {
            label: 'Account',
            items: [{id: 'teams', label: 'My Profile', icon: Users}],
          },
        ]
      : [
          {
            label: 'Operations',
            items: [
              {id: 'overview', label: 'Overview', icon: LayoutDashboard},
              ...(userRole === 'admin'
                ? [
                    {
                      id: 'reports' as NavSectionId,
                      label: 'Incoming Reports',
                      icon: FileWarning,
                      badge: pendingReportsCount > 0 ? pendingReportsCount : undefined,
                    },
                  ]
                : []),
              ...(userRole === 'admin' || userRole === 'collector'
                ? [{id: 'tasks' as NavSectionId, label: 'Collection Tasks', icon: ClipboardCheck}]
                : []),
              ...(userRole === 'admin' || userRole === 'collector'
                ? [{id: 'transportation' as NavSectionId, label: 'Transportation', icon: Truck}]
                : []),
            ],
          },
          ...(userRole === 'admin' || userRole === 'facility_operator'
            ? [
                {
                  label: 'Facilities & Lifecycle',
                  items: [
                    {
                      id: 'stations' as NavSectionId,
                      label: userRole === 'facility_operator' ? 'Facility Receiving' : 'Transfer Stations',
                      icon: Warehouse,
                    },
                    ...(userRole === 'admin'
                      ? [{id: 'facility_receipts' as NavSectionId, label: 'Facility Receipts', icon: ClipboardCheck}]
                      : []),
                    {
                      id: 'recycling' as NavSectionId,
                      label: userRole === 'facility_operator' ? 'Waste Processing' : 'Processing & Disposal',
                      icon: Recycle,
                    },
                    {id: 'disposal' as NavSectionId, label: 'Disposal Records', icon: ShieldAlert},
                  ],
                },
              ]
            : []),
          {
            label: 'Intelligence & Admin',
            items: [
              {id: 'analytics', label: 'Waste Analytics', icon: BarChart3},
              {
                id: 'teams',
                label: userRole === 'admin' ? 'Roles & Access' : 'My Profile',
                icon: Users,
                badge:
                  userRole === 'admin' && pendingRoleRequestsCount > 0
                    ? pendingRoleRequestsCount
                    : undefined,
              },
              {id: 'settings', label: 'Settings', icon: Settings},
            ],
          },
        ];

  const handleNavigate = (id: NavSectionId) => {
    onSelect(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[#101D24] text-[#EAF0F0]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-[#1E313B]">
        <SaafTrackLogo tone="light" />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-[#8FA3AC] hover:bg-[#1A2D37] hover:text-[#FFFFFF] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav aria-label="Primary navigation" className="sidebar-scroll flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {groups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-[11px] font-medium text-[#7A909A]">
              {group.label}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#A6F56B] cursor-pointer ${
                        isActive
                          ? 'bg-[#192D37] text-[#FFFFFF]'
                          : 'text-[#9FB2BA] hover:bg-[#162730] hover:text-[#EAF0F0]'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#A6F56B]"
                        />
                      )}
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#A6F56B]'
                            : 'text-[#7F959F] group-hover:text-[#EAF0F0]'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate whitespace-nowrap flex-1 text-left">
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums bg-[#F0B85B]/15 text-[#F0B85B]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Role Context, Switch Portal & Sign Out */}
      <div className="px-4 py-4 border-t border-[#1E313B] space-y-2">
        <div className="px-1 text-[11.5px] text-[#7F959F]">
          <div>{PORTAL_CONFIG[activePortal].shortTitle} Portal</div>
          <div className="font-medium text-[#A6F56B]">{ROLE_LABELS[userRole]}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onSwitchPortal();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#9FB2BA] hover:bg-[#1A2D37] hover:text-[#FFFFFF] transition-colors cursor-pointer"
        >
          <Repeat2 className="h-4 w-4 shrink-0" />
          <span>Switch Portal</span>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#9FB2BA] hover:bg-[#1A2D37] hover:text-[#FFFFFF] transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-[260px] lg:shrink-0 h-screen sticky top-0 border-r border-[#1E313B]">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#101D24]/60"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-[260px] max-w-[82vw] h-full">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
