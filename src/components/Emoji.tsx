import { useReducedMotion } from 'motion/react';
import { memo, useState } from 'react';
import manifest from '@/assets/emoji-manifest.json';

const fluent = new Set<string>(manifest.fluent);
const anim = new Set<string>(manifest.anim);

/** Lowercase hex codepoints joined by "-", without FE0F (matches the asset file names). */
export function emojiKey(emoji: string): string {
  return [...emoji]
    .map((c) => c.codePointAt(0)?.toString(16) ?? '')
    .filter((cp) => cp && cp !== 'fe0f')
    .join('-');
}

interface EmojiProps {
  char: string;
  size?: number;
  /** Use the animated version when one exists. */
  animated?: boolean;
  className?: string;
  label?: string;
}

export const Emoji = memo(function Emoji({ char, size = 32, animated = false, className = '', label }: EmojiProps) {
  const key = emojiKey(char);
  const [failed, setFailed] = useState(false);
  // Animated images ignore CSS reduced-motion, so fall back to the still version.
  const reduce = useReducedMotion();
  const src = animated && !reduce && anim.has(key) ? `/emoji/anim/${key}.webp` : fluent.has(key) ? `/emoji/fluent/${key}.webp` : null;
  const style = { width: size, height: size, fontSize: size * 0.82, lineHeight: `${size}px` };
  if (!src || failed) {
    return (
      <span role="img" aria-label={label ?? char} className={`inline-block select-none text-center ${className}`} style={style}>
        {char}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={label ?? char}
      width={size}
      height={size}
      draggable={false}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`inline-block select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
});
