import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { getLibrary, setSetting, useLibrary } from "@/lib/library";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

/**
 * Lecteur de l'app. `onError` : flux illisible, à la page de proposer autre chose.
 * `getSegments(durée)` : promesse des génériques à passer.
 * `screen` : ref de l'élément à mettre en plein écran ; il doit survivre au changement d'épisode.
 */
export default function VideoPlayer({ src, hls: isHls, startAt = 0, screen, onError, onNext, onProgress, onEnded, getSegments }) {
  const box = useRef(null);
  const video = useRef(null);
  const hls = useRef(null);
  const hideTimer = useRef(0);
  const latest = useRef({ onError, onProgress, getSegments });
  const startRef = useRef(startAt); // position de départ, lue une seule fois
  const settings = useRef(getLibrary().settings);
  const played = useRef({ last: null, seconds: 0 });
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(settings.current.speed);
  const [levels, setLevels] = useState([]);
  const [level, setLevel] = useState(-1); // -1 : automatique
  const [idle, setIdle] = useState(false);
  const { autoSkip } = useLibrary().settings;
  const [segments, setSegments] = useState([]);
  const [notice, setNotice] = useState(false);
  const skipped = useRef(new Set()); // chaque générique n'est sauté qu'une fois : on peut revenir le voir
  const current = segments.find((s) => time >= s.start && time < s.end - 1);

  useEffect(() => {
    latest.current = { onError, onProgress, getSegments };
  }, [onError, onProgress, getSegments]);

  // Enregistre la position et le temps réellement regardé depuis la dernière fois.
  const report = useCallback((el, force = false) => {
    if (!el || (!played.current.seconds && !force)) return;
    latest.current.onProgress?.({ time: el.currentTime, duration: el.duration, played: played.current.seconds });
    played.current.seconds = 0;
  }, []);

  useEffect(() => {
    const el = video.current;
    el.volume = settings.current.volume;
    // `load()` remet la vitesse à `defaultPlaybackRate`.
    el.defaultPlaybackRate = settings.current.speed;
    el.playbackRate = settings.current.speed;
  }, []);

  useEffect(() => {
    const el = video.current;
    const start = () => el.play().catch(() => {}); // lecture auto refusée : l'utilisateur clique
    if (!isHls) {
      el.src = src;
      if (startRef.current) {
        el.addEventListener("loadedmetadata", () => (el.currentTime = startRef.current), { once: true });
      }
      start();
      return () => {
        report(el);
        el.removeAttribute("src");
        el.load();
      };
    }
    if (!Hls.isSupported()) {
      latest.current.onError();
      return;
    }
    const player = new Hls({ startPosition: startRef.current || -1 });
    hls.current = player;
    const attempts = []; // instants des dernières relances
    player.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      setLevels(data.levels.map((l, index) => ({ index, height: l.height })).filter((l) => l.height));
      start();
    });
    player.on(Hls.Events.ERROR, (_e, data) => {
      if (!data.fatal) return;
      // Une coupure passagère se rattrape ; trois échecs en 30 s, et la page reprend la main.
      const now = Date.now();
      while (attempts.length && now - attempts[0] > 30_000) attempts.shift();
      const recoverable = [Hls.ErrorTypes.MEDIA_ERROR, Hls.ErrorTypes.NETWORK_ERROR].includes(data.type);
      const started = player.levels.length > 0; // sinon le flux lui-même est introuvable
      if (!recoverable || !started || attempts.length >= 2) return latest.current.onError();
      attempts.push(now);
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) player.recoverMediaError();
      else player.startLoad();
    });
    player.loadSource(src);
    player.attachMedia(el);
    return () => {
      report(el);
      hls.current = null;
      player.destroy();
    };
  }, [src, isHls, report]);

  useEffect(() => {
    if (!duration) return;
    let stale = false;
    latest.current
      .getSegments?.(duration)
      .then((found) => !stale && setSegments(found))
      .catch(() => {}); // service injoignable : la lecture continue sans saut
    return () => {
      stale = true;
    };
  }, [duration]);

  const skip = useCallback((segment) => {
    const el = video.current;
    skipped.current.add(segment.type);
    // Un générique qui va jusqu'au bout laisse la vidéo finir : l'épisode suivant s'enchaîne.
    el.currentTime = Math.min(segment.end, el.duration - 0.3);
  }, []);

  useEffect(() => {
    if (!current || !autoSkip || !playing || skipped.current.has(current.type)) return;
    skip(current);
    setNotice(true);
  }, [current, autoSkip, playing, skip]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(false), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setIdle(true), 2500);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const toggle = () => (video.current.paused ? video.current.play().catch(() => {}) : video.current.pause());
  const seek = (to) => {
    const el = video.current;
    if (Number.isFinite(el.duration)) el.currentTime = Math.min(Math.max(0, to), el.duration);
  };
  const changeVolume = (value) => {
    const volume = Math.min(1, Math.max(0, value));
    video.current.volume = volume;
    video.current.muted = false;
    setSetting("volume", volume);
  };
  const fullscreen = () =>
    document.fullscreenElement ? document.exitFullscreen() : (screen?.current || box.current).requestFullscreen().catch(() => {});

  const onKeyDown = (e) => {
    // Les menus et curseurs gardent leurs propres touches.
    if (["SELECT", "INPUT"].includes(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = video.current;
    const actions = {
      " ": toggle,
      k: toggle,
      ArrowLeft: () => seek(el.currentTime - 10),
      ArrowRight: () => seek(el.currentTime + 10),
      ArrowUp: () => changeVolume(el.volume + 0.1),
      ArrowDown: () => changeVolume(el.volume - 0.1),
      m: () => (el.muted = !el.muted),
      f: fullscreen,
    };
    const action = actions[e.key];
    if (!action || (e.key === " " && e.target.tagName === "BUTTON")) return;
    e.preventDefault();
    action();
    wake();
  };

  const hidden = idle && playing;
  const button = "rounded px-2 py-1 text-sm font-semibold hover:bg-white/15";
  const select = "cursor-pointer appearance-none rounded bg-surface-2 px-2 py-1 text-center text-xs font-semibold text-white [color-scheme:dark]";

  return (
    <div
      ref={box}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseMove={wake}
      className={`relative h-full w-full bg-black text-white outline-none ${hidden ? "cursor-none" : ""}`}
    >
      <video
        ref={video}
        className="h-full w-full"
        playsInline
        onClick={toggle}
        onDoubleClick={fullscreen}
        onPlay={() => {
          setPlaying(true);
          wake();
        }}
        onPause={(e) => {
          setPlaying(false);
          played.current.last = null;
          report(e.target);
        }}
        onSeeking={() => (played.current.last = null)}
        onEnded={(e) => {
          report(e.target, true);
          onEnded?.();
        }}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onWaiting={() => setWaiting(true)}
        onTimeUpdate={(e) => {
          const now = e.target.currentTime;
          const { last } = played.current;
          // Un saut n'est pas du visionnage.
          if (last !== null && now > last && now - last < 3) played.current.seconds += now - last;
          played.current.last = e.target.seeking ? null : now;
          setTime(now);
          if (played.current.seconds >= 5) report(e.target);
        }}
        onDurationChange={(e) => setDuration(Number.isFinite(e.target.duration) ? e.target.duration : 0)}
        onProgress={(e) => {
          const ranges = e.target.buffered;
          if (ranges.length) setBuffered(ranges.end(ranges.length - 1));
        }}
        onVolumeChange={(e) => {
          setVolume(e.target.volume);
          setMuted(e.target.muted);
        }}
        onError={() => !isHls && latest.current.onError()}
      />
      {waiting && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-primary" />
        </div>
      )}
      {notice ? (
        <p className="pointer-events-none absolute bottom-24 right-4 rounded-lg bg-black/70 px-4 py-2 text-sm font-semibold">Générique passé</p>
      ) : (
        current && (
          <button
            type="button"
            onClick={() => skip(current)}
            className="absolute bottom-24 right-4 z-10 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-fg"
          >
            Passer le générique
          </button>
        )
      )}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-4 pb-3 pt-10 transition-opacity ${hidden ? "pointer-events-none opacity-0" : ""}`}
      >
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={duration || 1}
          step="any"
          value={Math.min(time, duration || 1)}
          onChange={(e) => seek(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-primary"
          style={{
            background: `linear-gradient(to right, rgb(var(--primary)) ${(time / (duration || 1)) * 100}%, rgb(255 255 255 / .45) 0 ${(buffered / (duration || 1)) * 100}%, rgb(255 255 255 / .2) 0)`,
          }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <button type="button" onClick={toggle} className={button}>{playing ? "Pause" : "Lecture"}</button>
          <button type="button" onClick={() => seek(time - 10)} className={button}>−10 s</button>
          <button type="button" onClick={() => seek(time + 10)} className={button}>+10 s</button>
          <button type="button" onClick={() => (video.current.muted = !muted)} className={button}>
            {muted || volume === 0 ? "Son coupé" : "Son"}
          </button>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => changeVolume(Number(e.target.value))}
            className="w-20 cursor-pointer accent-primary"
          />
          <span className="ml-2 text-xs tabular-nums">{clock(time)} / {clock(duration)}</span>
          <span className="ml-auto flex items-center gap-1">
            {levels.length > 1 && (
              <select
                aria-label="Qualité"
                value={level}
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setLevel(value);
                  if (hls.current) hls.current.currentLevel = value;
                }}
                className={select}
              >
                <option value={-1}>Auto</option>
                {levels.map((l) => (
                  <option key={l.index} value={l.index}>{l.height}p</option>
                ))}
              </select>
            )}
            <select
              aria-label="Vitesse"
              value={speed}
              onChange={(e) => {
                const value = Number(e.target.value);
                setSpeed(value);
                video.current.playbackRate = value;
                setSetting("speed", value);
              }}
              className={select}
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>x{s}</option>
              ))}
            </select>
            {onNext && <button type="button" onClick={onNext} className={button}>Suivant</button>}
            <button type="button" onClick={fullscreen} className={button}>Plein écran</button>
          </span>
        </div>
      </div>
    </div>
  );
}
