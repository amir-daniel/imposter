import {
  CATEGORY_IDS,
  CUSTOM_CATEGORY,
  DEFAULT_SETTINGS,
  DISCUSSION_OPTIONS,
  MIN_TURN_OPTIONS,
  PRESETS,
  type Settings,
  type SettingsPatch,
  SKIP_DISCUSSION,
  TURN_LIMIT_OPTIONS,
  VOTE_TIME_OPTIONS,
} from '@shared/settings';
import { CATEGORY_META, CUSTOM_META } from '@shared/words/bank';
import { useEffect, useState } from 'react';
import { Emoji } from './Emoji';
import { Button, SectionTitle, Segmented, Sheet, Stepper, Toggle } from './ui';

interface SettingsSheetProps {
  open: boolean;
  onOpenChange(v: boolean): void;
  settings: Settings;
  editable: boolean;
  maxImposters: number;
  onChange(patch: SettingsPatch): void;
  /** Pass-and-play hides options that only make sense online. */
  local?: boolean;
}

const secs = (n: number) => (n === 0 ? 'Off' : `${n}s`);

export function SettingsSheet({ open, onOpenChange, settings: s, editable, maxImposters, onChange, local }: SettingsSheetProps) {
  const ro = !editable;
  const typed = s.clueMode === 'typed' && !local;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={editable ? 'Game settings' : 'Settings'}
      footer={
        <Button tone="ink" size="lg" block onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      {!editable && <p className="mb-3 rounded-2xl bg-sand px-4 py-2 text-sm font-semibold">Only the host can change these.</p>}

      <SectionTitle>Preset</SectionTitle>
      <Segmented
        label="Preset"
        disabled={ro}
        value={s.preset}
        onChange={(v) => v !== 'custom' && onChange({ ...PRESETS[v].patch, preset: v })}
        options={[
          ...(['quick', 'classic', 'party'] as const).map((id) => ({ value: id, label: PRESETS[id].label })),
          ...(s.preset === 'custom' ? [{ value: 'custom' as const, label: 'Custom' }] : []),
        ]}
      />
      {s.preset !== 'custom' && <p className="mt-1.5 text-sm text-ink-soft">{PRESETS[s.preset].blurb}</p>}

      <SectionTitle>Clues</SectionTitle>
      {!local && (
        <Segmented
          label="How clues are given"
          disabled={ro}
          value={s.clueMode}
          onChange={(clueMode) => onChange({ clueMode })}
          options={[
            { value: 'typed', label: '⌨️ Type them' },
            { value: 'spoken', label: '🎤 Say them out loud' },
          ]}
        />
      )}
      {typed && (
        <Row label="Words per clue">
          <Segmented
            label="Words per clue"
            disabled={ro}
            value={s.clueMaxWords}
            onChange={(clueMaxWords) => onChange({ clueMaxWords })}
            options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
          />
        </Row>
      )}
      <Row label="Rounds before the vote" hint="Each round, everyone gives one clue.">
        <Stepper label="rounds" disabled={ro} value={s.rounds} min={1} max={5} onChange={(rounds) => onChange({ rounds })} />
      </Row>

      <SectionTitle>Imposters</SectionTitle>
      <Toggle
        disabled={ro}
        checked={s.chaos}
        onChange={(chaos) => onChange({ chaos })}
        label="🌪️ Chaos mode"
        hint="Secret, random number of imposters each game."
      />
      {s.chaos ? (
        <Toggle
          disabled={ro}
          checked={s.chaosAllowZero}
          onChange={(chaosAllowZero) => onChange({ chaosAllowZero })}
          label="Zero imposters possible"
          hint='Adds a "🙅 No imposter" vote option.'
        />
      ) : (
        <Row label="Imposters" hint={`Up to ${maxImposters} with the current players (fewer than half).`}>
          <Stepper
            label="imposters"
            disabled={ro}
            value={s.imposterCount}
            min={1}
            max={3}
            onChange={(imposterCount) => onChange({ imposterCount })}
          />
        </Row>
      )}
      <div className="mt-2">
        <Segmented
          label="Game mode"
          disabled={ro}
          value={s.gameMode}
          onChange={(gameMode) => onChange({ gameMode })}
          options={[
            { value: 'classic', label: '🤫 Classic' },
            { value: 'undercover', label: '🎭 Undercover' },
          ]}
        />
        <p className="mt-1.5 text-sm text-ink-soft">
          {s.gameMode === 'classic'
            ? 'The imposter knows they are the imposter.'
            : "The imposter gets a similar word and doesn't know they're the imposter."}
        </p>
      </div>
      {s.gameMode === 'classic' && (
        <Row label="The imposter sees">
          <Segmented
            label="Imposter info"
            disabled={ro}
            value={s.imposterInfo}
            onChange={(imposterInfo) => onChange({ imposterInfo })}
            options={[
              { value: 'nothing', label: 'Nothing' },
              { value: 'category', label: 'Category' },
              { value: 'hint', label: 'Hint' },
              { value: 'category+hint', label: 'Both' },
            ]}
          />
        </Row>
      )}
      {s.gameMode === 'classic' && (s.imposterInfo === 'hint' || s.imposterInfo === 'category+hint') && (
        <Toggle
          disabled={ro}
          checked={s.hintOnlyIfFirst}
          onChange={(hintOnlyIfFirst) => onChange({ hintOnlyIfFirst })}
          label="Hint only if the imposter goes first"
          hint={
            s.imposterCanStart
              ? 'Imposters who go later have already heard some clues.'
              : 'The imposter never goes first right now, so nobody gets the hint.'
          }
        />
      )}
      {s.gameMode === 'classic' && (s.imposterCount > 1 || s.chaos) && (
        <Toggle
          disabled={ro}
          checked={s.impostersKnowEachOther}
          onChange={(v) => onChange({ impostersKnowEachOther: v })}
          label="Imposters know each other"
        />
      )}
      <Toggle
        disabled={ro}
        checked={s.imposterCanStart}
        onChange={(imposterCanStart) => onChange({ imposterCanStart })}
        label="Imposter can go first"
      />

      <SectionTitle>Timers</SectionTitle>
      <Row label="Minimum turn time" hint="Gives the imposter time to think. Early clues stay hidden until it's up.">
        <Segmented
          label="Minimum turn time"
          disabled={ro}
          value={s.minTurnSec}
          onChange={(minTurnSec) => onChange({ minTurnSec })}
          options={MIN_TURN_OPTIONS.map((n) => ({ value: n, label: secs(n) }))}
        />
      </Row>
      <Row label="Turn time limit">
        <Segmented
          label="Turn time limit"
          disabled={ro}
          value={s.turnLimitSec}
          onChange={(turnLimitSec) => onChange({ turnLimitSec })}
          options={TURN_LIMIT_OPTIONS.map((n) => ({ value: n, label: secs(n) }))}
        />
      </Row>
      <Row
        label="Discussion"
        hint={s.discussionSec === SKIP_DISCUSSION ? 'Voting starts right after the last clue, or as soon as an early vote passes.' : undefined}
      >
        <Segmented
          label="Discussion"
          disabled={ro}
          value={s.discussionSec === SKIP_DISCUSSION ? 'skip' : s.discussionSec === 0 ? 'open' : 'timed'}
          onChange={(mode) => onChange({ discussionSec: mode === 'skip' ? SKIP_DISCUSSION : mode === 'open' ? 0 : DEFAULT_SETTINGS.discussionSec })}
          options={[
            { value: 'skip', label: 'Skip' },
            { value: 'timed', label: 'Timed' },
            { value: 'open', label: 'No limit' },
          ]}
        />
        {s.discussionSec > 0 && (
          <Segmented
            label="Discussion time"
            disabled={ro}
            value={s.discussionSec}
            onChange={(discussionSec) => onChange({ discussionSec })}
            options={DISCUSSION_OPTIONS.filter((n) => n > 0).map((n) => ({ value: n, label: n % 60 === 0 ? `${n / 60}m` : `${n}s` }))}
          />
        )}
      </Row>
      {!local && (
        <Row label="Voting time">
          <Segmented
            label="Voting time"
            disabled={ro}
            value={s.voteSec}
            onChange={(voteSec) => onChange({ voteSec })}
            options={VOTE_TIME_OPTIONS.map((n) => ({ value: n, label: `${n}s` }))}
          />
        </Row>
      )}

      <SectionTitle>Voting</SectionTitle>
      <Row label="Early vote" hint="Opens after the first round.">
        <Segmented
          label="Early vote"
          disabled={ro}
          value={local && s.earlyVote !== 'off' ? 'counter' : s.earlyVote}
          onChange={(earlyVote) =>
            onChange({
              earlyVote,
              ...(earlyVote === 'petition' && s.earlyVoteThreshold === 'anyone' ? { earlyVoteThreshold: 'majority' as const } : {}),
            })
          }
          options={
            local
              ? [
                  { value: 'off', label: 'Only at the end' },
                  { value: 'counter', label: '🚨 Vote-now button' },
                ]
              : [
                  { value: 'off', label: 'Off' },
                  { value: 'counter', label: 'Live counter' },
                  { value: 'petition', label: 'Call a vote' },
                ]
          }
        />
      </Row>
      {!local && s.earlyVote !== 'off' && (
        <Row
          label="Needs"
          hint={
            s.earlyVote === 'counter'
              ? 'Players tap to add themselves. It moves on when the counter reaches this.'
              : 'Someone calls a vote, everyone gets 15s to agree. The turn timer pauses.'
          }
        >
          <Segmented
            label="Early vote threshold"
            disabled={ro}
            value={s.earlyVoteThreshold}
            onChange={(earlyVoteThreshold) => onChange({ earlyVoteThreshold })}
            options={[
              ...(s.earlyVote === 'counter' ? [{ value: 'anyone' as const, label: 'Anyone' }] : []),
              { value: 'majority', label: 'Majority' },
              { value: 'everyone', label: 'Everyone' },
            ]}
          />
        </Row>
      )}
      {!s.chaos && s.imposterCount === 1 && (
        <Toggle
          disabled={ro}
          checked={s.continueAfterWrongEject}
          onChange={(v) => onChange({ continueAfterWrongEject: v })}
          label="Keep playing after a wrong ejection"
          hint="Otherwise the imposter wins right away."
        />
      )}
      <Row label="Imposter's last chance" hint="A caught imposter can steal the win by guessing the word.">
        <Segmented
          label="Last chance"
          disabled={ro}
          value={s.lastChance}
          onChange={(lastChance) => onChange({ lastChance })}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'choice', label: 'Pick from 8' },
            { value: 'free', label: 'Free guess' },
          ]}
        />
      </Row>
      {local && (
        <Row label="Voting style">
          <Segmented
            label="Voting style"
            disabled={ro}
            value={s.passVote}
            onChange={(passVote) => onChange({ passVote })}
            options={[
              { value: 'secret', label: '🤐 Secret ballot' },
              { value: 'open', label: '👉 Point & tap' },
            ]}
          />
        </Row>
      )}

      <WordSettings s={s} ro={ro} onChange={onChange} />
    </Sheet>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string | undefined; children: React.ReactNode }) {
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="text-sm text-ink-soft">{hint}</span>}
    </div>
  );
}

function WordSettings({ s, ro, onChange }: { s: Settings; ro: boolean; onChange(p: SettingsPatch): void }) {
  const [customText, setCustomText] = useState(() => s.customWords.map((w) => (w.hint ? `${w.word} - ${w.hint}` : w.word)).join('\n'));
  useEffect(() => {
    if (ro) setCustomText(s.customWords.map((w) => (w.hint ? `${w.word} - ${w.hint}` : w.word)).join('\n'));
  }, [ro, s.customWords]);
  const toggle = (id: string) => {
    const has = s.categories.includes(id);
    const categories = has ? s.categories.filter((c) => c !== id) : [...s.categories, id];
    onChange({ categories });
  };
  const all = CATEGORY_IDS.every((c) => s.categories.includes(c));
  return (
    <>
      <SectionTitle
        aside={
          !ro && (
            <button
              type="button"
              className="text-sm font-bold text-teal underline-offset-2 hover:underline"
              onClick={() =>
                onChange({ categories: all ? s.categories.filter((c) => c === CUSTOM_CATEGORY) : [...new Set([...s.categories, ...CATEGORY_IDS])] })
              }
            >
              {all ? 'Clear all' : 'Select all'}
            </button>
          )
        }
      >
        Categories
      </SectionTitle>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[...CATEGORY_IDS, CUSTOM_CATEGORY].map((id) => {
          const meta = id === CUSTOM_CATEGORY ? CUSTOM_META : CATEGORY_META[id as keyof typeof CATEGORY_META];
          const on = s.categories.includes(id);
          return (
            <button
              key={id}
              type="button"
              disabled={ro}
              aria-pressed={on}
              onClick={() => toggle(id)}
              className={`flex min-h-12 items-center gap-2 rounded-2xl border-[3px] px-3 py-2 text-left text-sm font-semibold transition-all ${
                on ? 'border-ink bg-mustard-soft shadow-chunky-sm' : 'border-ink/20 bg-paper text-ink-soft'
              }`}
            >
              <Emoji char={meta.emoji} size={24} />
              <span className="leading-tight">{meta.name}</span>
            </button>
          );
        })}
      </div>
      <Row label="Difficulty">
        <div className="flex gap-2">
          {(['easy', 'medium', 'hard'] as const).map((d) => {
            const on = s.difficulties.includes(d);
            return (
              <button
                key={d}
                type="button"
                disabled={ro || (on && s.difficulties.length === 1)}
                aria-pressed={on}
                onClick={() => onChange({ difficulties: on ? s.difficulties.filter((x) => x !== d) : [...s.difficulties, d] })}
                className={`h-10 flex-1 rounded-xl border-[3px] font-display font-semibold capitalize ${on ? 'border-ink bg-teal-soft shadow-chunky-sm' : 'border-ink/20 text-ink-soft'}`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </Row>
      {s.categories.includes(CUSTOM_CATEGORY) && (
        <Row label="Custom words" hint={'One per line. Add a hint for the imposter after a dash, e.g. "Pizza night - Friday".'}>
          <textarea
            value={customText}
            readOnly={ro}
            rows={5}
            onChange={(e) => setCustomText(e.target.value)}
            onBlur={() => {
              const customWords = customText
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
                .slice(0, 200)
                .map((line) => {
                  const [word = '', hint] = line.split(/\s+-\s+/);
                  return { word: word.slice(0, 24), ...(hint ? { hint: hint.slice(0, 24) } : {}) };
                })
                .filter((w) => w.word);
              onChange({ customWords });
            }}
            placeholder={'Pizza night - Friday\nOur first apartment'}
            className="rounded-2xl border-[3px] border-ink bg-paper p-3 font-body shadow-chunky-sm outline-none focus:bg-mustard-soft/30"
          />
        </Row>
      )}
    </>
  );
}
