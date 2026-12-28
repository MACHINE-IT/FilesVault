import type { MetadataRoute } from 'next';

/** Lets the app be added to a phone's home screen. There is no service worker, so it still needs a connection. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FilesVault',
    short_name: 'FilesVault',
    description: 'A secure vault for your personal and family documents',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#1d4ed8',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
