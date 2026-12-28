# Little Steps

Little Steps is a kindergarten math and reading app for about age 5. It can grow to grades 1–5 by adding content files. No accounts. Nothing the child does is sent to a server. Progress stays in this browser.

A child picks an avatar and a nickname, then plays a short mix of number games and word games. The app reads every prompt out loud. Stars at the end of a session are the reward. A grown-up PIN opens progress, settings, and backup.

## What you need

Install [Node.js](https://nodejs.org) (version 20 or newer). You do not need a database or a hosting account to try it on your own computer.

## Run it on your computer

Open a terminal in this folder and run:

```bash
npm install
npm run dev
```

The terminal prints a local address, usually `http://localhost:5173`. Open that in Chrome, Edge, or Safari. Leave the terminal window open while you play.

To check that the project is healthy:

```bash
npm test
npm run build
```

`npm test` checks the mastery rules, the question generators, and that the content files agree with each other.

## Install it like an app

1. Run `npm run build`, then `npm run preview`, and open the preview address. Or deploy it with the steps below and open that site.
2. In Chrome or Edge, look for an install icon in the address bar (a monitor with a down arrow). Choose **Install**.
3. On a tablet, use the browser’s **Add to Home Screen** or **Install app** command.

After the first successful load, the app works with the wifi off. You can confirm that by turning on airplane mode and opening Little Steps again.

When a new version is published, opening the GitHub Pages link or the installed app checks for that version. If a newer copy downloads while an older one is already running, the page reloads once so the latest version shows right away. Saved child progress stays in this browser.

## Put it on a free website

`npm run build` writes a `dist` folder. That folder is the whole site. Upload it to any static host. These four are free for a small personal site:

- **Netlify:** drag the `dist` folder onto [app.netlify.com/drop](https://app.netlify.com/drop), or connect the git repository and set the build command to `npm run build` and the publish folder to `dist`.
- **Cloudflare Pages:** create a project, build command `npm run build`, output directory `dist`.
- **Vercel:** import the repository. Framework preset Vite. Build command `npm run build`. Output `dist`.
- **GitHub Pages:** build the site, and publish the `dist` folder. The app uses relative links, so it also works in a project subfolder. In the repository settings, set Pages to deploy from a GitHub Action, and use an action that uploads `dist`.

Do not add analytics, ads, or a font service. The app is meant to stay on the device.

## How a child moves through the games

Math and Reading are separate paths. The home screen asks which one to play, or opens My Progress. There is no mixed session.

My Progress is a trail for each subject. The percent is finished games divided by every game in that grade, rounded down. Checkpoints mark each passed unit test and 25, 50, 75, and 100 percent. A grown-up can attach a reward note to a checkpoint. The child sees a treasure chest, and it opens when that checkpoint is reached. Rewards stay on this device. When every game and unit test in a grade is done, that subject shows a complete badge and the trail moves to the next grade. A grade with no games yet says it is coming soon. Reading can finish kindergarten while math is still there, or the other way around.

A module is one skill and one way of answering, such as “Count to 10: tap the next number.” Each module starts with a short lesson the first time. Later visits can skip it. Practice is 10 questions of that same format. A hint or a second try counts as half a point. The score is the sum of those points, then rounded down. Ten points fills 3 stars, 9 fills 2, and 8 fills 1. Below 8 leaves the module unfinished, and the map shows 3 empty stars. A later practice can raise the stars. It never lowers them or takes a finished module away. The star cutoffs live in `content/mastery-rules.json`.

The easier math steps use tap answers, and those still show pictures. After the tap steps, the same skill has a typed step with pictures, such as “3 apples + 2 apples = ?”. The last step is a plain number problem with no pictures, such as “4 + 3 = ?”, “7 − 2 = ?”, “__ + 6 = 10”, or “What number comes after 14?”. The child types the number on a big keypad, and the keyboard digits, Backspace, and Enter work too. A wrong first try on a plain problem shows the objects or a ten frame, and a correct answer after that still counts as half a point. Skills that are only about counting pictured objects stop at the picture typed step. Answers stay within two digits. A unit check uses the plain problem for every skill that has one, and the picture typed step only for counting skills that have no plain step.

Each unit starts with an optional **What do I know?** check beside the lesson button. It asks about two or three questions for each skill in the unit, stops early when the answers agree, and stays under about 15 questions. Skills the child already shows are marked complete with 3 stars and a tested-out badge. The badge stays next to the stars on the map and in Module scores. A later practice never lowers those stars. The games stay open. The next game is the first one that was not tested out. If every game is tested out, the unit test unlocks. The unit test is still required before the next unit. The check can be taken again until the unit test is passed, and it never removes a finished game or stars. A grown-up can hide the checks in Settings. An older whole-path placement check is no longer shown. It used to appear as “Find my games” before a child picked Math or Reading, and it is not part of the trail.

Modules are grouped into units of four to six. When every module in a unit is complete, a unit check unlocks. It mixes questions from those modules and has one calm time limit, shown as a sun crossing the sky. The default is 5 minutes and 80% to pass. Passing opens the next unit. Missing it waits until the next day, and the map points at the games to practice. A grown-up can change the time, the pass mark, and the wait from the progress page.

Math, Reading, and Logic are separate paths. A practice has ten scored questions and then one bonus Challenge. The challenge does not change stars. A correct challenge leaves a lightning badge. Number sense games sit at the end of the math path so earlier checkpoints stay put. Logic has its own trail. The sentence game reads the sentence aloud and hides the print. The word tiles are shuffled, and the written sentence appears after the child answers.

A 10-question game uses a different answer each time when that skill has at least 10 answers. Smaller sets, such as longer or shorter, are split about evenly and do not repeat the same answer many times in a row.

The trail is also a quest. Math, Reading, and Logic are three realms. Each game is a monster, and each unit test is a boss. Each realm also has its own four quarterly bosses. A quarter test asks questions from that path only: Math in Number Wilds, Reading in Story Woods, and Logic in Puzzle Peaks. The first time a game is passed, or tested out, the hero gets 100 gold. A challenge badge adds 50 gold. That gold buys the gear for the unit. Every piece must be owned before the boss. Extra gold buys pets and fancier gear in the Hero shop. A wrong answer knocks the hero down. Beating the monster drops gold. Cartoon red splatters can be turned off in grown-up settings. If a boss is missed and the hero has 150 gold, he can pay to try again now. Otherwise he rests until tomorrow and rematches only the games he missed. Those pieces of gear come back without paying again.

The map shows every step: empty stars, filled stars, and a play icon when a concept lesson covers that game. A grown-up can open any game, lesson, check, or unit test from the path map or module scores. That opens Parent Test Mode. The banner says progress is not saved, and the child's stars, gold, and unlocks stay as they were. Tapping a game asks whether to watch the lesson, see a short tip, or start playing. The lesson is a choice. It does not change stars. A sample lesson, What is adding?, covers the add-within-5 games. New lessons are JSON files. The guide is `docs/concept-lessons.md`.

If this browser already had progress from the first version, mastered skills become completed modules with three stars. A unit is marked passed only when every module in it came from a mastered skill. Nothing else is erased.

A new module, such as a typed step added later, starts with no stars. It stays locked until the module before it on the trail is complete and that unit is open. Stars already saved on older modules stay on those module ids. A unit checkpoint that was already passed stays passed. The checkpoint ids follow the order of units, so adding modules can change which games sit under an old checkpoint name. The stars themselves do not move.

## Grown-up pages

The first time you tap **Grown-ups**, choose a 4-digit PIN and type it again. The PIN is stored as a scrambled hash, not as the digits themselves. It only keeps a child from opening the progress page. Someone who can open the browser’s storage can still see the nickname.

The grown-up page has separate screens: Path map, Module scores, Progress, and Settings. Module lists are grouped by unit and skill, closed until you open them. A unit line shows how many games and stars are done, and whether the test was passed.

From the progress page you can:

- See each skill as mastered, in progress, needs review, or locked.
- See recent accuracy and time spent.
- Change session length (15, 16, 18, or 20 activities), speaking speed, and whether the starting check is skipped.
- Move a skill by hand, or choose **Practice now**.
- Export a JSON backup or a CSV spreadsheet, and import a JSON backup later.
- Reset one child.

Turn on **Show the practice helper** if you want buttons that mark an answer right or not yet. That is how you can watch a skill move to mastered (it takes 10 solid answers on at least two different days) or step back after three misses. **New day** in the helper pretends the calendar moved forward.

Add `?debug=1` to the address to show the helper without opening settings.

## Add a grade later

Grades are data, and each subject can sit on its own grade. Kindergarten math and kindergarten reading are the packs loaded today. A later grade does not have to move both subjects. Reading can stay on kindergarten while math moves to grade 1 or 2. There is no grade picker in the app yet.

Each module and each unit already stores `"grade": "K"`. The trail for a subject is `subjectUnits(units, subject, grade)`. Leaving the grade off shows every unit of that subject. Passing a grade keeps checkpoints inside that grade, so a grade 1 math unit does not wait on a kindergarten reading unit. The home screen asks Math, Reading, or My Progress. My Progress moves one subject to the next grade when that grade is finished, and leaves the other subject where it is.

What a later grade picker needs:

- A saved choice per subject, for example `{ Math: "1", Reading: "K" }`, on the child profile.
- The path home and the map call `subjectUnits` with that subject’s grade.
- A new pack in `content/packs.json` (skills, templates, modules, units, lessons) whose module and unit `grade` fields match. One map per grade per subject is just that filter. No new answer type is required for typed numbers; the number pad is already registered.

The file `content/packs.json` lists each pack. Kindergarten is pack `k`. A future grade looks like this:

```json
{
  "id": "g1",
  "grade": "1",
  "skills": "skills.g1.json",
  "banks": ["banks/g1-words.json"],
  "templates": ["templates/g1-*.json"],
  "audio": "audio-manifest.g1.json",
  "depends_on": ["k"]
}
```

Remove `"status": "future"` when the files exist. Skill ids should look like `M.1.OA.xxx` and `R.1.RF3.xxx`. A template names a generator that already exists (`how-many`, `find-letter`, `sight-word`, and the others in `src/engine/generators`). If a new kind of question needs a new generator or a new answer type, that is a one-time code change. Register the answer type in `content/answer-types.json` and add one grader and one on-screen control. Items themselves only store the type name, including the future `speech` and `parent-mark` types.

`python3 scripts/emit-k-content.py` rebuilds the kindergarten tap templates from the skill list. `python3 scripts/emit-modules.py` rebuilds the typed templates in `content/templates/k-typed.json`, then the modules, units, and lessons. You can also edit `content/templates/k-templates.json` by hand. `npm test` runs `content/validate.py`, which checks that skills, prerequisites, sight words, letters, and the tap-then-typed order still agree.

## Use your own voice for sounds

Letter sounds from a computer voice are muddy, so those items say a helper phrase such as “sss, as in sun” and label it **Sound helper**.

To use a recording:

1. Record a short mp3 of the sound by itself (no extra vowel on a sound like /s/).
2. Save it at the path named in `content/audio-manifest.k.json`. Example: `public/audio/phon/s.mp3` for clip `aud.phon.s`.
3. Change that clip’s `"status"` from `"needs-recording"` to `"ready"`.
4. Build or restart the app.

A ready clip is played instead of the computer voice. The same file list covers numbers, letter names, and sight words. Prompts are built from these short clips so a new question does not need a new recording.

## Privacy

The app stores a nickname, an avatar id, and practice history in this browser (IndexedDB, with a localStorage copy). It does not ask for a real name, a photo, or an email. Export a JSON file if you want a backup. Clearing the browser’s site data deletes progress unless you import that file again.

## Content notes

Pictures of things are [OpenMoji](https://openmoji.org) (CC BY-SA 4.0). The license is in `public/art/openmoji/LICENSE.txt`, and the About page repeats the credit. Shapes, ten frames, and number strips are drawn by the app. Sight words follow the Dolch pre-primer and primer lists. Stories were written for this app.
