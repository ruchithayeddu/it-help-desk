import React, { useState } from 'react';
import {
  Award,
  Bell,
  Building2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Gauge,
  Headphones,
  Inbox,
  LogOut,
  Menu,
  PlusSquare,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { getInitials } from '../lib/api';
import type { User } from '../types/helpdesk';

export type ViewId =
  | 'dashboard'
  | 'submit-ticket'
  | 'my-tickets'
  | 'assigned-tickets'
  | 'available-tickets'
  | 'performance'
  | 'all-tickets'
  | 'users'
  | 'departments'
  | 'reports'
  | 'notifications'
  | 'ticket-detail';

interface NavItem {
  id: ViewId;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: number;
  section?: string;
}

interface LayoutProps {
  user: User;
  activeView: ViewId;
  breadcrumb: string;
  unreadNotifications: number;
  onNavigate: (view: ViewId) => void;
  onLogout: () => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<User['role'], string> = {
  employee: 'Employee',
  technician: 'IT Technician',
  admin: 'Manager / Admin',
};

export function Layout({
  user,
  activeView,
  breadcrumb,
  unreadNotifications,
  onNavigate,
  onLogout,
  headerAction,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] =
    user.role === 'employee'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: Gauge, section: 'Workspace' },
          { id: 'submit-ticket', label: 'Submit Ticket', icon: PlusSquare },
          { id: 'my-tickets', label: 'My Tickets', icon: Ticket },
          { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications, section: 'Updates' },
        ]
      : user.role === 'technician'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: Gauge, section: 'Workspace' },
          { id: 'assigned-tickets', label: 'Assigned Tickets', icon: ClipboardCheck },
          { id: 'available-tickets', label: 'Open Queue', icon: Inbox },
          { id: 'performance', label: 'My Performance', icon: Award },
          { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications, section: 'Updates' },
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: Gauge, section: 'Workspace' },
          { id: 'all-tickets', label: 'All Tickets', icon: Ticket },
          { id: 'users', label: 'Users & Technicians', icon: Users },
          { id: 'departments', label: 'Departments', icon: Building2 },
          { id: 'reports', label: 'Reports', icon: FileSpreadsheet, section: 'Administration' },
          { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
        ];

  function handleNav(view: ViewId) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#193B5A] text-[#E2EBF2] w-[244px]">
      <div className="h-[58px] px-4 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-[30px] h-[30px] rounded-[4px] bg-[#319B91] flex items-center justify-center shrink-0">
            <Headphones size={16} className="text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-[13.5px] font-semibold text-white whitespace-nowrap">IT Helpdesk</div>
            <div className="text-[11px] text-[#9CB6CC] whitespace-nowrap">Support Management</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-[#C8D9E6] hover:text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 px-2.5 py-3 overflow-y-auto" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeView === item.id ||
            (activeView === 'ticket-detail' &&
              ((item.id === 'my-tickets' && user.role === 'employee') ||
                (item.id === 'assigned-tickets' && user.role === 'technician') ||
                (item.id === 'all-tickets' && user.role === 'admin')));
          return (
            <React.Fragment key={item.id}>
              {item.section && (
                <div className="px-2.5 pt-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#8BA7BF] first:pt-1">
                  {item.section}
                </div>
              )}
              <button
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 my-0.5 text-[13px] font-medium rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#224B70] text-white shadow-[inset_3px_0_0_#319B91]'
                    : 'text-[#C8D9E6] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon size={15} className={isActive ? 'text-[#5EC3B9] shrink-0' : 'text-[#93B2CA] shrink-0'} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-[#319B91] text-white rounded-[3px] tabular-nums shrink-0 leading-none">
                    {item.badge}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2.5">
        <a
          href="/api/xampp-package/download"
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium text-[#E2EBF2] bg-[#224B70] hover:bg-[#2A5882] rounded-[4px] transition-colors whitespace-nowrap"
        >
          <Download size={13} className="shrink-0" />
          <span className="truncate">Download PHP / XAMPP Zip</span>
        </a>

        <div className="pt-1">
          <div className="text-[12.5px] font-semibold text-white truncate">{user.full_name}</div>
          <div className="text-[11px] text-[#9CB6CC] truncate mb-2">{ROLE_LABELS[user.role]}</div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium text-[#D2E0EC] hover:text-white hover:bg-white/10 border border-white/20 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut size={13} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="print-root min-h-screen bg-[#F3F6F8] flex">
      {/* Desktop Deep Navy Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#193B5A]/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-[58px] bg-white border-b border-[#DCE3E8] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-[34px] h-[34px] inline-flex items-center justify-center text-[#263238] border border-[#DCE3E8] rounded-[4px] hover:bg-[#F3F6F8]"
              aria-label="Open navigation menu"
            >
              <Menu size={17} />
            </button>
            <h1 className="text-[15.5px] font-semibold text-[#193B5A] truncate">{breadcrumb}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={() => handleNav('notifications')}
              className="relative w-[34px] h-[34px] inline-flex items-center justify-center text-[#263238] bg-white border border-[#DCE3E8] hover:bg-[#F3F6F8] rounded-[4px] transition-colors cursor-pointer"
              aria-label={`Notifications (${unreadNotifications} unread)`}
            >
              <Bell size={16} />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-[3px] bg-[#319B91] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 pl-3 border-l border-[#DCE3E8]">
              <div className="w-[32px] h-[32px] rounded-[4px] bg-[#193B5A] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                {getInitials(user.full_name)}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-[12.5px] font-semibold text-[#263238] whitespace-nowrap">{user.full_name}</div>
                <div className="text-[11px] text-[#718096] whitespace-nowrap">{ROLE_LABELS[user.role]}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1380px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
