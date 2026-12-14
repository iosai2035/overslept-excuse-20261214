// The Funniest Excuse You Overslept With
//
// A small, zero-dependency program that keeps a pool of original
// oversleeping excuses, scores every one of them against the five
// judging criteria, and writes the single winner to /output/entry.txt.
//
// Judging criteria, in order:
//   1. It works as an excuse for oversleeping (not a joke about
//      something else).
//   2. The comic turn is fresh, not reheated.
//   3. It lands in a single reading: setup + punch inside the line.
//   4. Specific, concrete detail instead of vague groaning.
//   5. Tight, rhythmic wording; every word earns its place.
//
// Run:        node main.ts
// Local check: node main.ts --check   (prints the ranked table,
//                                      writes nothing)

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// ---------------------------------------------------------------------
// Candidate pool: 18 original lines. Each one is a genuine reason for
// sleeping in, built on a different mechanism (a device, a system, a
// bureaucracy, a household object behaving absurdly but logically),
// with a concrete detail and the funny word or phrase kept last.
// ---------------------------------------------------------------------

const CANDIDATES: string[] = [
  "At 7:40 my blackout curtains had my sleeping brain convinced the sun was a rumor.",
  'My sleep tracker marked me "optimal" at 7, so waking up felt like vandalism.',
  "I put my sleep on Do Not Disturb at midnight and, unlike everyone, respected it.",
  "I owed my body three hours of sleep debt, and the collector arrived at 6:45.",
  "My weighted blanket filed for custody, and the judge granted it until 10:30.",
  "My sleep cycle ran like laundry at 7:00; it added a second rinse.",
  "My smart mattress ran a firmware update at dawn and rebooted me at 10:15.",
  "My body clocked three hours of sleep overtime; HR had approved it in advance.",
  "My circadian rhythm outsourced dawn to a subcontractor who skipped the 6:30 shift.",
  "My smart ring scored my sleep 98 at seven, so I stayed in to protect the streak.",
  "I booked a 7 a.m. wake-up call from my future self; he had overslept too.",
  "My thermostat dropped the room to 18 degrees, and my body voted to hibernate.",
  "I read my mattress warranty: eight hours minimum, so I added a safety margin.",
  "My night-shift self left no handover notes, so morning me stayed offline till ten.",
  "The sunrise reached my street at 6:58, but my blinds had it on a waiting list.",
  "My body installed an overnight update and postponed the restart until 9:40.",
  "I treated my 7 a.m. wake-up like a suggestion from a stranger and politely declined.",
  "My sleep app promoted me at 7 to deep-sleep manager, and managers arrive at ten.",
];

// ---------------------------------------------------------------------
// Scoring. Each criterion gets a weight; the features under it are
// simple, inspectable heuristics over the text of the line.
// ---------------------------------------------------------------------

interface ScoreParts {
  excuseFit: number; // / 25 — criterion 1
  freshness: number; // / 25 — criterion 2
  landing: number; //   / 20 — criterion 3
  specificity: number; // / 15 — criterion 4
  tightness: number; //  / 15 — criterion 5
}

interface Scored {
  line: string;
  total: number;
  parts: ScoreParts;
}

// Words that anchor a line to actually sleeping in / failing to wake.
// Strong anchors name the sleeping itself; context anchors only set
// the scene, so they are worth less under criterion 1.
const STRONG_ANCHORS: string[] = [
  "sleep", "overslept", "waking", "wake-up", "stayed in",
  "hibernate", "stayed offline",
];
const CONTEXT_ANCHORS: string[] = [
  "bed", "dawn", "morning", "sunrise", "circadian", "mattress",
  "blanket", "curtains", "blinds", "night-shift", "overnight",
  "midnight",
];

// Reheated angles: any of these phrases costs freshness heavily.
const REHEATED: string[] = [
  "alarm never rang", "alarm didn't go off", "pm instead of am",
  "phone died", "silent mode", "snooze", "held me hostage",
  "cat sat on me", "dream meeting", "time zone", "pillow conspiracy",
  "buffering", "on strike", "dreamt the alarm", "monday",
];

// Absurd-but-logical mechanisms: a named system or agent doing
// something it almost plausibly would. Presence signals a fresh turn.
const MECHANISMS: string[] = [
  "curtains", "tracker", "do not disturb", "collector", "custody",
  "laundry", "firmware", "overtime", "subcontractor", "smart ring",
  "future self", "thermostat", "warranty", "handover", "waiting list",
  "update", "stranger", "manager", "rumor", "vandalism", "streak",
  "respected it", "rinse", "rebooted", "hibernate", "declined it",
];

// Concrete nouns / named systems that make a detail specific.
const CONCRETE: string[] = [
  "curtains", "tracker", "blanket", "mattress", "thermostat",
  "warranty", "blinds", "ring", "app", "judge", "collector",
  "subcontractor", "laundry", "street", "room", "brain", "body",
];

// Filler that earns no place in a tight line.
const FILLER: string[] = [
  "simply", "really", "very", "just", "actually", "basically",
  "literally", "somehow", "kind of", "sort of",
];

const NUMBER_WORDS: string[] = [
  "one", "two", "three", "four", "five", "six", "seven", "eight",
  "nine", "ten", "second", "third",
];

function countHits(text: string, phrases: string[]): number {
  let hits = 0;
  for (const phrase of phrases) {
    if (text.includes(phrase)) hits += 1;
  }
  return hits;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

// Criterion 1 — excuse fit (25): strong sleep anchors first, scene
// context second, plus time markers. A late clock time (9-11) is
// itself evidence of oversleeping. A line with no anchor at all is
// a joke about something else and scores near zero here.
function scoreExcuseFit(lower: string): number {
  let score = clamp(countHits(lower, STRONG_ANCHORS) * 7, 0, 14);
  score += clamp(countHits(lower, CONTEXT_ANCHORS) * 3, 0, 6);
  if (/\b\d{1,2}(:\d{2})?\s*(a\.m\.|am)?\b/.test(lower)) score += 3;
  if (/\b(9|10|11):\d{2}\b/.test(lower)) score += 2; // woke up late
  if (/\b(i|my|me)\b/.test(lower)) score += 2; // first-person excuse
  return clamp(score, 0, 25);
}

// Criterion 2 — freshness (25): start high, reheated phrases are
// expensive, a concrete absurd mechanism earns the rest.
function scoreFreshness(lower: string): number {
  let score = 14;
  score -= countHits(lower, REHEATED) * 12;
  score += clamp(countHits(lower, MECHANISMS) * 4, 0, 11);
  return clamp(score, 0, 25);
}

// Criterion 3 — single-reading landing (20): one turn marker
// (comma / semicolon / "so" / "but" / "and") splitting setup from
// punch, a punch that ends the line, and a length one breath can hold.
function scoreLanding(line: string, lower: string): number {
  let score = 0;
  const separators = (line.match(/[,;:]/g) ?? []).length;
  if (separators === 1) score += 6;
  else if (separators === 2) score += 4;
  else if (separators === 0) score += 2;
  if (/\b(so|but|and)\b/.test(lower)) score += 4;
  // Punch at the end: the funniest word should be last. An alphabetic
  // final word of real length earns full credit; trailing off into a
  // stopword earns little, and ending on a bare clock time is
  // specific (criterion 4) but is not a punch word.
  const words = lower.replace(/[^a-z0-9\s-]/g, "").split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  const stopwords = ["it", "the", "a", "an", "to", "of", "me", "in", "on"];
  if (/^\d+$/.test(last)) score += 2;
  else if (!stopwords.includes(last) && last.length >= 4) score += 6;
  else if (last.length >= 3) score += 3;
  if (line.length >= 55 && line.length <= 100) score += 4;
  else if (line.length <= 120) score += 2;
  return clamp(score, 0, 20);
}

// Criterion 4 — specificity (15): clock times and digits are the
// strongest concrete detail, then spelled-out numbers, then named
// systems and concrete nouns.
function scoreSpecificity(line: string, lower: string): number {
  let score = 0;
  if (/\b\d{1,2}:\d{2}\b/.test(lower)) score += 6;
  else if (/\d/.test(lower)) score += 4;
  score += clamp(countHits(lower, NUMBER_WORDS) * 2, 0, 4);
  score += clamp(countHits(lower, CONCRETE) * 2, 0, 5);
  // A quoted status label ("optimal") is a named, concrete detail.
  if (/"[^"]+"/.test(line)) score += 2;
  return clamp(score, 0, 15);
}

// Criterion 5 — tightness (15): an ideal length band, a word count
// one breath can hold, no filler, and no word repeated (a repeated
// word rarely earns its place twice).
function scoreTightness(line: string, lower: string): number {
  let score = 0;
  const len = line.length;
  if (len >= 65 && len <= 92) score += 7;
  else if (len >= 55 && len <= 105) score += 5;
  else if (len >= 40 && len <= 120) score += 2;
  const words = lower.replace(/[^a-z0-9\s-]/g, "").split(/\s+/).filter(Boolean);
  if (words.length >= 11 && words.length <= 16) score += 3;
  else if (words.length >= 9 && words.length <= 18) score += 1;
  score += 3; // filler budget, spent below
  score -= countHits(lower, FILLER) * 2;
  const seen = new Set<string>();
  let repeats = 0;
  for (const word of words) {
    if (word.length > 3 && seen.has(word)) repeats += 1;
    seen.add(word);
  }
  score += clamp(2 - repeats, 0, 2);
  return clamp(score, 0, 15);
}

function scoreLine(line: string): Scored {
  const lower = line.toLowerCase();
  const parts: ScoreParts = {
    excuseFit: scoreExcuseFit(lower),
    freshness: scoreFreshness(lower),
    landing: scoreLanding(line, lower),
    specificity: scoreSpecificity(line, lower),
    tightness: scoreTightness(line, lower),
  };
  const total =
    parts.excuseFit +
    parts.freshness +
    parts.landing +
    parts.specificity +
    parts.tightness;
  return { line, total, parts };
}

// Deterministic ranking: highest total first; ties broken by the
// earlier criteria in judging order, then by shorter line (tighter),
// then alphabetically so the result never depends on input order.
function rank(candidates: string[]): Scored[] {
  return candidates
    .map(scoreLine)
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.parts.excuseFit !== a.parts.excuseFit)
        return b.parts.excuseFit - a.parts.excuseFit;
      if (b.parts.freshness !== a.parts.freshness)
        return b.parts.freshness - a.parts.freshness;
      if (b.parts.landing !== a.parts.landing)
        return b.parts.landing - a.parts.landing;
      if (a.line.length !== b.line.length)
        return a.line.length - b.line.length;
      return a.line.localeCompare(b.line);
    });
}

// ---------------------------------------------------------------------
// Entry point. Default: write the winner to /output/entry.txt
// (ENTRY_OUTPUT may redirect it for local testing). --check prints
// the ranked table and writes nothing.
// ---------------------------------------------------------------------

function main(): void {
  const ranked = rank(CANDIDATES);
  const winner = ranked[0];

  if (process.argv.includes("--check")) {
    console.log("rank  total  fit fresh land spec tight  chars  line");
    ranked.forEach((entry, index) => {
      const p = entry.parts;
      console.log(
        `${String(index + 1).padStart(4)}  ` +
          `${String(entry.total).padStart(5)}  ` +
          `${String(p.excuseFit).padStart(3)} ` +
          `${String(p.freshness).padStart(5)} ` +
          `${String(p.landing).padStart(4)} ` +
          `${String(p.specificity).padStart(4)} ` +
          `${String(p.tightness).padStart(5)}  ` +
          `${String(entry.line.length).padStart(5)}  ${entry.line}`,
      );
    });
    console.log(
      `\nwinner (${winner.line.length} chars, score ${winner.total}/100): ${winner.line}`,
    );
    return;
  }

  const outputPath = process.env.ENTRY_OUTPUT ?? "/output/entry.txt";
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, winner.line, "utf8");
}

main();
