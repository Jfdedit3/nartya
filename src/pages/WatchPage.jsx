import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { getAnime, getFlux, getSeason, resolveLien } from "@/api/proxy";
import VideoPlayer from "@/components/VideoPlayer";
import { findSegments } from "@/lib/skip";
import { episodeKey, openEpisode, resumeAt, saveProgress, setSetting, setWatched, useLibrary } from "@/lib/library";

// Seules les adresses web sont chargées dans l'iframe.
const webUrl = (u) => (/^(https?:)?\/\//i.test(u || "") ? u : "");

export default function WatchPage() {
  const { slug, saison, lang, ep } = useParams();
  const navigate = useNavigate();
  const library = useLibrary();
  const screen = useRef(null);
  const [anime, setAnime] = useState(null);
  const [season, setSeason] = useState(null);
  const [player, setPlayer] = useState(0);
  // Chaque résultat garde la demande qu'il concerne : celui de l'épisode précédent n'est jamais affiché.
  const [link, setLink] = useState({ target: "", url: "" });
  const [found, setFound] = useState({ url: "", flux: null });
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

  // Titre, affiche et nom de saison : l'historique en a besoin. Sans eux, la lecture marche quand même.
  useEffect(() => {
    let stale = false;
    setAnime(null);
    getAnime(slug)
      .then((data) => !stale && setAnime(data))
      .catch(() => !stale && setAnime({ slug, title: slug.replace(/-/g, " "), cover: "", seasons: [] }));
    return () => {
      stale = true;
    };
  }, [slug]);

  const seasonName = anime?.seasons.find((s) => s.saison === saison)?.name || saison;
  const total = season?.episodes.length;
  const label = season?.episodes[Number(ep) - 1]?.label;
  const context = useMemo(
    () => anime && total >= Number(ep) && { anime, saison, season: seasonName, lang, ep: Number(ep), label, total },
    [anime, saison, seasonName, lang, ep, label, total],
  );
  const entry = library.episodes[episodeKey(slug, saison, ep)];

  useEffect(() => {
    if (context) openEpisode(context);
  }, [context]);

  const onProgress = useCallback((progress) => context && saveProgress(context, progress), [context]);

  const getSegments = useCallback(
    (duration) => findSegments({ anime, saison, episodes: season.episodes, ep: Number(ep), duration }, getSeason),
    [anime, saison, season, ep],
  );

  const episode = season?.episodes?.[Number(ep) - 1];
  // Le lecteur choisi peut manquer sur l'épisode suivant : on retombe alors sur le premier.
  const active = episode?.players?.[player] ? player : 0;
  const current = episode?.players?.[active];
  const target = `${slug}/${saison}/${lang}/${ep}/${active}`;
  const url = link.target === target ? link.url : "";
  const flux = found.url === url ? found.flux : undefined; // undefined : en recherche, null : aucun flux lisible

  useEffect(() => {
    setPlayerError("");
    if (!season || !episode) return;
    const show = (u) => (webUrl(u) ? setLink({ target, url: u }) : setPlayerError("Lien indisponible, essaie un autre lecteur."));
    if (!current) return setPlayerError("Aucun lecteur pour cet épisode.");
    if (!current.id) return show(current.url);

    let stale = false;
    resolveLien(season.epsJeton, current.id)
      .then((r) => !stale && show(r?.u))
      .catch((e) => !stale && setPlayerError(String(e.message || e)));
    return () => {
      stale = true;
    };
  }, [season, episode, current, target]);

  useEffect(() => {
    if (!url) return;
    let stale = false;
    getFlux(url.startsWith("//") ? `https:${url}` : url)
      .then((f) => !stale && setFound({ url, flux: f }))
      .catch(() => !stale && setFound({ url, flux: null }));
    return () => {
      stale = true;
    };
  }, [url]);

  const goTo = (n, l = lang) => navigate(`/watch/${slug}/${saison}/${l}/${n}`, { replace: true });
  const next = Number(ep) < total ? () => goTo(Number(ep) + 1) : undefined;

  if (error) return <div className="mx-auto max-w-5xl px-4 py-10 text-red-400">{error}</div>;
  if (!season) return <div className="mx-auto max-w-5xl px-4 py-10 text-muted">Chargement…</div>;
  if (!episode) return <div className="mx-auto max-w-5xl px-4 py-10">Épisode introuvable.</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link to={`/anime/${slug}`} className="text-sm text-muted hover:text-text">← Fiche</Link>
        <span className="text-sm text-muted">{seasonName} · {label}</span>
        {season.langs.length > 1 &&
          season.langs.map((l) => (
            <button
              key={l}
              onClick={() => {
                // Ce choix devient la langue préférée.
                setSetting("lang", l);
                if (l !== lang) goTo(ep, l);
              }}
              className={`rounded px-2 py-1 text-xs font-bold ${l === lang ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        <span className="ml-auto flex gap-2">
          <button disabled={Number(ep) <= 1} onClick={() => goTo(Number(ep) - 1)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">← Préc.</button>
          <button disabled={Number(ep) >= season.episodes.length} onClick={() => goTo(Number(ep) + 1)} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm disabled:opacity-40">Suiv. →</button>
        </span>
      </div>

      <h1 className="mt-3 text-2xl font-black">{anime?.title}</h1>

      <div ref={screen} className="mt-4 aspect-video w-full overflow-hidden rounded-2xl bg-black">
        {context && url && flux && !original ? (
          <VideoPlayer
            key={flux.url}
            src={flux.url}
            hls={flux.hls}
            onError={() => setFound({ url, flux: null })}
            screen={screen}
            startAt={resumeAt(entry)}
            onProgress={onProgress}
            getSegments={getSegments}
            onNext={next}
            onEnded={library.settings.autoNext ? next : undefined}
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
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${i === active ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
          >
            {p.player} {p.host ? `(${p.host})` : ""}
          </button>
        ))}
        <button
          disabled={!context}
          onClick={() => setWatched(context, !entry?.watched)}
          className="ml-auto rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-primary"
        >
          {entry?.watched ? "✓ Vu" : "Marquer comme vu"}
        </button>
        {flux && (
          <button
            onClick={() => setOriginal(!original)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold hover:border-primary"
          >
            {original ? "Lecteur Nartya" : "Lecteur d'origine"}
          </button>
        )}
      </div>
    </div>
  );
}