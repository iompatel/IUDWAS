import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, FileCheck2, FileText, GraduationCap, Users } from 'lucide-react';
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

export const DepartmentDashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const load = useCallback(async () => {
    try { setData((await api.department.dashboard()).data); }
    catch (error: any) { showToast('error', 'Department dashboard unavailable', error.message); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['request:changed', 'document:changed'], () => void load());
  if (loading) return <LoadingSpinner message="Loading department operations..." />;
  const summary = data?.summary || {};
  const recent: DocumentRequest[] = data?.recent_requests || [];

  return (
    <div className="space-y-8 animate-apple-fade-in">
      <PageHeader
        eyebrow="Department operations"
        title="Department dashboard"
        description="Verification, policy decisions, assignments, and departmental records."
        actions={
          <AppleButton icon={<FileCheck2 className="h-4 w-4" />} onClick={() => navigate('/department/verification')}>
            Review queue
          </AppleButton>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Department summary">
        <MetricCard title="Pending verification" value={summary.pending_verification || 0} subtitle="Requires human review" icon={<FileCheck2 className="h-5 w-5" />} color="orange" onClick={() => navigate('/department/verification')} />
        <MetricCard title="Faculty approval" value={summary.pending_approval || 0} subtitle="Assigned or awaiting assignment" icon={<CheckCircle2 className="h-5 w-5" />} color="purple" onClick={() => navigate('/department/approvals')} />
        <MetricCard title="Students" value={summary.students || 0} subtitle={`${summary.faculty || 0} faculty members`} icon={<GraduationCap className="h-5 w-5" />} color="blue" onClick={() => navigate('/department/students')} />
        <MetricCard title="Department documents" value={summary.documents || 0} subtitle={`${summary.completed || 0} certificates ready`} icon={<FileText className="h-5 w-5" />} color="green" onClick={() => navigate('/documents')} />
      </section>

      <AppleCard className="space-y-4 p-5">
        <SectionHeader
          title="Recent department requests"
          description="Latest activity in your department only."
          actions={
            <AppleButton variant="ghost" size="sm" onClick={() => navigate('/department/requests')}>
              All requests
            </AppleButton>
          }
        />
        <div className="divide-y divide-[color:var(--separator)]">
          {recent.map((request) => (
            <AppleListRow
              key={request.request_id}
              onClick={() => navigate(`/department/requests/${request.request_id}`)}
              className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[color:var(--label-primary)]">
                  {request.requester_name} · {request.document_type_name}
                </p>
                <p className="num mt-0.5 font-mono text-[11px] text-[color:var(--label-tertiary)]">{request.request_number}</p>
              </div>
              <div className="flex items-center gap-3">
                {requestStatusBadge(request.status)}
                <span className="num text-[11px] text-[color:var(--label-tertiary)]">
                  {new Date(request.updated_at).toLocaleDateString()}
                </span>
              </div>
            </AppleListRow>
          ))}
        </div>
        {!recent.length && (
          <EmptyState
            title="No department requests yet"
            description="Requests appear here as soon as students in your department submit them."
            icon={<Users className="h-5 w-5" />}
          />
        )}
      </AppleCard>
    </div>
  );
};
