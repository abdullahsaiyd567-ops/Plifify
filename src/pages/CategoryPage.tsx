import React, { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { ChevronRight, Folder, LayoutGrid, RefreshCw } from 'lucide-react';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Category } from '../types/models';

export function CategoryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [brokenIcons, setBrokenIcons] = useState<Set<string>>(new Set());

  const loadCategories = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = query(collection(db, 'categories'), orderBy('name', 'asc'));
      const snap = await getDocs(q);
      setCategories(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? 'Untitled'),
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

  return (
    <div className="flex-1 overflow-y-auto frame-scroll bg-[#F7F9FC] pb-4">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5EAF2] px-4 py-3.5 pt-safe">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">Categories</h1>
          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {categories.length} {categories.length === 1 ? 'collection' : 'collections'}
          </span>
        </div>
      </header>

      <main className="p-4">
        {loading ? (
          <div className="space-y-2.5" aria-label="Loading categories">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-[#E5EAF2] p-3.5 flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-[#EEF2F7] animate-pulse shrink-0" />
                <div className="flex-1 h-4 rounded bg-[#EEF2F7] animate-pulse" />
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-6 text-center mt-4">
            <p className="text-sm font-bold text-[#0F172A]">Unable to load categories</p>
            <p className="mt-1.5 text-xs text-[#64748B]">{errorMsg}</p>
            <button
              type="button"
              onClick={loadCategories}
              className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : categories.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF2] p-8 text-center mt-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <LayoutGrid className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">No categories yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Categories created by admins will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const showImg = Boolean(cat.iconUrl) && !brokenIcons.has(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate(`/category/${cat.id}`)}
                  className="w-full min-h-[64px] bg-white rounded-2xl border border-[#E5EAF2] px-3.5 py-3 flex items-center gap-3.5 text-left hover:border-[#BFDBFE] active:scale-[0.99] transition-all focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center overflow-hidden shrink-0">
                    {showImg ? (
                      <img
                        src={cat.iconUrl}
                        alt={cat.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenIcons((prev) => new Set(prev).add(cat.id))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Folder className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-bold text-[#0F172A] truncate">{cat.name}</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">Browse PLP templates</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
