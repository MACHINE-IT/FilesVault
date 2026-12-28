import { Suspense } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

/** The frame around every sign-in screen: brand on top, a short promise underneath. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="grid w-full max-w-sm gap-6 py-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <p className="text-2xl font-semibold">FilesVault</p>
          <p className="text-sm text-muted-foreground">A safe place for the documents that matter.</p>
        </div>
        {/* The forms read the address bar (next, token, email), which needs a Suspense boundary. */}
        <Suspense>{children}</Suspense>
        <p className="flex items-start justify-center gap-2 text-center text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Your files are private to you.
        </p>
      </div>
    </main>
  );
}
