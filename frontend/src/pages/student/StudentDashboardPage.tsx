import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Bell, FileCheck2, FileText, Plus, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLiveEvents } from '../../context/LiveUpdatesContext';
import { DocumentRequest } from '../../types';
import { MetricCard } from '../../components/ui/MetricCard';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleListRow } from '../../components/ui/AppleListRow';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { EmptyState, LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { WorkflowProgress, requestStatusBadge } from '../../components/ui/WorkflowProgress';

export const StudentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setData((await api.student.dashboard()).data); }
    catch (error: any) { showToast('error', 'Dashboard unavailable', error.message); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['request:changed', 'document:changed', 'notification:changed'], () => void load());

  if (loading) return <LoadingSpinner message="Loading your student services..." />;
  const summary = data?.summary || {};
  const recent: DocumentRequest[] = data?.recent_requests || [];

  return (
    <div className="space-y-8 animate-apple-fade-in">
      <PageHeader
        eyebrow="Student services"
        title={`Welcome back, ${user?.full_name?.split(' ')[0] || 'student'}`}
        description="Submit, track, and download official university documents."
        actions={
          <AppleButton icon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => navigate('/student/new-request')}>
            New request
          </AppleButton>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Request summary">
        <MetricCard title="Active requests" value={summary.active_requests || 0} subtitle="Moving through workflow" icon={<FileCheck2 className="h-5 w-5" />} color="blue" onClick={() => navigate('/student/requests')} />
        <MetricCard title="Ready certificates" value={summary.ready_certificates || 0} subtitle="Available to download" icon={<Award className="h-5 w-5" />} color="green" onClick={() => navigate('/student/requests?status=READY')} />
        <MetricCard title="Action required" value={summary.action_required || 0} subtitle="Correction or decision" icon={<ShieldAlert className="h-5 w-5" />} color="orange" onClick={() => navigate('/student/requests')} />
        <MetricCard title="My documents" value={summary.documents || 0} subtitle={`${summary.unread_notifications || 0} unread notices`} icon={<FileText className="h-5 w-5" />} color="purple" onClick={() => navigate('/student/documents')} />
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <AppleCard className="space-y-4 p-5 xl:col-span-2">
          <SectionHeader
            title="Recent applications"
            description="Live status from processing through certificate delivery."
            actions={
              <AppleButton variant="ghost" size="sm" onClick={() => navigate('/student/requests')}>
                View all
              </AppleButton>
            }
          />

          {!recent.length ? (
            <EmptyState
              title="No applications yet"
              description="Create your first certificate or document request."
              action={<AppleButton size="sm" onClick={() => navigate('/student/new-request')}>Start a request</AppleButton>}
            />
          ) : (
            <div className="space-y-2">
              {recent.map((request) => (
                <AppleListRow
                  key={request.request_id}
                  onClick={() => navigate(`/student/requests/${request.request_id}`)}
                  className="rounded-2xl border border-[color:var(--separator)] bg-[color:var(--panel)] p-4 hover:border-apple-blue/25"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[13px] font-semibold text-[color:var(--label-primary)]">{request.title}</h3>
                        {requestStatusBadge(request.status)}
                      </div>
                      <p className="num mt-1 font-mono text-[11px] text-[color:var(--label-tertiary)]">{request.request_number}</p>
                    </div>
                    <span className="num flex-shrink-0 text-[11px] text-[color:var(--label-tertiary)]">
                      {new Date(request.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-3.5">
                    <WorkflowProgress stage={request.current_stage} status={request.status} compact />
                  </div>
                </AppleListRow>
              ))}
            </div>
          )}
        </AppleCard>

        <div className="space-y-4">
          <AppleCard className="p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-apple-blue/10 text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
              <Award className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-headline text-[color:var(--label-primary)]">Bonafide certificate</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
              Upload enrollment proof, submit once, and follow every validation and approval step.
            </p>
            <AppleButton className="mt-5 w-full" size="sm" onClick={() => navigate('/student/new-request')}>
              Request certificate
            </AppleButton>
          </AppleCard>

          <AppleCard className="p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-apple-orange/10 text-[#B25E00] dark:bg-apple-orange/20 dark:text-[#FFB340]">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-headline text-[color:var(--label-primary)]">Notifications</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
              {summary.unread_notifications || 0} unread workflow updates.
            </p>
            <AppleButton variant="ghost" className="mt-3 w-full" size="sm" onClick={() => navigate('/notifications')}>
              Open notifications
            </AppleButton>
          </AppleCard>
        </div>
      </section>
    </div>
  );
};
