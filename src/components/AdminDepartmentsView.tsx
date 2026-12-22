import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest, formatShortDate } from '../lib/api';
import type { Department } from '../types/helpdesk';
import { AlertBanner, TableSkeleton } from './ui/Badges';

export function AdminDepartmentsView() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest<{ departments: Department[] }>('/api/admin/departments');
      setDepartments(res.departments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/departments', {
        method: 'POST',
        body: { name: name.trim(), code: code.trim().toUpperCase(), description: description.trim() },
      });
      setSuccess(`Department "${name.trim()}" created.`);
      setName('');
      setCode('');
      setDescription('');
      setShowAdd(false);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create department.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Departments</h2>
          <p className="mt-1 text-sm text-[#718096]">
            Organizational units for routing tickets, tracking employee counts, and summarizing IT demand.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
        >
          {showAdd ? <X size={15} /> : <Plus size={15} />}
          {showAdd ? 'Cancel' : 'Add Department'}
        </button>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner kind="success" message={success} onDismiss={() => setSuccess(null)} />}

      {showAdd && (
        <form onSubmit={handleAdd} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#263238]">New Department</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Department Name *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Legal & Compliance" className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Short Code *</label>
              <input type="text" required maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. LGL" className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#CBD5DC] rounded-[4px]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Description</label>
              <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief responsibility scope" className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px]" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs font-medium border border-[#CBD5DC] rounded-[4px] cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer">
              {busy ? 'Saving...' : 'Create Department'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Users</th>
                  <th className="py-3 px-4 text-right">Tickets</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {departments.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-[#286B83]">{d.code}</td>
                    <td className="py-3 px-4 font-medium text-[#263238] whitespace-nowrap">{d.name}</td>
                    <td className="py-3 px-4 text-xs text-[#546270] max-w-md">{d.description || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#37474F]">{d.user_count ?? 0}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#263238] font-medium">{d.ticket_count ?? 0}</td>
                    <td className="py-3 px-5 text-right text-xs font-mono text-[#718096] whitespace-nowrap tabular-nums">
                      {formatShortDate(d.created_at)}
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
