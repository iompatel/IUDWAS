import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, CheckCircle2, ClipboardCheck, FileText, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useLiveEvents } from '../../context/LiveUpdatesContext';
import { DocumentRequest } from '../../types';
import { MetricCard } from '../../components/ui/MetricCard';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleListRow } from '../../components/ui/AppleListRow';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { EmptyState, LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { requestStatusBadge } from '../../components/ui/WorkflowProgress';

export const FacultyDashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const load = useCallback(async () => {
    try { setData((await api.faculty.dashboard()).data); }
    catch (error: any) { showToast('error', 'Faculty dashboard unavailable', error.message); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['request:changed', 'notification:changed'], () => void load());
  if (loading) return <LoadingSpinner message="Loading assigned academic work..." />;
  const summary = data?.summary || {};
  const assigned: DocumentRequest[] = data?.assigned_requests || [];

  return (
    <div className="space-y-8 animate-apple-fade-in">
      <PageHeader
        eyebrow="Faculty workspace"
        title="Academic approval desk"
        description="Review assigned applications and manage faculty services."
        actions={
          <AppleButton icon={<ClipboardCheck className="h-4 w-4" />} onClick={() => navigate('/faculty/requests')}>
            Assigned requests
          </AppleButton>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Faculty summary">
        <MetricCard title="Pending decisions" value={summary.pending_approvals || 0} subtitle="Human approval required" icon={<ClipboardCheck className="h-5 w-5" />} color="orange" onClick={() => navigate('/faculty/requests')} />
        <MetricCard title="Approved" value={summary.approved_requests || 0} subtitle="Completed decisions" icon={<CheckCircle2 className="h-5 w-5" />} color="green" onClick={() => navigate('/faculty/requests')} />
        <MetricCard title="Rejected" value={summary.rejected_requests || 0} subtitle="With recorded remarks" icon={<XCircle className="h-5 w-5" />} color="purple" onClick={() => navigate('/faculty/requests')} />
        <MetricCard title="Leave requests" value={summary.leave_requests?.total || 0} subtitle={`${summary.leave_requests?.pending || 0} pending`} icon={<CalendarDays className="h-5 w-5" />} color="blue" onClick={() => navigate('/faculty/leave')} />
      </section>

      <AppleCard className="space-y-4 p-5">
        <SectionHeader
          title="Assigned applications"
          description="Only applications explicitly assigned to you are visible."
          actions={
            <AppleButton variant="ghost" size="sm" onClick={() => navigate('/faculty/requests')}>
              Open queue
            </AppleButton>
          }
        />

        {assigned.length ? (
          <div className="divide-y divide-[color:var(--separator)]">
            {assigned.map((request) => (
              <AppleListRow
                key={request.request_id}
                onClick={() => navigate(`/faculty/requests/${request.request_id}`)}
                className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 gap-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-apple-teal/10 text-[#0F7A8A] dark:bg-apple-teal/20 dark:text-[#6FDCEF]">
                    <FileText className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--label-primary)]">
                      {request.requester_name} · {request.document_type_name}
                    </p>
                    <p className="num mt-0.5 font-mono text-[11px] text-[color:var(--label-tertiary)]">{request.request_number}</p>
                  </div>
                </div>
                {requestStatusBadge(request.status)}
              </AppleListRow>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No assigned applications"
            description="When a department assigns a request to you, it appears here for review."
            icon={<FileText className="h-5 w-5" />}
          />
        )}
      </AppleCard>
    </div>
  );
};
