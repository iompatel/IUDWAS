import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, FileCog, GraduationCap, Pencil, Plus, UserRoundCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DocumentTypeDefinition, StudentProfile, FacultyProfile } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { AppleModal } from '../../components/ui/AppleModal';
import { AppleSegmentedControl } from '../../components/ui/AppleSegmentedControl';
import { LoadingSpinner, EmptyState } from '../../components/ui/LoadingSpinner';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { Users } from 'lucide-react';

type Tab = 'students' | 'faculty' | 'courses' | 'types' | 'templates';

export const AcademicManagementPage: React.FC<{ initialTab?: Tab }> = ({ initialTab = 'students' }) => {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [faculty, setFaculty] = useState<FacultyProfile[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [types, setTypes] = useState<DocumentTypeDefinition[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [editingStudent, setEditingStudent] = useState<StudentProfile | null>(null);
  const [editingFaculty, setEditingFaculty] = useState<FacultyProfile | null>(null);
  const [editingType, setEditingType] = useState<DocumentTypeDefinition | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [studentForm, setStudentForm] = useState({ enrollment_number: '', course_id: '', semester: 1, academic_year: '2026-27' });
  const [facultyForm, setFacultyForm] = useState({ employee_id: '', designation: '' });
  const [courseForm, setCourseForm] = useState({ name: '', code: '', department_id: '', duration_years: 4 });
  const [typeForm, setTypeForm] = useState({ name: '', code: '', description: '', sla_days: 5, requires_document: true, requires_approval: true, is_active: true });
  const [templateForm, setTemplateForm] = useState({ name: '', code: '', document_type_id: '', body_template: '', is_active: true });
  const [courseOpen, setCourseOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [studentsRes, facultyRes, coursesRes, typesRes, templatesRes] = await Promise.all([api.academic.students(), api.academic.faculty(), api.academic.courses(), api.academic.documentTypes(), isAdmin ? api.academic.templates() : Promise.resolve({ data: [] })]);
      setStudents(studentsRes.data); setFaculty(facultyRes.data); setCourses(coursesRes.data); setTypes(typesRes.data); setTemplates(templatesRes.data);
    } catch (err: any) { showToast('error', 'Academic records unavailable', err.message); }
    finally { setLoading(false); }
  }, [isAdmin]);
  useEffect(() => { void load(); }, [load]);

  const openStudent = (student: StudentProfile) => { setError(''); setEditingStudent(student); setStudentForm({ enrollment_number: student.enrollment_number || '', course_id: student.course_id || '', semester: student.semester || 1, academic_year: student.academic_year || '2026-27' }); };
  const openFaculty = (member: FacultyProfile) => { setError(''); setEditingFaculty(member); setFacultyForm({ employee_id: member.employee_id || '', designation: member.designation || 'Assistant Professor' }); };
  const openType = (type?: DocumentTypeDefinition) => { setError(''); setEditingType(type || ({ type_id: '', name: '', code: '', description: '', sla_days: 5, requires_document: true, requires_approval: true, is_active: true } as DocumentTypeDefinition)); setTypeForm({ name: type?.name || '', code: type?.code || '', description: type?.description || '', sla_days: type?.sla_days || 5, requires_document: type?.requires_document ?? true, requires_approval: type?.requires_approval ?? true, is_active: type?.is_active ?? true }); };
  const openTemplate = (template?: any) => { setError(''); setEditingTemplate(template || { template_id: '' }); setTemplateForm({ name: template?.name || '', code: template?.code || '', document_type_id: template?.document_type_id || '', body_template: template?.body_template || 'This is to certify that {{student_name}}, enrollment number {{enrollment_number}}, is a bona fide student of {{university_name}} in {{course_name}} for academic year {{academic_year}}.', is_active: template?.is_active ?? true }); };

  const saveStudent = async () => { if (!editingStudent) return; setSaving(true); setError(''); try { await api.academic.saveStudentProfile(editingStudent.user_id, studentForm); showToast('success', 'Student profile saved'); setEditingStudent(null); await load(); } catch (err: any) { setError(err.message); } finally { setSaving(false); } };
  const saveFaculty = async () => { if (!editingFaculty) return; setSaving(true); setError(''); try { await api.academic.saveFacultyProfile(editingFaculty.user_id, facultyForm); showToast('success', 'Faculty profile saved'); setEditingFaculty(null); await load(); } catch (err: any) { setError(err.message); } finally { setSaving(false); } };
  const saveCourse = async () => { setSaving(true); setError(''); try { await api.academic.createCourse({ ...courseForm, department_id: courseForm.department_id || undefined }); showToast('success', 'Course created'); setCourseOpen(false); setCourseForm({ name: '', code: '', department_id: '', duration_years: 4 }); await load(); } catch (err: any) { setError(err.message); } finally { setSaving(false); } };
  const saveType = async () => { if (!editingType) return; setSaving(true); setError(''); try { if (editingType.type_id) { await api.academic.updateDocumentType(editingType.type_id, typeForm); } else { const { name, code, description, sla_days, requires_document, requires_approval } = typeForm; await api.academic.createDocumentType({ name, code, description, sla_days, requires_document, requires_approval }); } showToast('success', 'Document type saved'); setEditingType(null); await load(); } catch (err: any) { setError(err.message); } finally { setSaving(false); } };
  const saveTemplate = async () => { if (!editingTemplate) return; setSaving(true); setError(''); try { if (editingTemplate.template_id) { await api.academic.updateTemplate(editingTemplate.template_id, templateForm); } else { const { name, code, document_type_id, body_template } = templateForm; await api.academic.createTemplate({ name, code, document_type_id, body_template }); } showToast('success', 'Certificate template saved'); setEditingTemplate(null); await load(); } catch (err: any) { setError(err.message); } finally { setSaving(false); } };

  if (loading) return <LoadingSpinner message="Loading academic master data..." />;

  const renderStudentRows = () => students.map((student) => (
    <AppleCard key={student.user_id} className="p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[color:var(--label-primary)] truncate">{student.full_name}</h3>
          <p className="text-[10px] text-[color:var(--label-tertiary)]">{student.enrollment_number || 'Profile incomplete'} · {student.course_name || 'No course assigned'}</p>
          <p className="text-[11px] text-[color:var(--label-secondary)]">Semester {student.semester || '—'} · {student.academic_year || '—'}</p>
        </div>
        <AppleButton variant="ghost" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openStudent(student)}>Academic profile</AppleButton>
      </div>
    </AppleCard>
  ));

  const renderFacultyRows = () => faculty.map((member) => (
    <AppleCard key={member.user_id} className="p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[color:var(--label-primary)] truncate">{member.full_name}</h3>
          <p className="text-[10px] text-[color:var(--label-tertiary)]">{member.employee_id || 'Profile incomplete'} · {member.designation || 'Designation pending'}</p>
          <p className="text-[11px] text-[color:var(--label-secondary)]">{member.pending_assignments || 0} pending approvals</p>
        </div>
        <AppleButton variant="ghost" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openFaculty(member)}>Employment profile</AppleButton>
      </div>
    </AppleCard>
  ));

  const renderCourses = () => courses.map((course) => (
    <AppleCard key={course.course_id} className="p-3 space-y-2">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-headline font-bold text-[color:var(--label-primary)]">{course.name}</h3>
          <p className="text-[11px] text-[color:var(--label-secondary)]">{course.department_name || 'University-wide'} · {course.duration_years} years</p>
          <p className="text-[12px] text-[color:var(--label-tertiary)]">{course.student_count || 0} enrolled students</p>
        </div>
        <AppleButton variant="ghost" size="sm" onClick={() => openType()}>Edit</AppleButton>
      </div>
    </AppleCard>
  ));

  const renderTypes = () => types.map((type) => (
    <AppleCard key={type.type_id} className="p-3 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-headline font-bold text-[color:var(--label-primary)]">{type.name}</h2>
          <p className="text-[10px] text-[color:var(--label-tertiary)] mt-1">{type.code}</p>
          <p className="text-[11px] text-[color:var(--label-secondary)] mt-1 min-h-[32px]">{type.description}</p>
        </div>
        <div className="flex items-center justify-between text-[11px] text-[color:var(--label-tertiary)] border-t border-[color:var(--separator)] pt-2">
          <span>{type.sla_days} day SLA</span>
          <span>{type.requires_document ? 'Document required' : 'No upload required'}</span>
        </div>
      </div>
    </AppleCard>
  ));

  const renderTemplates = () => templates.map((template) => (
    <AppleCard key={template.template_id} className="p-3 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-headline font-bold text-[color:var(--label-primary)]">{template.name}</h2>
          <p className="text-[10px] text-[color:var(--label-secondary)] mt-1">{template.code} · {template.document_type_name}</p>
          <p className="text-[11px] text-[color:var(--label-secondary)] line-clamp-3">{template.body_template}</p>
        </div>
        <AppleButton variant="ghost" size="sm" onClick={() => openTemplate(template)}>Edit</AppleButton>
      </div>
    </AppleCard>
  ));

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Academic administration"
        title="Academic directory"
        description="Student, faculty, course, and certificate template records."
      />

      <div className="overflow-x-auto">
        <AppleSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'students', label: 'Students', count: students.length, icon: <GraduationCap className="h-4 w-4" /> },
            { value: 'faculty', label: 'Faculty', count: faculty.length, icon: <UserRoundCheck className="h-4 w-4" /> },
            { value: 'courses', label: 'Courses', count: courses.length, icon: <BookOpen className="h-4 w-4" /> },
            { value: 'types', label: 'Document types', count: types.length, icon: <FileCog className="h-4 w-4" /> },
          ]}
          size="md"
        />
      </div>

      {tab === 'students' && <AppleCard className="p-5"><div className="divide-y divide-[color:var(--separator)]">{React.Children.count(students) ? renderStudentRows() : <EmptyState title="No student accounts in this scope." />}</div></AppleCard>}

      {tab === 'faculty' && <AppleCard className="p-5"><div className="divide-y divide-[color:var(--separator)]">{React.Children.count(faculty) ? renderFacultyRows() : <EmptyState title="No faculty accounts in this scope." />}</div></AppleCard>}

      {tab === 'courses' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{renderCourses()}</div>}

      {tab === 'types' && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{renderTypes()}</div>}

      {tab === 'templates' && <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{renderTemplates()}</div>}

      <AppleModal isOpen={!!editingStudent} onClose={() => setEditingStudent(null)} title={editingStudent?.full_name ? 'Edit student academic profile' : 'Create student academic profile'} subtitle={editingStudent?.full_name} actions={<><AppleButton variant="secondary" onClick={() => setEditingStudent(null)}>Cancel</AppleButton><AppleButton loading={saving} onClick={saveStudent}>Save profile</AppleButton></>}><div className="space-y-4">{error && <p role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error}</p>}<AppleInput label="Enrollment number" value={studentForm.enrollment_number} onChange={(e) => setStudentForm({ ...studentForm, enrollment_number: e.target.value.toUpperCase() })} /><AppleSelect label="Course" value={studentForm.course_id} onChange={(e) => setStudentForm({ ...studentForm, course_id: e.target.value })}><option value="">Select course</option>{courses.map((course) => <option key={course.course_id} value={course.course_id}>{course.code} · {course.name}</option>)}</AppleSelect><div className="grid grid-cols-2 gap-3"><AppleInput label="Semester" type="number" min={1} max={12} value={studentForm.semester} onChange={(e) => setStudentForm({ ...studentForm, semester: Number(e.target.value) })} /><AppleInput label="Academic year" value={studentForm.academic_year} onChange={(e) => setStudentForm({ ...studentForm, academic_year: e.target.value })} placeholder="2026-27" /></div></div></AppleModal>

      <AppleModal isOpen={!!editingFaculty} onClose={() => setEditingFaculty(null)} title={editingFaculty?.full_name ? 'Edit faculty employment profile' : 'Create faculty employment profile'} subtitle={editingFaculty?.full_name} actions={<><AppleButton variant="secondary" onClick={() => setEditingFaculty(null)}>Cancel</AppleButton><AppleButton loading={saving} onClick={saveFaculty}>Save profile</AppleButton></>}><div className="space-y-4">{error && <p role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error}</p>}<AppleInput label="Employee ID" value={facultyForm.employee_id} onChange={(e) => setFacultyForm({ ...facultyForm, employee_id: e.target.value.toUpperCase() })} /><AppleInput label="Designation" value={facultyForm.designation} onChange={(e) => setFacultyForm({ ...facultyForm, designation: e.target.value })} placeholder="Associate Professor" /></div></AppleModal>

      <AppleModal isOpen={courseOpen} onClose={() => setCourseOpen(false)} title="Create academic course" actions={<><AppleButton variant="secondary" onClick={() => setCourseOpen(false)}>Cancel</AppleButton><AppleButton loading={saving} onClick={saveCourse}>Create course</AppleButton></>}><div className="space-y-4">{error && <p role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error}</p>}<AppleInput label="Course name" value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} /><AppleInput label="Course code" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value.toUpperCase() })} /></div></AppleModal>

      <AppleModal isOpen={!!editingType} onClose={() => setEditingType(null)} title={editingType?.type_id ? 'Edit document type' : 'Create document type'} actions={<><AppleButton variant="secondary" onClick={() => setEditingType(null)}>Cancel</AppleButton><AppleButton loading={saving} onClick={saveType}>Save type</AppleButton></>}><div className="space-y-4">{error && <p role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error}</p>}<AppleInput label="Name" value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} /><AppleInput label="Code" value={typeForm.code} onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value.toUpperCase() })} /><AppleInput label="Description" value={typeForm.description} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} /><AppleInput label="SLA days" type="number" min={1} max={90} value={typeForm.sla_days} onChange={(e) => setTypeForm({ ...typeForm, sla_days: Number(e.target.value) })} /><div className="flex items-center gap-3 min-h-[44px] text-sm"><label className="flex-1"><input type="checkbox" checked={typeForm.requires_document} onChange={(e) => setTypeForm({ ...typeForm, requires_document: e.target.checked })} /> Supporting document required</label><label className="flex-1"><input type="checkbox" checked={typeForm.is_active} onChange={(e) => setTypeForm({ ...typeForm, is_active: e.target.checked })} /> Active for new requests</label></div></div></AppleModal>

      <AppleModal isOpen={!!editingTemplate} onClose={() => setEditingTemplate(null)} title={editingTemplate?.template_id ? 'Edit certificate template' : 'Create certificate template'} subtitle="Supported placeholders: student_name, enrollment_number, department_name, course_name, academic_year, university_name." maxWidth="xl" actions={<><AppleButton variant="secondary" onClick={() => setEditingTemplate(null)}>Cancel</AppleButton><AppleButton loading={saving} onClick={saveTemplate}>Save template</AppleButton></>}><div className="space-y-4">{error && <p role="alert" className="rounded-xl border border-apple-red/20 bg-apple-red/10 p-3 text-[12px] text-[#d70015] dark:text-[#ff6961]">{error}</p>}<div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><AppleInput label="Template name" value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} /><AppleInput label="Template code" value={templateForm.code} onChange={(e) => setTemplateForm({ ...templateForm, code: e.target.value.toUpperCase() })} /></div><AppleSelect label="Document type" value={templateForm.document_type_id} onChange={(e) => setTemplateForm({ ...templateForm, document_type_id: e.target.value })}><option value="">Select document type</option>{types.map((type) => <option key={type.type_id} value={type.type_id}>{type.name}</option>)}</AppleSelect><div className="space-y-1.5"><label htmlFor="template-body" className="text-sm font-semibold text-[color:var(--label-primary)]">Certificate body</label><textarea id="template-body" rows={7} value={templateForm.body_template} onChange={(e) => setTemplateForm({ ...templateForm, body_template: e.target.value })} className="w-full rounded-xl border border-transparent bg-[color:var(--fill)] p-3.5 text-body text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] transition-colors focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15" /></div>{editingTemplate?.template_id && <label className="flex items-center gap-3 min-h-[44px] text-sm"><input type="checkbox" checked={templateForm.is_active} onChange={(e) => setTemplateForm({ ...templateForm, is_active: e.target.checked })} /> Active for new requests</label>}</div></AppleModal>
    </div>
  );
};