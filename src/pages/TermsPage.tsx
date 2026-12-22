import React from 'react';
import { BookOpen, FileCheck2, ShieldAlert, Scale, RefreshCw, Mail, ArrowLeft } from 'lucide-react';

interface TermsPageProps {
  navigate: (route: string) => void;
}

const sections = [
  {
    icon: BookOpen,
    title: 'Using StoryNest',
    body: [
      'StoryNest is a storytelling platform where readers discover heartfelt narratives and authors share original stories and PDFs. By accessing or using StoryNest, you agree to follow these Terms of Service and treat fellow readers and writers with respect.',
      'You are responsible for keeping your account credentials secure and for any activity performed under your account.',
    ],
  },
  {
    icon: FileCheck2,
    title: 'Author Ownership & Uploaded Content',
    body: [
      'You retain full ownership and copyright to the original stories, chapters, cover artwork, and PDF documents you upload to StoryNest.',
      'By publishing a story on StoryNest, you grant us a limited, non-exclusive permission to host, display, format for reading (including PDF view and text extraction), and share your content according to the visibility setting you selected.',
    ],
  },
  {
    icon: ShieldAlert,
    title: 'Prohibited Content & Copyright',
    body: [
      'Do not upload plagiarized work, copyrighted books or PDFs you do not have permission to share, spam, malicious files, or hateful, harassing, or unlawful content.',
      'Readers may report suspected copyright violations or inappropriate stories using the in-reader Report tool. We review every report and may hide or remove content that violates these terms.',
    ],
  },
  {
    icon: Scale,
    title: 'Reader Reflections & Community Conduct',
    body: [
      'Reader Reflections and comments are meant to encourage thoughtful discussion. Constructive feedback is welcome; abusive, harassing, or promotional spam may be removed without notice.',
    ],
  },
  {
    icon: RefreshCw,
    title: 'Service Availability & Updates',
    body: [
      'StoryNest is continuously evolving. Features may be added, refined, or occasionally paused for maintenance. We may update these Terms from time to time and will post the updated date on this page.',
      'If you have questions about these terms or want to dispute a moderation decision, please reach out via email or our Contact page.',
    ],
  },
];

export const TermsPage: React.FC<TermsPageProps> = ({ navigate }) => {
  return (
    <div className="min-h-screen text-slate-100 py-10 sm:py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <button
        type="button"
        onClick={() => navigate('home')}
        className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-amber-400 transition-colors mb-8 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="text-center mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-3">
          <Scale className="w-3.5 h-3.5" /> Community Guidelines
        </div>
        <h1 className="font-serif-heading text-3xl sm:text-5xl font-bold text-slate-100 leading-tight">
          Terms of <span className="text-amber-400 italic font-normal">Service</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-3 max-w-2xl mx-auto leading-relaxed">
          Clear, simple terms covering your rights as a reader and writer, content ownership, copyright respect, and community standards on StoryNest.
        </p>
        <p className="text-[11px] text-slate-400 mt-2">
          Last updated: December 2026
        </p>
      </div>

      <div className="space-y-5">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <section
              key={section.title}
              className="rounded-2xl bg-[#0b111e]/90 border border-slate-800/90 p-5 sm:p-7 shadow-xl"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="space-y-2.5 min-w-0">
                  <h2 className="font-serif-heading text-lg sm:text-xl font-bold text-slate-100">
                    {section.title}
                  </h2>
                  {section.body.map((paragraph, idx) => (
                    <p key={idx} className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </div>
            </section>
          );
        })}

        <section className="rounded-2xl bg-gradient-to-br from-amber-950/30 to-[#0b111e] border border-amber-500/25 p-5 sm:p-7 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif-heading text-lg font-bold text-slate-100">
                  Need Clarification?
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                  Reach us at{' '}
                  <a
                    href="mailto:nithinofficial3093@gmail.com"
                    className="text-amber-400 hover:text-amber-300 underline underline-offset-2"
                  >
                    nithinofficial3093@gmail.com
                  </a>{' '}
                  or submit a note through our Contact page.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('contact')}
              className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shrink-0 cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
