import React from 'react';
import { FileText, Image as ImageIcon, ShieldCheck, Clock, Eye, Sparkles, ArrowRight } from 'lucide-react';

interface GuidelinesPageProps {
  navigate: (route: string) => void;
}

export const GuidelinesPage: React.FC<GuidelinesPageProps> = ({ navigate }) => {
  const sections = [
    {
      icon: <FileText className="w-5 h-5 text-amber-400" />,
      title: 'Accepted Story Formats',
      points: [
        'PDF documents with selectable text (recommended for automatic chapter parsing and clean mobile reading).',
        'Direct chapter writing or pasted manuscripts right inside the Publish editor.',
        'Maximum PDF file size: 15 MB per story or episode.',
      ],
    },
    {
      icon: <ImageIcon className="w-5 h-5 text-amber-400" />,
      title: 'Cover Art Specifications',
      points: [
        'Recommended aspect ratio: 2:3 portrait (800 × 1200 px or higher).',
        'Formats: JPG, PNG, or WebP (compressed automatically for fast loading).',
        'Avoid tiny text near the edges — leave breathing room so covers look sharp on mobile cards.',
      ],
    },
    {
      icon: <Sparkles className="w-5 h-5 text-amber-400" />,
      title: 'PDF Formatting Tips',
      points: [
        'Use clear headings like "Chapter 1", "EP-1", or "Part 1" so StoryNest splits episodes accurately.',
        'Leave a blank line between scenes or paragraphs for effortless flow on phones.',
        'Use the visual Import Cleaner after uploading to remove blank cover pages or fix stray line breaks before publishing.',
      ],
    },
    {
      icon: <Clock className="w-5 h-5 text-amber-400" />,
      title: 'Review & Publishing Timeline',
      points: [
        'New submissions publish cleanly or enter lightweight editorial review (typically within 24 hours).',
        'Save drafts anytime with auto-save — come back and polish chapters whenever you are ready.',
        'Track Published, Drafts, and Under Review stories in your Creator Studio.',
      ],
    },
    {
      icon: <Eye className="w-5 h-5 text-amber-400" />,
      title: 'Visibility Options',
      points: [
        'Public: Discoverable across Home, Genres, Search, and Series pages.',
        'Unlisted: Accessible only to readers with your direct share link.',
        'Private: Visible only to you while editing or archiving.',
      ],
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-amber-400" />,
      title: 'Copyright & Ownership',
      points: [
        'You keep 100% ownership and copyright of every story and cover you upload.',
        'Only publish original work or content you have explicit permission to share.',
        'Readers and copyright holders can report concerns directly from any story page.',
      ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10 min-h-[70vh]">
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">
          Author Guide
        </p>
        <h1 className="font-serif-heading text-3xl sm:text-4xl font-semibold text-white tracking-tight">
          Publishing Guidelines
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl leading-relaxed">
          Everything you need to know to publish clean, beautiful stories and serialized episodes on StoryNest.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="rounded-2xl bg-[#0c1322]/80 border border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                {sec.icon}
              </div>
              <h2 className="font-serif-heading text-lg font-semibold text-white">{sec.title}</h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              {sec.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70 shrink-0 mt-2" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-gradient-to-r from-amber-500/10 via-[#0e1628] to-transparent border border-amber-500/20 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-serif-heading text-xl font-semibold text-white">Ready to share your story?</h3>
          <p className="text-sm text-slate-400">Upload a PDF or write chapters directly — auto-save keeps your work safe.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('upload')}
            className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            Publish a Story
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('contact')}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
          >
            Ask Support
          </button>
        </div>
      </div>
    </div>
  );
};
