//! Lecture d'anime-sama.tv : pages HTML -> données pour l'interface.
//! Mêmes réponses que `proxy/server.cjs`, qui sert encore à l'interface dans un navigateur.

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    sync::LazyLock,
    time::Duration,
};

use regex::Regex;
use serde::Serialize;
use serde_json::Value;
use tauri::State;

const BASE: &str = "https://anime-sama.tv";
const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

macro_rules! re {
    ($pattern:expr) => {{
        static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new($pattern).unwrap());
        &*RE
    }};
}

#[derive(Serialize)]
pub struct Card {
    slug: String,
    title: String,
    cover: String,
}

#[derive(Serialize)]
pub struct Catalogue {
    page: usize,
    pages: usize,
    items: Vec<Card>,
}

#[derive(Serialize)]
pub struct SeasonLink {
    name: String,
    saison: String,
    lang: String,
    path: String,
}

#[derive(Serialize)]
pub struct Anime {
    slug: String,
    title: String,
    /// Autres titres de l'œuvre.
    alts: Vec<String>,
    cover: String,
    synopsis: String,
    seasons: Vec<SeasonLink>,
    scans: Vec<SeasonLink>,
}

#[derive(Serialize)]
pub struct Player {
    player: String,
    host: Option<String>,
    url: String,
    id: Option<String>,
    index: usize,
}

#[derive(Serialize)]
pub struct Episode {
    number: usize,
    label: String,
    players: Vec<Player>,
}

#[derive(Serialize)]
pub struct Season {
    slug: String,
    saison: String,
    lang: String,
    #[serde(rename = "epsJeton")]
    eps_jeton: String,
    langs: Vec<String>,
    episodes: Vec<Episode>,
}

#[derive(Serialize)]
pub struct Chapter {
    number: usize,
    label: String,
    /// 0 : chapitre absent du site.
    pages: usize,
}

#[derive(Serialize)]
pub struct Scan {
    /// Adresse d'une page : `{base}{chapitre}/{page}.jpg`.
    base: String,
    langs: Vec<String>,
    chapters: Vec<Chapter>,
}

#[derive(Serialize)]
pub struct Release {
    slug: String,
    title: String,
    cover: String,
    lang: String,
    info: String,
    time: String,
    state: String,
}

#[derive(Serialize)]
pub struct Day {
    name: String,
    releases: Vec<Release>,
}

#[derive(Serialize)]
pub struct Flux {
    url: String,
    hls: bool,
}

pub struct Proxy(reqwest::Client);

impl Proxy {
    pub fn new() -> reqwest::Result<Self> {
        reqwest::Client::builder()
            .user_agent(UA)
            .timeout(Duration::from_secs(20))
            .build()
            .map(Self)
    }

    async fn get(&self, path: &[&str], query: &[(&str, &str)]) -> Result<reqwest::Response, String> {
        let mut url = reqwest::Url::parse(BASE).map_err(|e| e.to_string())?;
        // Chaque segment est encodé : une valeur ne peut pas changer de page.
        url.path_segments_mut().map_err(|_| "adresse invalide")?.extend(path);
        if !query.is_empty() {
            url.query_pairs_mut().extend_pairs(query);
        }
        let shown = url.path().to_owned();
        let res = self
            .0
            .get(url)
            .header("Accept-Language", "fr-FR,fr;q=0.9")
            .send()
            .await
            .map_err(|e| format!("anime-sama injoignable : {}", e.without_url()))?;
        if !res.status().is_success() {
            return Err(format!("anime-sama {shown} -> {}", res.status().as_u16()));
        }
        Ok(res)
    }

    async fn catalogue_html(&self, q: &str, page: usize, kind: &str, vf: bool) -> Result<String, String> {
        let page = page.to_string();
        let mut query = vec![("search", q), ("page", page.as_str())];
        // Sans catégorie, on montre les animes (films compris) plutôt que les scans, qui n'ont pas
        // d'épisode ; une recherche, elle, porte sur tout.
        match kind {
            "Film" | "Autres" | "Scans" => query.push(("type[]", kind)),
            _ if q.is_empty() => query.push(("type[]", "Anime")),
            _ => {}
        }
        if vf {
            query.push(("langue[]", "VF"));
        }
        let res = self.get(&["catalogue", ""], &query).await?;
        res.text().await.map_err(|e| e.to_string())
    }

    async fn scan(&self, slug: &str, saison: &str, lang: &str) -> Result<Scan, String> {
        let html = self.html(&["catalogue", slug, saison, lang, ""]).await?;
        // Le nom du dossier d'images est le titre exact de la page, espaces compris.
        let folder = decode(first(re!(r#"id="titreOeuvre"[^>]*>([^<]*)<"#), &html).unwrap_or_default());
        let res = self.get(&["s2", "scans", "get_nb_chap_et_img.php"], &[("oeuvre", &folder)]).await?;
        let counts = res.json().await.map_err(|e| e.without_url().to_string())?;
        parse_scan(&html, &folder, &counts)
    }

    async fn flux(&self, url: &str) -> Result<Option<Flux>, String> {
        let url = reqwest::Url::parse(url).map_err(|e| e.to_string())?;
        if !matches!(url.scheme(), "http" | "https") {
            return Ok(None);
        }
        let res = self.0.get(url).header("Referer", format!("{BASE}/")).send().await;
        let res = res.and_then(|r| r.error_for_status()).map_err(|e| e.without_url().to_string())?;
        Ok(parse_flux(&res.text().await.map_err(|e| e.without_url().to_string())?))
    }

    async fn html(&self, path: &[&str]) -> Result<String, String> {
        self.get(path, &[]).await?.text().await.map_err(|e| e.to_string())
    }
}

fn unesc(s: &str) -> String {
    decode(s).trim().to_owned()
}

fn decode(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#039;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

fn strip(s: &str) -> String {
    let text = unesc(&re!(r"<[^>]+>").replace_all(s, " "));
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn first<'h>(re: &Regex, html: &'h str) -> Option<&'h str> {
    Some(re.captures(html)?.get(1)?.as_str())
}

fn json_var<T: serde::de::DeserializeOwned + Default>(re: &Regex, html: &str) -> T {
    first(re, html).and_then(|s| serde_json::from_str(s).ok()).unwrap_or_default()
}

/// Miniature de la carte (sous `/contenu/` : les autres images sont des drapeaux), sinon l'affiche.
fn card_cover(tag: &str, body: &str) -> String {
    first(re!(r#"(?i)<img[^>]*src="(https://cdn\.jsdelivr\.net/[^"]*/contenu/[^"]+)""#), body)
        .or_else(|| first(re!(r#"(?i)data-img="([^"]+)""#), tag))
        .map(unesc)
        .unwrap_or_default()
}

fn parse_catalogue(html: &str, page: usize) -> Catalogue {
    let cards = re!(r#"(?i)<div[^>]*class="[^"]*as-carte[^"]*"[^>]*data-url="/catalogue/([a-z0-9._-]+)/"[^>]*>"#);
    let mut seen = HashSet::new();
    let mut items = Vec::new();
    let found: Vec<_> = cards.captures_iter(html).collect();
    for (i, m) in found.iter().enumerate() {
        // Contenu de la carte, jusqu'à la suivante : il porte la miniature, plus légère.
        let end = found.get(i + 1).map_or(html.len(), |next| next.get(0).unwrap().start());
        let body = &html[m.get(0).unwrap().end()..end];
        let (tag, slug) = (&m[0], &m[1]);
        if !seen.insert(slug.to_owned()) {
            continue;
        }
        items.push(Card {
            slug: slug.to_owned(),
            title: first(re!(r#"(?i)data-nom="([^"]*)""#), tag)
                .map(unesc)
                .unwrap_or_else(|| slug.replace('-', " ")),
            cover: card_cover(tag, body),
        });
    }
    // Dernière page d'après les liens de pagination du site.
    let pages = re!(r#"href="[^"]*[?&;]page=(\d+)"#)
        .captures_iter(html)
        .filter_map(|m| m[1].parse().ok())
        .fold(page, usize::max);
    Catalogue { page, pages, items }
}

/// Scripts actifs de la page. Le site garde en commentaire un modèle « Saison 2 à 10, Film »
/// et parfois des sections entières : les lire donnerait des saisons qui n'existent pas.
fn active_scripts(html: &str) -> String {
    re!(r"(?is)<!--.*?-->|<script\b[^>]*>(.*?)</script>")
        .captures_iter(html)
        .filter_map(|m| m.get(1))
        .map(|script| {
            re!(r"(?s)/\*.*?\*/|<!--.*?(?:-->|\z)|(?m:^[ \t]*//[^\n]*)").replace_all(script.as_str(), "") + "\n"
        })
        .collect()
}

/// Adresse du flux quand la page d'un lecteur la publie en clair.
fn parse_flux(html: &str) -> Option<Flux> {
    [
        re!(r#"sources:\s*\[\s*\{\s*(?:file|src):\s*["']([^"']+)["']"#),
        re!(r#"(?i)<meta\s+property=["']og:video["']\s+content=["']([^"']+)["']"#),
        re!(r#"(?i)<source[^>]+src=["']([^"']+)["']"#),
    ]
    .into_iter()
    .filter_map(|re| reqwest::Url::parse(&unesc(first(re, html)?)).ok())
    .filter(|url| matches!(url.scheme(), "http" | "https"))
    .find_map(|url| {
        let hls = url.path().ends_with(".m3u8");
        (hls || url.path().ends_with(".mp4")).then(|| Flux { url: url.into(), hls })
    })
}

fn parse_anime(html: &str, slug: &str) -> Anime {
    let fallback = || slug.replace('-', " ");
    let title = first(re!(r"(?i)<title>([^<]+)</title>"), html)
        .map(|t| re!(r"(?i)\s*\|\s*Anime-Sama.*$").replace(&unesc(t), "").trim().to_owned())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(fallback);
    let cover = first(re!(r#"(?i)<img[^>]*id="imgOeuvre"[^>]*src="([^"]+)""#), html)
        .or_else(|| first(re!(r#"(?i)<meta[^>]*property="og:image"[^>]*content="([^"]+)""#), html))
        .map(unesc)
        .unwrap_or_default();
    let synopsis = [
        re!(r#"(?is)id="synopsis"[^>]*>(.*?)</div>"#),
        re!(r#"(?is)class="[^"]*synopsis[^"]*"[^>]*>(.*?)</div>"#),
    ]
    .into_iter()
    .filter_map(|re| first(re, html).map(strip))
    .find(|s| !s.is_empty())
    .unwrap_or_default();

    let scripts = active_scripts(html);
    Anime {
        slug: slug.to_owned(),
        title,
        alts: first(re!(r#"id="titreAlter"[^>]*>([^<]*)<"#), html)
            .map(|s| s.split(',').map(unesc).filter(|s| !s.is_empty()).collect())
            .unwrap_or_default(),
        cover,
        synopsis,
        seasons: parse_panels(&scripts, "Anime", slug),
        scans: parse_panels(&scripts, "Scan", slug),
    }
}

/// Boutons `panneauAnime(…)` ou `panneauScan(…)` d'une fiche.
fn parse_panels(scripts: &str, kind: &str, slug: &str) -> Vec<SeasonLink> {
    // saison1, saison1hs, film, oav… et vostfr, vf, vf1, va… : on ne filtre pas.
    let panels = re!(r#"panneau(Anime|Scan)\(\s*"([^"]+)"\s*,\s*"([a-z0-9_-]+)/([a-z0-9-]+)/?"\s*\)"#);
    let mut seen = HashSet::new();
    let mut seasons = Vec::new();
    for m in panels.captures_iter(scripts).filter(|m| &m[1] == kind) {
        let (name, saison, lang) = (&m[2], &m[3], &m[4]);
        // « nom » : exemple dans un commentaire du site.
        if name == "nom" || !seen.insert((saison.to_owned(), lang.to_owned())) {
            continue;
        }
        seasons.push(SeasonLink {
            name: unesc(name),
            saison: saison.to_owned(),
            lang: lang.to_owned(),
            path: format!("/catalogue/{slug}/{saison}/{lang}/"),
        });
    }
    seasons
}

/// Noms des épisodes ou des chapitres (`noun`), comme le site les construit : `newSPF` pour les titres de films, `newSP`
/// pour les spéciaux (« 12.5 », « One Shot »), le reste est numéroté.
fn labels(html: &str, total: usize, noun: &str) -> Vec<String> {
    let scripts = active_scripts(html);
    // Chaque `resetListe()` repart de zéro : seule la dernière liste compte.
    let list = scripts.rsplit("resetListe();").next().unwrap_or_default();
    let calls = re!(r#"(creerListe|newSPF?|finirListe)\(\s*(?:"([^"]*)"|'([^']*)'|([\d.]+))\s*(?:,\s*(\d+)\s*)?\)"#);
    let numbered = |n: &str| format!("{noun} {n}");
    let mut labels = Vec::new();
    let mut specials = 0;
    for m in calls.captures_iter(list) {
        let value = m.get(2).or(m.get(3)).or(m.get(4)).map_or("", |v| v.as_str());
        let start = value.parse::<usize>().unwrap_or(1);
        let end = match &m[1] {
            "creerListe" => m.get(5).and_then(|v| v.as_str().parse().ok()).unwrap_or(0),
            "finirListe" => total.saturating_sub(specials),
            kind => {
                specials += 1;
                labels.push(if kind == "newSPF" || !value.starts_with(|c: char| c.is_ascii_digit()) {
                    unesc(value)
                } else {
                    numbered(value)
                });
                continue;
            }
        };
        labels.extend((start..=end).take(total).map(|n| numbered(&n.to_string())));
    }
    labels.truncate(total);
    labels.extend((labels.len()..total).map(|i| numbered(&(i + 1).to_string())));
    labels
}

fn parse_season(html: &str, slug: &str, saison: &str, lang: &str) -> Season {
    let mut sources: BTreeMap<u32, Vec<Option<String>>> = BTreeMap::new();
    for m in re!(r"(?s)var eps(\d+) = (\[.*?\]);").captures_iter(html) {
        if let (Ok(n), Ok(urls)) = (m[1].parse(), serde_json::from_str(&m[2])) {
            sources.insert(n, urls);
        }
    }
    let meta: HashMap<String, Value> = json_var(re!(r"(?s)var epsMeta = (\{.*?\});"), html);
    let infos: HashMap<String, Value> = json_var(re!(r"(?s)var lecteursInfos = (\{.*?\});"), html);

    let count = sources.values().map(Vec::len).max().unwrap_or(0);
    let episodes = labels(html, count, "Épisode")
        .into_iter()
        .enumerate()
        .map(|(i, label)| Episode {
            number: i + 1,
            label,
            players: sources
                .values()
                .enumerate()
                .filter_map(|(p, urls)| {
                    let url = urls.get(i)?.clone().filter(|u| !u.is_empty())?;
                    let id = url.strip_prefix("lien:").map(str::to_owned);
                    let host = id
                        .as_ref()
                        .and_then(|id| meta.get(id)?.get(0)?.as_str())
                        .map(str::to_owned);
                    let player = host
                        .as_ref()
                        .and_then(|h| infos.get(h)?.get("nom")?.as_str())
                        .map(str::to_owned)
                        .or_else(|| host.clone())
                        .unwrap_or_else(|| format!("Lecteur {}", p + 1));
                    Some(Player { player, host, url, id, index: p + 1 })
                })
                .collect(),
        })
        .collect();
    Season {
        slug: slug.to_owned(),
        saison: saison.to_owned(),
        lang: lang.to_owned(),
        eps_jeton: first(re!(r#"var epsJeton = "([^"]+)""#), html).unwrap_or_default().to_owned(),
        langs: parse_langs(html),
        episodes,
    }
}

/// `counts` : chapitre -> nombre de pages. Des chapitres peuvent manquer au milieu.
fn parse_scan(html: &str, folder: &str, counts: &HashMap<String, Value>) -> Result<Scan, String> {
    let pages = |n: usize| counts.get(&n.to_string()).and_then(Value::as_u64).unwrap_or(0) as usize;
    let last = counts.keys().filter_map(|k| k.parse::<usize>().ok()).max().unwrap_or(0);
    // Borne de sûreté : la liste vient du site.
    if last == 0 || last > 20_000 {
        return Err("Ces scans ne sont pas disponibles sur le site pour le moment.".into());
    }
    let mut base = reqwest::Url::parse(BASE).map_err(|e| e.to_string())?;
    base.path_segments_mut().map_err(|_| "adresse invalide")?.extend(["s2", "scans", folder, ""]);
    let chapters = labels(html, last, "Chapitre")
        .into_iter()
        .enumerate()
        .map(|(i, label)| Chapter { number: i + 1, label, pages: pages(i + 1) })
        .collect();
    Ok(Scan { base: base.into(), langs: parse_langs(html), chapters })
}

fn parse_langs(html: &str) -> Vec<String> {
    json_var(re!(r"var languesDispo = (\[[^\]]*\]);"), html)
}

/// Sorties d'anime de la semaine, par jour. Les scans sont écartés.
fn parse_planning(html: &str) -> Vec<Day> {
    let titles: Vec<_> = re!(r#"(?s)<h2 class="titreJours[^"]*"[^>]*>(.*?)</h2>"#).captures_iter(html).collect();
    let cards = re!(r#"<div class="as-carte ([^"]*planning-card[^"]*)"[^>]*data-url="/catalogue/([a-z0-9._-]+)/"[^>]*>"#);
    titles
        .iter()
        .enumerate()
        .map(|(i, title)| {
            let end = titles.get(i + 1).map_or(html.len(), |next| next.get(0).unwrap().start());
            let day = &html[title.get(0).unwrap().end()..end];
            let found: Vec<_> = cards.captures_iter(day).collect();
            let releases = found
                .iter()
                .enumerate()
                .filter(|(_, m)| m[1].contains("as-carte-anime"))
                .map(|(j, m)| {
                    let end = found.get(j + 1).map_or(day.len(), |next| next.get(0).unwrap().start());
                    let body = &day[m.get(0).unwrap().end()..end];
                    let text = |re: &Regex| first(re, body).map(strip).unwrap_or_default();
                    Release {
                        slug: m[2].to_owned(),
                        title: first(re!(r#"data-nom="([^"]*)""#), &m[0]).map(unesc).unwrap_or_default(),
                        cover: card_cover(&m[0], body),
                        lang: if m[1].contains("VOSTFR") { "VOSTFR" } else { "VF" }.to_owned(),
                        info: text(re!(r#"(?s)as-carte-info">.*?<span>(.*?)</span>"#)),
                        time: text(re!(r#"as-carte-temps">([^<]*)<"#)),
                        state: text(re!(r#"as-etat">([^<]*)<"#)),
                    }
                })
                .collect();
            Day { name: strip(&title[1]), releases }
        })
        .collect()
}

#[tauri::command]
pub async fn catalogue(proxy: State<'_, Proxy>, q: String, page: usize, kind: String, vf: bool) -> Result<Catalogue, String> {
    let page = page.max(1);
    let html = proxy.catalogue_html(q.trim(), page, &kind, vf).await?;
    Ok(parse_catalogue(&html, page))
}

#[tauri::command]
pub async fn anime(proxy: State<'_, Proxy>, slug: String) -> Result<Anime, String> {
    let html = proxy.html(&["catalogue", &slug, ""]).await?;
    Ok(parse_anime(&html, &slug))
}

#[tauri::command]
pub async fn season(proxy: State<'_, Proxy>, slug: String, saison: String, lang: String) -> Result<Season, String> {
    let html = proxy.html(&["catalogue", &slug, &saison, &lang, ""]).await?;
    Ok(parse_season(&html, &slug, &saison, &lang))
}

#[tauri::command]
pub async fn lien(proxy: State<'_, Proxy>, jeton: String, id: String) -> Result<Value, String> {
    let res = proxy.get(&["api", "lien.php"], &[("j", &jeton), ("l", &id)]).await?;
    res.json().await.map_err(|e| e.without_url().to_string())
}

#[tauri::command]
pub async fn scan(proxy: State<'_, Proxy>, slug: String, saison: String, lang: String) -> Result<Scan, String> {
    proxy.scan(&slug, &saison, &lang).await
}

#[tauri::command]
pub async fn planning(proxy: State<'_, Proxy>) -> Result<Vec<Day>, String> {
    Ok(parse_planning(&proxy.html(&["planning", ""]).await?))
}

/// Flux vidéo d'un lecteur, ou `None` s'il faut garder sa page d'origine.
#[tauri::command]
pub async fn flux(proxy: State<'_, Proxy>, url: String) -> Result<Option<Flux>, String> {
    proxy.flux(&url).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalogue_dedoublonne_et_compte_les_pages() {
        let html = r#"<div class="as-carte x" data-url="/catalogue/2.5-jigen/" data-nom="A &amp; B" data-img="https://i/a.jpg"><img src="https://cdn.jsdelivr.net/gh/contenu/t.webp">
            <div class="as-carte" data-url="/catalogue/2.5-jigen/" data-nom="doublon">
            <div class="as-carte" data-url="/catalogue/b-c/"><a href="?page=2"></a><a href="?search=a&amp;page=55"></a>"#;
        let c = parse_catalogue(html, 1);
        assert_eq!((c.pages, c.items.len()), (55, 2));
        assert_eq!((c.items[0].slug.as_str(), c.items[0].title.as_str()), ("2.5-jigen", "A & B"));
        assert_eq!(c.items[0].cover, "https://cdn.jsdelivr.net/gh/contenu/t.webp");
        assert_eq!(c.items[1].title, "b c");
        assert_eq!(parse_catalogue("", 1).pages, 1);
    }

    #[test]
    fn anime_garde_films_oav_et_langues() {
        let html = r#"<title>X | Anime-Sama - Streaming</title><p id="titreAlter" class="a">Y &amp; Z, W</p><div id="synopsis"><p>Un  <b>texte</b></p></div>
            <script>/* panneauAnime("nom", "saison1/vostfr"); */ panneauAnime("S1", "saison1/vostfr"); panneauAnime("S1", "saison1/vostfr");
            panneauAnime("HS", "saison1hs/vf1"); panneauAnime("Films", "film/vf"); panneauAnime("nom", "url");</script>"#;
        let a = parse_anime(html, "x");
        assert_eq!((a.title.as_str(), a.synopsis.as_str()), ("X", "Un texte"));
        assert_eq!(a.alts, ["Y & Z", "W"]);
        let paths: Vec<_> = a.seasons.iter().map(|s| s.path.as_str()).collect();
        assert_eq!(paths, ["/catalogue/x/saison1/vostfr/", "/catalogue/x/saison1hs/vf1/", "/catalogue/x/film/vf/"]);
    }

    #[test]
    fn anime_ignore_les_saisons_en_commentaire() {
        let html = r#"<!-- <h2>Anime</h2><script>panneauAnime("S8", "saison8/vostfr");</script> -->
            <script>
            /*panneauAnime("nom", "url"); -> autant qu'on veut*/
            panneauAnime("Saison 1", "saison1/vostfr");
            /*panneauAnime("Saison 2", "saison2/vostfr");
            panneauAnime("Film", "film/vostfr");*/
            <!--panneauAnime("OAV", "oav/vostfr");-->
            //panneauAnime("Saison 3", "saison3/vostfr");
            panneauAnime("Saison 4", "saison4/vostfr");
            </script><script>panneauAnime("Kai", "kai/vostfr");</script>"#;
        let names: Vec<_> = parse_anime(html, "x").seasons.into_iter().map(|s| s.name).collect();
        assert_eq!(names, ["Saison 1", "Saison 4", "Kai"]);
    }

    #[test]
    fn planning_par_jour_sans_les_scans() {
        let html = r#"<h2 class="titreJours x"> Lundi </h2>
            <div class="as-carte as-carte-anime planning-card Anime VF" data-url="/catalogue/a/" data-nom="A &amp; B" data-img="https://i/a.jpg"><img src="https://cdn.jsdelivr.net/autres/flag_jp.png"><span class="as-etat">Reporté</span><div class="as-carte-info"><svg></svg><span>Saison 1 · Épisode 2</span><span class="as-carte-temps">14h15</span></div></div>
            <div class="as-carte as-carte-scan planning-card Scans VF" data-url="/catalogue/b/" data-nom="B"></div>
            <h2 class="titreJours x">Mardi</h2>"#;
        let days = parse_planning(html);
        assert_eq!((days.len(), days[0].name.as_str(), days[0].releases.len()), (2, "Lundi", 1));
        let r = &days[0].releases[0];
        assert_eq!((r.title.as_str(), r.lang.as_str(), r.time.as_str()), ("A & B", "VF", "14h15"));
        assert_eq!(r.cover, "https://i/a.jpg");
        assert_eq!((r.info.as_str(), r.state.as_str()), ("Saison 1 · Épisode 2", "Reporté"));
    }

    #[test]
    fn noms_des_films_et_episodes_speciaux() {
        let html = r#"<script>resetListe(); finirListe(1);</script><script>
            /* creerListe(1, 9); newSPF("non"); */
            resetListe();
            creerListe(1, 2);newSP(2.5);
            newSPF("L'été");
            finirListe(3);</script>"#;
        assert_eq!(labels(html, 6, "Épisode"), ["Épisode 1", "Épisode 2", "Épisode 2.5", "L'été", "Épisode 3", "Épisode 4"]);
        assert_eq!(labels("", 2, "Épisode"), ["Épisode 1", "Épisode 2"]);
        assert_eq!(labels("<script>newSPF('A');newSPF('B')</script>", 1, "Épisode"), ["A"]);
    }

    #[test]
    fn scans_chapitres_et_dossier() {
        let html = r#"<script>panneauAnime("S1", "saison1/vf"); panneauScan("Scans (noir)", "scan_noir-et-blanc/vf");</script>"#;
        let a = parse_anime(html, "x");
        assert_eq!((a.seasons.len(), a.scans.len(), a.scans[0].saison.as_str()), (1, 1, "scan_noir-et-blanc"));

        let list = r#"<script>resetListe();creerListe(1, 2);newSP("One Shot");finirListe(3);</script>"#;
        let counts = serde_json::from_str(r#"{"1":10,"3":5,"4":8}"#).unwrap();
        let s = parse_scan(list, "A & B ", &counts).unwrap();
        assert_eq!(s.base, "https://anime-sama.tv/s2/scans/A%20&%20B%20/");
        let got: Vec<_> = s.chapters.iter().map(|c| (c.label.as_str(), c.pages)).collect();
        assert_eq!(got, [("Chapitre 1", 10), ("Chapitre 2", 0), ("One Shot", 5), ("Chapitre 3", 8)]);
        let missing = serde_json::from_str(r#"{"error":"not found"}"#).unwrap();
        assert!(parse_scan(list, "x", &missing).is_err());
    }

    #[test]
    fn flux_publie_en_clair() {
        let f = parse_flux("sources: [{ file: 'https://c/a/master.m3u8?t=1&e=2' }]").unwrap();
        assert_eq!((f.url.as_str(), f.hls), ("https://c/a/master.m3u8?t=1&e=2", true));
        let f = parse_flux(r#"<meta property="og:video" content="https://c/v.mp4?a=1&amp;b=2"/>"#).unwrap();
        assert_eq!((f.url.as_str(), f.hls), ("https://c/v.mp4?a=1&b=2", false));
        assert!(parse_flux("sources: [{ file: 'javascript:x.mp4' }]").is_none());
        assert!(parse_flux("<p>rien</p>").is_none());
    }

    #[test]
    fn saison_associe_les_lecteurs() {
        let html = r#"var eps10 = ["https://d/1"]; var eps2 = ["lien:7", "lien:8"];
            var epsMeta = {"7":["h.net"]}; var lecteursInfos = {"h.net":{"nom":"H"}}; var epsJeton = "J"; var languesDispo = ["vostfr","vf"];"#;
        let s = parse_season(html, "x", "film", "vf");
        assert_eq!((s.eps_jeton.as_str(), s.episodes.len()), ("J", 2));
        assert_eq!(s.langs, ["vostfr", "vf"]);
        let p = &s.episodes[0].players;
        assert_eq!((p[0].player.as_str(), p[0].id.as_deref()), ("H", Some("7")));
        assert_eq!((p[1].url.as_str(), p[1].id.is_none(), p[1].index), ("https://d/1", true, 2));
        assert_eq!(s.episodes[1].players.len(), 1);
        assert!(parse_season("rien", "x", "a", "b").episodes.is_empty());
    }

    /// Site réel : `cargo test -- --ignored`.
    #[tokio::test]
    #[ignore]
    async fn site_reel() {
        let proxy = Proxy::new().unwrap();
        let c = parse_catalogue(&proxy.catalogue_html("", 1, "", false).await.unwrap(), 1);
        let c2 = parse_catalogue(&proxy.catalogue_html("", 2, "", false).await.unwrap(), 2);
        let r = parse_catalogue(&proxy.catalogue_html("one piece", 1, "", false).await.unwrap(), 1);
        let f = parse_catalogue(&proxy.catalogue_html("silent", 1, "Film", true).await.unwrap(), 1);
        let o = parse_catalogue(&proxy.catalogue_html("", 1, "Autres", false).await.unwrap(), 1);
        assert!(!o.items.is_empty());
        assert!(f.items.iter().any(|i| i.slug == "a-silent-voice"));
        assert!(c.pages > 1 && c.items[0].slug != c2.items[0].slug);
        assert!(r.items.iter().any(|i| i.slug == "one-piece"));
        let a = parse_anime(&proxy.html(&["catalogue", "one-piece", ""]).await.unwrap(), "one-piece");
        let scan = proxy.scan("bleach", "scan", "vf").await.unwrap();
        assert!(scan.base.ends_with("Bleach%20/") && scan.chapters.len() > 600 && scan.chapters[0].pages > 10);
        let days = parse_planning(&proxy.html(&["planning", ""]).await.unwrap());
        assert!(days.len() == 7 && days.iter().flat_map(|d| &d.releases).all(|r| !r.title.is_empty()));
        println!("planning {}", days.iter().map(|d| d.releases.len()).sum::<usize>());
        let html = proxy.html(&["catalogue", "one-piece", "film", "vostfr", ""]).await.unwrap();
        let s = parse_season(&html, "one-piece", "film", "vostfr");
        println!("pages {} recherche {} saisons {} films {}", c.pages, r.items.len(), a.seasons.len(), s.episodes.len());
        assert!(!a.seasons.is_empty() && !s.episodes.is_empty());
        assert!(s.episodes.iter().any(|e| e.label == "Stampede"));
        let id = s.episodes[0].players[0].id.clone().unwrap();
        let res = proxy.get(&["api", "lien.php"], &[("j", &s.eps_jeton), ("l", &id)]).await.unwrap();
        let link = res.json::<Value>().await.unwrap()["u"].as_str().unwrap().to_owned();
        assert!(proxy.flux(&link).await.unwrap().unwrap().hls);
    }
}
