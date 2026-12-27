import { useEffect, useState } from "react";
import { useRestorePlace } from "./placeMemory";
import type { Content, MasteryRules } from "../content/types";
import { speakParts } from "../audio/player";
import {
  moduleMapState,
  planModuleQuestions,
  questionsPerModule,
  starMarks,
  starsFor,
  subjectUnits,
  sunPhase,
  unitOpen,
  unitTestMapState,
  unitTestModules,
  type MapNodeState,
} from "../engine/path";
import { lessonAnchors } from "../engine/conceptLesson";
import { blankQuest, gearOwnedCount, gearReady } from "../engine/quest";
import { sealQueue, sessionSalt } from "../engine/variety";
import { playableGrade, subjectJourney } from "../engine/progress";
import { hashSeed } from "../engine/rng";
import type { LiveSession, Profile, Settings } from "../model/types";
import { profileToday } from "../model/profile";

export function PathHome({
  settings,
  content,
  profile,
  onResume,
  onPick,
  onProgress,
  onHero,
  onGrownups,
}: {
  settings: Settings;
  content: Content;
  profile?: { live?: { kind: string } | null };
  onResume?: () => void;
  onPick: (subject: "Math" | "Reading" | "Logic") => void;
  onProgress: () => void;
  onHero: () => void;
  onGrownups: () => void;
}) {
  useEffect(() => {
    if (!settings.sound) return;
    void speakParts([{ text: "Math, reading, logic, or my progress?" }], content.audioById, settings.audio_rate);
  }, [content.audioById, settings.audio_rate, settings.sound]);
  return (
    <div className="screen" data-testid="path-home">
      <h1>What shall we play?</h1>
      {profile?.live && onResume ? (
        <button type="button" className="play" data-testid="resume-session" onClick={onResume}>
          Resume
        </button>
      ) : null}
      <div className="path-pick">
        <button
          type="button"
          className="path-button math"
          data-testid="pick-math"
          onClick={() => {
            void speakParts([{ text: "Math" }], content.audioById, settings.audio_rate);
            onPick("Math");
          }}
        >
          Math
        </button>
        <button
          type="button"
          className="path-button reading"
          data-testid="pick-reading"
          onClick={() => {
            void speakParts([{ text: "Reading" }], content.audioById, settings.audio_rate);
            onPick("Reading");
          }}
        >
          Reading
        </button>
        <button
          type="button"
          className="path-button logic"
          data-testid="pick-logic"
          onClick={() => {
            void speakParts([{ text: "Logic and puzzles" }], content.audioById, settings.audio_rate);
            onPick("Logic");
          }}
        >
          Logic
        </button>
        <button
          type="button"
          className="path-button progress"
          data-testid="pick-progress"
          aria-label="My Progress"
          onClick={() => {
            void speakParts([{ text: "My progress" }], content.audioById, settings.audio_rate);
            onProgress();
          }}
        >
          My Progress
        </button>
        <button type="button" className="path-button logic" data-testid="open-hero" onClick={onHero}>
          Hero
        </button>
      </div>
      <button type="button" className="texty" onClick={onGrownups}>
        Grown-ups
      </button>
    </div>
  );
}

export function MapScreen({
  content,
  profile,
  settings,
  subject,
  onBack,
  onStart,
  onLocked,
  onChoose,
  onConcept,
  onUnitCheck,
  onShop,
  preview,
  embedded,
  restoreId,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  subject: "Math" | "Reading" | "Logic";
  onBack: () => void;
  onStart: (live: LiveSession) => void;
  onLocked: (message: string) => void;
  onChoose: (moduleId: string) => void;
  onConcept?: (lessonId: string) => void;
  onUnitCheck?: (unitId: string) => void;
  onShop?: () => void;
  preview?: boolean;
  embedded?: boolean;
  restoreId?: string;
}) {
  useRestorePlace(restoreId);
  const today = profileToday(profile);
  const journey = subjectJourney(content.grades, subject, content.modules, content.units, profile.modules, profile.units, content.rules);
  const units = subjectUnits(content.units, subject, playableGrade(journey));
  const lessonAt = new Map(
    lessonAnchors(
      units.flatMap((unit) => unit.modules.map((id) => ({ id, skillId: content.moduleById[id]?.skill_id ?? "" }))),
      content.conceptLessons,
    ).map((anchor) => [anchor.moduleId, content.conceptLessons.find((lesson) => lesson.id === anchor.lessonId)!]),
  );
  const [note, setNote] = useState("");
  return (
    <div className="screen map-screen" data-testid="progress-map">
      <header className="topbar">
        {embedded ? <span /> : (
          <button type="button" className="texty" onClick={onBack}>
            Back
          </button>
        )}
        <h1>{subject}</h1>
        <button type="button" className="texty" data-testid="open-shop" onClick={() => onShop?.()}>{profile.quest?.gold ?? 0} gold</button>
      </header>
      {note ? <p className="easier" data-testid="map-note">{note}</p> : null}
      <div className="trail">
        {units.map((unit, unitIndex) => {
          const test = unitTestMapState(content.units, unit, profile.modules, profile.units, today);
          return (
            <section key={unit.id} className="trail-unit">
              <h2>{unit.name}</h2>
              <p className="gear-line" data-testid="gear-line">{gearOwnedCount(unit, profile.quest ?? blankQuest())}/{unit.modules.length} gear ready <button type="button" className="secondary" data-testid="visit-shop" onClick={() => onShop?.()}>Visit Shop</button></p>
              <div className="trail-unit-tools">
                {lessonAt.get(unit.modules[0] ?? "") ? (
                  <button
                    type="button"
                    className="lesson-marker"
                    data-testid="lesson-play"
                    data-place={lessonAt.get(unit.modules[0]!)!.id}
                    aria-label={`Watch ${lessonAt.get(unit.modules[0]!)!.title}`}
                    onClick={() => onConcept?.(lessonAt.get(unit.modules[0]!)!.id)}
                  >
                    <span aria-hidden="true">▶</span>
                    {lessonAt.get(unit.modules[0]!)!.title}
                  </button>
                ) : null}
                {!settings.skip_placement && !profile.units[unit.id]?.passed ? (
                  <button
                    type="button"
                    className="unit-check"
                    data-testid="unit-check"
                    data-place={`check:${unit.id}`}
                    aria-label={`What do I know in ${unit.name}?`}
                    onClick={() => openCheck(unit)}
                  >
                    <span aria-hidden="true">🔍</span>
                    What do I know?
                  </button>
                ) : null}
              </div>
              {unit.modules.map((id, index) => {
                const mod = content.moduleById[id]!;
                const node = moduleMapState(content.units, unit, id, profile.modules, profile.units);
                const progress = profile.modules[id];
                const filled = node.state === "completed" ? starsFor(progress?.best_score ?? 0, content.rules) : 0;
                const side = (unitIndex + index) % 2 === 0 ? "left" : "right";
                const firstOfSkill = index === 0 || content.moduleById[unit.modules[index - 1]!]?.skill_id !== mod.skill_id;
                const concept = id === unit.modules[0] ? undefined : lessonAt.get(id);
                return (
                  <div key={id} className="trail-slot">
                    {concept ? (
                      <div className="trail-lesson">
                        <button
                          type="button"
                          className="lesson-marker"
                          data-testid="lesson-play"
                          data-place={concept.id}
                          aria-label={`Watch ${concept.title}`}
                          onClick={() => onConcept?.(concept.id)}
                        >
                          <span aria-hidden="true">▶</span>
                          {concept.title}
                        </button>
                      </div>
                    ) : null}
                  <div className={`trail-stop ${side}`}>
                    {firstOfSkill ? <p className="skill-label">{content.skillById[mod.skill_id]?.name}</p> : null}
                    <button
                      type="button"
                      className={`node node-${node.state}`}
                      data-testid={`node-${node.state}`}
                      data-place={id}
                      onClick={() => openModule(node, id)}
                    >
                      <span className="node-mark" data-testid={`stars-${filled}`}>
                        <span className="star-filled">{"★".repeat(filled)}</span>
                        <span className="star-empty">{"☆".repeat(3 - filled)}</span>
                        {progress?.challenge_badge ? <span className="challenge-badge" data-testid="challenge-badge">⚡</span> : null}
                        {progress?.tested_out ? <span className="tested-out" data-testid="tested-out">🔍</span> : null}
                      </span>
                      <span>{node.state === "locked" ? "🔒 " : ""}{mod.format_label}</span>
                    </button>
                  </div>
                  </div>
                );
              })}
              <button
                type="button"
                className={`checkpoint checkpoint-${test.state}`}
                data-testid={`checkpoint-${test.state}`}
                data-place={`test:${unit.id}`}
                onClick={() => openTest(test, unit.id, unit.name)}
              >
                <span>{test.state === "completed" ? "🚩" : "🏰"}</span>
                <span>{unit.name} check</span>
              </button>
            </section>
          );
        })}
      </div>
    </div>
  );

  function openCheck(unit: { id: string; name: string; modules: string[] }) {
    if (!preview && profile.units[unit.id]?.passed) return;
    const full = content.units.find((item) => item.id === unit.id)!;
    const state = unitTestMapState(content.units, full, profile.modules, profile.units, today);
    if (!preview && !unitOpen(content.units, full, profile.units)) {
      const message = `Finish ${state.blockedBy ?? "the checkpoint"} first.`;
      void speakParts([{ text: message }], content.audioById, settings.audio_rate);
      setNote(message);
      return;
    }
    void speakParts([{ text: "What do I know?" }], content.audioById, settings.audio_rate);
    onUnitCheck?.(unit.id);
  }

  function openModule(node: { state: MapNodeState; blockedBy?: string }, moduleId: string) {
    if (preview) {
      onChoose(moduleId);
      return;
    }
    if (node.state === "locked") {
      const blocker = node.blockedBy ? content.moduleById[node.blockedBy]?.name ?? node.blockedBy : "the one before";
      const message = `Finish ${blocker} first.`;
      void speakParts([{ text: message }], content.audioById, settings.audio_rate);
      setNote(message);
      onLocked(message);
      return;
    }
    onChoose(moduleId);
  }

  function openTest(node: { state: MapNodeState; blockedBy?: string }, unitId: string, unitName: string) {
    const unitForGear = content.units.find((item) => item.id === unitId)!;
    if (!preview && !gearReady(unitForGear, profile.quest ?? blankQuest())) {
      const message = "Buy this unit's gear in the shop first.";
      void speakParts([{ text: message }], content.audioById, settings.audio_rate);
      setNote(message);
      return;
    }
    if (preview) {
      const sources = unitTestModules(unitForGear, content.modules);
      const count = questionsPerModule(sources.length, content.rules);
      const queue = sealQueue(content, profile, sources.flatMap((mod) => planModuleQuestions(mod, count, false).map((item) => ({ ...item, reason: "unit-test" as const }))), content.rules, sessionSalt(unitId));
      const minutes = settings.unit_test_minutes || content.rules.unit_test.minutes;
      onStart({ ...emptyLive("unit-test", queue), unit_id: unitId, deadline_ms: Date.now() + minutes * 60 * 1000, parentTest: true });
      return;
    }
    if (node.state === "locked") {
      const blocker = node.blockedBy ? content.moduleById[node.blockedBy]?.name ?? node.blockedBy : "the games";
      const message = `Finish ${blocker} first.`;
      void speakParts([{ text: message }], content.audioById, settings.audio_rate);
      setNote(message);
      onLocked(message);
      return;
    }
    if (profile.live?.kind === "unit-test" && profile.live.unit_id === unitId) {
      onStart(profile.live);
      return;
    }
    if (node.state === "rest") {
      const message = "Let's practice and try again tomorrow!";
      void speakParts([{ text: message }], content.audioById, settings.audio_rate);
      setNote(message);
      onLocked(message);
      return;
    }
    if (node.state === "completed") {
      void speakParts([{ text: `${unitName} is done.` }], content.audioById, settings.audio_rate);
      return;
    }
    const unit = content.units.find((item) => item.id === unitId)!;
    const sources = unitTestModules(unit, content.modules);
    const count = questionsPerModule(sources.length, content.rules);
    const queue = sealQueue(content, profile, sources.flatMap((mod) => planModuleQuestions(mod, count, false).map((item) => ({ ...item, reason: "unit-test" as const }))), content.rules, sessionSalt(unitId));
    const minutes = settings.unit_test_minutes || content.rules.unit_test.minutes;
    onStart({
      ...emptyLive("unit-test", queue),
      unit_id: unitId,
      deadline_ms: Date.now() + minutes * 60 * 1000,
    });
  }

}

function emptyLive(kind: LiveSession["kind"], queue: LiveSession["queue"], moduleId?: string): LiveSession {
  return {
    id: `s-${hashSeed([kind, moduleId ?? "", Date.now()])}`,
    kind,
    queue,
    index: 0,
    stars: 0,
    correct: 0,
    answered: 0,
    points: [],
    missed: [],
    misses_in_a_row: 0,
    review_tallies: {},
    started_ms: Date.now(),
    module_id: moduleId,
  };
}

export function LessonScreen({
  content,
  settings,
  moduleId,
  canSkip,
  onSkip,
  onTry,
}: {
  content: Content;
  settings: Settings;
  moduleId: string;
  canSkip: boolean;
  onSkip: () => void;
  onTry: () => void;
}) {
  const lesson = content.lessons[moduleId];
  const text = lesson?.lines.map((line) => line.text).join(" ") ?? "Let's learn this.";
  useEffect(() => {
    if (!settings.sound) return;
    const parts = (lesson?.lines ?? [{ text }]).map((line) => ({ text: line.text, clipId: line.clip_id }));
    void speakParts(parts, content.audioById, settings.audio_rate);
  }, [content.audioById, lesson, settings.audio_rate, settings.sound, text]);
  return (
    <div className="screen lesson" data-testid="lesson">
      <h1>{lesson?.title ?? "Lesson"}</h1>
      {(lesson?.lines ?? []).map((line) => (
        <p key={line.text} className="lesson-line">
          {line.text}
        </p>
      ))}
      <div className="card example">
        <p>{lesson?.example.text}</p>
        <p className="giant">{lesson?.example.emoji ?? "⭐"}</p>
      </div>
      <p>Try it with me. I will help.</p>
      <button type="button" className="primary" data-testid="try-with-me" onClick={onTry}>
        Try it with me
      </button>
      {canSkip ? (
        <button type="button" className="texty" data-testid="skip-lesson" onClick={onSkip}>
          Skip the lesson
        </button>
      ) : null}
      <button type="button" className="speaker" onClick={() => void speakParts([{ text }], content.audioById, settings.audio_rate)}>
        ▶ Hear it
      </button>
    </div>
  );
}

export function SunTimer({ startedMs, minutes }: { startedMs: number; minutes: number }) {
  const phase = sunPhase(startedMs, Date.now(), minutes);
  const x = 14 + phase * 72;
  const y = 18 + phase * phase * 48;
  const words = phase < 0.34 ? "The sun is still high" : phase < 0.7 ? "The sun is getting lower" : "The sun is almost down";
  return (
    <div className="sky" data-testid="sun-timer" aria-label={words}>
      <div className="sun" style={{ left: `${x}%`, top: `${y}%` }} />
      <div className="hills" />
      <p className="sr-only">{words}</p>
    </div>
  );
}

export function PracticeResult({
  points,
  passed,
  best,
  rules,
  onAgain,
  onMap,
  onReplay,
}: {
  points: number;
  passed: boolean;
  best: number;
  rules: MasteryRules;
  onAgain: () => void;
  onMap: () => void;
  onReplay?: () => void;
}) {
  return (
    <div className="screen" data-testid="practice-result">
      <h1>{passed ? "Module complete!" : "Let's try that again."}</h1>
      <p className="reward-stars">{starMarks(Math.max(points, best), rules, passed || best >= rules.module.pass_points)}</p>
      <p>
        You scored {points} out of 10. {passed ? `Best is ${best}.` : "Eight points finishes this game. We can use the easier hints."}
      </p>
      {passed ? null : (
        <button type="button" className="primary" onClick={onAgain}>
          Try again, a little easier
        </button>
      )}
      {onReplay ? (
        <button type="button" className="secondary" data-testid="replay-battle" onClick={onReplay}>
          Replay Battle
        </button>
      ) : null}
      <button type="button" className="secondary" onClick={onMap}>
        Back to the map
      </button>
    </div>
  );
}

export function UnitFail({
  names,
  onPractice,
  onMap,
}: {
  names: { id: string; name: string }[];
  onPractice: (moduleId: string) => void;
  onMap: () => void;
}) {
  return (
    <div className="screen" data-testid="unit-fail">
      <h1>Let's practice and try again tomorrow!</h1>
      <p>These games need another visit. They will glow on the map.</p>
      <div className="choice-grid cols-1">
        {names.map((item) => (
          <button key={item.id} type="button" className="choice" onClick={() => onPractice(item.id)}>
            {item.name}
          </button>
        ))}
      </div>
      <button type="button" className="primary" onClick={onMap}>
        Back to the map
      </button>
    </div>
  );
}
