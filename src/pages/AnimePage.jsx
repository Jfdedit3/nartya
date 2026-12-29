import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAnime, getSeason } from "@/api/proxy";

export default function AnimePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [anime, setAnime] = useState(null);
  const [season, setSeason] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setAnime(null);
    setSeason(null);
    setEpisodes([]);
    getAnime(slug).then(setAnime).catch((e) => setError(String(e.message || e)));
  }, [slug]);

  const openSeason = async (s) => {
    setSeason(s);
    setEpisodes([]);
    try {
      const data = await getSeason(slug, s.saison, s.lang);
      setEpisodes(data.episodes);
    } catch (e) {
      setError(String(e.message || e));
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
          {episodes.length === 0 ? (
            <p className="mt-3 text-muted">Chargement…</p>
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