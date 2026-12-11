import React, { useEffect } from 'react';
import { Story } from '../types';
import { useApp } from '../context/AppContext';
import { ContinuousPdfViewer } from './ContinuousPdfViewer';
import { motion } from 'motion/react';

interface PdfViewerModalProps {
  story: Story | null;
  isOpen: boolean;
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({ story, isOpen, onClose }) => {
  const { addToast } = useApp();

  // Close on Escape key & lock background scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !story) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-black/92 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Reader: ${story.title}`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-6xl h-dvh sm:h-[94vh] shadow-2xl overflow-hidden"
      >
        <ContinuousPdfViewer
          story={story}
          mode="modal"
          onBack={onClose}
          onOpenWebReader={onClose}
          onDownloadSuccess={() => addToast('PDF download started', 'success')}
          onDownloadError={() => addToast('Could not download PDF.', 'error')}
        />
      </motion.div>
    </div>
  );
};
