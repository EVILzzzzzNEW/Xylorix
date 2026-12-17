import { Suspense } from 'react';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { XylorixPayCheckout } from '@/components/XylorixPayCheckout';

export default function PayPage() {
  return (
    <FirebaseProvider>
      <Suspense
        fallback={
          <div className="min-h-dvh bg-[#080B11] text-[#94A3B8] flex items-center justify-center p-6">
            <span className="text-sm font-medium tracking-wide">Loading…</span>
          </div>
        }
      >
        <XylorixPayCheckout />
      </Suspense>
    </FirebaseProvider>
  );
}
