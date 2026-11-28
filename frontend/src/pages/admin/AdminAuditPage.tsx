import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AuditLog } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { AppleModal } from '../../components/ui/AppleModal';
import { DataTable, Column } from '../../components/ui/DataTable';
import { LoadingSpinner, EmptyState } from '../../components/ui/LoadingSpinner';
import { Code2, History, Search, Eye, ShieldAlert } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';

export const AdminAuditPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.audit.list({
        page,
        limit: 15,
        action: actionFilter || undefined,
        search: search.trim() || undefined,
      });
      setLogs(res.data);
      setTotal(res.meta?.total || 0);
      setTotalPages(res.meta?.totalPages || 1);
    } catch (err: any) {
      showToast('error', 'Failed to load audit trail', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, actionFilter]);

  const columns: Column<AuditLog>[] = [
    {
      header: 'Timestamp',
      accessorKey: 'created_at',
      cell: (row) => (
        <span className="text-[11px] text-[color:var(--label-tertiary)] font-mono whitespace-nowrap">
          {new Date(row.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      header: 'Action',
      accessorKey: 'action',
      cell: (row) => {
        let variant: any = 'blue';
        if (row.action.includes('REJECT') || row.action.includes('DELETE')) variant = 'red';
        if (row.action.includes('APPROVE')) variant = 'green';
        if (row.action.includes('LOGIN') || row.action.includes('AUTH')) variant = 'purple';
        return (
          <AppleBadge variant={variant} size="sm" className="text-[11px] font-medium">
            {row.action}
          </AppleBadge>
        );
      },
    },
    {
      header: 'Actor / user',
      accessorKey: 'user_name',
      cell: (row) => (
        <div className="min-w-0">
          <span className="font-semibold text-[color:var(--label-primary)]">{row.user_name || 'System / unauthenticated'}</span>
          <p className="text-[10px] text-[color:var(--label-tertiary)]">{row.user_email || '—'}</p>
        </div>
      ),
    },
    {
      header: 'Resource',
      accessorKey: 'resource_type',
      cell: (row) => (
        <span className="text-[10px] text-[color:var(--label-tertiary)] font-mono">
          {row.resource_type ? `${row.resource_type} #${row.resource_id?.slice(0, 8)}` : 'System'}
        </span>
      ),
    },
    {
      header: 'IP & client',
      accessorKey: 'ip_address',
      cell: (row) => (
        <span className="text-[10px] text-[color:var(--label-tertiary)] font-mono">
          {row.ip_address || '127.0.0.1'}
        </span>
      ),
    },
    {
      header: 'Inspect',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <AppleButton
            variant="ghost"
            size="sm"
            icon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setSelectedLog(row)}
            title="Inspect metadata payload"
            aria-label="Inspect metadata payload"
          >
            Inspect
          </AppleButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Security"
        title="Immutable security audit trail"
        description="Complete cryptographic event timeline covering auth, document mutations, and system changes."
      />

      <div className="mt-4 flex items-center gap-3">
        <AppleInput
          placeholder="Search by user email or ID..."
          icon={<Search className="h-4 w-4" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadData()}
        />
        <AppleSelect
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="max-w-[200px]"
        >
          <option value="">All security actions</option>
          <option value="AUTH_LOGIN">AUTH_LOGIN</option>
          <option value="AUTH_LOGOUT">AUTH_LOGOUT</option>
          <option value="DOCUMENT_UPLOAD">DOCUMENT_UPLOAD</option>
          <option value="DOCUMENT_VERSION_UPLOAD">DOCUMENT_VERSION_UPLOAD</option>
          <option value="WORKFLOW_STARTED">WORKFLOW_STARTED</option>
          <option value="WORKFLOW_APPROVED">WORKFLOW_APPROVED</option>
          <option value="WORKFLOW_REJECTED">WORKFLOW_REJECTED</option>
          <option value="USER_CREATED">USER_CREATED</option>
        </AppleSelect>
      </div>

      <DataTable
        columns={columns}
        data={logs}
        loading={loading}
        page={page}
        total={total}
        totalPages={totalPages}
        onPageChange={setPage}
        emptyTitle="No audit records found"
      />

      {/* Metadata Inspector Modal */}
      {selectedLog && (
        <AppleModal
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title={`Audit event: ${selectedLog.action}`}
          subtitle={`Event ID: ${selectedLog.log_id} · Recorded ${new Date(selectedLog.created_at).toLocaleString()}`}
          maxWidth="3xl"
          actions={
            <AppleButton variant="secondary" onClick={() => setSelectedLog(null)}>
              Close
            </AppleButton>
          }
        >
          <div className="space-y-4">
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
              <span className="text-[10px] text-[color:var(--label-tertiary)] uppercase font-bold">Actor account</span>
              <div className="min-w-0">
                <span className="font-semibold text-[color:var(--label-primary)]">{selectedLog.user_name || 'System'}</span>
                <p className="text-[10px] text-[color:var(--label-tertiary)]">{selectedLog.user_email || 'daemon'}</p>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3">
              <span className="text-[10px] text-[color:var(--label-tertiary)] uppercase font-bold">Client IP & agent</span>
              <div className="min-w-0">
                <span className="font-mono text-[10px] text-[color:var(--label-secondary)]">{selectedLog.ip_address || '127.0.0.1'}</span>
                <p className="truncate text-[10px] text-[color:var(--label-tertiary)]">{selectedLog.user_agent || 'Unknown browser'}</p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <h4 className="text-[11px] font-semibold text-[color:var(--label-secondary)] uppercase tracking-wider">
                <Code2 className="h-3.5 w-3.5 text-apple-blue" />
                Raw event payload (JSON)
              </h4>
              <div className="rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-3 font-mono text-[11px] text-[color:var(--label-primary)] whitespace-pre-wrap max-h-80 overflow-y-auto leading-relaxed">
                {(() => {
                  if (!selectedLog.details) return 'No extra metadata recorded.';
                  if (typeof selectedLog.details !== 'string') {
                    return JSON.stringify(selectedLog.details, null, 2);
                  }
                  try {
                    return JSON.stringify(JSON.parse(selectedLog.details), null, 2);
                  } catch {
                    return selectedLog.details;
                  }
                })()}
              </div>
            </div>
          </div>
        </AppleModal>
      )}
    </div>
  );
};