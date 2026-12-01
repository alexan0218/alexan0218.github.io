import { AnimatePresence, motion } from 'motion/react';
import { useUi } from '../store/ui';

/** A one-line system notice under the status bar (e.g. apps closed to free memory). */
export function Notice() {
  const notice = useUi((s) => s.notice);
  return (
    <div className="notice-layer" aria-live="polite">
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice.id}
            className="notice-pill glass"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
          >
            {notice.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
