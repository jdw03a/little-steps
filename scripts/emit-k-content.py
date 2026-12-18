#!/usr/bin/env python3
"""Rebuild the authored K pack files that Little Steps adds on top of the spec.

The spec files (skills, item plan, banks, rules) are left as they shipped.
This script writes templates, extra banks, stroke guides, and the audio manifest.
Run from the repo root: python3 scripts/emit-k-content.py
"""
from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
SPEC = json.loads((CONTENT / "skills.k.json").read_text(encoding="utf-8"))
SKILLS = SPEC["skills"]
BY_ID = {s["id"]: s for s in SKILLS}
FAM = defaultdict(list)
for s in SKILLS:
    FAM[s["family"]].append(s["id"])


def hints(level1: str) -> list[dict]:
    return [
        {"level": 1, "action": level1},
        {"level": 2, "action": "show-answer-with-audio"},
    ]


def tiers(choices=(2, 3, 3)) -> list[dict]:
    return [{"tier": i + 1, "choices": n} for i, n in enumerate(choices)]


TEMPLATES: list[dict] = []


def add(template_id, family, generator, skills, level1, *, params=None, tiers_=None, future=None, word_set=None, answer_type="tap-choice"):
    row = {
        "template_id": template_id,
        "family": family,
        "generator": generator,
        "answer_type": answer_type,
        "skills": list(skills),
        "tiers": tiers_ if tiers_ is not None else tiers(),
        "hints": hints(level1),
        "step_back": {"use_tier": 1, "also": ["reduce-choices"]},
    }
    if params:
        row["skill_params"] = params
    if future:
        row["future_answer"] = {"type": "speech", "target": future}
    if word_set is not None:
        row["word_mastery_set"] = word_set
    TEMPLATES.append(row)


# --- math: counting sequence ---
seq = {
    "M.K.CC.count-10": {"min": 1, "max": 10, "step": 1, "from": "sequence"},
    "M.K.CC.count-20": {"min": 1, "max": 20, "step": 1, "from": "sequence"},
    "M.K.CC.count-100-ones": {"min": 20, "max": 100, "step": 1, "from": "count-on"},
    "M.K.CC.count-100-tens": {"min": 10, "max": 100, "step": 10, "from": "sequence"},
    "M.K.CC.count-on-10": {"min": 1, "max": 10, "step": 1, "from": "count-on"},
    "M.K.CC.count-on-20": {"min": 1, "max": 20, "step": 1, "from": "count-on"},
    "M.K.CC.count-on-100": {"min": 20, "max": 100, "step": 1, "from": "count-on"},
}
add("count-sequence/next-number", "count-sequence", "next-number", seq, "replay-slow", params=seq, future="$answer")
add("count-sequence/missing-number", "count-sequence", "missing-number", seq, "replay-slow", params=seq, future="$answer")
add("count-sequence/order-cards", "count-sequence", "order-numbers", seq, "replay-slow", params=seq, answer_type="drag-order")
add(
    "count-sequence/count-along",
    "count-sequence",
    "count-along",
    ["M.K.CC.count-10", "M.K.CC.count-20", "M.K.CC.count-100-tens"],
    "count-along-animation",
    params={k: seq[k] for k in ["M.K.CC.count-10", "M.K.CC.count-20", "M.K.CC.count-100-tens"]},
    answer_type="tap-each",
    tiers_=[{"tier": 1, "choices": 4}, {"tier": 2, "choices": 5}],
)

# --- object counting ---
add("object-counting/tap-each", "object-counting", "tap-objects", ["M.K.CC.one-to-one-5"], "count-along-animation",
    params={"M.K.CC.one-to-one-5": {"min": 1, "max": 5}}, answer_type="tap-each", tiers_=[{"tier": 1}, {"tier": 2}])
add("object-counting/subitize", "object-counting", "subitize", ["M.K.CC.subitize-5"], "reveal-picture-support",
    params={"M.K.CC.subitize-5": {"min": 1, "max": 5}}, future="$n")
add("object-counting/how-many", "object-counting", "how-many",
    ["M.K.CC.how-many-10", "M.K.CC.how-many-20-line"], "count-along-animation",
    params={
        "M.K.CC.how-many-10": {"min": 1, "max": 10},
        "M.K.CC.how-many-20-line": {"min": 8, "max": 20},
    }, future="$n")
add("object-counting/same", "object-counting", "same-or-different", ["M.K.CC.arrangement-same"], "highlight-target",
    params={"M.K.CC.arrangement-same": {"min": 1, "max": 8}})
add("object-counting/one-more", "object-counting", "one-more", ["M.K.CC.one-more"], "count-along-animation",
    params={"M.K.CC.one-more": {"min": 1, "max": 9}}, future="$n")
add("object-counting/count-out", "object-counting", "count-out",
    ["M.K.CC.count-out-10", "M.K.CC.count-out-20"], "snap-guides",
    params={"M.K.CC.count-out-10": {"min": 1, "max": 10}, "M.K.CC.count-out-20": {"min": 8, "max": 16}},
    answer_type="drag-count")

# --- numerals ---
add("numeral-skills/find", "numeral-skills", "find-numeral",
    ["M.K.CC.numeral-id-10", "M.K.CC.numeral-id-20"], "reveal-picture-support",
    params={"M.K.CC.numeral-id-10": {"min": 0, "max": 10}, "M.K.CC.numeral-id-20": {"min": 11, "max": 20}},
    future="$n")
add("numeral-skills/to-group", "numeral-skills", "numeral-to-group",
    ["M.K.CC.match-qty-10", "M.K.CC.match-qty-20"], "count-along-animation",
    params={"M.K.CC.match-qty-10": {"min": 1, "max": 10}, "M.K.CC.match-qty-20": {"min": 11, "max": 20}})
add("numeral-skills/zero", "numeral-skills", "zero-which", ["M.K.CC.zero"], "highlight-target")
add("numeral-skills/compare", "numeral-skills", "compare-numerals", ["M.K.CC.compare-numerals-10"], "replay-slow",
    params={"M.K.CC.compare-numerals-10": {"min": 0, "max": 10}})
add("numeral-writing/trace", "numeral-writing", "trace-numeral",
    ["M.K.CC.write-10", "M.K.CC.write-20"], "stroke-animation",
    params={"M.K.CC.write-10": {"min": 0, "max": 9}, "M.K.CC.write-20": {"min": 10, "max": 20}},
    answer_type="trace", tiers_=[{"tier": 1}, {"tier": 2}])

# --- compare, add, subtract ---
add("compare-groups/which-more", "compare-groups", "which-more",
    ["M.K.CC.compare-groups-count"], "count-along-animation",
    params={"M.K.CC.compare-groups-count": {"min": 1, "max": 9}})
add("compare-groups/match", "compare-groups", "match-groups",
    ["M.K.CC.compare-groups-match"], "auto-pair-lines",
    params={"M.K.CC.compare-groups-match": {"min": 2, "max": 5}},
    answer_type="match-pairs", tiers_=[{"tier": 1}, {"tier": 2}])
add("add-subtract/join", "add-subtract-stories", "join",
    ["M.K.OA.join-act-out", "M.K.OA.add-5-objects", "M.K.OA.word-add-5", "M.K.OA.add-10", "M.K.OA.word-10"],
    "count-along-animation",
    params={
        "M.K.OA.join-act-out": {"max_sum": 5},
        "M.K.OA.add-5-objects": {"max_sum": 5},
        "M.K.OA.word-add-5": {"max_sum": 5},
        "M.K.OA.add-10": {"max_sum": 10},
        "M.K.OA.word-10": {"max_sum": 10},
    }, future="$sum")
add("add-subtract/take", "add-subtract-stories", "take-away",
    ["M.K.OA.separate-act-out", "M.K.OA.subtract-5-objects", "M.K.OA.word-sub-5", "M.K.OA.subtract-10", "M.K.OA.word-10"],
    "count-along-animation",
    params={
        "M.K.OA.separate-act-out": {"max_start": 5},
        "M.K.OA.subtract-5-objects": {"max_start": 5},
        "M.K.OA.word-sub-5": {"max_start": 5},
        "M.K.OA.subtract-10": {"max_start": 10},
        "M.K.OA.word-10": {"max_start": 10},
    }, future="$left")
add("equation-symbols/pick", "equation-symbols", "equation", ["M.K.OA.equation-symbols"], "highlight-target",
    params={"M.K.OA.equation-symbols": {"max_sum": 5}})
add("number-facts/fact", "number-facts", "fact",
    ["M.K.OA.fluent-add-5", "M.K.OA.fluent-sub-5"], "replay-slow",
    params={"M.K.OA.fluent-add-5": {"op": "add", "max_sum": 5}, "M.K.OA.fluent-sub-5": {"op": "sub", "max_start": 5}},
    future="$answer")
add("decompose/split", "decompose-make-ten", "split",
    ["M.K.OA.decompose-5", "M.K.OA.decompose-10"], "snap-guides",
    params={"M.K.OA.decompose-5": {"total": 5}, "M.K.OA.decompose-10": {"min": 6, "max": 10}},
    answer_type="drag-count", tiers_=[{"tier": 1}, {"tier": 2}])
add("decompose/missing", "decompose-make-ten", "missing-part",
    ["M.K.OA.decompose-5", "M.K.OA.decompose-10"], "reveal-picture-support",
    params={"M.K.OA.decompose-5": {"max_total": 5}, "M.K.OA.decompose-10": {"max_total": 10}},
    future="$missing")
add("decompose/make-10", "decompose-make-ten", "ten-partner", ["M.K.OA.make-10"], "count-along-animation",
    future="$need")

# --- teens ---
add("teens/build-ten", "teens-ten-and-ones", "build-ten", ["M.K.NBT.ten-frame"], "snap-guides",
    answer_type="drag-count", tiers_=[{"tier": 1}, {"tier": 2}])
add("teens/build", "teens-ten-and-ones", "teen-build", ["M.K.NBT.teens-build"], "snap-guides",
    params={"M.K.NBT.teens-build": {"min": 11, "max": 19}}, answer_type="drag-count")
add("teens/numeral", "teens-ten-and-ones", "teen-numeral", ["M.K.NBT.teens-numeral"], "count-along-animation",
    params={"M.K.NBT.teens-numeral": {"min": 11, "max": 19}}, future="$n")
add("teens/equation", "teens-ten-and-ones", "teen-equation", ["M.K.NBT.teens-equation"], "highlight-target",
    params={"M.K.NBT.teens-equation": {"min": 11, "max": 19}})

# --- measure, sort, position, shapes ---
add("measure/attribute", "measure-attributes", "attribute", ["M.K.MD.attribute-names"], "highlight-target")
add("measure/several", "measure-attributes", "attribute-multi", ["M.K.MD.attribute-several"], "highlight-target",
    answer_type="tap-multi")
add("measure/length", "measure-attributes", "bars", ["M.K.MD.compare-length"], "highlight-target",
    params={"M.K.MD.compare-length": {"mode": "length"}})
add("measure/weight", "measure-attributes", "bars", ["M.K.MD.compare-weight"], "highlight-target",
    params={"M.K.MD.compare-weight": {"mode": "weight"}})
add("measure/differ", "measure-attributes", "compare-sentence", ["M.K.MD.describe-difference"], "replay-slow")
add("sort/by-shape", "sort-count-order", "sort-shapes", ["M.K.MD.sort-categories"], "snap-guides",
    answer_type="drag-to-slot")
add("sort/count", "sort-count-order", "category-count", ["M.K.MD.count-categories"], "count-along-animation",
    future="$n")
add("sort/order", "sort-count-order", "order-counts", ["M.K.MD.order-by-count"], "replay-slow",
    answer_type="drag-order")
add("position/tap", "position-words", "position", ["M.K.G.position-words"], "highlight-target")

shape_sets = {
    "M.K.G.name-2d-basic": {"shapes": "circle,square,triangle"},
    "M.K.G.name-2d-more": {"shapes": "rectangle,hexagon,triangle"},
    "M.K.G.shapes-any-orientation": {"shapes": "square,triangle,rectangle", "rotate": 1},
    "M.K.G.name-3d-basic": {"shapes": "cube,sphere"},
    "M.K.G.name-3d-more": {"shapes": "cone,cylinder,cube,sphere"},
}
add("shapes/find", "shape-recognition", "find-shape", list(shape_sets), "highlight-target", params=shape_sets)
add("shapes/all", "shape-recognition", "shape-multi",
    ["M.K.G.name-2d-basic", "M.K.G.shapes-any-orientation"], "highlight-target",
    params={"M.K.G.name-2d-basic": {"shapes": "circle,square,triangle"},
            "M.K.G.shapes-any-orientation": {"shapes": "triangle,square,circle", "rotate": 1}},
    answer_type="tap-multi")
add("shapes/flat-solid", "shape-recognition", "flat-solid", ["M.K.G.flat-or-solid"], "highlight-target",
    answer_type="drag-to-slot")
add("shapes/world", "shape-recognition", "shape-world", ["M.K.G.shapes-in-world"], "highlight-target")
add("shape-properties/sides", "shape-properties", "count-sides", ["M.K.G.sides-corners"], "count-along-animation",
    future="$n")
add("shape-properties/compare", "shape-properties", "shape-compare", ["M.K.G.compare-shapes"], "highlight-target")
add("shape-properties/build", "shape-properties", "build-sticks", ["M.K.G.build-shapes"], "snap-guides",
    answer_type="drag-count")
add("shape-properties/draw", "shape-properties", "trace-shape", ["M.K.G.draw-shapes"], "stroke-animation",
    answer_type="trace", tiers_=[{"tier": 1}, {"tier": 2}])
add("shape-properties/compose", "shape-properties", "compose", ["M.K.G.compose-shapes"], "highlight-target")

# --- reading ---
add("print/first-word", "print-concepts", "first-word", ["R.K.RF1.print-direction"], "replay-slow")
add("print/follow", "print-concepts", "follow-words", ["R.K.RF1.speech-to-print"], "replay-slow",
    answer_type="tap-each")
add("print/count-words", "print-concepts", "count-words", ["R.K.RF1.word-spaces"], "replay-slow", future="$n")

letter_params = {
    "R.K.RF1.letter-names-1": {"group": 1},
    "R.K.RF1.letter-names-2": {"group": 2},
    "R.K.RF1.letter-names-3": {"group": 3},
    "R.K.RF1.letter-names-4": {"group": 4},
    "R.K.RF1.letters-all": {"group": 4, "any_group": 1},
}
add("letters/find", "letter-names", "find-letter", list(letter_params), "replay-slow", params=letter_params, future="$letter")
add("letters/match-case", "letter-names", "match-case", ["R.K.RF1.letters-all"], "highlight-target",
    params={"R.K.RF1.letters-all": {"group": 4}}, answer_type="match-pairs", tiers_=[{"tier": 1}, {"tier": 2}])

add("phon/rhyme-yn", "phonological-awareness", "rhyme-yn", ["R.K.RF2.rhyme-recognize"], "replay-slow")
add("phon/rhyme-pick", "phonological-awareness", "pick-rhyme", ["R.K.RF2.rhyme-produce"], "replay-slow")
spoken_params = {
    "R.K.RF2.syllable-count": {"task": "syllables"},
    "R.K.RF2.syllable-blend-segment": {"task": "syllable-blend"},
    "R.K.RF2.onset-rime-blend": {"task": "onset-blend"},
    "R.K.RF2.onset-rime-segment": {"task": "initial"},
    "R.K.RF2.initial-sound": {"task": "initial"},
    "R.K.RF2.final-sound": {"task": "final"},
    "R.K.RF2.phoneme-blend": {"task": "blend"},
    "R.K.RF2.medial-vowel": {"task": "medial"},
    "R.K.RF2.sound-add-substitute": {"task": "change"},
    "R.K.RF2.phoneme-segment": {"task": "segment"},
}
add("phon/spoken", "phonological-awareness", "spoken", list(spoken_params), "sound-by-sound", params=spoken_params)

sound_params = {
    "R.K.RF3.sound-g1": {"group": 1, "kind": "any"},
    "R.K.RF3.sound-g2": {"group": 2, "kind": "any"},
    "R.K.RF3.sound-g3": {"group": 3, "kind": "any"},
    "R.K.RF3.sound-g4": {"group": 4, "kind": "any"},
    "R.K.RF3.short-vowels": {"group": 3, "kind": "vowel-short"},
    "R.K.RF3.consonant-sounds": {"group": 4, "kind": "consonant"},
    "R.K.RF3.long-vowels": {"group": 3, "kind": "vowel-long"},
}
add("sounds/letter", "letter-sounds", "letter-sound", list(sound_params), "replay-slow", params=sound_params)
add("sounds/picture", "letter-sounds", "picture-letter",
    ["R.K.RF3.sound-g1", "R.K.RF3.sound-g2", "R.K.RF3.sound-g3", "R.K.RF3.short-vowels"],
    "reveal-picture-support",
    params={
        "R.K.RF3.sound-g1": {"group": 1, "kind": "any"},
        "R.K.RF3.sound-g2": {"group": 2, "kind": "any"},
        "R.K.RF3.sound-g3": {"group": 3, "kind": "any"},
        "R.K.RF3.short-vowels": {"group": 3, "kind": "vowel-short"},
    })

for n, sid in [(1, "R.K.RF3.sight-set-1"), (2, "R.K.RF3.sight-set-2"), (3, "R.K.RF3.sight-set-3")]:
    add(f"sight/set-{n}", "sight-words", "sight-word", [sid], "reveal-picture-support",
        params={sid: {"set": n}}, word_set=n, future="$word")

dec_params = {
    "R.K.RF3.blend-vc": {"pattern": "vc", "max_group": 1},
    "R.K.RF3.read-cvc-a": {"pattern": "cvc", "vowel": "a", "max_group": 4},
    "R.K.RF3.minimal-pairs": {"pattern": "minimal", "max_group": 4},
    "R.K.RF3.cvc-mixed": {"pattern": "cvc", "max_group": 4},
}
add("decoding/which-word", "decoding", "decode-word", list(dec_params), "sound-by-sound", params=dec_params, future="$word")
add("decoding/build", "decoding", "build-word",
    ["R.K.RF3.read-cvc-a", "R.K.RF3.cvc-mixed", "R.K.RF3.minimal-pairs"], "sound-by-sound",
    params={
        "R.K.RF3.read-cvc-a": {"pattern": "cvc", "vowel": "a", "max_group": 4},
        "R.K.RF3.cvc-mixed": {"pattern": "cvc", "max_group": 4},
        "R.K.RF3.minimal-pairs": {"pattern": "minimal", "max_group": 4},
    }, answer_type="drag-to-slot")

add("emergent/sentence", "emergent-reading", "sentence",
    ["R.K.RF4.read-simple-sentence", "R.K.RF4.emergent-reader-1", "R.K.RF4.emergent-reader-2"],
    "replay-slow")

passage_skills = [
    s["id"] for s in SKILLS
    if s["family"] in ("literature-comprehension", "informational-comprehension", "vocabulary")
    or s["id"] == "R.K.RF4.reread-and-answer"
]
# book-parts, sort, and opposites have their own activities
passage_skills = [s for s in passage_skills if s not in ("R.K.RI.book-parts", "R.K.L.sort-concepts", "R.K.L.opposites")]
add("comprehension/question", "literature-comprehension", "passage", passage_skills, "replay-evidence-sentence",
    tiers_=[{"tier": 1, "choices": 2}, {"tier": 2, "choices": 3}])
add("info/book-parts", "informational-comprehension", "book-parts", ["R.K.RI.book-parts"], "highlight-target")
add("vocab/sort", "vocabulary", "sort-category", ["R.K.L.sort-concepts"], "snap-guides", answer_type="drag-to-slot")
add("vocab/opposites", "vocabulary", "opposites", ["R.K.L.opposites"], "highlight-target",
    answer_type="match-pairs", tiers_=[{"tier": 1}, {"tier": 2}])

covered = set()
for t in TEMPLATES:
    for s in t["skills"]:
        if s not in BY_ID:
            raise SystemExit(f"unknown skill on template {t['template_id']}: {s}")
        covered.add(s)
missing = [s["id"] for s in SKILLS if s["id"] not in covered]
if missing:
    raise SystemExit("skills with no template:\n" + "\n".join(missing))

(CONTENT / "templates").mkdir(exist_ok=True)
(CONTENT / "templates" / "k-templates.json").write_text(
    json.dumps({"_note": "Playable K templates. One generator name per activity. Skill ranges live in skill_params so new grades are data.",
                "schema_version": 1, "templates": TEMPLATES}, indent=2) + "\n",
    encoding="utf-8",
)
print("templates", len(TEMPLATES), "skills", len(covered))

# ---------- banks ----------
countables = [
    {"id": "apple", "emoji": "🍎", "singular": "apple", "plural": "apples"},
    {"id": "star", "emoji": "⭐", "singular": "star", "plural": "stars"},
    {"id": "fish", "emoji": "🐟", "singular": "fish", "plural": "fish"},
    {"id": "ball", "emoji": "⚽", "singular": "ball", "plural": "balls"},
    {"id": "bird", "emoji": "🐦", "singular": "bird", "plural": "birds"},
    {"id": "flower", "emoji": "🌸", "singular": "flower", "plural": "flowers"},
    {"id": "car", "emoji": "🚗", "singular": "car", "plural": "cars"},
    {"id": "cookie", "emoji": "🍪", "singular": "cookie", "plural": "cookies"},
    {"id": "duck", "emoji": "🦆", "singular": "duck", "plural": "ducks"},
    {"id": "bug", "emoji": "🐞", "singular": "bug", "plural": "bugs"},
    {"id": "balloon", "emoji": "🎈", "singular": "balloon", "plural": "balloons"},
    {"id": "shell", "emoji": "🐚", "singular": "shell", "plural": "shells"},
    {"id": "leaf", "emoji": "🍃", "singular": "leaf", "plural": "leaves"},
    {"id": "heart", "emoji": "❤️", "singular": "heart", "plural": "hearts"},
]
(CONTENT / "banks" / "countables.json").write_text(json.dumps({"items": countables}, indent=2) + "\n", encoding="utf-8")


def sw(word, emoji, syllables, parts, onset, rime, phonemes, initial, final, medial):
    return {
        "word": word, "emoji": emoji, "syllables": syllables, "parts": parts,
        "onset": onset, "rime": rime, "phonemes": phonemes,
        "initial": initial, "final": final, "medial": medial,
    }


spoken = [
    sw("cat", "🐱", 1, ["cat"], "c", "at", ["c", "a", "t"], "c", "t", "a"),
    sw("sun", "☀️", 1, ["sun"], "s", "un", ["s", "u", "n"], "s", "n", "u"),
    sw("pig", "🐷", 1, ["pig"], "p", "ig", ["p", "i", "g"], "p", "g", "i"),
    sw("dog", "🐶", 1, ["dog"], "d", "og", ["d", "o", "g"], "d", "g", "o"),
    sw("hat", "🎩", 1, ["hat"], "h", "at", ["h", "a", "t"], "h", "t", "a"),
    sw("fish", "🐟", 1, ["fish"], "f", "ish", ["f", "i", "sh"], "f", "sh", "i"),
    sw("moon", "🌙", 1, ["moon"], "m", "oon", ["m", "oo", "n"], "m", "n", "oo"),
    sw("star", "⭐", 1, ["star"], "st", "ar", ["s", "t", "ar"], "s", "r", "ar"),
    sw("snake", "🐍", 1, ["snake"], "sn", "ake", ["s", "n", "a", "k"], "s", "k", "a"),
    sw("bee", "🐝", 1, ["bee"], "b", "ee", ["b", "ee"], "b", "ee", "ee"),
    sw("nut", "🥜", 1, ["nut"], "n", "ut", ["n", "u", "t"], "n", "t", "u"),
    sw("kite", "🪁", 1, ["kite"], "k", "ite", ["k", "i", "t"], "k", "t", "i"),
    sw("bear", "🐻", 1, ["bear"], "b", "ear", ["b", "ear"], "b", "r", "ea"),
    sw("goat", "🐐", 1, ["goat"], "g", "oat", ["g", "oa", "t"], "g", "t", "o"),
    sw("tiger", "🐯", 2, ["ti", "ger"], "t", "iger", ["t", "i", "ger"], "t", "r", "i"),
    sw("apple", "🍎", 2, ["ap", "ple"], "", "apple", ["a", "p", "l"], "a", "l", "a"),
    sw("rabbit", "🐰", 2, ["rab", "bit"], "r", "abbit", ["r", "a", "b", "it"], "r", "t", "a"),
    sw("lion", "🦁", 2, ["li", "on"], "l", "ion", ["l", "i", "on"], "l", "n", "i"),
    sw("balloon", "🎈", 2, ["ba", "lloon"], "b", "alloon", ["b", "a", "ll", "oo", "n"], "b", "n", "a"),
    sw("cookie", "🍪", 2, ["coo", "kie"], "c", "ookie", ["c", "oo", "k", "ee"], "c", "ee", "oo"),
    sw("banana", "🍌", 3, ["ba", "na", "na"], "b", "anana", ["b", "a", "n", "a", "n", "a"], "b", "a", "a"),
    sw("elephant", "🐘", 3, ["el", "e", "phant"], "", "elephant", ["e", "l", "a", "f", "n", "t"], "e", "t", "e"),
]
(CONTENT / "banks" / "spoken-words.json").write_text(json.dumps({"words": spoken}, indent=2) + "\n", encoding="utf-8")

vocab = {
    "categories": [
        {"id": "animals", "label": "Animals", "emoji": "🐱"},
        {"id": "foods", "label": "Foods", "emoji": "🍎"},
        {"id": "toys", "label": "Toys", "emoji": "🪁"},
    ],
    "items": [
        {"id": "cat", "label": "cat", "emoji": "🐱", "category": "animals"},
        {"id": "dog", "label": "dog", "emoji": "🐶", "category": "animals"},
        {"id": "bird", "label": "bird", "emoji": "🐦", "category": "animals"},
        {"id": "fish", "label": "fish", "emoji": "🐟", "category": "animals"},
        {"id": "apple", "label": "apple", "emoji": "🍎", "category": "foods"},
        {"id": "cookie", "label": "cookie", "emoji": "🍪", "category": "foods"},
        {"id": "banana", "label": "banana", "emoji": "🍌", "category": "foods"},
        {"id": "kite", "label": "kite", "emoji": "🪁", "category": "toys"},
        {"id": "ball", "label": "ball", "emoji": "⚽", "category": "toys"},
        {"id": "balloon", "label": "balloon", "emoji": "🎈", "category": "toys"},
    ],
    "opposites": [
        {"a": {"id": "big", "label": "big", "emoji": "🐘"}, "b": {"id": "little", "label": "little", "emoji": "🐭"}},
        {"a": {"id": "hot", "label": "hot", "emoji": "☀️"}, "b": {"id": "cold", "label": "cold", "emoji": "❄️"}},
        {"a": {"id": "up", "label": "up", "emoji": "⬆️"}, "b": {"id": "down", "label": "down", "emoji": "⬇️"}},
        {"a": {"id": "day", "label": "day", "emoji": "☀️"}, "b": {"id": "night", "label": "night", "emoji": "🌙"}},
        {"a": {"id": "happy", "label": "happy", "emoji": "😊"}, "b": {"id": "sad", "label": "sad", "emoji": "😢"}},
    ],
}
(CONTENT / "banks" / "vocabulary.json").write_text(json.dumps(vocab, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

phrases = {
    "sentences": [
        {"text": "I see a cat.", "emoji": "🐱", "words": ["I", "see", "a", "cat"]},
        {"text": "The dog can run.", "emoji": "🐶", "words": ["The", "dog", "can", "run"]},
        {"text": "A pig is in the sun.", "emoji": "🐷", "words": ["A", "pig", "is", "in", "the", "sun"]},
        {"text": "I have a red hat.", "emoji": "🎩", "words": ["I", "have", "a", "red", "hat"]},
        {"text": "The bug is big.", "emoji": "🐛", "words": ["The", "bug", "is", "big"]},
        {"text": "Sam has a kite.", "emoji": "🪁", "words": ["Sam", "has", "a", "kite"]},
        {"text": "The fish can swim.", "emoji": "🐟", "words": ["The", "fish", "can", "swim"]},
        {"text": "I like the cookie.", "emoji": "🍪", "words": ["I", "like", "the", "cookie"]},
    ]
}
(CONTENT / "banks" / "phrases.json").write_text(json.dumps(phrases, indent=2) + "\n", encoding="utf-8")


def q(skills, prompt, choices, answer, evidence="", answer_type="tap-choice", order=None):
    row = {
        "skills": skills,
        "prompt": prompt,
        "evidence": evidence,
        "answer_type": answer_type,
        "choices": choices,
        "answer": answer,
    }
    if order is not None:
        row["order"] = order
    return row


def ch(i, label, emoji):
    return {"id": i, "label": label, "emoji": emoji}


passages = {
    "passages": [
        {
            "id": "poem-rain",
            "title": "Rain",
            "emoji": "🌧️",
            "sentences": ["Pitter patter, rain.", "Drops on the window pane.", "Tap, tap, tap."],
            "questions": [
                q(["R.K.RL.text-types"], "Is this a story or a poem?",
                  [ch("poem", "A poem", "🌧️"), ch("story", "A story book", "📖")], "poem",
                  "Pitter patter, rain."),
            ],
        },
        {
            "id": "title-mia",
            "title": "Mia's Red Kite",
            "emoji": "🪁",
            "sentences": ["The title page says: words by Ana, pictures by Leo.", "Mia has a red kite."],
            "questions": [
                q(["R.K.RL.author-illustrator-story", "R.K.RI.author-illustrator-info"],
                  "Who wrote the words?",
                  [ch("ana", "Ana, the author", "✏️"), ch("leo", "Leo, the artist", "🎨") if False else ch("leo", "Leo, the artist", "👧")],
                  "ana", "The title page says: words by Ana, pictures by Leo."),
            ],
        },
        {
            "id": "read-along-lit",
            "title": "The Big Hat",
            "emoji": "🎩",
            "sentences": ["Sam has a big hat.", "The hat is red.", "A cat sits on the hat."],
            "questions": [
                q(["R.K.RL.read-along-lit"], "What did you hear about the hat?",
                  [ch("red", "It is red", "🎩"), ch("blue", "It is blue", "🐟"), ch("green", "It is a fish", "🐠") if False else ch("fish", "It is a fish", "🐟")],
                  "red", "The hat is red."),
                q(["R.K.RL.illustrations-story"], "Which picture matches the story?",
                  [ch("cat", "A cat on a hat", "🐱"), ch("bee", "A bee on a flower", "🐝")],
                  "cat", "A cat sits on the hat."),
                q(["R.K.RL.compare-characters"], "Sam is kind. Mia is kind. What is the same?",
                  [ch("kind", "They are both kind", "😊"), ch("hats", "They both wear hats", "🎩"), ch("birds", "They are both birds", "🐦")],
                  "kind", "Sam is kind. Mia is kind."),
            ],
        },
        {
            "id": "info-bees-extra",
            "title": "Honey Bees",
            "emoji": "🐝",
            "sentences": ["Honey bees are insects.", "A bee has six legs.", "Bees make honey.", "Bees live in a hive."],
            "questions": [
                q(["R.K.RI.read-along-info"], "What do bees make?",
                  [ch("honey", "Honey", "🍯"), ch("milk", "Milk", "🥛") if False else ch("hats", "Hats", "🎩")],
                  "honey", "Bees make honey."),
                q(["R.K.RI.connect-ideas"], "Bees live in a hive. A hive is their home. Which picture shows a home?",
                  [ch("hive", "A home", "🏠"), ch("kite", "A kite", "🪁")],
                  "hive", "Bees live in a hive."),
                q(["R.K.RI.unknown-words-info"], "Which picture shows a hive?",
                  [ch("hive", "A hive", "🏠"), ch("hat", "A hat", "🎩"), ch("fish", "A fish", "🐟")],
                  "hive", "Bees live in a hive."),
                q(["R.K.RI.picture-text-info"], "The book says bees have six legs. Which picture matches?",
                  [ch("bee", "A bee", "🐝"), ch("fish", "A fish", "🐟")],
                  "bee", "A bee has six legs."),
                q(["R.K.RI.compare-two-texts"], "One book is about bees. One book is about fish. What is different?",
                  [ch("topic", "They are about different animals", "🐝"), ch("same", "They are the same book", "📖")],
                  "topic", "One book is about bees. One book is about fish."),
                q(["R.K.RI.author-reasons"], "The author says bees are insects because they have six legs. Why does the author say that?",
                  [ch("legs", "Because bees have six legs", "🐝"), ch("honey", "Because honey is sweet", "🍯")],
                  "legs", "A bee has six legs."),
            ],
        },
        {
            "id": "reread",
            "title": "On the Hill",
            "emoji": "⛰️",
            "sentences": ["Mia runs up the hill.", "The kite flies up.", "Mia laughs."],
            "questions": [
                q(["R.K.RF4.reread-and-answer", "R.K.RL.answer-details"], "What happened on the hill?",
                  [ch("kite", "The kite flies up", "🪁"), ch("bed", "Mia goes to bed", "🛏️")],
                  "kite", "The kite flies up."),
            ],
        },
        {
            "id": "kite-story",
            "title": "Mia's Red Kite",
            "emoji": "🪁",
            "sentences": [
                "Mia has a red kite.",
                "She runs up the hill.",
                "The wind blows. The kite flies up!",
                "A bird sits on the kite.",
                "Mia laughs.",
            ],
            "questions": [
                q(["R.K.RL.identify-characters", "R.K.RL.answer-details"], "Who has the kite?",
                  [ch("mia", "Mia", "👧"), ch("bird", "the bird", "🐦")], "mia", "Mia has a red kite."),
                q(["R.K.RL.identify-setting"], "Where does Mia run?",
                  [ch("hill", "up the hill", "⛰️"), ch("bed", "to bed", "🛏️")], "hill", "She runs up the hill."),
                q(["R.K.RL.unknown-words-story"], "Which picture shows a hill?",
                  [ch("hill", "a hill", "⛰️"), ch("hat", "a hat", "🎩")], "hill", "She runs up the hill."),
                q(["R.K.RL.retell-familiar", "R.K.RL.identify-events"], "What happened first?",
                  [ch("run", "Mia runs up the hill", "🏃"), ch("bird", "A bird sits on the kite", "🐦"), ch("fly", "The kite flies up", "🪁")],
                  "run", "She runs up the hill."),
            ],
        },
        {
            "id": "bees-core",
            "title": "Honey Bees",
            "emoji": "🐝",
            "sentences": ["Honey bees are insects.", "A bee has six legs.", "Bees make honey.", "Bees live in a hive."],
            "questions": [
                q(["R.K.RI.main-topic"], "What is this book about?",
                  [ch("bees", "honey bees", "🐝"), ch("fish", "fish", "🐟"), ch("kites", "kites", "🪁")],
                  "bees", "Honey bees are insects."),
                q(["R.K.RI.answer-details-info", "R.K.RI.retell-details-info"], "How many legs does a bee have?",
                  [ch("six", "six", "🐝"), ch("two", "two", "🦆"), ch("ten", "ten", "⭐")],
                  "six", "A bee has six legs."),
            ],
        },
        {
            "id": "vocab",
            "title": "Word play",
            "emoji": "📖",
            "sentences": ["The bat flew at night.", "Mia can run fast.", "The cats nap.", "Sam is unhappy.", "Walk is slow. Run is fast."],
            "questions": [
                q(["R.K.L.multiple-meaning"], "The bat flew at night. Which bat is it?",
                  [ch("animal", "A flying animal", "🦇"), ch("stick", "A bat for a ball game", "🏏")],
                  "animal", "The bat flew at night."),
                q(["R.K.L.affix-clues"], "Which picture shows more than one cat?",
                  [ch("cats", "cats", "🐱"), ch("cat", "one cat", "🐈")],
                  "cats", "The cats nap."),
                q(["R.K.L.real-life-connections"], "Which of these belongs in a kitchen?",
                  [ch("cookie", "A cookie", "🍪"), ch("kite", "A kite", "🪁"), ch("bed", "A bed", "🛏️")],
                  "cookie", "Which of these belongs in a kitchen?"),
                q(["R.K.L.verb-shades"], "Which one is faster?",
                  [ch("run", "Run", "🏃"), ch("walk", "Walk", "🚶")],
                  "run", "Walk is slow. Run is fast."),
                q(["R.K.L.use-new-words"], "Which sentence uses the word hill?",
                  [ch("hill", "Mia runs up the hill.", "⛰️"), ch("hat", "Sam has a hat.", "🎩")],
                  "hill", "Mia runs up the hill."),
            ],
        },
    ]
}
# The conditional ch() above used `if False` to avoid missing emoji. Clean leo artist emoji: we have girl.
# Fix title question second choice emoji already girl. Remove dead branches by rewriting file cleanly below.
(CONTENT / "banks" / "passages.json").write_text(json.dumps(passages, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

# domains
domains = {
    "CC": "Counting",
    "OA": "Adding and taking away",
    "NBT": "Teen numbers",
    "MD": "Measuring and data",
    "G": "Shapes and places",
    "RF1": "Print and letters",
    "RF2": "Sounds in words",
    "RF3": "Letters and words",
    "RF4": "Little books",
    "RL": "Stories",
    "RI": "Information books",
    "L": "Word meanings",
}
(CONTENT / "domains.json").write_text(json.dumps(domains, indent=2) + "\n", encoding="utf-8")


def densify(points, step=8):
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        dist = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, int(dist // step))
        for i in range(1, n + 1):
            t = i / n
            out.append([round(a[0] + (b[0] - a[0]) * t, 1), round(a[1] + (b[1] - a[1]) * t, 1)])
    return out


def ellipse(cx, cy, rx, ry, n=28, start=0):
    pts = []
    for i in range(n + 1):
        a = start + 2 * math.pi * i / n
        pts.append([round(cx + rx * math.cos(a), 1), round(cy + ry * math.sin(a), 1)])
    return pts


strokes = {
    "0": [ellipse(50, 50, 26, 34)],
    "1": [densify([[32, 28], [50, 12], [50, 88]])],
    "2": [densify([[22, 32], [30, 16], [52, 14], [72, 28], [68, 46], [22, 86], [78, 86]])],
    "3": [densify([[24, 22], [48, 12], [70, 24], [62, 42], [46, 48], [68, 58], [70, 76], [46, 90], [24, 76]])],
    "4": [densify([[68, 86], [68, 14], [22, 62], [78, 62]])],
    "5": [densify([[72, 16], [28, 16], [26, 46], [48, 40], [70, 52], [68, 76], [46, 90], [24, 76]])],
    "6": [densify([[64, 18], [40, 16], [22, 40], [24, 70], [40, 88], [62, 80], [70, 62], [52, 50], [30, 62]])],
    "7": [densify([[20, 16], [76, 16], [40, 88]])],
    "8": [ellipse(50, 32, 22, 16), ellipse(50, 68, 24, 20)],
    "9": [densify([[58, 48], [40, 52], [24, 36], [32, 16], [54, 14], [70, 30], [64, 48], [58, 48], [62, 88]])],
    "circle": [ellipse(50, 50, 30, 30)],
    "triangle": [densify([[50, 12], [86, 84], [14, 84], [50, 12]])],
    "square": [densify([[18, 18], [82, 18], [82, 82], [18, 82], [18, 18]])],
    "rectangle": [densify([[12, 28], [88, 28], [88, 72], [12, 72], [12, 28]])],
}
(CONTENT / "strokes.json").write_text(json.dumps(strokes), encoding="utf-8")

# audio manifest from letters + words
letters = json.loads((CONTENT / "banks" / "letters.json").read_text(encoding="utf-8"))["letters"]
FB = {
    "s": ("sss, as in sun", True),
    "a": ("short a, as in apple", True),
    "t": ("the first sound in tiger", False),
    "i": ("short i, as in iguana", True),
    "p": ("the first sound in pig", False),
    "n": ("nnn, as in nut", True),
    "c": ("the first sound in cat", False),
    "k": ("the first sound in kite", False),
    "e": ("short e, as in egg", True),
    "h": ("the first sound in hat", False),
    "r": ("rrr, as in rabbit", True),
    "m": ("mmm, as in moon", True),
    "d": ("the first sound in dog", False),
    "g": ("the first sound in goat", False),
    "o": ("short o, as in octopus", True),
    "u": ("short u, as in umbrella", True),
    "l": ("lll, as in lion", True),
    "f": ("fff, as in fish", True),
    "b": ("the first sound in bear", False),
    "j": ("the first sound in juice", False),
    "z": ("zzz, as in zebra", True),
    "w": ("the first sound in watch", False),
    "v": ("vvv, as in van", True),
    "y": ("the first sound in yo-yo", False),
    "x": ("the last sound in fox", False),
    "q": ("kw, as in queen", False),
}
LONG = {
    "a": "long a, as in cake",
    "e": "long e, as in feet",
    "i": "long i, as in bike",
    "o": "long o, as in boat",
    "u": "long u, as in mule",
}
ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
        "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def number_word(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n == 100:
        return "one hundred"
    if n < 100:
        t, o = divmod(n, 10)
        return TENS[t] if o == 0 else f"{TENS[t]}-{ONES[o]}"
    return str(n)


clips = []
seen = set()


def clip(**kwargs):
    if kwargs["id"] in seen:
        return
    seen.add(kwargs["id"])
    kwargs.setdefault("status", "needs-recording")
    clips.append(kwargs)


for L in letters:
    fb, cont = FB[L["letter"]]
    clip(id=L["sound_audio"], kind="phoneme", phoneme=f"/{L['letter']}/", text=fb, fallback_text=fb,
         file=f"audio/phon/{L['letter']}.mp3", continuous=cont, letter=L["letter"])
    clip(id=L["name_audio"], kind="letter-name", text=L["upper"], file=f"audio/letter/{L['letter']}.mp3")
    if L.get("long_sound_audio"):
        long_fb = LONG[L["letter"]]
        clip(id=L["long_sound_audio"], kind="phoneme", phoneme=f"long /{L['letter']}/", text=long_fb,
             fallback_text=long_fb, file=f"audio/phon/{L['letter']}_long.mp3", continuous=True, letter=L["letter"])

for n in list(range(0, 21)) + list(range(30, 101, 10)):
    word = number_word(n)
    clip(id=f"aud.num.{n}", kind="number", text=word, file=f"audio/num/{n}.mp3")

phrases_audio = {
    "aud.phrase.how_many": "How many?",
    "aud.phrase.find_the_letter": "Find the letter.",
    "aud.phrase.which_sound": "Which letter makes this sound?",
    "aud.phrase.find_the_word": "Find the word.",
    "aud.phrase.what_next": "What comes next?",
    "aud.phrase.try_again": "Try again.",
    "aud.phrase.yes": "Yes! That is it.",
    "aud.phrase.listen": "Listen.",
    "aud.phrase.trace": "Trace the number.",
}
for cid, text in phrases_audio.items():
    clip(id=cid, kind="phrase", text=text, file=f"audio/phrase/{cid.split('.')[-1]}.mp3")

dolch = json.loads((CONTENT / "banks" / "dolch-sight-words.json").read_text(encoding="utf-8"))
for w in dolch["words"]:
    clip(id=w["audio"], kind="word", text=w["word"], file=f"audio/word/{w['word']}.mp3")
cvc = json.loads((CONTENT / "banks" / "cvc-words.sample.json").read_text(encoding="utf-8"))
for w in cvc["words"]:
    clip(id=w["audio"], kind="word", text=w["word"], file=f"audio/word/{w['word']}.mp3")

audio = {
    "_note": "Drop an mp3 at file and set status to ready. Ready clips replace speech synthesis. Phoneme clips should be the pure sound; until then the app speaks fallback_text and shows a sound-helper label.",
    "schema_version": 1,
    "format": {"default": "mp3 mono"},
    "clips": clips,
}
(CONTENT / "audio-manifest.k.json").write_text(json.dumps(audio, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("clips", len(clips))

art = {
    "_note": "Pictures of things are bundled OpenMoji SVGs (CC BY-SA 4.0). Shapes, ten frames, counters, and books are drawn by the app.",
    "schema_version": 1,
    "sets": [
        {
            "id": "openmoji",
            "license": "CC BY-SA 4.0",
            "attribution": "All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0",
            "source": "https://openmoji.org",
            "file_pattern": "art/openmoji/{HEX}.svg",
            "map": "emoji-map.json",
        },
        {"id": "custom", "use": "shapes, ten frames, number strips, bars, balance, books, stroke guides", "generated": True},
    ],
    "lists": {"countables": countables},
}
(CONTENT / "art-manifest.k.json").write_text(json.dumps(art, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

packs_path = CONTENT / "packs.json"
packs = json.loads(packs_path.read_text(encoding="utf-8"))
for p in packs["packs"]:
    if p["id"] == "k":
        p["banks"] = [
            "banks/dolch-sight-words.json",
            "banks/letters.json",
            "banks/cvc-words.json",
            "banks/rhyme-families.json",
            "banks/stories.json",
            "banks/countables.json",
            "banks/spoken-words.json",
            "banks/vocabulary.json",
            "banks/phrases.json",
            "banks/passages.json",
        ]
packs_path.write_text(json.dumps(packs, indent=2) + "\n", encoding="utf-8")
qskills = set()
for p in passages["passages"]:
    for qu in p["questions"]:
        qskills.update(qu["skills"])
missing_q = [s for s in passage_skills if s not in qskills]
if missing_q:
    raise SystemExit("passage skills without a question:\n" + "\n".join(missing_q))
print("wrote content")
