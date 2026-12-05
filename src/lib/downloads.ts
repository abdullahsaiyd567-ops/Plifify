import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeAspect } from './aspect';
import {
  buildFileDownloadLockIds,
  hasDeviceDownloadedLocally,
  markDeviceDownloadedLocally,
} from './deviceIdentity';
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

export type DownloadDedupeReason = 'counted' | 'owner' | 'user' | 'device' | 'ip';

export interface DownloadTransactionResult {
  counted: boolean;
  isFirstDownload: boolean;
  isOwnFile: boolean;
  reason: DownloadDedupeReason;
}

export async function logFileDownloadTransaction(
  uid: string,
  file: DownloadLogInput,
  downloader?: DownloaderIdentity,
): Promise<DownloadTransactionResult> {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const localAlreadyCounted = hasDeviceDownloadedLocally(file.id);
  const lockIds = await buildFileDownloadLockIds(file.id);

  const fileRef = doc(db, 'files', file.id);
  const userRef = doc(db, 'users', uid);
  const userDownloadRef = doc(db, 'users', uid, 'downloads', file.id);
  const devLockRef = doc(db, 'files', file.id, 'downloadLocks', lockIds.deviceLockId);
  const fpLockRef = doc(db, 'files', file.id, 'downloadLocks', lockIds.fingerprintLockId);
  const ipLockRef = lockIds.ipLockId
    ? doc(db, 'files', file.id, 'downloadLocks', lockIds.ipLockId)
    : null;

  try {
    const txResult = await runTransaction(db, async (tx): Promise<DownloadTransactionResult> => {
      const [fileSnap, userSnap, userDownloadSnap, devLockSnap, fpLockSnap, ipLockSnap] =
        await Promise.all([
          tx.get(fileRef),
          tx.get(userRef),
          tx.get(userDownloadRef),
          tx.get(devLockRef),
          tx.get(fpLockRef),
          ipLockRef ? tx.get(ipLockRef) : Promise.resolve(null),
        ]);

      if (!fileSnap.exists()) {
        throw new Error('FILE_NOT_FOUND');
      }

      const fileData = fileSnap.data();
      const authorId =
        typeof fileData.authorId === 'string' && fileData.authorId.trim()
          ? fileData.authorId.trim()
          : '';

      // Rule 1: File owner's own download never counts
      if (authorId && authorId === uid) {
        return { counted: false, isFirstDownload: false, isOwnFile: true, reason: 'owner' };
      }

      // Rule 2: Repeat download by the same user never counts again
      if (userDownloadSnap.exists()) {
        return { counted: false, isFirstDownload: false, isOwnFile: false, reason: 'user' };
      }

      // Rule 3: Repeat download from the same device / browser fingerprint never counts again
      if (localAlreadyCounted || devLockSnap.exists() || fpLockSnap.exists()) {
        return { counted: false, isFirstDownload: false, isOwnFile: false, reason: 'device' };
      }

      // Rule 4: Repeat download from the same public IP never counts again
      if (ipLockSnap?.exists()) {
        return { counted: false, isFirstDownload: false, isOwnFile: false, reason: 'ip' };
      }

      const isDesignerPost = fileData.postType === 'designer' && Boolean(authorId);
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
      tx.set(userDownloadRef, {
        fileId: file.id,
        title: file.title.slice(0, 140),
        previewImageUrl: file.previewImageUrl,
        aspect: safeAspect,
        downloadedAt: serverTimestamp(),
        times: 1,
      });

      // Persist immutable hashed device, fingerprint, and IP locks for this file
      tx.set(devLockRef, {
        fileId: file.id,
        lockType: 'device',
        createdAt: serverTimestamp(),
      });
      tx.set(fpLockRef, {
        fileId: file.id,
        lockType: 'fingerprint',
        createdAt: serverTimestamp(),
      });
      if (ipLockRef) {
        tx.set(ipLockRef, {
          fileId: file.id,
          lockType: 'ip',
          createdAt: serverTimestamp(),
        });
      }

      if (userSnap.exists()) {
        const prevUserDownloads =
          typeof userSnap.data().downloadCount === 'number' ? userSnap.data().downloadCount : 0;
        tx.update(userRef, {
          downloadCount: prevUserDownloads + 1,
          lastLoginAt: serverTimestamp(),
        });
      }

      // Record unique download analytics on designer profile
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

        if (!designerDownloadSnap?.exists()) {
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

      return { counted: true, isFirstDownload: true, isOwnFile: false, reason: 'counted' };
    });

    if (txResult.counted || txResult.reason === 'user') {
      markDeviceDownloadedLocally(file.id);
    }

    return txResult;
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
