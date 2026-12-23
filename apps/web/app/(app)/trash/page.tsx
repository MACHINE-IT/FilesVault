import type { Metadata } from 'next';
import { TrashView } from '@/features/vault/components/trash-view';

export const metadata: Metadata = { title: 'Trash' };

export default function TrashPage() {
  return <TrashView />;
}
