import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const clock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

/** Lecteur de l'app. `onError` : flux illisible, à la page de proposer autre chose. */
export default function VideoPlayer({ src, hls: isHls, onError, onNext }) {
  const box = useRef(null);
  const video = useRef(null);
  const hls = useRef(null);
  const hideTimer = useRef(0);
  const fail = useRef(onError);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [levels, setLevels] = useState([]);
  const [level, setLevel] = useState(-1); // -1 : automatique
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    fail.current = onError;
  }, [onError]);

  useEffect(() => {
    const el = video.current;
    const start = () => el.play().catch(() => {}); // lecture auto refusée : l'utilisateur clique
    if (!isHls) {
      el.src = src;
      start();
      return () => {
        el.removeAttribute("src");
        el.load();
      };
    }
    if (!Hls.isSupported()) {
      fail.current();
      return;
    }
    const player = new Hls();
    hls.current = player;
    let recovered = false;
    player.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      setLevels(data.levels.map((l, index) => ({ index, height: l.height })).filter((l) => l.height));
      start();
    });
    player.on(Hls.Events.ERROR, (_e, data) => {
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
        recovered = true;
        player.recoverMediaError();
      } else {
        fail.current();
      }
    });
    player.loadSource(src);
    player.attachMedia(el);
    return () => {
      hls.current = null;
      player.destroy();
    };
  }, [src, isHls]);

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
    video.current.volume = Math.min(1, Math.max(0, value));
    video.current.muted = false;
  };
  const fullscreen = () =>
    document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen().catch(() => {});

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
        onPause={() => setPlaying(false)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onWaiting={() => setWaiting(true)}
        onTimeUpdate={(e) => setTime(e.target.currentTime)}
        onDurationChange={(e) => setDuration(Number.isFinite(e.target.duration) ? e.target.duration : 0)}
        onProgress={(e) => {
          const ranges = e.target.buffered;
          if (ranges.length) setBuffered(ranges.end(ranges.length - 1));
        }}
        onVolumeChange={(e) => {
          setVolume(e.target.volume);
          setMuted(e.target.muted);
        }}
        onError={() => !isHls && fail.current()}
      />
      {waiting && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-primary" />
        </div>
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
