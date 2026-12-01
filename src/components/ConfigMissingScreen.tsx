import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ConfigMissingScreenProps {
  missingFields: string[];
  initError?: string | null;
}

export function ConfigMissingScreen({ missingFields, initError }: ConfigMissingScreenProps) {
  return (
    <div className="flex-1 bg-[#F7F9FC] flex items-center justify-center p-5">
      <div className="w-full bg-white border border-[#E5EAF2] rounded-2xl p-6 shadow-sm">
        <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mb-4">
          <AlertCircle className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-[#0F172A]">Firebase Configuration Required</h1>
        <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
          {initError
            ? initError
            : 'Plifify could not initialize Firebase because required configuration variables are missing.'}
        </p>

        {missingFields.length > 0 && (
          <div className="mt-4 rounded-xl bg-[#F7F9FC] border border-[#E5EAF2] p-3">
            <p className="text-xs font-semibold text-[#0F172A] mb-1.5">Missing variables:</p>
            <ul className="space-y-1 text-xs font-mono-nums text-[#DC2626]">
              {missingFields.map((field) => (
                <li key={field}>{field}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-4 text-xs text-[#64748B] leading-relaxed">
          Provide the <span className="font-mono-nums text-[#0F172A]">VITE_FIREBASE_*</span>{' '}
          environment variables or run Firebase provisioning so{' '}
          <span className="font-mono-nums text-[#0F172A]">firebase-applet-config.json</span> is
          present.
        </p>
      </div>
    </div>
  );
}
