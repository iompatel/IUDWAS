import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, BarChart3, Bot, Building2, Download, FileText, Printer, RefreshCw, Timer } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleSegmentedControl } from '../../components/ui/AppleSegmentedControl';
import { LoadingSpinner, EmptyState } from '../../components/ui/LoadingSpinner';

type Tab = 'overview' | 'documents' | 'automation' | 'departments';

/** Column definitions shared by the on-screen table and the CSV export. */
const REPORT_COLUMNS: Record<Tab, Array<[string, string]>> = {
  overview: [['status', 'Status'], ['count', 'Requests']],
  documents: [['file_type', 'Format'], ['verification_status', 'Verification state'], ['count', 'Documents'], ['avg_file_size', 'Avg. bytes']],
  automation: [['bot_type', 'Bot type'], ['bot_name', 'Bot name'], ['total', 'Total jobs'], ['completed', 'Completed'], ['failed', 'Failed'], ['avg_duration_ms', 'Avg. runtime (ms)']],
  departments: [['name', 'Department'], ['users', 'Users'], ['documents', 'Documents'], ['requests', 'Requests'], ['ready', 'Ready']],
};

function reportRows(tab: Tab, data: any): any[] {
  if (tab === 'overview') return data.overview?.requests_by_status || [];
  return data[tab] || [];
}

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({});
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, documents, workflows, automation, departments] = await Promise.all([
        api.reports.overview(), api.reports.documents(), api.reports.workflows(), api.reports.automation(), api.reports.departments(),
      ]);
      setData({ overview: overview.data, documents: documents.data, workflows: workflows.data, automation: automation.data, departments: departments.data });
    } catch (error: any) { showToast('error', 'Reports unavailable', error.message); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { void load(); }, [load]);
  const statusTotal = useMemo(() => (data.overview?.requests_by_status || []).reduce((sum: number, item: any) => sum + item.count, 0), [data]);
  const exportCsv = useCallback(() => {
    const columns = REPORT_COLUMNS[tab];
    const rows = reportRows(tab, data);
    if (!rows.length) {
      showToast('info', 'Nothing to export', 'No report rows are available for this tab yet.');
      return;
    }
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [
      columns.map(([, label]) => escape(label)).join(','),
      ...rows.map((row) => columns.map(([key]) => escape(row[key])).join(',')),
    ].join('\r\n');
    // UTF-8 BOM keeps Excel from mis-reading currency and accented characters.
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `IU-DWAS_${tab}_report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('success', 'Report exported', `${rows.length} row${rows.length === 1 ? '' : 's'} exported as an Excel-compatible CSV.`);
  }, [tab, data, showToast]);
  if (loading) return <LoadingSpinner message="Loading reports..." />;

  return (
    <div className="report-print-area space-y-6 animate-apple-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"><div><p className="text-sm font-semibold text-apple-teal">University Reporting</p><h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white mt-1">Reports & Analytics</h1><p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">Live document, workflow, department, and bot performance statistics.</p></div><div className="flex flex-wrap items-center gap-2 no-print"><AppleButton variant="glass" icon={<RefreshCw className="w-4 h-4" />} onClick={() => void load()}>Refresh Data</AppleButton><AppleButton variant="glass" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>Print / PDF</AppleButton><AppleButton variant="tinted" icon={<Download className="w-4 h-4" />} onClick={exportCsv}>Export CSV</AppleButton></div></header>
      <div className="overflow-x-auto"><AppleSegmentedControl value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Workflows', icon: <BarChart3 className="w-4 h-4" /> }, { value: 'documents', label: 'Documents', icon: <FileText className="w-4 h-4" /> }, { value: 'automation', label: 'Automation', icon: <Bot className="w-4 h-4" /> }, { value: 'departments', label: 'Departments', icon: <Building2 className="w-4 h-4" /> }]} /></div>

      {tab === 'overview' && <div className="grid grid-cols-1 xl:grid-cols-3 gap-6"><AppleCard className="p-5 xl:col-span-2"><div className="mb-5"><h2 className="font-bold text-neutral-900 dark:text-white">Requests by Status</h2><p className="text-xs text-neutral-500">{statusTotal} total applications in your authorized scope.</p></div><BarList items={(data.overview?.requests_by_status || []).map((item: any) => ({ label: item.status.replace(/_/g, ' '), value: item.count }))} /></AppleCard><AppleCard className="p-5 bg-gradient-to-br from-apple-blue/10 to-apple-purple/10"><Timer className="w-7 h-7 text-apple-blue" /><p className="text-xs uppercase font-bold tracking-wider text-neutral-500 mt-5">Average turnaround</p><p className="text-4xl font-extrabold text-neutral-900 dark:text-white mt-1">{data.overview?.turnaround?.avg_hours ?? '—'}<span className="text-base font-semibold ml-1">hours</span></p><p className="text-xs text-neutral-500 mt-2">Submission to generated certificate, based only on completed applications.</p></AppleCard><AppleCard className="p-5 xl:col-span-3"><h2 className="font-bold text-neutral-900 dark:text-white mb-4">Workflow Performance by Service</h2><ReportGrid rows={data.workflows || []} fields={[['document_type', 'Service'], ['status', 'Status'], ['count', 'Requests'], ['avg_hours', 'Avg. hours']]} /></AppleCard></div>}
      {tab === 'documents' && <AppleCard className="p-5"><div className="mb-5"><h2 className="font-bold text-neutral-900 dark:text-white">Document Processing Report</h2><p className="text-xs text-neutral-500">Real extraction and verification states by file format.</p></div><ReportGrid rows={data.documents || []} fields={[['file_type', 'Format'], ['verification_status', 'Verification state'], ['count', 'Documents'], ['avg_file_size', 'Avg. bytes']]} /></AppleCard>}
      {tab === 'automation' && <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{(data.automation || []).map((bot: any) => <AppleCard key={bot.bot_type} className="p-5"><div className="flex items-start justify-between"><span className="p-3 rounded-2xl bg-apple-purple/10 text-apple-purple"><Bot className="w-6 h-6" /></span><span className="text-xs font-mono text-neutral-400">{bot.bot_type}</span></div><h2 className="font-bold text-neutral-900 dark:text-white mt-4">{bot.bot_name}</h2><div className="grid grid-cols-3 gap-2 mt-4 text-center"><Stat label="Total" value={bot.total || 0} /><Stat label="Success" value={bot.completed || 0} /><Stat label="Failed" value={bot.failed || 0} /></div><p className="text-xs text-neutral-500 mt-4 flex items-center gap-1"><Activity className="w-3.5 h-3.5" />Average runtime: {bot.avg_duration_ms ?? '—'} ms</p></AppleCard>)}</div>}
      {tab === 'departments' && <AppleCard className="p-5"><div className="mb-5"><h2 className="font-bold text-neutral-900 dark:text-white">Department Activity</h2><p className="text-xs text-neutral-500">Counts are isolated to authorized university scope.</p></div><ReportGrid rows={data.departments || []} fields={[['name', 'Department'], ['users', 'Users'], ['documents', 'Documents'], ['requests', 'Requests'], ['ready', 'Ready']]} /></AppleCard>}
    </div>
  );
};

const BarList: React.FC<{ items: Array<{ label: string; value: number }> }> = ({ items }) => {
  const max = Math.max(1, ...items.map((item) => item.value));
  return items.length ? <div className="space-y-4">{items.map((item) => <div key={item.label}><div className="flex justify-between text-xs mb-1.5"><span className="font-semibold text-neutral-700 dark:text-neutral-300">{item.label}</span><span className="font-mono text-neutral-500">{item.value}</span></div><div className="h-2.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden" role="progressbar" aria-label={`${item.label}: ${item.value}`} aria-valuenow={item.value} aria-valuemin={0} aria-valuemax={max}><div className="h-full rounded-full bg-gradient-to-r from-apple-blue to-apple-purple" style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }} /></div></div>)}</div> : <EmptyState title="No report data" />;
};
const Stat: React.FC<{ label: string; value: number }> = ({ label, value }) => <div className="p-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.05]"><p className="text-lg font-bold">{value}</p><p className="text-[10px] text-neutral-500">{label}</p></div>;
const ReportGrid: React.FC<{ rows: any[]; fields: Array<[string, string]> }> = ({ rows, fields }) => rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-black/10 dark:border-white/10">{fields.map(([, label]) => <th key={label} className="px-3 py-2 text-[11px] uppercase tracking-wider text-neutral-500">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-b border-black/5 dark:border-white/5 last:border-0">{fields.map(([key]) => <td key={key} className="px-3 py-3 text-xs text-neutral-800 dark:text-neutral-200">{row[key] ?? '—'}</td>)}</tr>)}</tbody></table></div> : <EmptyState title="No report data" />;
