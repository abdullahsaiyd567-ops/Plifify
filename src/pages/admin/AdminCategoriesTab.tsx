import React, { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Edit2, Folder, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import { isValidHttpsUrl } from '../../lib/aspect';
import type { Category } from '../../types/models';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function AdminCategoriesTab() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{ category: Category; fileCount: number } | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const snap = await getDocs(query(collection(db, 'categories'), orderBy('name', 'asc')));
      setCategories(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            iconUrl: String(data.iconUrl ?? ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        }),
      );
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'categories');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const openAdd = () => {
    setEditingCat(null);
    setName('');
    setIconUrl('');
    setFormOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setIconUrl(cat.iconUrl);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || submitting) return;

    const trimmedName = name.trim();
    const trimmedIcon = iconUrl.trim();

    if (!trimmedName || trimmedName.length > 60) {
      showToast('Category name must be 1–60 characters.', 'error');
      return;
    }
    if (trimmedIcon && !isValidHttpsUrl(trimmedIcon)) {
      showToast('Icon URL must start with https://', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingCat) {
        await updateDoc(doc(db, 'categories', editingCat.id), {
          name: trimmedName,
          iconUrl: trimmedIcon,
          updatedAt: serverTimestamp(),
        });
        showToast('Category updated.', 'success');
      } else {
        await addDoc(collection(db, 'categories'), {
          name: trimmedName,
          iconUrl: trimmedIcon,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Category created.', 'success');
      }
      setFormOpen(false);
      await loadCategories();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(
          err,
          editingCat ? OperationType.UPDATE : OperationType.CREATE,
          editingCat ? `categories/${editingCat.id}` : 'categories',
        );
      } catch {
        // Logged via structured handler
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requestDelete = async (cat: Category) => {
    if (!db) return;
    try {
      const filesSnap = await getDocs(
        query(collection(db, 'files'), where('categoryId', '==', cat.id)),
      );
      setDeleteTarget({ category: cat, fileCount: filesSnap.size });
    } catch {
      setDeleteTarget({ category: cat, fileCount: 0 });
    }
  };

  const handleConfirmDelete = async () => {
    if (!db || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'categories', deleteTarget.category.id));
      showToast('Category deleted.', 'success');
      setDeleteTarget(null);
      await loadCategories();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.DELETE, `categories/${deleteTarget.category.id}`);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">Categories</h2>
          <p className="text-xs text-[#64748B]">Organize PixelLab PLP files into collections.</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Category</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-[#BFDBFE] p-4 space-y-3 shadow-xs animate-fade-in"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {editingCat ? 'Edit Category' : 'New Category'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close form"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div>
            <label htmlFor="cat-name" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Category Name *
            </label>
            <input
              id="cat-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. YouTube Thumbnails"
              maxLength={60}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
            />
          </div>

          <div>
            <label htmlFor="cat-icon" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Icon / Image URL (optional, https://)
            </label>
            <input
              id="cat-icon"
              type="url"
              value={iconUrl}
              onChange={(e) => setIconUrl(e.target.value)}
              placeholder="https://example.com/icon.png"
              maxLength={1000}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm text-[#0F172A]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E5EAF2] text-xs font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] flex items-center gap-1.5 disabled:opacity-60"
            >
              {submitting && (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              <span>{editingCat ? 'Update' : 'Create'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-16 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">{errorMsg}</p>
          <button
            type="button"
            onClick={loadCategories}
            className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : categories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No categories yet</p>
          <p className="mt-1 text-xs text-[#64748B]">Add your first category before uploading PLP files.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden animate-fade-in">
          {categories.map((cat) => (
            <div key={cat.id} className="px-3.5 py-2.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center overflow-hidden shrink-0">
                {cat.iconUrl ? (
                  <img
                    src={cat.iconUrl}
                    alt={cat.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Folder className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#0F172A] truncate">{cat.name}</p>
                <p className="text-[11px] font-mono-nums text-[#64748B] truncate">{cat.id}</p>
              </div>
              <button
                type="button"
                onClick={() => openEdit(cat)}
                aria-label={`Edit ${cat.name}`}
                className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#F7F9FC] hover:text-[#2563EB]"
              >
                <Edit2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => requestDelete(cat)}
                aria-label={`Delete ${cat.name}`}
                className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.category.name ?? ''}"?`}
        message={
          deleteTarget && deleteTarget.fileCount > 0
            ? `Warning: ${deleteTarget.fileCount} PLP ${
                deleteTarget.fileCount === 1 ? 'file still uses' : 'files still use'
              } this category. Deleting it will unlink those files from this category.`
            : 'This category will be permanently deleted.'
        }
        confirmLabel="Delete Category"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
