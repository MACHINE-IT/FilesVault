import type { Metadata } from 'next';
import { CheckEmail } from '@/features/auth/components/check-email';

export const metadata: Metadata = { title: 'Check your email' };

export default function Page() {
  return <CheckEmail />;
}
