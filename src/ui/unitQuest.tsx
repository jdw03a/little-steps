import { moduleMapState, scaledModuleRules, starMarks, unitTestMapState } from "../engine/path";
import type { Content } from "../content/types";
import type { Profile, Settings } from "../model/types";
import { profileToday } from "../model/profile";

export function UnitQuestScreen({
  content,
  profile,
  settings,
  unitId,
  chime,
  onBack,
  onPretest,
  onExercise,
  onUnitTest,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  unitId: string;
  chime?: boolean;
  onBack: () => void;
  onPretest: () => void;
  onExercise: (moduleId: string) => void;
  onUnitTest: () => void;
}) {
  const unit = content.units.find((item) => item.id === unitId);
  if (!unit) {
    return (
      <div className="screen unit-quest" data-testid="unit-quest">
        <button type="button" className="secondary" onClick={onBack}>← Back to Realm Map</button>
        <p>This quest is not on the map.</p>
      </div>
    );
  }
  const today = profileToday(profile);
  const passed = profile.units[unit.id]?.passed === true;
  const showPretest = !settings.skip_placement && !passed;
  const test = unitTestMapState(content.units, unit, profile.modules, profile.units, today);
  const scored = settings.exercise_questions ?? content.rules.module.questions;
  const rules = scaledModuleRules(content.rules, scored === 3 || scored === 5 || scored === 8 ? scored : content.rules.module.questions);
  const testHint =
    test.state === "locked"
      ? `Finish ${test.blockedBy ? content.moduleById[test.blockedBy]?.name ?? test.blockedBy : "every exercise"} first.`
      : test.state === "rest"
        ? "Let's practice and try again tomorrow!"
        : test.state === "completed"
          ? "You passed this unit!"
          : "All exercises are done. Take the unit test.";

  return (
    <div className="screen unit-quest" data-testid="unit-quest">
      <button type="button" className="secondary unit-quest-back" data-testid="unit-quest-back" onClick={onBack}>
        ← Back to Realm Map
      </button>
      <article className="unit-quest-card">
        <p className="unit-quest-kicker">Unit Quest</p>
        <h1>{unit.name}</h1>
        {chime ? <p className="unit-quest-chime" data-testid="unit-quest-chime">Nice work! Your stars are saved.</p> : null}
        {showPretest ? (
          <button type="button" className="unit-quest-pretest" data-testid="unit-pretest" onClick={onPretest}>
            <strong>What do I know?</strong>
            <span>Show what you already know.</span>
          </button>
        ) : null}
        <h2>Exercises</h2>
        <ol className="unit-quest-list">
          {unit.modules.map((id) => {
            const mod = content.moduleById[id];
            const node = moduleMapState(content.units, unit, id, profile.modules, profile.units);
            const progress = profile.modules[id];
            const locked = node.state === "locked";
            const complete = !!progress?.complete;
            return (
              <li key={id}>
                <button
                  type="button"
                  className={`unit-quest-row${locked ? " locked" : ""}${complete ? " done" : ""}`}
                  data-testid={`unit-exercise-${locked ? "locked" : complete ? "done" : "open"}`}
                  data-module={id}
                  disabled={locked}
                  onClick={() => onExercise(id)}
                >
                  <span className="unit-quest-name">{mod?.name ?? id}</span>
                  <span className="unit-quest-stars">{starMarks(progress?.best_score ?? 0, rules, complete)}</span>
                  {complete ? <span className="unit-quest-check" aria-label="Finished">✓</span> : null}
                  {locked ? <span className="unit-quest-lock">Finish the one before this</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          className={`unit-quest-test${test.state === "available" || test.state === "completed" ? "" : " locked"}`}
          data-testid="unit-test"
          disabled={test.state !== "available"}
          onClick={onUnitTest}
        >
          <strong>Unit Test</strong>
          <span data-testid="unit-test-hint">{testHint}</span>
        </button>
      </article>
    </div>
  );
}
