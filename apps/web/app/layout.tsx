import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { headers } from 'next/headers';
import { PASSWORD_KEY_META, SERVER_TIME_META } from '@filesvault/shared';
import { Providers } from '@/components/providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'FilesVault', template: '%s · FilesVault' },
  description: 'A secure vault for your personal and family documents',
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // Both set by proxy.ts. Reading them also makes every page render per request.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  const serverTime = requestHeaders.get('x-server-time');
  const publicKey = process.env.PASSWORD_PUBLIC_KEY;
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <head>
        {/* For encrypting passwords before they are sent (lib/seal.ts). */}
        {publicKey ? <meta name={PASSWORD_KEY_META} content={publicKey} /> : null}
        {serverTime ? <meta name={SERVER_TIME_META} content={serverTime} /> : null}
      </head>
      <body className="min-h-screen antialiased">
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  );
}
