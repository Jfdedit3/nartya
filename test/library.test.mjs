import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const lib = await import("../src/lib/library.js");

const context = (ep, total = 2) => ({
  anime: { slug: "x", title: "X", cover: "" }, saison: "saison1", season: "Saison 1", lang: "vf", ep, total,
});
const entry = (ep) => lib.getLibrary().episodes[lib.episodeKey("x", "saison1", ep)];
const EMPTY = JSON.stringify({ version: 1 });

beforeEach(() => assert.ok(lib.importLibrary(EMPTY)));

test("la position est gardée, et l'anime passe en cours", () => {
  lib.saveProgress(context(1), { time: 300, duration: 1000, played: 5 });
  assert.equal(lib.resumeAt(entry(1)), 300);
  assert.equal(lib.getLibrary().anime.x.status, "doing");
  assert.equal(lib.continueWatching(lib.getLibrary())[0].ep, 1);
});

test("un épisode fini est vu une seule fois dans les succès", () => {
  const night = new Date(2026, 0, 2, 1);
  lib.saveProgress(context(1), { time: 950, duration: 1000, played: 700 }, night);
  lib.saveProgress(context(1), { time: 990, duration: 1000, played: 40 }, night);
  const { stats } = lib.getLibrary();
  assert.ok(entry(1).watched);
  assert.equal(lib.resumeAt(entry(1)), 0);
  assert.deepEqual([stats.seconds, stats.nights, stats.days["2026-01-02"]], [740, 1, 1]);
});

test("sauter à la fin ne débloque pas de succès", () => {
  lib.saveProgress(context(1), { time: 990, duration: 1000, played: 5 });
  assert.ok(entry(1).watched);
  assert.deepEqual(lib.getLibrary().stats.days, {});
});

test("une saison est terminée quand tous ses épisodes sont vus", () => {
  lib.setWatched(context(1), true);
  assert.deepEqual(lib.getLibrary().stats.seasons, {});
  lib.setWatched(context(2), true);
  assert.deepEqual(lib.getLibrary().stats.seasons, { "x/saison1": true });
});

test("export puis import redonne les mêmes données ; un fichier invalide est refusé", () => {
  lib.toggleFavorite({ slug: "y", title: "Y", cover: "" });
  const saved = lib.exportLibrary();
  lib.importLibrary(EMPTY);
  assert.ok(lib.importLibrary(saved));
  assert.ok(lib.getLibrary().anime.y.favorite);
  assert.equal(lib.importLibrary("[]"), false);
  assert.equal(lib.importLibrary("pas du json"), false);
  assert.ok(lib.getLibrary().anime.y.favorite);
});

test("un chapitre lu le reste, et n'apparaît pas dans les épisodes", () => {
  const scan = {
    anime: { slug: "x", title: "X", cover: "" }, saison: "scan", season: "Scans", lang: "vf",
    chapter: { number: 3, label: "Chapitre 3", pages: 10 },
  };
  lib.savePage(scan, 10);
  lib.savePage(scan, 4);
  const [e] = lib.history(lib.getLibrary(), "chapters");
  assert.deepEqual([e.page, e.read, e.to, lib.progressOf(e)], [4, true, "/scan/x/scan/vf/3", 1]);
  assert.equal(lib.history(lib.getLibrary()).length, 0);
  lib.removeEntry(e);
  assert.equal(lib.history(lib.getLibrary(), "chapters").length, 0);
});
