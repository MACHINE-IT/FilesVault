import type { Metadata } from 'next';
import { EmailVerified } from '@/features/auth/components/email-verified';

export const metadata: Metadata = { title: 'Email confirmed' };

export default function Page() {
  return <EmailVerified />;
}
