import { useState } from "react";
import AnimeCard, { CARD_GRID } from "@/components/AnimeCard";
import { STATUSES, useLibrary } from "@/lib/library";

const TABS = { favorite: "Favoris", ...STATUSES };

export default function MyListPage() {
  const { anime } = useLibrary();
  const [tab, setTab] = useState("favorite");
  const inTab = (name) =>
    Object.entries(anime)
      .filter(([, a]) => (name === "favorite" ? a.favorite : a.status === name))
      .sort((a, b) => b[1].at - a[1].at);
  const items = inTab(tab);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <h1 className="text-3xl font-black">Ma liste</h1>
      <div className="mt-5 flex flex-wrap gap-2">
        {Object.entries(TABS).map(([name, label]) => (
          <button
            key={name}
            onClick={() => setTab(name)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${name === tab ? "bg-primary text-primary-fg" : "border border-border bg-surface hover:border-primary"}`}
          >
            {label} ({inTab(name).length})
          </button>
        ))}
      </div>
      {items.length === 0 && <p className="mt-8 text-muted">Rien ici pour l'instant. Ajoute un anime depuis sa fiche.</p>}
      <div className={`mt-6 ${CARD_GRID}`}>
        {items.map(([slug, a]) => (
          <AnimeCard key={slug} to={`/anime/${slug}`} title={a.title} cover={a.cover} />
        ))}
      </div>
    </div>
  );
}
