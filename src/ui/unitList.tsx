import { useEffect, useState } from "react";
import type { Content } from "../content/types";
import { conceptForModule } from "../engine/conceptLesson";
import { unitSummary } from "../engine/progress";
import { starMarks } from "../engine/path";
import type { Profile } from "../model/types";
import { scrollToPlace } from "./placeMemory";

const memory = new Map<string, Set<string>>();

function remembered(scope: string): Set<string> {
  let set = memory.get(scope);
  if (!set) {
    set = new Set();
    memory.set(scope, set);
  }
  return set;
}

function store(scope: string, open: Set<string>) {
  memory.set(scope, new Set(open));
}

export function UnitList({
  content,
  profile,
  subject,
  scope,
  show,
  onTest,
  focusId,
}: {
  content: Content;
  profile: Profile;
  subject: "Math" | "Reading" | "Logic";
  scope: string;
  show: "modules" | "history";
  onTest?: (action: { kind: "module" | "lesson" | "check" | "boss"; id: string }) => void;
  focusId?: string;
}) {
  const units = content.units
    .filter((unit) => unit.subject === subject)
    .sort((a, b) => (a.grade ?? "K").localeCompare(b.grade ?? "K") || a.order - b.order);
  const gradeRank = new Map(content.grades.map((grade, index) => [grade.grade, index]));
  units.sort((a, b) => (gradeRank.get(a.grade ?? "K") ?? 0) - (gradeRank.get(b.grade ?? "K") ?? 0) || a.order - b.order);

  const keys = units.flatMap((unit) => {
    const skillKeys: string[] = [];
    let last = "";
    for (const id of unit.modules) {
      const skillId = content.moduleById[id]?.skill_id ?? id;
      if (skillId !== last) {
        skillKeys.push(`${unit.id}:${skillId}`);
        last = skillId;
      }
    }
    return [unit.id, ...skillKeys];
  });
  const [open, setOpen] = useState(() => new Set(remembered(scope)));

  useEffect(() => {
    if (!focusId) return;
    const unitId = focusId.startsWith("check:") || focusId.startsWith("test:") ? focusId.slice(focusId.indexOf(":") + 1) : "";
    const moduleId = unitId ? "" : focusId;
    const next = new Set(open);
    let changed = false;
    if (unitId && !next.has(unitId)) {
      next.add(unitId);
      changed = true;
    }
    if (moduleId) {
      const unit = units.find((item) => item.modules.includes(moduleId));
      const skillId = content.moduleById[moduleId]?.skill_id;
      if (unit && !next.has(unit.id)) {
        next.add(unit.id);
        changed = true;
      }
      if (unit && skillId && !next.has(`${unit.id}:${skillId}`)) {
        next.add(`${unit.id}:${skillId}`);
        changed = true;
      }
    }
    if (changed) update(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  useEffect(() => {
    if (!focusId) return;
    const timer = window.setTimeout(() => scrollToPlace(focusId), 40);
    return () => window.clearTimeout(timer);
  }, [focusId, open]);

  function update(next: Set<string>) {
    store(scope, next);
    setOpen(next);
  }
  function toggle(id: string) {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  }

  return (
    <div className="unit-list" data-testid={`unit-list-${scope}`}>
      <div className="fold-controls">
        <button type="button" className="secondary" data-testid="expand-all" onClick={() => update(new Set(keys))}>
          Expand all
        </button>
        <button type="button" className="secondary" data-testid="collapse-all" onClick={() => update(new Set())}>
          Collapse all
        </button>
      </div>
      {units.map((unit, index) => {
        const expanded = open.has(unit.id);
        const passed = profile.units[unit.id]?.passed === true;
        const history = profile.units[unit.id]?.history ?? [];
        const groups: { skillId: string; name: string; ids: string[] }[] = [];
        for (const id of unit.modules) {
          const mod = content.moduleById[id];
          const skillId = mod?.skill_id ?? id;
          const last = groups[groups.length - 1];
          if (last && last.skillId === skillId) last.ids.push(id);
          else groups.push({ skillId, name: content.skillById[skillId]?.name ?? mod?.name ?? skillId, ids: [id] });
        }
        return (
          <section key={unit.id} className="fold-unit">
            <button
              type="button"
              className="fold-head"
              data-testid="unit-header"
              aria-expanded={expanded}
              onClick={() => toggle(unit.id)}
            >
              <span className="chevron">{expanded ? "▾" : "▸"}</span>
              <span>{unitSummary(unit, content.modules, profile.modules, passed, content.rules, index)}</span>
            </button>
            {expanded && onTest ? (
              <div className="parent-try-row">
                {conceptForModule(content.conceptLessons, unit.modules[0] ?? "", content.moduleById[unit.modules[0] ?? ""]?.skill_id) ? (
                  <button type="button" className="secondary" data-place={conceptForModule(content.conceptLessons, unit.modules[0] ?? "", content.moduleById[unit.modules[0] ?? ""]?.skill_id)!.id} onClick={() => onTest({ kind: "lesson", id: conceptForModule(content.conceptLessons, unit.modules[0] ?? "", content.moduleById[unit.modules[0] ?? ""]?.skill_id)!.id })}>Lesson</button>
                ) : null}
                <button type="button" className="secondary" data-place={`check:${unit.id}`} onClick={() => onTest({ kind: "check", id: unit.id })}>What do I know?</button>
                <button type="button" className="secondary" data-place={`test:${unit.id}`} onClick={() => onTest({ kind: "boss", id: unit.id })}>Unit test</button>
              </div>
            ) : null}
            {expanded ? (
              <div className="fold-body">
                {show === "history" ? (
                  history.length === 0 ? (
                    <p>No unit test yet.</p>
                  ) : (
                    history.map((item, historyIndex) => (
                      <p key={`${item.date}-${historyIndex}`}>
                        {item.date}: {Math.round(item.ratio * 100)}% {item.passed ? "passed" : "not yet"}
                      </p>
                    ))
                  )
                ) : (
                  groups.map((group) => {
                    const skillKey = `${unit.id}:${group.skillId}`;
                    const skillOpen = open.has(skillKey);
                    return (
                      <div key={skillKey} className="fold-skill">
                        <button type="button" className="fold-skill-head" aria-expanded={skillOpen} onClick={() => toggle(skillKey)}>
                          <span className="chevron">{skillOpen ? "▾" : "▸"}</span>
                          {group.name}
                        </button>
                        {skillOpen ? (
                          <ul>
                            {group.ids.map((id) => {
                              const mod = content.moduleById[id];
                              const row = profile.modules[id];
                              const stars = starMarks(row?.best_score ?? 0, content.rules, !!row?.complete);
                              const concept = conceptForModule(content.conceptLessons, id, mod?.skill_id);
                              const watched = concept && profile.concept_watched?.[concept.id]?.watched;
                              return (
                                <li key={id}>
                                  {onTest ? (
                                    <button type="button" className="texty" data-testid="parent-try-module" data-place={id} onClick={() => onTest({ kind: "module", id })}>
                                      {mod?.format_label ?? mod?.name}
                                    </button>
                                  ) : <strong>{mod?.format_label ?? mod?.name}</strong>}
                                  <small>
                                    {row?.complete ? `${row.best_score}/10 ${stars}` : `not complete ${stars}`}
                                    {watched ? " · lesson watched" : ""}
                                    {row?.challenge_badge ? " · challenge ⚡" : ""}
                                    {row?.tested_out ? " · tested out" : ""}
                                  </small>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
