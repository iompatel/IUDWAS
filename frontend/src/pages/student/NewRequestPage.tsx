import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, FileText, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DocumentItem, DocumentTypeDefinition } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

export const NewRequestPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast, celebrate } = useToast();
  const navigate = useNavigate();
  const [types, setTypes] = useState<DocumentTypeDefinition[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ document_type_id: '', title: '', purpose: '', priority: 'NORMAL' });
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const selectedType = types.find((type) => type.type_id === form.document_type_id);
  const requiresDocument = selectedType?.requires_document ?? true;

  useEffect(() => {
    Promise.all([api.requests.types(), api.documents.list({ uploaded_by: user?.user_id, limit: 100 })])
      .then(([typesRes, docsRes]) => { setTypes(typesRes.data); setDocuments(docsRes.data.filter((doc) => doc.uploaded_by === user?.user_id)); })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user?.user_id]);

  const selectType = (id: string) => {
    const type = types.find((item) => item.type_id === id);
    setForm((current) => ({ ...current, document_type_id: id, title: type ? `${type.name} Request` : current.title }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!form.document_type_id || !form.title.trim() || !form.purpose.trim()) {
      setError('Choose a request type, add a title, and explain the purpose.');
      return;
    }
    if (requiresDocument && !selectedDocs.length) {
      setError('Select at least one supporting document for this service.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await api.requests.create({ ...form, document_ids: selectedDocs });
      showToast('success', 'Application submitted', `${response.data.request_number} entered the automation queue.`);
      celebrate();
      navigate(`/student/requests/${response.data.request_id}`);
    } catch (err: any) {
      setError(err.message);
    } finally { setSubmitting(false); }
  };

  if (loading) return <LoadingSpinner message="Preparing request services..." />;

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Student services"
        title="New document request"
        description="Supporting files, when required, are processed automatically and then reviewed by authorized university staff."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Request process">
        {[
          ['1', 'Submit', 'Choose a service and document'],
          ['2', 'Verify', 'Automation plus human review'],
          ['3', 'Receive', 'Download the approved PDF'],
        ].map(([n, title, text]) => (
          <AppleCard key={n} className="flex gap-3 p-4">
            <span className="num flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-apple-blue text-[11px] font-semibold text-white">
              {n}
            </span>
            <div>
              <h2 className="text-[13px] font-semibold text-[color:var(--label-primary)]">{title}</h2>
              <p className="mt-0.5 text-[11px] text-[color:var(--label-tertiary)]">{text}</p>
            </div>
          </AppleCard>
        ))}
      </div>

      <form onSubmit={submit} noValidate>
        <AppleCard className="space-y-6 p-5 sm:p-7">
          {error && (
            <div role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3.5 text-[12px] font-medium text-[#d70015] dark:text-[#ff6961]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AppleSelect label="Document service" value={form.document_type_id} onChange={(e) => selectType(e.target.value)} required>
              <option value="">Select a certificate or service</option>
              {types.map((type) => (
                <option key={type.type_id} value={type.type_id}>
                  {type.name} · {type.sla_days} day SLA
                </option>
              ))}
            </AppleSelect>
            <AppleSelect
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              options={[
                { value: 'NORMAL', label: 'Normal' },
                { value: 'IMPORTANT', label: 'Important' },
                { value: 'URGENT', label: 'Urgent' },
              ]}
            />
          </div>

          <AppleInput label="Application title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required />

          <div className="space-y-1.5">
            <label htmlFor="request-purpose" className="block text-[12px] font-semibold text-[color:var(--label-secondary)]">
              Purpose
            </label>
            <textarea
              id="request-purpose"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              rows={4}
              maxLength={1500}
              required
              placeholder="Explain why you need this official document."
              className="w-full resize-y rounded-xl border border-transparent bg-[color:var(--fill)] px-3.5 py-3 text-body text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] transition-colors focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15"
            />
          </div>

          <fieldset className="space-y-3">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <legend className="text-[13px] font-semibold text-[color:var(--label-primary)]">Supporting documents</legend>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--label-tertiary)]">
                  {requiresDocument
                    ? 'Select clear proof containing your name and enrollment number.'
                    : 'This service does not require a supporting document. You may still attach optional evidence.'}
                </p>
              </div>
              <AppleButton type="button" variant="ghost" size="sm" icon={<Upload className="h-4 w-4" />} onClick={() => navigate('/student/documents?action=upload')}>
                Upload another
              </AppleButton>
            </div>

            {documents.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {documents.map((doc) => {
                  const checked = selectedDocs.includes(doc.document_id);
                  return (
                    <label
                      key={doc.document_id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                        checked
                          ? 'border-apple-blue/50 bg-apple-blue/[0.08]'
                          : 'border-[color:var(--separator)] hover:bg-[color:var(--fill)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedDocs((current) => checked ? current.filter((id) => id !== doc.document_id) : [...current, doc.document_id])}
                        className="sr-only"
                      />
                      <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border ${
                        checked ? 'border-apple-blue bg-apple-blue text-white' : 'border-[color:var(--label-quaternary)]'
                      }`}>
                        {checked && <CheckCircle2 className="h-3.5 w-3.5" />}
                      </span>
                      <FileText className="h-[18px] w-[18px] flex-shrink-0 text-apple-blue" />
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-semibold text-[color:var(--label-primary)]">{doc.title}</span>
                        <span className="block truncate text-[11px] text-[color:var(--label-tertiary)]">{doc.file_name}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : requiresDocument ? (
              <div className="rounded-xl border border-dashed border-[color:var(--separator-strong)] p-6 text-center">
                <FileText className="mx-auto h-7 w-7 text-[color:var(--label-tertiary)]" />
                <p className="mt-2 text-[13px] font-semibold text-[color:var(--label-primary)]">Upload a supporting document first</p>
                <AppleButton type="button" size="sm" className="mt-3" onClick={() => navigate('/student/documents?action=upload')}>
                  Open document vault
                </AppleButton>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[color:var(--separator-strong)] p-6 text-center">
                <ShieldCheck className="mx-auto h-7 w-7 text-[#248A3D] dark:text-[#5BE07C]" />
                <p className="mt-2 text-[13px] font-semibold text-[color:var(--label-primary)]">No supporting document required</p>
                <p className="mt-1 text-[11px] text-[color:var(--label-tertiary)]">Submit now, or attach optional evidence from your document vault.</p>
                <AppleButton type="button" variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/student/documents?action=upload')}>
                  Attach optional document
                </AppleButton>
              </div>
            )}
          </fieldset>

          <div className="flex items-start gap-3 rounded-xl border border-apple-green/20 bg-apple-green/10 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#248A3D] dark:text-[#5BE07C]" />
            <p className="text-[11px] leading-relaxed text-[color:var(--label-secondary)]">
              <strong className="font-semibold text-[color:var(--label-primary)]">Approval is policy-controlled.</strong>{' '}
              The system validates your evidence and records whether approval was automated or completed by an authorized reviewer.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--separator)] pt-5 sm:flex-row sm:justify-end">
            <AppleButton type="button" variant="secondary" onClick={() => navigate(-1)}>Cancel</AppleButton>
            <AppleButton type="submit" loading={submitting} disabled={!form.document_type_id || (requiresDocument && !documents.length)}>
              Submit application
            </AppleButton>
          </div>
        </AppleCard>
      </form>
    </div>
  );
};
