import { categoryMetadataSchemas, type FolderCategory } from '@filesvault/shared';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { METADATA_LABELS } from '../categories';

export function metadataKeys(category: FolderCategory): string[] {
  return Object.keys(categoryMetadataSchemas[category].shape);
}

/** Keeps only this category's non-empty values, which is what the strict schema accepts. */
export function cleanMetadata(category: FolderCategory, values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    metadataKeys(category)
      .map((key) => [key, (values[key] ?? '').trim()] as const)
      .filter(([, value]) => value !== ''),
  );
}

interface Props {
  idPrefix: string;
  category: FolderCategory;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  disabled?: boolean;
}

export function MetadataFields({ idPrefix, category, values, onChange, disabled }: Props) {
  return metadataKeys(category).map((key) => (
    <div key={key} className="grid content-start gap-2">
      <Label htmlFor={`${idPrefix}-${key}`}>{METADATA_LABELS[key] ?? key} (optional)</Label>
      <Input
        id={`${idPrefix}-${key}`}
        value={values[key] ?? ''}
        maxLength={100}
        autoComplete="off"
        disabled={disabled}
        onChange={(e) => onChange({ ...values, [key]: e.target.value })}
      />
    </div>
  ));
}
