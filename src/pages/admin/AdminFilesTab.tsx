import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Edit2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  ASPECT_PRESETS,
  createCustomAspect,
  createPresetAspect,
  isValidCustomDimension,
  isValidHttpsUrl,
  normalizeAspect,
} from '../../lib/aspect';
import { ensureAdminCreatorProfile, mapFileDoc } from '../../lib/designer';
import { DEFAULT_AVATAR_ID } from '../../data/avatars';
import type { AspectConfig, AspectMode, Category, PlpFile } from '../../types/models';
import { RatioImage } from '../../components/RatioImage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

type SourceFilter = 'all' | 'official' | 'designer';

export function AdminFilesTab() {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [files, setFiles] = useState<PlpFile[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<PlpFile | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [aspectMode, setAspectMode] = useState<AspectMode>('1:1');
  const [customWidth, setCustomWidth] = useState('1080');
  const [customHeight, setCustomHeight] = useState('1080');
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PlpFile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [filesSnap, catsSnap] = await Promise.all([
        getDocs(query(collection(db, 'files'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'categories'), orderBy('name', 'asc'))),
      ]);

      setFiles(filesSnap.docs.map(mapFileDoc));

      const mappedCats = catsSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          iconUrl: String(data.iconUrl ?? ''),
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        };
      });
      setCategories(mappedCats);
    } catch (err) {
      setErrorMsg(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, 'files');
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const liveAspect: AspectConfig = useMemo(() => {
    if (aspectMode === 'custom') {
      const w = isValidCustomDimension(customWidth) ? Number(customWidth) : 1;
      const h = isValidCustomDimension(customHeight) ? Number(customHeight) : 1;
      return createCustomAspect(w, h);
    }
    return createPresetAspect(aspectMode);
  }, [aspectMode, customWidth, customHeight]);

  const openAdd = () => {
    setEditingFile(null);
    setTitle('');
    setDescription('');
    setCategoryId(categories[0]?.id ?? '');
    setPreviewImageUrl('');
    setDownloadUrl('');
    setAspectMode('1:1');
    setCustomWidth('1080');
    setCustomHeight('1080');
    setFormOpen(true);
  };

  const openEdit = (file: PlpFile) => {
    setEditingFile(file);
    setTitle(file.title);
    setDescription(file.description);
    setCategoryId(file.categoryId);
    setPreviewImageUrl(file.previewImageUrl);
    setDownloadUrl(file.downloadUrl);
    const norm = normalizeAspect(file.aspect);
    setAspectMode(norm.mode);
    setCustomWidth(String(norm.width));
    setCustomHeight(String(norm.height));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || submitting) return;

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedPreview = previewImageUrl.trim();
    const trimmedDownload = downloadUrl.trim();

    if (!trimmedTitle || trimmedTitle.length > 140) {
      showToast('Title must be 1–140 characters.', 'error');
      return;
    }
    if (!categoryId) {
      showToast('Please select a category.', 'error');
      return;
    }
    if (!isValidHttpsUrl(trimmedPreview)) {
      showToast('Preview Image URL must be a valid https:// URL.', 'error');
      return;
    }
    if (!isValidHttpsUrl(trimmedDownload)) {
      showToast('Download URL must be a valid https:// URL.', 'error');
      return;
    }
    if (
      aspectMode === 'custom' &&
      (!isValidCustomDimension(customWidth) || !isValidCustomDimension(customHeight))
    ) {
      showToast('Custom width and height must be whole numbers between 1 and 10000.', 'error');
      return;
    }

    const finalAspect =
      aspectMode === 'custom'
        ? createCustomAspect(Number(customWidth), Number(customHeight))
        : createPresetAspect(aspectMode);

    setSubmitting(true);
    try {
      if (editingFile) {
        const updatePayload: Record<string, unknown> = {
          title: trimmedTitle,
          description: trimmedDesc.slice(0, 2000),
          categoryId,
          previewImageUrl: trimmedPreview,
          downloadUrl: trimmedDownload,
          aspect: finalAspect,
          updatedAt: serverTimestamp(),
        };
        if (!editingFile.authorId && editingFile.postType === 'official' && profile) {
          updatePayload.postType = 'official';
          updatePayload.authorId = profile.uid;
          updatePayload.authorName = profile.name.slice(0, 80) || 'Plifify Official';
          updatePayload.authorAvatarId = profile.avatarId || DEFAULT_AVATAR_ID;
          updatePayload.authorVerified = true;
          updatePayload.authorRole = 'admin';
          void ensureAdminCreatorProfile(profile);
        }
        await updateDoc(doc(db, 'files', editingFile.id), updatePayload);
        showToast('PLP file updated.', 'success');
      } else {
        if (profile) {
          void ensureAdminCreatorProfile(profile);
        }
        await addDoc(collection(db, 'files'), {
          title: trimmedTitle,
          description: trimmedDesc.slice(0, 2000),
          categoryId,
          previewImageUrl: trimmedPreview,
          downloadUrl: trimmedDownload,
          aspect: finalAspect,
          downloadCount: 0,
          postType: 'official',
          authorId: profile?.uid ?? '',
          authorName: profile?.name.slice(0, 80) || 'Plifify Official',
          authorAvatarId: profile?.avatarId || DEFAULT_AVATAR_ID,
          authorVerified: true,
          authorRole: 'admin',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Official PLP file published.', 'success');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(
          err,
          editingFile ? OperationType.UPDATE : OperationType.CREATE,
          editingFile ? `files/${editingFile.id}` : 'files',
        );
      } catch {
        // Logged via structured handler
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!db || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'files', deleteTarget.id));

      if (deleteTarget.postType === 'designer' && deleteTarget.authorId) {
        const [designerPostSnap, designerProfileSnap] = await Promise.all([
          getDoc(doc(db, 'designerPosts', deleteTarget.id)),
          getDoc(doc(db, 'designerProfiles', deleteTarget.authorId)),
        ]);

        if (designerPostSnap.exists()) {
          batch.update(designerPostSnap.ref, {
            status: 'rejected',
            reviewNote: 'Removed by admin',
            publishedFileId: '',
            updatedAt: serverTimestamp(),
          });
        }

        if (designerProfileSnap.exists()) {
          const currentPosts =
            typeof designerProfileSnap.data().postCount === 'number'
              ? designerProfileSnap.data().postCount
              : 0;
          if (currentPosts > 0) {
            batch.update(designerProfileSnap.ref, {
              postCount: currentPosts - 1,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();
      showToast('PLP file deleted.', 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.DELETE, `files/${deleteTarget.id}`);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setDeleting(false);
    }
  };

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const matchesCat = categoryFilter === 'all' || file.categoryId === categoryFilter;
      const matchesSource = sourceFilter === 'all' || file.postType === sourceFilter;
      const matchesQuery =
        !q ||
        file.title.toLowerCase().includes(q) ||
        file.authorName.toLowerCase().includes(q);
      return matchesCat && matchesSource && matchesQuery;
    });
  }, [files, searchQuery, categoryFilter, sourceFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">PLP Files</h2>
          <p className="text-xs text-[#64748B]">Publish and manage PixelLab templates.</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          disabled={categories.length === 0}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add PLP</span>
        </button>
      </div>

      {categories.length === 0 && !loading && (
        <div className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] px-4 py-3 text-xs text-[#92400E] font-medium">
          Create at least one category in the Categories tab before adding PLP files.
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-[#BFDBFE] p-4 space-y-3.5 shadow-xs animate-fade-in"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {editingFile ? 'Edit PLP File' : 'New PLP File'}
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
            <label htmlFor="file-title" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Title *
            </label>
            <input
              id="file-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Gaming YouTube Thumbnail PLP"
              maxLength={140}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
            />
          </div>

          <div>
            <label htmlFor="file-cat" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Category *
            </label>
            <select
              id="file-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
            >
              <option value="" disabled>
                Select category...
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="file-desc" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Description
            </label>
            <textarea
              id="file-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe fonts, layers, or PixelLab tips..."
              maxLength={2000}
              className="w-full p-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
            />
          </div>

          <div>
            <label htmlFor="file-preview" className="block text-xs font-semibold text-[#0F172A] mb-1">
              Preview Image URL (https://) *
            </label>
            <input
              id="file-preview"
              type="url"
              value={previewImageUrl}
              onChange={(e) => setPreviewImageUrl(e.target.value)}
              placeholder="https://i.postimg.cc/.../preview.jpg"
              maxLength={1000}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
            />
            {(previewImageUrl.includes('://postimg.cc/') ||
              previewImageUrl.includes('://ibb.co/')) && (
              <p className="mt-1.5 text-[11px] font-medium text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
                This looks like a webpage link, not a direct image file. Copy the{' '}
                <strong>Direct link</strong> (e.g.{' '}
                <span className="font-mono-nums">https://i.postimg.cc/...</span> or{' '}
                <span className="font-mono-nums">https://i.ibb.co/...</span>).
              </p>
            )}
          </div>

          <div>
            <label htmlFor="file-download" className="block text-xs font-semibold text-[#0F172A] mb-1">
              PLP Download URL (https://) *
            </label>
            <input
              id="file-download"
              type="url"
              value={downloadUrl}
              onChange={(e) => setDownloadUrl(e.target.value)}
              placeholder="https://example.com/project.plp"
              maxLength={1000}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Aspect Ratio / Pixel Dimensions
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {ASPECT_PRESETS.map((preset) => {
                const selected = aspectMode === preset.mode;
                return (
                  <button
                    key={preset.mode}
                    type="button"
                    onClick={() => setAspectMode(preset.mode)}
                    className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                        : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setAspectMode('custom')}
                className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                  aspectMode === 'custom'
                    ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                    : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Custom
              </button>
            </div>

            {aspectMode === 'custom' && (
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="custom-w" className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Width (1–10000)
                  </label>
                  <input
                    id="custom-w"
                    type="number"
                    min={1}
                    max={10000}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="custom-h" className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Height (1–10000)
                  </label>
                  <input
                    id="custom-h"
                    type="number"
                    min={1}
                    max={10000}
                    value={customHeight}
                    onChange={(e) => setCustomHeight(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-sm font-mono-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {previewImageUrl.trim() && (
            <div>
              <p className="text-xs font-semibold text-[#0F172A] mb-1.5">
                Live Preview ({liveAspect.label})
              </p>
              <div className="max-w-[200px]">
                <RatioImage
                  src={previewImageUrl.trim()}
                  alt="Live preview"
                  aspect={liveAspect}
                  className="rounded-xl border border-[#E5EAF2]"
                />
              </div>
            </div>
          )}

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
              className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] flex items-center gap-1.5 disabled:opacity-60"
            >
              {submitting && (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              <span>{editingFile ? 'Save Changes' : 'Publish File'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search + Source + Category Filter */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#EEF2F7] border border-[#E5EAF2]">
          {(
            [
              { id: 'all', label: 'All Posts' },
              { id: 'official', label: 'Official' },
              { id: 'designer', label: 'Designer' },
            ] as { id: SourceFilter; label: string }[]
          ).map((src) => {
            const active = sourceFilter === src.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className={`min-h-[34px] rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {src.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="relative col-span-7">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or author..."
              aria-label="Filter files by title or author"
              className="w-full min-h-[40px] pl-9 pr-2.5 rounded-xl border border-[#E5EAF2] bg-white text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="col-span-5 min-h-[40px] px-2.5 rounded-xl border border-[#E5EAF2] bg-white text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">{errorMsg}</p>
          <button
            type="button"
            onClick={loadData}
            className="mt-3 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredFiles.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No files found</p>
          <p className="mt-1 text-xs text-[#64748B]">Adjust your filters or publish a new PLP file.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E5EAF2] divide-y divide-[#F1F5F9] overflow-hidden animate-fade-in">
          {filteredFiles.map((file) => (
            <div key={file.id} className="p-3 flex items-center gap-3">
              <div className="w-16 shrink-0">
                <RatioImage
                  src={file.previewImageUrl}
                  alt={file.title}
                  aspect={file.aspect}
                  className="rounded-xl border border-[#E5EAF2]"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#0F172A] truncate">{file.title}</p>
                <div className="flex items-center gap-1 text-[11px] font-medium text-[#475569] mt-0.5 truncate">
                  <span className="truncate">{file.authorName}</span>
                  {file.postType === 'official' ? (
                    <VerifiedBadge variant="red-animated" size={12} />
                  ) : file.authorVerified ? (
                    <VerifiedBadge variant="blue" size={12} />
                  ) : null}
                  <span className="text-[#64748B]">
                    · {file.postType === 'official' ? 'Official' : 'Designer'}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                  {categoryNameMap[file.categoryId] ?? 'Uncategorized'} · {file.aspect.label} ·{' '}
                  <span className="text-[#2563EB] font-semibold tabular-nums">
                    {file.downloadCount.toLocaleString()}
                  </span>
                </p>
              </div>
              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(file)}
                  aria-label={`Edit ${file.title}`}
                  className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#F7F9FC] hover:text-[#2563EB]"
                >
                  <Edit2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(file)}
                  aria-label={`Delete ${file.title}`}
                  className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        message="This PLP file will be permanently removed from Plifify."
        confirmLabel="Delete File"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
