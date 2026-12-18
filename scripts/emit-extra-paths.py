"""Append number-sense and logic content without renumbering existing units."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"


def skill(sid, subject, domain, name, description, family, prereq=None):
    return {
        "id": sid,
        "subject": subject,
        "domain": domain,
        "level": 3,
        "name": name,
        "description": description,
        "standards": ["design"],
        "prerequisites": prereq or [],
        "design_choice": True,
        "family": family,
    }


def template(tid, family, generator, answer, sid, params):
    return {
        "template_id": tid,
        "family": family,
        "generator": generator,
        "answer_type": answer,
        "skills": [sid],
        "skill_params": {sid: params},
        "tiers": [{"tier": 1, "choices": 3}, {"tier": 2, "choices": 3}],
        "hints": [
            {"level": 1, "action": "replay-audio"},
            {"level": 2, "action": "show-answer-with-audio"},
        ],
        "step_back": {"use_tier": 1},
    }


def module(sid, tid, answer, label, name, subject, domain):
    return {
        "id": f"{sid}::{tid}",
        "skill_id": sid,
        "template_id": tid,
        "answer_type": answer,
        "format_label": label,
        "name": name,
        "subject": subject,
        "domain": domain,
        "grade": "K",
    }


def lesson(mod):
    return {
        "module_id": mod["id"],
        "title": mod["name"],
        "lines": [
            {"text": f"Let's learn {mod['name']}. {mod['format_label']}.", "clip_id": f"aud.lesson.{mod['id'].replace('::', '.').replace('/', '.')}.intro"},
            {"text": "Listen, then try. A hint counts as half a point.", "clip_id": f"aud.lesson.{mod['id'].replace('::', '.').replace('/', '.')}.how"},
        ],
        "example": {"text": "We listen, then we answer.", "emoji": "⭐"},
        "guided_count": 2,
    }


NS = [
    ("M.K.NS.flash-5", "Quick look to 5", "See 1 to 5 dots for a moment, then say how many.", "number-sense/flash-5-tap", "tap-choice", "tap how many", {"min": 1, "max": 5, "kind": "dots"}, "quick-look"),
    ("M.K.NS.flash-5", "Quick look to 5", "See 1 to 5 dots for a moment, then say how many.", "number-sense/flash-5-type", "number-pad", "type how many", {"min": 1, "max": 5, "kind": "dots"}, "quick-look"),
    ("M.K.NS.bonds-5", "Number bonds to 5", "Find the missing part that makes 5.", "number-sense/bonds-5-tap", "tap-choice", "tap the missing part", {"max_total": 5}, "number-bond"),
    ("M.K.NS.bonds-5", "Number bonds to 5", "Find the missing part that makes 5.", "number-sense/bonds-5-type", "number-pad", "type the missing part", {"max_total": 5}, "number-bond"),
    ("M.K.NS.doubles", "Doubles to 5+5", "Know doubles from 1+1 to 5+5.", "number-sense/doubles-tap", "tap-choice", "tap the double", {"min": 1, "max": 5}, "doubles"),
    ("M.K.NS.doubles", "Doubles to 5+5", "Know doubles from 1+1 to 5+5.", "number-sense/doubles-type", "number-pad", "type the double", {"min": 1, "max": 5}, "doubles"),
    ("M.K.NS.flash-10", "Quick look on a ten frame", "See a ten frame for a moment, then say how many.", "number-sense/flash-10-tap", "tap-choice", "tap how many", {"min": 1, "max": 10, "kind": "ten"}, "quick-look"),
    ("M.K.NS.flash-10", "Quick look on a ten frame", "See a ten frame for a moment, then say how many.", "number-sense/flash-10-type", "number-pad", "type how many", {"min": 1, "max": 10, "kind": "ten"}, "quick-look"),
    ("M.K.NS.bonds-10", "Number bonds to 10", "Find the missing part that makes 10.", "number-sense/bonds-10-tap", "tap-choice", "tap the missing part", {"max_total": 10}, "number-bond"),
    ("M.K.NS.bonds-10", "Number bonds to 10", "Find the missing part that makes 10.", "number-sense/bonds-10-type", "number-pad", "type the missing part", {"max_total": 10}, "number-bond"),
    ("M.K.NS.closer-10", "Closer to 10", "Choose which number is closer to 10.", "number-sense/closer-10", "tap-choice", "tap the closer number", {}, "closer-to-ten"),
    ("M.K.NS.one-more", "One more, fast", "Say the number that is one more.", "number-sense/one-more-tap", "tap-choice", "tap one more", {"kind": "more"}, "one-step"),
    ("M.K.NS.one-more", "One more, fast", "Say the number that is one more.", "number-sense/one-more-type", "number-pad", "type one more", {"kind": "more"}, "one-step"),
    ("M.K.NS.one-less", "One less, fast", "Say the number that is one less.", "number-sense/one-less-tap", "tap-choice", "tap one less", {"kind": "less"}, "one-step"),
    ("M.K.NS.one-less", "One less, fast", "Say the number that is one less.", "number-sense/one-less-type", "number-pad", "type one less", {"kind": "less"}, "one-step"),
]

LOGIC = [
    ("L.K.PAT.ab", "AB patterns", "Copy and extend an AB pattern.", "logic/pattern-ab", "pattern", {"kind": "ab"}),
    ("L.K.PAT.abb", "ABB patterns", "Extend an ABB pattern.", "logic/pattern-abb", "pattern", {"kind": "abb"}),
    ("L.K.PAT.abc", "ABC patterns", "Extend an ABC pattern.", "logic/pattern-abc", "pattern", {"kind": "abc"}),
    ("L.K.PAT.growing", "Growing patterns", "See a pattern that grows by one.", "logic/pattern-growing", "pattern", {"kind": "growing"}),
    ("L.K.PAT.missing", "Missing pattern piece", "Find the missing piece in a pattern.", "logic/pattern-missing", "pattern", {"kind": "missing"}),
    ("L.K.SRT.rule", "Which rule?", "Say the rule that sorted a group.", "logic/sort-rule", "sort-rule", {}),
    ("L.K.SRT.odd", "Odd one out", "Find the picture that does not belong.", "logic/odd-one", "odd-one", {}),
    ("L.K.SRT.same", "Same or different", "Tell if two pictures match.", "logic/same-different", "same-different", {}),
    ("L.K.ORD.height", "Taller or shorter", "Compare height.", "logic/height", "height-order", {}),
    ("L.K.ORD.first", "First, next, last", "Tell what happens first.", "logic/order-events", "order-events", {}),
    ("L.K.SPA.fit", "Which shape fits", "Pick the shape that fits the hole.", "logic/shape-fit", "shape-fit", {}),
    ("L.K.SPA.turn", "Turned shapes", "A turned shape can still be the same.", "logic/turn-match", "turn-match", {}),
    ("L.K.SPA.shadow", "Shadow match", "Match a shape to its shadow.", "logic/shadow", "shadow-match", {}),
    ("L.K.SPA.grid2", "Finish a 2 by 2 grid", "Pick the piece that completes a small grid.", "logic/grid-2", "grid-puzzle", {"kind": "2"}),
    ("L.K.SPA.grid3", "Finish a 3 by 3 grid", "Pick the piece that completes a larger grid.", "logic/grid-3", "grid-puzzle", {"kind": "3"}),
    ("L.K.SPA.arrows", "Follow the arrows", "Follow arrows and say where you finish.", "logic/arrows", "arrow-path", {}),
    ("L.K.ORD.ifthen", "If, then", "Use a simple if-then rule.", "logic/if-then", "if-then", {}),
]


def main() -> None:
    skills_doc = json.loads((CONTENT / "skills.k.json").read_text(encoding="utf-8"))
    have = {s["id"] for s in skills_doc["skills"]}
    new_skills = []
    for sid, name, desc, *_rest in NS:
        if sid not in have:
            new_skills.append(skill(sid, "Math", "NS", name, desc, "number-sense", ["M.K.CC.subitize-5"]))
            have.add(sid)
    for sid, name, desc, *_rest in LOGIC:
        if sid not in have:
            new_skills.append(skill(sid, "Logic", "LP", name, desc, "logic-puzzles"))
            have.add(sid)
    skills_doc["skills"].extend(new_skills)
    (CONTENT / "skills.k.json").write_text(json.dumps(skills_doc, indent=2) + "\n", encoding="utf-8")

    plan = json.loads((CONTENT / "k_item_plan.json").read_text(encoding="utf-8"))
    ids = {f["id"] for f in plan["families"]}
    if "number-sense" not in ids:
        plan["families"].append({
            "id": "number-sense",
            "name": "Number sense",
            "subject": "Math",
            "skills": sorted({row[0] for row in NS}),
            "mode": "generated",
            "authoring": "auto",
            "answer_types": ["tap-choice", "number-pad"],
            "templates": [],
            "distractors": "near numbers",
            "hint": "Replay, then show the picture.",
            "easier": "smaller numbers",
            "visuals": "dots, ten frames, equations",
            "pool_estimate": 80,
            "hand_written": "Generated.",
            "min_pool_per_skill": 8,
            "pool_per_skill_estimate": 10,
        })
    if "logic-puzzles" not in ids:
        plan["families"].append({
            "id": "logic-puzzles",
            "name": "Logic and puzzles",
            "subject": "Logic",
            "skills": [row[0] for row in LOGIC],
            "mode": "generated",
            "authoring": "auto",
            "answer_types": ["tap-choice"],
            "templates": [],
            "distractors": "near pictures",
            "hint": "Replay the pattern.",
            "easier": "shorter patterns",
            "visuals": "emoji patterns and shapes",
            "pool_estimate": 80,
            "hand_written": "Generated.",
            "min_pool_per_skill": 4,
            "pool_per_skill_estimate": 8,
        })
    (CONTENT / "k_item_plan.json").write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")

    domains = json.loads((CONTENT / "domains.json").read_text(encoding="utf-8"))
    domains["NS"] = "Number sense"
    domains["LP"] = "Logic and puzzles"
    (CONTENT / "domains.json").write_text(json.dumps(domains, indent=2) + "\n", encoding="utf-8")

    ns_templates = []
    ns_modules = []
    seen_t = set()
    for sid, name, desc, tid, answer, label, params, gen in NS:
        if tid not in seen_t:
            ns_templates.append(template(tid, "number-sense", gen, answer, sid, params))
            seen_t.add(tid)
        ns_modules.append(module(sid, tid, answer, label, f"{name}: {label}", "Math", "NS"))
    (CONTENT / "templates" / "k-number-sense.json").write_text(json.dumps({"_note": "Number sense modules.", "schema_version": 1, "templates": ns_templates}, indent=2) + "\n", encoding="utf-8")

    logic_templates = []
    logic_modules = []
    for sid, name, desc, tid, gen, params in LOGIC:
        logic_templates.append(template(tid, "logic-puzzles", gen, "tap-choice", sid, params))
        logic_modules.append(module(sid, tid, "tap-choice", "tap the answer", name, "Logic", "LP"))
    (CONTENT / "templates" / "k-logic.json").write_text(json.dumps({"_note": "Logic and puzzles.", "schema_version": 1, "templates": logic_templates}, indent=2) + "\n", encoding="utf-8")

    modules_doc = json.loads((CONTENT / "modules.k.json").read_text(encoding="utf-8"))
    existing = {m["id"] for m in modules_doc["modules"]}
    for mod in ns_modules + logic_modules:
        if mod["id"] not in existing:
            modules_doc["modules"].append(mod)
    (CONTENT / "modules.k.json").write_text(json.dumps(modules_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    units_doc = json.loads((CONTENT / "units.k.json").read_text(encoding="utf-8"))
    have_units = {u["id"] for u in units_doc["units"]}
    ns_ids = [m["id"] for m in ns_modules]
    logic_ids = [m["id"] for m in logic_modules]
    extra_units = [
        {"id": "math-24", "subject": "Math", "grade": "K", "name": "Number sense 1", "domain": "NS", "order": 23, "modules": ns_ids[:6]},
        {"id": "math-25", "subject": "Math", "grade": "K", "name": "Number sense 2", "domain": "NS", "order": 24, "modules": ns_ids[6:11]},
        {"id": "math-26", "subject": "Math", "grade": "K", "name": "Number sense 3", "domain": "NS", "order": 25, "modules": ns_ids[11:]},
        {"id": "logic-1", "subject": "Logic", "grade": "K", "name": "Patterns", "domain": "LP", "order": 0, "modules": logic_ids[:6]},
        {"id": "logic-2", "subject": "Logic", "grade": "K", "name": "Sorting and order", "domain": "LP", "order": 1, "modules": logic_ids[6:11]},
        {"id": "logic-3", "subject": "Logic", "grade": "K", "name": "Puzzles", "domain": "LP", "order": 2, "modules": logic_ids[11:]},
    ]
    for unit in extra_units:
        if unit["id"] not in have_units:
            units_doc["units"].append(unit)
    (CONTENT / "units.k.json").write_text(json.dumps(units_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    math_lessons = json.loads((CONTENT / "lessons" / "k-math.json").read_text(encoding="utf-8"))
    have_lessons = {row["module_id"] for row in math_lessons["lessons"]}
    for mod in ns_modules:
        if mod["id"] not in have_lessons:
            math_lessons["lessons"].append(lesson(mod))
    (CONTENT / "lessons" / "k-math.json").write_text(json.dumps(math_lessons, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    logic_lesson_doc = {"schema_version": 1, "lessons": [lesson(mod) for mod in logic_modules]}
    (CONTENT / "lessons" / "k-logic.json").write_text(json.dumps(logic_lesson_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    write_topic_lesson(
        "k-number-sense.json",
        "concept.k.number-sense",
        "Quick looks and number bonds",
        "Math",
        "See a group for a moment, find a missing part, and know doubles.",
        sorted({row[0] for row in NS}),
    )
    write_topic_lesson(
        "k-logic.json",
        "concept.k.logic",
        "Patterns and puzzles",
        "Logic",
        "Find what comes next, what does not belong, and which piece fits.",
        [row[0] for row in LOGIC],
    )
    print("ns", len(ns_modules), "logic", len(logic_modules), "units", len(extra_units))


def write_topic_lesson(filename, lid, title, subject, summary, skill_ids):
    path = CONTENT / "concept-lessons" / filename
    if path.exists():
        return
    beats = []
    texts = [
        ("hello", f"Let's learn about {title.lower()}.", f"Today we learn {title.lower()}. Watch, then try.", [ {"at_ms": 0, "op": "show", "id": "t", "kind": "text", "text": title, "x": 50, "y": 46, "scale": 1.1} ], None),
        ("look", "Look carefully.", "Look at the picture and listen. We will do it more than one way.", [{"at_ms": 0, "op": "pattern", "symbols": ["⭐", "🍎", "⭐", "🍎"]}], None),
        ("ex1", "Here is one example.", "Star, apple, star, apple. The pattern repeats.", [{"at_ms": 0, "op": "pattern", "symbols": ["⭐", "🍎", "⭐", "🍎", "⭐"]}], None),
        ("ex2", "Here is another.", "Two and two more makes four. That is a double.", [{"at_ms": 0, "op": "equation", "parts": ["2", "+", "2", "=", "4"], "shown": 5}], None),
        ("ex3", "One more example.", "Seven is closer to ten than two is.", [{"at_ms": 0, "op": "compare", "left": ["7"], "right": ["2"], "mark": "left"}], None),
        ("turn1", "Your turn.", "Which comes next: star, apple, star, apple?", [{"at_ms": 0, "op": "pattern", "symbols": ["⭐", "🍎", "⭐", "🍎", "?"]}], {"answer_type": "tap-choice", "prompt": "What comes next?", "choices": [{"id": "star", "label": "⭐"}, {"id": "cat", "label": "🐱"}], "correct_ids": ["star"], "praise": "Yes. Star comes next.", "gently": "The pattern is star, apple. Star comes next."}),
        ("turn2", "One more try.", "What is double two?", [{"at_ms": 0, "op": "equation", "parts": ["2", "+", "2", "=", "?"], "shown": 4}], {"answer_type": "number-pad", "prompt": "2 + 2 = ?", "numeric_answer": 4, "max_digits": 1, "praise": "Yes. Two plus two is four.", "gently": "Two plus two is four."}),
        ("wrap", "You can use this in the games.", "You looked, you found a pattern, and you tried. Wonderful.", [{"at_ms": 0, "op": "show", "id": "s", "kind": "emoji", "emoji": "⭐", "x": 50, "y": 46}], None),
    ]
    durs = [14000, 16000, 18000, 18000, 18000, 14000, 14000, 16000]
    for (bid, caption, text, actions, check), dur in zip(texts, durs):
        beat = {"id": bid, "duration_ms": dur, "caption": caption, "narration": {"text": text, "clip_id": f"aud.concept.{lid.split('.')[-1]}.{bid}"}, "actions": actions}
        if check:
            beat["kind"] = "your-turn"
            beat["check"] = check
        beats.append(beat)
    # pattern is not a scene op. Use tiles for the pattern beats.
    for beat in beats:
        for action in beat["actions"]:
            if action.get("op") == "pattern":
                action["op"] = "tiles"
                action["letters"] = action.pop("symbols")
                action["joined"] = False
    doc = {
        "_note": "Concept lesson. See docs/concept-lessons.md.",
        "id": lid,
        "title": title,
        "grade": "K",
        "subject": subject,
        "summary": summary,
        "covers": [f"skill:{sid}" for sid in skill_ids],
        "beats": beats,
    }
    path.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
