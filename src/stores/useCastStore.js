import { create } from "zustand";
import {
  castAvailable,
  discoverCastDevices,
  addCastHost,
  getCastDiagnostics,
  startCast as apiStart,
  castControl,
  stopCast as apiStop,
  onCastDevices,
  onCastStatus,
} from "@/api/cast";

const KNOWN_HOSTS_KEY = "nartya-cast-manual-hosts";

/** Appareils déjà vus : [{ ip, name }]. Les anciennes entrées sont de simples adresses. */
function readKnownHosts() {
  try {
    const list = JSON.parse(localStorage.getItem(KNOWN_HOSTS_KEY) || "[]");
    if (!Array.isArray(list)) return [];
    return list
      .map((h) => (typeof h === "string" ? { ip: h, name: null } : h))
      .filter((h) => typeof h?.ip === "string");
  } catch {
    return [];
  }
}

function rememberHosts(hosts) {
  if (!hosts.length) return;
  try {
    const ips = new Set(hosts.map((h) => h.ip));
    const list = [...hosts, ...readKnownHosts().filter((h) => !ips.has(h.ip))].slice(0, 5);
    localStorage.setItem(KNOWN_HOSTS_KEY, JSON.stringify(list));
  } catch {
    /* stockage indisponible : l'ajout reste valable pour la session */
  }
}

const rememberFound = (devices) =>
  rememberHosts(devices.filter((d) => !d.manual).map((d) => ({ ip: d.host, name: d.name })));

const ENDED_MESSAGES = {
  "media-error": "La TV n'a pas pu lire cette vidéo.",
  "device-closed": "La TV a mis fin au cast.",
  error: "La connexion avec la TV a été perdue.",
};

export const useCastStore = create((set, get) => ({
  available: castAvailable(),
  devices: [],
  status: null,
  deviceId: null,
  connecting: false,
  diagnostics: null,
  lastError: null,
  // La TV n'a pas su lire la source en cours : { deviceId, at }, pour en relancer une autre.
  mediaFailure: null,
  _subscribed: false,

  init: () => {
    if (!get().available || get()._subscribed) return;
    set({ _subscribed: true });
    onCastDevices((devices) => {
      set({ devices });
      rememberFound(devices);
    });
    onCastStatus((status) => {
      if (status?.ended) {
        const { deviceId, status: prev } = get();
        const mediaError = status.reason === "media-error" && deviceId;
        set({
          status: null,
          deviceId: null,
          connecting: false,
          lastError: mediaError ? null : ENDED_MESSAGES[status.reason] || null,
          mediaFailure: mediaError ? { deviceId, at: prev?.currentTime || 0 } : null,
        });
      } else {
        set({ status, deviceId: status?.deviceId || get().deviceId, connecting: false });
      }
    });
  },

  discover: async () => {
    if (!get().available) return;
    get().init();
    const devices = await discoverCastDevices();
    set({ devices });
    rememberFound(devices);
    // Joints directement : beaucoup de box et de TV laissent passer la recherche une fois sur deux.
    for (const { ip, name } of readKnownHosts()) {
      if (!devices.some((d) => d.host === ip)) addCastHost(ip, name);
    }
  },

  addHost: async (ip) => {
    const res = await addCastHost(ip);
    if (res.success && !readKnownHosts().some((h) => h.ip === ip)) rememberHosts([{ ip, name: null }]);
    return res;
  },

  loadDiagnostics: async () => set({ diagnostics: await getCastDiagnostics() }),

  cast: async (deviceId, media) => {
    set({ connecting: true, lastError: null });
    const res = await apiStart(deviceId, media);
    if (!res.success) set({ connecting: false });
    else set({ deviceId });
    return res;
  },

  clearError: () => set({ lastError: null }),
  clearMediaFailure: () => set({ mediaFailure: null }),

  play: () => castControl("play"),
  pause: () => castControl("pause"),
  seek: (seconds) => castControl("seek", seconds),
  setVolume: (level) => castControl("volume", level),
  setMuted: (muted) => castControl("mute", muted),

  stop: async () => {
    await apiStop();
    set({ status: null, deviceId: null, connecting: false });
  },

  isCasting: () => !!get().deviceId,
}));
