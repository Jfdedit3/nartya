import { useEffect, useState } from "react";
import { getPlanning } from "@/api/proxy";
import AnimeCard, { CARD_GRID } from "@/components/AnimeCard";
import { useLibrary } from "@/lib/library";

const today = () => (new Date().getDay() + 6) % 7; // lundi = 0, comme le site

export default function PlanningPage() {
  const { anime } = useLibrary();
  const [days, setDays] = useState(null);
  const [day, setDay] = useState(today);
  const [mine, setMine] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getPlanning().then(setDays).catch((e) => setError(String(e.message || e)));
  }, []);

  const followed = (slug) => anime[slug]?.favorite || anime[slug]?.status;
  const releases = (days?.[day]?.releases || []).filter((r) => !mine || followed(r.slug));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <h1 className="text-3xl font-black">Planning</h1>
      {error && <p className="mt-6 text-red-400">{error}</p>}
      {!days && !error && <p className="mt-6 text-muted">Chargement…</p>}
      {days && (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {days.map((d, i) => (
              <button
                key={d.name}
                onClick={() => setDay(i)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${i === day ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
              >
                {d.name}
              </button>
            ))}
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-primary" />
              Seulement mes animes
            </label>
          </div>
          {releases.length === 0 && <p className="mt-8 text-muted">Aucune sortie ce jour-là.</p>}
          <div className={`mt-6 ${CARD_GRID}`}>
            {releases.map((r, i) => (
              <AnimeCard key={`${r.slug}-${i}`} to={`/anime/${r.slug}`} title={r.title} cover={r.cover}>
                <p>{r.info}</p>
                <p>{[r.time, r.lang, r.state].filter(Boolean).join(" · ")}</p>
              </AnimeCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
