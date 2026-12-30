// Données personnelles (favoris, listes, reprise, statistiques), gardées sur cet ordinateur.
import { useSyncExternalStore } from "react";

const KEY = "nartya:library";
export const WATCHED_RATIO = 0.9; // au-delà, l'épisode est vu
const REAL_RATIO = 0.6; // part réellement regardée pour compter dans les succès

export const STATUSES = { todo: "À voir", doing: "En cours", done: "Terminé" };

const empty = () => ({
  version: 1,
  anime: {}, // slug -> { title, cover, favorite, status, at }
  episodes: {}, // slug/saison/épisode -> { lang, season, label, time, duration, played, counted, watched, at }
  chapters: {}, // slug/scan/chapitre -> { lang, season, label, page, pages, read, at }
  stats: { seconds: 0, nights: 0, days: {}, seasons: {} },
  settings: { autoNext: true, lang: "vostfr", volume: 1, speed: 1, scanMode: "scroll", vfOnly: false, autoSkip: true },
});

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const objects = (v) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, e]) => isObject(e))) : {});

/** Complète une sauvegarde partielle ; null si ce n'en est pas une. */
export function normalize(raw) {
  if (!isObject(raw) || raw.version !== 1) return null;
  const base = empty();
  const stats = isObject(raw.stats) ? raw.stats : {};
  return {
    version: 1,
    anime: objects(raw.anime),
    episodes: objects(raw.episodes),
    chapters: objects(raw.chapters),
    stats: {
      seconds: Number(stats.seconds) || 0,
      nights: Number(stats.nights) || 0,
      days: isObject(stats.days) ? stats.days : {},
      seasons: isObject(stats.seasons) ? stats.seasons : {},
    },
    settings: { ...base.settings, ...(isObject(raw.settings) ? raw.settings : {}) },
  };
}

function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY))) || empty();
  } catch {
    return empty();
  }
}

let state = load();
const listeners = new Set();

function update(change) {
  state = change(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Stockage plein ou refusé : la session continue en mémoire.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getLibrary = () => state;
export const useLibrary = () => useSyncExternalStore(subscribe, getLibrary);

export const episodeKey = (slug, saison, ep) => `${slug}/${saison}/${Number(ep)}`;

const patchAnime = (s, { slug, title, cover }, patch) => ({
  ...s,
  anime: { ...s.anime, [slug]: { ...s.anime[slug], title, cover, at: Date.now(), ...patch } },
});

export const toggleFavorite = (anime) =>
  update((s) => patchAnime(s, anime, { favorite: !s.anime[anime.slug]?.favorite }));

export const setStatus = (anime, status) => update((s) => patchAnime(s, anime, { status: status || undefined }));

export const setSetting = (name, value) =>
  update((s) => ({ ...s, settings: { ...s.settings, [name]: value } }));

/** Langue à ouvrir : celle voulue (« vf » accepte vf1, vf2…), sinon celle déjà chargée. */
export const pickLang = (langs, wanted, current) =>
  langs.find((l) => l === wanted) || langs.find((l) => l.replace(/\d+$/, "") === wanted) || current;

function patchEpisode(s, { anime, saison, season, lang, ep, label, total }, patch) {
  const key = episodeKey(anime.slug, saison, ep);
  const episodes = { ...s.episodes, [key]: { ...s.episodes[key], lang, season, label, at: Date.now(), ...patch } };
  // Commencer un anime le range dans « En cours », sans toucher à un choix déjà fait.
  const status = s.anime[anime.slug]?.status;
  let next = patchAnime({ ...s, episodes }, anime, { status: !status || status === "todo" ? "doing" : status });

  const seasonKey = `${anime.slug}/${saison}`;
  if (total && !s.stats.seasons[seasonKey]) {
    const complete = Array.from({ length: total }, (_, i) => episodes[episodeKey(anime.slug, saison, i + 1)]).every(
      (e) => e?.watched,
    );
    if (complete) next = { ...next, stats: { ...next.stats, seasons: { ...next.stats.seasons, [seasonKey]: true } } };
  }
  return next;
}

export const openEpisode = (context) => update((s) => patchEpisode(s, context, {}));

export const setWatched = (context, watched) =>
  update((s) => patchEpisode(s, context, watched ? { watched: true } : { watched: false, time: 0 }));

const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** `played` : secondes réellement regardées depuis le dernier appel. */
export function saveProgress(context, { time, duration, played }, now = new Date()) {
  if (!(duration > 0)) return;
  update((s) => {
    const old = s.episodes[episodeKey(context.anime.slug, context.saison, context.ep)] || {};
    const total = (old.played || 0) + played;
    const counted = old.counted || (time >= duration * WATCHED_RATIO && total >= duration * REAL_RATIO);
    const next = patchEpisode(s, context, {
      time,
      duration,
      played: total,
      counted,
      watched: old.watched || time >= duration * WATCHED_RATIO,
    });
    const stats = { ...next.stats, seconds: next.stats.seconds + played };
    if (counted && !old.counted) {
      const day = dayKey(now);
      stats.days = { ...stats.days, [day]: (stats.days[day] || 0) + 1 };
      if (now.getHours() < 5) stats.nights += 1;
    }
    return { ...next, stats };
  });
}

/** Page atteinte ; le chapitre est lu à la dernière, et le reste ensuite. */
export function savePage({ anime, saison, season, lang, chapter }, page) {
  update((s) => {
    const key = episodeKey(anime.slug, saison, chapter.number);
    const read = s.chapters[key]?.read || page >= chapter.pages;
    const entry = { lang, season, label: chapter.label, page, pages: chapter.pages, read, at: Date.now() };
    const status = s.anime[anime.slug]?.status;
    return patchAnime({ ...s, chapters: { ...s.chapters, [key]: entry } }, anime, {
      status: !status || status === "todo" ? "doing" : status,
    });
  });
}

/** Où reprendre : 0 si l'épisode est fini ou à peine commencé. */
export function resumeAt(entry) {
  if (!entry?.time || entry.time < 10) return 0;
  return entry.time >= entry.duration * WATCHED_RATIO ? 0 : entry.time;
}

/** « Épisode 3 », ou le titre d'un film. */
export const episodeLabel = (entry) => entry.label || `Épisode ${entry.ep}`;

/** Historique, du plus récent au plus ancien. */
export function history(library, kind = "episodes") {
  const route = kind === "chapters" ? "scan" : "watch";
  return Object.entries(library[kind])
    .map(([key, entry]) => {
      const [slug, saison, ep] = key.split("/");
      const to = `/${route}/${slug}/${saison}/${entry.lang}/${ep}`;
      return { key, kind, slug, saison, ep: Number(ep), to, ...library.anime[slug], ...entry };
    })
    .sort((a, b) => b.at - a.at);
}

/** Avancement de 0 à 1. */
export function progressOf(e) {
  if (e.watched || e.read) return 1;
  if (e.kind === "chapters") return e.page / e.pages;
  return e.duration ? e.time / e.duration : 0;
}

/** Dernier épisode (ou chapitre) ouvert de chaque anime non terminé. */
export function continueWatching(library, kind) {
  const seen = new Set();
  return history(library, kind).filter((e) => {
    if (seen.has(e.slug)) return false;
    seen.add(e.slug);
    return library.anime[e.slug]?.status !== "done";
  });
}

export function removeEntry({ kind, key }) {
  update((s) => {
    const entries = { ...s[kind] };
    delete entries[key];
    return { ...s, [kind]: entries };
  });
}

export const clearHistory = () => update((s) => ({ ...s, episodes: {}, chapters: {} }));

export const exportLibrary = () => JSON.stringify(state, null, 2);

/** Remplace tout ; false si le texte n'est pas une sauvegarde. */
export function importLibrary(text) {
  let next = null;
  try {
    next = normalize(JSON.parse(text));
  } catch {
    // Fichier illisible : traité comme une sauvegarde invalide.
  }
  if (!next) return false;
  update(() => next);
  return true;
}
