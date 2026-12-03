import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Clock,
  Download,
  Edit2,
  Eye,
  ExternalLink,
  Palette,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ASPECT_PRESETS,
  createCustomAspect,
  createPresetAspect,
  isValidCustomDimension,
  isValidHttpsUrl,
} from '../lib/aspect';
import {
  deleteDesignerPostAndPublishedFile,
  mapDesignerApplication,
  mapDesignerPost,
  mapDesignerProfile,
  resubmitDesignerPost,
  submitDesignerApplication,
  submitDesignerPost,
  updateApprovedDesignerDetails,
} from '../lib/designer';
import { getAvatarById } from '../data/avatars';
import type {
  AspectConfig,
  AspectMode,
  Category,
  DesignerApplication,
  DesignerFileDownload,
  DesignerFollower,
  DesignerPost,
  DesignerProfile,
  DesignerProfileView,
} from '../types/models';
import { RatioImage } from '../components/RatioImage';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

type StudioTab = 'posts' | 'views' | 'downloads' | 'followers';

function formatTime(ts: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DesignerStudioPage({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (path: string) => void;
}) {
  const { profile, firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [application, setApplication] = useState<DesignerApplication | null>(null);
  const [designerProfile, setDesignerProfile] = useState<DesignerProfile | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [editingApplication, setEditingApplication] = useState(false);

  // Registration form fields
  const [appName, setAppName] = useState(profile?.name ?? '');
  const [mobileNumber, setMobileNumber] = useState('');
  const [socialUrl, setSocialUrl] = useState('');
  const [bio, setBio] = useState('');
  const [savingApp, setSavingApp] = useState(false);

  // Studio tabs & data (when approved)
  const [studioTab, setStudioTab] = useState<StudioTab>('posts');
  const [posts, setPosts] = useState<DesignerPost[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [profileViews, setProfileViews] = useState<DesignerProfileView[]>([]);
  const [fileDownloads, setFileDownloads] = useState<DesignerFileDownload[]>([]);
  const [followers, setFollowers] = useState<DesignerFollower[]>([]);
  const [loadingStudioData, setLoadingStudioData] = useState(false);
  const [downloadPostFilter, setDownloadPostFilter] = useState('all');

  // Post upload / edit modal state
  const [postFormOpen, setPostFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<DesignerPost | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [postCategoryId, setPostCategoryId] = useState('');
  const [postPreviewUrl, setPostPreviewUrl] = useState('');
  const [postDownloadUrl, setPostDownloadUrl] = useState('');
  const [aspectMode, setAspectMode] = useState<AspectMode>('1:1');
  const [customWidth, setCustomWidth] = useState('1080');
  const [customHeight, setCustomHeight] = useState('1080');
  const [submittingPost, setSubmittingPost] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DesignerPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  useEffect(() => {
    if (!db || !firebaseUser) {
      setLoadingStatus(false);
      return;
    }

    const uid = firebaseUser.uid;
    let gotApp = false;
    let gotPub = false;

    const finishIfReady = () => {
      if (gotApp && gotPub) setLoadingStatus(false);
    };

    const unsubApp = onSnapshot(
      doc(db, 'designerApplications', uid),
      (snap) => {
        gotApp = true;
        if (snap.exists()) {
          const mapped = mapDesignerApplication(snap.id, snap.data());
          setApplication(mapped);
          setAppName(mapped.name);
          setMobileNumber(mapped.mobileNumber);
          setSocialUrl(mapped.socialUrl);
          setBio(mapped.bio);
        } else {
          setApplication(null);
          setAppName((prev) => prev || profile?.name || '');
        }
        finishIfReady();
      },
      () => {
        gotApp = true;
        finishIfReady();
      },
    );

    const unsubPub = onSnapshot(
      doc(db, 'designerProfiles', uid),
      (snap) => {
        gotPub = true;
        if (snap.exists()) {
          setDesignerProfile(mapDesignerProfile(snap.id, snap.data()));
        } else {
          setDesignerProfile(null);
        }
        finishIfReady();
      },
      () => {
        gotPub = true;
        finishIfReady();
      },
    );

    return () => {
      unsubApp();
      unsubPub();
    };
  }, [firebaseUser, profile?.name]);

  const loadStudioResources = useCallback(async () => {
    if (!db || !firebaseUser) return;
    const uid = firebaseUser.uid;
    setLoadingStudioData(true);

    try {
      const [catsSnap, viewsSnap, downloadsSnap, followersSnap] = await Promise.all([
        getDocs(query(collection(db, 'categories'), orderBy('name', 'asc'))),
        getDocs(query(collection(db, 'designerProfiles', uid, 'profileViews'), orderBy('viewedAt', 'desc'))),
        getDocs(query(collection(db, 'designerProfiles', uid, 'fileDownloads'), orderBy('downloadedAt', 'desc'))),
        getDocs(query(collection(db, 'designerProfiles', uid, 'followers'), orderBy('followedAt', 'desc'))),
      ]);

      setCategories(
        catsSnap.docs.map((d) => {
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

      setProfileViews(
        viewsSnap.docs.map((d) => {
          const data = d.data();
          return {
            viewerUid: String(data.viewerUid ?? d.id),
            viewerName: String(data.viewerName ?? 'Creator'),
            viewerAvatarId: String(data.viewerAvatarId ?? 'avatar-1'),
            viewedAt: data.viewedAt ?? null,
            viewCount: typeof data.viewCount === 'number' ? data.viewCount : 1,
          };
        }),
      );

      setFileDownloads(
        downloadsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fileId: String(data.fileId ?? ''),
            fileTitle: String(data.fileTitle ?? 'Untitled PLP'),
            previewImageUrl: String(data.previewImageUrl ?? ''),
            downloaderUid: String(data.downloaderUid ?? ''),
            downloaderName: String(data.downloaderName ?? 'Creator'),
            downloaderAvatarId: String(data.downloaderAvatarId ?? 'avatar-1'),
            times: typeof data.times === 'number' ? data.times : 1,
            downloadedAt: data.downloadedAt ?? null,
          };
        }),
      );

      setFollowers(
        followersSnap.docs.map((d) => {
          const data = d.data();
          return {
            followerUid: String(data.followerUid ?? d.id),
            followerName: String(data.followerName ?? 'Creator'),
            followerAvatarId: String(data.followerAvatarId ?? 'avatar-1'),
            followedAt: data.followedAt ?? null,
          };
        }),
      );

      // Load designerPosts with composite-index fallback
      try {
        const postsSnap = await getDocs(
          query(
            collection(db, 'designerPosts'),
            where('authorId', '==', uid),
            orderBy('createdAt', 'desc'),
          ),
        );
        setPosts(postsSnap.docs.map(mapDesignerPost));
      } catch (innerErr) {
        const code = (innerErr as { code?: string })?.code ?? '';
        const msg = innerErr instanceof Error ? innerErr.message : '';
        if (code === 'failed-precondition' || msg.includes('requires an index')) {
          const fallbackSnap = await getDocs(
            query(collection(db, 'designerPosts'), where('authorId', '==', uid)),
          );
          setPosts(
            fallbackSnap.docs
              .map(mapDesignerPost)
              .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)),
          );
        } else {
          throw innerErr;
        }
      }
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
      try {
        handleFirestoreError(err, OperationType.LIST, `designerPosts`);
      } catch {
        // Logged via structured handler
      }
    } finally {
      setLoadingStudioData(false);
    }
  }, [firebaseUser, showToast]);

  useEffect(() => {
    if (designerProfile?.status === 'approved') {
      void loadStudioResources();
    }
  }, [designerProfile?.status, loadStudioResources]);

  const liveAspect: AspectConfig = useMemo(() => {
    if (aspectMode === 'custom') {
      const w = isValidCustomDimension(customWidth) ? Number(customWidth) : 1;
      const h = isValidCustomDimension(customHeight) ? Number(customHeight) : 1;
      return createCustomAspect(w, h);
    }
    return createPresetAspect(aspectMode);
  }, [aspectMode, customWidth, customHeight]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const filteredDownloads = useMemo(() => {
    if (downloadPostFilter === 'all') return fileDownloads;
    return fileDownloads.filter((item) => item.fileId === downloadPostFilter);
  }, [fileDownloads, downloadPostFilter]);

  const publishedPosts = useMemo(
    () => posts.filter((p) => p.status === 'approved' && p.publishedFileId),
    [posts],
  );

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || savingApp) return;

    const cleanName = appName.trim();
    const cleanPhone = mobileNumber.trim();
    const cleanSocial = socialUrl.trim();
    const cleanBio = bio.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      showToast('Name must be between 2 and 80 characters.', 'error');
      return;
    }
    if (!/^[+\d\s\-()]{6,25}$/.test(cleanPhone)) {
      showToast('সঠিক মোবাইল নম্বর লিখুন (৬–২৫ ডিজিট)।', 'error');
      return;
    }
    if (cleanSocial && !isValidHttpsUrl(cleanSocial)) {
      showToast('Social Media URL অবশ্যই https:// দিয়ে শুরু হতে হবে।', 'error');
      return;
    }

    setSavingApp(true);
    try {
      if (application?.status === 'approved') {
        await updateApprovedDesignerDetails({
          uid: profile.uid,
          name: cleanName,
          socialUrl: cleanSocial,
          bio: cleanBio,
          avatarId: profile.avatarId,
        });
        showToast('Designer profile updated.', 'success');
      } else {
        await submitDesignerApplication({
          user: profile,
          name: cleanName,
          mobileNumber: cleanPhone,
          socialUrl: cleanSocial,
          bio: cleanBio,
          isResubmit: Boolean(application),
        });
        showToast('আবেদন জমা হয়েছে! Admin অনুমোদন করলে পোস্ট করতে পারবেন।', 'success');
      }
      setEditingApplication(false);
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingApp(false);
    }
  };

  const openNewPostForm = () => {
    setEditingPost(null);
    setPostTitle('');
    setPostDescription('');
    setPostCategoryId(categories[0]?.id ?? '');
    setPostPreviewUrl('');
    setPostDownloadUrl('');
    setAspectMode('1:1');
    setCustomWidth('1080');
    setCustomHeight('1080');
    setPostFormOpen(true);
  };

  const openEditPostForm = (post: DesignerPost) => {
    setEditingPost(post);
    setPostTitle(post.title);
    setPostDescription(post.description);
    setPostCategoryId(post.categoryId);
    setPostPreviewUrl(post.previewImageUrl);
    setPostDownloadUrl(post.downloadUrl);
    setAspectMode(post.aspect.mode);
    setCustomWidth(String(post.aspect.width));
    setCustomHeight(String(post.aspect.height));
    setPostFormOpen(true);
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || submittingPost) return;

    const cleanTitle = postTitle.trim();
    const cleanPreview = postPreviewUrl.trim();
    const cleanDownload = postDownloadUrl.trim();

    if (!cleanTitle || cleanTitle.length > 140) {
      showToast('Title must be 1–140 characters.', 'error');
      return;
    }
    if (!postCategoryId) {
      showToast('Please select a category.', 'error');
      return;
    }
    if (!isValidHttpsUrl(cleanPreview)) {
      showToast('Preview Image URL must be a valid https:// link.', 'error');
      return;
    }
    if (!isValidHttpsUrl(cleanDownload)) {
      showToast('PLP Download URL must be a valid https:// link.', 'error');
      return;
    }
    if (
      aspectMode === 'custom' &&
      (!isValidCustomDimension(customWidth) || !isValidCustomDimension(customHeight))
    ) {
      showToast('Custom width and height must be between 1 and 10000.', 'error');
      return;
    }

    setSubmittingPost(true);
    try {
      if (editingPost) {
        await resubmitDesignerPost({
          postId: editingPost.id,
          author: profile,
          title: cleanTitle,
          description: postDescription,
          categoryId: postCategoryId,
          previewImageUrl: cleanPreview,
          downloadUrl: cleanDownload,
          aspect: liveAspect,
        });
        showToast('পোস্ট আপডেট করে পুনরায় অনুমোদনের জন্য পাঠানো হয়েছে।', 'success');
      } else {
        await submitDesignerPost({
          author: profile,
          title: cleanTitle,
          description: postDescription,
          categoryId: postCategoryId,
          previewImageUrl: cleanPreview,
          downloadUrl: cleanDownload,
          aspect: liveAspect,
        });
        showToast('পোস্ট জমা হয়েছে! Admin অনুমোদনের পর ওয়েবসাইটে দেখা যাবে।', 'success');
      }
      setPostFormOpen(false);
      await loadStudioResources();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!deleteTarget || !firebaseUser || deletingPost) return;
    setDeletingPost(true);
    try {
      await deleteDesignerPostAndPublishedFile({
        postId: deleteTarget.id,
        authorId: firebaseUser.uid,
        publishedFileId: deleteTarget.publishedFileId,
      });
      showToast('Post deleted.', 'success');
      setDeleteTarget(null);
      await loadStudioResources();
    } catch (err) {
      showToast(getFriendlyFirestoreMessage(err), 'error');
    } finally {
      setDeletingPost(false);
    }
  };

  if (!profile || !firebaseUser) return null;

  const currentStatus = designerProfile?.status ?? application?.status ?? null;
  const isApproved = currentStatus === 'approved';
  const showApplicationForm = !application || editingApplication;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#F7F9FC]">
      <header className="shrink-0 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-3 py-2 flex items-center justify-between gap-2 pt-safe">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F7F9FC] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A] truncate">
          {isApproved ? 'Designer Studio' : 'Designer / Uploader'}
        </h1>
        {isApproved ? (
          <button
            type="button"
            onClick={() => onNavigate(`/creator/${firebaseUser.uid}`)}
            className="min-h-[38px] px-2.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold flex items-center gap-1"
          >
            <span>Profile</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : (
          <div className="w-[44px]" />
        )}
      </header>

      <div className="flex-1 overflow-y-auto frame-scroll p-4 pb-8 space-y-4">
        {loadingStatus ? (
          <div className="space-y-3">
            <div className="h-36 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
            <div className="h-48 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
          </div>
        ) : showApplicationForm ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-5 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Palette className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    {isApproved
                      ? 'Edit Designer Info'
                      : application
                        ? 'Update Designer Application'
                        : 'Join as a Designer'}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {isApproved
                      ? 'আপনার পাবলিক প্রোফাইল তথ্য আপডেট করুন।'
                      : 'PLP ফাইল আপলোড করতে আপনার তথ্য দিয়ে আবেদন করুন।'}
                  </p>
                </div>
              </div>
              {application && (
                <button
                  type="button"
                  onClick={() => setEditingApplication(false)}
                  aria-label="Close"
                  className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <form onSubmit={handleSubmitApplication} className="space-y-3.5">
              <div>
                <label htmlFor="designer-name" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Name *
                </label>
                <input
                  id="designer-name"
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder="আপনার বা পেজের নাম"
                  maxLength={80}
                  required
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                />
              </div>

              {!isApproved && (
                <div>
                  <label htmlFor="designer-phone" className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Mobile Number *
                  </label>
                  <div className="relative">
                    <Phone
                      className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="designer-phone"
                      type="tel"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      maxLength={25}
                      required
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm font-mono-nums"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    শুধুমাত্র Admin ভেরিফিকেশনের জন্য — পাবলিক প্রোফাইলে দেখানো হবে না।
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="designer-social" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Social Media URL (Optional)
                </label>
                <input
                  id="designer-social"
                  type="url"
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  placeholder="https://facebook.com/yourpage or youtube.com/..."
                  maxLength={1000}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                />
              </div>

              <div>
                <label htmlFor="designer-bio" className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Short Bio (Optional)
                </label>
                <textarea
                  id="designer-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Thumbnail, Poster, Calligraphy Designer..."
                  maxLength={240}
                  className="w-full p-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingApp}
                className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {savingApp && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                <span>
                  {isApproved
                    ? 'Save Changes'
                    : application
                      ? 'আবেদন আপডেট ও পুনরায় পাঠান'
                      : 'Designer অ্যাকাউন্টের জন্য আবেদন করুন'}
                </span>
              </button>
            </form>
          </div>
        ) : !isApproved && application ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center shadow-2xs space-y-3">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto ${
                application.status === 'rejected'
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#FEF3C7] text-[#B45309]'
              }`}
            >
              {application.status === 'rejected' ? (
                <XCircle className="w-7 h-7" aria-hidden="true" />
              ) : (
                <Clock className="w-7 h-7" aria-hidden="true" />
              )}
            </div>

            <h2 className="text-base font-bold text-[#0F172A]">
              {application.status === 'rejected'
                ? 'Designer আবেদন বাতিল হয়েছে'
                : 'আবেদন Admin অনুমোদনের অপেক্ষায় আছে'}
            </h2>

            <p className="text-xs text-[#475569] leading-relaxed">
              {application.status === 'rejected'
                ? application.reviewNote ||
                  'আপনার তথ্য যাচাই করে পুনরায় আবেদন করতে পারেন।'
                : 'Admin প্যানেল থেকে আপনার Designer অ্যাকাউন্টটি অনুমোদন করলেই আপনি PLP ফাইল পোস্ট করতে পারবেন।'}
            </p>

            <div className="bg-[#F7F9FC] rounded-xl border border-[#E5EAF2] p-3.5 text-left space-y-1.5 text-xs text-[#475569]">
              <p>
                <strong className="text-[#0F172A]">Name:</strong> {application.name}
              </p>
              <p>
                <strong className="text-[#0F172A]">Mobile:</strong>{' '}
                <span className="font-mono-nums">{application.mobileNumber}</span>
              </p>
              {application.socialUrl && (
                <p className="truncate">
                  <strong className="text-[#0F172A]">Social:</strong> {application.socialUrl}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setEditingApplication(true)}
              className="w-full min-h-[44px] rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] transition-colors"
            >
              {application.status === 'rejected' ? 'তথ্য সংশোধন করে পুনরায় আবেদন করুন' : 'আবেদন তথ্য এডিট করুন'}
            </button>
          </div>
        ) : (
          /* Approved Designer Studio */
          <>
            <section className="bg-white rounded-2xl border border-[#E5EAF2] p-4 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl overflow-hidden border border-[#E5EAF2] shrink-0">
                    {getAvatarById(designerProfile?.avatarId ?? profile.avatarId).render()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold text-[#0F172A] truncate">
                        {designerProfile?.name ?? profile.name}
                      </h2>
                      {profile.role === 'admin' ? (
                        <VerifiedBadge variant="red-animated" size={16} />
                      ) : designerProfile?.blueVerified ? (
                        <VerifiedBadge variant="blue" size={16} />
                      ) : null}
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Approved Designer ·{' '}
                      {designerProfile?.blueVerified ? 'Blue Verified' : 'Creator Account'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingApplication(true)}
                  aria-label="Edit Designer Info"
                  className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E5EAF2] flex items-center justify-center text-[#475569] hover:text-[#2563EB]"
                >
                  <Edit2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#F1F5F9] text-center">
                <div className="rounded-xl bg-[#F7F9FC] py-2 px-1">
                  <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {designerProfile?.postCount ?? publishedPosts.length}
                  </p>
                  <p className="text-[10px] text-[#64748B]">Posts</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] py-2 px-1">
                  <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {designerProfile?.followerCount ?? followers.length}
                  </p>
                  <p className="text-[10px] text-[#64748B]">Followers</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] py-2 px-1">
                  <p className="text-sm font-bold text-[#0F172A] tabular-nums">
                    {designerProfile?.profileViewCount ?? profileViews.length}
                  </p>
                  <p className="text-[10px] text-[#64748B]">Views</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] py-2 px-1">
                  <p className="text-sm font-bold text-[#2563EB] tabular-nums">
                    {designerProfile?.totalDownloads ?? 0}
                  </p>
                  <p className="text-[10px] text-[#64748B]">Downloads</p>
                </div>
              </div>
            </section>

            {/* Studio Navigation Tabs */}
            <div
              role="tablist"
              aria-label="Designer Studio sections"
              className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white border border-[#E5EAF2]"
            >
              {(
                [
                  { id: 'posts', label: 'My Posts', icon: Palette },
                  { id: 'views', label: 'Views', icon: Eye },
                  { id: 'downloads', label: 'Downloads', icon: Download },
                  { id: 'followers', label: 'Followers', icon: Users },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = studioTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStudioTab(tab.id)}
                    className={`min-h-[42px] rounded-xl px-1 flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: My Posts & Upload */}
            {studioTab === 'posts' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">Your PLP Posts</h3>
                    <p className="text-[11px] text-[#64748B]">
                      Admin অনুমোদনের পর পোস্টগুলো ওয়েবসাইটে প্রকাশিত হবে।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewPostForm}
                    disabled={categories.length === 0}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Upload PLP</span>
                  </button>
                </div>

                {postFormOpen && (
                  <form
                    onSubmit={handleSubmitPost}
                    className="bg-white rounded-2xl border border-[#BFDBFE] p-4 space-y-3.5 shadow-xs animate-fade-in"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#0F172A]">
                        {editingPost ? 'Edit & Resubmit PLP' : 'Upload New PLP Post'}
                      </h4>
                      <button
                        type="button"
                        onClick={() => setPostFormOpen(false)}
                        aria-label="Close form"
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#64748B]"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div>
                      <label htmlFor="dp-title" className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Title *
                      </label>
                      <input
                        id="dp-title"
                        type="text"
                        value={postTitle}
                        onChange={(e) => setPostTitle(e.target.value)}
                        placeholder="YouTube Thumbnail PLP..."
                        maxLength={140}
                        required
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="dp-cat" className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Category *
                      </label>
                      <select
                        id="dp-cat"
                        value={postCategoryId}
                        onChange={(e) => setPostCategoryId(e.target.value)}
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
                      <label htmlFor="dp-desc" className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Description
                      </label>
                      <textarea
                        id="dp-desc"
                        rows={3}
                        value={postDescription}
                        onChange={(e) => setPostDescription(e.target.value)}
                        placeholder="ফন্ট, পাসওয়ার্ড বা ব্যবহার নির্দেশনা..."
                        maxLength={2000}
                        className="w-full p-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="dp-preview" className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Preview Image Direct URL (https://) *
                      </label>
                      <input
                        id="dp-preview"
                        type="url"
                        value={postPreviewUrl}
                        onChange={(e) => setPostPreviewUrl(e.target.value)}
                        placeholder="https://i.postimg.cc/.../preview.jpg"
                        maxLength={1000}
                        required
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="dp-download" className="block text-xs font-semibold text-[#0F172A] mb-1">
                        PLP Download URL (https://) *
                      </label>
                      <input
                        id="dp-download"
                        type="url"
                        value={postDownloadUrl}
                        onChange={(e) => setPostDownloadUrl(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        maxLength={1000}
                        required
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] focus:bg-white focus:border-[#2563EB] focus:outline-none text-sm"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                        Aspect Ratio
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {ASPECT_PRESETS.map((preset) => (
                          <button
                            key={preset.mode}
                            type="button"
                            onClick={() => setAspectMode(preset.mode)}
                            className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold ${
                              aspectMode === preset.mode
                                ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                                : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#475569]'
                            }`}
                          >
                            {preset.shortLabel}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setAspectMode('custom')}
                          className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold ${
                            aspectMode === 'custom'
                              ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                              : 'bg-[#F7F9FC] border-[#E5EAF2] text-[#475569]'
                          }`}
                        >
                          Custom
                        </button>
                      </div>
                      {aspectMode === 'custom' && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={customWidth}
                            onChange={(e) => setCustomWidth(e.target.value)}
                            aria-label="Custom width"
                            className="min-h-[42px] px-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-sm font-mono-nums"
                          />
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            value={customHeight}
                            onChange={(e) => setCustomHeight(e.target.value)}
                            aria-label="Custom height"
                            className="min-h-[42px] px-3 rounded-xl border border-[#E5EAF2] bg-[#F7F9FC] text-sm font-mono-nums"
                          />
                        </div>
                      )}
                    </div>

                    {postPreviewUrl.trim() && (
                      <div className="max-w-[180px]">
                        <RatioImage
                          src={postPreviewUrl.trim()}
                          alt="Preview"
                          aspect={liveAspect}
                          className="rounded-xl border border-[#E5EAF2]"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPostFormOpen(false)}
                        className="min-h-[42px] px-4 rounded-xl border border-[#E5EAF2] text-xs font-semibold text-[#64748B]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingPost}
                        className="min-h-[42px] px-5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {submittingPost && (
                          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        )}
                        <span>{editingPost ? 'Resubmit' : 'Submit for Approval'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {loadingStudioData ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-24 rounded-2xl bg-white border border-[#E5EAF2] animate-pulse" />
                    ))}
                  </div>
                ) : posts.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
                    <p className="text-sm font-bold text-[#0F172A]">এখনো কোনো পোস্ট আপলোড করেননি</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      উপরের &quot;Upload PLP&quot; বাটনে ট্যাপ করে প্রথম পোস্ট দিন।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {posts.map((post) => (
                      <div
                        key={post.id}
                        className="bg-white rounded-2xl border border-[#E5EAF2] p-3 space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-16 shrink-0">
                            <RatioImage
                              src={post.previewImageUrl}
                              alt={post.title}
                              aspect={post.aspect}
                              className="rounded-xl border border-[#E5EAF2]"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-[#0F172A] truncate">{post.title}</p>
                            <p className="text-xs text-[#64748B] truncate mt-0.5">
                              {categoryNameMap[post.categoryId] ?? 'Category'} · {post.aspect.label}
                            </p>
                            <p
                              className={`text-[11px] font-semibold mt-0.5 ${
                                post.status === 'approved'
                                  ? 'text-[#15803D]'
                                  : post.status === 'rejected'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#B45309]'
                              }`}
                            >
                              {post.status === 'approved'
                                ? 'Approved & Live'
                                : post.status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending Admin Approval'}
                            </p>
                          </div>
                          <div className="flex items-center shrink-0">
                            {post.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => openEditPostForm(post)}
                                aria-label={`Edit ${post.title}`}
                                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#2563EB] hover:bg-[#EFF6FF]"
                              >
                                <Edit2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            {post.status === 'approved' && post.publishedFileId && (
                              <button
                                type="button"
                                onClick={() => onNavigate(`/file/${post.publishedFileId}`)}
                                aria-label={`Open ${post.title}`}
                                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#2563EB] hover:bg-[#EFF6FF]"
                              >
                                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(post)}
                              aria-label={`Delete ${post.title}`}
                              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {post.status === 'rejected' && post.reviewNote && (
                          <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B]">
                            Admin Note: {post.reviewNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Who Viewed My Profile */}
            {studioTab === 'views' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">Profile Viewers</h3>
                    <p className="text-[11px] text-[#64748B]">
                      আপনার প্রোফাইল কারা দেখেছে তার তালিকা
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadStudioResources()}
                    aria-label="Refresh viewers"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-[#E5EAF2] flex items-center justify-center text-[#2563EB]"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {profileViews.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
                    <p className="text-sm font-bold text-[#0F172A]">এখনো কেউ প্রোফাইল দেখেনি</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      ইউজাররা আপনার প্রোফাইল ভিজিট করলে এখানে নাম ও সময় দেখা যাবে।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {profileViews.map((viewer) => (
                      <div
                        key={viewer.viewerUid}
                        className="bg-white rounded-2xl border border-[#E5EAF2] p-3 flex items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                          {getAvatarById(viewer.viewerAvatarId).render()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">
                            {viewer.viewerName}
                          </p>
                          <p className="text-xs text-[#64748B]">{formatTime(viewer.viewedAt)}</p>
                        </div>
                        <span className="text-xs font-semibold text-[#2563EB] tabular-nums shrink-0">
                          {viewer.viewCount}× viewed
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Who Downloaded Which Post & How Many Times */}
            {studioTab === 'downloads' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">Post Downloaders</h3>
                    <p className="text-[11px] text-[#64748B]">
                      কে আপনার কোন পোস্ট কতবার ডাউনলোড করেছে
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadStudioResources()}
                    aria-label="Refresh downloaders"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-[#E5EAF2] flex items-center justify-center text-[#2563EB]"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {publishedPosts.length > 0 && (
                  <select
                    value={downloadPostFilter}
                    onChange={(e) => setDownloadPostFilter(e.target.value)}
                    aria-label="Filter downloaders by post"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAF2] bg-white text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="all">All Posts ({fileDownloads.length})</option>
                    {publishedPosts.map((p) => (
                      <option key={p.publishedFileId} value={p.publishedFileId}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                )}

                {filteredDownloads.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
                    <p className="text-sm font-bold text-[#0F172A]">কোনো ডাউনলোড লগ পাওয়া যায়নি</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      কেউ আপনার প্রকাশিত PLP ডাউনলোড করলে এখানে দেখা যাবে।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredDownloads.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-[#E5EAF2] p-3 flex items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                          {getAvatarById(item.downloaderAvatarId).render()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">
                            {item.downloaderName}
                          </p>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/file/${item.fileId}`)}
                            className="text-xs font-medium text-[#2563EB] hover:underline truncate block max-w-full text-left"
                          >
                            {item.fileTitle}
                          </button>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {formatTime(item.downloadedAt)}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#0F172A] tabular-nums shrink-0">
                          {item.times}×
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Followers */}
            {studioTab === 'followers' && (
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Followers ({designerProfile?.followerCount ?? followers.length})
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    যারা আপনার প্রোফাইল ফলো করেছেন
                  </p>
                </div>

                {followers.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-2.5">
                      <UserCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-bold text-[#0F172A]">এখনো কোনো ফলোয়ার নেই</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {followers.map((f) => (
                      <div
                        key={f.followerUid}
                        className="bg-white rounded-2xl border border-[#E5EAF2] p-3 flex items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#E5EAF2] shrink-0">
                          {getAvatarById(f.followerAvatarId).render()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">
                            {f.followerName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            Followed {formatTime(f.followedAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        message="This will remove your submission and its published template if already live."
        confirmLabel="Delete"
        destructive
        loading={deletingPost}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeletePost}
      />
    </div>
  );
}
