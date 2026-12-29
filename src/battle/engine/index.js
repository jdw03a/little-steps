// Public Battle Engine API for Little Steps
import { createBattleSession, isWebGLAvailable } from "./renderer.js";
import { unlockBattleAudio } from "./audioPlayer.js";
import SKINS from "./data/skins.json";

export { generateFight, selectVariantForUnit } from "./choreography.js";
export { isWebGLAvailable, unlockBattleAudio };

const BATTLE_SFX = [
  "arrow_hit", "bone_rattle", "bone_shatter", "boulder_rumble", "bow_twang", "brute_stomp",
  "finisher_smash", "flame_slash", "footstep", "fox_yip", "ghostfire_cast", "ground_quake",
  "hero_grunt", "hero_hit", "hit_heavy", "hit_light", "lantern_clank", "lantern_swing",
  "lose_sting", "metal_clang", "parry_ping", "rival_taunt", "rock_crumble", "rock_impact",
  "rock_slam", "spectral_blink", "staff_cast", "troll_roar", "victory_sting", "whoosh_heavy",
  "whoosh_light", "wraith_dissolve", "wraith_hit", "wraith_wail",
];

function fallbackResult(config) {
  return { completed: false, skipped: false, outcome: config.outcome || "win", duration: 0, fallbackUsed: true };
}

/**
 * Mounts and plays a PixiJS v8 battle inside `container`.
 * Returns a Promise resolving with { completed, skipped, outcome, duration, fallbackUsed }.
 */
export async function mountBattle(container, config = {}) {
  if (!isWebGLAvailable()) {
    return fallbackResult(config);
  }

  const wrapper = document.createElement("div");
  wrapper.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;background:#0b0e18;";
  container.innerHTML = "";
  container.appendChild(wrapper);

  const stageEl = document.createElement("div");
  stageEl.style.cssText = "width:100%;height:100%;";
  wrapper.appendChild(stageEl);

  let session;
  try {
    session = await createBattleSession(stageEl, config);
  } catch {
    container.innerHTML = "";
    return fallbackResult(config);
  }

  if (config.signal?.aborted) {
    session.destroy();
    container.innerHTML = "";
    return { completed: false, skipped: true, outcome: config.outcome || "win", duration: session.duration, fallbackUsed: false };
  }

  unlockBattleAudio();
  session.audio.unlock();
  const pathDef = SKINS.paths[config.path] || SKINS.paths["number-wilds"];
  try {
    await session.audio.preload(BATTLE_SFX, pathDef.music);
    session.audio.startMusic();
  } catch {
    // Stay silent if audio cannot load; the fight still plays.
  }

  const unlock = () => {
    unlockBattleAudio();
    session.audio.unlock();
  };
  wrapper.addEventListener("pointerdown", unlock, { once: true });

  const skipBtn = document.createElement("button");
  skipBtn.textContent = "Skip ›";
  skipBtn.type = "button";
  skipBtn.className = "battle-engine-skip";
  skipBtn.setAttribute("data-testid", "skip-cutscene");
  skipBtn.style.cssText = "position:absolute;right:18px;bottom:52px;min-width:110px;min-height:48px;padding:10px 20px;border-radius:14px;border:2px solid #f5b82e;background:rgba(16,24,41,0.92);color:#fff4e5;font:800 18px system-ui,sans-serif;cursor:pointer;display:none;z-index:10;";
  wrapper.appendChild(skipBtn);

  const placeSkip = () => {
    const narrow = container.clientWidth > 0 && container.clientWidth < 640;
    wrapper.classList.toggle("battle-engine-narrow", narrow);
    if (narrow) {
      wrapper.style.overflow = "visible";
      wrapper.style.height = "auto";
      wrapper.style.background = "transparent";
      stageEl.style.width = "100%";
      stageEl.style.height = "auto";
      stageEl.style.aspectRatio = "16 / 9";
      skipBtn.style.position = "static";
      skipBtn.style.margin = "10px auto 0";
      skipBtn.style.right = "auto";
      skipBtn.style.bottom = "auto";
    } else {
      wrapper.style.overflow = "hidden";
      wrapper.style.height = "100%";
      wrapper.style.background = "#0b0e18";
      stageEl.style.width = "100%";
      stageEl.style.height = "100%";
      stageEl.style.aspectRatio = "";
      skipBtn.style.position = "absolute";
      skipBtn.style.margin = "0";
      skipBtn.style.right = "18px";
      skipBtn.style.bottom = "52px";
    }
  };
  placeSkip();
  const skipResize = typeof ResizeObserver === "function" ? new ResizeObserver(placeSkip) : null;
  skipResize?.observe(container);

  return new Promise((resolve) => {
    let rafId = 0;
    let skipped = false;
    let settled = false;
    let startMs = performance.now();
    let prevMs = startMs;

    const finish = (wasSkipped) => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(rafId);
      wrapper.removeEventListener("pointerdown", unlock);
      config.signal?.removeEventListener("abort", onAbort);
      skipResize?.disconnect();
      session.destroy();
      resolve({
        completed: !wasSkipped,
        skipped: wasSkipped,
        outcome: config.outcome || "win",
        duration: session.duration,
        fallbackUsed: false
      });
    };

    const onAbort = () => finish(true);
    config.signal?.addEventListener("abort", onAbort);

    skipBtn.addEventListener("click", () => { skipped = true; finish(true); });

    session.reset();
    const tick = (now) => {
      const realT = (now - startMs) / 1000;
      const dt = Math.min(0.05, Math.max(0.004, (now - prevMs) / 1000));
      prevMs = now;
      if (realT >= 2.0 && skipBtn.style.display === "none") skipBtn.style.display = "block";
      session.stepTo(Math.min(realT, session.duration), dt);
      if (realT >= session.duration) {
        finish(false);
        return;
      }
      if (!skipped) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  });
}
