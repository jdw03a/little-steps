import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { speakParts } from "../audio/player";
import type { Content } from "../content/types";
import { statusOf } from "../content/types";
import { applyPlacementFail, applyPlacementPass, nextAnchor, placementShouldStop, probeDecision, type ProbeTrial } from "../engine/placement";
import { generateItem } from "../engine/generate";
import { grade } from "../engine/grade";
import { hashSeed } from "../engine/rng";
import { unlockFrontier } from "../engine/mastery";
import type { ResponseBody } from "../engine/items";
import type { Profile, Settings } from "../model/types";
import { AVATARS, profileToday } from "../model/profile";
import { Picture } from "./picture";
import { AnswerArea, Stimulus } from "./activity";
import { showPromptText } from "./promptText";

const PROFILE_ART = `${import.meta.env.BASE_URL}art/profile/`;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function signSwayStyle(index: number): CSSProperties {
  return {
    ["--i" as string]: index,
    animationDuration: `${3.6 + (index % 5) * 0.2}s`,
  };
}

function SignName({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = "";
      const base = parseFloat(getComputedStyle(el).fontSize) || 16;
      const min = base * 0.6;
      let size = base;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 0.5 && size > min) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    observer?.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [text]);
  return (
    <span ref={ref} className="sign-name">
      {text}
    </span>
  );
}

export function ProfilesScreen({
  profiles,
  onChoose,
  onCreate,
  onGrownups,
  onAbout,
}: {
  profiles: Profile[];
  onChoose: (id: string) => void;
  onCreate: (nickname: string, avatar: string) => void;
  onGrownups: () => void;
  onAbout: () => void;
}) {
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]!);
  const [making, setMaking] = useState(profiles.length === 0);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const leaving = useRef(false);
  const leaveTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (leaveTimer.current != null) window.clearTimeout(leaveTimer.current);
    };
  }, []);

  function choose(id: string) {
    if (leaving.current) return;
    leaving.current = true;
    if (prefersReducedMotion()) {
      onChoose(id);
      return;
    }
    setLeavingId(id);
    leaveTimer.current = window.setTimeout(() => onChoose(id), 350);
  }

  return (
    <div className={`screen profile-picker gateway${leavingId ? " gateway-leaving" : ""}`} data-testid="profile-picker">
      <picture className="gateway-bg" aria-hidden="true">
        <source media="(orientation: portrait) and (max-width: 900px)" srcSet={`${PROFILE_ART}bg-gateway-overlook-portrait.webp`} type="image/webp" />
        <source media="(orientation: portrait) and (max-width: 900px)" srcSet={`${PROFILE_ART}bg-gateway-overlook-portrait.jpg`} type="image/jpeg" />
        <source srcSet={`${PROFILE_ART}bg-gateway-overlook.webp`} type="image/webp" />
        <img src={`${PROFILE_ART}bg-gateway-overlook.jpg`} alt="" />
      </picture>
      <h1 className="gateway-title">
        <img src={`${PROFILE_ART}sign-title.png`} alt="" />
        <span>Little Steps</span>
      </h1>
      {making ? (
        <div className="parchment-layer">
          <form
            className="parchment-panel"
            onSubmit={(event) => {
              event.preventDefault();
              if (!nickname.trim()) return;
              onCreate(nickname.trim().slice(0, 16), avatar);
              setNickname("");
              setMaking(false);
            }}
          >
            <label htmlFor="nick">What should we call you?</label>
            <input id="nick" maxLength={16} value={nickname} onChange={(event) => setNickname(event.target.value)} autoComplete="off" />
            <div className="avatar-grid">
              {AVATARS.map((item) => (
                <button key={item} type="button" className={item === avatar ? "avatar selected" : "avatar"} onClick={() => setAvatar(item)} aria-label={item}>
                  <Picture emoji={item} size={52} />
                </button>
              ))}
            </div>
            <button className="primary" type="submit">
              This is me
            </button>
            {profiles.length > 0 ? (
              <button type="button" className="parchment-back" onClick={() => setMaking(false)}>
                Back
              </button>
            ) : null}
          </form>
        </div>
      ) : (
        <ul className="sign-row">
          {profiles.map((profile, index) => (
            <li key={profile.id}>
              <button
                type="button"
                className={`sign sign-profile${leavingId === profile.id ? " sign-chosen" : ""}`}
                style={signSwayStyle(index)}
                onClick={() => choose(profile.id)}
                aria-label={profile.nickname}
              >
                <img className="sign-art" src={`${PROFILE_ART}sign-profile.png`} alt="" />
                <span className="sign-medallion">
                  <Picture emoji={profile.avatar} size={72} />
                </span>
                <SignName text={profile.nickname} />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="sign sign-add"
              style={signSwayStyle(profiles.length)}
              onClick={() => setMaking(true)}
              aria-label="Add Player"
            >
              <img className="sign-art" src={`${PROFILE_ART}sign-add.png`} alt="" />
              <SignName text="Add Player" />
            </button>
          </li>
        </ul>
      )}
      <div className="gateway-corner">
        <button type="button" className="grownups-btn" onClick={onGrownups}>
          <img src={`${PROFILE_ART}btn-grownups.png`} alt="" />
          <span>Grown-ups</span>
        </button>
        <button type="button" className="about-link" onClick={onAbout}>
          About
        </button>
      </div>
    </div>
  );
}

function Mascot() {
  return (
    <svg className="mascot" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="64" r="40" fill="#FFD15C" stroke="#243044" strokeWidth="4" />
      <circle cx="46" cy="58" r="5" fill="#243044" />
      <circle cx="74" cy="58" r="5" fill="#243044" />
      <path d="M46 74 q14 12 28 0" fill="none" stroke="#243044" strokeWidth="4" strokeLinecap="round" />
      <path d="M60 18 l8 16 h-16 z" fill="#FF8A34" stroke="#243044" strokeWidth="3" />
    </svg>
  );
}

export function HomeScreen({
  content,
  profile,
  settings,
  onPlay,
  onPlacement,
  onSkipAsk,
  onGrownups,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  onPlay: () => void;
  onPlacement: () => void;
  onSkipAsk: () => void;
  onGrownups: () => void;
}) {
  const today = profileToday(profile);
  const needsPlacement = !settings.skip_placement && (profile.placement.math === "pending" || profile.placement.reading === "pending");
  const active = content.skills.filter((skill) => {
    const status = statusOf(profile.skills[skill.id], today);
    return status === "in_progress" || status === "needs_review";
  });
  return (
    <div className="screen">
      <Mascot />
      <h1>Hi, {profile.nickname}!</h1>
      <p className="star-pill">★ {profile.stars_total} stars</p>
      <div className="today">
        {active.slice(0, 4).map((skill) => (
          <span key={skill.id}>{skill.name}</span>
        ))}
        {active.length === 0 ? <span>Ready for a new game</span> : null}
      </div>
      {profile.live ? (
        <button type="button" className="play" data-testid="play-button" onClick={onPlay}>
          Keep playing
        </button>
      ) : needsPlacement ? (
        <button type="button" className="play" data-testid="play-button" onClick={onPlacement}>
          Find my games
        </button>
      ) : (
        <button type="button" className="play" data-testid="play-button" onClick={onPlay}>
          Play
        </button>
      )}
      {needsPlacement ? (
        <button type="button" className="texty" onClick={onSkipAsk}>
          A grown-up can skip this
        </button>
      ) : null}
      <button type="button" className="texty" onClick={onGrownups}>
        Grown-ups
      </button>
    </div>
  );
}

export function RewardScreen({
  nickname,
  stars,
  correct,
  answered,
  onHome,
}: {
  nickname: string;
  stars: number;
  correct: number;
  answered: number;
  onHome: () => void;
}) {
  const line = stars >= 8 ? "You did amazing work!" : stars >= 3 ? "You worked so hard!" : "You tried new things. That is how we learn.";
  return (
    <div className="screen reward" data-testid="reward">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 14 }, (_, index) => (
          <span key={index} style={{ left: `${(index * 7) % 100}%`, animationDelay: `${index * 0.08}s` }} />
        ))}
      </div>
      <h1>You did it, {nickname}!</h1>
      <p className="reward-stars">★ {stars}</p>
      <p>{line}</p>
      <p className="quiet">
        {correct} of {answered} felt good this time.
      </p>
      <div className="sticker-row">
        {Array.from({ length: Math.min(8, Math.max(stars, 1)) }, (_, index) => (
          <Picture key={index} emoji={["⭐", "🌟", "🎈", "🌸", "🍀", "🌈", "🍪", "🦋"][index % 8]} size={64} />
        ))}
      </div>
      <button type="button" className="play" onClick={onHome}>
        All done
      </button>
    </div>
  );
}

export function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen about">
      <h1>About Little Steps</h1>
      <p>Little Steps is a kindergarten math and reading app. It keeps a nickname and an avatar on this device only. There are no accounts, no ads, and no trackers.</p>
      <p>A grown-up PIN only stops a child from opening the progress page. It is not a lock against someone who can use the device.</p>
      <h2>Pictures</h2>
      <p>
        All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0. Source: https://openmoji.org. The license text is included with the pictures in this app. Shapes, ten frames, number strips, and books are drawn by Little Steps.
      </p>
      <h2>Words and skills</h2>
      <p>
        Skills follow the kindergarten Common Core domains. Sight words are the Dolch pre-primer and primer lists as published by sightwords.com. Stories in the app were written for Little Steps.
      </p>
      <h2>Sound</h2>
      <p>
        Every prompt is read aloud. Until you add your own recordings, the browser speaks the words. Letter sounds are marked “Sound helper” and use a phrase such as “sss, as in sun,” because a computer voice is poor at isolated sounds. Drop in a recording and it will play instead.
      </p>
      <p>
        Battle sound effects and path music were made for Little Steps. The credit note is in AUDIO-CREDITS.md.
      </p>
      <button type="button" className="primary" onClick={onBack}>
        Back
      </button>
    </div>
  );
}

export function PlacementScreen({
  content,
  profile,
  settings,
  onChange,
  onDone,
  onStop,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  onChange: (profile: Profile) => void;
  onDone: (profile: Profile) => void;
  onStop: () => void;
}) {
  const today = profileToday(profile);
  const [subject, setSubject] = useState<"math" | "reading">(profile.placement.math === "pending" ? "math" : "reading");
  const [trials, setTrials] = useState<ProbeTrial[]>([]);
  const [seed, setSeed] = useState(1);
  const [note, setNote] = useState("Let us find the games for you.");
  const [between, setBetween] = useState(false);
  const fails = useMemo(() => ({ math: 0, reading: 0 }), []);
  const anchors = content.placement.anchors[subject];
  const placed = new Set(profile.placement.placed);
  const notYet = new Set(profile.placement.not_yet);
  const anchor = nextAnchor(anchors, content.skills, placed, notYet);
  const open = anchors.filter((id) => !placed.has(id) && !notYet.has(id)).length;

  const item = useMemo(() => {
    if (!anchor) return null;
    try {
      return generateItem(content, profile, { skillId: anchor, tier: 2 }, hashSeed(["place", subject, anchor, seed]));
    } catch {
      return null;
    }
  }, [anchor, content, profile, seed, subject]);

  useEffect(() => {
    if (!item || !settings.sound) return;
    void speakParts(item.speak, content.audioById, settings.audio_rate);
  }, [content.audioById, item, settings.audio_rate, settings.sound]);

  function finishSubject(next: Profile, which: "math" | "reading") {
    const placement = { ...next.placement, [which]: "done" as const };
    const updated = { ...next, placement };
    if (which === "math" && updated.placement.reading === "pending") {
      setSubject("reading");
      setTrials([]);
      setBetween(true);
      setNote("Nice work. Reading games are next.");
      onChange(updated);
      return;
    }
    onDone(unlockFrontier(updated, content));
  }

  function onAnswer(response: ResponseBody) {
    if (!item || !anchor) return;
    const correct = grade(item, response);
    const trial: ProbeTrial = { correct, firstTry: trials.length === 0 || true, hinted: false };
    const nextTrials = [...trials, { ...trial, firstTry: true }];
    const decision = probeDecision(nextTrials);
    if (decision === "continue") {
      setTrials(nextTrials);
      setSeed((n) => n + 1);
      setNote(correct ? "Yes!" : "Let us try another.");
      return;
    }
    let next = profile;
    if (decision === "pass") next = applyPlacementPass(profile, anchor, content.skills, content.rules, today);
    else {
      next = applyPlacementFail(profile, anchor, content.skills);
      fails[subject] += 1;
    }
    setTrials([]);
    setSeed((n) => n + 1);
    setNote(decision === "pass" ? "Great game." : "We will find a better fit.");
    const left = content.placement.anchors[subject].filter((id) => {
      const setP = new Set(next.placement.placed);
      const setN = new Set(next.placement.not_yet);
      return !setP.has(id) && !setN.has(id);
    }).length;
    if (placementShouldStop(fails[subject], left)) finishSubject(next, subject);
    else onChange(next);
  }

  if (between) {
    return (
      <div className="screen">
        <h1>{note}</h1>
        <button type="button" className="play" onClick={() => setBetween(false)}>
          Let us go
        </button>
      </div>
    );
  }

  if (!anchor || !item || placementShouldStop(fails[subject], open)) {
    return (
      <div className="screen">
        <h1>All set.</h1>
        <button
          type="button"
          className="play"
          onClick={() => finishSubject(profile, subject)}
        >
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="session">
      <header className="topbar">
        <span className="star-count">{subject === "math" ? "Numbers" : "Words"}</span>
        <button type="button" className="texty" onClick={onStop}>
          Stop
        </button>
      </header>
      <p className="prompt">{note}</p>
      {showPromptText(item, settings.show_prompts !== false) ? (
        <p className="prompt" data-testid="prompt">{item.promptText}</p>
      ) : (
        <p className="sr-only" data-testid="prompt">{item.promptText}</p>
      )}
      {settings.sound ? null : null}
      <Stimulus item={item} />
      <AnswerArea item={item} onAnswer={onAnswer} />
    </div>
  );
}
