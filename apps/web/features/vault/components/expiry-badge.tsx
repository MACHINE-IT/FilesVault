import { AlertCircle, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { expiryState, formatDate, relativeDays } from '@/lib/format';

/** Status is icon + text, never color alone. Absolute date first, relative time beside it. */
export function ExpiryBadge({ expiresAt }: { expiresAt: string | null }) {
  const state = expiryState(expiresAt);
  if (state.kind === 'none' || !expiresAt) {
    return <span className="text-sm text-muted-foreground">No expiry</span>;
  }
  const date = formatDate(expiresAt);
  if (state.kind === 'expired') {
    return (
      <Badge variant="destructive">
        <AlertCircle aria-hidden /> Expired {date}
      </Badge>
    );
  }
  if (state.kind === 'expiring') {
    return (
      <Badge variant="warning">
        <Clock aria-hidden /> Expires {date} ({relativeDays(state.days)})
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      Expires {date} ({relativeDays(state.days)})
    </Badge>
  );
}
