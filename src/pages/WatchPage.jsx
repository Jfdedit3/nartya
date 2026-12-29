import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { getSeason, resolveLien } from "@/api/proxy";

export default function WatchPage() {
  const { slug, saison, lang, ep } = useParams();
  const navigate = useNavigate();
  const [season, setSeason] = useState(null);
  const [player, setPlayer] = useState(0);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSeason(null);
    setUrl("");
    setPlayer(0);
    getSeason(slug, saison, lang).then(setSeason).catch((e) => setError(String(e.message || e)));
  }, [slug, saison, lang]);

  const episode = season?.episodes?.[Number(ep) - 1];
  const current = episode?.players?.[player];

  useEffect(() => {
    if (!season || !current?.id) return;
    resolveLien(season.epsJeton, current.id)
      .then((r) => setUrl(r.u || ""))
      .catch((e) => setError(String(e.message || e)));
  }, [season, current]);

  if (error) return <div className="mx-auto max-w-5xl px-4 py-10 text-red-400">{error}</div>;
  if (!season) return <div className="mx-auto max-w-5xl px-4 py-10 text-muted">Chargement…</div>;
  if (!episode) return <div className="mx-auto max-w-5xl px-4 py-10">Épisode introuvable.</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link to={`/anime/${slug}`} className="text-sm text-muted hover:text-fg">← Fiche</Link>
        <span className="text-sm text-muted">{saison} · {lang.toUpperCase()} · Épisode {ep}</span>
        <span className="ml-auto flex gap-2">
          <button disabled={Number(ep) <= 1} onClick={() => navigate(`/watch/${slug}/${saison}/${lang}/${Number(ep) - 1}`)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">← Préc.</button>
          <button disabled={Number(ep) >= season.episodes.length} onClick={() => navigate(`/watch/${slug}/${saison}/${lang}/${Number(ep) + 1}`)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">Suiv. →</button>
        </span>
      </div>

      <div className="mt-4 aspect-video w-full overflow-hidden rounded-2xl bg-black">
        {url ? (
          <iframe key={url} src={url} className="h-full w-full" allowFullScreen title="Lecteur" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted">Résolution du lien…</div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {episode.players.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setPlayer(i)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${i === player ? "bg-primary text-white" : "border border-border bg-surface hover:border-primary"}`}
          >
            {p.player} {p.host ? `(${p.host})` : ""}
          </button>
        ))}
      </div>
    </div>
  );
}