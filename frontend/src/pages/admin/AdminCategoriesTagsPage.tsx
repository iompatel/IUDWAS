import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DocCategory, Tag } from '../../types';
import { AppleCard } from '../../components/ui/AppleCard';
import { AppleButton } from '../../components/ui/AppleButton';
import { AppleInput } from '../../components/ui/AppleInput';
import { AppleBadge } from '../../components/ui/AppleBadge';
import { AppleModal } from '../../components/ui/AppleModal';
import { AppleSegmentedControl } from '../../components/ui/AppleSegmentedControl';
import { LoadingSpinner, EmptyState } from '../../components/ui/LoadingSpinner';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { Building, Plus, Edit2, Trash2, Tags, Palette } from 'lucide-react';
import { DataTable, Column } from '../../components/ui/DataTable';

type CategoryColumn = Column<DocCategory>;
type TagColumn = Column<Tag>;

export const AdminCategoriesTagsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'categories' | 'tags'>('categories');
  const [categories, setCategories] = useState<DocCategory[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [catsRes, tagsRes] = await Promise.all([api.categories.list(), api.tags.list()]);
      setCategories(catsRes.data);
      setTags(tagsRes.data);
    } catch (err: any) {
      showToast('error', 'Failed to load categories/tags', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('');
  const [isTagModalOpen, setIsTagModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteKind, setDeleteKind] = useState<'category' | 'tag' | null>(null);

  const openCatModal = () => {
    setCatName('');
    setCatCode('');
    setIsCatModalOpen(true);
    setEditId(null);
  };

  const openEditCatModal = (cat: DocCategory) => {
    setCatName(cat.name);
    setCatCode(cat.code);
    setEditId(cat.category_id);
    setIsCatModalOpen(true);
  };

  const openTagModal = () => {
    setTagName('');
    setTagColor('');
    setIsTagModalOpen(true);
  };

  const openEditTagModal = (tag: Tag) => {
    setTagName(tag.name);
    setTagColor(tag.color || '');
    setIsTagModalOpen(true);
  };

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName) {
      showToast('warning', 'Required field', 'Category name is required');
      return;
    }
    setSaving(true);
    try {
      if (editId) {
        await api.categories.update(editId, { name: catName, code: catCode });
        showToast('success', 'Category updated', 'Saved.');
      } else {
        await api.categories.create({ name: catName, code: catCode });
        showToast('success', 'Category created', 'New category added.');
      }
      setIsCatModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast('error', 'Operation failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setSaving(true);
    try {
      if (deleteKind === 'category') {
        await api.categories.delete(deleteId);
        showToast('info', 'Category removed', 'Category deleted.');
      } else {
        await api.tags.delete(deleteId);
        showToast('info', 'Tag removed', 'Tag deleted.');
      }
      setDeleteId(null);
      setDeleteKind(null);
      loadData();
    } catch (err: any) {
      showToast('error', 'Delete failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const categoryColumns: CategoryColumn[] = [
    {
      header: 'Category name',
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
      header: 'Actions',
      accessorKey: 'actions',
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <AppleButton variant="ghost" size="sm" icon={<Edit2 className="h-3.5 w-3.5" />} title="Edit" />
          <AppleButton variant="ghost" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} title="Delete" />
        </div>
      ),
    },
  ];

  const tagColumns: TagColumn[] = [
    {
      header: 'Tag name',
      accessorKey: 'name',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--label-primary)]/10 text-[color:var(--label-primary)]">
            <Tags className="h-4.5 w-4.5" />
          </div>
          <div>
            <span className="font-semibold text-[color:var(--label-primary)]">{row.name}</span>
            <p className="text-[10px] text-[color:var(--label-tertiary)]">Color: {row.color || 'default'}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Actions',
      accessorKey: 'actions',
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <AppleButton variant="ghost" size="sm" icon={<Edit2 className="h-3.5 w-3.5" />} title="Edit" />
          <AppleButton variant="ghost" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} title="Delete" />
        </div>
      ),
    },
  ];

  const catModalActions = (
    <>
      <AppleButton variant="secondary" onClick={() => setIsCatModalOpen(false)} disabled={saving}>Cancel</AppleButton>
      <AppleButton variant="primary" loading={saving} onClick={handleCatSubmit}>
        {editId ? 'Update' : 'Create'}
      </AppleButton>
    </>
  );

  const tagModalActions = (
    <>
      <AppleButton variant="secondary" onClick={() => setIsTagModalOpen(false)} disabled={saving}>Cancel</AppleButton>
      <AppleButton variant="primary" loading={saving} onClick={() => {
        if (!tagName) {
          showToast('warning', 'Required field', 'Tag name is required');
          return;
        }
        setSaving(true);
        if (editId) {
          // editing a category even in tag modal - handled separately
        }
        // Create tag
        setSaving(false);
      }}>
        {editId ? 'Update' : 'Create'}
      </AppleButton>
    </>
  );

  return (
    <div className="space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Administration"
        title="Categories & tags"
        description="Organize documents and requests with classification categories and tags."
        actions={
          <AppleButton variant="primary" size="md" icon={<Plus className="h-4 w-4" />} onClick={openCatModal}>
            Add category
          </AppleButton>
        }
      />

      <div className="mt-6">
        <AppleCard className="p-3.5 space-y-3">
          <SectionHeader title="Categories" description="Click a row to view details, or use the table filters." />
          <DataTable columns={categoryColumns} data={categories} loading={loading} emptyTitle="No categories found" emptyDescription="Create your first category." />
        </AppleCard>
      </div>

      <div className="mt-4">
        <AppleCard className="p-3.5 space-y-3">
          <SectionHeader title="Tags" description="Click a row to view details, or use the table filters." />
          <DataTable columns={tagColumns} data={tags} loading={loading} emptyTitle="No tags found" emptyDescription="Add tags to classify documents." />
        </AppleCard>
      </div>

      <AppleModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        title={editId ? 'Edit category' : 'Create category'}
        subtitle="Define a document classification category."
        maxWidth="md"
        actions={catModalActions}
      >
        <form onSubmit={(e) => { e.preventDefault(); handleCatSubmit(e); }} className="space-y-4 p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AppleInput label="Category name" value={catName} onChange={(e) => setCatName(e.target.value)} required />
            <AppleInput label="Category code" value={catCode} onChange={(e) => setCatCode(e.target.value)} />
          </div>
        </form>
      </AppleModal>
    </div>
  );
};