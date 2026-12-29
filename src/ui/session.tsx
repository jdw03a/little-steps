import { useEffect, useMemo, useRef, useState } from "react";
import type { Content } from "../content/types";
import { speakParts, stopSpeech } from "../audio/player";
import { hashSeed } from "../engine/rng";
import { applyAttempt, finalizePrereqCheck, finalizeReview, scoreValue } from "../engine/mastery";
import { abandonUnitTest, applyPracticeResult, applyUnitResult, scaledModuleRules, scoreUnitTest, unitTestPassed } from "../engine/path";
import { generateItem } from "../engine/generate";
import { grade } from "../engine/grade";
import { isTooFast, shouldOfferBreak } from "../engine/session";
import { SunTimer } from "./trail";
import type { Item, ResponseBody } from "../engine/items";
import type { LiveSession, Profile, Settings } from "../model/types";
import { profileToday } from "../model/profile";
import { AnswerArea, Stimulus } from "./activity";
import { BattleCutscene } from "./battle";
import { grantChallengeGold, grantFirstPass } from "../engine/quest";
import { showPromptText } from "./promptText";
import { battleArtUrl, battleLoadout, heroPoseFile, monsterForSubject } from "../battle/catalog";
import { mapBattleOutcome, unitThreeStar } from "../battle/outcome";
import { rememberBattle } from "../battle/lastBattle";
import { bossFor, cinematicAssetUrl, persistQuarterResult, quarterDefeated } from "../engine/quarters";
import { BossVictory } from "./bossVictory";
import { warmCinematic } from "./bossCinematic";
import { feedbackAdvanceMs } from "./feedbackAdvance";

function RevealedSentence({ text }: { text: string }) {
  const words = text.trim().split(/\s+/);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (words.length < 2) return;
    const timer = window.setInterval(() => setIndex((current) => Math.min(words.length - 1, current + 1)), 700);
    return () => window.clearInterval(timer);
  }, [text, words.length]);
  return (
    <p className="reveal-sentence" data-testid="revealed-sentence">
      {words.map((word, wordIndex) => (
        <span key={`${wordIndex}-${word}`} className={wordIndex === index ? "word-now" : undefined}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}

function revealedText(item: Item): string {
  if (item.correctIds.length > 0) {
    const labels = item.choices.filter((choice) => item.correctIds.includes(choice.id)).map((choice) => choice.label);
    if (labels.length > 0) return labels.join(" and ");
  }
  if (item.numericAnswer != null) return String(item.numericAnswer);
  if (item.countRule) return String(item.countRule.total);
  if (item.sequence) return item.sequence.map((id) => item.choices.find((choice) => choice.id === id)?.label ?? "").filter(Boolean).join(", ");
  if (item.trace) return item.trace.glyphs.join(" ");
  if (item.pairs) return "the matching pairs";
  return "the one we just practiced";
}

export function SessionScreen({
  content,
  profile,
  settings,
  helper,
  onChange,
  onFinish,
  onExit,
  onToggleSound,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  helper: boolean;
  onChange: (profile: Profile) => void;
  onFinish: (profile: Profile, outcome: { kind: LiveSession["kind"]; moduleId?: string; unitId?: string; quarter?: number; points: number; passed: boolean; best: number; missed?: string[] }) => void;
  onExit: () => void;
  onToggleSound?: () => void;
}) {
  const today = profileToday(profile);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const battleGear = useMemo(() => battleLoadout(profile.quest), [profile.quest]);
  const closed = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<"good" | "retry" | "show" | null>(null);
  const [tryNo, setTryNo] = useState(1);
  const [hints, setHints] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [audioDone, setAudioDone] = useState(false);
  const [breakAsk, setBreakAsk] = useState(false);
  const [stopAsk, setStopAsk] = useState(false);
  const [pairMisses, setPairMisses] = useState(0);
  const [hintLine, setHintLine] = useState("");
  const [cutscene, setCutscene] = useState<null | { passed: boolean; threeStar: boolean; subject: string; unitId?: string; quarter?: number; quarterRealm?: "Math" | "Reading" | "Logic"; parentTest?: boolean; alreadyEarned?: boolean; settled?: Profile; done: () => void }>(null);
  const quarterSettled = useRef<string | null>(null);
  const started = useRef(Date.now());
  const commitRef = useRef<(correct: boolean, tries: number, hintsUsed: number) => void>(() => undefined);
  const advanceLock = useRef(false);

  const live = profile.live;
  const planned = live?.queue[live.index];
  const item = useMemo(() => {
    if (!live || !planned) return null;
    try {
      return generateItem(
        content,
        profile,
        { skillId: planned.skill_id, tier: planned.tier, easier: planned.easier, templateId: planned.template_id, challenge: planned.reason === "challenge", slot: planned.slot },
        planned.seed ?? hashSeed([live.id, live.index, planned.skill_id, planned.tier]),
      );
    } catch {
      return null;
    }
  }, [content, live, planned, profile]);

  useEffect(() => {
    setFeedback(null);
    setTryNo(1);
    setHints(profile.live?.kind === "lesson" ? 1 : 0);
    setReduced(profile.live?.kind === "lesson");
    setHighlight(-1);
    setAudioDone(false);
    setPairMisses(0);
    setHintLine("");
    started.current = Date.now();
  }, [live?.id, live?.index]);

  useEffect(() => {
    if (!item || !settings.sound) {
      setAudioDone(true);
      return;
    }
    let cancel = false;
    void speakParts(item.speak, content.audioById, settings.audio_rate).then(() => {
      if (!cancel) setAudioDone(true);
    });
    return () => {
      cancel = true;
      stopSpeech();
    };
  }, [content.audioById, item, settings.audio_rate, settings.sound]);

  useEffect(() => {
    if (highlight < 0) return;
    const count = Number(item?.stimulus.props.count ?? 0);
    if (!count) return;
    const timer = window.setTimeout(() => setHighlight((n) => (n + 1) % count), 700);
    return () => window.clearTimeout(timer);
  }, [highlight, item]);

  function finish(next: Profile, session: LiveSession, unanswered = 0) {
    const scored = session.points ?? [];
    const pointTotal = scored.reduce((sum, value) => sum + value, 0);
    let profileNext: Profile = { ...next, live: null, sessions: [...next.sessions, { id: session.id, date: today, ms: Date.now() - session.started_ms, items: session.answered, correct: session.correct, stars: session.stars }].slice(-80) };
    if (session.kind === "practice" && session.module_id) {
      const scoredCount = session.scored_count ?? content.rules.module.questions;
      const scoredRules = scaledModuleRules(content.rules, scoredCount);
      const progress = applyPracticeResult(profileNext.modules[session.module_id], pointTotal, today, content.rules, scoredCount);
      if (session.challenge_ok) progress.challenge_badge = true;
      else if (profileNext.modules[session.module_id]?.challenge_badge) progress.challenge_badge = true;
      profileNext = { ...profileNext, modules: { ...profileNext.modules, [session.module_id]: progress } };
      if (!session.parentTest) {
        const before = next.modules[session.module_id];
        const relocked = (profileNext.quest?.relocked ?? []).includes(session.module_id);
        if ((progress.complete && !before?.complete) || (relocked && progress.complete)) {
          profileNext = grantFirstPass(profileNext, session.module_id, content.rules.quest?.firstPassGold ?? 100);
        }
        if (session.challenge_ok) profileNext = grantChallengeGold(profileNext, session.module_id, content.rules.quest?.challengeGold ?? 50);
      }
      const passed = progress.complete && pointTotal >= scoredRules.module.pass_points;
      const outcome = { kind: "practice" as const, moduleId: session.module_id, points: pointTotal, passed, best: progress.best_score };
      onFinish(profileNext, outcome);
      return;
    }
    if (session.kind === "lesson" && session.module_id) {
      const prev = profileNext.modules[session.module_id] ?? { lesson_done: false, best_score: 0, complete: false, runs: 0, review: null };
      profileNext = { ...profileNext, modules: { ...profileNext.modules, [session.module_id]: { ...prev, lesson_done: true } } };
      onFinish(profileNext, { kind: "lesson", moduleId: session.module_id, points: 0, passed: true, best: 0 });
      return;
    }
    if (session.kind === "unit-test" && session.quarter) {
      if (quarterSettled.current === session.id) return;
      quarterSettled.current = session.id;
      const result = scoreUnitTest(scored, unanswered);
      const passed = unitTestPassed(result.ratio, content.rules, settings.unit_pass_percent);
      const realm = session.quarterRealm ?? "Math";
      const alreadyEarned = quarterDefeated(next.quest, session.quarter, realm);
      const quarterProfile = persistQuarterResult(next, session, passed, today);
      const outcome = { kind: "unit-test" as const, quarter: session.quarter, points: result.points, passed, best: result.ratio, missed: session.missed ?? [] };
      onChange(quarterProfile);
      setCutscene({
        passed,
        threeStar: unitThreeStar(result.ratio),
        subject: realm,
        quarter: session.quarter,
        quarterRealm: realm,
        parentTest: !!session.parentTest,
        alreadyEarned,
        settled: quarterProfile,
        done: () => onFinish(quarterProfile, outcome),
      });
      return;
    }
    if (session.kind === "unit-test" && session.unit_id) {
      const result = scoreUnitTest(scored, unanswered);
      const passed = unitTestPassed(result.ratio, content.rules, settings.unit_pass_percent);
      const progress = applyUnitResult(profileNext.units[session.unit_id], result.ratio, passed, today, session.missed ?? [], settings.unit_retry_days);
      profileNext = { ...profileNext, units: { ...profileNext.units, [session.unit_id]: progress } };
      const outcome = { kind: "unit-test" as const, unitId: session.unit_id, points: result.points, passed, best: result.ratio, missed: session.missed ?? [] };
      const subject = content.units.find((unit) => unit.id === session.unit_id)?.subject ?? "Math";
      setCutscene({ passed, threeStar: unitThreeStar(result.ratio), subject, unitId: session.unit_id, done: () => onFinish(profileNext, outcome) });
      return;
    }
    onFinish(profileNext, { kind: session.kind, points: pointTotal, passed: true, best: pointTotal });
  }

  function commit(correct: boolean, tries: number, hintsUsed: number) {
    const current = profileRef.current;
    const session = current.live;
    const step = session?.queue[session.index];
    const currentItem = item;
    if (!session || !step || !currentItem) return;
    const attempt = applyAttempt(
      current,
      {
        skill_id: step.skill_id,
        item_id: currentItem.item_id,
        answer_type: currentItem.answerType,
        correct,
        tries,
        hints_used: hintsUsed,
        response_ms: Date.now() - started.current,
        session_id: session.id,
        ts: new Date().toISOString(),
        word: currentItem.wordStat,
        review: step.review,
      },
      content,
      today,
    );
    const challenge = step.reason === "challenge";
    let next = challenge ? current : attempt.profile;
    const pointValue = challenge ? 0 : scoreValue(correct, tries, hintsUsed, content.rules);
    const liveNext: LiveSession = {
      ...session,
      queue: session.queue.slice(),
      review_tallies: { ...session.review_tallies },
      answered: challenge ? session.answered : session.answered + 1,
      correct: session.correct + (!challenge && correct ? 1 : 0),
      stars: session.stars + (!challenge ? pointValue : 0),
      misses_in_a_row: correct ? 0 : session.misses_in_a_row + 1,
      index: session.index + 1,
      points: challenge ? [...(session.points ?? [])] : [...(session.points ?? []), pointValue],
      missed: !challenge && pointValue < 1 && step.module_id ? [...(session.missed ?? []), step.module_id] : [...(session.missed ?? [])],
      challenge_ok: session.challenge_ok || (challenge && correct),
    };
    if (!challenge && pointValue > 0) next = { ...next, stars_total: next.stars_total + pointValue };
    if (step.review) {
      const tally = { ...(liveNext.review_tallies[step.skill_id] ?? { correct: 0, total: 0 }) };
      tally.correct += correct ? 1 : 0;
      tally.total += 1;
      liveNext.review_tallies[step.skill_id] = tally;
      if (tally.total >= content.rules.spaced_review.items_per_review && !tally.closed) {
        tally.closed = true;
        next = finalizeReview(next, step.skill_id, tally.correct, tally.total, content.rules, today);
      }
    }
    if (step.reason === "prereq" && step.prereq_of) {
      const tally = liveNext.prereq_tally?.prereq_id === step.skill_id ? { ...liveNext.prereq_tally } : { skill_id: step.prereq_of, prereq_id: step.skill_id, correct: 0, total: 0 };
      tally.correct += correct ? 1 : 0;
      tally.total += 1;
      liveNext.prereq_tally = tally;
      if (tally.total >= 3 && !tally.closed) {
        tally.closed = true;
        next = finalizePrereqCheck(next, step.skill_id, tally.correct, tally.total, content.rules);
      }
    }
    const fixedLength = session.kind === "practice" || session.kind === "unit-test" || session.kind === "lesson";
    if (!fixedLength && attempt.steppedBack) {
      liveNext.queue = liveNext.queue.map((entry, index) => (index >= liveNext.index && entry.skill_id === step.skill_id ? { ...entry, tier: 1, easier: true } : entry));
      if (attempt.prereqId) {
        const extra = [0, 1, 2].map(() => ({ skill_id: attempt.prereqId!, tier: 1, easier: true, reason: "prereq" as const, prereq_of: step.skill_id }));
        liveNext.queue.splice(liveNext.index, 0, ...extra);
      }
    }
    const quickTest = session.kind === "practice" && (session.scored_count ?? content.rules.module.questions) === 3;
    if (!fixedLength && !quickTest && !correct && liveNext.queue.length < 28) {
      liveNext.queue.splice(Math.min(liveNext.queue.length, liveNext.index + 3), 0, { ...step, tier: 1, easier: true, review: false, reason: "practice" });
    }
    if (liveNext.index >= liveNext.queue.length) {
      finish(next, liveNext);
      return;
    }
    if (shouldOfferBreak(liveNext.misses_in_a_row) && !liveNext.break_offered) {
      liveNext.break_offered = true;
      setBreakAsk(true);
    }
    onChange({ ...next, live: liveNext });
    setFeedback(null);
  }

  commitRef.current = commit;

  useEffect(() => {
    advanceLock.current = false;
    const delay = feedbackAdvanceMs(feedback);
    if (delay == null || stopAsk || breakAsk) return;
    const correct = feedback === "good";
    const tries = correct ? tryNo : 2;
    const hintsUsed = hints;
    const timer = window.setTimeout(() => {
      if (advanceLock.current) return;
      advanceLock.current = true;
      commitRef.current(correct, tries, hintsUsed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [feedback, live?.id, live?.index, tryNo, hints, stopAsk, breakAsk]);

  useEffect(() => {
    if (!live?.quarter) return;
    const boss = bossFor(live.quarterRealm ?? "Math", live.quarter);
    warmCinematic(cinematicAssetUrl(boss.videoUrl));
  }, [live?.id, live?.quarter, live?.quarterRealm]);

  useEffect(() => {
    if (!live) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  useEffect(() => {
    if (!live?.deadline_ms) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live?.deadline_ms, live?.id]);

  useEffect(() => {
    if (!live?.deadline_ms || closed.current) return;
    if (now < live.deadline_ms) return;
    closed.current = true;
    const current = profileRef.current;
    const session = current.live;
    if (!session) return;
    const unanswered = Math.max(0, session.queue.length - session.answered);
    finish(current, session, unanswered);
  }, [now, live?.deadline_ms, live?.id]);

  if (cutscene && cutscene.quarter) {
    const settled = cutscene.settled ?? profile;
    return (
      <BossVictory
        boss={bossFor(cutscene.quarterRealm ?? "Math", cutscene.quarter)}
        passed={cutscene.passed}
        loadout={battleLoadout(settled.quest)}
        settings={settings}
        preview={!!cutscene.parentTest}
        alreadyEarned={!!cutscene.alreadyEarned}
        onDone={cutscene.done}
      />
    );
  }

  if (cutscene && live) {
    const illustrated = monsterForSubject(cutscene.subject);
    const loadout = battleGear;
    const outcome = mapBattleOutcome(cutscene.passed, cutscene.threeStar);
    rememberBattle({ monster: illustrated, loadout, outcome, goldNote: outcome.message, unitId: cutscene.unitId });
    return (
      <BattleCutscene
        kind={cutscene.passed ? "victory" : "defeat"}
        monster={{ name: illustrated.name, emoji: "" }}
        illustrated={illustrated}
        loadout={loadout}
        outcome={outcome}
        line={outcome.message}
        settings={settings}
        audio={content.audioById}
        units={content.units}
        unitId={cutscene.unitId}
        onDone={cutscene.done}
        onToggleSound={onToggleSound}
      />
    );
  }

  if (!live || !planned) {
    return (
      <div className="screen">
        <p>Pick a game on your map.</p>
        <button type="button" className="primary" onClick={onExit}>
          Back
        </button>
      </div>
    );
  }
  if (!item) {
    return (
      <div className="card">
        <p>Let us try the next one.</p>
        <button type="button" className="primary" onClick={() => onChange({ ...profile, live: { ...live, index: live.index + 1 } })}>
          Next
        </button>
      </div>
    );
  }

  const shown = reduced
    ? { ...item, choices: item.choices.filter((choice) => item.correctIds.includes(choice.id) || choice.id === item.choices.find((c) => !item.correctIds.includes(c.id))?.id) }
    : item;
  const skill = content.skillById[planned.skill_id];
  const state = profile.skills[planned.skill_id];

  function onAnswer(response: ResponseBody) {
    if (feedback === "good" || feedback === "show") return;
    const ms = Date.now() - started.current;
    if (isTooFast(ms, audioDone)) {
      void speakParts(item!.speak, content.audioById, settings.audio_rate);
      return;
    }
    const correct = grade(item!, response);
    if (correct) setFeedback("good");
    else if (tryNo < content.rules.hints_retries.max_tries) {
      setTryNo(2);
      setFeedback("retry");
      if (item?.hintStimulus || item?.answerType === "build-sentence" || item?.answerType === "trace") setHints(1);
      if (item?.answerType === "trace") {
        if (settings.sound) void speakParts([{ text: "Try tracing right along the dotted line!" }], content.audioById, settings.audio_rate);
      } else if (item?.answerType === "build-sentence" && item.sequence) {
        const words = item.sequence.map((id) => item.choices.find((choice) => choice.id === id)?.label).filter((word): word is string => !!word);
        if (settings.sound) void speakParts(words.map((word) => ({ text: word })), content.audioById, settings.audio_rate, true);
      } else if (settings.sound) void speakParts([{ text: "Try again." }], content.audioById, settings.audio_rate);
    } else setFeedback("show");
  }

  function playHint() {
    setHints(1);
    const action = item?.hints[0]?.action;
    setHintLine(action === "show-answer-with-audio" ? "Hint: look at the answer after you try." : "Hint: listen again, then look carefully.");
    if (action === "reduce-choices") setReduced(true);
    if (action === "count-along-animation") setHighlight(0);
    if (!item) return;
    if (action === "replay-evidence-sentence" && item.evidenceText) {
      void speakParts([{ text: item.evidenceText }], content.audioById, settings.audio_rate, true);
      return;
    }
    if (action === "sound-by-sound") {
      void speakParts(item.speak.filter((part) => part.phoneme).length ? item.speak.filter((part) => part.phoneme) : item.speak, content.audioById, settings.audio_rate, true);
      return;
    }
    void speakParts(item.speak, content.audioById, settings.audio_rate, action === "replay-slow" || action === "count-along-animation");
  }

  return (
    <div className="session" data-testid="activity">
      <header className="topbar">
        <button type="button" className="speaker" data-testid="speaker" onClick={() => void speakParts(item.speak, content.audioById, settings.audio_rate)} aria-label="Hear it again">
          ▶ Hear it
        </button>
        <div className="dots" aria-label="Progress">
          {live.queue.slice(0, 20).map((_, index) => {
            const point = live.points?.[index];
            const state = index === live.index ? "pip-now" : index < live.index ? (point === 0 ? "pip-miss" : "pip-done") : "";
            return <span key={index} className={`dot-pip ${state}`.trim()} />;
          })}
        </div>
        <div className="star-count" aria-label={`${live.stars} stars`}>
          ★ {live.stars}
        </div>
      </header>
      <div className="hero-portrait" data-testid="hero-portrait">
        <img src={battleArtUrl(heroPoseFile(battleLoadout(profile.quest).style, "idle"))} alt="" />
      </div>
      {live.deadline_ms ? <SunTimer startedMs={live.started_ms} minutes={settings.unit_test_minutes || content.rules.unit_test.minutes} /> : null}
      {live.kind === "lesson" ? <p className="easier">Try it with me.</p> : null}
      {planned.reason === "challenge" || item.challenge ? <p className="challenge-banner" data-testid="challenge-banner">Challenge!</p> : null}
      {showPromptText(item, settings.show_prompts !== false) ? (
        <p className="prompt" data-testid="prompt">{item.promptText}</p>
      ) : (
        <p className="sr-only" data-testid="prompt">{item.promptText}</p>
      )}
      {hintLine ? <p className="hint-callout" data-testid="hint-callout">{hintLine}</p> : null}
      {item.easier ? <p className="easier">Let us try an easier one.</p> : null}
      {item.reveal && hints > 0 ? (
        <p className="reveal-line">
          {item.reveal.emoji ? item.reveal.emoji : null} {item.reveal.label}
        </p>
      ) : null}
      <Stimulus item={shown} highlight={highlight} />
      {hints > 0 && item.hintStimulus ? (
        <div data-testid="hint-scaffold">
          <Stimulus item={{ ...item, stimulus: item.hintStimulus }} highlight={highlight} />
        </div>
      ) : null}
      {feedback && item.revealSentence ? <RevealedSentence text={item.revealSentence} /> : null}
      <AnswerArea
        key={item.item_id + (reduced ? "-r" : "")}
        item={shown}
        disabled={feedback === "good" || feedback === "show"}
        showCorrect={feedback === "show" || (feedback === "good" && item.answerType === "build-sentence")}
        hinted={hints > 0}
        cueReady={audioDone}
        missCount={pairMisses}
        onMiss={item.answerType === "match-pairs" ? () => {
          const nextMisses = pairMisses + 1;
          setPairMisses(nextMisses);
          setHints(1);
          if (nextMisses >= content.rules.hints_retries.max_tries) setFeedback("show");
          else {
            setTryNo(2);
            setFeedback("retry");
          }
          if (settings.sound) void speakParts([{ text: "Not that one. Try another." }], content.audioById, settings.audio_rate);
        } : undefined}
        onActive={item.answerType === "match-pairs" && settings.sound ? (text) => void speakParts([{ text: `Match this one. ${text}` }], content.audioById, settings.audio_rate) : undefined}
        onAnswer={onAnswer}
      />
      <div className="session-actions">
        <button type="button" className="secondary" onClick={playHint}>
          Hint
        </button>
        <button type="button" className="texty" data-testid="stop-button" onClick={() => setStopAsk(true)}>
          Stop
        </button>
      </div>
      {stopAsk ? (
        <div className="feedback retry" data-testid="stop-confirm">
          <p>Stop this game?</p>
          <button type="button" className="secondary" onClick={() => setStopAsk(false)}>Keep playing</button>
          <button
            type="button"
            className="primary"
            data-testid="stop-confirm-yes"
            onClick={() => {
              const current = profileRef.current;
              const session = current.live;
              if (session?.kind === "unit-test" && session.unit_id && !session.parentTest) {
                const progress = abandonUnitTest(current.units[session.unit_id], today, settings.unit_retry_days);
                onChange({ ...current, live: null, units: { ...current.units, [session.unit_id]: progress } });
              }
              onExit();
            }}
          >
            Stop
          </button>
        </div>
      ) : null}
      {feedback === "retry" ? <div className="feedback retry">{item.answerType === "trace" ? "Try tracing right along the dotted line!" : "Not quite. Try one more time."}</div> : null}
      {feedback === "good" ? (
        <div className="feedback good">
          <p>Yes! That is it.</p>
        </div>
      ) : null}
      {feedback === "show" ? (
        <div className="feedback show">
          <p>The answer is {revealedText(item)}.</p>
        </div>
      ) : null}
      {breakAsk ? (
        <div className="feedback retry">
          <p>You worked hard. Want a little rest?</p>
          <button type="button" className="primary" onClick={() => finish(profileRef.current, profileRef.current.live!)}>
            Rest
          </button>
          <button type="button" className="secondary" onClick={() => setBreakAsk(false)}>
            Keep playing
          </button>
        </div>
      ) : null}
      {helper ? (
        <details className="helper" data-testid="helper">
          <summary>Practice helper</summary>
          <p>
            {skill?.name} · {state?.state ?? "locked"} · window {state?.window.length ?? 0} · step back {state?.step_back ? "yes" : "no"}
          </p>
          <div className="helper-row">
            <button type="button" data-testid="helper-right" onClick={() => setFeedback("good")}>
              Right
            </button>
            <button type="button" data-testid="helper-wrong" onClick={() => setFeedback("show")}>
              Not yet
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...profileRef.current, debug_day_offset: profileRef.current.debug_day_offset + 1 })}
            >
              New day
            </button>
          </div>
        </details>
      ) : null}
    </div>
  );
}
