import Link from 'next/link';
import { CategoryIcon } from '../categories';
import { subtreeIds } from '../folders';
import type { VaultFolder } from '../types';

/** A grid of folder links. Counts include everything inside the folder, subfolders too. */
export function FolderCards({ folders, all, label }: { folders: VaultFolder[]; all: VaultFolder[]; label: string }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={label}>
      {folders.map((f) => {
        const ids = new Set(subtreeIds(all, f.id));
        const documents = all.filter((x) => ids.has(x.id)).reduce((sum, x) => sum + x.documentCount, 0);
        return (
          <li key={f.id}>
            <Link
              href={`/folders/${f.id}`}
              className="flex min-h-20 items-center gap-4 rounded-xl border bg-card p-4 shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <CategoryIcon category={f.category} />
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere">{f.name}</span>
                <span className="text-sm text-muted-foreground">
                  {documents === 1 ? '1 document' : `${documents} documents`}
                  {f.subfolderCount > 0 ? ` · ${f.subfolderCount === 1 ? '1 subfolder' : `${f.subfolderCount} subfolders`}` : ''}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
