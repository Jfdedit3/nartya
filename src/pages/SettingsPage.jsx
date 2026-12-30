import { useState } from "react";
import { exportLibrary, importLibrary, setSetting, useLibrary } from "@/lib/library";

const box = "mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4";
const button = "cursor-pointer rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm font-semibold hover:border-primary";

export default function SettingsPage() {
  const { settings } = useLibrary();
  const [message, setMessage] = useState("");

  const save = () => {
    const url = URL.createObjectURL(new Blob([exportLibrary()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "nartya-sauvegarde.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const restore = async (e) => {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    const text = await file.text();
    input.value = "";
    if (!window.confirm("Remplacer toutes tes données actuelles par cette sauvegarde ?")) return;
    setMessage(importLibrary(text) ? "Sauvegarde restaurée." : "Ce fichier n'est pas une sauvegarde Nartya.");
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <h1 className="text-3xl font-black">Paramètres</h1>

      <h2 className="mt-8 text-lg font-bold">Lecture</h2>
      <label className={`${box} cursor-pointer`}>
        <input
          type="checkbox"
          checked={settings.autoNext}
          onChange={(e) => setSetting("autoNext", e.target.checked)}
          className="accent-primary"
        />
        Lancer l'épisode suivant automatiquement
      </label>
      <label className={`${box} cursor-pointer`}>
        <input
          type="checkbox"
          checked={settings.autoSkip}
          onChange={(e) => setSetting("autoSkip", e.target.checked)}
          className="accent-primary"
        />
        <span>
          Passer les génériques automatiquement
          <span className="block text-xs text-muted">Horaires fournis par AniList et AniSkip, quand ils existent. Désactivé : un bouton le propose.</span>
        </span>
      </label>
      <div className={box}>
        <span className="mr-auto">Langue préférée</span>
        {["vostfr", "vf"].map((lang) => (
          <button
            key={lang}
            onClick={() => setSetting("lang", lang)}
            className={settings.lang === lang ? "rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-fg" : button}
          >
            {lang.toUpperCase()}
          </button>
        ))}
      </div>

      <h2 className="mt-8 text-lg font-bold">Mes données</h2>
      <p className="mt-1 text-sm text-muted">Favoris, listes, historique et succès restent sur cet ordinateur.</p>
      <div className={box}>
        <button onClick={save} className={button}>Exporter une sauvegarde</button>
        <label className={button}>
          Restaurer une sauvegarde
          <input type="file" accept="application/json,.json" onChange={restore} className="hidden" />
        </label>
        {message && <span className="text-sm text-muted">{message}</span>}
      </div>
    </div>
  );
}
