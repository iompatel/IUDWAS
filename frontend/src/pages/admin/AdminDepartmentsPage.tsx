import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Department, User } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleSelect } from '../../components/ui/AppleSelect';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { AppleModal } from '../../components/ui/AppleModal';
import { DataTable, Column } from '../../components/ui/DataTable';
import { LoadingSpinner, EmptyState } from '../../components/ui/LoadingSpinner';
import { SectionHeader, PageHeader } from '../../components/ui/PageHeader';
import { Building, Plus, Edit2, Trash2, Users } from 'lucide-react';

export const AdminDepartmentsPage: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [facultyUsers, setFacultyUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [deptsRes, usersRes] = await Promise.all([
        api.departments.list(),
        api.users.list({ limit: 100 }),
      ]);
      setDepartments(deptsRes.data);
      setFacultyUsers(usersRes.data.filter((u) => ['DEPT_ADMIN', 'FACULTY', 'SUPER_ADMIN'].includes(u.role)));
    } catch (err: any) {
      showToast('error', 'Failed to load departments', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreateModal = () => {
    setEditingDept(null);
    setFormData({
      name: '',
      code: '',
      head_user_id: '',
      parent_dept_id: '',
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setEditingDept(dept);
    setFormData({
      name: dept.name,
      code: dept.code,
      head_user_id: dept.head_user_id || '',
      parent_dept_id: dept.parent_dept_id || '',
      is_active: dept.is_active,
    });
    setIsModalOpen(true);
  };

  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    head_user_id: '',
    parent_dept_id: '',
    is_active: true,
  });
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.code) {
      showToast('warning', 'Required fields', 'Department name and code are required');
      return;
    }

    const isSaving = !!editingDept;
    try {
      if (editingDept) {
        await api.departments.update(editingDept.department_id, formData);
        showToast('success', 'Department updated', 'Changes saved.');
      } else {
        await api.departments.create(formData);
        showToast('success', 'Department created', 'New university department added.');
      }
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast('error', 'Operation failed', err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTargetDept) return;
    try {
      const res = await api.departments.delete(deleteTargetDept.department_id);
      showToast('info', 'Department removed', (res.data as any)?.message || 'Department removed.');
      setDeleteTargetDept(null);
      loadData();
    } catch (err: any) {
      showToast('error', 'Delete failed', err.message);
    }
  };

  const [deleteTargetDept, setDeleteTargetDept] = useState<Department | null>(null);

  const columns: Column<Department>[] = [
    {
      header: 'Department name & code',
      accessorKey: 'name',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-apple-blue/10 text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
            <Building className="h-4.5 w-4.5" />
          </div>
          <div>
            <span className="font-semibold text-[color:var(--label-primary)]">{row.name}</span>
            <p className="text-[10px] text-[color:var(--label-tertiary)]">{row.code}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Department head',
      accessorKey: 'head_user_name',
      cell: (row) => (
        <span className="text-[10px] text-[color:var(--label-tertiary)]">
          {row.head_user_name ? `${row.head_user_name} (${row.head_user_email || ''})` : '— Unassigned'}
        </span>
      ),
    },
    {
      header: 'Parent unit',
      accessorKey: 'parent_dept_name',
      cell: (row) => (
        <span className="text-[10px] text-[color:var(--label-tertiary)]">
          {row.parent_dept_name || 'Top-level division'}
        </span>
      ),
    },
    {
      header: 'Users',
      accessorKey: 'user_count',
      cell: (row) => (
        <div className="flex items-center gap-1.5 text-[10px] text-[color:var(--label-tertiary)]">
          <Users className="h-3.5 w-3.5" />
          <span>{row.user_count || 0}</span>
        </div>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'is_active',
      cell: (row) => (
        <AppleBadge variant={row.is_active ? 'green' : 'gray'} size="sm" dot>
          {row.is_active ? 'Active' : 'Inactive'}
        </AppleBadge>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Administration"
        title="Department management"
        description="Configure academic schools, divisions, department heads, and hierarchy trees."
        actions={
          <AppleButton variant="primary" size="md" icon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
            Add department
          </AppleButton>
        }
      />

      <div className="mt-6">
        <AppleCard className="p-3.5 space-y-3">
          <SectionHeader
            title="Departments"
            description="Click a row to view details, or use the table filters."
          />
          <DataTable
            columns={columns}
            data={departments}
            loading={loading}
            emptyTitle="No departments found"
            emptyDescription="Create your first academic department."
          />
        </AppleCard>
      </div>

      {/* Modal */}
      <AppleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingDept ? `Edit department: ${editingDept.name}` : 'Create academic department'}
        subtitle="Define organizational structure, code, and assign department chair."
        maxWidth="md"
        actions={
          <>
            <AppleButton variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </AppleButton>
            <AppleButton variant="primary" onClick={handleSubmit}>
              {editingDept ? 'Update' : 'Create'}
            </AppleButton>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); handleSubmit(e); }} className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AppleInput label="Department name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
            <AppleInput label="Department code" value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} required />
          </div>

          <div className="grid grid-cols-1 gap-3">
            <AppleSelect label="Department head" value={formData.head_user_id} onChange={(e) => setFormData({ ...formData, head_user_id: e.target.value })}>
              <option value="">Select a user</option>
              {facultyUsers.map((u) => (
                <option key={u.user_id} value={u.user_id}>{u.full_name || u.email}</option>
              ))}
            </AppleSelect>

            <AppleSelect label="Parent department" value={formData.parent_dept_id} onChange={(e) => setFormData({ ...formData, parent_dept_id: e.target.value })}>
              <option value="">Top-level division</option>
              {departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>{d.name} ({d.code})</option>
              ))}
            </AppleSelect>
          </div>

          <div className="flex items-center gap-3">
            <AppleSelect
              label="Status"
              value={formData.is_active ? 'active' : 'inactive'}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.value === 'active' })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </AppleSelect>

            <AppleButton variant="ghost" size="sm" onClick={() => openCreateModal()}>Reset</AppleButton>
          </div>
        </form>
      </AppleModal>

      {isModalOpen && <div className="fixed inset-0 z-40" onClick={() => setIsModalOpen(false)} aria-hidden="true" />}
    </div>
  );
};