#!/usr/bin/env node
// Validates word packs in shared/words/data/*.json.
// Usage: node scripts/validate-words.mjs [file ...]   (no args = all packs + cross-pack checks)
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const DATA_DIR = resolve(import.meta.dirname, '../shared/words/data');
const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const MIN_WORDS = 200;
const MAX_LEN = 24;
const DEF_MAX = 70;
// Words too common to count as giving a word away inside a definition.
const STOP = new Set(
  'the a an and or of in on at to for with by from as is it its into over than then this that who what de la le el du des los las st mr dr vs no'.split(
    ' ',
  ),
);

const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const singular = (t) => (t.length > 4 && t.endsWith('es') ? t.slice(0, -2) : t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);
const tokens = (s) => norm(s).split(' ').filter(Boolean).map(singular);
const wordCount = (s) => s.trim().split(/\s+/).length;

function tokenClash(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  let exact = false;
  let prefix = false;
  for (const x of ta) {
    for (const y of tb) {
      if (x === y && x.length >= 2) exact = true;
      else {
        const [s, l] = x.length <= y.length ? [x, y] : [y, x];
        if (s.length >= 4 && l.startsWith(s)) prefix = true;
      }
    }
  }
  return { exact, prefix };
}

/** Significant words of `name` that appear in `text` (so the text would give the name away). */
function leaks(name, text) {
  const t = new Set(tokens(text));
  return tokens(name).filter((w) => w.length >= 2 && !STOP.has(w) && t.has(w));
}

function checkDefinition(at, key, text, mustNotName, errors, warnings) {
  // Optional: common words need no explanation.
  if (text === undefined) return;
  if (typeof text !== 'string' || !text.trim()) {
    errors.push(`${at}: ${key} must be a non-empty string when present`);
    return;
  }
  if (text !== text.trim()) errors.push(`${at}: ${key} has surrounding whitespace`);
  if (text.length > DEF_MAX) errors.push(`${at}: ${key} longer than ${DEF_MAX} chars`);
  if (/\.$/.test(text)) warnings.push(`${at}: ${key} ends with a full stop`);
  for (const name of mustNotName) {
    const hit = leaks(name, text);
    if (hit.length) errors.push(`${at}: ${key} "${text}" contains "${hit.join(', ')}" from "${name}"`);
  }
}

function validateFile(file) {
  const errors = [];
  const warnings = [];
  let pack;
  try {
    pack = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return { errors: [`invalid JSON: ${e.message}`], warnings, pack: null };
  }
  const expectedId = basename(file, '.json');
  if (pack.id !== expectedId) errors.push(`id "${pack.id}" must equal file name "${expectedId}"`);
  if (typeof pack.name !== 'string' || !pack.name) errors.push('missing name');
  if (typeof pack.emoji !== 'string' || !pack.emoji) errors.push('missing emoji');
  if (!Array.isArray(pack.words)) return { errors: [...errors, 'words must be an array'], warnings, pack: null };
  if (pack.words.length < MIN_WORDS) errors.push(`only ${pack.words.length} words (need >= ${MIN_WORDS})`);

  const seen = new Map();
  const dist = { easy: 0, medium: 0, hard: 0 };
  pack.words.forEach((e, i) => {
    const at = `#${i} "${e?.word}"`;
    for (const k of ['word', 'hint', 'decoy']) {
      const v = e?.[k];
      if (typeof v !== 'string' || !v.trim()) {
        errors.push(`${at}: missing ${k}`);
        return;
      }
      if (v !== v.trim()) errors.push(`${at}: ${k} has surrounding whitespace`);
      if (v.length > MAX_LEN) errors.push(`${at}: ${k} longer than ${MAX_LEN} chars`);
      if (wordCount(v) > 3) errors.push(`${at}: ${k} has more than 3 words`);
    }
    if (!DIFFICULTIES.has(e?.difficulty)) errors.push(`${at}: difficulty must be easy|medium|hard`);
    else dist[e.difficulty]++;
    if (typeof e?.word !== 'string' || typeof e?.hint !== 'string' || typeof e?.decoy !== 'string') return;

    const key = norm(e.word);
    if (seen.has(key)) errors.push(`${at}: duplicate of #${seen.get(key)}`);
    else seen.set(key, i);

    if (norm(e.decoy) === key) errors.push(`${at}: decoy equals word`);
    if (norm(e.hint) === key) errors.push(`${at}: hint equals word`);
    if (norm(e.hint) === norm(e.decoy)) errors.push(`${at}: hint equals decoy`);

    const hc = tokenClash(e.word, e.hint);
    if (hc.exact) errors.push(`${at}: hint "${e.hint}" shares a word with it`);
    else if (hc.prefix) warnings.push(`${at}: hint "${e.hint}" looks like the same root`);

    const dc = tokenClash(e.word, e.decoy);
    if (dc.exact) warnings.push(`${at}: decoy "${e.decoy}" shares a word with it`);

    // The crew sees `definition` right under the word, so it may reuse the word; clarity matters more.
    // An Undercover imposter sees `decoyDefinition` under the decoy, so it must never name the real word.
    checkDefinition(at, 'definition', e.definition, [], errors, warnings);
    checkDefinition(at, 'decoyDefinition', e.decoyDefinition, [e.word], errors, warnings);
  });

  return { errors, warnings, pack, dist };
}

const args = process.argv.slice(2);
const files = args.length
  ? args.map((f) => resolve(f))
  : readdirSync(DATA_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => join(DATA_DIR, f));

let failed = false;
const all = [];
for (const file of files) {
  const { errors, warnings, pack, dist } = validateFile(file);
  const name = basename(file);
  console.log(`\n${name}: ${pack?.words?.length ?? 0} words ${dist ? JSON.stringify(dist) : ''}`);
  for (const e of errors) console.log(`  ERROR ${e}`);
  for (const w of warnings) console.log(`  warn  ${w}`);
  if (errors.length) failed = true;
  if (pack) all.push(pack);
}

if (all.length > 1) {
  const owner = new Map();
  const cross = [];
  for (const p of all) {
    for (const e of p.words) {
      if (typeof e?.word !== 'string') continue;
      const k = norm(e.word);
      if (owner.has(k) && owner.get(k) !== p.id) cross.push(`"${e.word}" in ${owner.get(k)} and ${p.id}`);
      else owner.set(k, p.id);
    }
  }
  if (cross.length) {
    console.log(`\nCross-pack duplicates (${cross.length}):`);
    for (const c of cross) console.log(`  ERROR ${c}`);
    failed = true;
  }
}

console.log(failed ? '\nFAILED' : '\nOK');
process.exit(failed ? 1 : 0);
