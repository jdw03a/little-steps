import type { CvcWord, Letter, SpokenWord } from "../../content/types";
import type { Choice, Item } from "../items";
import { shuffle, shuffleOutOfOrder } from "../rng";
import { editDistance, numberWord } from "../words";
import {
  choiceCount,
  correctNumeral,
  makeItem,
  numeralChoices,
  phonemePart,
  pickLetters,
  pNum,
  pStr,
  say,
  type GenCtx,
} from "./shared";

export function firstWord(ctx: GenCtx): Item {
  const sentence = ctx.rng.pick(ctx.content.banks.phrases);
  const words = sentence.words;
  const first = words[0]!;
  const mid = words[Math.floor(words.length / 2)]!;
  const last = words[words.length - 1]!;
  const raw = Array.from(new Set([first, mid, last]));
  const choices: Choice[] = shuffle(ctx.rng, raw).map((word, index) => ({ id: `c${index + 1}`, label: word, word, speak: word }));
  return makeItem(ctx, {
    promptText: "Tap the word we read first.",
    speak: [say("Tap the word we read first."), say(sentence.text)],
    stimulus: { renderer: "sentence", props: { words } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === first)!.id],
  });
}

export function followWords(ctx: GenCtx): Item {
  const sentence = ctx.rng.pick(ctx.content.banks.phrases);
  const words = sentence.words.map((word, index) => ({ id: `w${index}`, label: word, speak: word }));
  const bank = words.slice();
  if (ctx.tier >= 2) {
    const other = ctx.content.banks.phrases.find((item) => item.words.some((word) => !sentence.words.includes(word)));
    const extra = other?.words.find((word) => !sentence.words.includes(word));
    if (extra) bank.push({ id: "extra", label: extra, speak: extra });
  }
  return makeItem(ctx, {
    promptText: "Listen, then tap the words in order.",
    speak: [say("Listen, then tap the words in order."), say(sentence.text)],
    stimulus: { renderer: "listen", props: {} },
    answerType: "build-sentence",
    choices: shuffleOutOfOrder(ctx.rng, bank, (tile) => tile.id),
    sequence: words.map((word) => word.id),
    revealSentence: sentence.text,
    orderMatters: true,
  });
}

export function countWords(ctx: GenCtx): Item {
  const sentence = ctx.rng.pick(ctx.content.banks.phrases);
  const count = sentence.words.length;
  const choices = numeralChoices(ctx.rng, count, choiceCount(ctx), 1, 8);
  return makeItem(ctx, {
    promptText: "How many words are in this sentence?",
    speak: [say("How many words are in this sentence?"), say(sentence.text)],
    stimulus: { renderer: "sentence", props: { words: sentence.words } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, count)],
    futureTarget: numberWord(count),
  });
}

function targetLetters(ctx: GenCtx): Letter[] {
  const group = pNum(ctx, "group", 1);
  const kind = pStr(ctx, "kind", "any");
  const anyGroup = pNum(ctx, "any_group", 0) === 1;
  const pool = ctx.content.banks.letters.filter((letter) => (anyGroup ? letter.group <= group : letter.group === group));
  const filtered = pool.filter((letter) => {
    if (kind === "vowel-short" || kind === "vowel-long") return letter.vowel;
    if (kind === "consonant") return !letter.vowel;
    return true;
  });
  return filtered.length > 0 ? filtered : ctx.content.banks.letters.slice(0, 6);
}

export function findLetter(ctx: GenCtx): Item {
  const target = ctx.rng.pick(targetLetters(ctx));
  const upper = ctx.rng.next() > 0.5;
  const choices = pickLetters(ctx, target, choiceCount(ctx, 3), upper);
  return makeItem(ctx, {
    promptText: `Find the letter ${target.upper}.`,
    promptVisibility: "audio",
    audioOnly: true,
    speak: [say(`Find the letter ${target.upper}.`, "aud.phrase.find_the_letter"), say(target.upper, target.name_audio)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.letter === target.letter)!.id],
    reveal: { emoji: target.keyword.emoji, label: target.keyword.word },
    futureTarget: target.upper,
  });
}

export function matchCase(ctx: GenCtx): Item {
  const group = pNum(ctx, "group", 4);
  const pool = shuffle(ctx.rng, ctx.content.banks.letters.filter((letter) => letter.group <= group)).slice(0, 3);
  const extras = shuffle(ctx.rng, ctx.content.banks.letters.filter((letter) => !pool.some((item) => item.letter === letter.letter))).slice(0, ctx.rng.int(2, 3));
  const leftChoices = pool.map((letter, index) => ({ id: `u${index}`, label: letter.upper, letter: letter.letter, speak: letter.upper }));
  const rightChoices = shuffle(ctx.rng, [...pool, ...extras]).map((letter, index) => ({
    id: `l${index}`,
    label: letter.letter,
    letter: letter.letter,
    speak: letter.letter,
  }));
  return makeItem(ctx, {
    promptText: "Match each big letter to the same small letter.",
    speak: [say("Match each big letter to the same small letter.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "match-pairs",
    leftChoices,
    rightChoices,
    pairs: leftChoices.map((left) => ({
      leftId: left.id,
      rightId: rightChoices.find((right) => right.letter === left.letter)!.id,
    })),
    pairRule: {
      mode: "exact",
      leftIds: leftChoices.map((choice) => choice.id),
      rightIds: leftChoices.map((left) => rightChoices.find((right) => right.letter === left.letter)!.id),
    },
  });
}

export function rhymeYn(ctx: GenCtx): Item {
  const families = ctx.content.banks.rhymes;
  const family = ctx.rng.pick(families);
  const same = ctx.rng.next() > 0.5;
  const a = ctx.rng.pick(family.words).w;
  let b = a;
  if (same) {
    const others = family.words.filter((word) => word.w !== a);
    b = (others[0] ?? family.words[0]!).w;
  } else {
    const other = families.find((item) => item.rime !== family.rime) ?? families[0]!;
    b = other.words[0]!.w;
  }
  const yes = a !== b && same;
  const choices: Choice[] = [
    { id: "yes", label: "Yes", speak: "yes, they rhyme" },
    { id: "no", label: "No", speak: "no" },
  ];
  return makeItem(ctx, {
    promptText: `Do ${a} and ${b} rhyme?`,
    speak: [say(`Do ${a} and ${b} rhyme?`), say(a), say(b)],
    stimulus: { renderer: "word-pair", props: { a, b } },
    answerType: "tap-choice",
    choices,
    correctIds: [yes ? "yes" : "no"],
  });
}

export function pickRhyme(ctx: GenCtx): Item {
  const families = ctx.content.banks.rhymes.filter((family) => family.words.filter((word) => word.emoji).length >= 2);
  const family = ctx.rng.pick(families.length ? families : ctx.content.banks.rhymes);
  const pictured = family.words.filter((word) => word.emoji);
  const cue = ctx.rng.pick(pictured.length ? pictured : family.words);
  const answer = (family.words.find((word) => word.w !== cue.w && word.emoji) ?? family.words.find((word) => word.w !== cue.w))!;
  const decoys = ctx.content.banks.rhymes
    .filter((item) => item.rime !== family.rime)
    .flatMap((item) => item.words)
    .filter((word) => word.emoji);
  const wrong = shuffle(ctx.rng, decoys).slice(0, Math.max(1, choiceCount(ctx) - 1));
  const options = [{ w: answer.w, emoji: answer.emoji }, ...wrong.map((word) => ({ w: word.w, emoji: word.emoji }))];
  const choices: Choice[] = shuffle(ctx.rng, options).map((word, index) => ({
    id: `c${index + 1}`,
    label: word.w,
    word: word.w,
    emoji: word.emoji ?? undefined,
    speak: word.w,
  }));
  return makeItem(ctx, {
    promptText: `Which word rhymes with ${cue.w}?`,
    speak: [say(`Which word rhymes with ${cue.w}?`), say(cue.w)],
    stimulus: { renderer: "picture", props: { emoji: cue.emoji ?? "⭐", label: cue.w } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === answer.w)!.id],
  });
}

function spokenPool(ctx: GenCtx, pred: (word: SpokenWord) => boolean): SpokenWord[] {
  const found = ctx.content.banks.spoken.filter(pred);
  return found.length > 0 ? found : ctx.content.banks.spoken;
}

export function spoken(ctx: GenCtx): Item {
  const task = pStr(ctx, "task", "syllables");
  if (task === "syllables") return syllableCount(ctx);
  if (task === "syllable-blend") return syllableBlend(ctx);
  if (task === "onset-blend") return onsetBlend(ctx);
  if (task === "initial") return sameSound(ctx, "initial");
  if (task === "final") return sameSound(ctx, "final");
  if (task === "medial") return medial(ctx);
  if (task === "segment") return segment(ctx);
  if (task === "change") return changeSound(ctx);
  return blendPhonemes(ctx);
}

function syllableCount(ctx: GenCtx): Item {
  const word = ctx.rng.pick(ctx.content.banks.spoken);
  const choices = numeralChoices(ctx.rng, word.syllables, 3, 1, 3);
  return makeItem(ctx, {
    promptText: `How many claps are in ${word.word}?`,
    speak: [say(`How many claps are in ${word.word}?`), say(word.word)],
    stimulus: { renderer: "picture", props: { emoji: word.emoji, label: word.word } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, word.syllables)],
  });
}

function pictureChoices(ctx: GenCtx, answer: SpokenWord, count: number): Choice[] {
  const others = shuffle(
    ctx.rng,
    ctx.content.banks.spoken.filter((word) => word.word !== answer.word),
  ).slice(0, count - 1);
  return shuffle(ctx.rng, [answer, ...others]).map((word, index) => ({
    id: `c${index + 1}`,
    label: word.word,
    word: word.word,
    emoji: word.emoji,
    speak: word.word,
  }));
}

function syllableBlend(ctx: GenCtx): Item {
  const word = ctx.rng.pick(spokenPool(ctx, (item) => item.syllables >= 2));
  const choices = pictureChoices(ctx, word, choiceCount(ctx));
  return makeItem(ctx, {
    promptText: "What word do these parts make?",
    speak: [say("What word do these parts make?"), ...word.parts.map((part) => say(part))],
    stimulus: { renderer: "parts", props: { parts: word.parts } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === word.word)!.id],
  });
}

function onsetBlend(ctx: GenCtx): Item {
  const word = ctx.rng.pick(spokenPool(ctx, (item) => item.onset.length > 0 && item.phonemes.length >= 3 && item.phonemes.every((p) => p.length === 1)));
  const choices = pictureChoices(ctx, word, choiceCount(ctx));
  const onset = phonemePart(ctx.content, word.phonemes[0] ?? word.onset[0] ?? "s");
  return makeItem(ctx, {
    promptText: "Blend the first sound and the rest. What word?",
    speak: [say("Blend the first sound and the rest."), onset, say(word.rime)],
    stimulus: { renderer: "parts", props: { parts: [word.onset || word.phonemes[0], word.rime] } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === word.word)!.id],
    soundHelper: onset.fallbackText,
  });
}

function sameSound(ctx: GenCtx, which: "initial" | "final"): Item {
  const pool = spokenPool(ctx, (word) => {
    const key = which === "initial" ? word.initial : word.final;
    return ctx.content.banks.spoken.some((other) => other.word !== word.word && (which === "initial" ? other.initial : other.final) === key);
  });
  const cue = ctx.rng.pick(pool);
  const key = which === "initial" ? cue.initial : cue.final;
  const matches = ctx.content.banks.spoken.filter((word) => word.word !== cue.word && (which === "initial" ? word.initial : word.final) === key);
  const answer = ctx.rng.pick(matches);
  const wrongs = shuffle(
    ctx.rng,
    ctx.content.banks.spoken.filter((word) => word.word !== cue.word && word.word !== answer.word && (which === "initial" ? word.initial : word.final) !== key),
  ).slice(0, choiceCount(ctx) - 1);
  const choices = shuffle(ctx.rng, [answer, ...wrongs]).map((word, index) => ({
    id: `c${index + 1}`,
    label: word.word,
    word: word.word,
    emoji: word.emoji,
    speak: word.word,
  }));
  const prompt = which === "initial" ? `Which one starts like ${cue.word}?` : `Which one ends like ${cue.word}?`;
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt), say(cue.word)],
    stimulus: { renderer: "picture", props: { emoji: cue.emoji, label: cue.word } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === answer.word)!.id],
  });
}

function medial(ctx: GenCtx): Item {
  const word = ctx.rng.pick(spokenPool(ctx, (item) => "aeiou".includes(item.medial)));
  const vowels = ["a", "e", "i", "o", "u"];
  const distractors = shuffle(ctx.rng, vowels.filter((vowel) => vowel !== word.medial)).slice(0, 2);
  const choices = shuffle(ctx.rng, [word.medial, ...distractors]).map((letter, index) => ({
    id: `c${index + 1}`,
    label: letter,
    letter,
    speak: `the letter ${letter}`,
  }));
  return makeItem(ctx, {
    promptText: `What vowel sound is in the middle of ${word.word}?`,
    promptVisibility: "audio",
    audioOnly: true,
    speak: [say(`What vowel sound is in the middle of ${word.word}?`), say(word.word), phonemePart(ctx.content, word.medial)],
    stimulus: { renderer: "picture", props: { emoji: word.emoji, label: word.word, hideWord: true } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.letter === word.medial)!.id],
    soundHelper: phonemePart(ctx.content, word.medial).fallbackText,
  });
}

function blendPhonemes(ctx: GenCtx): Item {
  const word = ctx.rng.pick(spokenPool(ctx, (item) => item.phonemes.length === 3 && item.phonemes.every((part) => part.length === 1)));
  const choices = pictureChoices(ctx, word, choiceCount(ctx));
  const parts = word.phonemes.map((letter) => phonemePart(ctx.content, letter));
  return makeItem(ctx, {
    promptText: "What word do these sounds make?",
    speak: [say("What word do these sounds make?"), ...parts],
    stimulus: { renderer: "parts", props: { parts: word.phonemes } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === word.word)!.id],
    soundHelper: parts.map((part) => part.fallbackText).join(" · "),
  });
}

function segment(ctx: GenCtx): Item {
  const word = ctx.rng.pick(spokenPool(ctx, (item) => item.phonemes.length >= 2 && item.phonemes.length <= 4 && item.phonemes.every((part) => part.length === 1)));
  const count = word.phonemes.length;
  const choices = numeralChoices(ctx.rng, count, 3, 1, 5);
  return makeItem(ctx, {
    promptText: `How many sounds are in ${word.word}?`,
    promptVisibility: "audio",
    audioOnly: true,
    speak: [say(`How many sounds are in ${word.word}?`), say(word.word)],
    stimulus: { renderer: "picture", props: { emoji: word.emoji, label: word.word } },
    answerType: "tap-choice",
    choices,
    correctIds: [correctNumeral(choices, count)],
  });
}

function changeSound(ctx: GenCtx): Item {
  const family = ctx.content.banks.rhymes.find((item) => item.words.some((word) => word.w === "cat")) ?? ctx.content.banks.rhymes[0]!;
  const cue = family.words.find((word) => word.w === "cat") ?? family.words[0]!;
  const answer = family.words.find((word) => word.w === "bat") ?? family.words.find((word) => word.w !== cue.w)!;
  const other = family.words.find((word) => word.w !== cue.w && word.w !== answer.w) ?? { w: "sun", emoji: "☀️" };
  const choices = shuffle(ctx.rng, [answer, { w: cue.w, emoji: cue.emoji }, other]).map((word, index) => ({
    id: `c${index + 1}`,
    label: word.w,
    word: word.w,
    emoji: word.emoji ?? undefined,
    speak: word.w,
  }));
  return makeItem(ctx, {
    promptText: `${cue.w}. Now start it like bear. Which word is it?`,
    speak: [say(`${cue.w}. Now start it like bear.`), say(cue.w), say("bear"), phonemePart(ctx.content, "b")],
    stimulus: { renderer: "picture", props: { emoji: "🐻", label: "bear" } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === answer.w)!.id],
    soundHelper: phonemePart(ctx.content, "b").fallbackText,
  });
}

export function letterSound(ctx: GenCtx): Item {
  const kind = pStr(ctx, "kind", "any");
  const target = ctx.rng.pick(targetLetters(ctx));
  const long = kind === "vowel-long";
  const sound = phonemePart(ctx.content, target.letter, long);
  const choices = pickLetters(ctx, target, choiceCount(ctx), false);
  const prompt = long ? "Which letter makes this long vowel sound?" : "Which letter makes this sound?";
  return makeItem(ctx, {
    promptText: prompt,
    speak: [say(prompt, "aud.phrase.which_sound"), sound],
    stimulus: { renderer: "sound-helper", props: { text: sound.fallbackText } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.letter === target.letter)!.id],
    soundHelper: sound.fallbackText,
    reveal: { emoji: target.keyword.emoji, label: target.keyword.word },
  });
}

export function pictureLetter(ctx: GenCtx): Item {
  const target = ctx.rng.pick(targetLetters(ctx));
  const end = target.keyword.position === "end";
  const prompt = end ? `What letter do you hear at the end of ${target.keyword.word}?` : `What letter does ${target.keyword.word} start with?`;
  const choices = pickLetters(ctx, target, choiceCount(ctx), false);
  return makeItem(ctx, {
    promptText: prompt,
    promptVisibility: "audio",
    audioOnly: true,
    speak: [say(prompt), say(target.keyword.word)],
    stimulus: { renderer: "picture", props: { emoji: target.keyword.emoji, label: target.keyword.word, hideWord: true } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.letter === target.letter)!.id],
    reveal: { emoji: target.keyword.emoji, label: target.keyword.word },
  });
}

export function sightWord(ctx: GenCtx): Item {
  const setNumber = pNum(ctx, "set", 1);
  const pool = ctx.content.banks.dolch.filter((word) => word.set === setNumber);
  const target = ctx.rng.pick(pool.length ? pool : ctx.content.banks.dolch);
  const ranked = pool
    .filter((word) => word.word !== target.word)
    .map((word) => ({ word, distance: editDistance(target.word, word.word) }))
    .sort((a, b) => a.distance - b.distance);
  const near = ranked.filter((item) => item.distance > 0 && item.distance <= 2).map((item) => item.word);
  const far = ranked.map((item) => item.word);
  const distractors = [...near, ...far].filter((word, index, list) => list.indexOf(word) === index).slice(0, choiceCount(ctx) - 1);
  const choices = shuffle(ctx.rng, [target, ...distractors]).map((word, index) => ({
    id: `c${index + 1}`,
    label: word.word,
    word: word.word,
    speak: word.word,
  }));
  return makeItem(ctx, {
    promptText: "Tap the word you hear.",
    speak: [say("Tap the word you hear.", "aud.phrase.find_the_word"), say(target.word, target.audio)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === target.word)!.id],
    wordStat: { word: target.word, set: target.set },
    futureTarget: target.word,
  });
}

function cvcPool(ctx: GenCtx): CvcWord[] {
  const pattern = pStr(ctx, "pattern", "cvc");
  const vowel = pStr(ctx, "vowel", "");
  const maxGroup = pNum(ctx, "max_group", 4);
  const filtered = ctx.content.banks.cvc.filter((word) => {
    if (word.unlock_group > maxGroup) return false;
    if (vowel && word.phonemes[1] !== vowel) return false;
    if (pattern === "minimal" && word.one_sound_neighbors.length < 1) return false;
    return true;
  });
  return filtered.length > 0 ? filtered : ctx.content.banks.cvc;
}

function vcWords(ctx: GenCtx): { word: string; phonemes: string[] }[] {
  const group = pNum(ctx, "max_group", 1);
  const letters = ctx.content.banks.letters.filter((letter) => letter.group <= group);
  const vowels = letters.filter((letter) => letter.vowel);
  const consonants = letters.filter((letter) => !letter.vowel);
  const words: { word: string; phonemes: string[] }[] = [];
  for (const vowel of vowels) {
    for (const consonant of consonants) {
      words.push({ word: vowel.letter + consonant.letter, phonemes: [vowel.letter, consonant.letter] });
    }
  }
  return words.length > 0 ? words : [{ word: "at", phonemes: ["a", "t"] }];
}

export function decodeWord(ctx: GenCtx): Item {
  if (pStr(ctx, "pattern", "cvc") === "vc") {
    const all = vcWords(ctx);
    const target = ctx.rng.pick(all);
    const wrong = shuffle(ctx.rng, all.filter((word) => word.word !== target.word)).slice(0, choiceCount(ctx) - 1);
    const choices = shuffle(ctx.rng, [target, ...wrong]).map((word, index) => ({
      id: `c${index + 1}`,
      label: word.word,
      word: word.word,
      speak: word.word,
    }));
    return makeItem(ctx, {
      promptText: "Tap the word you hear.",
      speak: [say("Tap the word you hear."), ...target.phonemes.map((letter) => phonemePart(ctx.content, letter))],
      stimulus: { renderer: "parts", props: { parts: target.phonemes } },
      answerType: "tap-choice",
      choices,
      correctIds: [choices.find((choice) => choice.word === target.word)!.id],
      soundHelper: target.phonemes.map((letter) => phonemePart(ctx.content, letter).fallbackText).join(" · "),
      futureTarget: target.word,
    });
  }
  const target = ctx.rng.pick(cvcPool(ctx));
  const neighborNames = target.one_sound_neighbors.filter((word) => word !== target.word);
  const fromBank = ctx.content.banks.cvc.filter((word) => word.word !== target.word);
  const distractorWords = neighborNames.length > 0 ? neighborNames : fromBank.map((word) => word.word);
  const picked = shuffle(ctx.rng, distractorWords).slice(0, choiceCount(ctx) - 1);
  const labels = shuffle(ctx.rng, [target.word, ...picked]);
  const choices = labels.map((word, index) => ({ id: `c${index + 1}`, label: word, word, speak: word }));
  const parts = target.phonemes.filter((part) => part.length === 1).map((letter) => phonemePart(ctx.content, letter));
  return makeItem(ctx, {
    promptText: "Tap the word you hear.",
    speak: [say("Tap the word you hear."), ...parts],
    stimulus: { renderer: "parts", props: { parts: target.phonemes } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.word === target.word)!.id],
    soundHelper: parts.map((part) => part.fallbackText).filter(Boolean).join(" · "),
    futureTarget: target.word,
  });
}

export function buildWord(ctx: GenCtx): Item {
  const target = ctx.rng.pick(cvcPool(ctx).filter((word) => word.phonemes.every((part) => part.length === 1)));
  const letters = target.phonemes;
  const extraPool = ctx.content.banks.letters.map((letter) => letter.letter).filter((letter) => !letters.includes(letter));
  const extras = shuffle(ctx.rng, extraPool).slice(0, 2);
  const pieces = shuffle(ctx.rng, [...letters, ...extras]).map((letter, index) => ({
    id: `p${index}`,
    label: letter,
    letter,
  }));
  const slots = letters.map((_, index) => ({ id: `s${index}`, label: `Sound ${index + 1}` }));
  const expected: Record<string, string> = {};
  const usedPieces = new Set<string>();
  letters.forEach((letter, index) => {
    const piece = pieces.find((item) => item.label === letter && !usedPieces.has(item.id));
    if (!piece) return;
    usedPieces.add(piece.id);
    expected[piece.id] = slots[index]!.id;
  });
  return makeItem(ctx, {
    promptText: "Drag the letters to build the word you hear.",
    speak: [say("Drag the letters to build the word you hear."), ...letters.map((letter) => phonemePart(ctx.content, letter))],
    stimulus: { renderer: "parts", props: { parts: letters.map(() => ""), hidden: true } },
    answerType: "drag-to-slot",
    pieces: pieces.map((piece) => ({ id: piece.id, label: piece.label })),
    slots,
    expectedPlacements: expected,
    soundHelper: letters.map((letter) => phonemePart(ctx.content, letter).fallbackText).join(" · "),
  });
}

export function sentence(ctx: GenCtx): Item {
  const sentences = ctx.content.banks.phrases;
  const target = ctx.rng.pick(sentences);
  const wrong = shuffle(ctx.rng, sentences.filter((item) => item.text !== target.text)).slice(0, 2);
  const choices = shuffle(ctx.rng, [target, ...wrong]).map((item, index) => ({
    id: `c${index + 1}`,
    label: item.words.slice(-1)[0] ?? item.text,
    emoji: item.emoji,
    speak: item.text,
  }));
  return makeItem(ctx, {
    promptText: target.text,
    speak: [say(target.text)],
    stimulus: { renderer: "sentence", props: { words: target.words } },
    answerType: "tap-choice",
    choices,
    correctIds: [choices.find((choice) => choice.emoji === target.emoji)!.id],
  });
}

export function bookParts(ctx: GenCtx): Item {
  const parts: { id: "front" | "back" | "title"; label: string; prompt: string }[] = [
    { id: "front", label: "Front cover", prompt: "Tap the front cover." },
    { id: "back", label: "Back cover", prompt: "Tap the back cover." },
    { id: "title", label: "Title page", prompt: "Tap the title page." },
  ];
  const target = ctx.rng.pick(parts);
  const choices: Choice[] = parts.map((part) => ({ id: part.id, label: part.label, book: part.id, speak: part.label }));
  return makeItem(ctx, {
    promptText: target.prompt,
    speak: [say(target.prompt)],
    stimulus: { renderer: "none", props: {} },
    answerType: "tap-choice",
    choices,
    correctIds: [target.id],
  });
}

export function passage(ctx: GenCtx): Item {
  const matches: { title: string; emoji?: string; sentences: string[]; question: (typeof ctx.content.banks.passages)[number]["questions"][number] }[] = [];
  for (const story of ctx.content.banks.passages) {
    for (const question of story.questions) {
      if (question.skills.includes(ctx.skill.id)) matches.push({ title: story.title, emoji: story.emoji, sentences: story.sentences, question });
    }
  }
  const picked = matches.length > 0 ? ctx.rng.pick(matches) : null;
  if (!picked) {
    return makeItem(ctx, {
      promptText: "Tap the star.",
      speak: [say("Tap the star.")],
      stimulus: { renderer: "picture", props: { emoji: "⭐", label: "star" } },
      answerType: "tap-choice",
      choices: [
        { id: "star", label: "star", emoji: "⭐", speak: "star" },
        { id: "fish", label: "fish", emoji: "🐟", speak: "fish" },
      ],
      correctIds: ["star"],
    });
  }
  const q = picked.question;
  if (q.answer_type === "drag-order" && q.order) {
    const choices = shuffle(ctx.rng, q.choices).map((choice) => ({
      id: choice.id,
      label: choice.label,
      emoji: choice.emoji,
      speak: choice.label,
    }));
    return makeItem(ctx, {
      promptText: q.prompt,
      speak: [say(q.prompt), ...picked.sentences.map((line) => say(line))],
      stimulus: { renderer: "story", props: { title: picked.title, emoji: picked.emoji ?? "📖", sentences: picked.sentences } },
      answerType: "drag-order",
      choices,
      sequence: q.order,
      evidenceText: q.evidence,
    });
  }
  const choices = shuffle(ctx.rng, q.choices).map((choice) => ({
    id: choice.id,
    label: choice.label,
    emoji: choice.emoji,
    speak: choice.label,
  }));
  return makeItem(ctx, {
    promptText: q.prompt,
    speak: [say(q.prompt), ...picked.sentences.map((line) => say(line))],
    stimulus: { renderer: "story", props: { title: picked.title, emoji: picked.emoji ?? "📖", sentences: picked.sentences } },
    answerType: "tap-choice",
    choices,
    correctIds: [q.answer],
    evidenceText: q.evidence,
  });
}

export function sortCategory(ctx: GenCtx): Item {
  const cats = shuffle(ctx.rng, ctx.content.banks.vocabulary.categories).slice(0, 2);
  const pieces: NonNullable<Item["pieces"]> = [];
  const expected: Record<string, string> = {};
  for (const category of cats) {
    const items = shuffle(
      ctx.rng,
      ctx.content.banks.vocabulary.items.filter((item) => item.category === category.id),
    ).slice(0, 2);
    for (const item of items) {
      pieces.push({ id: item.id, label: item.label, emoji: item.emoji });
      expected[item.id] = category.id;
    }
  }
  return makeItem(ctx, {
    promptText: "Sort each picture into its group.",
    speak: [say("Sort each picture into its group.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "drag-to-slot",
    slots: cats.map((category) => ({ id: category.id, label: category.label, emoji: category.emoji })),
    pieces: shuffle(ctx.rng, pieces),
    expectedPlacements: expected,
  });
}

export function opposites(ctx: GenCtx): Item {
  const bank = shuffle(ctx.rng, ctx.content.banks.vocabulary.opposites);
  const pairs = bank.slice(0, 3);
  const used = new Set(pairs.flatMap((pair) => [pair.a.label, pair.b.label]));
  const extras = bank.filter((pair) => !used.has(pair.b.label) && !used.has(pair.a.label)).slice(0, ctx.rng.int(2, 3));
  const leftChoices: Choice[] = pairs.map((pair, index) => ({
    id: `l${index}`,
    label: pair.a.label,
    emoji: pair.a.emoji,
    speak: pair.a.label,
  }));
  const rights = shuffle(ctx.rng, [
    ...pairs.map((pair) => pair.b),
    ...extras.map((pair) => pair.b),
  ]);
  const rightChoices: Choice[] = rights.map((entry, index) => ({
    id: `r${index}`,
    label: entry.label,
    emoji: entry.emoji,
    speak: entry.label,
  }));
  return makeItem(ctx, {
    promptText: "Match the opposites.",
    speak: [say("Match the opposites.")],
    stimulus: { renderer: "none", props: {} },
    answerType: "match-pairs",
    leftChoices,
    rightChoices,
    pairs: leftChoices.map((left, index) => ({
      leftId: left.id,
      rightId: rightChoices.find((right) => right.label === pairs[index]!.b.label)!.id,
    })),
  });
}

export const readingGenerators = {
  "first-word": firstWord,
  "follow-words": followWords,
  "count-words": countWords,
  "find-letter": findLetter,
  "match-case": matchCase,
  "rhyme-yn": rhymeYn,
  "pick-rhyme": pickRhyme,
  spoken,
  "letter-sound": letterSound,
  "picture-letter": pictureLetter,
  "sight-word": sightWord,
  "decode-word": decodeWord,
  "build-word": buildWord,
  sentence,
  "book-parts": bookParts,
  passage,
  "sort-category": sortCategory,
  opposites,
};
