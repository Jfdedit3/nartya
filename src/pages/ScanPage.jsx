import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAnime, getScan } from "@/api/proxy";
import { episodeKey, getLibrary, savePage, setSetting, useLibrary } from "@/lib/library";

const button = "rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-40";

export default function ScanPage() {
  const { slug, saison, lang, number } = useParams();
  const navigate = useNavigate();
  const { settings } = useLibrary();
  const [anime, setAnime] = useState(null);
  const [scan, setScan] = useState(null);
  const [error, setError] = useState("");

  // Titre et affiche servent à l'historique ; sans eux, la lecture marche quand même.
  useEffect(() => {
    let stale = false;
    setAnime(null);
    getAnime(slug)
      .then((data) => !stale && setAnime(data))
      .catch(() => !stale && setAnime({ slug, title: slug.replace(/-/g, " "), cover: "", scans: [] }));
    return () => {
      stale = true;
    };
  }, [slug]);

  useEffect(() => {
    let stale = false;
    setScan(null);
    setError("");
    getScan(slug, saison, lang)
      .then((data) => !stale && setScan(data))
      .catch((e) => !stale && setError(String(e.message || e)));
    return () => {
      stale = true;
    };
  }, [slug, saison, lang]);

  const chapter = scan?.chapters[Number(number) - 1];
  const season = anime?.scans.find((s) => s.saison === saison)?.name || "Scans";
  const context = useMemo(
    () => anime && chapter?.pages > 0 && { anime, saison, season, lang, chapter },
    [anime, saison, season, lang, chapter],
  );
  const onPage = useCallback((page) => context && savePage(context, page), [context]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Link to={`/anime/${slug}`} className="text-sm text-muted hover:text-text">← Fiche</Link>
        <p className="mt-4 text-red-400">{error}</p>
      </div>
    );
  }
  if (!scan || !anime) return <div className="mx-auto max-w-4xl px-4 py-10 text-muted">Chargement…</div>;
  if (!chapter) return <div className="mx-auto max-w-4xl px-4 py-10">Chapitre introuvable.</div>;

  // Les chapitres absents du site sont sautés.
  const previous = scan.chapters.slice(0, chapter.number - 1).findLast((c) => c.pages > 0);
  const next = scan.chapters.slice(chapter.number).find((c) => c.pages > 0);
  const goTo = (n, l = lang) => navigate(`/scan/${slug}/${saison}/${l}/${n}`, { replace: true });
  const reader = {
    pages: Array.from({ length: chapter.pages }, (_, i) => `${scan.base}${chapter.number}/${i + 1}.jpg`),
    startPage: startPage(slug, saison, chapter),
    onPage,
    onPrevious: previous && (() => goTo(previous.number)),
    onNext: next && (() => goTo(next.number)),
  };
  const Reader = settings.scanMode === "page" ? PageReader : ScrollReader;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-8 md:px-8">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 bg-bg/95 px-4 py-3">
        <Link to={`/anime/${slug}`} className="text-sm text-muted hover:text-text">← Fiche</Link>
        <h1 className="mr-auto truncate font-black">{anime.title}</h1>
        {scan.langs.length > 1 &&
          scan.langs.map((l) => (
            <button key={l} onClick={() => l !== lang && goTo(number, l)} className={`${button} ${l === lang ? "border-primary text-primary" : ""}`}>
              {l.toUpperCase()}
            </button>
          ))}
        <button disabled={!previous} onClick={reader.onPrevious} className={button}>← Préc.</button>
        <select
          aria-label="Chapitre"
          value={chapter.number}
          onChange={(e) => goTo(e.target.value)}
          className="max-w-44 cursor-pointer rounded-lg border border-border bg-surface px-2 py-1.5 text-sm font-semibold [color-scheme:dark]"
        >
          {scan.chapters
            .filter((c) => c.pages > 0 || c === chapter)
            .map((c) => (
              <option key={c.number} value={c.number}>{c.label}</option>
            ))}
        </select>
        <button disabled={!next} onClick={reader.onNext} className={button}>Suiv. →</button>
        <button onClick={() => setSetting("scanMode", settings.scanMode === "page" ? "scroll" : "page")} className={button}>
          {settings.scanMode === "page" ? "Lire en défilant" : "Lire page par page"}
        </button>
      </div>
      {chapter.pages > 0 ? (
        <Reader key={`${saison}/${lang}/${chapter.number}`} {...reader} />
      ) : (
        <p className="py-10 text-center text-muted">Ce chapitre n'est pas encore sur le site.</p>
      )}
    </div>
  );
}

/** Page où reprendre ; un chapitre déjà lu jusqu'au bout recommence. */
function startPage(slug, saison, chapter) {
  const page = getLibrary().chapters[episodeKey(slug, saison, chapter.number)]?.page || 1;
  return page < chapter.pages ? page : 1;
}

/** Une page de scan ; une place lui est réservée tant qu'elle n'est pas chargée. */
function Page({ src, alt, className = "", ...rest }) {
  const [state, setState] = useState("loading");
  if (state === "error") {
    return <div {...rest} className="flex aspect-[2/3] w-full min-w-64 items-center justify-center bg-surface text-sm text-muted">{alt} illisible</div>;
  }
  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      onLoad={() => setState("ready")}
      onError={() => setState("error")}
      className={`${className} ${state === "loading" ? "aspect-[2/3] bg-surface" : ""}`}
    />
  );
}

function ScrollReader({ pages, startPage: start, onPage, onNext }) {
  const list = useRef(null);
  const end = useRef(null);
  const [first] = useState(start); // la position enregistrée change ensuite à chaque page

  useEffect(() => {
    if (first > 1) list.current.children[first - 1].scrollIntoView();
    else list.current.closest("main")?.scrollTo(0, 0);
  }, [first]);

  useEffect(() => {
    // La page courante est celle qui passe au milieu de l'écran.
    const middle = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && onPage(Number(e.target.dataset.page))),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const el of list.current.children) middle.observe(el);
    const bottom = new IntersectionObserver(([e]) => e.isIntersecting && onPage(pages.length));
    bottom.observe(end.current);
    return () => {
      middle.disconnect();
      bottom.disconnect();
    };
  }, [onPage, pages.length]);

  return (
    <>
      <div ref={list} className="mx-auto max-w-3xl">
        {pages.map((src, i) => (
          <div key={src} data-page={i + 1} className="scroll-mt-16">
            <Page src={src} alt={`Page ${i + 1}`} loading="lazy" className="block w-full" />
          </div>
        ))}
      </div>
      <div ref={end} className="py-8 text-center">
        {onNext ? (
          <button onClick={onNext} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-primary-fg">Chapitre suivant</button>
        ) : (
          <p className="text-muted">C'était le dernier chapitre disponible.</p>
        )}
      </div>
    </>
  );
}

function PageReader({ pages, startPage: start, onPage, onPrevious, onNext }) {
  const [page, setPage] = useState(start);

  useEffect(() => onPage(page), [page, onPage]);

  // La page suivante est prête avant qu'on la demande.
  useEffect(() => {
    if (page < pages.length) new Image().src = pages[page];
  });

  const forward = () => (page < pages.length ? setPage(page + 1) : onNext?.());
  const back = () => (page > 1 ? setPage(page - 1) : onPrevious?.());

  useEffect(() => {
    const onKey = (e) => {
      if (["SELECT", "INPUT"].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight") forward();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <Page key={page} src={pages[page - 1]} alt={`Page ${page}`} className="h-[calc(100vh-8rem)] w-auto max-w-full object-contain" />
        <button aria-label="Page précédente" onClick={back} className="absolute inset-y-0 left-0 w-1/2 cursor-pointer" />
        <button aria-label="Page suivante" onClick={forward} className="absolute inset-y-0 right-0 w-1/2 cursor-pointer" />
      </div>
      <p className="mt-2 text-sm text-muted">{page} / {pages.length} · flèches du clavier ou clic pour tourner</p>
    </div>
  );
}
