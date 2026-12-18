"""Write kindergarten concept lessons. The adding sample is left as authored."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "content" / "concept-lessons"
DURS = [14000, 16000, 18000, 18000, 18000, 14000, 14000, 16000]
PHONICS = {
    "concept.k.letter-sounds",
    "concept.k.sounds-in-words",
    "concept.k.blend-words",
    "concept.k.rhymes",
    "concept.k.syllables",
}


def S(ms, i, **k):
    return {"at_ms": ms, "op": "show", "id": i, **k}


def em(ms, i, emoji, x, y):
    return S(ms, i, kind="emoji", emoji=emoji, x=x, y=y)


def tx(ms, i, text, x, y, scale=1.2):
    return S(ms, i, kind="text", text=text, x=x, y=y, scale=scale)


def sh(ms, i, shape, x, y):
    return S(ms, i, kind="shape", shape=shape, x=x, y=y)


def E(ms, parts, shown):
    return {"at_ms": ms, "op": "equation", "parts": parts, "shown": shown}


def N(ms, marker, mn=0, mx=10):
    return {"at_ms": ms, "op": "number-line", "min": mn, "max": mx, "marker": marker}


def TF(ms, filled, added=0):
    return {"at_ms": ms, "op": "ten-frame", "filled": filled, "added": added}


def H(ms, *ids):
    return {"at_ms": ms, "op": "highlight", "ids": list(ids)}


def tiles(ms, letters, joined=False):
    return {"at_ms": ms, "op": "tiles", "letters": list(letters), "joined": joined}


def pairs(ms, left, right, links=0):
    return {"at_ms": ms, "op": "pairs", "left": list(left), "right": list(right), "links": links}


def book(ms, title, lines, shown):
    return {"at_ms": ms, "op": "book", "title": title, "lines": list(lines), "shown": shown}


def sort(ms, bins, item="", bin_name=""):
    return {"at_ms": ms, "op": "sort", "bins": list(bins), "item": item, "bin": bin_name}


def compare(ms, left, right, mark=""):
    return {"at_ms": ms, "op": "compare", "left": [left], "right": [right], "mark": mark}


def tap(prompt, options, correct, praise, gently):
    return {
        "answer_type": "tap-choice",
        "prompt": prompt,
        "choices": [{"id": str(i), "label": label} for i, label in enumerate(options)],
        "correct_ids": [str(options.index(correct))],
        "praise": praise,
        "gently": gently,
    }


def pad(prompt, number, praise, gently, digits=2):
    return {
        "answer_type": "number-pad",
        "prompt": prompt,
        "numeric_answer": number,
        "max_digits": digits,
        "praise": praise,
        "gently": gently,
    }


def lesson(lid, title, subject, summary, skill_ids, beats):
    assert len(beats) == 8, lid
    out_beats = []
    for index, (bid, caption, text, actions, check) in enumerate(beats):
        beat = {
            "id": bid,
            "duration_ms": DURS[index],
            "caption": caption,
            "narration": {"text": text, "clip_id": f"aud.concept.{lid.split('.')[-1]}.{bid}"},
            "actions": actions,
        }
        if check:
            beat["kind"] = "your-turn"
            beat["check"] = check
        out_beats.append(beat)
    return {
        "_note": "Concept lesson. See docs/concept-lessons.md.",
        "id": lid,
        "title": title,
        "grade": "K",
        "subject": subject,
        "summary": summary,
        "covers": [f"skill:{skill}" for skill in skill_ids],
        "beats": out_beats,
    }


LESSONS = []

def add(item):
    LESSONS.append(item)


add(lesson(
    "concept.k.counting-on",
    "Counting on",
    "Math",
    "The next number, counting to 10 and 20, and starting in the middle.",
    ["M.K.CC.count-10", "M.K.CC.count-20", "M.K.CC.count-on-10", "M.K.CC.count-on-20"],
    [
        ("hello", "Each number has a next number.", "We can count in order. Every number has a next number. Listen. One comes, then two.", [tx(0, "t", "1, 2, 3", 50, 46)], None),
        ("ten", "After 4 comes 5.", "Count to ten with me. One, two, three, four. The next number is five.", [N(0, 4, 0, 10), N(8000, 5, 0, 10)], None),
        ("twenty", "After 14 comes 15.", "Now a bigger number. Fourteen. The next number is fifteen. The teens keep going.", [N(0, 14, 10, 20), N(8000, 15, 10, 20)], None),
        ("start", "Start at 6. What comes next?", "We can start in the middle. Start at six. The next number is seven.", [N(0, 6, 1, 10), N(8000, 7, 1, 10)], None),
        ("order", "3, 4, 5 are in order.", "Numbers in order go up by one each time. Three, four, five. That is the right order.", [tx(0, "a", "3", 25, 48), tx(2000, "b", "4", 50, 48), tx(4000, "c", "5", 75, 48)], None),
        ("turn1", "What number comes after 8?", "Your turn. What number comes after eight?", [N(0, 8, 0, 10)], pad("What comes after 8?", 9, "Yes. After eight comes nine.", "After eight comes nine.", 2)),
        ("turn2", "Start at 12. What comes next?", "One more. Start at twelve. What comes next? Type the number.", [N(0, 12, 10, 20)], pad("What comes after 12?", 13, "Yes. After twelve comes thirteen.", "After twelve comes thirteen.", 2)),
        ("wrap", "The next number is one more.", "You did it. Counting on means the next number is one more.", [tx(0, "t", "Next is one more", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.counting-far",
    "Counting to 100",
    "Math",
    "Count by ones, count by tens, and start from a big number.",
    ["M.K.CC.count-100-ones", "M.K.CC.count-100-tens", "M.K.CC.count-on-100"],
    [
        ("hello", "We can count a long way.", "We can count past twenty, all the way toward one hundred. We still say one more each time.", [tx(0, "t", "… 98, 99, 100", 50, 46)], None),
        ("ones", "After 29 comes 30.", "By ones, twenty-nine comes, then thirty. The tens place changes.", [N(0, 29, 25, 35), N(8000, 30, 25, 35)], None),
        ("tens", "10, 20, 30, 40.", "By tens we jump. Ten, twenty, thirty, forty. Each jump is ten more.", [tx(0, "a", "10", 18, 48), tx(2000, "b", "20", 38, 48), tx(4000, "c", "30", 58, 48), tx(6000, "d", "40", 78, 48)], None),
        ("hundred", "After 90 comes 100.", "Keep the tens going. Ninety, then one hundred. One hundred is ten tens.", [tx(0, "a", "90", 35, 48), tx(5000, "b", "100", 65, 48)], None),
        ("on", "Start at 40. Ten more is 50.", "We can start in the middle of the tens. Forty, then fifty.", [tx(0, "a", "40", 35, 48), tx(6000, "b", "50", 65, 48)], None),
        ("turn1", "What comes after 39?", "Your turn. What number comes after thirty-nine?", [N(0, 39, 35, 45)], pad("What comes after 39?", 40, "Yes. After thirty-nine comes forty.", "After thirty-nine comes forty.", 2)),
        ("turn2", "Ten more than 60 is?", "Count by tens. What is ten more than sixty?", [tx(0, "a", "60, ?", 50, 48)], pad("10 more than 60", 70, "Yes. Ten more than sixty is seventy.", "Ten more than sixty is seventy.", 2)),
        ("wrap", "Ones step. Tens jump.", "Ones go up by one. Tens go up by ten. You can count a long way.", [tx(0, "t", "1 more, or 10 more", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.how-many",
    "How many?",
    "Math",
    "Touch each object once, see a small group, and know that zero means none.",
    ["M.K.CC.one-to-one-5", "M.K.CC.subitize-5", "M.K.CC.how-many-10", "M.K.CC.how-many-20-line", "M.K.CC.count-out-10", "M.K.CC.count-out-20", "M.K.CC.arrangement-same", "M.K.CC.zero"],
    [
        ("hello", "How many means we count the group.", "How many means we find the number of things. We touch each thing one time.", [em(0, "a", "🍎", 30, 48), em(0, "b", "🍎", 50, 48), em(0, "c", "🍎", 70, 48)], None),
        ("touch", "One touch for each apple.", "One, two, three. I touched each apple once. There are three.", [em(0, "a", "🍎", 30, 48), em(0, "b", "🍎", 50, 48), em(0, "c", "🍎", 70, 48), H(3000, "a"), H(7000, "a", "b"), H(11000, "a", "b", "c")], None),
        ("glance", "Four dots. I can see four.", "A small group can be seen at a glance. These four stars are four, without counting slowly.", [em(0, "a", "⭐", 28, 48), em(0, "b", "⭐", 42, 42), em(0, "c", "⭐", 58, 42), em(0, "d", "⭐", 72, 48)], None),
        ("same", "A line or a pile can be the same number.", "Three in a line and three in a pile are still three. Moving them does not change how many.", [em(0, "a", "🍎", 22, 40), em(0, "b", "🍎", 36, 40), em(0, "c", "🍎", 50, 40), em(4000, "d", "🍎", 68, 58), em(4000, "e", "🍎", 78, 46), em(4000, "f", "🍎", 86, 62)], None),
        ("zero", "Zero means none.", "If the plate is empty, the number is zero. Zero means none.", [sh(0, "p", "plate", 50, 55), tx(4000, "z", "0", 50, 40, 1.8)], None),
        ("turn1", "How many stars?", "Your turn. How many stars? Type the number.", [em(0, "a", "⭐", 30, 40), em(0, "b", "⭐", 50, 40), em(0, "c", "⭐", 70, 40)], pad("How many stars?", 3, "Yes. There are three stars.", "There are three stars.", 1)),
        ("turn2", "Which shows zero?", "Which picture is zero, none at all?", [tx(0, "z", "0  or  2", 50, 46)], tap("Which means none?", ["0", "2", "5"], "0", "Yes. Zero means none.", "Zero means none. The empty group is 0.")),
        ("wrap", "Touch once. Say how many.", "Touch each thing once, then say how many. Zero means there are none.", [tx(0, "t", "How many?", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.number-names",
    "Number names",
    "Math",
    "A numeral is the written number. It matches a group.",
    ["M.K.CC.numeral-id-10", "M.K.CC.numeral-id-20", "M.K.CC.write-10", "M.K.CC.write-20", "M.K.CC.match-qty-10", "M.K.CC.match-qty-20"],
    [
        ("hello", "A numeral is how we write a number.", "The word five and the numeral 5 mean the same number. We can write it.", [tx(0, "w", "five", 30, 48), tx(2000, "n", "5", 70, 48, 1.8)], None),
        ("match", "Three apples match the numeral 3.", "I see three apples. The numeral that matches is 3.", [em(0, "a", "🍎", 22, 48), em(0, "b", "🍎", 36, 48), em(0, "c", "🍎", 50, 48), tx(4000, "n", "3", 75, 48, 1.8)], None),
        ("teens", "14 is ten and four.", "Teen numerals start with a one. Fourteen is 1 and 4. That is one ten and four ones.", [tx(0, "n", "14", 50, 40, 1.8), tx(4000, "w", "ten and four", 50, 62)], None),
        ("write", "We write 8 with one curve.", "When we write a numeral, the shape matters. Eight is the curvy one, not zero.", [tx(0, "a", "8", 35, 48, 1.8), tx(3000, "b", "0", 65, 48, 1.8)], None),
        ("twenty", "20 means two tens.", "Twenty is written 20. The 2 means two tens, and the 0 means no extra ones.", [tx(0, "n", "20", 50, 48, 1.8)], None),
        ("turn1", "Which numeral is five?", "Your turn. Which numeral means five?", [em(0, "a", "🍎", 22, 40), em(0, "b", "🍎", 34, 40), em(0, "c", "🍎", 46, 40), em(0, "d", "🍎", 58, 40), em(0, "e", "🍎", 70, 40)], tap("Which numeral is 5 apples?", ["3", "5", "8"], "5", "Yes. Five apples match 5.", "Five apples match the numeral 5.")),
        ("turn2", "Which shows fourteen?", "Which numeral is fourteen, ten and four?", [tx(0, "q", "fourteen", 50, 46)], tap("Which is fourteen?", ["4", "14", "41"], "14", "Yes. Fourteen is 14.", "Fourteen is written 14, not 41.")),
        ("wrap", "The numeral matches the group.", "A numeral is the written number. It matches the group you count.", [tx(0, "t", "5  =  five", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.which-is-more",
    "Which has more?",
    "Math",
    "Compare groups and numerals. One more is the next number.",
    ["M.K.CC.compare-groups-match", "M.K.CC.compare-groups-count", "M.K.CC.compare-numerals-10", "M.K.CC.one-more"],
    [
        ("hello", "More means a bigger number.", "We can ask which has more. More means the bigger number of things.", [compare(0, "3 apples", "5 apples", "")], None),
        ("match", "Five is more than three.", "Match them in lines. Two apples have no partner. Five is more than three.", [em(0, "a", "🍎", 18, 36), em(0, "b", "🍎", 32, 36), em(0, "c", "🍎", 46, 36), em(0, "d", "🍎", 18, 62), em(0, "e", "🍎", 32, 62), em(0, "f", "🍎", 46, 62), em(0, "g", "🍎", 60, 62), em(0, "h", "🍎", 74, 62)], None),
        ("numerals", "8 is more than 5.", "We can compare numerals too. Eight is more than five, because eight comes later when we count.", [tx(0, "a", "5", 30, 48, 1.8), tx(0, "b", "8", 70, 48, 1.8), tx(6000, "m", "8 is more", 50, 70)], None),
        ("one-more", "One more than 6 is 7.", "One more means the next number. One more than six is seven.", [N(0, 6, 0, 10), N(8000, 7, 0, 10)], None),
        ("less", "Less means the smaller number.", "The other group has less. Three is less than five. Both words compare.", [compare(0, "3", "5", "right")], None),
        ("turn1", "Which is more, 4 or 7?", "Your turn. Which numeral is more, four or seven?", [tx(0, "q", "4   or   7", 50, 48, 1.6)], tap("Which is more?", ["4", "7", "they are the same"], "7", "Yes. Seven is more than four.", "Seven is more than four.")),
        ("turn2", "What is one more than 5?", "What is one more than five? Type the number.", [N(0, 5, 0, 10)], pad("One more than 5", 6, "Yes. One more than five is six.", "One more than five is six.", 1)),
        ("wrap", "More, less, or one more.", "More is the bigger number. One more is the next number.", [tx(0, "t", "More means bigger", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.taking-away",
    "Taking away",
    "Math",
    "Subtract means some leave. The minus sign shows taking away.",
    ["M.K.OA.separate-act-out", "M.K.OA.subtract-5-objects", "M.K.OA.word-sub-5", "M.K.OA.fluent-sub-5", "M.K.OA.subtract-10", "M.K.OA.equation-symbols"],
    [
        ("hello", "Taking away means some leave.", "Taking away means we start with a group, and some leave. We count what is left.", [em(0, "a", "🍎", 25, 48), em(0, "b", "🍎", 40, 48), em(0, "c", "🍎", 55, 48), em(0, "d", "🍎", 70, 48)], None),
        ("leave", "4 take away 1 leaves 3.", "Four apples. One rolls away. Three are left.", [em(0, "a", "🍎", 25, 48), em(0, "b", "🍎", 40, 48), em(0, "c", "🍎", 55, 48), em(0, "d", "🍎", 70, 48), {"at_ms": 6000, "op": "move", "id": "d", "x": 92, "y": 48}, {"at_ms": 8000, "op": "fade", "id": "d", "opacity": 0.25}], None),
        ("story", "5 birds, 2 fly away, 3 stay.", "Five birds are on a branch. Two fly away. Three stay.", [tx(0, "s", "5 - 2 = 3", 50, 48, 1.4)], None),
        ("sign", "The minus sign means take away.", "The line we call minus means take away. Equals still means the same number.", [E(0, ["4", "−", "1", "=", "3"], 1), E(4000, ["4", "−", "1", "=", "3"], 2), E(8000, ["4", "−", "1", "=", "3"], 5)], None),
        ("ten", "8 take away 3 leaves 5.", "We can take away within ten. Eight take away three leaves five.", [E(0, ["8", "−", "3", "=", "5"], 5)], None),
        ("turn1", "5 take away 2. How many left?", "Your turn. Five apples, take away two. How many are left?", [em(0, "a", "🍎", 22, 36), em(0, "b", "🍎", 36, 36), em(0, "c", "🍎", 50, 36), em(0, "d", "🍎", 64, 36), em(0, "e", "🍎", 78, 36)], pad("5 − 2 = ?", 3, "Yes. Five take away two leaves three.", "Five take away two leaves three.", 1)),
        ("turn2", "Which sign means take away?", "Which sign means take away?", [tx(0, "q", "+    −    =", 50, 48, 1.6)], tap("Which sign means take away?", ["+", "−", "="], "−", "Yes. The minus sign means take away.", "The minus sign means take away. Plus means put together.")),
        ("wrap", "Minus means some leave.", "Minus means take away. Count what is left.", [tx(0, "t", "Left means still here", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.make-ten",
    "Make 10",
    "Math",
    "Break a number into two parts, and find the partner that makes ten.",
    ["M.K.OA.decompose-5", "M.K.OA.decompose-10", "M.K.OA.make-10"],
    [
        ("hello", "A number can break into two parts.", "Some numbers can break into two parts. The parts still make the same number.", [tx(0, "t", "5 = 2 + 3", 50, 48, 1.4)], None),
        ("five", "5 is 2 and 3.", "Five apples. Two on one side and three on the other. Two and three make five.", [em(0, "a", "🍎", 22, 48), em(0, "b", "🍎", 36, 48), em(2000, "c", "🍎", 58, 48), em(2000, "d", "🍎", 72, 48), em(2000, "e", "🍎", 86, 48)], None),
        ("ten", "7 and 3 make 10.", "A ten frame has ten spots. Seven are full. Three empty spots mean we need three more to make ten.", [TF(0, 7, 0), TF(7000, 7, 3)], None),
        ("partner", "6 needs 4 to make 10.", "Six and what makes ten? Four. Six plus four equals ten.", [E(0, ["6", "+", "4", "=", "10"], 5)], None),
        ("parts", "10 is 1 and 9, or 5 and 5.", "Ten has many partners. One and nine. Five and five. The two parts add to ten.", [tx(0, "a", "1 + 9", 30, 48), tx(4000, "b", "5 + 5", 70, 48)], None),
        ("turn1", "4 and what makes 5?", "Your turn. Four and what makes five?", [tx(0, "q", "4 + ? = 5", 50, 48, 1.4)], pad("4 + ? = 5", 1, "Yes. Four and one make five.", "Four and one make five.", 1)),
        ("turn2", "8 and what makes 10?", "Eight and what makes ten? Type the partner.", [TF(0, 8, 0)], pad("8 + ? = 10", 2, "Yes. Eight and two make ten.", "Eight and two make ten.", 1)),
        ("wrap", "Parts still make the whole.", "Two parts can make five, or make ten. The partner fills the empty spots.", [tx(0, "t", "Partners make 10", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.within-ten",
    "Adding within 10",
    "Math",
    "Put groups together or take some away, when the numbers stay within ten.",
    ["M.K.OA.add-10", "M.K.OA.word-10"],
    [
        ("hello", "We can add and take away within ten.", "Within ten, we still put groups together or take some away. The total stays up to ten.", [tx(0, "t", "within 10", 50, 46)], None),
        ("add", "6 and 3 make 9.", "Six apples and three more. Six, seven, eight, nine. There are nine.", [E(0, ["6", "+", "3", "=", "9"], 5), N(4000, 9, 0, 10)], None),
        ("story", "4 kids join 2 kids. That is 6.", "Four children are playing. Two more join. Four plus two is six.", [tx(0, "s", "4 + 2 = 6", 50, 48, 1.4)], None),
        ("away", "9 take away 4 leaves 5.", "A story can take away too. Nine grapes, eat four. Five are left.", [E(0, ["9", "−", "4", "=", "5"], 5)], None),
        ("check", "The answer is still one number.", "Adding finds how many in all. Taking away finds how many are left. Both stay within ten here.", [tx(0, "a", "in all", 30, 48), tx(0, "b", "left", 70, 48)], None),
        ("turn1", "7 + 2 = ?", "Your turn. Seven plus two. Type how many in all.", [E(0, ["7", "+", "2", "=", "?"], 4)], pad("7 + 2 = ?", 9, "Yes. Seven plus two is nine.", "Seven plus two is nine.", 1)),
        ("turn2", "8 − 3 = ?", "Eight take away three. Type how many are left.", [E(0, ["8", "−", "3", "=", "?"], 4)], pad("8 − 3 = ?", 5, "Yes. Eight take away three leaves five.", "Eight take away three leaves five.", 1)),
        ("wrap", "In all, or left, within ten.", "Ask yourself: in all, or left? The numbers in this lesson stay within ten.", [tx(0, "t", "Within 10", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.teen-numbers",
    "Ten and some ones",
    "Math",
    "Numbers 11 to 19 are one full ten and some extra ones.",
    ["M.K.NBT.ten-frame", "M.K.NBT.teens-build", "M.K.NBT.teens-numeral", "M.K.NBT.teens-equation"],
    [
        ("hello", "A teen number has a ten inside it.", "Eleven through nineteen all have one full ten, and then some extra ones.", [TF(0, 10, 0), tx(0, "t", "10", 78, 40, 1.6)], None),
        ("fourteen", "14 is 10 and 4.", "Fourteen fills one ten frame, plus four more ones. Ten and four is fourteen.", [TF(0, 10, 4), tx(2000, "n", "14", 78, 70, 1.6)], None),
        ("equation", "10 + 4 = 14.", "We can write ten plus four equals fourteen.", [E(0, ["10", "+", "4", "=", "14"], 1), E(5000, ["10", "+", "4", "=", "14"], 3), E(10000, ["10", "+", "4", "=", "14"], 5)], None),
        ("eleven", "11 is 10 and 1.", "Eleven is the first teen. One ten and one extra one.", [TF(0, 10, 1), tx(2000, "n", "11", 78, 70, 1.6)], None),
        ("nineteen", "19 is 10 and 9.", "Nineteen is one ten and nine ones. That is almost two tens.", [E(0, ["10", "+", "9", "=", "19"], 5)], None),
        ("turn1", "Ten and 3. What number?", "Your turn. One ten and three ones. What number is that?", [TF(0, 10, 3)], pad("10 + 3 = ?", 13, "Yes. Ten and three is thirteen.", "Ten and three is thirteen.", 2)),
        ("turn2", "17 is ten and how many ones?", "Seventeen is one ten and how many ones?", [tx(0, "q", "17 = 10 + ?", 50, 48, 1.3)], pad("17 is 10 and how many ones?", 7, "Yes. Seventeen is ten and seven ones.", "Seventeen is ten and seven ones.", 1)),
        ("wrap", "Teen means ten and some ones.", "A teen number is one ten and some ones. The ones tell you which teen.", [tx(0, "t", "10 + ones", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.measuring",
    "Longer, heavier, sorting",
    "Math",
    "Compare length and weight, and sort things that belong together.",
    ["M.K.MD.attribute-names", "M.K.MD.sort-categories", "M.K.MD.attribute-several", "M.K.MD.compare-length", "M.K.MD.compare-weight", "M.K.MD.count-categories", "M.K.MD.describe-difference", "M.K.MD.order-by-count"],
    [
        ("hello", "We can describe and compare things.", "We can say how something looks, then compare. Longer, shorter, heavier, or lighter.", [compare(0, "long pencil", "short crayon", "")], None),
        ("length", "The pencil is longer.", "Line them up at one end. The pencil sticks out farther, so it is longer than the crayon.", [compare(0, "pencil", "crayon", "left")], None),
        ("weight", "A book is heavier than a feather.", "Heavier means it pushes down more. A book is heavier than a feather. The feather is lighter.", [compare(0, "book", "feather", "left")], None),
        ("sort", "Sort by color.", "Sorting means we put things that match into the same group. Red stars go with red. Blue stars go with blue.", [sort(0, ["red", "blue"], "red star", ""), sort(7000, ["red", "blue"], "red star", "red")], None),
        ("count", "Count each group, then order them.", "After we sort, we can count. Two red and four blue. Four is more, so blue comes after red if we go fewest to most.", [tx(0, "a", "red 2", 30, 48), tx(0, "b", "blue 4", 70, 48)], None),
        ("turn1", "Which is longer?", "Your turn. Which word means it sticks out farther?", [compare(0, "longer", "shorter", "")], tap("Which means it sticks out farther?", ["longer", "heavier", "lighter"], "longer", "Yes. Longer means it sticks out farther.", "Longer is about length. Heavier is about weight.")),
        ("turn2", "Where does the blue star go?", "A blue star should go in which group?", [sort(0, ["red", "blue"], "blue star", "")], tap("Where does a blue star go?", ["red", "blue"], "blue", "Yes. Match the color.", "A blue star goes with blue.")),
        ("wrap", "Describe, compare, then sort.", "Say what you notice. Compare length or weight. Sort matches together.", [tx(0, "t", "Notice, then compare", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.shapes",
    "Shapes and places",
    "Math",
    "Name flat and solid shapes, count sides, and use position words.",
    ["M.K.G.position-words", "M.K.G.name-2d-basic", "M.K.G.name-2d-more", "M.K.G.shapes-any-orientation", "M.K.G.name-3d-basic", "M.K.G.name-3d-more", "M.K.G.flat-or-solid", "M.K.G.sides-corners", "M.K.G.shapes-in-world", "M.K.G.compare-shapes", "M.K.G.build-shapes", "M.K.G.draw-shapes", "M.K.G.compose-shapes"],
    [
        ("hello", "Shapes have sides, corners, or curves.", "A shape can be flat, like a drawing, or solid, like a block you can hold.", [sh(0, "c", "circle", 25, 48), sh(0, "s", "square", 50, 48), sh(0, "t", "triangle", 75, 48)], None),
        ("flat", "A triangle has 3 sides.", "A circle is round. A square has four equal sides. A triangle has three sides and three corners.", [sh(0, "t", "triangle", 40, 48), tx(2000, "n", "3 sides", 70, 48)], None),
        ("more", "A hexagon has 6 sides.", "A rectangle has four sides, and the opposite sides match. A hexagon has six sides.", [tx(0, "r", "rectangle: 4 sides", 50, 38), tx(5000, "h", "hexagon: 6 sides", 50, 62)], None),
        ("solid", "A ball is a sphere.", "A cube is a solid with square faces, like a block. A sphere is round like a ball. A cone has a point. A cylinder is like a can.", [tx(0, "a", "cube", 20, 48), tx(0, "b", "sphere", 45, 48), tx(0, "c", "cone", 68, 48), tx(0, "d", "can", 88, 48)], None),
        ("place", "The cat is above the box.", "Position words tell where. Above means over. Below means under. Beside means next to.", [em(0, "box", "📦", 50, 62), em(0, "cat", "🐱", 50, 34)], None),
        ("turn1", "How many sides on a triangle?", "Your turn. How many sides does a triangle have?", [sh(0, "t", "triangle", 50, 42)], pad("Sides on a triangle", 3, "Yes. A triangle has three sides.", "A triangle has three sides.", 1)),
        ("turn2", "Where is the cat?", "The cat is over the box. Which word is that?", [em(0, "box", "📦", 50, 62), em(0, "cat", "🐱", 50, 32)], tap("The cat is ___ the box.", ["above", "below", "beside"], "above", "Yes. The cat is above the box.", "Above means over the box.")),
        ("wrap", "Name the shape. Say where it is.", "Count sides and corners. Say if it is flat or solid. Then say where it is.", [tx(0, "t", "Name it, then place it", 50, 48)], None),
    ],
))

# Reading
add(lesson(
    "concept.k.how-books-work",
    "How books work",
    "Reading",
    "Print goes left to right, words have spaces, and a book has a front and a title.",
    ["R.K.RF1.print-direction", "R.K.RF1.speech-to-print", "R.K.RF1.word-spaces", "R.K.RI.book-parts"],
    [
        ("hello", "Print carries the words we say.", "The marks on a page are the words we say. We start at the top left.", [book(0, "My Cat", ["The cat sat."], 0)], None),
        ("direction", "Read left to right, top to bottom.", "We read the first word on the left, then move right. The next line is under that.", [book(0, "My Cat", ["The cat sat.", "It ran."], 1), book(6000, "My Cat", ["The cat sat.", "It ran."], 2)], None),
        ("spaces", "Spaces show where words stop.", "The cat sat. There are three words. The spaces split them.", [tx(0, "w", "The  cat  sat", 50, 48, 1.2)], None),
        ("cover", "The front cover tells the title.", "The front cover is the outside we see first. The title is the name of the book. The back cover is the other side.", [book(0, "My Cat", ["front cover", "title: My Cat"], 2)], None),
        ("match", "One spoken word, one written word.", "When I say cat, I point to the written word cat. Speech and print match.", [tx(0, "w", "cat", 50, 48, 1.6)], None),
        ("turn1", "Which word do we read first?", "Your turn. We start on the left. Which word comes first?", [tx(0, "w", "The   cat   sat", 50, 46)], tap("Which word do we read first?", ["sat", "The", "cat"], "The", "Yes. We start at the left. The comes first.", "We start at the left. The comes first.")),
        ("turn2", "How many words?", "How many words are in: I see. Type the number.", [tx(0, "w", "I  see", 50, 48, 1.4)], pad("How many words in: I see", 2, "Yes. I and see are two words.", "I and see are two words.", 1)),
        ("wrap", "Left to right. Spaces make words.", "Start at the top left. Move right. Spaces show the words.", [book(0, "Remember", ["Left to right."], 1)], None),
    ],
))

add(lesson(
    "concept.k.letter-names",
    "Letter names",
    "Reading",
    "Each letter has a name. S is named ess. We meet s, a, t, i, p, n first.",
    ["R.K.RF1.letter-names-1", "R.K.RF1.letter-names-2", "R.K.RF1.letter-names-3", "R.K.RF1.letter-names-4", "R.K.RF1.letters-all"],
    [
        ("hello", "A letter has a name.", "Every letter has a name. The name of S is ess. That is different from its sound.", [tiles(0, ["S"], False)], None),
        ("first", "S, A, T, I, P, N.", "We learn these names first. Ess, ay, tee, eye, pee, en. S, A, T, I, P, N.", [tiles(0, ["s", "a", "t"], False), tiles(6000, ["i", "p", "n"], False)], None),
        ("case", "S and s are the same letter.", "A big S and a small s have the same name. Big letters are uppercase. Small letters are lowercase.", [tx(0, "A", "S", 35, 48, 1.8), tx(0, "a", "s", 65, 48, 1.8)], None),
        ("more", "More letters come next.", "Next names include C, K, E, H, R, M, D, and later the rest of the alphabet. There are 26 letters.", [tx(0, "n", "26 letters", 50, 48)], None),
        ("look", "The shape tells the name.", "Look at the shape. A round letter with a tail can be a lowercase a. We say its name: ay.", [tiles(0, ["a"], False)], None),
        ("turn1", "What is the name of this letter?", "Your turn. This letter is tee. Which one is it?", [tiles(0, ["t"], False)], tap("Which letter is named tee?", ["s", "t", "n"], "t", "Yes. Tee is the name of t.", "Tee is the name of t. Ess is the name of s.")),
        ("turn2", "Which is uppercase S?", "Which one is the big, uppercase S?", [tx(0, "q", "S    s    a", 50, 48, 1.6)], tap("Which is uppercase S?", ["s", "S", "a"], "S", "Yes. The big S is uppercase.", "The big S is uppercase. The small s is lowercase.")),
        ("wrap", "The name is not the sound.", "Letter names are ess, ay, tee, and the rest. The sound comes next, and it is not always the name.", [tiles(0, ["s", "a", "t"], False)], None),
    ],
))

add(lesson(
    "concept.k.rhymes",
    "Words that rhyme",
    "Reading",
    "Rhymes end with the same sound, like cat and hat.",
    ["R.K.RF2.rhyme-recognize", "R.K.RF2.rhyme-produce"],
    [
        ("hello", "Rhymes end the same way.", "Words rhyme when the ending sound matches. Cat and hat both end with at.", [pairs(0, ["cat"], ["hat"], 0)], None),
        ("yes", "Cat and hat rhyme.", "Listen. Cat. Hat. They both end with at. They rhyme.", [pairs(0, ["cat"], ["hat"], 1)], None),
        ("no", "Cat and dog do not rhyme.", "Cat and dog do not end the same way. They do not rhyme.", [pairs(0, ["cat"], ["dog"], 0)], None),
        ("make", "A rhyme for log can be dog.", "I can make a rhyme. Log. Dog. They both end with og.", [pairs(0, ["log"], ["dog"], 1)], None),
        ("more", "Sun and fun rhyme.", "Sun and fun both end with un. They rhyme. Sun and cup do not.", [pairs(0, ["sun", "sun"], ["fun", "cup"], 1)], None),
        ("turn1", "Which rhymes with cat?", "Your turn. Which word rhymes with cat?", [tiles(0, ["cat"], True)], tap("Which rhymes with cat?", ["hat", "dog", "sun"], "hat", "Yes. Cat and hat both end with at.", "Cat and hat rhyme. They both end with at.")),
        ("turn2", "Do sit and mit rhyme?", "Sit and mit. Do they rhyme?", [pairs(0, ["sit"], ["mit"], 0)], tap("Do sit and mit rhyme?", ["yes", "no"], "yes", "Yes. Sit and mit both end with it.", "Sit and mit rhyme. They both end with it.")),
        ("wrap", "Listen for the ending.", "Rhyme means the ending matches. Say the two words and listen.", [tx(0, "t", "Same ending", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.syllables",
    "Clap the beats",
    "Reading",
    "A syllable is a beat in a word. We can clap them and put them back together.",
    ["R.K.RF2.syllable-count", "R.K.RF2.syllable-blend-segment"],
    [
        ("hello", "A syllable is one beat.", "Some words have one beat. Some have more. We can clap the beats. Those beats are syllables.", [tx(0, "t", "clap", 50, 48, 1.4)], None),
        ("one", "Sun is one clap.", "Sun. One clap. Sun has one syllable.", [tx(0, "w", "sun", 50, 42, 1.6), tx(3000, "n", "1", 50, 64, 1.4)], None),
        ("two", "Apple is two claps.", "Apple. Ap, ple. Two claps. Apple has two syllables.", [tx(0, "a", "ap", 35, 48), tx(3000, "b", "ple", 65, 48)], None),
        ("three", "Banana is three claps.", "Banana. Ba, na, na. Three claps.", [tx(0, "a", "ba", 22, 48), tx(2500, "b", "na", 50, 48), tx(5000, "c", "na", 78, 48)], None),
        ("blend", "Put the beats back together.", "If I say win, dow, you can push them together. Window.", [tiles(0, ["win", "dow"], False), tiles(7000, ["window"], True)], None),
        ("turn1", "How many claps in cupcake?", "Your turn. Cupcake. Cup, cake. How many claps?", [tx(0, "w", "cup · cake", 50, 48)], pad("Claps in cupcake", 2, "Yes. Cupcake has two claps.", "Cupcake has two claps: cup, cake.", 1)),
        ("turn2", "How many claps in cat?", "Cat. How many syllables? Type the number.", [tx(0, "w", "cat", 50, 48, 1.6)], pad("Claps in cat", 1, "Yes. Cat is one clap.", "Cat is one syllable, one clap.", 1)),
        ("wrap", "Clap it, then push it together.", "Clap each beat. Then say the word as one piece again.", [tx(0, "t", "Clap, then blend", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.sounds-in-words",
    "Sounds in a word",
    "Reading",
    "Hear the first sound, the last sound, and the middle sound. Then blend them.",
    ["R.K.RF2.onset-rime-blend", "R.K.RF2.onset-rime-segment", "R.K.RF2.initial-sound", "R.K.RF2.final-sound", "R.K.RF2.medial-vowel", "R.K.RF2.phoneme-blend", "R.K.RF2.phoneme-segment", "R.K.RF2.sound-add-substitute"],
    [
        ("hello", "Words are made of sounds.", "A word is made of sounds in order. We can hear the first sound, the last sound, and the middle sound.", [tiles(0, ["s", "u", "n"], False)], None),
        ("first", "Sun starts with sss.", "Sun. The first sound is sss, as in sun. Not the letter name ess. Sss.", [tiles(0, ["s"], False), tx(3000, "h", "sss", 70, 48)], None),
        ("last", "Sun ends with nnn.", "Sun. The last sound is nnn, as in nest. Sss, uh, nnn. The end is nnn.", [tiles(0, ["s", "u", "n"], False), H(0)], None),
        ("middle", "Cat has short a in the middle.", "Cat. The middle sound is short a, as in apple. Not the name ay.", [tiles(0, ["c", "a", "t"], False)], None),
        ("blend", "Sss, short a, t, makes sat.", "Blend the sounds. Sss. Short a, as in apple. The first sound in tiger. Together they say sat.", [tiles(0, ["s", "a", "t"], False), tiles(8000, ["s", "a", "t"], True)], None),
        ("turn1", "What is the first sound in map?", "Your turn. Map. Is the first sound mmm, or sss?", [tiles(0, ["map"], True)], tap("First sound in map?", ["mmm, as in map", "sss, as in sun"], "mmm, as in map", "Yes. Map starts with mmm.", "Map starts with mmm, as in map.")),
        ("turn2", "Which word is sss, short i, t?", "Listen. Sss. Short i, as in iguana. The first sound in tiger. Which word is that?", [tiles(0, ["s", "i", "t"], False)], tap("Which word is sss, short i, t?", ["sat", "sit", "pit"], "sit", "Yes. Those sounds make sit.", "Sss, short i, t, makes sit.")),
        ("wrap", "First, middle, last, then blend.", "Hear the sounds in order. Then push them together into the word.", [tx(0, "t", "Sounds, then the word", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.letter-sounds",
    "Letter sounds",
    "Reading",
    "The sound a letter stands for. S says sss, not ess. We start with s, a, t, i, p, n.",
    ["R.K.RF3.sound-g1", "R.K.RF3.sound-g2", "R.K.RF3.sound-g3", "R.K.RF3.sound-g4", "R.K.RF3.consonant-sounds", "R.K.RF3.short-vowels", "R.K.RF3.long-vowels"],
    [
        ("hello", "A letter can stand for a sound.", "The letter name and the letter sound are different. S is named ess. Its sound is sss, as in sun.", [tiles(0, ["s"], False), tx(2000, "h", "sss", 70, 48)], None),
        ("satpin", "Sss, short a, t, short i, p, nnn.", "Learn these sounds first. Sss, as in sun. Short a, as in apple. The first sound in tiger. Short i, as in iguana. The first sound in pig. Nnn, as in nest.", [tiles(0, ["s", "a", "t"], False), tiles(8000, ["i", "p", "n"], False)], None),
        ("short", "Short a is the sound in apple.", "Short vowels are the sounds in apple, iguana, egg, octopus, and up. Short a is a, as in apple. Not the name ay.", [tx(0, "w", "apple", 50, 42, 1.3), tiles(2000, ["a"], False)], None),
        ("more", "More letters, more sounds.", "Later letters have sounds too. Mmm as in map. The first sound in fish. Long a, as in cake, says its name.", [tiles(0, ["m"], False), tx(4000, "h", "mmm", 70, 48)], None),
        ("careful", "Do not add uh if you can help it.", "For s we say sss, not ess and not suh. Stretch the sound, then stop.", [tx(0, "a", "sss", 35, 48, 1.6), tx(0, "b", "not ess", 72, 48)], None),
        ("turn1", "Which letter says sss?", "Your turn. Which letter says sss, as in sun?", [tx(0, "h", "sss", 50, 40, 1.4)], tap("Which letter says sss, as in sun?", ["s", "a", "t"], "s", "Yes. S says sss, as in sun.", "S says sss, as in sun. Not the name ess.")),
        ("turn2", "Which word starts with short a?", "Which word starts with short a, as in apple?", [tiles(0, ["a"], False)], tap("Which starts with short a, as in apple?", ["apple", "igloo", "sun"], "apple", "Yes. Apple starts with short a.", "Apple starts with short a, as in apple.")),
        ("wrap", "Name, then sound.", "Say the letter name if you need it. Then say the sound the reading way. Sss. Short a. The first sound in tiger.", [tiles(0, ["s", "a", "t"], True)], None),
    ],
))

add(lesson(
    "concept.k.blend-words",
    "Blend a little word",
    "Reading",
    "Push letter sounds together to read a short word, like sat.",
    ["R.K.RF3.blend-vc", "R.K.RF3.read-cvc-a", "R.K.RF3.cvc-mixed", "R.K.RF3.minimal-pairs"],
    [
        ("hello", "Blend means push sounds into a word.", "We say each sound, then we push them together. That is blending.", [tiles(0, ["s", "a", "t"], False)], None),
        ("sat", "Sss, short a, t, says sat.", "Sss. Short a, as in apple. The first sound in tiger. Blend them. Sat. S, a, t, sat.", [tiles(0, ["s", "a", "t"], False), tiles(8000, ["s", "a", "t"], True), tx(10000, "w", "sat", 50, 72, 1.4)], None),
        ("pin", "P, short i, nnn, says pin.", "The first sound in pig. Short i, as in iguana. Nnn, as in nest. Pin.", [tiles(0, ["p", "i", "n"], False), tiles(8000, ["p", "i", "n"], True)], None),
        ("mop", "Mmm, short o, p, says mop.", "Mmm, as in map. Short o, as in octopus. The first sound in pig. Mop.", [tiles(0, ["m", "o", "p"], False), tiles(8000, ["m", "o", "p"], True)], None),
        ("pair", "Pin and pan are different.", "Pin and pan look almost the same. The middle sound changes. Short i, or short a. That changes the word.", [tiles(0, ["pin"], True), tx(4000, "b", "pan", 70, 48, 1.3)], None),
        ("turn1", "Blend sss, short a, t.", "Your turn. Sss. Short a, as in apple. The first sound in tiger. Which word?", [tiles(0, ["s", "a", "t"], False)], tap("What word is sss, short a, t?", ["sat", "pat", "sit"], "sat", "Yes. Those sounds blend to sat.", "Sss, short a, t, blends to sat.")),
        ("turn2", "Which word is pin?", "Which spelling is pin, with short i?", [tx(0, "q", "pin or pan", 50, 46)], tap("Which is pin?", ["pan", "pin", "nap"], "pin", "Yes. Pin has short i in the middle.", "Pin has short i, as in iguana, in the middle.")),
        ("wrap", "Say the sounds, then the word.", "Say the sounds in order, then say the word. That is how we read a little word.", [tiles(0, ["s", "a", "t"], True)], None),
    ],
))

add(lesson(
    "concept.k.sight-words",
    "Words we know by heart",
    "Reading",
    "Some words, like the and and, we learn by looking at the whole word.",
    ["R.K.RF3.sight-set-1", "R.K.RF3.sight-set-2", "R.K.RF3.sight-set-3"],
    [
        ("hello", "Some words we remember whole.", "Some words show up all the time. We learn to read them quickly, as a whole word.", [tx(0, "w", "the", 50, 48, 1.8)], None),
        ("the", "This word is the.", "Look at the whole shape. T, h, e. We say the. We meet this word again and again.", [tiles(0, ["t", "h", "e"], True), tx(4000, "s", "the", 50, 72, 1.3)], None),
        ("and", "This word is and.", "A, n, d. The word is and. It joins ideas. The cat and the dog.", [tiles(0, ["a", "n", "d"], True)], None),
        ("see", "This word is see.", "S, e, e. We say see. I see a cat.", [book(0, "I see", ["I see a cat."], 1)], None),
        ("practice", "Look, say, spell, say.", "A way to learn one: look at the word, say it, name the letters, then say it again.", [tx(0, "a", "look", 22, 48), tx(2000, "b", "say", 42, 48), tx(4000, "c", "spell", 62, 48), tx(6000, "d", "say", 82, 48)], None),
        ("turn1", "Which word is the?", "Your turn. Which word is the?", [tx(0, "q", "find the", 50, 40)], tap("Which word is the?", ["the", "and", "see"], "the", "Yes. That word is the.", "The word is t, h, e. The.")),
        ("turn2", "Which word is and?", "Which word is and?", [tiles(0, ["and"], True)], tap("Which word is and?", ["see", "and", "to"], "and", "Yes. That word is and.", "And is a, n, d.")),
        ("wrap", "Look at the whole word.", "Learn these words by heart. Look, say, and meet them again in books.", [tx(0, "t", "the   and   see", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.stories",
    "Who, where, and what happened",
    "Reading",
    "A story has characters, a setting, and events. Pictures help us tell it.",
    ["R.K.RF4.read-simple-sentence", "R.K.RF4.emergent-reader-1", "R.K.RF4.emergent-reader-2", "R.K.RF4.reread-and-answer", "R.K.RL.answer-details", "R.K.RL.text-types", "R.K.RL.author-illustrator-story", "R.K.RL.read-along-lit", "R.K.RL.retell-familiar", "R.K.RL.identify-characters", "R.K.RL.unknown-words-story", "R.K.RL.illustrations-story", "R.K.RL.identify-setting", "R.K.RL.identify-events", "R.K.RL.compare-characters"],
    [
        ("hello", "A story tells what happened.", "A story is made up. It tells what happened to someone. We can read it again and talk about it.", [book(0, "The Cat", ["The cat sat."], 1)], None),
        ("who", "The cat is a character.", "A character is who is in the story. In this story, the cat is a character.", [book(0, "The Cat", ["The cat sat on a mat."], 1), em(0, "c", "🐱", 78, 30)], None),
        ("where", "The mat is the setting.", "The setting is where it happens. The cat is on a mat. The mat is the place.", [book(0, "The Cat", ["The cat sat on a mat."], 1)], None),
        ("what", "Then the cat ran. That is an event.", "An event is something that happens. First the cat sat. Then the cat ran. Those are two events.", [book(0, "The Cat", ["The cat sat.", "The cat ran."], 1), book(7000, "The Cat", ["The cat sat.", "The cat ran."], 2)], None),
        ("picture", "The picture matches the words.", "Pictures help. If the words say the cat ran, the picture can show the cat running. The author writes the words. The illustrator makes the pictures.", [em(0, "c", "🐱", 40, 48), tx(0, "w", "The cat ran.", 68, 48)], None),
        ("turn1", "Who is in the story?", "Your turn. The cat sat. Who is the character?", [book(0, "The Cat", ["The cat sat."], 1)], tap("Who is the character?", ["the cat", "the mat", "the book"], "the cat", "Yes. The cat is who the story is about.", "The cat is the character. The mat is the place.")),
        ("turn2", "Where does the cat sit?", "Where does the cat sit?", [book(0, "The Cat", ["The cat sat on a mat."], 1)], tap("Where does the cat sit?", ["on a mat", "in a car", "on the moon"], "on a mat", "Yes. The cat sat on a mat.", "The story says the cat sat on a mat.")),
        ("wrap", "Who, where, what happened.", "Ask who, where, and what happened. Then you can retell the story.", [tx(0, "t", "Who, where, what", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.info-books",
    "Books that teach",
    "Reading",
    "An information book teaches facts about a topic. Pictures and words work together.",
    ["R.K.RI.answer-details-info", "R.K.RI.read-along-info", "R.K.RI.author-illustrator-info", "R.K.RI.main-topic", "R.K.RI.connect-ideas", "R.K.RI.unknown-words-info", "R.K.RI.picture-text-info", "R.K.RI.retell-details-info", "R.K.RI.compare-two-texts", "R.K.RI.author-reasons"],
    [
        ("hello", "Some books teach real facts.", "Some books are not stories. They teach facts about a topic, like dogs or rain.", [book(0, "Dogs", ["A dog can run."], 1)], None),
        ("topic", "This book is about dogs.", "The main topic is the big idea. This book is about dogs. Running is one detail.", [book(0, "Dogs", ["A dog can run.", "A dog has fur."], 2)], None),
        ("picture", "The picture shows the fact.", "If the words say a dog has fur, the picture can show the fur. Words and pictures teach together.", [book(0, "Dogs", ["A dog has fur."], 1)], None),
        ("reason", "The author gives a reason.", "An author can say why. A dog can run because it has strong legs. That is a reason.", [book(0, "Dogs", ["A dog can run because it has strong legs."], 1)], None),
        ("two", "Two books can share a topic.", "Two books can both be about dogs and still tell different facts. We can compare them.", [book(0, "Two books", ["Book 1: dogs run.", "Book 2: dogs swim."], 2)], None),
        ("turn1", "What is the topic?", "Your turn. The page says a dog can run, and a dog has fur. What is the topic?", [book(0, "Dogs", ["A dog can run."], 1)], tap("What is the book about?", ["dogs", "cars", "the moon"], "dogs", "Yes. The topic is dogs.", "The topic is dogs. Running is a detail.")),
        ("turn2", "Which sentence is a fact?", "Which sentence teaches a fact about dogs?", [tx(0, "q", "Pick a fact", 50, 40)], tap("Which is a fact from the book?", ["A dog has fur.", "The dog wore a hat and flew.", "Once there was a magic dog."], "A dog has fur.", "Yes. A dog has fur is a fact.", "A dog has fur is a fact. The magic dog is a story.")),
        ("wrap", "Topic, then details.", "Name the topic. Then tell one detail the book taught you.", [tx(0, "t", "Topic, then a fact", 50, 48)], None),
    ],
))

add(lesson(
    "concept.k.word-meanings",
    "What words mean",
    "Reading",
    "Words can be opposites, name real things, or show how an action feels.",
    ["R.K.L.multiple-meaning", "R.K.L.affix-clues", "R.K.L.sort-concepts", "R.K.L.opposites", "R.K.L.real-life-connections", "R.K.L.verb-shades", "R.K.L.use-new-words"],
    [
        ("hello", "A word means something we can use.", "Words name things and actions. We can sort them, find opposites, and use a new word.", [tx(0, "t", "hot  /  cold", 50, 48, 1.3)], None),
        ("opposites", "Hot and cold are opposites.", "Opposites are as different as they can be. Hot and cold. Up and down. Big and small.", [pairs(0, ["hot", "up"], ["cold", "down"], 2)], None),
        ("sort", "Apple is food. Shoe is not.", "We can sort words by meaning. An apple is food. A shoe is clothing, not food.", [sort(0, ["food", "clothes"], "apple", ""), sort(6000, ["food", "clothes"], "apple", "food")], None),
        ("shades", "Walk, jog, and sprint are not the same.", "Some action words are close. Walk is slow. Jog is faster. Sprint is very fast. The meaning changes a little.", [tx(0, "a", "walk", 22, 48), tx(2000, "b", "jog", 50, 48), tx(4000, "c", "sprint", 78, 48)], None),
        ("parts", "Unhappy means not happy.", "A word part can help. Un at the start can mean not. Unhappy means not happy.", [tiles(0, ["un", "happy"], False), tiles(7000, ["unhappy"], True)], None),
        ("turn1", "Which is the opposite of up?", "Your turn. Which word is the opposite of up?", [tx(0, "q", "up", 50, 42, 1.6)], tap("Opposite of up?", ["down", "high", "sky"], "down", "Yes. Down is the opposite of up.", "Down is the opposite of up.")),
        ("turn2", "Where does apple belong?", "Does apple belong with food or with clothes?", [sort(0, ["food", "clothes"], "apple", "")], tap("Apple belongs with…", ["food", "clothes"], "food", "Yes. An apple is food.", "An apple is food, not clothes.")),
        ("wrap", "Meaning helps us use the word.", "Ask what the word means. Find an opposite, or sort it with words like it.", [tx(0, "t", "What does it mean?", 50, 48)], None),
    ],
))


def main() -> None:
    OUT.mkdir(exist_ok=True)
    kept = OUT / "k-what-is-adding.json"
    clips = []
    for item in LESSONS:
        path = OUT / f"{item['id'].split('.')[-1]}.json"
        # file names: k-counting-on.json from concept.k.counting-on
        slug = item["id"].removeprefix("concept.k.")
        path = OUT / f"k-{slug}.json"
        path.write_text(json.dumps(item, indent=2) + "\n", encoding="utf-8")
        priority = "record-first" if item["id"] in PHONICS else "later"
        for beat in item["beats"]:
            clips.append(
                {
                    "id": beat["narration"]["clip_id"],
                    "kind": "concept-narration",
                    "text": beat["narration"]["text"],
                    "file": f"audio/concept/{beat['narration']['clip_id'].split('.')[-2]}/{beat['id']}.mp3",
                    "status": "needs-recording",
                    "priority": priority,
                    "lesson": item["id"],
                }
            )
    manifest_path = ROOT / "content" / "audio-manifest.k.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["clips"] = [clip for clip in manifest["clips"] if not str(clip.get("id", "")).startswith("aud.concept.")]
    for clip in manifest["clips"]:
        if clip.get("kind") == "phoneme" and "priority" not in clip:
            clip["priority"] = "record-first"
    manifest["clips"].extend(clips)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("lessons", len(LESSONS), "clips", len(clips), "kept", kept.exists())


if __name__ == "__main__":
    main()
