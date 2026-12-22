import React, { useCallback, useEffect, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminDepartmentsView } from './components/AdminDepartmentsView';
import { AdminReportsView } from './components/AdminReportsView';
import { AdminUsersView } from './components/AdminUsersView';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { Layout, type ViewId } from './components/Layout';
import { NotificationsView } from './components/NotificationsView';
import { SubmitTicketView } from './components/SubmitTicketView';
import { TechnicianDashboard } from './components/TechnicianDashboard';
import { TechnicianPerformanceView } from './components/TechnicianPerformanceView';
import { TicketDetailView } from './components/TicketDetailView';
import { TicketTable } from './components/TicketTable';
import { apiRequest, setAuthTokens } from './lib/api';
import type { Ticket, User } from './types/helpdesk';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<ViewId>('dashboard');
  const [previousView, setPreviousView] = useState<ViewId>('dashboard');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);

  // Filter presets passed when clicking dashboard KPI cards
  const [ticketFilterStatus, setTicketFilterStatus] = useState<string>('All');
  const [ticketFilterOverdue, setTicketFilterOverdue] = useState<boolean>(false);
  const [ticketFilterUnassigned, setTicketFilterUnassigned] = useState<boolean>(false);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount);
    } catch {
      // ignore if session ended
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void refreshUnread();
    const interval = setInterval(() => {
      void refreshUnread();
    }, 30000);
    return () => clearInterval(interval);
  }, [user, refreshUnread]);

  function handleAuthenticated(authenticatedUser: User) {
    setUser(authenticatedUser);
    setView('dashboard');
    setPreviousView('dashboard');
    setSelectedTicketId(null);
    setTicketFilterStatus('All');
    setTicketFilterOverdue(false);
    setTicketFilterUnassigned(false);
    setRefreshToken((n) => n + 1);
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local auth regardless
    }
    setAuthTokens(null, null);
    setUser(null);
    setUnreadNotifications(0);
    setSelectedTicketId(null);
    setView('dashboard');
  }

  function handleNavigate(nextView: ViewId) {
    if (nextView === 'all-tickets' || nextView === 'my-tickets' || nextView === 'assigned-tickets') {
      setTicketFilterStatus('All');
      setTicketFilterOverdue(false);
      setTicketFilterUnassigned(false);
    }
    setView(nextView);
    setRefreshToken((n) => n + 1);
  }

  function openTicket(ticketId: number) {
    if (view !== 'ticket-detail') {
      setPreviousView(view);
    }
    setSelectedTicketId(ticketId);
    setView('ticket-detail');
  }

  function handleTicketSubmitted(ticket: Ticket) {
    setRefreshToken((n) => n + 1);
    void refreshUnread();
    openTicket(ticket.id);
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const breadcrumbs: Record<ViewId, string> = {
    dashboard: 'Dashboard',
    'submit-ticket': 'Submit Ticket',
    'my-tickets': 'My Tickets',
    'assigned-tickets': 'Assigned Tickets',
    'available-tickets': 'Open Queue',
    performance: 'My Performance',
    'all-tickets': 'All Tickets',
    users: 'Users & Technicians',
    departments: 'Departments',
    reports: 'Reports & Efficiency',
    notifications: 'Notifications',
    'ticket-detail': selectedTicketId ? `Ticket Details` : 'Ticket',
  };

  const headerAction =
    user.role === 'employee' && view !== 'submit-ticket' ? (
      <button
        type="button"
        onClick={() => handleNavigate('submit-ticket')}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer whitespace-nowrap"
      >
        <PlusCircle size={14} /> New Ticket
      </button>
    ) : undefined;

  return (
    <Layout
      user={user}
      activeView={view}
      breadcrumb={breadcrumbs[view]}
      unreadNotifications={unreadNotifications}
      onNavigate={handleNavigate}
      onLogout={() => void handleLogout()}
      headerAction={headerAction}
    >
      {view === 'dashboard' && user.role === 'employee' && (
        <EmployeeDashboard
          user={user}
          refreshToken={refreshToken}
          onCreateTicket={() => handleNavigate('submit-ticket')}
          onSelectTicket={openTicket}
          onViewAll={(status = 'All') => {
            setTicketFilterStatus(status);
            setView('my-tickets');
          }}
        />
      )}

      {view === 'dashboard' && user.role === 'technician' && (
        <TechnicianDashboard
          user={user}
          refreshToken={refreshToken}
          onSelectTicket={openTicket}
          onViewAssigned={(status = 'All') => {
            setTicketFilterStatus(status);
            setView('assigned-tickets');
          }}
          onViewQueue={() => handleNavigate('available-tickets')}
        />
      )}

      {view === 'dashboard' && user.role === 'admin' && (
        <AdminDashboard
          refreshToken={refreshToken}
          onSelectTicket={openTicket}
          onNavigateReports={() => handleNavigate('reports')}
          onNavigateTickets={(opts) => {
            setTicketFilterStatus(opts?.status ?? 'All');
            setTicketFilterOverdue(Boolean(opts?.overdue));
            setTicketFilterUnassigned(Boolean(opts?.unassigned));
            setView('all-tickets');
          }}
        />
      )}

      {view === 'submit-ticket' && user.role === 'employee' && (
        <SubmitTicketView
          user={user}
          onSubmitted={handleTicketSubmitted}
          onCancel={() => handleNavigate('dashboard')}
        />
      )}

      {view === 'my-tickets' && user.role === 'employee' && (
        <TicketTable
          role="employee"
          title="My Support Tickets"
          description="Track status updates, view technician resolutions, reopen eligible tickets, and submit feedback."
          initialStatus={ticketFilterStatus}
          onSelectTicket={openTicket}
          onCreateTicket={() => handleNavigate('submit-ticket')}
          refreshToken={refreshToken}
        />
      )}

      {view === 'assigned-tickets' && user.role === 'technician' && (
        <TicketTable
          role="technician"
          scope="assigned"
          title="My Assigned Tickets"
          description="Tickets currently owned by you. Click any ticket to update status, add notes, or resolve."
          initialStatus={ticketFilterStatus}
          onSelectTicket={openTicket}
          refreshToken={refreshToken}
        />
      )}

      {view === 'available-tickets' && user.role === 'technician' && (
        <TicketTable
          role="technician"
          scope="available"
          title="Available Open Queue"
          description="Unassigned open support tickets available to accept into your workload."
          onSelectTicket={openTicket}
          refreshToken={refreshToken}
        />
      )}

      {view === 'performance' && user.role === 'technician' && (
        <TechnicianPerformanceView onSelectTicket={openTicket} />
      )}

      {view === 'all-tickets' && user.role === 'admin' && (
        <TicketTable
          role="admin"
          title="All Support Tickets"
          description="Monitor every ticket across departments, assign or reassign technicians, and track SLA deadlines."
          initialStatus={ticketFilterStatus}
          initialOverdue={ticketFilterOverdue}
          initialUnassigned={ticketFilterUnassigned}
          onSelectTicket={openTicket}
          refreshToken={refreshToken}
        />
      )}

      {view === 'users' && user.role === 'admin' && (
        <AdminUsersView currentUserId={user.id} />
      )}

      {view === 'departments' && user.role === 'admin' && <AdminDepartmentsView />}

      {view === 'reports' && user.role === 'admin' && (
        <AdminReportsView onSelectTicket={openTicket} />
      )}

      {view === 'notifications' && (
        <NotificationsView
          onSelectTicket={openTicket}
          onUnreadChange={setUnreadNotifications}
        />
      )}

      {view === 'ticket-detail' && selectedTicketId !== null && (
        <TicketDetailView
          ticketId={selectedTicketId}
          user={user}
          onBack={() => {
            setView(previousView);
            setRefreshToken((n) => n + 1);
          }}
          onTicketUpdated={() => {
            setRefreshToken((n) => n + 1);
            void refreshUnread();
          }}
        />
      )}
    </Layout>
  );
}
