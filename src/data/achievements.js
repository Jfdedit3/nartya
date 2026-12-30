import nightOwl1 from "@/assets/achievements/night_owl_1.png";
import nightOwl2 from "@/assets/achievements/night_owl_2.png";
import nightOwl3 from "@/assets/achievements/night_owl_3.png";
import marathon1 from "@/assets/achievements/marathon_1.png";
import marathon2 from "@/assets/achievements/marathon_2.png";
import marathon3 from "@/assets/achievements/marathon_3.png";
import watchTime1 from "@/assets/achievements/watch_time_1.png";
import watchTime2 from "@/assets/achievements/watch_time_2.png";
import watchTime3 from "@/assets/achievements/watch_time_3.png";
import completion1 from "@/assets/achievements/completion_1.png";
import completion2 from "@/assets/achievements/completion_2.png";
import completion3 from "@/assets/achievements/completion_3.png";

/** `metric` : compteur renvoyé par `metrics()`. */
export const ACHIEVEMENT_FAMILIES = [
  {
    id: "night_owl",
    name: "Oiseau de nuit",
    description: "Termine des épisodes après minuit.",
    metric: "nightEpisodes",
    unit: "episodes",
    tiers: [
      { level: 1, name: "Veilleur", threshold: 1, badge: nightOwl1 },
      { level: 2, name: "Noctambule", threshold: 10, badge: nightOwl2 },
      { level: 3, name: "Maître de l'éclipse", threshold: 50, badge: nightOwl3 },
    ],
  },
  {
    id: "marathon",
    name: "Flamme du marathon",
    description: "Bats ton record d'épisodes réellement vus en une journée.",
    metric: "bestDayEpisodes",
    unit: "episodes",
    tiers: [
      { level: 1, name: "Étincelle", threshold: 3, badge: marathon1 },
      { level: 2, name: "Brasier", threshold: 5, badge: marathon2 },
      { level: 3, name: "Feu légendaire", threshold: 8, badge: marathon3 },
    ],
  },
  {
    id: "watch_time",
    name: "Le temps s'écoule",
    description: "Cumule du temps de visionnage vérifié.",
    metric: "trustedSeconds",
    unit: "seconds",
    tiers: [
      { level: 1, name: "Première heure", threshold: 3_600, badge: watchTime1 },
      { level: 2, name: "Hors du temps", threshold: 18_000, badge: watchTime2 },
      { level: 3, name: "Éternité", threshold: 43_200, badge: watchTime3 },
    ],
  },
  {
    id: "completion",
    name: "Jusqu'au bout",
    description: "Termine des saisons complètes.",
    metric: "completedSeasons",
    unit: "seasons",
    tiers: [
      { level: 1, name: "Premier voyage", threshold: 1, badge: completion1 },
      { level: 2, name: "Pèlerin", threshold: 5, badge: completion2 },
      { level: 3, name: "Gardien du torii", threshold: 20, badge: completion3 },
    ],
  },
];

/** Compteurs tirés des statistiques locales. */
export const metrics = (stats) => ({
  nightEpisodes: stats.nights,
  bestDayEpisodes: Math.max(0, ...Object.values(stats.days)),
  trustedSeconds: stats.seconds,
  completedSeasons: Object.keys(stats.seasons).length,
});
