import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Bot, CheckCircle2, CircleOff, Clock3, Eye, FileClock, Play,
  RefreshCw, RotateCcw, ShieldAlert, Timer, XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useLiveEvents } from '../../context/LiveUpdatesContext';
import { AutomationBot, AutomationJob, BotRun } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleModal } from '../../components/ui/AppleModal';
import { AppleSegmentedControl } from '../../components/ui/AppleSegmentedControl';
import { MetricCard } from '../../components/ui/MetricCard';
import { EmptyState, LoadingSpinner } from '../../components/ui/LoadingSpinner';

type Tab = 'overview' | 'bots' | 'jobs' | 'runs';

const jobBadge = (status: AutomationJob['status']) => {
  const variant = status === 'COMPLETED' ? 'green' : status === 'FAILED' ? 'red' : status === 'RUNNING' ? 'blue' : status === 'RETRYING' ? 'orange' : 'gray';
  return <AppleBadge variant={variant} dot>{status}</AppleBadge>;
};

export const AutomationCenterPage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<{ job_counts: any[]; bots: AutomationBot[]; recent_jobs: AutomationJob[] } | null>(null);
  const [bots, setBots] = useState<AutomationBot[]>([]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [runs, setRuns] = useState<BotRun[]>([]);
  const [status, setStatus] = useState('');
  const [selectedJob, setSelectedJob] = useState<AutomationJob | null>(null);
  const [runBot, setRunBot] = useState<AutomationBot | null>(null);
  const [runForm, setRunForm] = useState({ request_id: '', document_id: '', user_id: '', title: '', message: '' });
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [dashboardRes, botsRes, jobsRes, runsRes] = await Promise.all([
        api.automation.dashboard(), api.automation.bots(), api.automation.jobs({ limit: 100, status: status || undefined }), api.automation.runs(),
      ]);
      setDashboard(dashboardRes.data); setBots(botsRes.data); setJobs(jobsRes.data); setRuns(runsRes.data);
    } catch (error: any) { showToast('error', 'Automation Center unavailable', error.message); }
    finally { setLoading(false); }
  }, [showToast, status]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['automation:changed'], () => void load(true));

  const counts = useMemo(() => Object.fromEntries((dashboard?.job_counts || []).map((item: any) => [item.status, item.count])), [dashboard]);

  const toggleBot = async (bot: AutomationBot) => {
    try { await api.automation.updateBot(bot.bot_id, { is_active: !bot.is_active }); showToast('success', bot.is_active ? 'Bot disabled' : 'Bot enabled', bot.bot_name); await load(true); }
    catch (error: any) { showToast('error', 'Bot update failed', error.message); }
  };
  const retry = async (job: AutomationJob) => {
    try { await api.automation.retry(job.job_id); showToast('success', 'Retry queued', `${job.bot_name} will run in the worker.`); await load(true); }
    catch (error: any) { showToast('error', 'Retry failed', error.message); }
  };
  const recover = async () => {
    try { const result = await api.automation.recover(); showToast('success', 'Recovery check complete', `${result.data.recovered_jobs} abandoned jobs recovered.`); await load(true); }
    catch (error: any) { showToast('error', 'Recovery failed', error.message); }
  };
  const openJob = async (job: AutomationJob) => {
    try { setSelectedJob((await api.automation.job(job.job_id)).data); }
    catch (error: any) { showToast('error', 'Job details unavailable', error.message); }
  };
  const submitRun = async () => {
    if (!runBot) return;
    setActionError('');
    const needsDocument = runBot.bot_type === 'DOCUMENT_INTAKE';
    const needsRequest = ['DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION', 'ARCHIVE'].includes(runBot.bot_type);
    const needsNotice = runBot.bot_type === 'NOTIFICATION';
    if (needsDocument && !runForm.document_id) { setActionError('Document Intake requires a document UUID.'); return; }
    if (needsRequest && !runForm.request_id) { setActionError('This bot requires a request UUID.'); return; }
    if (needsNotice && (!runForm.user_id || !runForm.title.trim() || !runForm.message.trim())) { setActionError('Notification Bot requires a user UUID, title, and message.'); return; }
    setSaving(true);
    try {
      await api.automation.runBot(runBot.bot_id, {
        request_id: runForm.request_id || undefined,
        document_id: runForm.document_id || undefined,
        payload: needsNotice ? { userId: runForm.user_id, title: runForm.title, message: runForm.message, priority: 'NORMAL' } : {},
      });
      showToast('success', 'Automation job queued', 'The separate background worker will execute this job.');
      setRunBot(null); setRunForm({ request_id: '', document_id: '', user_id: '', title: '', message: '' }); await load(true);
    } catch (error: any) { setActionError(error.message); }
    finally { setSaving(false); }
  };

  if (loading) return <LoadingSpinner message="Loading automation runs..." />;
  const botCards = bots.map((bot) => (
    <AppleCard key={bot.bot_id} className="p-5 space-y-4">
      <div className="flex items-start justify-between gap-3"><div className={`p-3 rounded-2xl ${bot.is_active ? 'bg-apple-blue/10 text-apple-blue' : 'bg-black/5 dark:bg-white/10 text-neutral-400'}`}><Bot className="w-6 h-6" /></div><AppleBadge variant={bot.is_active ? 'green' : 'gray'} dot>{bot.is_active ? 'ACTIVE' : 'DISABLED'}</AppleBadge></div>
      <div><h2 className="font-bold text-neutral-900 dark:text-white">{bot.bot_name}</h2><p className="text-xs text-neutral-500 mt-1 leading-relaxed min-h-[32px]">{bot.description}</p><p className="text-[10px] font-mono text-neutral-400 mt-2">{bot.bot_type}</p></div>
      <div className="flex justify-between text-xs text-neutral-500 border-t border-black/5 dark:border-white/10 pt-3"><span>{bot.total_jobs || 0} jobs</span><span>{bot.running_jobs || 0} running</span></div>
      <div className="flex gap-2"><AppleButton variant="secondary" size="sm" className="flex-1" icon={bot.is_active ? <CircleOff className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} onClick={() => toggleBot(bot)}>{bot.is_active ? 'Disable' : 'Enable'}</AppleButton><AppleButton size="sm" className="flex-1" icon={<Play className="w-4 h-4" />} disabled={!bot.is_active || bot.bot_type === 'LEGACY_SYNC'} onClick={() => { setActionError(''); setRunBot(bot); }}>Run</AppleButton></div>
    </AppleCard>
  ));

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"><div><p className="text-sm font-semibold text-apple-purple">RPA Operations</p><h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white mt-1">Automation Center</h1><p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">Real database-backed queue, independent bot modules, retries, locks, and execution logs.</p></div><div className="flex gap-2"><AppleButton variant="glass" icon={<ShieldAlert className="w-4 h-4" />} onClick={recover}>Recover Jobs</AppleButton><AppleButton variant="glass" icon={<RefreshCw className="w-4 h-4" />} onClick={() => void load()}>Refresh</AppleButton></div></header>
      <div className="overflow-x-auto"><AppleSegmentedControl value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4" /> }, { value: 'bots', label: 'Bots', count: bots.length, icon: <Bot className="w-4 h-4" /> }, { value: 'jobs', label: 'Jobs', count: jobs.length, icon: <FileClock className="w-4 h-4" /> }, { value: 'runs', label: 'Runs', count: runs.length, icon: <Timer className="w-4 h-4" /> }]} /></div>

      {tab === 'overview' && <><section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"><MetricCard title="Queued" value={(counts.PENDING || 0) + (counts.RETRYING || 0)} subtitle="Waiting for worker" icon={<Clock3 className="w-5 h-5" />} color="orange" /><MetricCard title="Running" value={counts.RUNNING || 0} subtitle="Locked by worker" icon={<Activity className="w-5 h-5" />} color="blue" /><MetricCard title="Completed" value={counts.COMPLETED || 0} subtitle="Verified executions" icon={<CheckCircle2 className="w-5 h-5" />} color="green" /><MetricCard title="Failed" value={counts.FAILED || 0} subtitle="Manual retry available" icon={<XCircle className="w-5 h-5" />} color="red" /></section><AppleCard className="p-5"><div className="flex items-center justify-between mb-4"><h2 className="font-bold text-neutral-900 dark:text-white">Recent Jobs</h2><AppleButton variant="ghost" size="sm" onClick={() => setTab('jobs')}>View all</AppleButton></div><JobList jobs={dashboard?.recent_jobs || []} onOpen={openJob} onRetry={retry} /></AppleCard></>}
      {tab === 'bots' && <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{botCards}</div>}
      {tab === 'jobs' && <AppleCard className="p-5 space-y-4"><div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><h2 className="font-bold text-neutral-900 dark:text-white">Durable Job Queue</h2><p className="text-xs text-neutral-500">Application failures remain separate from automation failures.</p></div><AppleSelect aria-label="Filter jobs by status" className="sm:w-52" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All statuses' }, { value: 'PENDING', label: 'Pending' }, { value: 'RUNNING', label: 'Running' }, { value: 'RETRYING', label: 'Retrying' }, { value: 'COMPLETED', label: 'Completed' }, { value: 'FAILED', label: 'Failed' }]} /></div><JobList jobs={jobs} onOpen={openJob} onRetry={retry} /></AppleCard>}
      {tab === 'runs' && <AppleCard className="p-5 space-y-4"><div><h2 className="font-bold text-neutral-900 dark:text-white">Execution History</h2><p className="text-xs text-neutral-500">Each attempt is recorded independently with duration and errors.</p></div>{runs.length ? <div className="divide-y divide-black/5 dark:divide-white/10">{runs.map((run) => <div key={run.run_id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><p className="text-sm font-semibold text-neutral-900 dark:text-white">{run.bot_name}</p><p className="text-xs text-neutral-500 font-mono">{run.run_id}</p></div><div className="flex items-center gap-3"><AppleBadge variant={run.execution_status === 'SUCCESS' ? 'green' : run.execution_status === 'FAILED' ? 'red' : 'blue'} dot>{run.execution_status}</AppleBadge><span className="text-xs text-neutral-500">{run.execution_duration_ms == null ? 'Running' : `${run.execution_duration_ms} ms`}</span></div></div>)}</div> : <EmptyState title="No bot runs" description="Execution attempts appear after the background worker processes jobs." />}</AppleCard>}

      <AppleModal isOpen={!!selectedJob} onClose={() => setSelectedJob(null)} title={selectedJob?.bot_name || 'Automation Job'} subtitle={selectedJob?.job_id} maxWidth="xl" actions={<AppleButton variant="secondary" onClick={() => setSelectedJob(null)}>Close</AppleButton>}>
        {selectedJob && <div className="space-y-4"><div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[['Status', selectedJob.status], ['Attempts', `${selectedJob.attempts}/${selectedJob.max_attempts}`], ['Request', selectedJob.request_number || '—'], ['Duration', selectedJob.runs?.[0]?.execution_duration_ms != null ? `${selectedJob.runs[0].execution_duration_ms} ms` : '—']].map(([label, value]) => <div key={label} className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05]"><p className="text-[10px] uppercase font-bold text-neutral-400">{label}</p><p className="text-xs font-semibold mt-1 break-all">{value}</p></div>)}</div>{selectedJob.last_error && <div role="alert" className="p-3 rounded-xl bg-apple-red/10 text-apple-red text-sm">{selectedJob.last_error}</div>}<div><h3 className="text-sm font-bold mb-2">Attempt Logs</h3><div className="space-y-3">{selectedJob.runs?.map((run) => <div key={run.run_id} className="p-3 rounded-xl bg-[#111827] text-[#D1FAE5] font-mono text-[11px] overflow-x-auto"><p className="text-white font-bold mb-2">{run.execution_status} · {run.start_time}</p>{(run.logs || []).map((line, index) => <p key={index} className="whitespace-pre-wrap">{line}</p>)}{run.error_message && <p className="text-[#FCA5A5] mt-2">{run.error_message}</p>}</div>)}</div></div></div>}
      </AppleModal>

      <AppleModal isOpen={!!runBot} onClose={() => !saving && setRunBot(null)} title={`Run ${runBot?.bot_name || 'Bot'}`} subtitle="Creates a real queue item for the separate Node.js worker." actions={<><AppleButton variant="secondary" onClick={() => setRunBot(null)}>Cancel</AppleButton><AppleButton loading={saving} icon={<Play className="w-4 h-4" />} onClick={submitRun}>Queue Job</AppleButton></>}>
        <div className="space-y-4">{actionError && <p role="alert" className="p-3 rounded-xl bg-apple-red/10 text-apple-red text-sm">{actionError}</p>}{runBot?.bot_type === 'DOCUMENT_INTAKE' && <AppleInput label="Document UUID" value={runForm.document_id} onChange={(e) => setRunForm({ ...runForm, document_id: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />}{runBot && ['DOCUMENT_VERIFICATION', 'CERTIFICATE_GENERATION', 'ARCHIVE'].includes(runBot.bot_type) && <AppleInput label="Request UUID" value={runForm.request_id} onChange={(e) => setRunForm({ ...runForm, request_id: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />}{runBot?.bot_type === 'NOTIFICATION' && <><AppleInput label="Recipient user UUID" value={runForm.user_id} onChange={(e) => setRunForm({ ...runForm, user_id: e.target.value })} /><AppleInput label="Notification title" value={runForm.title} onChange={(e) => setRunForm({ ...runForm, title: e.target.value })} /><div className="space-y-1.5"><label htmlFor="bot-message" className="text-sm font-semibold">Message</label><textarea id="bot-message" rows={3} value={runForm.message} onChange={(e) => setRunForm({ ...runForm, message: e.target.value })} className="w-full rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-apple-blue/40" /></div></>}</div>
      </AppleModal>
    </div>
  );
};

const JobList: React.FC<{ jobs: AutomationJob[]; onOpen: (job: AutomationJob) => void; onRetry: (job: AutomationJob) => void }> = ({ jobs, onOpen, onRetry }) => jobs.length ? <div className="divide-y divide-black/5 dark:divide-white/10">{jobs.map((job) => <div key={job.job_id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-bold text-neutral-900 dark:text-white">{job.bot_name}</p>{jobBadge(job.status)}</div><p className="text-xs text-neutral-500 mt-1 font-mono truncate">{job.request_number || job.document_title || job.job_id}</p></div><div className="flex items-center gap-2"><span className="text-xs text-neutral-500 mr-2">Attempt {job.attempts}/{job.max_attempts}</span><AppleButton variant="ghost" size="sm" icon={<Eye className="w-4 h-4" />} onClick={() => onOpen(job)}>Details</AppleButton>{job.status === 'FAILED' && <AppleButton variant="tinted" size="sm" icon={<RotateCcw className="w-4 h-4" />} onClick={() => onRetry(job)}>Retry</AppleButton>}</div></div>)}</div> : <EmptyState title="No automation jobs" description="Jobs appear when files are uploaded or workflow events are triggered." />;
