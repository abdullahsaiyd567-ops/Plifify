import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeAspect } from './aspect';
import { DEFAULT_AVATAR_ID } from '../data/avatars';
import type {
  AspectConfig,
  AuthorRole,
  DesignerApplication,
  DesignerPost,
  DesignerProfile,
  PlpFile,
  PostType,
  UserProfile,
} from '../types/models';

export const PENDING_DESIGNER_JOIN_KEY = 'plifify_pending_designer_join';

export function mapFileDoc(snap: QueryDocumentSnapshot<DocumentData>): PlpFile {
  const data = snap.data();
  const postType: PostType = data.postType === 'designer' ? 'designer' : 'official';
  const authorRole: AuthorRole =
    data.authorRole === 'designer' || postType === 'designer' ? 'designer' : 'admin';

  return {
    id: snap.id,
    title: String(data.title ?? 'Untitled PLP'),
    description: String(data.description ?? ''),
    categoryId: String(data.categoryId ?? ''),
    previewImageUrl: String(data.previewImageUrl ?? ''),
    downloadUrl: String(data.downloadUrl ?? ''),
    aspect: normalizeAspect(data.aspect),
    downloadCount: typeof data.downloadCount === 'number' ? data.downloadCount : 0,
    postType,
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? (postType === 'official' ? 'Plifify Official' : 'Designer')),
    authorAvatarId: String(data.authorAvatarId ?? DEFAULT_AVATAR_ID),
    authorVerified: Boolean(data.authorVerified),
    authorRole,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function mapDesignerProfile(
  uid: string,
  data: DocumentData,
): DesignerProfile {
  return {
    uid: String(data.uid ?? uid),
    name: String(data.name ?? 'Designer'),
    avatarId: String(data.avatarId ?? DEFAULT_AVATAR_ID),
    socialUrl: String(data.socialUrl ?? ''),
    bio: String(data.bio ?? ''),
    status:
      data.status === 'approved' || data.status === 'rejected'
        ? data.status
        : 'pending',
    blueVerified: Boolean(data.blueVerified),
    isAdminBadge: Boolean(data.isAdminBadge),
    followerCount: typeof data.followerCount === 'number' ? data.followerCount : 0,
    postCount: typeof data.postCount === 'number' ? data.postCount : 0,
    profileViewCount: typeof data.profileViewCount === 'number' ? data.profileViewCount : 0,
    totalDownloads: typeof data.totalDownloads === 'number' ? data.totalDownloads : 0,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function mapDesignerApplication(
  uid: string,
  data: DocumentData,
): DesignerApplication {
  return {
    uid: String(data.uid ?? uid),
    name: String(data.name ?? ''),
    email: String(data.email ?? ''),
    mobileNumber: String(data.mobileNumber ?? ''),
    socialUrl: String(data.socialUrl ?? ''),
    bio: String(data.bio ?? ''),
    avatarId: String(data.avatarId ?? DEFAULT_AVATAR_ID),
    status:
      data.status === 'approved' || data.status === 'rejected'
        ? data.status
        : 'pending',
    reviewNote: String(data.reviewNote ?? ''),
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function mapDesignerPost(
  snap: QueryDocumentSnapshot<DocumentData>,
): DesignerPost {
  const data = snap.data();
  return {
    id: snap.id,
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Designer'),
    authorAvatarId: String(data.authorAvatarId ?? DEFAULT_AVATAR_ID),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    categoryId: String(data.categoryId ?? ''),
    previewImageUrl: String(data.previewImageUrl ?? ''),
    downloadUrl: String(data.downloadUrl ?? ''),
    aspect: normalizeAspect(data.aspect),
    status:
      data.status === 'approved' || data.status === 'rejected'
        ? data.status
        : 'pending',
    reviewNote: String(data.reviewNote ?? ''),
    publishedFileId: String(data.publishedFileId ?? ''),
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export async function submitDesignerApplication(input: {
  user: UserProfile;
  name: string;
  mobileNumber: string;
  socialUrl: string;
  bio: string;
  isResubmit: boolean;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const { user, name, mobileNumber, socialUrl, bio, isResubmit } = input;
  const appRef = doc(db, 'designerApplications', user.uid);
  const pubRef = doc(db, 'designerProfiles', user.uid);

  const cleanName = name.trim().slice(0, 80);
  const cleanPhone = mobileNumber.trim().slice(0, 25);
  const cleanSocial = socialUrl.trim().slice(0, 1000);
  const cleanBio = bio.trim().slice(0, 240);

  try {
    const batch = writeBatch(db);
    if (isResubmit) {
      batch.update(appRef, {
        name: cleanName,
        mobileNumber: cleanPhone,
        socialUrl: cleanSocial,
        bio: cleanBio,
        avatarId: user.avatarId || DEFAULT_AVATAR_ID,
        status: 'pending',
        reviewNote: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(pubRef, {
        name: cleanName,
        avatarId: user.avatarId || DEFAULT_AVATAR_ID,
        socialUrl: cleanSocial,
        bio: cleanBio,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(appRef, {
        uid: user.uid,
        name: cleanName,
        email: (user.email || '').slice(0, 160),
        mobileNumber: cleanPhone,
        socialUrl: cleanSocial,
        bio: cleanBio,
        avatarId: user.avatarId || DEFAULT_AVATAR_ID,
        status: 'pending',
        reviewNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(pubRef, {
        uid: user.uid,
        name: cleanName,
        avatarId: user.avatarId || DEFAULT_AVATAR_ID,
        socialUrl: cleanSocial,
        bio: cleanBio,
        status: 'pending',
        blueVerified: false,
        isAdminBadge: false,
        followerCount: 0,
        postCount: 0,
        profileViewCount: 0,
        totalDownloads: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `designerApplications/${user.uid}`);
  }
}

export async function updateApprovedDesignerDetails(input: {
  uid: string;
  name: string;
  socialUrl: string;
  bio: string;
  avatarId: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const cleanName = input.name.trim().slice(0, 80);
  const cleanSocial = input.socialUrl.trim().slice(0, 1000);
  const cleanBio = input.bio.trim().slice(0, 240);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'designerApplications', input.uid), {
      name: cleanName,
      socialUrl: cleanSocial,
      bio: cleanBio,
      avatarId: input.avatarId || DEFAULT_AVATAR_ID,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'designerProfiles', input.uid), {
      name: cleanName,
      socialUrl: cleanSocial,
      bio: cleanBio,
      avatarId: input.avatarId || DEFAULT_AVATAR_ID,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `designerProfiles/${input.uid}`);
  }
}

export async function ensureAdminCreatorProfile(admin: UserProfile): Promise<void> {
  if (!db || admin.role !== 'admin') return;
  const pubRef = doc(db, 'designerProfiles', admin.uid);
  try {
    const snap = await getDoc(pubRef);
    if (!snap.exists()) {
      const batch = writeBatch(db);
      batch.set(pubRef, {
        uid: admin.uid,
        name: admin.name.slice(0, 80) || 'Plifify Official',
        avatarId: admin.avatarId || DEFAULT_AVATAR_ID,
        socialUrl: '',
        bio: 'Official Plifify Admin & Curated PLP Templates',
        status: 'approved',
        blueVerified: false,
        isAdminBadge: true,
        followerCount: 0,
        postCount: 0,
        profileViewCount: 0,
        totalDownloads: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else if (!snap.data().isAdminBadge || snap.data().status !== 'approved') {
      const batch = writeBatch(db);
      batch.update(pubRef, {
        status: 'approved',
        isAdminBadge: true,
        name: admin.name.slice(0, 80),
        avatarId: admin.avatarId || DEFAULT_AVATAR_ID,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch {
    // Non-blocking safeguard
  }
}

export async function recordDesignerProfileView(
  designerUid: string,
  viewer: { uid: string; name: string; avatarId: string },
): Promise<void> {
  if (!db || !designerUid || !viewer.uid || designerUid === viewer.uid) return;

  const profileRef = doc(db, 'designerProfiles', designerUid);
  const viewRef = doc(db, 'designerProfiles', designerUid, 'profileViews', viewer.uid);

  try {
    await runTransaction(db, async (tx) => {
      const [profileSnap, viewSnap] = await Promise.all([
        tx.get(profileRef),
        tx.get(viewRef),
      ]);
      if (!profileSnap.exists()) return;

      const cleanName = (viewer.name || 'Creator').trim().slice(0, 80);
      const cleanAvatar = (viewer.avatarId || DEFAULT_AVATAR_ID).trim().slice(0, 40);

      if (viewSnap.exists()) {
        const prevCount =
          typeof viewSnap.data().viewCount === 'number' ? viewSnap.data().viewCount : 1;
        tx.update(viewRef, {
          viewerName: cleanName,
          viewerAvatarId: cleanAvatar,
          viewedAt: serverTimestamp(),
          viewCount: prevCount + 1,
        });
      } else {
        tx.set(viewRef, {
          viewerUid: viewer.uid,
          viewerName: cleanName,
          viewerAvatarId: cleanAvatar,
          viewedAt: serverTimestamp(),
          viewCount: 1,
        });
        const prevViews =
          typeof profileSnap.data().profileViewCount === 'number'
            ? profileSnap.data().profileViewCount
            : 0;
        tx.update(profileRef, {
          profileViewCount: prevViews + 1,
        });
      }
    });
  } catch {
    // Analytics recording should never crash profile viewing
  }
}

export async function toggleFollowDesigner(
  designerUid: string,
  follower: { uid: string; name: string; avatarId: string },
  currentlyFollowing: boolean,
): Promise<boolean> {
  if (!db) throw new Error('Firestore is not initialized.');
  const profileRef = doc(db, 'designerProfiles', designerUid);
  const followerRef = doc(db, 'designerProfiles', designerUid, 'followers', follower.uid);

  try {
    return await runTransaction(db, async (tx) => {
      const [profileSnap, followerSnap] = await Promise.all([
        tx.get(profileRef),
        tx.get(followerRef),
      ]);
      if (!profileSnap.exists()) {
        throw new Error('PROFILE_NOT_FOUND');
      }
      const currentCount =
        typeof profileSnap.data().followerCount === 'number'
          ? profileSnap.data().followerCount
          : 0;

      if (currentlyFollowing || followerSnap.exists()) {
        tx.delete(followerRef);
        tx.update(profileRef, {
          followerCount: Math.max(0, currentCount - 1),
        });
        return false;
      }

      tx.set(followerRef, {
        followerUid: follower.uid,
        followerName: (follower.name || 'Creator').trim().slice(0, 80),
        followerAvatarId: (follower.avatarId || DEFAULT_AVATAR_ID).trim().slice(0, 40),
        followedAt: serverTimestamp(),
      });
      tx.update(profileRef, {
        followerCount: currentCount + 1,
      });
      return true;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `designerProfiles/${designerUid}/followers/${follower.uid}`);
  }
}

export async function submitDesignerPost(input: {
  author: UserProfile;
  title: string;
  description: string;
  categoryId: string;
  previewImageUrl: string;
  downloadUrl: string;
  aspect: AspectConfig;
}): Promise<string> {
  if (!db) throw new Error('Firestore is not initialized.');
  const postRef = doc(collection(db, 'designerPosts'));
  try {
    const batch = writeBatch(db);
    batch.set(postRef, {
      authorId: input.author.uid,
      authorName: input.author.name.trim().slice(0, 80) || 'Designer',
      authorAvatarId: input.author.avatarId || DEFAULT_AVATAR_ID,
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 2000),
      categoryId: input.categoryId,
      previewImageUrl: input.previewImageUrl.trim(),
      downloadUrl: input.downloadUrl.trim(),
      aspect: normalizeAspect(input.aspect),
      status: 'pending',
      reviewNote: '',
      publishedFileId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return postRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `designerPosts/${postRef.id}`);
  }
}

export async function resubmitDesignerPost(input: {
  postId: string;
  author: UserProfile;
  title: string;
  description: string;
  categoryId: string;
  previewImageUrl: string;
  downloadUrl: string;
  aspect: AspectConfig;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const postRef = doc(db, 'designerPosts', input.postId);
  try {
    const batch = writeBatch(db);
    batch.update(postRef, {
      authorName: input.author.name.trim().slice(0, 80) || 'Designer',
      authorAvatarId: input.author.avatarId || DEFAULT_AVATAR_ID,
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 2000),
      categoryId: input.categoryId,
      previewImageUrl: input.previewImageUrl.trim(),
      downloadUrl: input.downloadUrl.trim(),
      aspect: normalizeAspect(input.aspect),
      status: 'pending',
      reviewNote: '',
      publishedFileId: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `designerPosts/${input.postId}`);
  }
}

export async function deleteDesignerPostAndPublishedFile(input: {
  postId: string;
  authorId: string;
  publishedFileId?: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const postRef = doc(db, 'designerPosts', input.postId);
  const profileRef = doc(db, 'designerProfiles', input.authorId);
  const targetFileId = input.publishedFileId || input.postId;

  try {
    const [profileSnap, fileSnap] = await Promise.all([
      getDoc(profileRef),
      targetFileId ? getDoc(doc(db, 'files', targetFileId)) : Promise.resolve(null),
    ]);

    const batch = writeBatch(db);
    batch.delete(postRef);
    if (fileSnap && fileSnap.exists()) {
      batch.delete(fileSnap.ref);
      if (profileSnap.exists()) {
        const currentPosts =
          typeof profileSnap.data().postCount === 'number' ? profileSnap.data().postCount : 0;
        if (currentPosts > 0) {
          batch.update(profileRef, {
            postCount: currentPosts - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `designerPosts/${input.postId}`);
  }
}
