import assert from "node:assert/strict";
import { test } from "node:test";
import { locate, numberedSeasons, pickMedia, readSegments, regularRank } from "../src/lib/skip.js";

const media = (idMal, episodes) => ({ idMal, episodes });

test("une saison du site peut réunir deux fiches", () => {
  const chain = [media(1, 11), media(2, 12)];
  assert.deepEqual(locate(chain, [], 11), { mal: 1, episode: 11 });
  assert.deepEqual(locate(chain, [], 14), { mal: 2, episode: 3 });
});

test("une longue série peut être découpée en sagas", () => {
  assert.deepEqual(locate([media(21, null)], [61], 4), { mal: 21, episode: 65 });
});

test("un décalage entre le site et les fiches ne donne rien", () => {
  assert.equal(locate([media(1, 13), media(2, 12)], [12], 1), null);
  assert.equal(locate([media(1, 12)], [12], 1), null);
});

test("seules les saisons numérotées comptent, dans l'ordre", () => {
  const seasons = ["saison2", "saison1", "saison1hs", "saison2-2", "film", "saison10"].map((saison) => ({ saison }));
  assert.deepEqual(numberedSeasons(seasons).map((s) => s.saison), ["saison1", "saison2", "saison2-2", "saison10"]);
});

test("les épisodes spéciaux ne décalent pas les autres", () => {
  const episodes = ["Épisode 1", "Épisode 1.5", "Épisode 2"].map((label) => ({ label }));
  assert.deepEqual([1, 2, 3].map((n) => regularRank(episodes, n)), [1, 0, 2]);
});

test("le titre doit être exactement le même", () => {
  const list = [
    { format: "MOVIE", title: { romaji: "86" }, synonyms: [] },
    { format: "TV", title: { romaji: "86 Part 2", english: null }, synonyms: [] },
    { format: "TV", title: { romaji: "86: Eighty Six", english: null }, synonyms: [] },
  ];
  assert.equal(pickMedia(list, ["86 Eighty-Six"]), list[2]);
  assert.equal(pickMedia(list, ["Autre"]), null);
});

test("les horaires d'un autre montage sont écartés", () => {
  const r = (skipType, startTime, endTime, episodeLength) => ({ skipType, interval: { startTime, endTime }, episodeLength });
  assert.deepEqual(readSegments([r("op", 1, 90, 1500), r("mixed-op", 10, 100, 1420), r("ed", 1330, 1425, 1420)], 1421), [
    { type: "op", start: 10, end: 100 },
    { type: "ed", start: 1330, end: 1421 },
  ]);
});
