import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Award, Check, Clock3, Download,
  FileText, RefreshCw, Search, Send, UserCheck, X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLiveEvents } from '../../context/LiveUpdatesContext';
import { DocumentItem, DocumentRequest, FacultyProfile, RequestStatus } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleModal } from '../../components/ui/AppleModal';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { EmptyState, LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { WorkflowProgress, requestStatusBadge } from '../../components/ui/WorkflowProgress';

const statuses: Array<{ value: string; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'VALIDATING', label: 'Processing' },
  { value: 'NEEDS_CORRECTION', label: 'Correction required' },
  { value: 'PENDING_DEPT_REVIEW', label: 'Department review' },
  { value: 'PENDING_APPROVAL', label: 'Faculty approval' },
  { value: 'READY', label: 'Ready' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CLOSED', label: 'Closed' },
];

function basePath(role?: string): string {
  if (role === 'STUDENT') return '/student/requests';
  if (role === 'FACULTY') return '/faculty/requests';
  if (role === 'DEPT_ADMIN') return '/department/requests';
  return '/admin/workflows';
}

const priorityVariant = (priority?: string): 'red' | 'orange' | 'gray' => {
  if (priority === 'URGENT' || priority === 'HIGH') return 'red';
  if (priority === 'NORMAL') return 'orange';
  return 'gray';
};

export const RequestsPage: React.FC<{ defaultStatus?: RequestStatus }> = ({ defaultStatus }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const status = params.get('status') || defaultStatus || '';

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350); return () => clearTimeout(timer); }, [search]);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.requests.list({ page, limit: 12, status: status || undefined, search: debouncedSearch || undefined });
      setRequests(response.data); setTotalPages(response.meta?.totalPages || 1);
    } catch (error: any) { showToast('error', 'Requests unavailable', error.message); }
    finally { setLoading(false); }
  }, [page, status, debouncedSearch, showToast]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['request:changed'], () => void load());

  const heading = user?.role === 'STUDENT' ? 'My applications' : user?.role === 'FACULTY' ? 'Assigned requests' : user?.role === 'DEPT_ADMIN' ? 'Department queue' : 'University workflows';
  const isFiltered = Boolean(status || debouncedSearch);

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Workflow center"
        title={heading}
        description="Every automated operation and reviewer decision is tracked in one timeline."
        actions={
          user?.role === 'STUDENT' ? (
            <AppleButton icon={<Send className="h-4 w-4" />} onClick={() => navigate('/student/new-request')}>
              New request
            </AppleButton>
          ) : undefined
        }
      />

      <AppleCard className="p-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px_auto]">
          <AppleInput
            aria-label="Search requests"
            icon={<Search className="h-4 w-4" />}
            placeholder="Search number, title, or requester"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <AppleSelect
            aria-label="Filter by status"
            value={status}
            options={statuses}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              if (e.target.value) next.set('status', e.target.value); else next.delete('status');
              setParams(next); setPage(1);
            }}
          />
          <AppleButton variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()}>
            Refresh
          </AppleButton>
        </div>
      </AppleCard>

      {loading ? (
        <LoadingSpinner message="Loading workflow records..." />
      ) : !requests.length ? (
        <AppleCard className="p-0">
          <EmptyState
            title={isFiltered ? 'No requests match these filters' : 'No requests yet'}
            description={isFiltered ? 'Clear the search or choose a different status to widen the result set.' : 'Applications appear here once someone submits a request.'}
            action={
              user?.role === 'STUDENT' ? (
                <AppleButton size="sm" onClick={() => navigate('/student/new-request')}>Create a request</AppleButton>
              ) : undefined
            }
          />
        </AppleCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {requests.map((request) => (
            <AppleCard
              key={request.request_id}
              hoverable
              onClick={() => navigate(`${basePath(user?.role)}/${request.request_id}`)}
              className="cursor-pointer space-y-4 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="num font-mono text-[11px] text-[color:var(--label-tertiary)]">{request.request_number}</p>
                  <h2 className="mt-1 truncate text-[15px] font-semibold text-[color:var(--label-primary)]">{request.title}</h2>
                  <p className="mt-1 truncate text-[12px] text-[color:var(--label-secondary)]">
                    {request.requester_name ? `${request.requester_name} · ` : ''}{request.document_type_name}
                  </p>
                </div>
                <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
                  {requestStatusBadge(request.status)}
                  <AppleBadge variant={priorityVariant(request.priority)}>{request.priority}</AppleBadge>
                </div>
              </div>

              <WorkflowProgress stage={request.current_stage} status={request.status} compact />

              <div className="flex items-center justify-between border-t border-[color:var(--separator)] pt-3 text-[11px] text-[color:var(--label-tertiary)]">
                <span className="flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5" />
                  Updated {new Date(request.updated_at).toLocaleDateString()}
                </span>
                {request.due_at && <span>SLA {new Date(request.due_at).toLocaleDateString()}</span>}
              </div>
            </AppleCard>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <AppleButton variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            Previous
          </AppleButton>
          <span className="num text-[11px] font-medium text-[color:var(--label-tertiary)]">
            Page {page} of {totalPages}
          </span>
          <AppleButton variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
            Next
          </AppleButton>
        </div>
      )}
    </div>
  );
};

type ActionMode = 'verify' | 'approve' | 'reject' | 'resubmit' | null;

export const RequestDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { showToast, celebrate } = useToast();
  const navigate = useNavigate();
  const [request, setRequest] = useState<DocumentRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<ActionMode>(null);
  const [remarks, setRemarks] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [faculty, setFaculty] = useState<FacultyProfile[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    try { setRequest((await api.requests.get(id)).data); }
    catch (error: any) { showToast('error', 'Request unavailable', error.message); }
    finally { setLoading(false); }
  }, [id, showToast]);
  useEffect(() => { void load(); }, [load]);
  useLiveEvents(['request:changed', 'automation:changed'], () => void load());

  useEffect(() => {
    if ((user?.role === 'DEPT_ADMIN' || user?.role === 'SUPER_ADMIN') && request?.status === 'PENDING_DEPT_REVIEW') {
      api.academic.faculty().then((response) => setFaculty(response.data)).catch(() => setFaculty([]));
    }
    if (user?.role === 'STUDENT' && ['NEEDS_CORRECTION', 'REJECTED'].includes(request?.status || '')) {
      api.documents.list({ uploaded_by: user.user_id, limit: 100 }).then((response) => setDocuments(response.data.filter((doc) => doc.uploaded_by === user.user_id))).catch(() => setDocuments([]));
    }
  }, [request?.status, user?.role, user?.user_id]);

  const requiresDocument = request?.requires_document !== false;

  const submitAction = async () => {
    if (!request || !action) return;
    setActionError('');
    if (remarks.trim().length < 3) { setActionError('Add a clear comment of at least 3 characters.'); return; }
    if (action === 'verify' && !facultyId) { setActionError('Assign an active faculty member before forwarding the request.'); return; }
    if (action === 'resubmit' && requiresDocument && !selectedDocs.length) { setActionError('Select at least one corrected document.'); return; }
    setSaving(true);
    try {
      if (action === 'verify') await api.workflows.verify(request.request_id, { remarks, faculty_user_id: facultyId });
      else if (action === 'approve') await api.workflows.approve(request.request_id, remarks);
      else if (action === 'reject') await api.workflows.reject(request.request_id, remarks);
      else await api.requests.resubmit(request.request_id, { document_ids: selectedDocs, remarks });
      showToast('success', 'Workflow updated', 'The decision was recorded in the immutable request history.');
      if (action === 'approve') celebrate();
      setAction(null); setRemarks(''); setFacultyId(''); setSelectedDocs([]); await load();
    } catch (error: any) { setActionError(error.message); }
    finally { setSaving(false); }
  };

  const downloadCertificate = async () => {
    if (!request?.generated_id) return;
    try { await api.certificates.download(request.generated_id, `${request.document_number || request.request_number}.pdf`); showToast('success', 'Certificate download started'); }
    catch (error: any) { showToast('error', 'Download failed', error.message); }
  };

  if (loading) return <LoadingSpinner message="Loading complete workflow history..." />;
  if (!request) return <EmptyState title="Request not found" description="The request is unavailable or outside your access scope." action={<AppleButton onClick={() => navigate(basePath(user?.role))}>Back to requests</AppleButton>} />;
  const canVerify = (user?.role === 'DEPT_ADMIN' || user?.role === 'SUPER_ADMIN') && request.status === 'PENDING_DEPT_REVIEW';
  const canDecide = (user?.role === 'FACULTY' || user?.role === 'SUPER_ADMIN') && request.status === 'PENDING_APPROVAL';
  const canResubmit = user?.role === 'STUDENT' && ['NEEDS_CORRECTION', 'REJECTED'].includes(request.status);

  const details: Array<[string, string]> = [
    ['Priority', request.priority],
    ['Current stage', request.current_stage.replace(/_/g, ' ')],
    ['Assigned to', request.assigned_to_name || 'Not assigned'],
    ['Submitted', request.submitted_at ? new Date(request.submitted_at).toLocaleString() : '—'],
    ['SLA due', request.due_at ? new Date(request.due_at).toLocaleString() : '—'],
  ];

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <button
        type="button"
        onClick={() => navigate(basePath(user?.role))}
        className="apple-press inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-medium text-[color:var(--label-secondary)] transition-colors hover:text-[color:var(--label-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to requests
      </button>

      <PageHeader
        eyebrow={request.request_number}
        title={request.title}
        description={`${request.requester_name} · ${request.document_type_name} · ${request.department_name}`}
        actions={
          <>
            {canVerify && (
              <>
                <AppleButton variant="destructive-tinted" icon={<X className="h-4 w-4" />} onClick={() => setAction('reject')}>Reject</AppleButton>
                <AppleButton icon={<UserCheck className="h-4 w-4" />} onClick={() => setAction('verify')}>Verify & assign</AppleButton>
              </>
            )}
            {canDecide && (
              <>
                <AppleButton variant="destructive-tinted" icon={<X className="h-4 w-4" />} onClick={() => setAction('reject')}>Reject</AppleButton>
                <AppleButton icon={<Check className="h-4 w-4" />} onClick={() => setAction('approve')}>Approve</AppleButton>
              </>
            )}
            {canResubmit && (
              <AppleButton icon={<RefreshCw className="h-4 w-4" />} onClick={() => setAction('resubmit')}>
                {requiresDocument ? 'Resubmit documents' : 'Resubmit request'}
              </AppleButton>
            )}
            {request.status === 'READY' && request.generated_id && (
              <AppleButton icon={<Download className="h-4 w-4" />} onClick={downloadCertificate}>Download certificate</AppleButton>
            )}
          </>
        }
      />

      <div className="flex items-center gap-2">
        {requestStatusBadge(request.status)}
        <AppleBadge variant={priorityVariant(request.priority)}>{request.priority}</AppleBadge>
      </div>

      <AppleCard className="p-5 sm:p-6">
        <SectionHeader title="Application progress" />
        <div className="mt-5">
          <WorkflowProgress stage={request.current_stage} status={request.status} />
        </div>
        {request.rejection_reason && (
          <div role="alert" className="mt-5 flex gap-3 rounded-2xl border border-apple-orange/20 bg-apple-orange/10 p-4">
            <AlertTriangle className="h-5 w-5 flex-shrink-0 text-[#B25E00] dark:text-[#FFB340]" />
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--label-primary)]">Action required</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--label-secondary)]">{request.rejection_reason}</p>
            </div>
          </div>
        )}
      </AppleCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <AppleCard className="space-y-4 p-5">
            <SectionHeader
              title="Supporting documents"
              description="OCR comparison assists staff; it is not an authenticity decision."
            />
            <div className="space-y-3">
              {request.documents?.map((doc) => (
                <div key={doc.document_id} className="rounded-2xl border border-[color:var(--separator)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 gap-3">
                      <FileText className="h-5 w-5 flex-shrink-0 text-apple-blue" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[color:var(--label-primary)]">{doc.title}</p>
                        <p className="truncate text-[11px] text-[color:var(--label-tertiary)]">{doc.file_name}</p>
                      </div>
                    </div>
                    <AppleBadge
                      variant={
                        ['VALIDATED', 'READY_FOR_HUMAN_REVIEW'].includes(doc.verification_status)
                          ? 'green'
                          : doc.verification_status === 'CORRECTION_REQUIRED'
                            ? 'orange'
                            : 'purple'
                      }
                    >
                      {doc.verification_status?.replace(/_/g, ' ')}
                    </AppleBadge>
                  </div>
                  {doc.validation_details?.checks && (
                    <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {doc.validation_details.checks.map((check: any) => (
                        <li key={check.field} className="flex items-center gap-2 text-[11px]">
                          <span className={`h-1.5 w-1.5 rounded-full ${check.status === 'MATCH' ? 'bg-apple-green' : 'bg-apple-orange'}`} />
                          <span className="font-medium text-[color:var(--label-primary)]">{check.field.replace(/_/g, ' ')}</span>
                          <span className="text-[color:var(--label-tertiary)]">{check.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {!request.documents?.length && (
                <p className="text-[12px] text-[color:var(--label-tertiary)]">
                  {requiresDocument ? 'No supporting documents are attached.' : 'No supporting document is required for this service.'}
                </p>
              )}
            </div>
          </AppleCard>

          <AppleCard className="space-y-4 p-5">
            <SectionHeader title="Audit timeline" description="Immutable record of every automated and human step." />
            <ol className="relative ml-3 space-y-5 border-l border-[color:var(--separator)]">
              {request.history?.map((item) => (
                <li key={item.history_id} className="relative ml-6">
                  <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-4 border-[color:var(--panel)] bg-apple-blue" />
                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold capitalize text-[color:var(--label-primary)]">{item.action.replace(/_/g, ' ')}</p>
                      <p className="mt-0.5 text-[11px] text-[color:var(--label-tertiary)]">
                        {item.actor_name || 'IUDWAS automation worker'} · {item.stage?.replace(/_/g, ' ')}
                      </p>
                      {item.remarks && (
                        <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--label-secondary)]">{item.remarks}</p>
                      )}
                    </div>
                    <time className="num whitespace-nowrap text-[10px] text-[color:var(--label-tertiary)]">
                      {new Date(item.created_at).toLocaleString()}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </AppleCard>
        </div>

        <div className="space-y-4">
          <AppleCard className="p-5">
            <SectionHeader title="Request details" />
            <dl className="mt-4 space-y-3">
              {details.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 text-[12px]">
                  <dt className="text-[color:var(--label-tertiary)]">{label}</dt>
                  <dd className="text-right font-semibold capitalize text-[color:var(--label-primary)]">{value}</dd>
                </div>
              ))}
            </dl>
          </AppleCard>

          {request.status === 'READY' && (
            <AppleCard className="p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-apple-green/10 text-[#248A3D] dark:bg-apple-green/20 dark:text-[#5BE07C]">
                <Award className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-headline text-[color:var(--label-primary)]">Official document ready</h2>
              <p className="mt-1.5 text-[12px] text-[color:var(--label-secondary)]">Reference: {request.document_number}</p>
              <AppleButton size="sm" className="mt-4 w-full" onClick={downloadCertificate}>
                Download verified PDF
              </AppleButton>
            </AppleCard>
          )}
        </div>
      </div>

      <AppleModal
        isOpen={!!action}
        onClose={() => !saving && setAction(null)}
        title={action === 'verify' ? 'Verify & assign request' : action === 'approve' ? 'Approve application' : action === 'reject' ? 'Reject application' : requiresDocument ? 'Resubmit corrected documents' : 'Resubmit request'}
        subtitle="Your action and comments become part of the permanent audit history."
        maxWidth="lg"
        actions={
          <>
            <AppleButton variant="secondary" onClick={() => setAction(null)} disabled={saving}>Cancel</AppleButton>
            <AppleButton variant={action === 'reject' ? 'destructive' : 'primary'} loading={saving} onClick={submitAction}>
              {action === 'verify' ? 'Verify & forward' : action === 'approve' ? 'Approve & generate' : action === 'reject' ? 'Reject request' : 'Resubmit'}
            </AppleButton>
          </>
        }
      >
        <div className="space-y-4">
          {actionError && (
            <div role="alert" className="rounded-xl bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">
              {actionError}
            </div>
          )}

          {action === 'verify' && (
            <AppleSelect label="Assign faculty / HOD" value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
              <option value="">Select responsible faculty</option>
              {faculty.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.full_name} · {member.designation || 'Faculty'}
                </option>
              ))}
            </AppleSelect>
          )}

          {action === 'resubmit' && (
            <fieldset className="space-y-2">
              <legend className="text-[12px] font-semibold text-[color:var(--label-secondary)]">
                {requiresDocument ? 'Corrected supporting documents' : 'Optional supporting documents'}
              </legend>
              {!documents.length && (
                <p className="text-[11px] leading-relaxed text-[color:var(--label-tertiary)]">
                  {requiresDocument ? 'Upload a corrected document from the Document Vault before resubmitting.' : 'This service does not require supporting documents. You may resubmit with a clear explanation.'}
                </p>
              )}
              {documents.map((doc) => (
                <label key={doc.document_id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[color:var(--separator)] p-3">
                  <input
                    type="checkbox"
                    checked={selectedDocs.includes(doc.document_id)}
                    onChange={() => setSelectedDocs((items) => items.includes(doc.document_id) ? items.filter((docId) => docId !== doc.document_id) : [...items, doc.document_id])}
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  <span className="truncate text-[12px] text-[color:var(--label-primary)]">{doc.title}</span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="space-y-1.5">
            <label htmlFor="decision-remarks" className="block text-[12px] font-semibold text-[color:var(--label-secondary)]">
              Comments / remarks
            </label>
            <textarea
              id="decision-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="Record the evidence and reason for this decision."
              className="w-full rounded-xl border border-transparent bg-[color:var(--fill)] p-3 text-body text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] transition-colors focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15"
            />
          </div>
        </div>
      </AppleModal>
    </div>
  );
};
