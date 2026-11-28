import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { MetricCard } from '../../components/ui/MetricCard';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import {
  Users,
  FileText,
  ShieldAlert,
  Activity,
  Server,
  Database,
  Cpu,
  History,
  ArrowRight,
  UserCheck,
  Building,
} from 'lucide-react';

export const AdminDashboardPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<any>(null);
  const [systemHealth, setSystemHealth] = useState<any>(null);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [adminRes, healthRes] = await Promise.all([
        api.analytics.adminMetrics(),
        api.system.health(),
      ]);
      setMetrics(adminRes.data);
      setSystemHealth(healthRes.data);
    } catch (err: any) {
      showToast('error', 'Admin dashboard error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
    const interval = setInterval(() => loadData(false), 20000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <LoadingSpinner message="Loading system analytics..." />;
  }

  const kpis = metrics?.kpis || {
    totalUsers: 0,
    activeUsers: 0,
    totalDocuments: 0,
    totalDepartments: 0,
    unreadAlerts: 0,
    activeRequests: 0,
    failedAutomationJobs: 0,
  };

  const serviceStatusColor = (status?: string): { text: string; dot: string } => {
    const normalized = (status || 'OPERATIONAL').toUpperCase();
    if (['OPERATIONAL', 'HEALTHY', 'CONNECTED'].includes(normalized)) {
      return { text: 'text-[#248A3D] dark:text-[#5BE07C]', dot: 'bg-apple-green' };
    }
    if (['DEGRADED', 'RECONNECTING', 'SLOW'].includes(normalized)) {
      return { text: 'text-[#B25E00] dark:text-[#FFB340]', dot: 'bg-apple-orange' };
    }
    return { text: 'text-[#d70015] dark:text-[#ff6961]', dot: 'bg-apple-red' };
  };
  const dbColor = serviceStatusColor(systemHealth?.database?.status);
  const coreStatus = systemHealth?.database?.status || systemHealth?.services?.authService || 'OPERATIONAL';
  const overallColor = serviceStatusColor(coreStatus);
  const isOperational = overallColor.dot === 'bg-apple-green';

  const healthCards = systemHealth
    ? [
        {
          label: 'API gateway',
          value: systemHealth.services?.authService || 'OPERATIONAL',
          color: serviceStatusColor(systemHealth.services?.authService),
        },
        {
          label: 'Database',
          value: systemHealth.database?.status || 'CONNECTED',
          color: dbColor,
        },
        {
          label: 'Document vault',
          value: systemHealth.services?.documentService || 'OPERATIONAL',
          color: serviceStatusColor(systemHealth.services?.documentService),
        },
        {
          label: 'AI / OCR',
          value: systemHealth.services?.aiOcrService || 'OPERATIONAL',
          color: serviceStatusColor(systemHealth.services?.aiOcrService),
        },
      ]
    : [];

  return (
    <div className="space-y-8 animate-apple-fade-in">
      <PageHeader
        eyebrow="Administration"
        title="System overview"
        description="Live university metrics, document vault health, and service status."
        actions={
          <>
            <AppleBadge variant={isOperational ? 'green' : 'red'} size="md" dot>
              {isOperational ? 'Operational' : 'Needs attention'} · {systemHealth?.uptimeSeconds || 0}s uptime
            </AppleBadge>
            <AppleButton variant="secondary" size="sm" onClick={() => loadData(true)}>
              Refresh
            </AppleButton>
          </>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="System metrics">
        <MetricCard title="University users" value={kpis.totalUsers} subtitle={`${kpis.activeUsers} active accounts`} icon={<Users className="h-5 w-5" />} color="blue" onClick={() => navigate('/admin/users')} />
        <MetricCard title="Documents in vault" value={kpis.totalDocuments} subtitle="Processed with OCR" icon={<FileText className="h-5 w-5" />} color="purple" onClick={() => navigate('/admin/documents')} />
        <MetricCard title="Active workflows" value={kpis.activeRequests} subtitle={`${kpis.totalDepartments} academic departments`} icon={<UserCheck className="h-5 w-5" />} color="blue" onClick={() => navigate('/admin/workflows')} />
        <MetricCard title="Failed automation jobs" value={kpis.failedAutomationJobs} subtitle={`${kpis.unreadAlerts} unread system notices`} icon={<ShieldAlert className="h-5 w-5" />} color="orange" onClick={() => navigate('/admin/automation')} />
      </section>

      {systemHealth && (
        <AppleCard className="p-5 sm:p-6">
          <SectionHeader
            title="Service health"
            description="Live status reported by the backend."
            actions={
              <AppleBadge variant="gray" size="sm">
                {systemHealth.database?.latencyMs || '0.4'} ms latency
              </AppleBadge>
            }
          />

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {healthCards.map((item) => (
              <div key={item.label} className="rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
                <span className="eyebrow block text-[color:var(--label-tertiary)]">{item.label}</span>
                <p className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold ${item.color.text}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${item.color.dot}`} aria-hidden="true" />
                  {item.value}
                </p>
              </div>
            ))}

            <div className="rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
              <span className="eyebrow block text-[color:var(--label-tertiary)]">Memory</span>
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--label-secondary)]">
                <Cpu className="h-3.5 w-3.5 text-apple-purple" aria-hidden="true" />
                {systemHealth.system?.memoryUsageMb != null ? `${systemHealth.system.memoryUsageMb} MB` : '—'}
              </p>
            </div>
          </div>
        </AppleCard>
      )}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <AppleCard className="space-y-4 p-5">
          <SectionHeader
            title="Users by role"
            actions={<AppleButton variant="ghost" size="sm" onClick={() => navigate('/admin/users')}>Manage</AppleButton>}
          />
          <div className="space-y-3.5">
            {metrics?.usersByRole?.map((r: any) => {
              const totalUsersCount = kpis.totalUsers || 1;
              const pct = ((r.count / totalUsersCount) * 100).toFixed(0);
              return (
                <div key={r.role} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[color:var(--label-secondary)]">
                      {r.role.replace(/_/g, ' ')}
                    </span>
                    <span className="num font-medium text-[color:var(--label-tertiary)]">
                      {r.count} · {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--fill)]">
                    <div className="h-full rounded-full bg-apple-blue" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </AppleCard>

        <AppleCard className="space-y-4 p-5">
          <SectionHeader
            title="Department distribution"
            actions={<AppleButton variant="ghost" size="sm" onClick={() => navigate('/admin/departments')}>View</AppleButton>}
          />
          <div className="space-y-2">
            {metrics?.usersByDept?.map((d: any) => (
              <div key={d.department_name} className="flex items-center justify-between rounded-xl bg-[color:var(--fill)] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-[color:var(--label-primary)]">{d.department_name}</p>
                  <p className="font-mono text-[10px] text-[color:var(--label-tertiary)]">{d.department_code}</p>
                </div>
                <AppleBadge variant="purple" size="sm">
                  {d.count}
                </AppleBadge>
              </div>
            ))}
          </div>
        </AppleCard>

        <AppleCard className="space-y-4 p-5">
          <SectionHeader
            title="Documents by category"
            actions={<AppleButton variant="ghost" size="sm" onClick={() => navigate('/admin/categories-tags')}>View</AppleButton>}
          />
          <div className="space-y-2">
            {metrics?.docsByCategory?.map((c: any) => (
              <div key={c.category_name} className="flex items-center justify-between rounded-xl bg-[color:var(--fill)] px-3 py-2.5">
                <span className="truncate text-[12px] font-semibold text-[color:var(--label-primary)]">{c.category_name}</span>
                <span className="num rounded-md bg-apple-teal/10 px-2 py-0.5 text-[10px] font-semibold text-[#0F7A8A] dark:bg-apple-teal/20 dark:text-[#6FDCEF]">
                  {c.count}
                </span>
              </div>
            ))}
          </div>
        </AppleCard>
      </section>

      <AppleCard className="space-y-4 p-5 sm:p-6">
        <SectionHeader
          title="Recent security & audit trail"
          description="Every privileged action is recorded with the actor and resource."
          actions={
            <AppleButton variant="ghost" size="sm" icon={<ArrowRight className="h-4 w-4" />} onClick={() => navigate('/admin/audit')}>
              Full audit log
            </AppleButton>
          }
        />

        <div className="divide-y divide-[color:var(--separator)]">
          {metrics?.recentAudit?.map((log: any) => (
            <div key={log.log_id} className="flex items-center justify-between gap-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[color:var(--fill)] text-[color:var(--label-tertiary)]">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-[11px] font-semibold text-[color:var(--label-primary)]">
                      {log.action}
                    </span>
                    <AppleBadge variant="gray" size="sm">
                      {log.resource_type}
                    </AppleBadge>
                  </div>
                  <p className="truncate text-[11px] text-[color:var(--label-tertiary)]">
                    {log.user_name || 'System'} · {log.user_email || 'System daemon'}
                  </p>
                </div>
              </div>

              <span className="num flex-shrink-0 font-mono text-[10px] text-[color:var(--label-tertiary)]">
                {new Date(log.created_at).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>

        {!metrics?.recentAudit?.length && (
          <p className="py-6 text-center text-[12px] text-[color:var(--label-tertiary)]">No audit events recorded yet.</p>
        )}
      </AppleCard>
    </div>
  );
};
