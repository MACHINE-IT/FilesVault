import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FolderView } from '@/features/vault/components/folder-view';

export const metadata: Metadata = { title: 'Folder' };

export default async function FolderPage({ params }: PageProps<'/folders/[folderId]'>) {
  const { folderId } = await params;
  return (
    <Suspense>
      <FolderView folderId={folderId} />
    </Suspense>
  );
}
