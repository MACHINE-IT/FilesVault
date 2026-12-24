import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props extends Omit<React.ComponentProps<typeof Input>, 'id'> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}

export function TextField({ id, label, error, hint, ...props }: Props) {
  const noteId = `${id}-note`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={!!error} aria-describedby={noteId} {...props} />
      {error ? (
        <p id={noteId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : (
        <span id={noteId} />
      )}
    </div>
  );
}
