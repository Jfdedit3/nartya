// API locale : tout passe par le proxy Node (proxy/server.cjs) vers anime-sama.tv.
const BASE = import.meta.env.VITE_PROXY_URL || "http://127.0.0.1:8787";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`Proxy local ${res.status} (${path})`);
  return res.json();
}

export const getCatalogue = (q = "", page = 1, limit = 60) =>
  get(`/api/catalogue?q=${encodeURIComponent(q)}&page=${page}&limit=${limit}`);

export const getAnime = (slug) => get(`/api/anime/${encodeURIComponent(slug)}/`);

export const getSeason = (slug, saison, lang) =>
  get(`/api/anime/${encodeURIComponent(slug)}/${saison}/${lang}/`);

export const resolveLien = (jeton, id) =>
  get(`/api/lien?j=${encodeURIComponent(jeton)}&l=${encodeURIComponent(id)}`);