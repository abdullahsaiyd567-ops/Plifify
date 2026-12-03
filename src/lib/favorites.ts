import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizeAspect } from './aspect';
import type { PlpFile, UserFavorite } from '../types/models';

export function subscribeFavorites(
  uid: string,
  onChange: (favorites: UserFavorite[], idSet: Set<string>) => void,
  onError?: (err: unknown) => void,
): () => void {
  if (!db || !uid) {
    onChange([], new Set());
    return () => {};
  }

  const path = `users/${uid}/favorites`;
  const q = query(collection(db, 'users', uid, 'favorites'), orderBy('savedAt', 'desc'));

  return onSnapshot(
    q,
    (snap) => {
      const items: UserFavorite[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          fileId: String(data.fileId ?? d.id),
          title: String(data.title ?? 'Untitled PLP'),
          previewImageUrl: String(data.previewImageUrl ?? ''),
          aspect: normalizeAspect(data.aspect),
          savedAt: data.savedAt ?? null,
        };
      });
      onChange(items, new Set(items.map((item) => item.fileId)));
    },
    (err) => {
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged via structured handler
      }
    },
  );
}

export async function toggleFavoriteFile(
  uid: string,
  file: Pick<PlpFile, 'id' | 'title' | 'previewImageUrl' | 'aspect'>,
  currentlySaved: boolean,
): Promise<boolean> {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const favRef = doc(db, 'users', uid, 'favorites', file.id);
  const path = `users/${uid}/favorites/${file.id}`;

  try {
    if (currentlySaved) {
      await deleteDoc(favRef);
      return false;
    }

    await setDoc(favRef, {
      fileId: file.id,
      title: file.title.slice(0, 140),
      previewImageUrl: file.previewImageUrl,
      aspect: normalizeAspect(file.aspect),
      savedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      currentlySaved ? OperationType.DELETE : OperationType.CREATE,
      path,
    );
  }
}
