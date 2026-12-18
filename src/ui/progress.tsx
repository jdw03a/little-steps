import { useEffect, useState } from "react";
import { speakParts } from "../audio/player";
import type { Content } from "../content/types";
import {
  attachReward,
  markRewardGiven,
  openReward,
  rewardReady,
  subjectJourney,
  type Checkpoint,
  type GradeStanding,
} from "../engine/progress";
import type { CheckpointReward, Profile, Settings } from "../model/types";

const SUBJECTS = ["Math", "Reading", "Logic"] as const;

export function ProgressScreen({
  content,
  profile,
  settings,
  mode,
  onBack,
  onHero,
  onProfile,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  mode: "child" | "parent";
  onBack: () => void;
  onHero?: () => void;
  onProfile?: (profile: Profile) => void;
}) {
  const journeys = SUBJECTS.map((subject) => subjectJourney(content.grades, subject, content.modules, content.units, profile.modules, profile.units, content.rules));
  const [viewed, setViewed] = useState<Record<string, string>>(() => Object.fromEntries(journeys.map((journey) => [journey.subject, journey.working.grade])));
  const rewards = profile.rewards ?? {};
  const ready = journeys.flatMap((journey) => {
    const standing = journey.grades.find((grade) => grade.grade === (viewed[journey.subject] ?? journey.working.grade)) ?? journey.working;
    return standing.checkpoints.filter((checkpoint) => rewardReady(checkpoint, rewards[checkpoint.id])).map((checkpoint) => ({ checkpoint, reward: rewards[checkpoint.id]! }));
  });
  const prize = mode === "child" ? ready[0] : undefined;

  useEffect(() => {
    if (!settings.sound || mode !== "child") return;
    const lines = SUBJECTS.map((subject) => {
      const journey = subjectJourney(content.grades, subject, content.modules, content.units, profile.modules, profile.units, content.rules);
      const standing = journey.working;
      if (standing.comingSoon) return `${standing.label} ${subject} is coming soon.`;
      if (standing.complete) return `${standing.label} ${subject} is complete.`;
      return `${standing.label} ${subject}, ${standing.percent} percent.`;
    });
    void speakParts(lines.map((text) => ({ text })), content.audioById, settings.audio_rate);
    // Speak the summary once when this screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!prize || !settings.sound) return;
    void speakParts([{ text: `${prize.reward.note}. Tell a grown-up!` }], content.audioById, settings.audio_rate);
  }, [content.audioById, prize?.checkpoint.id, prize?.reward.note, settings.audio_rate, settings.sound]);

  function dismissPrize() {
    if (!prize || !onProfile) return;
    onProfile({ ...profile, rewards: openReward(rewards, prize.checkpoint.id) });
  }

  return (
    <div className={mode === "child" ? "screen progress-screen" : "progress-screen embedded"} data-testid="progress-screen">
      {mode === "child" ? (
        <header className="topbar">
          <button type="button" className="texty" onClick={onBack}>
            Back
          </button>
          <h1>My Progress</h1>
          {onHero ? <button type="button" className="texty" data-testid="open-hero" onClick={onHero}>Hero</button> : <span className="star-count">{profile.avatar}</span>}
        </header>
      ) : null}
      {journeys.map((journey) => {
        const gradeId = viewed[journey.subject] ?? journey.working.grade;
        const standing = journey.grades.find((grade) => grade.grade === gradeId) ?? journey.working;
        return (
          <SubjectTrack
            key={journey.subject}
            subject={journey.subject}
            journeyGrade={standing}
            completed={journey.grades.filter((grade) => grade.complete)}
            rewards={rewards}
            mode={mode}
            avatar={profile.avatar}
            onView={(grade) => setViewed((current) => ({ ...current, [journey.subject]: grade }))}
            onReward={
              onProfile
                ? (id, note) => onProfile({ ...profile, rewards: attachReward(profile.rewards ?? {}, id, note) })
                : undefined
            }
            onGiven={
              onProfile
                ? (id, given) => onProfile({ ...profile, rewards: markRewardGiven(profile.rewards ?? {}, id, given) })
                : undefined
            }
          />
        );
      })}
      {prize ? (
        <div className="reward-modal" role="dialog" aria-label="Your reward">
          <div className="reward-card" data-testid="reward-open">
            <p className="chest-open" aria-hidden="true">
              🧰
            </p>
            <h2>{prize.reward.note}</h2>
            <p className="tell-grownup">Tell a grown-up!</p>
            <button type="button" className="primary" onClick={dismissPrize}>
              OK
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SubjectTrack({
  subject,
  journeyGrade,
  completed,
  rewards,
  mode,
  avatar,
  onView,
  onReward,
  onGiven,
}: {
  subject: string;
  journeyGrade: GradeStanding;
  completed: GradeStanding[];
  rewards: Record<string, CheckpointReward>;
  mode: "child" | "parent";
  avatar: string;
  onView: (grade: string) => void;
  onReward?: (id: string, note: string) => void;
  onGiven?: (id: string, given: boolean) => void;
}) {
  return (
    <section className="adventure-block" data-testid={`adventure-${subject}`}>
      <div className="badge-row">
        {completed.map((grade) => (
          <button key={grade.grade} type="button" className="complete-badge" data-testid="grade-complete" onClick={() => onView(grade.grade)}>
            {grade.label} complete!
          </button>
        ))}
      </div>
      <h2>
        {journeyGrade.label} {subject} {journeyGrade.comingSoon ? "" : `${journeyGrade.percent}%`}
      </h2>
      {journeyGrade.complete ? <p className="celebrate">{journeyGrade.label} complete!</p> : null}
      {journeyGrade.comingSoon ? (
        <p className="coming-soon" data-testid="coming-soon">
          {journeyGrade.label} coming soon
        </p>
      ) : (
        <>
          <div className="percent-track" data-testid="percent-bar" aria-label={`${journeyGrade.percent} percent`}>
            <div className="percent-fill" style={{ width: `${journeyGrade.percent}%` }} />
          </div>
          <p className="percent-stats">
            {journeyGrade.modulesDone}/{journeyGrade.modulesTotal} games · {journeyGrade.starsEarned}/{journeyGrade.starsPossible} stars
          </p>
        </>
      )}
      <AdventureTrack standing={journeyGrade} rewards={rewards} avatar={avatar} />
      {mode === "parent" && onReward ? (
        <div className="reward-editor">
          {journeyGrade.checkpoints.map((checkpoint) => (
            <RewardRow key={checkpoint.id} checkpoint={checkpoint} reward={rewards[checkpoint.id]} onReward={onReward} onGiven={onGiven} />
          ))}
          {journeyGrade.comingSoon ? <p>Rewards wait until this grade has games.</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function AdventureTrack({
  standing,
  rewards,
  avatar,
}: {
  standing: GradeStanding;
  rewards: Record<string, CheckpointReward>;
  avatar: string;
}) {
  const width = Math.max(640, standing.checkpoints.length * 150);
  return (
    <div className="adventure-scroll">
      <div className="adventure-track" style={{ width }} data-testid="adventure-track">
        <div className="adventure-road" />
        <div className="avatar-marker" style={{ left: `${Math.min(96, standing.marker * 100)}%` }} data-testid="avatar-marker">
          <span>{avatar}</span>
        </div>
        {standing.comingSoon ? (
          <div className="checkpoint-pin dim coming-pin" style={{ left: "88%" }}>
            <span>🏕️</span>
            <small>Coming soon</small>
          </div>
        ) : null}
        {standing.checkpoints.map((checkpoint) => {
          const reward = rewards[checkpoint.id];
          return (
            <div
              key={checkpoint.id}
              className={`checkpoint-pin ${checkpoint.lit ? "lit" : "dim"}`}
              style={{ left: `${checkpoint.position * 100}%` }}
              data-testid={checkpoint.lit ? "checkpoint-lit" : "checkpoint-dim"}
            >
              <span>{checkpoint.kind === "unit" ? "🚩" : "⭐"}</span>
              {reward ? (
                <span className="chest" data-testid="treasure">
                  {reward.opened || reward.given ? "🧰" : "🎁"}
                </span>
              ) : null}
              <small>{checkpoint.label}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RewardRow({
  checkpoint,
  reward,
  onReward,
  onGiven,
}: {
  checkpoint: Checkpoint;
  reward: CheckpointReward | undefined;
  onReward: (id: string, note: string) => void;
  onGiven?: (id: string, given: boolean) => void;
}) {
  const [note, setNote] = useState(reward?.note ?? "");
  return (
    <label className="reward-row">
      <span>{checkpoint.lit ? "Lit" : "Ahead"} · {checkpoint.label}</span>
      <input
        value={note}
        placeholder="Reward, such as an ice cream trip"
        data-testid={`reward-${checkpoint.id}`}
        onChange={(event) => setNote(event.target.value)}
        onBlur={() => onReward(checkpoint.id, note)}
      />
      <button type="button" className="secondary" onClick={() => onReward(checkpoint.id, note)}>
        Save reward
      </button>
      {reward ? (
        <label className="check">
          <input
            type="checkbox"
            checked={reward.given}
            data-testid={`given-${checkpoint.id}`}
            onChange={(event) => onGiven?.(checkpoint.id, event.target.checked)}
          />
          Mark given
        </label>
      ) : null}
    </label>
  );
}
