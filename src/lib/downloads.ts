import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeAspect } from './aspect';
import type { PlpFile } from '../types/models';

export interface DownloadLogInput {
  id: string;
  title: string;
  previewImageUrl: string;
  aspect: PlpFile['aspect'];
}

export async function logFileDownloadTransaction(
  uid: string,
  file: DownloadLogInput,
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

      const currentFileCount =
        typeof fileSnap.data().downloadCount === 'number' ? fileSnap.data().downloadCount : 0;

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
