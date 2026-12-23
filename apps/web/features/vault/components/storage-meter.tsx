import { HardDrive, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { formatBytes } from '@/lib/format';

export const STORAGE_WARN_AT = 0.8;

export function storageLevel(used: number, quota: number): 'ok' | 'high' | 'full' {
  if (quota <= 0 || used >= quota) return 'full';
  return used / quota >= STORAGE_WARN_AT ? 'high' : 'ok';
}

/** The meter plus a text warning at 80% and 100%, so the state never depends on color alone. */
export function StorageMeter({ used, quota, showWarning = true }: { used: number; quota: number; showWarning?: boolean }) {
  const percent = Math.min(100, Math.round((used / quota) * 100));
  return (
    <div className="grid gap-2">
      <Progress value={percent} aria-label="Storage used" />
      <p className="text-sm text-muted-foreground">
        {formatBytes(used)} of {formatBytes(quota)} used ({percent}%)
      </p>
      {showWarning ? <StorageAlert used={used} quota={quota} /> : null}
    </div>
  );
}

/** The text warning on its own, for places that show the meter elsewhere. Renders nothing below 80%. */
export function StorageAlert({ used, quota }: { used: number; quota: number }) {
  const level = storageLevel(used, quota);
  if (level === 'ok') return null;
  return (
    <Alert variant={level === 'full' ? 'destructive' : 'warning'}>
      {level === 'full' ? <HardDrive aria-hidden /> : <TriangleAlert aria-hidden />}
      <AlertTitle>{level === 'full' ? 'Your storage is full' : 'Your storage is almost full'}</AlertTitle>
      <AlertDescription>
        {level === 'full' ? 'You cannot upload more until you free some space. ' : 'Free up space before you upload more. '}
        <Link href="/trash" className="underline underline-offset-2">
          Empty items from trash
        </Link>{' '}
        or delete documents you no longer need.
      </AlertDescription>
    </Alert>
  );
}
