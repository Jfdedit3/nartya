import { ACHIEVEMENT_FAMILIES, metrics } from "@/data/achievements";
import { useLibrary } from "@/lib/library";

const hours = (s) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;

export default function AchievementsPage() {
  const { stats, episodes } = useLibrary();
  const values = metrics(stats);
  const show = (family, n) => (family.unit === "seconds" ? hours(n) : n);
  const summary = [
    ["Temps regardé", hours(stats.seconds)],
    ["Épisodes vus", Object.values(episodes).filter((e) => e.watched).length],
    ["Saisons terminées", values.completedSeasons],
    ["Record en un jour", values.bestDayEpisodes],
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <h1 className="text-3xl font-black">Succès</h1>
      <p className="mt-1 text-sm text-muted">Le temps et les succès ne comptent que ce qui est regardé dans le lecteur Nartya.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-2xl font-black">{value}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>
      {ACHIEVEMENT_FAMILIES.map((family) => (
        <section key={family.id} className="mt-8">
          <h2 className="text-lg font-bold">{family.name}</h2>
          <p className="text-sm text-muted">{family.description}</p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {family.tiers.map((tier) => {
              const value = values[family.metric];
              const unlocked = value >= tier.threshold;
              return (
                <div key={tier.level} className={`rounded-xl border bg-surface p-4 text-center ${unlocked ? "border-primary" : "border-border"}`}>
                  <img src={tier.badge} alt="" loading="lazy" className={`mx-auto h-28 object-contain ${unlocked ? "" : "opacity-25 grayscale"}`} />
                  <p className="mt-2 text-sm font-bold">{tier.name}</p>
                  <p className="text-xs text-muted">
                    {unlocked ? "Débloqué" : `${show(family, value)} / ${show(family, tier.threshold)}`}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
