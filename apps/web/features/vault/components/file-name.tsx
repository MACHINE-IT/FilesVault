import { cn } from '@/lib/utils';

/** Shortens long names in the middle, so the ending and extension stay visible. */
export function FileName({ name, className }: { name: string; className?: string }) {
  const tail = name.length > 16 ? name.slice(-10) : '';
  const head = tail ? name.slice(0, -10) : name;
  return (
    <span className={cn('flex min-w-0', className)} title={name}>
      <span className="truncate">{head}</span>
      <span className="shrink-0 whitespace-pre">{tail}</span>
    </span>
  );
}
