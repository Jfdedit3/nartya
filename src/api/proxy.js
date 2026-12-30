// Dans l'app de bureau, le proxy Rust (src-tauri/src/proxy.rs) tourne avec l'app.
// Dans un navigateur, tout passe par le proxy Node (proxy/server.cjs), lancé à part.
import { invoke, isTauri } from "@tauri-apps/api/core";

export const embeddedProxy = isTauri();
const BASE = import.meta.env.VITE_PROXY_URL || "http://127.0.0.1:8787";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`Proxy local ${res.status} (${path})`);
  return res.json();
}

export const getCatalogue = (q = "", page = 1, kind = "", vf = false) =>
  embeddedProxy
    ? invoke("catalogue", { q, page, kind, vf })
    : get(`/api/catalogue?q=${encodeURIComponent(q)}&page=${page}&kind=${kind}&vf=${vf}`);

export const getAnime = (slug) =>
  embeddedProxy ? invoke("anime", { slug }) : get(`/api/anime/${encodeURIComponent(slug)}/`);

export const getSeason = (slug, saison, lang) =>
  embeddedProxy
    ? invoke("season", { slug, saison, lang })
    : get(`/api/anime/${encodeURIComponent(slug)}/${saison}/${lang}/`);

export const resolveLien = (jeton, id) =>
  embeddedProxy
    ? invoke("lien", { jeton, id })
    : get(`/api/lien?j=${encodeURIComponent(jeton)}&l=${encodeURIComponent(id)}`);

/** Flux vidéo `{ url, hls }`, ou null : le lecteur d'origine s'affiche. Seulement dans l'app. */
export const getFlux = (url) => (embeddedProxy ? invoke("flux", { url }) : Promise.resolve(null));

/** `[{ name, releases: [{ slug, title, cover, lang, info, time, state }] }]`, de lundi à dimanche. */
export const getPlanning = () => (embeddedProxy ? invoke("planning") : get("/api/planning"));

/** `{ base, langs, chapters: [{ number, label, pages }] }` ; une page est à `${base}${chapitre}/${page}.jpg`. */
export const getScan = (slug, saison, lang) =>
  embeddedProxy ? invoke("scan", { slug, saison, lang }) : get(`/api/scan/${encodeURIComponent(slug)}/${saison}/${lang}/`);
