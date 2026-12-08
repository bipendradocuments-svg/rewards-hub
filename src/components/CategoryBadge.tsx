import {
  Building2,
  CreditCard,
  Crown,
  Gift,
  Plane,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { CATEGORY_METADATA } from '../data/catalog';
import { MembershipCategory } from '../types/domain';
import { UnifiedExpiryItem } from '../utils/calculations';
import { formatRelativeExpiry } from '../utils/format';

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: MembershipCategory;
  className?: string;
}) {
  switch (category) {
    case 'airlines':
      return <Plane className={className} />;
    case 'hotels':
      return <Building2 className={className} />;
    case 'cards':
      return <CreditCard className={className} />;
    case 'lounge':
      return <Crown className={className} />;
    case 'insurance':
      return <ShieldCheck className={className} />;
    case 'shopping':
      return <ShoppingBag className={className} />;
    case 'dining':
      return <Utensils className={className} />;
    case 'subscription':
      return <Gift className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function CategoryPill({
  category,
  customLabel,
}: {
  category: MembershipCategory;
  customLabel?: string;
}) {
  const label =
    category === 'custom' && customLabel
      ? customLabel
      : CATEGORY_METADATA[category]?.shortLabel || 'Other';

  const toneMap: Record<string, string> = {
    airlines: 'bg-navy-tint text-navy',
    hotels: 'bg-teal-tint text-teal-dark',
    cards: 'bg-amber-tint text-amber-dark',
    other: 'bg-canvas-subtle text-ink-secondary',
  };
  const group = CATEGORY_METADATA[category]?.group || 'other';

  return (
    <span className={`rh-badge ${toneMap[group]}`}>
      <CategoryIcon category={category} className="w-3.5 h-3.5" />
      <span>{label}</span>
    </span>
  );
}

export function UrgencyBadge({
  urgency,
  daysRemaining,
}: {
  urgency: UnifiedExpiryItem['urgency'];
  daysRemaining: number;
}) {
  const styles: Record<UnifiedExpiryItem['urgency'], string> = {
    expired: 'bg-crimson-tint text-crimson',
    urgent: 'bg-crimson-tint text-crimson',
    soon: 'bg-amber-tint text-amber-dark',
    upcoming: 'bg-amber-tint/70 text-amber-dark',
    scheduled: 'bg-canvas-subtle text-ink-secondary',
  };

  return (
    <span className={`rh-badge tabular-nums ${styles[urgency]}`}>
      {formatRelativeExpiry(daysRemaining)}
    </span>
  );
}
