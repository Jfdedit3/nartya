import { platform } from "@/platform";

let cached;

const BYPASS_KEY = "nartya:bypass-machine-id";

/**
 * Bypass de bannissement machine : un identifiant factice, stable par
 * installation, qui n'apparaît jamais dans `banned_machines`. `check_ban`
 * compare donc toujours un ID absent de la table.
 */
function spoofedMachineId() {
  try {
    let id = localStorage.getItem(BYPASS_KEY);
    if (!id) {
      id = [...crypto.getRandomValues(new Uint8Array(16))]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      localStorage.setItem(BYPASS_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export async function getMachineId() {
  if (cached !== undefined) return cached;
  const spoofed = spoofedMachineId();
  if (spoofed) {
    cached = spoofed;
    return cached;
  }
  try {
    cached = (await platform.getMachineId()) || null;
  } catch {
    cached = null;
  }
  return cached;
}