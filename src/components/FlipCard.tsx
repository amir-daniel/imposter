import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * A card that flips between two faces. Only the visible face is rendered and faces swap at the
 * 90° midpoint, so it doesn't depend on `backface-visibility` (unreliable in some WebKit builds)
 * and the hidden face is never in the DOM.
 */
export function FlipCard({ flipped, front, back, className = '' }: { flipped: boolean; front: ReactNode; back: ReactNode; className?: string }) {
  return (
    <div className={`relative [perspective:1200px] ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={flipped ? 'back' : 'front'}
          initial={{ rotateY: -90 }}
          animate={{ rotateY: 0 }}
          exit={{ rotateY: 90 }}
          transition={{ duration: 0.16, ease: flipped ? 'easeOut' : 'easeIn' }}
          className="absolute inset-0"
        >
          {flipped ? back : front}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
