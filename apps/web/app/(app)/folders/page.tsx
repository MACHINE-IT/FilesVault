import type { Metadata } from 'next';
import { FolderGrid } from '@/features/vault/components/folder-grid';

export const metadata: Metadata = { title: 'Folders' };

export default function FoldersPage() {
  return <FolderGrid />;
}
