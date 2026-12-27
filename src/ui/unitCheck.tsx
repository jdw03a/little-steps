import { useEffect, useMemo, useRef, useState } from "react";
import { speakParts } from "../audio/player";
import type { Content } from "../content/types";
import { correctResponse } from "../engine/debugAnswers";
import { generateItem } from "../engine/generate";
import { grade } from "../engine/grade";
import { hashSeed } from "../engine/rng";
import { applyUnitCheck, planUnitProbes, probeStep, type SkillProbe } from "../engine/unitCheck";
import { grantFirstPass } from "../engine/quest";
import type { ProbeTrial } from "../engine/placement";
import type { Item, ResponseBody } from "../engine/items";
import type { Profile, Settings } from "../model/types";
import { profileToday } from "../model/profile";
import { AnswerArea, Stimulus } from "./activity";
import { showPromptText } from "./promptText";

export function UnitCheckScreen({
  content,
  profile,
  settings,
  unitId,
  helper,
  saving = true,
  onDone,
  onExit,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  unitId: string;
  helper: boolean;
  saving?: boolean;
  onDone: (profile: Profile) => void;
  onExit: (profile: Profile) => void;
}) {
  const unit = content.units.find((item) => item.id === unitId);
  const probes = useMemo(() => (unit ? planUnitProbes(unit, content.moduleById) : []), [content.moduleById, unit]);
  const [probeIndex, setProbeIndex] = useState(0);
  const [trials, setTrials] = useState<ProbeTrial[]>([]);
  const [asked, setAsked] = useState(0);
  const [knownModules, setKnownModules] = useState<string[]>([]);
  const [knownSkills, setKnownSkills] = useState<string[]>([]);
  const [summary, setSummary] = useState<{ profile: Profile; line: string } | null>(null);
  const today = profileToday(profile);
  const checkSalt = useRef(Math.floor(Math.random() * 1_000_000_000));
  const probe = probes[probeIndex];
  const askedPrompts = useRef<string[]>([]);
  const item = useMemo(() => {
    if (!probe || summary) return null;
    try {
      let built = generateItem(content, profile, { skillId: probe.skillId, templateId: probe.templateId, tier: 2 }, hashSeed(["unit-check", unitId, probe.moduleId, trials.length + 1, checkSalt.current]));
      for (let bump = 1; bump < 8 && askedPrompts.current.includes(built.promptText + built.correctIds.join()); bump += 1) {
        built = generateItem(content, profile, { skillId: probe.skillId, templateId: probe.templateId, tier: 2 }, hashSeed(["unit-check", unitId, probe.moduleId, trials.length + 1, checkSalt.current, bump]));
      }
      return built;
    } catch {
      return null;
    }
  }, [content, probe, profile, summary, trials.length, unitId]);

  useEffect(() => {
    if (!settings.sound) return;
    const parts = summary
      ? [{ text: summary.line }]
      : [...(probeIndex === 0 && trials.length === 0 ? [{ text: "Let's see what you know!" }] : []), ...(item ? item.speak : [])];
    if (parts.length === 0) return;
    void speakParts(parts, content.audioById, settings.audio_rate);
  }, [content.audioById, item, probeIndex, settings.audio_rate, settings.sound, summary, trials.length]);

  function finish(modules: string[], skills: string[]) {
    let next = applyUnitCheck(profile, unitId, modules, skills, today, content.rules);
    if (saving) {
      for (const id of modules) next = grantFirstPass(next, id, content.rules.quest?.firstPassGold ?? 100);
    }
    const line = summaryLine(next, unit?.name ?? "this unit", modules.length, unit?.modules.length ?? 0, content, unit?.modules ?? []);
    setSummary({ profile: next, line });
  }

  function advance(probeRow: SkillProbe, known: boolean, modules: string[], skills: string[], count: number) {
    const nextModules = known ? [...modules, ...probeRow.moduleIds] : modules;
    const nextSkills = known ? [...skills, probeRow.skillId] : skills;
    const nextIndex = probeIndex + 1;
    if (nextIndex >= probes.length || count >= 15) {
      finish(nextModules, nextSkills);
      return;
    }
    setKnownModules(nextModules);
    setKnownSkills(nextSkills);
    setProbeIndex(nextIndex);
    setTrials([]);
  }

  function onAnswer(response: ResponseBody) {
    if (!item || !probe || summary) return;
    askedPrompts.current = [...askedPrompts.current, item.promptText + item.correctIds.join()];
    const correct = grade(item, response);
    const nextTrials = [...trials, { correct, firstTry: true, hinted: false }];
    const count = asked + 1;
    setAsked(count);
    const decision = probeStep(nextTrials, count);
    if (decision === "continue") {
      setTrials(nextTrials);
      return;
    }
    advance(probe, decision === "pass", knownModules, knownSkills, count);
  }

  if (!unit) return null;
  if (summary) {
    return (
      <div className="screen" data-testid="unit-check-result">
        <h1>Nice looking!</h1>
        <p className="prompt">{summary.line}</p>
        <button type="button" className="play" data-testid="check-done" onClick={() => onDone(summary.profile)}>
          Let's go
        </button>
      </div>
    );
  }

  return (
    <div className="session" data-testid="unit-check">
      <header className="topbar">
        <button type="button" className="speaker" onClick={() => item && void speakParts(item.speak, content.audioById, settings.audio_rate)} aria-label="Hear it again">
          ▶ Hear it
        </button>
        <p className="challenge-banner">Let's see what you know!</p>
        <button type="button" className="texty" onClick={() => onExit(applyUnitCheck(profile, unitId, knownModules, knownSkills, today, content.rules))}>
          Stop
        </button>
      </header>
      {item ? <CheckItem item={item} showPrompts={settings.show_prompts !== false} onAnswer={onAnswer} /> : null}
      {helper && item ? (
        <button type="button" data-testid="helper-right" onClick={() => onAnswer(correctResponse(item))}>
          Right
        </button>
      ) : null}
    </div>
  );
}

export function CheckItem({
  item,
  onAnswer,
  showPrompts = true,
}: {
  item: Item;
  onAnswer: (response: ResponseBody) => void;
  showPrompts?: boolean;
}) {
  const show = showPromptText(item, showPrompts);
  return (
    <div>
      {show ? <p className="prompt" data-testid="prompt">{item.promptText}</p> : <p className="sr-only" data-testid="prompt">{item.promptText}</p>}
      <Stimulus item={item} />
      <AnswerArea key={item.item_id} item={item} onAnswer={onAnswer} />
    </div>
  );
}

function summaryLine(profile: Profile, unitName: string, knownCount: number, total: number, content: Content, moduleIds: string[]): string {
  const start = moduleIds.find((id) => !profile.modules[id]?.complete);
  if (!start) return `You already know all ${total} in ${unitName}! The unit check is ready.`;
  const name = content.moduleById[start]?.name ?? "the next game";
  if (knownCount === 0) return `Let's start with ${name}.`;
  return `You already know ${knownCount} of these! Let's start with ${name}.`;
}
