import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { subscribeFavorites, toggleFavoriteFile } from '../lib/favorites';
import type { PlpFile, UserFavorite } from '../types/models';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface FavoritesContextValue {
  favorites: UserFavorite[];
  favoriteIds: Set<string>;
  loadingFavorites: boolean;
  isFavorite: (fileId: string) => boolean;
  toggleFavorite: (
    file: Pick<PlpFile, 'id' | 'title' | 'previewImageUrl' | 'aspect'>,
  ) => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loadingFavorites, setLoadingFavorites] = useState(true);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!firebaseUser) {
      setFavorites([]);
      setFavoriteIds(new Set());
      setLoadingFavorites(false);
      return;
    }

    setLoadingFavorites(true);
    const unsubscribe = subscribeFavorites(
      firebaseUser.uid,
      (items, idSet) => {
        setFavorites(items);
        setFavoriteIds(idSet);
        setLoadingFavorites(false);
      },
      () => {
        setLoadingFavorites(false);
      },
    );

    return () => unsubscribe();
  }, [firebaseUser]);

  const isFavorite = useCallback(
    (fileId: string) => favoriteIds.has(fileId),
    [favoriteIds],
  );

  const toggleFavorite = useCallback(
    async (file: Pick<PlpFile, 'id' | 'title' | 'previewImageUrl' | 'aspect'>) => {
      if (!firebaseUser || busyIds.has(file.id)) return;

      const currentlySaved = favoriteIds.has(file.id);
      setBusyIds((prev) => new Set(prev).add(file.id));
      try {
        const saved = await toggleFavoriteFile(firebaseUser.uid, file, currentlySaved);
        showToast(saved ? 'Saved to Favorites.' : 'Removed from Favorites.', 'success');
      } catch {
        showToast('Could not update saved list. Please try again.', 'error');
      } finally {
        setBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(file.id);
          return next;
        });
      }
    },
    [firebaseUser, busyIds, favoriteIds, showToast],
  );

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        favoriteIds,
        loadingFavorites,
        isFavorite,
        toggleFavorite,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used within FavoritesProvider');
  }
  return ctx;
}
