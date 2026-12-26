import { motion } from 'motion/react';
import { Emoji } from './Emoji';

export function Logo({ size = 'lg' }: { size?: 'md' | 'lg' | 'xl' }) {
  const px = size === 'xl' ? 96 : size === 'lg' ? 64 : 40;
  return (
    <motion.h1
      initial={{ scale: 0.8, rotate: -3, opacity: 0 }}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      className="flex select-none items-center justify-center font-display font-bold leading-none text-tomato"
      style={{
        fontSize: px,
        WebkitTextStroke: `${Math.max(2, px / 22)}px var(--color-ink)`,
        paintOrder: 'stroke fill',
        textShadow: `${px / 16}px ${px / 16}px 0 var(--color-ink)`,
      }}
      aria-label="Imposter"
    >
      <span>IMP</span>
      <motion.span
        className="mx-[0.02em] inline-flex"
        animate={{ rotate: [0, -12, 10, 0] }}
        transition={{ repeat: Number.POSITIVE_INFINITY, repeatDelay: 3, duration: 0.8 }}
      >
        <Emoji char="🤫" size={px * 0.92} animated />
      </motion.span>
      <span>STER</span>
    </motion.h1>
  );
}
