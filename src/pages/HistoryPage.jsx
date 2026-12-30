import { Link } from "react-router-dom";
import { clearHistory, episodeLabel, history, progressOf, removeEntry, useLibrary } from "@/lib/library";

export default function HistoryPage() {
  const library = useLibrary();
  const entries = [...history(library), ...history(library, "chapters")].sort((a, b) => b.at - a.at);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <div className="flex items-center gap-3">
        <h1 className="text-3xl font-black">Historique</h1>
        {entries.length > 0 && (
          <button
            onClick={() => window.confirm("Effacer tout l'historique et les épisodes et chapitres vus ?") && clearHistory()}
            className="ml-auto rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-red-500"
          >
            Tout effacer
          </button>
        )}
      </div>
      {entries.length === 0 && <p className="mt-8 text-muted">Rien de regardé ni de lu pour l'instant.</p>}
      <ul className="mt-6 flex flex-col gap-2">
        {entries.map((e) => (
          <li key={e.kind + e.key} className="flex items-center gap-4 rounded-xl border border-border bg-surface p-2 pr-4">
            <Link to={e.to} className="flex min-w-0 flex-1 items-center gap-4 hover:text-primary">
              {e.cover && <img src={e.cover} alt="" loading="lazy" className="h-16 w-12 rounded object-cover" />}
              <span className="min-w-0">
                <span className="block truncate font-semibold">{e.title || e.slug}</span>
                <span className="block truncate text-sm text-muted">
                  {e.season} · {episodeLabel(e)} · {e.lang.toUpperCase()}
                  {e.watched ? " · Vu" : e.read ? " · Lu" : progressOf(e) ? ` · ${Math.round(progressOf(e) * 100)} %` : ""}
                </span>
              </span>
            </Link>
            <span className="hidden text-xs text-muted sm:block">{new Date(e.at).toLocaleDateString("fr-FR")}</span>
            <button onClick={() => removeEntry(e)} className="text-sm text-muted hover:text-red-400">Retirer</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
