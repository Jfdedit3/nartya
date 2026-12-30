import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getAnime, getSeason } from "@/api/proxy";
import { STATUSES, episodeKey, getLibrary, history, setStatus, toggleFavorite, useLibrary } from "@/lib/library";

export default function AnimePage() {
  const { slug } = useParams();
  const library = useLibrary();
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
        const wanted = getLibrary().settings.lang;
        if (!lang && next.lang !== wanted && next.langs.includes(wanted)) {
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
    setError("");
    setSeasonError("");
    getAnime(slug)
      .then((next) => {
        if (id !== request.current) return;
        setAnime(next);
        // On rouvre la dernière saison regardée, sinon la seule disponible.
        const last = history(getLibrary()).find((e) => e.slug === slug);
        const resumed = next.seasons.find((s) => s.saison === last?.saison);
        if (resumed) openSeason(resumed, last.lang);
        else if (next.seasons.length === 1) openSeason(next.seasons[0]);
      })
      .catch((e) => id === request.current && setError(String(e.message || e)));
  }, [slug, openSeason]);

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

      <h2 className="mt-8 text-lg font-bold">Saisons</h2>
      {anime.seasons.length === 0 && <p className="mt-3 text-muted">Aucune saison disponible pour le moment.</p>}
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
                onClick={() => lang !== data.lang && openSeason(season, lang)}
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
    </div>
  );
}
