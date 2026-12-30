import { useEffect, useState } from "react";
import { embeddedProxy, getCatalogue } from "@/api/proxy";
import AnimeCard, { CARD_GRID } from "@/components/AnimeCard";
import { continueWatching, episodeLabel, progressOf, setSetting, useLibrary } from "@/lib/library";

/** Catalogue ; `kind` : catégorie du site (« Film », « Scans », « Autres »), vide pour les animes. */
export default function HomePage({ kind = "", title = "Catalogue" }) {
  const scans = kind === "Scans";
  const library = useLibrary();
  const vf = library.settings.vfOnly && !scans; // les scans sont presque tous en VF
  const resume = continueWatching(library, scans ? "chapters" : "episodes").slice(0, 6);
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Nouvelle recherche : on repart de la première page.
  const search = (value) => {
    setQ(value);
    setPage(1);
  };

  useEffect(() => {
    let stale = false;
    const t = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getCatalogue(q, page, kind, vf);
        if (stale) return;
        setItems((prev) => {
          if (page === 1) return data.items;
          const known = new Set(prev.map((a) => a.slug));
          return [...prev, ...data.items.filter((a) => !known.has(a.slug))];
        });
        setPages(data.pages);
      } catch (e) {
        if (!stale) setError(String(e.message || e));
      } finally {
        if (!stale) setLoading(false);
      }
    }, q && page === 1 ? 350 : 0);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q, page, kind, vf]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      {!q && (!kind || scans) && resume.length > 0 && (
        <section className="mb-10">
          <h2 className="text-xl font-black">Reprendre</h2>
          <div className={`mt-4 ${CARD_GRID}`}>
            {resume.map((e) => (
              <AnimeCard
                key={e.key}
                to={e.to}
                title={e.title}
                cover={e.cover}
                progress={progressOf(e)}
              >
                <p className="truncate">{e.season} · {episodeLabel(e)}</p>
              </AnimeCard>
            ))}
          </div>
        </section>
      )}
      <h1 className="text-3xl font-black">{title}</h1>
      <p className="mt-1 text-sm text-muted">
        {loading && page === 1 ? "chargement…" : `${items.length} titre${items.length > 1 ? "s affichés" : " affiché"}`}
      </p>
      <input
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder="Rechercher…"
        className="mt-5 w-full max-w-xl rounded-xl border border-border bg-surface px-4 py-3 outline-none focus:border-primary"
      />
      {!scans && (
        <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={vf}
            onChange={(e) => {
              setSetting("vfOnly", e.target.checked);
              setPage(1);
            }}
            className="accent-primary"
          />
          Disponible en VF
        </label>
      )}
      {error && (
        <div className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">
          {embeddedProxy ? (
            <>Impossible de charger le catalogue ({error}). Vérifie ta connexion.</>
          ) : (
            <>Proxy local injoignable ({error}). Lance : <code>node proxy/server.cjs</code></>
          )}
        </div>
      )}
      {loading && page === 1 ? (
        <p className="mt-8 text-muted">Chargement…</p>
      ) : (
        <div className={`mt-8 ${CARD_GRID}`}>
          {items.map((a) => (
            <AnimeCard key={a.slug} to={`/anime/${a.slug}`} title={a.title} cover={a.cover} />
          ))}
        </div>
      )}
      {page < pages && !(loading && page === 1) && (
        <button
          disabled={loading}
          onClick={() => setPage(page + 1)}
          className="mx-auto mt-8 block rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:border-primary disabled:opacity-40"
        >
          {loading ? "Chargement…" : "Voir plus"}
        </button>
      )}
    </div>
  );
}