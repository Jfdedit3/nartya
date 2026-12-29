// Édition « anime » : activée par VITE_NARTYA_EDITION=anime au build.
// Le workflow .github/workflows/build-anime.yml la pose pour Windows et Android.
export const isAnimeEdition = import.meta.env.VITE_NARTYA_EDITION === "anime";

export const EDITION = isAnimeEdition ? "anime" : "standard";