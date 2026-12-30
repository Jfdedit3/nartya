import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { getFlux, getSeason, resolveLien } from "@/api/proxy";
import VideoPlayer from "@/components/VideoPlayer";

// Seules les adresses web sont chargées dans l'iframe.
const webUrl = (u) => (/^(https?:)?\/\//i.test(u || "") ? u : "");

export default function WatchPage() {
  const { slug, saison, lang, ep } = useParams();
  const navigate = useNavigate();
  const [season, setSeason] = useState(null);
  const [player, setPlayer] = useState(0);
  const [url, setUrl] = useState("");
  const [flux, setFlux] = useState(undefined); // undefined : en recherche, null : aucun flux lisible
  const [original, setOriginal] = useState(false); // lecteur du site choisi à la main
  const [error, setError] = useState("");
  const [playerError, setPlayerError] = useState("");

  useEffect(() => {
    let stale = false;
    setSeason(null);
    setPlayer(0);
    setError("");
    getSeason(slug, saison, lang)
      .then((data) => !stale && setSeason(data))
      .catch((e) => !stale && setError(String(e.message || e)));
    return () => {
      stale = true;
    };
  }, [slug, saison, lang]);

  const episode = season?.episodes?.[Number(ep) - 1];
  // Le lecteur choisi peut manquer sur l'épisode suivant : on retombe alors sur le premier.
  const active = episode?.players?.[player] ? player : 0;
  const current = episode?.players?.[active];

  useEffect(() => {
    setUrl("");
    setPlayerError("");
    if (!season || !episode) return;
    const show = (u) => (webUrl(u) ? setUrl(u) : setPlayerError("Lien indisponible, essaie un autre lecteur."));
    if (!current) return setPlayerError("Aucun lecteur pour cet épisode.");
    if (!current.id) return show(current.url);

    let stale = false;
    resolveLien(season.epsJeton, current.id)
      .then((r) => !stale && show(r?.u))
      .catch((e) => !stale && setPlayerError(String(e.message || e)));
    return () => {
      stale = true;
    };
  }, [season, episode, current]);

  useEffect(() => {
    setFlux(undefined);
    if (!url) return;
    let stale = false;
    getFlux(url.startsWith("//") ? `https:${url}` : url)
      .then((f) => !stale && setFlux(f))
      .catch(() => !stale && setFlux(null));
    return () => {
      stale = true;
    };
  }, [url]);

  const goTo = (n) => navigate(`/watch/${slug}/${saison}/${lang}/${n}`);

  if (error) return <div className="mx-auto max-w-5xl px-4 py-10 text-red-400">{error}</div>;
  if (!season) return <div className="mx-auto max-w-5xl px-4 py-10 text-muted">Chargement…</div>;
  if (!episode) return <div className="mx-auto max-w-5xl px-4 py-10">Épisode introuvable.</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link to={`/anime/${slug}`} className="text-sm text-muted hover:text-fg">← Fiche</Link>
        <span className="text-sm text-muted">{saison} · {lang.toUpperCase()} · Épisode {ep}</span>
        <span className="ml-auto flex gap-2">
          <button disabled={Number(ep) <= 1} onClick={() => goTo(Number(ep) - 1)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">← Préc.</button>
          <button disabled={Number(ep) >= season.episodes.length} onClick={() => goTo(Number(ep) + 1)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">Suiv. →</button>
        </span>
      </div>

      <div className="mt-4 aspect-video w-full overflow-hidden rounded-2xl bg-black">
        {url && flux && !original ? (
          <VideoPlayer
            key={flux.url}
            src={flux.url}
            hls={flux.hls}
            onError={() => setFlux(null)}
            onNext={Number(ep) < season.episodes.length ? () => goTo(Number(ep) + 1) : undefined}
          />
        ) : url && (original || flux === null) ? (
          <iframe key={url} src={url} className="h-full w-full" allowFullScreen title="Lecteur" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted">{playerError || "Résolution du lien…"}</div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {episode.players.map((p, i) => (
          <button
            key={p.index}
            onClick={() => setPlayer(i)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${i === active ? "bg-primary text-white" : "border border-border bg-surface hover:border-primary"}`}
          >
            {p.player} {p.host ? `(${p.host})` : ""}
          </button>
        ))}
        {flux && (
          <button
            onClick={() => setOriginal(!original)}
            className="ml-auto rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-primary"
          >
            {original ? "Lecteur Nartya" : "Lecteur d'origine"}
          </button>
        )}
      </div>
    </div>
  );
}