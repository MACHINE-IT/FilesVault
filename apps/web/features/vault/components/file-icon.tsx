import { FileImage, FileText } from 'lucide-react';

export function FileIcon({ mimeType }: { mimeType: string }) {
  const Icon = mimeType.startsWith('image/') ? FileImage : FileText;
  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />;
}
