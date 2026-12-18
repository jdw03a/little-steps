#!/usr/bin/env python3
"""Build modules, units, and lessons from the K templates. One module is one skill and one template."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"

FORMATS = {
    "count-sequence/next-number": "tap the next number",
    "count-sequence/missing-number": "find the missing number",
    "count-sequence/order-cards": "put the numbers in order",
    "count-sequence/count-along": "tap along as we count",
    "object-counting/tap-each": "tap each object",
    "object-counting/subitize": "say how many you see",
    "object-counting/how-many": "tap the number",
    "object-counting/same": "same or not the same",
    "object-counting/one-more": "tap the one with one more",
    "object-counting/count-out": "put them on the plate",
    "numeral-skills/find": "find the numeral",
    "numeral-skills/to-group": "match the group",
    "numeral-skills/zero": "find zero",
    "numeral-skills/compare": "tap the bigger or smaller",
    "numeral-writing/trace": "trace the number",
    "compare-groups/which-more": "which group has more",
    "compare-groups/match": "match the groups",
    "add-subtract/join": "add the groups",
    "add-subtract/take": "take some away",
    "equation-symbols/pick": "pick the equation",
    "number-facts/fact": "answer the fact",
    "decompose/split": "split into two parts",
    "decompose/missing": "find the missing part",
    "decompose/make-10": "make ten",
    "teens/build-ten": "fill the ten frame",
    "teens/build": "build the teen number",
    "teens/numeral": "tap the teen number",
    "teens/equation": "pick the teen equation",
    "measure/attribute": "name the attribute",
    "measure/several": "tap all the words that fit",
    "measure/length": "which is longer",
    "measure/weight": "which is heavier",
    "measure/differ": "how are they different",
    "sort/by-shape": "sort the shapes",
    "sort/count": "count the group",
    "sort/order": "fewest to most",
    "position/tap": "tap the right place",
    "shapes/find": "find the shape",
    "shapes/all": "tap every matching shape",
    "shapes/flat-solid": "flat or solid",
    "shapes/world": "shapes around us",
    "shape-properties/sides": "count the sides",
    "shape-properties/compare": "compare the shapes",
    "shape-properties/build": "build the shape",
    "shape-properties/draw": "trace the shape",
    "shape-properties/compose": "put shapes together",
    "print/first-word": "tap the first word",
    "print/follow": "tap each word",
    "print/count-words": "count the words",
    "letters/find": "find the letter",
    "letters/match-case": "match big and small letters",
    "phon/rhyme-yn": "do they rhyme",
    "phon/rhyme-pick": "pick the rhyme",
    "phon/spoken": "listen to the sounds",
    "sounds/letter": "which letter makes this sound",
    "sounds/picture": "letter for the picture",
    "sight/set-1": "find the word",
    "sight/set-2": "find the word",
    "sight/set-3": "find the word",
    "decoding/which-word": "tap the word you hear",
    "decoding/build": "build the word",
    "emergent/sentence": "match the sentence",
    "comprehension/question": "answer about the story",
    "info/book-parts": "parts of a book",
    "vocab/sort": "sort the pictures",
    "vocab/opposites": "match the opposites",
    "typed/count-picture": "type how many",
    "typed/count-next-picture": "type it with pictures",
    "typed/count-next-equation": "type the plain problem",
    "typed/one-more-picture": "type it with pictures",
    "typed/one-more-equation": "type the plain problem",
    "typed/add-picture": "type it with pictures",
    "typed/add-equation": "type the plain problem",
    "typed/sub-picture": "type it with pictures",
    "typed/sub-equation": "type the plain problem",
    "typed/missing-picture": "type it with pictures",
    "typed/missing-equation": "type the plain problem",
    "typed/make10-picture": "type it with pictures",
    "typed/make10-equation": "type the plain problem",
    "typed/teen-picture": "type it with pictures",
    "typed/teen-equation": "type the plain problem",
}

EXAMPLES = {
    "tap-choice": "Look at the picture. One choice is right. We tap that one.",
    "tap-each": "Touch each one, one time. Then tap Done.",
    "tap-multi": "Some of them fit. Tap each one that fits, then Done.",
    "drag-order": "Slide the cards until they are in the right order, then tap Done.",
    "drag-count": "Move the counters until the number is right, then tap Done.",
    "drag-to-slot": "Put each one in the box where it belongs, then tap Done.",
    "match-pairs": "Tap one, then tap its partner. Then tap Done.",
    "trace": "Follow the line with your finger. Then tap I traced it.",
    "number-pad": "Type the number on the keypad. Then tap the green check.",
}

DOMAIN_ORDER = {
    "Math": ["CC", "OA", "NBT", "MD", "G"],
    "Reading": ["RF1", "RF2", "RF3", "RF4", "RL", "RI", "L"],
}
DOMAIN_NAME = json.loads((CONTENT / "domains.json").read_text(encoding="utf-8"))


def chunk_units(mods: list[dict]) -> list[list[dict]]:
    # One module per atom so a skill can finish in the next unit. Order stays
    # tap modules, then picture typing, then the straight equation.
    atoms: list[list[dict]] = [[m] for m in mods]
    sizes = [1 for _ in atoms]
    memo: dict[int, list[list[dict]] | None] = {}

    def solve(start: int) -> list[list[dict]] | None:
        if start == len(atoms):
            return []
        if start in memo:
            return memo[start]
        total = 0
        ends = []
        for j in range(start, len(atoms)):
            total += sizes[j]
            if total > 6:
                break
            if total >= 4:
                ends.append(j)
        for j in reversed(ends):
            rest = solve(j + 1)
            if rest is not None:
                packed: list[dict] = []
                for atom in atoms[start : j + 1]:
                    packed.extend(atom)
                memo[start] = [packed, *rest]
                return memo[start]
        memo[start] = None
        return None

    packed = solve(0)
    if packed is None:
        raise SystemExit("could not pack units of 4 to 6")
    return packed


def typed_template(template_id: str, family: str, skills: list[str], params: dict) -> dict:
    picture = template_id.endswith("picture")
    return {
        "template_id": template_id,
        "family": family,
        "generator": "number-pad",
        "answer_type": "number-pad",
        "skills": skills,
        "skill_params": params,
        "tiers": [{"tier": 1}, {"tier": 2}],
        "hints": [
            {"level": 1, "action": "count-along-animation" if picture else "reveal-picture-support"},
            {"level": 2, "action": "show-answer-with-audio"},
        ],
        "step_back": {"use_tier": 1},
    }


def write_typed_templates() -> None:
    templates = [
        typed_template(
            "typed/count-next-picture",
            "count-sequence",
            ["M.K.CC.count-10", "M.K.CC.count-20", "M.K.CC.count-on-10", "M.K.CC.count-on-20"],
            {
                "M.K.CC.count-10": {"flavor": "picture", "kind": "next", "min": 1, "max": 10, "from": "sequence"},
                "M.K.CC.count-20": {"flavor": "picture", "kind": "next", "min": 1, "max": 20, "from": "sequence"},
                "M.K.CC.count-on-10": {"flavor": "picture", "kind": "next", "min": 1, "max": 10, "from": "count-on"},
                "M.K.CC.count-on-20": {"flavor": "picture", "kind": "next", "min": 1, "max": 20, "from": "count-on"},
            },
        ),
        typed_template(
            "typed/count-next-equation",
            "count-sequence",
            ["M.K.CC.count-10", "M.K.CC.count-20", "M.K.CC.count-on-10", "M.K.CC.count-on-20"],
            {
                "M.K.CC.count-10": {"flavor": "equation", "kind": "next", "min": 1, "max": 10, "from": "sequence"},
                "M.K.CC.count-20": {"flavor": "equation", "kind": "next", "min": 1, "max": 20, "from": "sequence"},
                "M.K.CC.count-on-10": {"flavor": "equation", "kind": "next", "min": 1, "max": 10, "from": "count-on"},
                "M.K.CC.count-on-20": {"flavor": "equation", "kind": "next", "min": 1, "max": 20, "from": "count-on"},
            },
        ),
        typed_template(
            "typed/count-picture",
            "object-counting",
            ["M.K.CC.how-many-10", "M.K.CC.how-many-20-line", "M.K.CC.subitize-5"],
            {
                "M.K.CC.how-many-10": {"flavor": "picture", "kind": "count", "min": 1, "max": 10},
                "M.K.CC.how-many-20-line": {"flavor": "picture", "kind": "count", "min": 8, "max": 20},
                "M.K.CC.subitize-5": {"flavor": "picture", "kind": "count", "min": 1, "max": 5},
            },
        ),
        typed_template(
            "typed/one-more-picture",
            "object-counting",
            ["M.K.CC.one-more"],
            {"M.K.CC.one-more": {"flavor": "picture", "kind": "one-more", "min": 1, "max": 9}},
        ),
        typed_template(
            "typed/one-more-equation",
            "object-counting",
            ["M.K.CC.one-more"],
            {"M.K.CC.one-more": {"flavor": "equation", "kind": "one-more", "min": 1, "max": 9}},
        ),
        typed_template(
            "typed/add-picture",
            "add-subtract-stories",
            ["M.K.OA.join-act-out", "M.K.OA.add-5-objects", "M.K.OA.word-add-5", "M.K.OA.fluent-add-5", "M.K.OA.add-10", "M.K.OA.word-10"],
            {
                "M.K.OA.join-act-out": {"flavor": "picture", "kind": "add", "max_sum": 5},
                "M.K.OA.add-5-objects": {"flavor": "picture", "kind": "add", "max_sum": 5},
                "M.K.OA.word-add-5": {"flavor": "picture", "kind": "add", "max_sum": 5},
                "M.K.OA.fluent-add-5": {"flavor": "picture", "kind": "add", "max_sum": 5},
                "M.K.OA.add-10": {"flavor": "picture", "kind": "add", "max_sum": 10},
                "M.K.OA.word-10": {"flavor": "picture", "kind": "add", "max_sum": 10},
            },
        ),
        typed_template(
            "typed/add-equation",
            "add-subtract-stories",
            ["M.K.OA.join-act-out", "M.K.OA.add-5-objects", "M.K.OA.word-add-5", "M.K.OA.fluent-add-5", "M.K.OA.add-10", "M.K.OA.word-10"],
            {
                "M.K.OA.join-act-out": {"flavor": "equation", "kind": "add", "max_sum": 5},
                "M.K.OA.add-5-objects": {"flavor": "equation", "kind": "add", "max_sum": 5},
                "M.K.OA.word-add-5": {"flavor": "equation", "kind": "add", "max_sum": 5},
                "M.K.OA.fluent-add-5": {"flavor": "equation", "kind": "add", "max_sum": 5},
                "M.K.OA.add-10": {"flavor": "equation", "kind": "add", "max_sum": 10},
                "M.K.OA.word-10": {"flavor": "equation", "kind": "add", "max_sum": 10},
            },
        ),
        typed_template(
            "typed/sub-picture",
            "add-subtract-stories",
            ["M.K.OA.separate-act-out", "M.K.OA.subtract-5-objects", "M.K.OA.word-sub-5", "M.K.OA.fluent-sub-5", "M.K.OA.subtract-10", "M.K.OA.word-10"],
            {
                "M.K.OA.separate-act-out": {"flavor": "picture", "kind": "sub", "max_start": 5},
                "M.K.OA.subtract-5-objects": {"flavor": "picture", "kind": "sub", "max_start": 5},
                "M.K.OA.word-sub-5": {"flavor": "picture", "kind": "sub", "max_start": 5},
                "M.K.OA.fluent-sub-5": {"flavor": "picture", "kind": "sub", "max_start": 5},
                "M.K.OA.subtract-10": {"flavor": "picture", "kind": "sub", "max_start": 10},
                "M.K.OA.word-10": {"flavor": "picture", "kind": "sub", "max_start": 10},
            },
        ),
        typed_template(
            "typed/sub-equation",
            "add-subtract-stories",
            ["M.K.OA.separate-act-out", "M.K.OA.subtract-5-objects", "M.K.OA.word-sub-5", "M.K.OA.fluent-sub-5", "M.K.OA.subtract-10", "M.K.OA.word-10"],
            {
                "M.K.OA.separate-act-out": {"flavor": "equation", "kind": "sub", "max_start": 5},
                "M.K.OA.subtract-5-objects": {"flavor": "equation", "kind": "sub", "max_start": 5},
                "M.K.OA.word-sub-5": {"flavor": "equation", "kind": "sub", "max_start": 5},
                "M.K.OA.fluent-sub-5": {"flavor": "equation", "kind": "sub", "max_start": 5},
                "M.K.OA.subtract-10": {"flavor": "equation", "kind": "sub", "max_start": 10},
                "M.K.OA.word-10": {"flavor": "equation", "kind": "sub", "max_start": 10},
            },
        ),
        typed_template(
            "typed/missing-picture",
            "decompose-make-ten",
            ["M.K.OA.decompose-5", "M.K.OA.decompose-10"],
            {
                "M.K.OA.decompose-5": {"flavor": "picture", "kind": "missing", "max_total": 5},
                "M.K.OA.decompose-10": {"flavor": "picture", "kind": "missing", "max_total": 10},
            },
        ),
        typed_template(
            "typed/missing-equation",
            "decompose-make-ten",
            ["M.K.OA.decompose-5", "M.K.OA.decompose-10"],
            {
                "M.K.OA.decompose-5": {"flavor": "equation", "kind": "missing", "max_total": 5},
                "M.K.OA.decompose-10": {"flavor": "equation", "kind": "missing", "max_total": 10},
            },
        ),
        typed_template(
            "typed/make10-picture",
            "decompose-make-ten",
            ["M.K.OA.make-10"],
            {"M.K.OA.make-10": {"flavor": "picture", "kind": "make10"}},
        ),
        typed_template(
            "typed/make10-equation",
            "decompose-make-ten",
            ["M.K.OA.make-10"],
            {"M.K.OA.make-10": {"flavor": "equation", "kind": "make10"}},
        ),
        typed_template(
            "typed/teen-picture",
            "teens-ten-and-ones",
            ["M.K.NBT.teens-build", "M.K.NBT.teens-numeral", "M.K.NBT.teens-equation"],
            {
                "M.K.NBT.teens-build": {"flavor": "picture", "kind": "teen", "min": 11, "max": 19},
                "M.K.NBT.teens-numeral": {"flavor": "picture", "kind": "teen", "min": 11, "max": 19},
                "M.K.NBT.teens-equation": {"flavor": "picture", "kind": "teen", "min": 11, "max": 19},
            },
        ),
        typed_template(
            "typed/teen-equation",
            "teens-ten-and-ones",
            ["M.K.NBT.teens-build", "M.K.NBT.teens-numeral", "M.K.NBT.teens-equation"],
            {
                "M.K.NBT.teens-build": {"flavor": "equation", "kind": "teen", "min": 11, "max": 19},
                "M.K.NBT.teens-numeral": {"flavor": "equation", "kind": "teen", "min": 11, "max": 19},
                "M.K.NBT.teens-equation": {"flavor": "equation", "kind": "teen", "min": 11, "max": 19},
            },
        ),
    ]
    (CONTENT / "templates" / "k-typed.json").write_text(
        json.dumps(
            {
                "_note": "Harder typed-answer modules. Picture flavor comes before the straight equation. Answers stay within 2 digits.",
                "schema_version": 1,
                "templates": templates,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def load_playable_templates() -> list:
    templates = []
    folder = CONTENT / "templates"
    for path in sorted(folder.glob("k-*.json")):
        if "example" in path.name:
            continue
        templates.extend(json.loads(path.read_text(encoding="utf-8"))["templates"])
    return templates


def main() -> None:
    write_typed_templates()
    skills = json.loads((CONTENT / "skills.k.json").read_text(encoding="utf-8"))["skills"]
    templates = load_playable_templates()
    by_skill: dict[str, list] = {}
    for template in templates:
        for skill_id in template["skills"]:
            by_skill.setdefault(skill_id, []).append(template)

    def sort_key(skill: dict) -> tuple:
        order = DOMAIN_ORDER.get(skill["subject"], [])
        domain_index = order.index(skill["domain"]) if skill["domain"] in order else 99
        return (0 if skill["subject"] == "Math" else 1, domain_index, skills.index(skill))

    modules = []
    for skill in sorted(skills, key=sort_key):
        own = by_skill.get(skill["id"], [])
        if not own:
            raise SystemExit(f"no template for {skill['id']}")
        for template in own:
            label = FORMATS.get(template["template_id"], template["answer_type"])
            module_id = f"{skill['id']}::{template['template_id']}"
            name = skill["name"] if len(own) == 1 else f"{skill['name']}: {label}"
            modules.append(
                {
                    "id": module_id,
                    "skill_id": skill["id"],
                    "template_id": template["template_id"],
                    "answer_type": template["answer_type"],
                    "format_label": label,
                    "name": name,
                    "subject": skill["subject"],
                    "domain": skill["domain"],
                    "grade": "K",
                }
            )

    math_mods = [m for m in modules if m["subject"] == "Math"]
    reading_mods = [m for m in modules if m["subject"] == "Reading"]
    units = []
    for subject, group in (("Math", math_mods), ("Reading", reading_mods)):
        pieces = chunk_units(group)
        domain_counts: dict[str, int] = {}
        for index, piece in enumerate(pieces):
            domain = piece[0]["domain"]
            domain_counts[domain] = domain_counts.get(domain, 0) + 1
            title = DOMAIN_NAME.get(domain, domain)
            if sum(1 for p in pieces if p[0]["domain"] == domain) > 1:
                title = f"{title} {domain_counts[domain]}"
            units.append(
                {
                    "id": f"{subject.lower()}-{index + 1}",
                    "subject": subject,
                    "grade": "K",
                    "name": title,
                    "domain": domain,
                    "order": index,
                    "modules": [m["id"] for m in piece],
                }
            )
    bad = [u for u in units if not 4 <= len(u["modules"]) <= 6]
    if bad:
        raise SystemExit("unit sizes " + ", ".join(f"{u['id']}:{len(u['modules'])}" for u in bad))

    (CONTENT / "modules.k.json").write_text(
        json.dumps(
            {
                "_note": "One module is one skill and one question format. Ten practice questions use only this template.",
                "schema_version": 1,
                "modules": modules,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    (CONTENT / "units.k.json").write_text(
        json.dumps(
            {
                "_note": "Units follow Common Core domains. Passing a unit test unlocks the next unit. Parent settings can change the test time, pass mark, and retry wait.",
                "schema_version": 1,
                "test": {
                    "minutes": 5,
                    "pass_threshold": 0.8,
                    "retry_days": 1,
                    "questions_per_module_up_to_5": 3,
                    "questions_per_module_over_5": 2,
                },
                "units": units,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )

    lessons_dir = CONTENT / "lessons"
    lessons_dir.mkdir(exist_ok=True)
    by_id = {s["id"]: s for s in skills}
    for subject, filename in (("Math", "k-math.json"), ("Reading", "k-reading.json")):
        rows = []
        for module in modules:
            if module["subject"] != subject:
                continue
            skill = by_id[module["skill_id"]]
            mid = module["id"].replace("::", ".").replace("/", ".")
            rows.append(
                {
                    "module_id": module["id"],
                    "title": module["name"],
                    "lines": [
                        {
                            "text": f"Let's learn {skill['name']}. {skill['description']}",
                            "clip_id": f"aud.lesson.{mid}.intro",
                        },
                        {
                            "text": f"In this game you {module['format_label']}. {EXAMPLES.get(module['answer_type'], 'Listen, then try.')}",
                            "clip_id": f"aud.lesson.{mid}.how",
                        },
                    ],
                    "example": {
                        "text": f"Here is one we do together. {EXAMPLES.get(module['answer_type'], 'We look, then we choose.')}",
                        "emoji": "⭐",
                    },
                    "guided_count": 2,
                }
            )
        (lessons_dir / filename).write_text(
            json.dumps({"schema_version": 1, "lessons": rows}, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
    print("modules", len(modules), "math", len(math_mods), "reading", len(reading_mods))
    print("units", len(units), "math", sum(1 for u in units if u["subject"] == "Math"), "reading", sum(1 for u in units if u["subject"] == "Reading"))
    print("sizes", [len(u["modules"]) for u in units])


if __name__ == "__main__":
    main()
