import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="grid w-full max-w-sm gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <h1 className="text-2xl font-semibold">LifeVault</h1>
          <p className="text-sm text-muted-foreground">A safe place for the documents that matter.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>Use your Google account to continue.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {/* Placeholder: becomes the Better Auth Google sign-in once auth is built. */}
            <Button asChild size="lg" className="w-full">
              <Link href="/dashboard">Continue with Google</Link>
            </Button>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              Your files are private to you. We never store Aadhaar or PAN numbers.
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
