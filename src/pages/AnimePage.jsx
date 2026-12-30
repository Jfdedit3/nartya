import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAnime, getSeason } from "@/api/proxy";

export default function AnimePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [anime, setAnime] = useState(null);
  const [season, setSeason] = useState(null);
  const [episodes, setEpisodes] = useState(null); // null : en cours de chargement
  const [error, setError] = useState("");
  const [seasonError, setSeasonError] = useState("");
  const request = useRef(0); // seule la dernière demande a le droit d'écrire l'état

  useEffect(() => {
    const id = ++request.current;
    setAnime(null);
    setSeason(null);
    setEpisodes(null);
    setError("");
    setSeasonError("");
    getAnime(slug)
      .then((data) => id === request.current && setAnime(data))
      .catch((e) => id === request.current && setError(String(e.message || e)));
  }, [slug]);

  const openSeason = async (s) => {
    const id = ++request.current;
    setSeason(s);
    setEpisodes(null);
    setSeasonError("");
    try {
      const data = await getSeason(slug, s.saison, s.lang);
      if (id === request.current) setEpisodes(data.episodes);
    } catch (e) {
      if (id === request.current) setSeasonError(String(e.message || e));
    }
  };

  if (error) return <div className="mx-auto max-w-4xl px-4 py-10 text-red-400">{error}</div>;
  if (!anime) return <div className="mx-auto max-w-4xl px-4 py-10 text-muted">Chargement…</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <Link to="/" className="text-sm text-muted hover:text-fg">← Catalogue</Link>
      {anime.cover && <img src={anime.cover} alt="" className="mt-4 aspect-video w-full rounded-2xl object-cover" />}
      <h1 className="mt-5 text-3xl font-black">{anime.title}</h1>
      {anime.synopsis && <p className="mt-3 leading-relaxed text-muted">{anime.synopsis}</p>}

      <h2 className="mt-8 text-lg font-bold">Saisons</h2>
      {anime.seasons.length === 0 && <p className="mt-3 text-muted">Aucune saison disponible pour le moment.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {anime.seasons.map((s) => (
          <button
            key={s.path}
            onClick={() => openSeason(s)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${season?.path === s.path ? "bg-primary text-white" : "border border-border bg-surface hover:border-primary"}`}
          >
            {s.name} · {s.lang.toUpperCase()}
          </button>
        ))}
      </div>

      {season && (
        <>
          <h2 className="mt-8 text-lg font-bold">Épisodes — {season.name} ({season.lang.toUpperCase()})</h2>
          {seasonError ? (
            <p className="mt-3 text-red-400">{seasonError}</p>
          ) : !episodes ? (
            <p className="mt-3 text-muted">Chargement…</p>
          ) : episodes.length === 0 ? (
            <p className="mt-3 text-muted">Aucun épisode disponible.</p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {episodes.map((ep) => (
                <button
                  key={ep.number}
                  onClick={() => navigate(`/watch/${slug}/${season.saison}/${season.lang}/${ep.number}`)}
                  className="rounded-lg border border-border bg-surface py-2 text-sm font-semibold hover:border-primary"
                >
                  EP {ep.number}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}