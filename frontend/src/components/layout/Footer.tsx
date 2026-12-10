import { Database, Globe2, Server } from 'lucide-react';

const STACK = [
  { icon: Globe2, label: 'Cloudflare Pages', detail: 'React, Vite, Tailwind, Motion, Three.js' },
  { icon: Server, label: 'Cloudflare Workers', detail: 'Typed JSON API with validation and CORS' },
  { icon: Database, label: 'Cloudflare D1', detail: 'Milestones and anonymised daily votes' },
] as const;

export function Footer() {
  return (
    <footer id="about" className="mt-32 border-t border-line">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="eyebrow">About this atlas</p>
          <p className="display mt-4 max-w-xl text-3xl leading-tight sm:text-4xl">
            A small, opinionated record of the moments that moved artificial intelligence forward.
          </p>
          <p className="mt-6 max-w-lg text-sm leading-relaxed text-fg-muted">
            Entries are editorially curated from public announcements. Dates refer to the month a result
            was published or released; locations are the headquarters of the organisation responsible.
            Votes are anonymous, limited to one per entry per day, and never store your IP address.
          </p>
        </div>
        <ul className="grid gap-3 self-end">
          {STACK.map(({ icon: Icon, label, detail }) => (
            <li key={label} className="flex items-start gap-3 rounded-2xl border border-line p-4">
              <Icon size={18} className="mt-0.5 text-accent" aria-hidden />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-fg-muted">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="container-x flex flex-col justify-between gap-2 border-t border-line py-6 text-xs text-fg-subtle sm:flex-row">
        <span>© {new Date().getFullYear()} Atlas of Intelligence</span>
        <span>Data is illustrative of public milestones, not exhaustive.</span>
      </div>
    </footer>
  );
}
