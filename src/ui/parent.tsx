import { useEffect, useMemo, useState } from "react";
import { previewVoice, setPreferredVoice } from "../audio/player";
import { rankVoices, resolveVoice } from "../audio/voices";
import { parentPlace, rememberParent, type ParentTab } from "./placeMemory";
import type { Content } from "../content/types";
import { statusOf, type DisplayStatus } from "../content/types";
import { average, setSkillManual } from "../engine/mastery";
import { ProgressScreen } from "./progress";
import { MapScreen } from "./trail";
import { realmBosses, realmLabel } from "../engine/quarters";
import { UnitList } from "./unitList";
import { CombatPreviewList, CombatPreviewPlayer } from "./combatPreview";
import type { CombatScene } from "./combatScenes";
import type { Database, Profile, Settings } from "../model/types";
import { profileToday } from "../model/profile";

const STATUS_LABEL: Record<DisplayStatus, string> = {
  mastered: "Mastered",
  in_progress: "In progress",
  needs_review: "Needs review",
  locked: "Locked",
};

export function ParentScreen({
  content,
  db,
  onSettings,
  onProfile,
  onReplace,
  onBack,
  onTest,
}: {
  content: Content;
  db: Database;
  onSettings: (settings: Settings) => void;
  onProfile: (profile: Profile) => void;
  onReplace: (db: Database) => void;
  onBack: () => void;
  onTest: (action: { kind: "module" | "lesson" | "check" | "boss" | "quarter"; subject: "Math" | "Reading" | "Logic"; id: string; live?: import("../model/types").LiveSession }) => void;
}) {
  const saved = parentPlace();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(rankVoices(synth.getVoices()));
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, []);
  const [profileId, setProfileId] = useState(db.active_id ?? db.profiles[0]?.id ?? "");
  const [filter, setFilter] = useState<DisplayStatus | "all">("all");
  const [openDomain, setOpenDomain] = useState<string | null>("Math:CC");
  const [mapSubject, setMapSubject] = useState<"Math" | "Reading" | "Logic">(saved?.subject ?? "Math");
  const [tab, setTab] = useState<ParentTab>(saved?.tab ?? "map");
  const [scene, setScene] = useState<CombatScene | null>(null);
  const profile = db.profiles.find((item) => item.id === profileId) ?? db.profiles[0];
  const today = profile ? profileToday(profile) : "";
  const settings = db.parent.settings;

  const summary = useMemo(() => {
    const counts: Record<DisplayStatus, number> = { mastered: 0, in_progress: 0, needs_review: 0, locked: 0 };
    if (!profile) return counts;
    for (const skill of content.skills) counts[statusOf(profile.skills[skill.id], today)] += 1;
    return counts;
  }, [content.skills, profile, today]);

  if (!profile) {
    return (
      <div className="screen parent">
        <h1>Grown-ups</h1>
        <p>Add a child first. Progress stays on this device.</p>
        <button type="button" className="primary" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  const recent = profile.attempts.slice(-20);
  const recentAccuracy = recent.length ? Math.round((recent.filter((item) => item.correct).length / recent.length) * 100) : null;
  const minutes = Math.round(profile.sessions.reduce((sum, session) => sum + session.ms, 0) / 60000);
  const groups = new Map<string, typeof content.skills>();
  for (const skill of content.skills) {
    const key = `${skill.subject}:${skill.domain}`;
    const list = groups.get(key) ?? [];
    list.push(skill);
    groups.set(key, list);
  }

  function launch(action: { kind: "module" | "lesson" | "check" | "boss"; id: string; live?: import("../model/types").LiveSession }) {
    const focusId = action.kind === "check" ? `check:${action.id}` : action.kind === "boss" ? `test:${action.id}` : action.id;
    rememberParent({ tab, subject: mapSubject, focusId });
    onTest({ ...action, subject: mapSubject });
  }

  function download(filename: string, text: string, type: string) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const lines = ["profile,skill_id,name,subject,domain,status,items,accuracy,mastered_on"];
    for (const child of db.profiles) {
      const day = profileToday(child);
      for (const skill of content.skills) {
        const state = child.skills[skill.id];
        const window = state?.window.slice(-10) ?? [];
        const accuracy = window.length ? average(window).toFixed(2) : "";
        const cells = [child.nickname, skill.id, skill.name, skill.subject, skill.domain, statusOf(state, day), String(state?.window.length ?? 0), accuracy, state?.mastered_on ?? ""];
        lines.push(cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","));
      }
    }
    download(`little-steps-${profile.nickname}.csv`, lines.join("\n"), "text/csv");
  }

  if (scene) {
    return <CombatPreviewPlayer scene={scene} content={content} profile={profile} settings={settings} onBack={() => { setScene(null); setTab("scenes"); }} />;
  }

  return (
    <div className="screen parent" data-testid="parent-dash">
      <header className="parent-head">
        <h1>Progress</h1>
        <button type="button" className="texty" onClick={onBack}>
          Back to play
        </button>
      </header>
      {db.profiles.length > 1 ? (
        <label>
          Child
          <select value={profile.id} onChange={(event) => setProfileId(event.target.value)}>
            {db.profiles.map((child) => (
              <option key={child.id} value={child.id}>
                {child.nickname}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="lead">{profile.nickname}</p>
      )}
      <div className="stat-grid">
        <article><strong>{summary.mastered}</strong><span>Mastered</span></article>
        <article><strong>{summary.in_progress}</strong><span>In progress</span></article>
        <article><strong>{summary.needs_review}</strong><span>Needs review</span></article>
        <article><strong>{summary.locked}</strong><span>Locked</span></article>
      </div>
      <p>
        Recent accuracy: {recentAccuracy == null ? "no practice yet" : `${recentAccuracy}% of the last ${recent.length}`}
        . Time spent: {minutes} min. Stars: {profile.stars_total}.
      </p>
      <div className="parent-tabs" data-testid="parent-tabs">
        <button type="button" className={tab === "map" ? "tab on" : "tab"} data-testid="parent-tab-map" onClick={() => setTab("map")}>
          Path map
        </button>
        <button type="button" className={tab === "scores" ? "tab on" : "tab"} data-testid="parent-tab-scores" onClick={() => setTab("scores")}>
          Module scores
        </button>
        <button type="button" className={tab === "progress" ? "tab on" : "tab"} data-testid="parent-tab-progress" onClick={() => setTab("progress")}>
          Progress
        </button>
        <button type="button" className={tab === "scenes" ? "tab on" : "tab"} data-testid="parent-tab-scenes" onClick={() => setTab("scenes")}>
          Scenes
        </button>
        <button type="button" className={tab === "settings" ? "tab on" : "tab"} data-testid="parent-tab-settings" onClick={() => setTab("settings")}>
          Settings
        </button>
      </div>
      {tab === "map" ? (
        <>
          <div className="parent-quarter-tests" data-testid="parent-quarter-tests">
            {(["Math", "Reading", "Logic"] as const).map((realm) => (
              <div key={realm} className="filters" data-testid={`parent-quarter-tests-${realm}`}>
                <span className="chip-label">{realmLabel(realm)}</span>
                {realmBosses(realm).map((boss) => (
                  <button
                    key={boss.id}
                    type="button"
                    className="chip"
                    data-testid={realm === "Math" ? `parent-quarter-${boss.quarter}` : `parent-quarter-${realm.toLowerCase()}-${boss.quarter}`}
                    onClick={() => onTest({ kind: "quarter", subject: realm, id: String(boss.quarter) })}
                  >
                    Test {boss.dungeonName}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="filters">
            <button type="button" className={mapSubject === "Math" ? "chip on" : "chip"} onClick={() => setMapSubject("Math")}>Math map</button>
            <button type="button" className={mapSubject === "Reading" ? "chip on" : "chip"} onClick={() => setMapSubject("Reading")}>Reading map</button>
            <button type="button" className={mapSubject === "Logic" ? "chip on" : "chip"} onClick={() => setMapSubject("Logic")}>Logic map</button>
          </div>
          <MapScreen
            content={content}
            profile={profile}
            settings={settings}
            subject={mapSubject}
            onBack={() => undefined}
            onLocked={() => undefined}
            onChoose={(moduleId) => launch({ kind: "module", id: moduleId })}
            onConcept={(lessonId) => launch({ kind: "lesson", id: lessonId })}
            onUnitCheck={(unitId) => launch({ kind: "check", id: unitId })}
            onStart={(live) => launch({ kind: "boss", id: live.unit_id ?? "", live })}
            preview
            embedded
            restoreId={tab === "map" && saved?.subject === mapSubject ? saved.focusId : undefined}
          />
        </>
      ) : null}
      {tab === "scores" ? (
        <>
          <div className="filters">
            <button type="button" className={mapSubject === "Math" ? "chip on" : "chip"} onClick={() => setMapSubject("Math")}>Math</button>
            <button type="button" className={mapSubject === "Reading" ? "chip on" : "chip"} onClick={() => setMapSubject("Reading")}>Reading</button>
            <button type="button" className={mapSubject === "Logic" ? "chip on" : "chip"} onClick={() => setMapSubject("Logic")}>Logic</button>
          </div>
          <UnitList
            content={content}
            profile={profile}
            subject={mapSubject}
            scope={`scores-${profile.id}-${mapSubject}`}
            show="modules"
            onTest={(action) => launch(action)}
            focusId={tab === "scores" && saved?.subject === mapSubject ? saved.focusId : undefined}
          />
        </>
      ) : null}
      {tab === "scenes" ? <CombatPreviewList onPlay={(next) => { rememberParent({ tab: "scenes", subject: mapSubject, focusId: next.id }); setScene(next); }} /> : null}
      {tab === "progress" ? (
        <>
          <ProgressScreen
            content={content}
            profile={profile}
            settings={settings}
            mode="parent"
            onBack={() => undefined}
            onProfile={onProfile}
          />
          <h2>Test history</h2>
          <div className="filters">
            <button type="button" className={mapSubject === "Math" ? "chip on" : "chip"} onClick={() => setMapSubject("Math")}>Math</button>
            <button type="button" className={mapSubject === "Reading" ? "chip on" : "chip"} onClick={() => setMapSubject("Reading")}>Reading</button>
            <button type="button" className={mapSubject === "Logic" ? "chip on" : "chip"} onClick={() => setMapSubject("Logic")}>Logic</button>
          </div>
          <UnitList content={content} profile={profile} subject={mapSubject} scope={`history-${profile.id}-${mapSubject}`} show="history" />
        </>
      ) : null}
      {tab === "settings" ? (
      <>
      <div className="filters">
        {(["all", "mastered", "in_progress", "needs_review", "locked"] as const).map((key) => (
          <button key={key} type="button" className={filter === key ? "chip on" : "chip"} onClick={() => setFilter(key)}>
            {key === "all" ? "All" : STATUS_LABEL[key]}
          </button>
        ))}
      </div>
      {[...groups.entries()].map(([key, skills]) => {
        const [subject, domain] = key.split(":");
        const rows = skills.filter((skill) => filter === "all" || statusOf(profile.skills[skill.id], today) === filter);
        if (rows.length === 0) return null;
        const open = openDomain === key;
        return (
          <section key={key} className="domain">
            <button type="button" className="domain-toggle" onClick={() => setOpenDomain(open ? null : key)}>
              {subject} · {content.domains[domain ?? ""] ?? domain} ({rows.length})
            </button>
            {open ? (
              <ul>
                {rows.map((skill) => {
                  const state = profile.skills[skill.id];
                  const status = statusOf(state, today);
                  const window = state?.window.slice(-10) ?? [];
                  return (
                    <li key={skill.id}>
                      <div>
                        <strong>{skill.name}</strong>
                        <span className={`tag tag-${status}`}>{STATUS_LABEL[status]}</span>
                        <small>
                          {window.length ? `${Math.round(average(window) * 100)}% recent` : "not practiced"} · {state?.window.length ?? 0} items
                        </small>
                      </div>
                      <select
                        aria-label={`Move ${skill.name}`}
                        value={status === "in_progress" ? "practicing" : status === "needs_review" ? "needs_review" : status}
                        onChange={(event) => {
                          const value = event.target.value;
                          if (value === "practice-now") {
                            const moved = setSkillManual(profile, skill.id, "practicing", today, content.rules);
                            onProfile({ ...moved, practice_focus: skill.id, live: null });
                            return;
                          }
                          onProfile(setSkillManual(profile, skill.id, value as "locked" | "practicing" | "mastered" | "needs_review", today, content.rules));
                        }}
                      >
                        <option value="locked">Locked</option>
                        <option value="practicing">In progress</option>
                        <option value="needs_review">Needs review</option>
                        <option value="mastered">Mastered</option>
                        <option value="practice-now">Practice now</option>
                      </select>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        );
      })}
      <h2>Settings</h2>
      <label>
        Session length
        <select
          value={settings.session_items}
          onChange={(event) => onSettings({ ...settings, session_items: Number(event.target.value) })}
        >
          <option value={15}>15 activities</option>
          <option value={16}>16 activities</option>
          <option value={18}>18 activities</option>
          <option value={20}>20 activities</option>
        </select>
      </label>
      <label>
        Questions per exercise
        <select
          data-testid="exercise-questions"
          value={settings.exercise_questions ?? "default"}
          onChange={(event) => {
            const value = event.target.value;
            const exercise_questions = value === "3" || value === "5" || value === "8" ? (Number(value) as 3 | 5 | 8) : null;
            onSettings({ ...settings, exercise_questions });
          }}
        >
          <option value="default">Default (10)</option>
          <option value="3">3 (Quick Test)</option>
          <option value="5">5</option>
          <option value="8">8</option>
        </select>
      </label>
      <p className="quiet">Applies to exercises only. Unit tests and pretests keep their normal length.</p>
      <label>
        Unit test time ({settings.unit_test_minutes ?? 5} minutes)
        <input
          type="number"
          min={1}
          max={20}
          value={settings.unit_test_minutes ?? 5}
          onChange={(event) => onSettings({ ...settings, unit_test_minutes: Number(event.target.value) })}
        />
      </label>
      <label>
        Unit test pass mark ({settings.unit_pass_percent ?? 80}%)
        <input
          type="number"
          min={50}
          max={100}
          value={settings.unit_pass_percent ?? 80}
          onChange={(event) => onSettings({ ...settings, unit_pass_percent: Number(event.target.value) })}
        />
      </label>
      <label>
        Days to wait after a missed unit test ({settings.unit_retry_days ?? 1})
        <input
          type="number"
          min={1}
          max={14}
          value={settings.unit_retry_days ?? 1}
          onChange={(event) => onSettings({ ...settings, unit_retry_days: Number(event.target.value) })}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.skip_placement}
          onChange={(event) => onSettings({ ...settings, skip_placement: event.target.checked })}
        />
        Hide the What do I know? checks
      </label>
      <label>
        Speaking speed ({settings.audio_rate.toFixed(2)})
        <input
          type="range"
          min={0.7}
          max={1.2}
          step={0.05}
          value={settings.audio_rate}
          onChange={(event) => onSettings({ ...settings, audio_rate: Number(event.target.value) })}
        />
      </label>
      <section className="voice-picker" data-testid="voice-picker">
        <h2>Read-aloud Voice</h2>
        <label>
          Voice
          <select
            data-testid="voice-select"
            value={settings.voice_uri ?? ""}
            onChange={(event) => {
              const voice_uri = event.target.value || null;
              setPreferredVoice(voice_uri);
              onSettings({ ...settings, voice_uri });
            }}
          >
            <option value="">Automatic (best available)</option>
            {voices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
        </label>
        <p className="quiet" data-testid="voice-current">
          Currently using: {resolveVoice(voices, settings.voice_uri)?.name ?? "browser default"}
        </p>
        <button type="button" className="secondary" data-testid="voice-test" onClick={() => void previewVoice(settings.voice_uri ?? null, settings.audio_rate)}>
          Test voice
        </button>
        <p className="quiet">Microsoft Edge and Chrome include natural-sounding voices. On a Mac, add Enhanced voices in System Settings → Accessibility → Spoken Content.</p>
      </section>
      <label className="check">
        <input type="checkbox" checked={settings.sound} onChange={(event) => onSettings({ ...settings, sound: event.target.checked })} />
        Read prompts aloud
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.cartoonBlood !== false}
          onChange={(event) => onSettings({ ...settings, cartoonBlood: event.target.checked })}
        />
        Cartoon battle effects (blood)
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.show_helper}
          onChange={(event) => onSettings({ ...settings, show_helper: event.target.checked })}
        />
        Show the practice helper (marks answers right or not yet)
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={settings.show_prompts !== false}
          onChange={(event) => onSettings({ ...settings, show_prompts: event.target.checked })}
        />
        Show the prompt in writing
      </label>
      <div className="parent-actions">
        <button type="button" className="secondary" onClick={() => download(`little-steps-${profile.nickname}.json`, JSON.stringify(db, null, 2), "application/json")}>
          Export JSON
        </button>
        <button type="button" className="secondary" onClick={exportCsv}>
          Export CSV
        </button>
        <label className="secondary file">
          Import JSON
          <input
            type="file"
            accept="application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then((text) => {
                const parsed = JSON.parse(text) as Database;
                if (parsed.schema_version !== 1 || !Array.isArray(parsed.profiles)) return;
                onReplace(parsed);
              });
            }}
          />
        </label>
        <button
          type="button"
          className="texty"
          onClick={() => {
            if (!window.confirm(`Erase progress for ${profile.nickname}?`)) return;
            onReplace({ ...db, profiles: db.profiles.filter((child) => child.id !== profile.id), active_id: null });
          }}
        >
          Reset this child
        </button>
      </div>
      </>
      ) : null}
    </div>
  );
}
