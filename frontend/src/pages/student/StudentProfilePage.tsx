import React, { useEffect, useState } from 'react';
import { BookOpen, IdCard, Mail, Save, University } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { StudentProfile } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

export const StudentProfilePage: React.FC = () => {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [form, setForm] = useState({ semester: 1, academic_year: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api.student.profile()
      .then((response) => {
        setProfile(response.data);
        setForm({ semester: response.data.semester, academic_year: response.data.academic_year });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try { const response = await api.student.updateProfile(form); setProfile(response.data); showToast('success', 'Academic profile updated'); }
    catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  };
  if (loading) return <LoadingSpinner message="Loading student profile..." />;
  if (!profile) return <div role="alert" className="rounded-xl bg-apple-red/10 p-4 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error || 'Student profile unavailable.'}</div>;

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Student account"
        title="Academic profile"
        description="Identity fields are controlled by the university; permitted academic fields can be updated below."
      />

      <AppleCard className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-apple-blue/10 text-[22px] font-semibold text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
            {profile.full_name?.charAt(0)}
          </div>
          <div className="min-w-0">
            <h2 className="text-title2 truncate text-[color:var(--label-primary)]">{profile.full_name}</h2>
            <p className="mt-1 text-[12px] text-[color:var(--label-secondary)]">
              {profile.course_name || 'Course not assigned'} · Semester {profile.semester}
            </p>
          </div>
        </div>
      </AppleCard>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Info icon={<IdCard />} label="Enrollment number" value={profile.enrollment_number} />
        <Info icon={<Mail />} label="University email" value={profile.email} />
        <Info icon={<University />} label="Department" value={profile.department_name} />
        <Info icon={<BookOpen />} label="Course" value={profile.course_name ? `${profile.course_code} · ${profile.course_name}` : 'Not assigned'} />
      </div>

      <form onSubmit={save}>
        <AppleCard className="space-y-5 p-5 sm:p-6">
          <SectionHeader
            title="Permitted updates"
            description="Enrollment number, course, department, name, and email require administrator verification."
          />

          {error && (
            <p role="alert" className="rounded-xl bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AppleInput
              label="Current semester"
              type="number"
              min={1}
              max={12}
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
            />
            <AppleInput
              label="Academic year"
              value={form.academic_year}
              pattern="\d{4}-\d{2,4}"
              placeholder="2026-27"
              onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
            />
          </div>

          <div className="flex justify-end border-t border-[color:var(--separator)] pt-5">
            <AppleButton type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
              Save changes
            </AppleButton>
          </div>
        </AppleCard>
      </form>
    </div>
  );
};

const Info: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <AppleCard className="flex items-center gap-3 p-4">
    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-apple-blue/10 text-apple-blue [&>svg]:h-[18px] [&>svg]:w-[18px] dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
      {icon}
    </span>
    <div className="min-w-0">
      <p className="eyebrow text-[color:var(--label-tertiary)]">{label}</p>
      <p className="mt-0.5 truncate text-[13px] font-semibold text-[color:var(--label-primary)]">{value || '—'}</p>
    </div>
  </AppleCard>
);
