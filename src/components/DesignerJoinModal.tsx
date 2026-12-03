import React, { useEffect } from 'react';
import { BadgeCheck, BarChart3, CheckCircle2, Palette, ShieldCheck, X } from 'lucide-react';

interface DesignerJoinModalProps {
  open: boolean;
  onClose: () => void;
  onProceed: () => void;
  proceedLabel?: string;
}

export function DesignerJoinModal({
  open,
  onClose,
  onProceed,
  proceedLabel = 'Apply as Designer',
}: DesignerJoinModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-designer-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/50 backdrop-blur-xs p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] bg-white rounded-3xl border border-[#E5EAF2] shadow-xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top studio header accent */}
        <div className="bg-[#0F172A] text-white px-5 pt-5 pb-4 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="w-11 h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center mb-3 shadow-sm">
            <Palette className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 id="join-designer-modal-title" className="text-lg font-bold tracking-tight">
            Join as Designer
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            আপনার তৈরি PixelLab (.plp) প্রজেক্ট Plifify-তে শেয়ার করুন এবং নিজস্ব Creator Studio পান।
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">আবেদনের জন্য যা প্রয়োজন</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                  আপনার নাম, সচল মোবাইল নম্বর (শুধুমাত্র ভেরিফিকেশনের জন্য, গোপন থাকবে) এবং চাইলে সোশ্যাল মিডিয়া লিংক।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">Admin রিভিউ ও পাবলিশ</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                  অ্যাকাউন্ট অনুমোদনের পর আপনি PLP ফাইল সাবমিট করতে পারবেন। Admin চেক করে অনুমোদন দিলে সেটি &ldquo;Designer Post&rdquo; সেকশনে লাইভ হবে।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">আলাদা Creator Studio ও অ্যানালিটিক্স</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                  সাধারণ ইউজারের চেয়ে সম্পূর্ণ আলাদা স্টুডিও প্রোফাইল—কে আপনার প্রোফাইল দেখলো, কে কোন ফাইল কতবার ডাউনলোড করলো এবং ফলোয়ার সব ম্যানেজ করতে পারবেন।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">Blue Verify ব্যাজ</p>
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                  নিয়মিত ভালো মানের ডিজাইন আপলোড করলে Admin প্যানেল থেকে বিশেষ Blue Verify ব্যাজ দেওয়া হবে।
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-xl border border-[#E5EAF2] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#64748B] transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onProceed}
              className="flex-1 min-h-[46px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-xs font-bold transition-all shadow-sm shadow-[#2563EB]/20"
            >
              {proceedLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
