import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Check, Clock3, Plus, X } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LeaveRequest } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleModal } from '../../components/ui/AppleModal';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { EmptyState, LoadingSpinner } from '../../components/ui/LoadingSpinner';

export const LeaveManagementPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState<{ item: LeaveRequest; value: 'APPROVED' | 'REJECTED' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [remarks, setRemarks] = useState('');
  const [form, setForm] = useState({ leave_type: 'CASUAL', start_date: '', end_date: '', reason: '' });
  const isFaculty = user?.role === 'FACULTY';

  const load = useCallback(async () => {
    try { setItems((isFaculty ? await api.faculty.leaveRequests() : await api.department.leaveRequests()).data); }
    catch (err: any) { showToast('error', 'Leave requests unavailable', err.message); }
    finally { setLoading(false); }
  }, [isFaculty, showToast]);
  useEffect(() => { void load(); }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (!form.start_date || !form.end_date || form.reason.trim().length < 5) { setError('Complete all dates and provide a clear reason.'); return; }
    setSaving(true);
    try { await api.faculty.createLeave(form); showToast('success', 'Leave request submitted'); setOpen(false); setForm({ leave_type: 'CASUAL', start_date: '', end_date: '', reason: '' }); await load(); }
    catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  };

  const decide = async () => {
    if (!decision || remarks.trim().length < 3) { setError('A decision remark is required.'); return; }
    setSaving(true);
    try { await api.department.decideLeave(decision.item.leave_id, { decision: decision.value, remarks }); showToast('success', `Leave request ${decision.value.toLowerCase()}`); setDecision(null); setRemarks(''); await load(); }
    catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  };

  if (loading) return <LoadingSpinner message="Loading leave records..." />;
  const badge = (status: LeaveRequest['status']) => <AppleBadge variant={status === 'APPROVED' ? 'green' : status === 'REJECTED' ? 'red' : status === 'PENDING' ? 'orange' : 'gray'} dot>{status}</AppleBadge>;
  return (
    <div className="space-y-6 animate-apple-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"><div><p className="text-sm font-semibold text-apple-blue">Faculty Services</p><h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white mt-1">{isFaculty ? 'My Leave Applications' : 'Department Leave Review'}</h1><p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">{isFaculty ? 'Submit and track leave applications with a permanent decision record.' : 'Review faculty leave applications within your assigned department.'}</p></div>{isFaculty && <AppleButton icon={<Plus className="w-4 h-4" />} onClick={() => setOpen(true)}>New Leave Request</AppleButton>}</header>
      {!items.length ? <EmptyState title="No leave requests" description={isFaculty ? 'Submit your first leave application.' : 'No faculty leave applications require review.'} action={isFaculty ? <AppleButton size="sm" onClick={() => setOpen(true)}>Create Request</AppleButton> : undefined} /> : <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{items.map((item) => <AppleCard key={item.leave_id} className="p-5 space-y-4"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><span className="p-2.5 rounded-2xl bg-apple-blue/10 text-apple-blue"><CalendarDays className="w-5 h-5" /></span><div><p className="text-xs font-mono text-neutral-500">{item.request_number}</p><h2 className="font-bold text-neutral-900 dark:text-white mt-0.5">{item.faculty_name || user?.full_name}</h2><p className="text-xs text-neutral-500">{item.leave_type} · {item.department_name || user?.department_name}</p></div></div>{badge(item.status)}</div><div className="p-3 rounded-xl bg-black/[0.025] dark:bg-white/[0.04]"><p className="text-xs text-neutral-500 flex items-center gap-1"><Clock3 className="w-3.5 h-3.5" />{new Date(item.start_date).toLocaleDateString()} – {new Date(item.end_date).toLocaleDateString()}</p><p className="text-sm text-neutral-800 dark:text-neutral-200 mt-2">{item.reason}</p>{item.remarks && <p className="text-xs text-neutral-500 mt-2 border-t border-black/5 dark:border-white/10 pt-2"><strong>Decision:</strong> {item.remarks}</p>}</div>{!isFaculty && item.status === 'PENDING' && <div className="flex justify-end gap-2"><AppleButton variant="destructive-tinted" size="sm" icon={<X className="w-4 h-4" />} onClick={() => { setError(''); setDecision({ item, value: 'REJECTED' }); }}>Reject</AppleButton><AppleButton size="sm" icon={<Check className="w-4 h-4" />} onClick={() => { setError(''); setDecision({ item, value: 'APPROVED' }); }}>Approve</AppleButton></div>}</AppleCard>)}</div>}

      <AppleModal isOpen={open} onClose={() => !saving && setOpen(false)} title="Faculty Leave Application" subtitle="The Department Admin/HOD will make the official decision." actions={<><AppleButton variant="secondary" onClick={() => setOpen(false)}>Cancel</AppleButton><AppleButton type="submit" form="leave-request-form" loading={saving}>Submit Application</AppleButton></>}>
        <form id="leave-request-form" onSubmit={submit} className="space-y-4">{error && <p role="alert" className="p-3 rounded-xl bg-apple-red/10 text-apple-red text-sm">{error}</p>}<AppleSelect label="Leave type" value={form.leave_type} onChange={(e) => setForm({ ...form, leave_type: e.target.value })} options={[{ value: 'CASUAL', label: 'Casual Leave' }, { value: 'MEDICAL', label: 'Medical Leave' }, { value: 'DUTY', label: 'Duty Leave' }, { value: 'OTHER', label: 'Other' }]} /><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><AppleInput label="Start date" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /><AppleInput label="End date" type="date" value={form.end_date} min={form.start_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div><div className="space-y-1.5"><label htmlFor="leave-reason" className="text-sm font-semibold">Reason</label><textarea id="leave-reason" rows={4} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="w-full rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/40" /></div></form>
      </AppleModal>
      <AppleModal isOpen={!!decision} onClose={() => !saving && setDecision(null)} title={`${decision?.value === 'APPROVED' ? 'Approve' : 'Reject'} Leave Request`} actions={<><AppleButton variant="secondary" onClick={() => setDecision(null)}>Cancel</AppleButton><AppleButton variant={decision?.value === 'REJECTED' ? 'destructive' : 'primary'} loading={saving} onClick={decide}>Record Decision</AppleButton></>}><div className="space-y-3">{error && <p role="alert" className="p-3 rounded-xl bg-apple-red/10 text-apple-red text-sm">{error}</p>}<label htmlFor="leave-remarks" className="text-sm font-semibold">Decision remarks</label><textarea id="leave-remarks" rows={4} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/40" /></div></AppleModal>
    </div>
  );
};
