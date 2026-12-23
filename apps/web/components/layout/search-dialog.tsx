'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryIcon } from '@/features/vault/categories';
import { useDocuments, useFolders } from '@/features/vault/hooks';

export function SearchDialog() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const term = q.trim();
  const docs = useDocuments({ q: term });
  const folders = useFolders();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const matchedFolders = term ? (folders.data ?? []).filter((f) => f.name.toLowerCase().includes(term.toLowerCase())) : [];
  const close = () => {
    setOpen(false);
    setQ('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full justify-start text-muted-foreground md:max-w-sm" aria-label="Search documents">
          <Search aria-hidden />
          <span className="min-w-0 flex-1 truncate text-left font-normal">
            Search<span className="hidden sm:inline"> documents</span>
          </span>
          <kbd className="hidden rounded border px-1.5 text-xs md:inline">⌘K</kbd>
        </Button>
      </DialogTrigger>
      <DialogContent className="top-[20%] translate-y-0 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Search</DialogTitle>
          <DialogDescription>Find a document by title or file name, or jump to a folder.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="global-search">Search term</Label>
          <Input id="global-search" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Passport, insurance…" />
        </div>
        <div aria-live="polite" className="max-h-72 overflow-y-auto">
          {!term ? (
            <p className="text-sm text-muted-foreground">Start typing to search your vault.</p>
          ) : docs.isPending ? (
            <div className="grid gap-2">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : docs.isError ? (
            <p className="text-sm text-destructive">Search failed. Check your connection and try again.</p>
          ) : docs.data.length === 0 && matchedFolders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No results for this search. Try a different word.</p>
          ) : (
            <ul className="grid gap-1">
              {matchedFolders.map((f) => (
                <li key={f.id}>
                  <Link href={`/folders/${f.id}`} onClick={close} className="flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                    <CategoryIcon category={f.category} className="size-8" />
                    <span className="text-sm font-medium">{f.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">Folder</span>
                  </Link>
                </li>
              ))}
              {docs.data.map((d) => (
                <li key={d.id}>
                  <Link href={`/folders/${d.folderId}?doc=${d.id}`} onClick={close} className="flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
                    <FileText className="size-5 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 truncate text-sm font-medium">{d.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
