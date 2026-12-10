import { CATEGORY_META } from '@atlas/shared';
import type { Category } from '@atlas/shared';

export function CategoryDot({ category, className = '' }: { category: Category; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: CATEGORY_META[category].color }}
    />
  );
}

export function CategoryLabel({ category }: { category: Category }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.16em] text-fg-muted">
      <CategoryDot category={category} />
      {CATEGORY_META[category].label}
    </span>
  );
}
