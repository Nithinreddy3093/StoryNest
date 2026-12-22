import React from 'react';
import { Shield, Lock, Database, FileText, Cookie, Mail, ArrowLeft } from 'lucide-react';

interface PrivacyPageProps {
  navigate: (route: string) => void;
}

const sections = [
  {
    icon: Database,
    title: 'Information We Collect',
    body: [
      'When you create an account on StoryNest using email/password or Google Sign-In, we store your basic profile details including your display name, email address, username or pen name, avatar URL, optional bio, and social links you choose to share.',
      'We also store your platform activity such as published stories, reading progress, bookmarks, likes, following relationships, and Reader Reflections so your library stays synced across sessions and devices.',
    ],
  },
  {
    icon: FileText,
    title: 'Uploaded Stories, PDFs & Cover Artwork',
    body: [
      'When you publish a story, the story text, metadata (title, genre, tags, synopsis), and cover image are stored in Firebase Firestore and Firebase Storage. Uploaded PDF files are stored in cloud storage so readers can open and download them when permitted.',
      'Your visibility settings (Public, Followers Only, or Link Only) control who can discover and open your work on StoryNest.',
    ],
  },
  {
    icon: Cookie,
    title: 'Cookies & Local Browser Storage',
    body: [
      'StoryNest uses browser localStorage and IndexedDB strictly for functional purposes: keeping your reading preferences (theme, font size, line spacing), caching story metadata for faster loading, and storing offline PDF copies for smooth reading.',
      'We do not sell your personal data or use third-party advertising trackers.',
    ],
  },
  {
    icon: Lock,
    title: 'Data Security & Third-Party Services',
    body: [
      'Authentication and database storage are powered by Google Firebase. Passwords are handled securely by Firebase Authentication and are never readable by StoryNest administrators.',
      'While we take reasonable measures to protect your account and content, no internet service can guarantee absolute security. Please keep your login credentials confidential.',
    ],
  },
  {
    icon: Shield,
    title: 'Copyright, Reports & Your Rights',
    body: [
      'If you believe content on StoryNest infringes your copyright or privacy, use the Report Story button inside any story reader or reach out through our Contact page. We review reports promptly and remove infringing material when verified.',
      'You can update your profile details, edit or remove your stories, or request account deletion at any time by contacting us.',
    ],
  },
];

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ navigate }) => {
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
          <Shield className="w-3.5 h-3.5" /> Your Privacy Matters
        </div>
        <h1 className="font-serif-heading text-3xl sm:text-5xl font-bold text-slate-100 leading-tight">
          Privacy <span className="text-amber-400 italic font-normal">Policy</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-3 max-w-2xl mx-auto leading-relaxed">
          How StoryNest handles your account details, uploaded PDFs and stories, local storage preferences, and copyright requests.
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
                  Questions About Your Data?
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                  Email us at{' '}
                  <a
                    href="mailto:nithinofficial3093@gmail.com"
                    className="text-amber-400 hover:text-amber-300 underline underline-offset-2"
                  >
                    nithinofficial3093@gmail.com
                  </a>{' '}
                  or send a message through our Contact page.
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
