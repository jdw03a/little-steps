# Concept lessons

A concept lesson is a short teacher video made of JSON. The app plays it with pictures, captions, and speech. One file is one lesson. Kindergarten has one lesson for each topic, including number sense (`k-number-sense.json`) and Logic & Puzzles (`k-logic.json`). Later grades add files. They do not need new player code unless they need a new picture action.

## File

Put the file in `content/concept-lessons/`. The app loads every JSON file in that folder.

```json
{
  "id": "concept.k.what-is-adding",
  "title": "What is adding?",
  "grade": "K",
  "subject": "Math",
  "summary": "One sentence for grown-ups.",
  "covers": ["skill:M.K.OA.add-5-objects", "M.K.OA.add-5-objects::typed/add-equation"],
  "beats": []
}
```

`covers` lists module ids and `skill:` plus a skill id. The trail shows each lesson once, as a purple lesson button at the start of the modules it covers. A green **What do I know?** button sits beside it at the start of each unit. Opening a module still offers a small **Watch the lesson** link. The lesson does not change stars. Playback follows the spoken line: the next line starts about a third of a second after the previous one finishes. Phonics sound lessons stay a little slower. Replay line, Back, and Replay lesson stay on the player.

## Beats

A beat is one moment. `duration_ms` is how long it plays. The whole lesson should be 90 to 180 seconds. That is the sum of the beat times, not how long the child spends on a question.

Each beat needs `id`, `caption`, `narration.text`, and `duration_ms` of at least 1000. `narration.clip_id` is optional. Speech uses that clip when `content/audio-manifest.k.json` marks it `"status": "ready"`. Until then the app reads `narration.text` aloud.

`actions` change the picture. Each action has `at_ms` (from the start of the beat) and `op`:

| op | What it does |
| --- | --- |
| `show` | Place an emoji, a `text` label, or a shape. `shape` may be `plate`. |
| `move` | Slide an object to a new `x` and `y` (0 to 100). |
| `fade` | Change `opacity`. |
| `hide` | Remove an object. |
| `highlight` | Count the listed ids in order and ring them. |
| `number-line` | A line from `min` to `max` with a hopping `marker`. |
| `ten-frame` | `filled` counters, plus `added` extras. |
| `equation` | `parts` such as `["3","+","2","=","5"]`. `shown` reveals them from the left. |
| `axes` | A simple graph. `points` are `{ "x", "y" }` up to `max`. |
| `tiles` | Letter or word tiles. `letters` is the list. `joined` true slides them into one word. |
| `pairs` | Two columns, `left` and `right`. `links` is how many pairs are matched. |
| `book` | A page. `title`, `lines`, and `shown` reveal lines from the top. |
| `sort` | Bins and one `item`. `bin` names the bin that is chosen. |
| `compare` | Two labels, `left` and `right`. `mark` can be `left` or `right`. |

## Your turn

Set `"kind": "your-turn"`. The beat plays, then waits. `check.answer_type` must be an active type in `content/answer-types.json`, usually `tap-choice` or `number-pad`.

- `tap-choice` needs `choices` and one id in `correct_ids`.
- `number-pad` needs `numeric_answer`.

`praise` and `gently` are the two feedback lines. A right or wrong answer both continue the lesson. Neither one changes stars or completion.

## Checks

`npm test` runs `content/validate.py`, which checks ids, covers, actions, answer types, at least one your-turn, and the 90 to 180 second length.
