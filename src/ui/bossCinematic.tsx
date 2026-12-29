import { useEffect, useRef, useState } from "react";
import { CINEMATIC_LOAD_TIMEOUT_MS, CINEMATIC_SKIP_DELAY_MS, shouldFallbackCinematic } from "../engine/quarters";

async function waitForCinematicWorker(timeoutMs = 4000): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, timeoutMs);
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  } catch {
    /* private mode or blocked workers */
  }
}

/** Fetch the movie into the runtime cache without blocking play. */
export function warmCinematic(src: string | null | undefined): void {
  if (!src || typeof fetch === "undefined") return;
  void fetch(src).catch(() => undefined);
}

async function cinematicIsCached(src: string): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const hit = await caches.match(src, { ignoreSearch: true });
    if (hit) return true;
    const keys = await caches.keys();
    for (const key of keys) {
      const cache = await caches.open(key);
      if (await cache.match(src, { ignoreSearch: true })) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function BossCinematic({
  src,
  poster,
  sound,
  onDone,
  onFailed,
}: {
  src: string;
  poster?: string | null;
  sound: boolean;
  onDone: () => void;
  onFailed: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const failed = useRef(false);
  const finished = useRef(false);
  const playingRef = useRef(false);
  const [skipVisible, setSkipVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [allowSrc, setAllowSrc] = useState(false);

  function fail() {
    if (failed.current || finished.current) return;
    failed.current = true;
    onFailed();
  }

  function finish() {
    if (failed.current || finished.current) return;
    finished.current = true;
    onDone();
  }

  useEffect(() => {
    const skipTimer = window.setTimeout(() => setSkipVisible(true), CINEMATIC_SKIP_DELAY_MS);
    return () => window.clearTimeout(skipTimer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timeout = 0;

    void (async () => {
      const online = typeof navigator === "undefined" ? true : navigator.onLine;
      if (online) await waitForCinematicWorker();
      const cached = await cinematicIsCached(src);
      if (cancelled) return;
      if (shouldFallbackCinematic({ online, cached })) {
        fail();
        return;
      }
      // Video elements request byte ranges (206). Fetch the full file so CacheFirst can store a 200 for offline replay.
      if (!cached && online) void fetch(src).catch(() => undefined);
      setAllowSrc(true);
      timeout = window.setTimeout(() => {
        const video = videoRef.current;
        if (!playingRef.current && (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA)) fail();
      }, CINEMATIC_LOAD_TIMEOUT_MS);
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [src]);

  useEffect(() => {
    if (!allowSrc) return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = !sound;
    const attempt = video.play();
    if (attempt) {
      void attempt.then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
    }
  }, [allowSrc, sound]);

  return (
    <div className="boss-cinematic" data-testid="boss-cinematic">
      {poster && !playing ? (
        <img className="boss-cinematic-poster" data-testid="boss-cinematic-poster" src={poster} alt="" />
      ) : null}
      <video
        ref={videoRef}
        data-testid="boss-video-player"
        src={allowSrc ? src : undefined}
        poster={poster ?? undefined}
        playsInline
        autoPlay
        muted={!sound}
        preload="auto"
        onPlaying={() => {
          playingRef.current = true;
          setPlaying(true);
          setNeedsTap(false);
        }}
        onEnded={finish}
        onError={() => {
          if (allowSrc) fail();
        }}
      />
      {needsTap ? (
        <button
          type="button"
          className="primary boss-cinematic-play"
          data-testid="cinematic-play"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            video.muted = !sound;
            void video.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
          }}
        >
          Play
        </button>
      ) : null}
      {skipVisible ? (
        <button type="button" className="primary boss-cinematic-skip" data-testid="skip-cutscene" onClick={finish}>
          Skip
        </button>
      ) : null}
    </div>
  );
}
