import { Link } from "react-router-dom";

/** Affiche cliquable. `progress` de 0 à 1 ; `children` : ligne sous le titre. */
export default function AnimeCard({ to, title, cover, progress, children }) {
  return (
    <Link to={to} className="group block overflow-hidden rounded-xl border border-border bg-surface hover:border-primary">
      <div className="relative aspect-[3/4] overflow-hidden bg-black/40">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted">{title}</div>
        )}
        {progress > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
            <div className="h-full bg-primary" style={{ width: `${Math.min(1, progress) * 100}%` }} />
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-semibold" title={title}>{title}</p>
        {children && <div className="mt-1 text-xs text-muted">{children}</div>}
      </div>
    </Link>
  );
}

export const CARD_GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6";
