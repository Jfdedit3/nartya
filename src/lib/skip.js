// Horaires des génériques : AniList relie un épisode du site à sa fiche MyAnimeList, AniSkip
// donne les horaires. Au moindre doute sur la correspondance, on ne saute rien.

const TV = ["TV", "TV_SHORT", "ONA"];
const LENGTH_TOLERANCE = 10; // secondes : au-delà, c'est un autre montage de l'épisode
const MAX_HOPS = 25;

const plain = (s) =>
  String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Fiche dont un titre est exactement celui du site ; la série avant ses suites. */
export function pickMedia(list, names) {
  const wanted = names.map(plain).filter(Boolean);
  for (const name of wanted) {
    const found = list.find(
      (m) => TV.includes(m.format) && [m.title.romaji, m.title.english, ...m.synonyms].some((t) => plain(t) === name),
    );
    if (found) return found;
  }
  return null;
}

/** Saisons numérotées, dans l'ordre : saison1, saison2, saison2-2, saison3… (ni films, ni hors-série). */
export function numberedSeasons(seasons) {
  const rank = (s) => {
    const m = /^saison(\d+)(?:-(\d+))?$/.exec(s.saison);
    return m && Number(m[1]) * 100 + Number(m[2] || 1);
  };
  return seasons.filter(rank).sort((a, b) => rank(a) - rank(b));
}

const isRegular = (episode) => /^Épisode \d+$/.test(episode.label);

/** Rang d'un épisode parmi les épisodes ordinaires de sa saison ; 0 pour un épisode spécial. */
export function regularRank(episodes, number) {
  const episode = episodes[number - 1];
  return episode && isRegular(episode) ? episodes.slice(0, number).filter(isRegular).length : 0;
}

/**
 * Place un épisode dans la suite des fiches. `counts` : épisodes de chaque saison précédente du
 * site ; `rank` : rang dans la saison. Le site peut réunir deux fiches ou en découper une longue.
 */
export function locate(chain, counts, rank) {
  const before = counts.reduce((a, b) => a + b, 0);
  let start = 0;
  for (const media of chain) {
    const length = media.episodes ?? Infinity; // série en cours
    if (before + rank <= start + length) {
      // Une saison qui commence au milieu d'une fiche courte trahit un décalage.
      if (before > start && length <= 60) return null;
      return { mal: media.idMal, episode: before + rank - start };
    }
    start += length;
  }
  return null;
}

const FIELDS = "id idMal format episodes title{romaji english} synonyms relations{edges{relationType node{id format type}}}";

async function anilist(query, variables) {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  return (await res.json()).data;
}

async function findMedia(names) {
  for (const search of names.slice(0, 3)) {
    const data = await anilist(`query($search:String){Page(perPage:10){media(search:$search,type:ANIME){${FIELDS}}}}`, { search });
    const found = pickMedia(data.Page.media, names);
    if (found) return found;
  }
  return null;
}

/** Série puis ses suites, jusqu'à couvrir `needed` épisodes. Les films intercalés ne comptent pas. */
async function sequels(first, needed) {
  const chain = [];
  let covered = 0;
  let media = first;
  for (let hop = 0; media && hop < MAX_HOPS; hop++) {
    if (TV.includes(media.format)) {
      chain.push(media);
      covered += media.episodes ?? Infinity;
      if (covered >= needed) break;
    }
    const next = media.relations.edges
      .filter((e) => e.relationType === "SEQUEL" && e.node.type === "ANIME")
      .map((e) => e.node)
      .sort((a, b) => TV.includes(b.format) - TV.includes(a.format))[0];
    media = next && (await anilist(`query($id:Int){Media(id:$id){${FIELDS}}}`, { id: next.id })).Media;
  }
  return chain;
}

// Un anime ne se cherche qu'une fois par session, un échec réseau pouvant être retenté.
const cache = new Map();
function once(key, make) {
  if (!cache.has(key)) {
    const value = make();
    value.catch(() => cache.delete(key));
    cache.set(key, value);
  }
  return cache.get(key);
}

/** Garde les horaires sûrs, avec au plus une ouverture et une fin. */
export function readSegments(results, duration) {
  const pick = (kind) => {
    const found = results.find(
      (r) => r.skipType.endsWith(kind) && Math.abs(r.episodeLength - duration) <= LENGTH_TOLERANCE,
    );
    if (!found) return [];
    const { startTime, endTime } = found.interval;
    const end = Math.min(endTime, duration);
    return end - startTime >= 5 ? [{ type: kind, start: startTime, end }] : [];
  };
  return [...pick("op"), ...pick("ed")];
}

/** `[{ type: "op" | "ed", start, end }]`, vide si l'épisode n'est pas reconnu avec certitude. */
export async function findSegments({ anime, saison, episodes, ep, duration }, getSeason) {
  const seasons = numberedSeasons(anime.seasons);
  const index = seasons.findIndex((s) => s.saison === saison);
  const rank = regularRank(episodes, ep);
  if (index < 0 || !rank) return [];

  const place = await once(`${anime.slug}/${saison}/${ep}`, async () => {
    const counts = await Promise.all(
      seasons.slice(0, index).map((s) =>
        once(`${anime.slug}/${s.saison}`, async () =>
          (await getSeason(anime.slug, s.saison, s.lang)).episodes.filter(isRegular).length,
        ),
      ),
    );
    const first = await once(anime.slug, () => findMedia([anime.title, ...(anime.alts || [])]));
    if (!first) return null;
    return locate(await sequels(first, counts.reduce((a, b) => a + b, rank)), counts, rank);
  });
  if (!place?.mal) return [];

  const types = ["op", "ed", "mixed-op", "mixed-ed"].map((t) => `types[]=${t}`).join("&");
  const res = await fetch(
    `https://api.aniskip.com/v2/skip-times/${place.mal}/${place.episode}?${types}&episodeLength=${duration.toFixed(3)}`,
  );
  if (!res.ok) return []; // 404 : épisode sans horaires
  return readSegments((await res.json()).results || [], duration);
}
