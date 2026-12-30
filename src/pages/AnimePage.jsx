import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAnime, getScan, getSeason } from "@/api/proxy";
import { STATUSES, episodeKey, getLibrary, history, pickLang, setSetting, setStatus, toggleFavorite, useLibrary } from "@/lib/library";

export default function AnimePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const library = useLibrary();
  const [scan, setScan] = useState(null); // { link, chapters, error }
  const [anime, setAnime] = useState(null);
  const [season, setSeason] = useState(null);
  const [data, setData] = useState(null); // null : en cours de chargement
  const [error, setError] = useState("");
  const [seasonError, setSeasonError] = useState("");
  const request = useRef(0); // seule la dernière demande a le droit d'écrire l'état

  const openSeason = useCallback(
    async (s, lang) => {
      const id = ++request.current;
      setSeason(s);
      setData(null);
      setSeasonError("");
      try {
        let next = await getSeason(slug, s.saison, lang || s.lang);
        // Langue préférée, si la saison l'a.
        const wanted = pickLang(next.langs, getLibrary().settings.lang, next.lang);
        if (!lang && next.lang !== wanted) {
          next = await getSeason(slug, s.saison, wanted).catch(() => next);
        }
        if (id === request.current) setData(next);
      } catch (e) {
        if (id === request.current) setSeasonError(String(e.message || e));
      }
    },
    [slug],
  );

  useEffect(() => {
    const id = ++request.current;
    setAnime(null);
    setSeason(null);
    setData(null);
    setScan(null);
    setError("");
    setSeasonError("");
    getAnime(slug)
      .then((next) => {
        if (id !== request.current) return;
        setAnime(next);
        // On rouvre la dernière saison regardée, sinon la seule disponible.
        const last = history(getLibrary()).find((e) => e.slug === slug);
        const resumed = next.seasons.find((s) => s.saison === last?.saison);
        if (resumed) openSeason(resumed);
        else if (next.seasons.length === 1) openSeason(next.seasons[0]);
      })
      .catch((e) => id === request.current && setError(String(e.message || e)));
  }, [slug, openSeason]);

  const openScan = async (link) => {
    setScan({ link });
    // Une autre fiche ou un autre scan a pu être ouvert entre-temps.
    const done = (result) => setScan((now) => (now?.link === link ? { link, ...result } : now));
    try {
      done({ chapters: (await getScan(slug, link.saison, link.lang)).chapters });
    } catch (e) {
      done({ error: String(e.message || e) });
    }
  };

  if (error) return <div className="mx-auto max-w-4xl px-4 py-10 text-red-400">{error}</div>;
  if (!anime) return <div className="mx-auto max-w-4xl px-4 py-10 text-muted">Chargement…</div>;

  // Un film a un titre, trop long pour la grille des numéros.
  const titled = data?.episodes.some((ep) => !ep.label.startsWith("Épisode "));
  const saved = library.anime[slug];
  const langs = data?.langs.length ? data.langs : data ? [data.lang] : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <Link to="/" className="text-sm text-muted hover:text-text">← Catalogue</Link>
      {anime.cover && <img src={anime.cover} alt="" className="mt-4 aspect-video w-full rounded-2xl object-cover" />}
      <h1 className="mt-5 text-3xl font-black">{anime.title}</h1>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          aria-pressed={!!saved?.favorite}
          onClick={() => toggleFavorite(anime)}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${saved?.favorite ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
        >
          {saved?.favorite ? "★ Favori" : "☆ Ajouter aux favoris"}
        </button>
        <select
          aria-label="Ma liste"
          value={saved?.status || ""}
          onChange={(e) => setStatus(anime, e.target.value)}
          className="cursor-pointer rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold [color-scheme:dark] hover:border-primary"
        >
          <option value="">Pas dans ma liste</option>
          {Object.entries(STATUSES).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      {anime.synopsis && <p className="mt-4 leading-relaxed text-muted">{anime.synopsis}</p>}

      {anime.seasons.length > 0 && <h2 className="mt-8 text-lg font-bold">Saisons</h2>}
      {anime.seasons.length === 0 && anime.scans.length === 0 && <p className="mt-3 text-muted">Aucune saison disponible pour le moment.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {anime.seasons.map((s) => (
          <button
            key={s.path}
            onClick={() => openSeason(s)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${season?.path === s.path ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
          >
            {s.name}
          </button>
        ))}
      </div>

      {season && (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-lg font-bold">Épisodes — {season.name}</h2>
            {langs.map((lang) => (
              <button
                key={lang}
                onClick={() => {
                  // Ce choix devient la langue préférée.
                  setSetting("lang", lang);
                  if (lang !== data.lang) openSeason(season, lang);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${lang === data.lang ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>
          {seasonError ? (
            <p className="mt-3 text-red-400">{seasonError}</p>
          ) : !data ? (
            <p className="mt-3 text-muted">Chargement…</p>
          ) : data.episodes.length === 0 ? (
            <p className="mt-3 text-muted">Aucun épisode disponible.</p>
          ) : (
            <div className={`mt-3 grid gap-2 ${titled ? "sm:grid-cols-2" : "grid-cols-4 sm:grid-cols-6 md:grid-cols-8"}`}>
              {data.episodes.map((ep) => {
                const entry = library.episodes[episodeKey(slug, season.saison, ep.number)];
                return (
                  <Link
                    key={ep.number}
                    to={`/watch/${slug}/${season.saison}/${data.lang}/${ep.number}`}
                    className={`relative overflow-hidden rounded-lg border bg-surface px-2 py-2 text-center text-sm font-semibold hover:border-primary ${entry?.watched ? "border-primary/50 text-muted" : "border-border"}`}
                  >
                    {entry?.watched && "✓ "}{titled ? ep.label : ep.label.replace("Épisode", "EP")}
                    {!entry?.watched && entry?.duration > 0 && (
                      <span className="absolute bottom-0 left-0 h-1 bg-primary" style={{ width: `${(entry.time / entry.duration) * 100}%` }} />
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}

      {anime.scans.length > 0 && (
        <>
          <h2 className="mt-8 text-lg font-bold">Scans</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {anime.scans.map((s) => (
              <button
                key={s.path}
                onClick={() => openScan(s)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${scan?.link === s ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </>
      )}
      {scan && !scan.chapters && (
        <p className={`mt-3 ${scan.error ? "text-red-400" : "text-muted"}`}>{scan.error || "Chargement…"}</p>
      )}
      {scan?.chapters && (
        <ChapterPicker
          chapters={scan.chapters}
          entries={history(library, "chapters").filter((e) => e.slug === slug && e.saison === scan.link.saison)}
          onOpen={(n) => navigate(`/scan/${slug}/${scan.link.saison}/${scan.link.lang}/${n}`)}
        />
      )}
    </div>
  );
}

/** Choix du chapitre. `entries` : chapitres déjà ouverts, du plus récent au plus ancien. */
function ChapterPicker({ chapters, entries, onOpen }) {
  const [filter, setFilter] = useState("");
  const known = new Map(entries.map((e) => [e.ep, e]));
  const last = entries[0];
  const shown = chapters.filter((c) => c.pages > 0 && c.label.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onOpen(last?.ep || chapters.find((c) => c.pages > 0).number)}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-fg"
        >
          {last ? `Reprendre : ${last.label}, page ${last.page}` : "Commencer la lecture"}
        </button>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Chercher un chapitre…"
          className="rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary"
        />
      </div>
      <div className="mt-3 grid max-h-96 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
        {shown.map((c) => {
          const entry = known.get(c.number);
          return (
            <button
              key={c.number}
              onClick={() => onOpen(c.number)}
              className={`rounded-lg border bg-surface px-2 py-2 text-sm font-semibold hover:border-primary ${entry?.read ? "border-primary/50 text-muted" : entry ? "border-primary" : "border-border"}`}
            >
              {entry?.read && "✓ "}
              {c.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
