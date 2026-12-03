import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeAspect } from './aspect';
import { DEFAULT_AVATAR_ID } from '../data/avatars';
import type { PlpFile } from '../types/models';

export interface DownloadLogInput {
  id: string;
  title: string;
  previewImageUrl: string;
  aspect: PlpFile['aspect'];
}

export interface DownloaderIdentity {
  name?: string;
  avatarId?: string;
}

export async function logFileDownloadTransaction(
  uid: string,
  file: DownloadLogInput,
  downloader?: DownloaderIdentity,
): Promise<{ isFirstDownload: boolean }> {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const fileRef = doc(db, 'files', file.id);
  const userRef = doc(db, 'users', uid);
  const userDownloadRef = doc(db, 'users', uid, 'downloads', file.id);

  try {
    return await runTransaction(db, async (tx) => {
      const [fileSnap, userSnap, userDownloadSnap] = await Promise.all([
        tx.get(fileRef),
        tx.get(userRef),
        tx.get(userDownloadRef),
      ]);

      if (!fileSnap.exists()) {
        throw new Error('FILE_NOT_FOUND');
      }

      const fileData = fileSnap.data();
      const authorId =
        typeof fileData.authorId === 'string' && fileData.authorId.trim()
          ? fileData.authorId.trim()
          : '';
      const isDesignerPost = fileData.postType === 'designer' && Boolean(authorId);

      // Must perform all transaction reads before any writes
      const entryId = `${file.id}__${uid}`;
      const designerProfileRef = authorId ? doc(db!, 'designerProfiles', authorId) : null;
      const designerDownloadRef = authorId
        ? doc(db!, 'designerProfiles', authorId, 'fileDownloads', entryId)
        : null;

      let designerProfileSnap = null;
      let designerDownloadSnap = null;
      if (isDesignerPost && designerProfileRef && designerDownloadRef) {
        [designerProfileSnap, designerDownloadSnap] = await Promise.all([
          tx.get(designerProfileRef),
          tx.get(designerDownloadRef),
        ]);
      }

      const currentFileCount =
        typeof fileData.downloadCount === 'number' ? fileData.downloadCount : 0;

      tx.update(fileRef, {
        downloadCount: currentFileCount + 1,
      });

      const safeAspect = normalizeAspect(file.aspect);
      const isFirstDownload = !userDownloadSnap.exists();

      if (userDownloadSnap.exists()) {
        const prevTimes =
          typeof userDownloadSnap.data().times === 'number' ? userDownloadSnap.data().times : 1;
        tx.update(userDownloadRef, {
          title: file.title.slice(0, 140),
          previewImageUrl: file.previewImageUrl,
          aspect: safeAspect,
          downloadedAt: serverTimestamp(),
          times: prevTimes + 1,
        });
      } else {
        tx.set(userDownloadRef, {
          fileId: file.id,
          title: file.title.slice(0, 140),
          previewImageUrl: file.previewImageUrl,
          aspect: safeAspect,
          downloadedAt: serverTimestamp(),
          times: 1,
        });

        if (userSnap.exists()) {
          const prevUserDownloads =
            typeof userSnap.data().downloadCount === 'number' ? userSnap.data().downloadCount : 0;
          tx.update(userRef, {
            downloadCount: prevUserDownloads + 1,
            lastLoginAt: serverTimestamp(),
          });
        }
      }

      // Record per-user download analytics on designer profile when this is a designer post
      if (
        isDesignerPost &&
        designerProfileRef &&
        designerDownloadRef &&
        designerProfileSnap?.exists()
      ) {
        const userDocData = userSnap.exists() ? userSnap.data() : null;
        const resolvedName = (
          downloader?.name ||
          (typeof userDocData?.name === 'string' ? userDocData.name : '') ||
          'Creator'
        )
          .trim()
          .slice(0, 80);
        const resolvedAvatarId = (
          downloader?.avatarId ||
          (typeof userDocData?.avatarId === 'string' ? userDocData.avatarId : '') ||
          DEFAULT_AVATAR_ID
        )
          .trim()
          .slice(0, 40);

        if (designerDownloadSnap?.exists()) {
          const prevTimes =
            typeof designerDownloadSnap.data().times === 'number'
              ? designerDownloadSnap.data().times
              : 1;
          tx.update(designerDownloadRef, {
            fileTitle: file.title.slice(0, 140),
            previewImageUrl: file.previewImageUrl,
            downloaderName: resolvedName || 'Creator',
            downloaderAvatarId: resolvedAvatarId || DEFAULT_AVATAR_ID,
            times: prevTimes + 1,
            downloadedAt: serverTimestamp(),
          });
        } else {
          tx.set(designerDownloadRef, {
            fileId: file.id,
            fileTitle: file.title.slice(0, 140),
            previewImageUrl: file.previewImageUrl,
            downloaderUid: uid,
            downloaderName: resolvedName || 'Creator',
            downloaderAvatarId: resolvedAvatarId || DEFAULT_AVATAR_ID,
            times: 1,
            downloadedAt: serverTimestamp(),
          });
        }

        const prevDesignerTotal =
          typeof designerProfileSnap.data().totalDownloads === 'number'
            ? designerProfileSnap.data().totalDownloads
            : 0;
        tx.update(designerProfileRef, {
          totalDownloads: prevDesignerTotal + 1,
        });
      }

      return { isFirstDownload };
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'FILE_NOT_FOUND') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/downloads/${file.id}`);
  }
}

export function openDownloadUrlSafely(url: string): void {
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
}
