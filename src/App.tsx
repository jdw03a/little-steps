import { useEffect, useMemo, useRef, useState } from "react";
import { setPreferredVoice } from "./audio/player";
import { loadContent } from "./content/load";
import { hashPin, verifyPin } from "./storage/pin";
import { loadDB, saveDB } from "./storage/db";
import type { Database, Profile } from "./model/types";
import { migrateProfile, newProfile, profileToday } from "./model/profile";
import { defaultSettings, type LiveSession } from "./model/types";
import { unlockFrontier } from "./engine/mastery";
import { abandonUnitTest, exerciseQuestionCount, planModuleQuestions, planPracticeQuestions, questionsPerModule, unitTestModules, weakestModules } from "./engine/path";
import { sealQueue, sessionSalt } from "./engine/variety";
import { payBossRetry, restAfterBoss } from "./engine/quest";
import { AboutScreen, ProfilesScreen } from "./ui/home";
import { ParentScreen } from "./ui/parent";
import { SessionScreen } from "./ui/session";
import { conceptForModule, entryChoice } from "./engine/conceptLesson";
import { ProgressScreen } from "./ui/progress";
import { ConceptPlayer, ModuleChoice } from "./ui/conceptPlayer";
import { LessonScreen, PracticeResult, UnitFail } from "./ui/trail";
import { WorldHub } from "./ui/worldHub";
import { WorldMapScreen, quarterReadyMessage } from "./ui/worldMap";
import { BossGateScreen } from "./ui/bossGate";
import { planQuarterQuestions } from "./engine/quarters";
import { UnitCheckScreen } from "./ui/unitCheck";
import { UnitQuestScreen } from "./ui/unitQuest";
import { passUnitIfModulesComplete } from "./engine/unitCheck";
import { playSfx } from "./audio/sfx";
import { battleLoadout, monsterForSubject } from "./battle/catalog";
import { mapBattleOutcome } from "./battle/outcome";
import { HeroShop } from "./ui/heroShop";
import { BattleCutscene } from "./ui/battle";
import { recalledBattle } from "./battle/lastBattle";
import { rememberChild } from "./ui/placeMemory";

type Subject = "Math" | "Reading" | "Logic";
type View =
  | { name: "profiles" }
  | { name: "home" }
  | { name: "progress" }
  | { name: "map"; subject: Subject }
  | { name: "unit-quest"; unitId: string; subject: Subject; chime?: boolean }
  | { name: "unit-pass"; unitId: string; subject: Subject }
  | { name: "boss-gate"; quarter: number; subject?: Subject; preview?: boolean; parentProfile?: Profile }
  | { name: "choice"; moduleId: string; subject: Subject; unitId: string }
  | { name: "concept"; lessonId: string; subject: Subject; unitId: string; moduleId: string }
  | { name: "lesson"; moduleId: string; subject: Subject; unitId: string }
  | { name: "unit-check"; subject: Subject; unitId: string }
  | { name: "shop" }
  | { name: "boss-choice"; subject: Subject; unitId: string; missed: string[] }
  | { name: "parent-play"; mode: "session" | "concept" | "check"; subject: Subject; profile: Profile; lessonId?: string; unitId?: string }
  | { name: "session"; subject: Subject; unitId?: string }
  | { name: "practice-result"; subject: Subject; moduleId: string; points: number; passed: boolean; best: number }
  | { name: "unit-fail"; subject: Subject; unitId: string }
  | { name: "pin"; next: "parent" | "skip" }
  | { name: "parent" }
  | { name: "about" };

export function App() {
  const content = useMemo(() => loadContent(), []);
  const [db, setDb] = useState<Database | null>(null);
  const dbRef = useRef<Database | null>(null);
  const [view, setView] = useState<View>({ name: "profiles" });
  const [pinOk, setPinOk] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const debug = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("debug") === "1" || window.location.hash.includes("debug=1");
  }, []);

  useEffect(() => {
    setPreferredVoice(db?.parent.settings.voice_uri ?? null);
  }, [db?.parent.settings.voice_uri]);

  useEffect(() => {
    void loadDB().then((loaded) => {
      const profiles = loaded.profiles.map((profile) => migrateProfile(profile, content));
      const next = { ...loaded, parent: { ...loaded.parent, settings: { ...defaultSettings(), ...loaded.parent.settings } }, profiles };
      dbRef.current = next;
      setDb(next);
      if (profiles.some((profile, index) => profile !== loaded.profiles[index])) void saveDB(next);
      const active = profiles.find((profile) => profile.id === next.active_id);
      if (active?.live?.kind === "unit-test" && active.live.deadline_ms && Date.now() > active.live.deadline_ms && active.live.unit_id && !active.live.parentTest) {
        const today = profileToday(active);
        const progress = abandonUnitTest(active.units[active.live.unit_id], today, next.parent.settings.unit_retry_days);
        const updated = { ...active, live: null, units: { ...active.units, [active.live.unit_id]: progress } };
        const saved = { ...next, profiles: next.profiles.map((profile) => (profile.id === active.id ? updated : profile)) };
        dbRef.current = saved;
        setDb(saved);
        void saveDB(saved);
      }
      setView({ name: "profiles" });
    });
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  function commit(next: Database) {
    dbRef.current = next;
    setDb(next);
    void saveDB(next);
  }

  function toggleSound() {
    const current = dbRef.current;
    if (!current) return;
    commit({ ...current, parent: { ...current.parent, settings: { ...current.parent.settings, sound: !current.parent.settings.sound } } });
  }

  function updateProfile(id: string, recipe: (profile: Profile) => Profile) {
    const current = dbRef.current;
    if (!current) return;
    commit({
      ...current,
      profiles: current.profiles.map((profile) => (profile.id === id ? recipe(profile) : profile)),
    });
  }

  if (!db) return <p className="loading">Little Steps is getting ready…</p>;
  const profile = db.profiles.find((item) => item.id === db.active_id) ?? null;
  const helper = debug || db.parent.settings.show_helper;

  function unitIdForModule(moduleId: string): string | undefined {
    return content.units.find((unit) => unit.modules.includes(moduleId))?.id;
  }

  function startPractice(child: Profile, moduleId: string, easier: boolean, subject: Subject, unitId?: string) {
    const mod = content.moduleById[moduleId];
    if (!mod) return;
    const scored = exerciseQuestionCount(dbRef.current?.parent.settings ?? defaultSettings(), content.rules);
    const live: LiveSession = {
      id: `p-${Date.now()}`,
      kind: "practice",
      queue: sealQueue(content, child, planPracticeQuestions(mod, content.rules, easier, scored), content.rules, sessionSalt(moduleId)),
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
      easier,
      scored_count: scored,
    };
    const prev = child.modules[moduleId] ?? { lesson_done: true, best_score: 0, complete: false, runs: 0, review: null };
    updateProfile(child.id, (current) => ({ ...current, live, modules: { ...current.modules, [moduleId]: { ...prev, lesson_done: true } } }));
    setView({ name: "session", subject, unitId: unitId ?? unitIdForModule(moduleId) });
  }

  function startUnitTest(child: Profile, unitId: string, subject: Subject) {
    const unit = content.units.find((item) => item.id === unitId);
    if (!unit) return;
    const picked = unitTestModules(unit, content.modules);
    const count = questionsPerModule(picked.length, content.rules);
    const queue = sealQueue(content, child, picked.flatMap((mod) => planModuleQuestions(mod, count, false).map((item) => ({ ...item, reason: "unit-test" as const }))), content.rules, sessionSalt(unit.id));
    const minutes = dbRef.current?.parent.settings.unit_test_minutes || content.rules.unit_test.minutes;
    const live: LiveSession = {
      id: `u-${Date.now()}`,
      kind: "unit-test",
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
      unit_id: unit.id,
      deadline_ms: Date.now() + minutes * 60 * 1000,
    };
    updateProfile(child.id, (current) => ({ ...current, live }));
    setView({ name: "session", subject, unitId });
  }

  function startGuided(child: Profile, moduleId: string, subject: Subject, unitId?: string) {
    const mod = content.moduleById[moduleId];
    if (!mod) return;
    const live: LiveSession = {
      id: `g-${Date.now()}`,
      kind: "lesson",
      queue: planModuleQuestions(mod, content.lessons[moduleId]?.guided_count ?? 2, true).map((item) => ({ ...item, reason: "lesson" as const })),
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
      easier: true,
    };
    updateProfile(child.id, (current) => ({ ...current, live }));
    setView({ name: "session", subject, unitId: unitId ?? unitIdForModule(moduleId) });
  }

  return (
    <div className="app">
      {offline ? <p className="offline">You are offline. Little Steps still works.</p> : null}
      {view.name === "profiles" ? (
        <ProfilesScreen
          profiles={db.profiles}
          onChoose={(id) => {
            commit({ ...db, active_id: id });
            setView({ name: "home" });
          }}
          onCreate={(nickname, avatar) => {
            const today = new Date();
            const y = today.getFullYear();
            const m = String(today.getMonth() + 1).padStart(2, "0");
            const d = String(today.getDate()).padStart(2, "0");
            const child = newProfile(content, nickname, avatar, `${y}-${m}-${d}`);
            commit({ ...db, profiles: [...db.profiles, child], active_id: child.id });
            setView({ name: "home" });
          }}
          onGrownups={() => (pinOk ? setView({ name: "parent" }) : setView({ name: "pin", next: "parent" }))}
          onAbout={() => setView({ name: "about" })}
        />
      ) : null}
      {view.name === "home" && profile ? (
        <WorldHub
          content={content}
          profile={profile}
          onResume={() => {
            const subject = (content.moduleById[profile.live?.module_id ?? ""]?.subject ?? content.units.find((unit) => unit.id === profile.live?.unit_id)?.subject ?? "Math") as Subject;
            const unitId = profile.live?.unit_id ?? (profile.live?.module_id ? unitIdForModule(profile.live.module_id) : undefined);
            setView({ name: "session", subject, unitId });
          }}
          onPick={(subject) => setView({ name: "map", subject })}
          onHero={() => setView({ name: "shop" })}
          onParent={() => (pinOk ? setView({ name: "parent" }) : setView({ name: "pin", next: "parent" }))}
          onSwitchProfile={() => setView({ name: "profiles" })}
        />
      ) : null}
      {view.name === "progress" && profile ? (
        <ProgressScreen
          content={content}
          profile={profile}
          settings={db.parent.settings}
          mode="child"
          onBack={() => setView({ name: "home" })}
          onHero={() => setView({ name: "shop" })}
          onProfile={(next) => updateProfile(next.id, () => next)}
        />
      ) : null}
      {view.name === "map" && profile ? (
        <WorldMapScreen
          content={content}
          profile={profile}
          settings={db.parent.settings}
          focusSubject={view.subject}
          onBack={() => setView({ name: "home" })}
          onChoose={(unitId) => {
            rememberChild(view.subject, unitId);
            setView({ name: "unit-quest", unitId, subject: view.subject });
          }}
          onBoss={(quarter) => setView({ name: "boss-gate", quarter, subject: view.subject })}
          onShop={() => setView({ name: "shop" })}
          onParent={() => (pinOk ? setView({ name: "parent" }) : setView({ name: "pin", next: "parent" }))}
        />
      ) : null}
      {view.name === "boss-gate" && (view.parentProfile ?? profile) ? (
        <BossGateScreen
          content={content}
          profile={view.parentProfile ?? profile!}
          settings={db.parent.settings}
          quarter={view.quarter}
          realm={view.subject ?? "Math"}
          preview={view.preview}
          blocked={view.preview ? null : quarterReadyMessage(content, view.parentProfile ?? profile!, view.quarter, view.subject ?? "Math")}
          onChange={(next) => {
            if (view.preview) setView({ ...view, parentProfile: next });
            else updateProfile(next.id, () => next);
          }}
          onStart={() => {
            const child = view.parentProfile ?? profile!;
            const realm = view.subject ?? "Math";
            const queue = sealQueue(content, child, planQuarterQuestions(content, view.quarter, 12, realm), content.rules, sessionSalt(`quarter-${realm}-${view.quarter}`));
            const live: LiveSession = {
              id: `q-${Date.now()}`,
              kind: "unit-test",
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
              quarter: view.quarter,
              quarterRealm: realm,
              parentTest: view.preview,
            };
            if (view.preview) {
              setView({ name: "parent-play", mode: "session", subject: realm, profile: { ...child, live } });
              return;
            }
            updateProfile(child.id, (current) => ({ ...current, live }));
            setView({ name: "session", subject: view.subject ?? "Math" });
          }}
          onArmory={() => setView({ name: "shop" })}
          onBack={() => setView(view.preview ? { name: "parent" } : { name: "map", subject: view.subject ?? "Math" })}
        />
      ) : null}
      {view.name === "unit-quest" && profile ? (
        <UnitQuestScreen
          content={content}
          profile={profile}
          settings={db.parent.settings}
          unitId={view.unitId}
          chime={view.chime}
          onBack={() => setView({ name: "map", subject: view.subject })}
          onPretest={() => setView({ name: "unit-check", subject: view.subject, unitId: view.unitId })}
          onExercise={(moduleId) => setView({ name: "choice", moduleId, subject: view.subject, unitId: view.unitId })}
          onUnitTest={() => startUnitTest(profile, view.unitId, view.subject)}
        />
      ) : null}
      {view.name === "unit-pass" && profile ? (
        <BattleCutscene
          kind="victory"
          monster={{ name: monsterForSubject(view.subject).name, emoji: "" }}
          illustrated={monsterForSubject(view.subject)}
          loadout={battleLoadout(profile.quest)}
          outcome={mapBattleOutcome(true, true)}
          line={mapBattleOutcome(true, true).message}
          settings={db.parent.settings}
          audio={content.audioById}
          units={content.units}
          unitId={view.unitId}
          onDone={() => setView({ name: "map", subject: view.subject })}
          onToggleSound={toggleSound}
        />
      ) : null}
      {view.name === "choice" && profile ? (
        <ModuleChoice
          title={content.moduleById[view.moduleId]?.name ?? "This game"}
          conceptTitle={entryChoice(view.moduleId, content.moduleById[view.moduleId]?.skill_id, content.conceptLessons, !!content.lessons[view.moduleId]).conceptTitle}
          quickTip={!!content.lessons[view.moduleId]}
          onWatch={
            conceptForModule(content.conceptLessons, view.moduleId, content.moduleById[view.moduleId]?.skill_id)
              ? () => setView({ name: "concept", lessonId: conceptForModule(content.conceptLessons, view.moduleId, content.moduleById[view.moduleId]?.skill_id)!.id, subject: view.subject, unitId: view.unitId, moduleId: view.moduleId })
              : undefined
          }
          onTip={() => setView({ name: "lesson", moduleId: view.moduleId, subject: view.subject, unitId: view.unitId })}
          onPlay={() => startPractice(profile, view.moduleId, false, view.subject, view.unitId)}
          onBack={() => setView({ name: "unit-quest", unitId: view.unitId, subject: view.subject })}
        />
      ) : null}
      {view.name === "concept" && profile ? (
        <ConceptPlayer
          lesson={content.conceptLessons.find((lesson) => lesson.id === view.lessonId)!}
          content={content}
          settings={db.parent.settings}
          onClose={() => setView({ name: "choice", moduleId: view.moduleId, subject: view.subject, unitId: view.unitId })}
          onWatched={() =>
            updateProfile(profile.id, (current) => ({
              ...current,
              concept_watched: { ...current.concept_watched, [view.lessonId]: { watched: true } },
            }))
          }
        />
      ) : null}
      {view.name === "lesson" && profile ? (
        <LessonScreen
          content={content}
          settings={db.parent.settings}
          moduleId={view.moduleId}
          canSkip={!!profile.modules[view.moduleId]?.lesson_done}
          onSkip={() => startPractice(profile, view.moduleId, false, view.subject, view.unitId)}
          onTry={() => startGuided(profile, view.moduleId, view.subject, view.unitId)}
        />
      ) : null}
      {view.name === "practice-result" && profile ? (
        <PracticeResult
          points={view.points}
          passed={view.passed}
          best={view.best}
          rules={content.rules}
          onAgain={() => startPractice(profile, view.moduleId, true, view.subject)}
          onMap={() => setView({ name: "map", subject: view.subject })}
          onReplay={() => setReplaying(true)}
        />
      ) : null}
      {view.name === "unit-fail" && profile ? (
        <UnitFail
          names={weakestModules(profile.units[view.unitId]?.history.at(-1)?.missed ?? [])
            .slice(0, 3)
            .map((id) => ({ id, name: content.moduleById[id]?.name ?? id }))}
          onPractice={(moduleId) => startPractice(profile, moduleId, true, view.subject)}
          onMap={() => setView({ name: "map", subject: view.subject })}
        />
      ) : null}
      {view.name === "unit-check" && profile ? (
        <UnitCheckScreen
          content={content}
          profile={profile}
          settings={db.parent.settings}
          unitId={view.unitId}
          helper={helper}
          onDone={(next) => {
            const unit = content.units.find((item) => item.id === view.unitId);
            const marked = unit ? passUnitIfModulesComplete(next, unit) : { profile: next, newlyPassed: false };
            updateProfile(marked.profile.id, () => marked.profile);
            if (marked.newlyPassed) setView({ name: "unit-pass", unitId: view.unitId, subject: view.subject });
            else setView({ name: "unit-quest", unitId: view.unitId, subject: view.subject });
          }}
          onExit={(next) => {
            updateProfile(next.id, () => next);
            setView({ name: "unit-quest", unitId: view.unitId, subject: view.subject });
          }}
        />
      ) : null}
      {view.name === "session" && profile ? (
        <SessionScreen
          content={content}
          profile={profile}
          settings={db.parent.settings}
          helper={helper}
          onToggleSound={toggleSound}
          onChange={(next) => updateProfile(next.id, () => next)}
          onFinish={(next, outcome) => {
            updateProfile(next.id, () => next);
            if (outcome.kind === "lesson" && outcome.moduleId) {
              startPractice(next, outcome.moduleId, false, view.subject, view.unitId);
              return;
            }
            if (outcome.kind === "unit-test" && outcome.quarter) {
              setView({ name: "map", subject: view.subject });
              return;
            }
            if (outcome.kind === "unit-test" && outcome.unitId) {
              if (outcome.passed) setView({ name: "map", subject: view.subject });
              else setView({ name: "boss-choice", subject: view.subject, unitId: outcome.unitId, missed: outcome.missed ?? [] });
              return;
            }
            if (outcome.kind === "practice" && outcome.moduleId) {
              const unitId = view.unitId ?? unitIdForModule(outcome.moduleId);
              playSfx("star", db.parent.settings.sound);
              if (unitId) setView({ name: "unit-quest", unitId, subject: view.subject, chime: true });
              else setView({ name: "map", subject: view.subject });
              return;
            }
            setView({ name: "map", subject: view.subject });
          }}
          onExit={() => {
            if (view.unitId) setView({ name: "unit-quest", unitId: view.unitId, subject: view.subject });
            else setView({ name: "map", subject: view.subject });
          }}
        />
      ) : null}
      {view.name === "shop" && profile ? (
        <HeroShop content={content} profile={profile} settings={db.parent.settings} onChange={(next) => updateProfile(next.id, () => next)} onBack={() => setView({ name: "home" })} onToggleSound={toggleSound} />
      ) : null}
      {view.name === "boss-choice" && profile ? (
        <div className="screen" data-testid="boss-retry">
          <p className="narrator" data-testid="narrator">{content.quest.lines.retry}</p>
          {(profile.quest?.gold ?? 0) >= (content.rules.quest?.bossRetryGoldCost ?? 150) ? (
            <button type="button" className="primary" data-testid="pay-retry" onClick={() => {
              updateProfile(profile.id, (current) => payBossRetry(current, view.unitId, content.rules.quest?.bossRetryGoldCost ?? 150));
              setView({ name: "map", subject: view.subject });
            }}>
              Pay {content.rules.quest?.bossRetryGoldCost ?? 150} gold to retry now!
            </button>
          ) : null}
          <button type="button" className="secondary" data-testid="rest-tomorrow" onClick={() => {
            updateProfile(profile.id, (current) => restAfterBoss(current, view.missed));
            setView({ name: "map", subject: view.subject });
          }}>
            Rest until tomorrow
          </button>
        </div>
      ) : null}
      {view.name === "parent-play" ? (
        <div className="parent-play">
          <div className="parent-test-banner" data-testid="parent-test-banner">
            <span>Parent Test Mode — progress is not saved</span>
            <button type="button" data-testid="parent-test-back" onClick={() => setView({ name: "parent" })}>Back to Parent</button>
          </div>
          {view.mode === "session" ? (
            <SessionScreen
              content={content}
              profile={view.profile}
              settings={db.parent.settings}
              helper={helper}
              onToggleSound={toggleSound}
              onChange={(next) => setView({ ...view, profile: next })}
              onFinish={() => setView({ name: "parent" })}
              onExit={() => setView({ name: "parent" })}
            />
          ) : null}
          {view.mode === "concept" && view.lessonId ? (
            <ConceptPlayer
              lesson={content.conceptLessons.find((lesson) => lesson.id === view.lessonId)!}
              content={content}
              settings={db.parent.settings}
              onClose={() => setView({ name: "parent" })}
              onWatched={() => undefined}
            />
          ) : null}
          {view.mode === "check" && view.unitId ? (
            <UnitCheckScreen
              content={content}
              profile={view.profile}
              settings={db.parent.settings}
              unitId={view.unitId}
              helper={helper}
              saving={false}
              onDone={() => setView({ name: "parent" })}
              onExit={() => setView({ name: "parent" })}
            />
          ) : null}
        </div>
      ) : null}
      {view.name === "pin" ? (
        <PinGate
          hasPin={!!db.parent.pin}
          onCancel={() => setView(profile ? { name: "home" } : { name: "profiles" })}
          onSuccess={async (pin) => {
            if (!db.parent.pin) {
              const record = await hashPin(pin);
              commit({ ...dbRef.current!, parent: { ...dbRef.current!.parent, pin: record } });
            } else {
              const ok = await verifyPin(pin, db.parent.pin);
              if (!ok) return false;
            }
            setPinOk(true);
            if (view.next === "skip" && profile) {
              const skipped = unlockFrontier(
                { ...profile, placement: { ...profile.placement, math: "skipped", reading: "skipped" } },
                content,
              );
              updateProfile(profile.id, () => skipped);
              commit({
                ...dbRef.current!,
                parent: { ...dbRef.current!.parent, settings: { ...dbRef.current!.parent.settings, skip_placement: true } },
              });
              setView({ name: "home" });
            } else setView({ name: "parent" });
            return true;
          }}
        />
      ) : null}
      {view.name === "parent" ? (
        <ParentScreen
          content={content}
          db={db}
          onSettings={(settings) => commit({ ...db, parent: { ...db.parent, settings } })}
          onProfile={(next) => {
            updateProfile(next.id, () => next);
          }}
          onReplace={(next) => commit(next)}
          onBack={() => setView(profile ? { name: "home" } : { name: "profiles" })}
          onTest={(action) => {
            if (!profile) return;
            const child = structuredClone(profile);
            if (action.kind === "quarter") {
              setView({ name: "boss-gate", quarter: Number(action.id), subject: action.subject, preview: true, parentProfile: structuredClone(profile) });
              return;
            }
            if (action.kind === "lesson") {
              setView({ name: "parent-play", mode: "concept", subject: action.subject, profile: child, lessonId: action.id });
              return;
            }
            if (action.kind === "check") {
              setView({ name: "parent-play", mode: "check", subject: action.subject, profile: child, unitId: action.id });
              return;
            }
            if (action.kind === "boss" && action.live) {
              setView({ name: "parent-play", mode: "session", subject: action.subject, profile: { ...child, live: { ...action.live, parentTest: true } } });
              return;
            }
            if (action.kind === "boss") {
              const unit = content.units.find((item) => item.id === action.id);
              if (!unit) return;
              const picked = unitTestModules(unit, content.modules);
              const count = questionsPerModule(picked.length, content.rules);
              const queue = sealQueue(content, child, picked.flatMap((mod) => planModuleQuestions(mod, count, false).map((item) => ({ ...item, reason: "unit-test" as const }))), content.rules, sessionSalt(unit.id));
              const minutes = db.parent.settings.unit_test_minutes || content.rules.unit_test.minutes;
              setView({
                name: "parent-play",
                mode: "session",
                subject: action.subject,
                profile: {
                  ...child,
                  live: {
                    id: `parent-${Date.now()}`,
                    kind: "unit-test",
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
                    unit_id: unit.id,
                    deadline_ms: Date.now() + minutes * 60 * 1000,
                    parentTest: true,
                  },
                },
              });
              return;
            }
            const mod = content.moduleById[action.id];
            if (!mod) return;
            setView({
              name: "parent-play",
              mode: "session",
              subject: action.subject,
              profile: {
                ...child,
                live: {
                  id: `parent-${Date.now()}`,
                  kind: "practice",
                  queue: sealQueue(content, child, planPracticeQuestions(mod, content.rules, false, exerciseQuestionCount(db.parent.settings, content.rules)), content.rules, sessionSalt(mod.id)),
                  index: 0,
                  stars: 0,
                  correct: 0,
                  answered: 0,
                  points: [],
                  missed: [],
                  misses_in_a_row: 0,
                  review_tallies: {},
                  started_ms: Date.now(),
                  module_id: mod.id,
                  parentTest: true,
                  scored_count: exerciseQuestionCount(db.parent.settings, content.rules),
                },
              },
            });
          }}
        />
      ) : null}
      {view.name === "about" ? <AboutScreen onBack={() => setView(profile ? { name: "home" } : { name: "profiles" })} /> : null}
      {replaying && recalledBattle() ? (
        <div className="replay-layer">
          <BattleCutscene
            kind={recalledBattle()!.outcome.result === "win" ? "victory" : "defeat"}
            monster={{ name: recalledBattle()!.monster.name, emoji: "" }}
            illustrated={recalledBattle()!.monster}
            loadout={recalledBattle()!.loadout}
            outcome={recalledBattle()!.outcome}
            line={recalledBattle()!.outcome.message}
            settings={db.parent.settings}
            audio={content.audioById}
            units={content.units}
            unitId={recalledBattle()!.unitId}
            unitBattle={recalledBattle()!.unitBattle}
            onDone={() => setReplaying(false)}
            onToggleSound={toggleSound}
          />
        </div>
      ) : null}
      <p className="sr-only">Today for the active child is {profile ? profileToday(profile) : "not started"}.</p>
    </div>
  );
}

function PinGate({
  hasPin,
  onCancel,
  onSuccess,
}: {
  hasPin: boolean;
  onCancel: () => void;
  onSuccess: (pin: string) => Promise<boolean>;
}) {
  const [digits, setDigits] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState(hasPin ? "Enter the grown-up PIN." : "Choose a 4-digit PIN.");
  const [busy, setBusy] = useState(false);

  async function push(digit: string) {
    if (busy) return;
    const next = (digits + digit).slice(0, 4);
    setDigits(next);
    if (next.length < 4) return;
    if (!hasPin && !first) {
      setFirst(next);
      setDigits("");
      setMessage("Type the same PIN again.");
      return;
    }
    if (!hasPin && first && next !== first) {
      setFirst(null);
      setDigits("");
      setMessage("Those did not match. Choose a PIN again.");
      return;
    }
    setBusy(true);
    setMessage("One moment…");
    const ok = await onSuccess(next);
    setBusy(false);
    if (!ok) {
      setDigits("");
      setMessage("That PIN did not match. Try again.");
    }
  }

  return (
    <div className="screen pin">
      <h1>Grown-ups</h1>
      <p>{message}</p>
      <div className="pin-dots" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <span key={index} className={index < digits.length ? "on" : ""} />
        ))}
      </div>
      <div className="pad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => (
          <button key={digit} type="button" onClick={() => void push(digit)}>
            {digit}
          </button>
        ))}
      </div>
      <button type="button" className="texty" onClick={() => setDigits((value) => value.slice(0, -1))}>
        Delete
      </button>
      <button type="button" className="texty" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
