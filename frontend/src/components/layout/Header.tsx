import { motion, useScroll, useTransform } from 'motion/react';
import type { Theme } from '../../hooks/useTheme';
import type { DataSource } from '../../lib/api';
import { SourceBadge } from '../ui/SourceBadge';
import { ThemeToggle } from '../ui/ThemeToggle';

const NAV = [
  { href: '#landscape', label: 'Landscape' },
  { href: '#archive', label: 'Archive' },
  { href: '#about', label: 'About' },
] as const;

interface Props {
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  readonly source: DataSource | null;
}

export function Header({ theme, onToggleTheme, source }: Props) {
  const { scrollY } = useScroll();
  const borderOpacity = useTransform(scrollY, [0, 80], [0, 1]);

  return (
    <header className="sticky top-0 z-40 bg-bg/80 backdrop-blur-xl">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <a href="#top" className="group flex items-center gap-2.5" aria-label="Atlas of Intelligence, back to top">
          <span className="relative grid size-8 place-items-center rounded-full bg-fg text-bg">
            <span className="absolute size-4 rounded-full border-[1.5px] border-current" />
            <span className="absolute right-1 top-1 size-2 rounded-full bg-accent transition-transform duration-500 group-hover:rotate-180" />
          </span>
          <span className="display text-lg tracking-tight">
            Atlas <span className="italic text-fg-muted">of</span> Intelligence
          </span>
        </a>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2 text-sm text-fg-muted transition-colors hover:bg-card hover:text-fg"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex">
            <SourceBadge source={source} />
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
      <motion.div style={{ opacity: borderOpacity }} className="h-px w-full bg-line" />
    </header>
  );
}
