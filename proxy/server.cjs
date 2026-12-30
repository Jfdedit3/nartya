// Proxy local anime-sama.tv -> JSON
// Usage : node proxy/server.cjs   (port PROXY_PORT, defaut 8787)
const http = require("node:http");

const PORT = Number(process.env.PROXY_PORT || 8787);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const BASE = "https://anime-sama.tv";

async function fetchHtml(path) {
  const res = await fetch(BASE + path, {
    redirect: "follow",
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "fr-FR,fr;q=0.9" },
  });
  if (!res.ok) throw new Error(`anime-sama ${path} -> ${res.status}`);
  return res.text();
}

const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
const unesc = (s) => decode(s).trim();
const strip = (s) => unesc(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function parseCatalogue(html, page) {
  const items = [];
  const seen = new Set();
  const re = /<div[^>]*class="[^"]*as-carte[^"]*"[^>]*data-url="\/catalogue\/([a-z0-9._-]+)\/"[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[1];
    if (seen.has(slug) || slug === "catalogue") continue;
    seen.add(slug);
    const tag = m[0];
    const nom = unesc((tag.match(/data-nom="([^"]*)"/i) || [])[1] || slug.replace(/-/g, " "));
    const cover = (tag.match(/data-img="([^"]+)"/i) || [])[1] || "";
    // la carte suivante porte l'image thumb ; on garde data-img (originale) si dispo
    const end = Math.min(html.length, m.index + 1200);
    const thumb = (html.slice(m.index, end).match(/<img[^>]*src="(https:\/\/cdn\.jsdelivr\.net\/[^"]*\/contenu\/[^"]+)"/i) || [])[1] || cover;
    items.push({ slug, title: nom, cover: thumb || cover });
  }
  // Dernière page d'après les liens de pagination du site.
  const pages = Math.max(page, ...[...html.matchAll(/href="[^"]*[?&;]page=(\d+)/g)].map((p) => Number(p[1])));
  return { page, pages, items };
}

// Scripts actifs de la page. Le site garde en commentaire un modèle « Saison 2 à 10, Film »
// et parfois des sections entières : les lire donnerait des saisons qui n'existent pas.
const activeScripts = (html) =>
  [...html.matchAll(/<!--[\s\S]*?-->|<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => (m[1] || "").replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?(?:-->|$)|(?<=^|\n)[ \t]*\/\/[^\n]*/g, ""))
    .join("\n");

async function anime(slug) {
  const html = await fetchHtml(`/catalogue/${slug}/`);
  const banner = (html.match(/<img[^>]*id="imgOeuvre"[^>]*src="([^"]+)"/i) || [])[1]
    || (html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/i) || [])[1] || "";
  const title = unesc((html.match(/<title>([^<]+)<\/title>/i) || [])[1] || slug.replace(/-/g, " "))
    .replace(/\s*\|\s*Anime-Sama.*$/i, "").trim() || slug.replace(/-/g, " ");
  const synopsis = strip((html.match(/id="synopsis"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "")
    || strip((html.match(/class="[^"]*synopsis[^"]*"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || "");
  // saison1, saison1hs, film, oav… et vostfr, vf, vf1, va… : la source en ajoute, on ne filtre pas.
  const scripts = activeScripts(html);
  const alts = ((html.match(/id="titreAlter"[^>]*>([^<]*)</) || [])[1] || "").split(",").map(unesc).filter(Boolean);
  return { slug, title, alts, cover: banner, synopsis, seasons: panels(scripts, "Anime", slug), scans: panels(scripts, "Scan", slug) };
}

// Boutons `panneauAnime(…)` ou `panneauScan(…)` d'une fiche.
function panels(scripts, kind, slug) {
  const seasons = [];
  const seen = new Set();
  for (const m of scripts.matchAll(/panneau(Anime|Scan)\(\s*"([^"]+)"\s*,\s*"([a-z0-9_-]+\/[a-z0-9-]+)\/?"\s*\)/g)) {
    if (m[1] !== kind || m[2] === "nom") continue; // exemple dans un commentaire du template
    const key = m[3];
    if (seen.has(key)) continue;
    seen.add(key);
    const [saison, lang] = m[3].split("/");
    seasons.push({ name: unesc(m[2]), saison, lang, path: `/catalogue/${slug}/${saison}/${lang}/` });
  }
  return seasons;
}

// Noms des épisodes ou des chapitres (`noun`), comme le site les construit : `newSPF` pour les titres de films, `newSP`
// pour les spéciaux (« 12.5 », « One Shot »), le reste est numéroté.
function makeLabels(html, total, noun) {
  const list = activeScripts(html).split("resetListe();").pop();
  const labels = [];
  let specials = 0;
  for (const m of list.matchAll(/(creerListe|newSPF?|finirListe)\(\s*(?:"([^"]*)"|'([^']*)'|([\d.]+))\s*(?:,\s*(\d+)\s*)?\)/g)) {
    const value = m[2] ?? m[3] ?? m[4];
    if (m[1].startsWith("newSP")) {
      specials++;
      labels.push(m[1] === "newSPF" || !/^\d/.test(value) ? unesc(value) : `${noun} ${value}`);
      continue;
    }
    const end = m[1] === "creerListe" ? Number(m[5] || 0) : total - specials;
    for (let n = Number(value) || 1; n <= end && labels.length < total; n++) labels.push(`${noun} ${n}`);
  }
  while (labels.length < total) labels.push(`${noun} ${labels.length + 1}`);
  return labels.slice(0, total);
}

async function season(slug, saison, lang) {
  const html = await fetchHtml(`/catalogue/${slug}/${saison}/${lang}/`);
  const eps = {};
  for (const m of html.matchAll(/var (eps\d+) = (\[[\s\S]*?\]);/g)) {
    try { eps[m[1]] = JSON.parse(m[2]); } catch {}
  }
  let epsMeta = {};
  try { epsMeta = JSON.parse((html.match(/var epsMeta = (\{[\s\S]*?\});/) || [])[1] || "{}"); } catch {}
  let lecteursInfos = {};
  try { lecteursInfos = JSON.parse((html.match(/var lecteursInfos = (\{[\s\S]*?\});/) || [])[1] || "{}"); } catch {}
  const epsJeton = (html.match(/var epsJeton = "([^"]+)"/) || [])[1] || "";
  const arrays = Object.entries(eps).sort((a, b) => Number(a[0].slice(3)) - Number(b[0].slice(3)));
  const count = Math.max(0, ...arrays.map(([, arr]) => arr.length));
  const episodes = makeLabels(html, count, "Épisode").map((label, i) => ({
    number: i + 1,
    label,
    players: arrays.map(([key, arr], pi) => {
      const url = arr[i];
      if (!url) return null;
      const id = url.startsWith("lien:") ? url.slice(5) : null;
      const host = id ? epsMeta[id]?.[0] : null;
      const name = (host && lecteursInfos[host]?.nom) || host || `Lecteur ${pi + 1}`;
      return { player: name, host, url, id, index: pi + 1 };
    }).filter(Boolean),
  }));
  let langs = [];
  try { langs = JSON.parse((html.match(/var languesDispo = (\[[^\]]*\]);/) || [])[1] || "[]"); } catch {}
  return { slug, saison, lang, epsJeton, langs, episodes };
}

async function scan(slug, saison, lang) {
  const html = await fetchHtml(`/catalogue/${slug}/${saison}/${lang}/`);
  // Le nom du dossier d'images est le titre exact de la page, espaces compris.
  const folder = encodeURIComponent(decode((html.match(/id="titreOeuvre"[^>]*>([^<]*)</) || [])[1]));
  const counts = JSON.parse(await fetchHtml(`/s2/scans/get_nb_chap_et_img.php?oeuvre=${folder}`));
  const last = Math.max(0, ...Object.keys(counts).map((k) => parseInt(k, 10) || 0));
  if (!last || last > 20000) throw new Error("Ces scans ne sont pas disponibles sur le site pour le moment.");
  let langs = [];
  try { langs = JSON.parse((html.match(/var languesDispo = (\[[^\]]*\]);/) || [])[1] || "[]"); } catch {}
  const chapters = makeLabels(html, last, "Chapitre").map((label, i) => ({ number: i + 1, label, pages: Number(counts[i + 1]) || 0 }));
  return { base: `${BASE}/s2/scans/${folder}/`, langs, chapters };
}

// Sorties d'anime de la semaine, par jour. Les scans sont écartés.
async function planning() {
  const html = await fetchHtml("/planning/");
  return html.split(/<h2 class="titreJours[^"]*"[^>]*>/).slice(1).map((day) => ({
    name: strip(day.split("</h2>")[0]),
    releases: day.split(/(?=<div class="as-carte [^"]*planning-card)/).slice(1).flatMap((card) => {
      const tag = card.match(/^<div class="([^"]*)"[^>]*data-url="\/catalogue\/([a-z0-9._-]+)\/"[^>]*>/);
      if (!tag || !tag[1].includes("as-carte-anime")) return [];
      const text = (re) => strip((card.match(re) || [])[1]);
      return [{
        slug: tag[2],
        title: unesc((tag[0].match(/data-nom="([^"]*)"/) || [])[1]),
        cover: (card.match(/<img[^>]*src="(https:\/\/cdn\.jsdelivr\.net\/[^"]*\/contenu\/[^"]+)"/) || tag[0].match(/data-img="([^"]+)"/) || [])[1] || "",
        lang: tag[1].includes("VOSTFR") ? "VOSTFR" : "VF",
        info: text(/as-carte-info">[\s\S]*?<span>([\s\S]*?)<\/span>/),
        time: text(/as-carte-temps">([^<]*)</),
        state: text(/as-etat">([^<]*)</),
      }];
    }),
  }));
}

async function lien(j, l) {
  const res = await fetch(`${BASE}/api/lien.php?j=${encodeURIComponent(j)}&l=${encodeURIComponent(l)}`, { headers: { "User-Agent": UA } });
  return res.json();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    if (url.pathname === "/api/health") return res.end(JSON.stringify({ ok: true, source: BASE }));
    if (url.pathname === "/api/catalogue") {
      const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
      const search = url.searchParams.get("q") || "";
      const query = new URLSearchParams({ search, page: String(page) });
      // Sans catégorie : les animes plutôt que les scans, sans épisode ; une recherche porte sur tout.
      const kind = url.searchParams.get("kind");
      if (kind === "Film" || kind === "Autres" || kind === "Scans") query.set("type[]", kind);
      else if (!search) query.set("type[]", "Anime");
      if (url.searchParams.get("vf") === "true") query.set("langue[]", "VF");
      return res.end(JSON.stringify(parseCatalogue(await fetchHtml(`/catalogue/?${query}`), page)));
    }
    const a = url.pathname.match(/^\/api\/anime\/([\w.-]+)\/$/);
    if (a) return res.end(JSON.stringify(await anime(a[1])));
    const s = url.pathname.match(/^\/api\/anime\/([\w.-]+)\/([a-z0-9-]+)\/([a-z0-9-]+)\/?$/);
    if (s) return res.end(JSON.stringify(await season(s[1], s[2], s[3])));
    const sc = url.pathname.match(/^\/api\/scan\/([\w.-]+)\/([a-z0-9_-]+)\/([a-z0-9-]+)\/?$/);
    if (sc) return res.end(JSON.stringify(await scan(sc[1], sc[2], sc[3])));
    if (url.pathname === "/api/planning") return res.end(JSON.stringify(await planning()));
    if (url.pathname === "/api/lien") return res.end(JSON.stringify(await lien(url.searchParams.get("j") || "", url.searchParams.get("l") || "")));
    res.statusCode = 404; res.end(JSON.stringify({ error: "not found" }));
  } catch (e) {
    res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message || e) }));
  }
});
server.listen(PORT, () => console.log(`proxy anime-sama -> http://localhost:${PORT}`));