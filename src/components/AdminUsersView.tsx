import React, { useCallback, useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest, formatShortDate } from '../lib/api';
import type { Department, User, UserRole } from '../types/helpdesk';
import { AlertBanner, TableSkeleton } from './ui/Badges';

export function AdminUsersView({ currentUserId }: { currentUserId: number }) {
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);

  // New user form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [departmentId, setDepartmentId] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [specialization, setSpecialization] = useState('General IT Support');
  const [skillLevel, setSkillLevel] = useState('L1 Support');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = roleFilter === 'all' ? '' : `?role=${roleFilter}`;
      const [uRes, dRes] = await Promise.all([
        apiRequest<{ users: User[] }>(`/api/admin/users${qs}`),
        apiRequest<{ departments: Department[] }>('/api/admin/departments'),
      ]);
      setUsers(uRes.users);
      setDepartments(dRes.departments);
      if (!departmentId && dRes.departments.length > 0) {
        setDepartmentId(String(dRes.departments[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, departmentId]);

  useEffect(() => {
    void load();
  }, [roleFilter]);

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: {
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
          department_id: Number(departmentId) || null,
          phone: phone.trim(),
          job_title: jobTitle.trim(),
          specialization: role === 'technician' ? specialization.trim() : undefined,
          skill_level: role === 'technician' ? skillLevel : undefined,
        },
      });
      setSuccess(`Created ${role} account for ${fullName.trim()}.`);
      setFullName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setJobTitle('');
      setShowAdd(false);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(u: User) {
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: { is_active: u.is_active ? 0 : 1 },
      });
      setSuccess(`${u.full_name} has been ${u.is_active ? 'deactivated' : 'reactivated'}.`);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status.');
    }
  }

  async function updateAvailability(u: User, status: string) {
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: { availability_status: status },
      });
      setUsers((prev) => prev.map((row) => (row.id === u.id ? { ...row, availability_status: status } : row)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update availability.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Users &amp; Technicians</h2>
          <p className="mt-1 text-sm text-[#718096]">
            Manage employee accounts, IT technician profiles, availability status, and account access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
        >
          {showAdd ? <X size={15} /> : <Plus size={15} />}
          {showAdd ? 'Cancel' : 'Add User'}
        </button>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner kind="success" message={success} onDismiss={() => setSuccess(null)} />}

      {showAdd && (
        <form onSubmit={handleAddUser} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#263238]">Create New User Account</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Full Name *</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Email *</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Temporary Password *</label>
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Role *</label>
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white">
                <option value="employee">Employee</option>
                <option value="technician">Technician</option>
                <option value="admin">Manager / Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Department</label>
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white">
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Job Title</label>
              <input type="text" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Support Engineer" className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Phone</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            {role === 'technician' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Specialization</label>
                  <input type="text" value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Skill Level</label>
                  <select value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white">
                    <option value="L1 Support">L1 Support</option>
                    <option value="L2 Specialist">L2 Specialist</option>
                    <option value="L3 Senior Engineer">L3 Senior Engineer</option>
                  </select>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-medium border border-[#CBD5DC] rounded-[4px] cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer">
              {busy ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-1 p-1 bg-[#E6ECF1] rounded-[4px] w-fit">
        {(['all', 'employee', 'technician', 'admin'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(r)}
            className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
              roleFilter === r ? 'bg-white text-[#263238] shadow-xs' : 'text-[#546270] hover:text-[#263238]'
            }`}
          >
            {r === 'all' ? 'All Users' : r === 'admin' ? 'Managers' : `${r}s`}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-5">Name &amp; Email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap">Department</th>
                  <th className="py-3 px-4 whitespace-nowrap">Availability / Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Joined</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-5">
                      <div className="font-medium text-[#263238]">{u.full_name}</div>
                      <div className="text-xs font-mono text-[#718096]">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-xs font-medium capitalize text-[#37474F]">
                        {u.role === 'admin' ? 'Manager / Admin' : u.role}
                      </span>
                      {u.specialization && (
                        <div className="text-xs text-[#718096]">{u.specialization}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#37474F] whitespace-nowrap">
                      {u.department_name || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {u.role === 'technician' ? (
                        <select
                          aria-label={`Availability for ${u.full_name}`}
                          value={u.availability_status ?? 'Available'}
                          onChange={(e) => void updateAvailability(u, e.target.value)}
                          className="px-2 py-1 text-xs border border-[#CBD5DC] rounded bg-white"
                        >
                          <option value="Available">Available</option>
                          <option value="Busy">Busy</option>
                          <option value="Away">Away</option>
                        </select>
                      ) : (
                        <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded border ${u.is_active ? 'bg-[#E7F4EE] text-[#1F6B4E] border-[#C0E0D2]' : 'bg-[#EEF1F4] text-[#718096] border-[#DCE3E8]'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#718096] whitespace-nowrap tabular-nums">
                      {formatShortDate(u.created_at)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {u.id !== currentUserId ? (
                        <button
                          type="button"
                          onClick={() => void toggleActive(u)}
                          className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                            u.is_active
                              ? 'border-[#CBD5DC] text-[#37474F] hover:bg-[#FBECEC] hover:text-[#9A2C2C] hover:border-[#EBC6C6]'
                              : 'border-[#A9D5C3] text-[#1F6B4E] bg-[#E7F4EE] hover:bg-[#D5ECE2]'
                          }`}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      ) : (
                        <span className="text-xs text-[#8A97A5]">Current user</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
