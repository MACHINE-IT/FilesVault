import { Car, FolderOpen, GraduationCap, HeartPulse, House, Landmark, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import type { FolderCategory } from '@filesvault/shared';
import { cn } from '@/lib/utils';

interface CategoryMeta {
  label: string;
  icon: LucideIcon;
  /** Full class strings so Tailwind can see them. Colors come from the --cat-* tokens. */
  accent: string;
}

export const CATEGORY_META: Record<FolderCategory, CategoryMeta> = {
  medical: { label: 'Medical', icon: HeartPulse, accent: 'bg-cat-medical/10 text-cat-medical' },
  vehicle: { label: 'Vehicle', icon: Car, accent: 'bg-cat-vehicle/10 text-cat-vehicle' },
  property: { label: 'Property', icon: House, accent: 'bg-cat-property/10 text-cat-property' },
  education: { label: 'Education', icon: GraduationCap, accent: 'bg-cat-education/10 text-cat-education' },
  finance: { label: 'Finance', icon: Landmark, accent: 'bg-cat-finance/10 text-cat-finance' },
  insurance: { label: 'Insurance', icon: ShieldCheck, accent: 'bg-cat-insurance/10 text-cat-insurance' },
  personal: { label: 'Personal', icon: UserRound, accent: 'bg-cat-personal/10 text-cat-personal' },
  custom: { label: 'Custom', icon: FolderOpen, accent: 'bg-cat-custom/10 text-cat-custom' },
};

/** Labels for the metadata keys defined in packages/shared. */
export const METADATA_LABELS: Record<string, string> = {
  patientName: 'Patient name',
  vehicleNumber: 'Vehicle number',
  policyNumber: 'Policy number',
  propertyName: 'Property',
  institution: 'Institution',
  provider: 'Provider',
};

/** Masked by default in the UI (see docs/frontend-design-guidelines.md, "Sensitive values"). */
export const SENSITIVE_METADATA_FIELDS: ReadonlySet<string> = new Set(['policyNumber', 'vehicleNumber']);

export function CategoryIcon({ category, className }: { category: FolderCategory; className?: string }) {
  const { icon: Icon, accent } = CATEGORY_META[category];
  return (
    <span className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-lg', accent, className)}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}
