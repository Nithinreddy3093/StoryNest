import React from 'react';
import { StoryNestLogo } from './StoryNestLogo';
import { Heart, Sparkles, Instagram, Mail, MapPin } from 'lucide-react';
import { handleSpaLinkClick } from '../utils/routing';

interface FooterProps {
  navigate: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const linkClass = 'hover:text-amber-300 transition-colors';
  const legalClass = 'hover:text-slate-300 py-1 cursor-pointer';

  return (
    <footer className="bg-[#05080f]/85 backdrop-blur-xl border-t border-amber-500/10 text-slate-400 text-sm sm:text-xs">
      {/* Thank you banner with sparkles */}
      <div className="border-b border-slate-800/60 py-6 text-center px-4 bg-gradient-to-r from-transparent via-amber-500/5 to-transparent">
        <div className="flex items-center justify-center gap-2 text-slate-300 text-sm">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <Heart className="w-4 h-4 text-rose-400 shrink-0 fill-rose-400" />
          <span className="font-medium text-slate-200">
            Thank you for being a part of StoryNest. Together, let's keep stories alive.
          </span>
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand Column */}
          <div className="space-y-4 md:col-span-1">
            <a
              href="/"
              onClick={(e) => handleSpaLinkClick(e, '/', navigate)}
              className="cursor-pointer inline-block"
              aria-label="StoryNest Home"
            >
              <StoryNestLogo size="md" />
            </a>
            <p className="text-sm sm:text-xs text-slate-400 leading-relaxed max-w-sm">
              A home for stories that touch hearts, inspire minds, and stay with you forever. Read, feel, and publish stories without boundaries.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://www.instagram.com/nithinreddy3093/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-slate-900 border border-slate-800 hover:border-amber-500/50 hover:text-amber-400 flex items-center justify-center transition-colors text-slate-300"
                aria-label="Instagram @nithinreddy3093"
                title="Follow on Instagram @nithinreddy3093"
              >
                <Instagram className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </a>
              <a
                href="mailto:nithinofficial3093@gmail.com"
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-slate-900 border border-slate-800 hover:border-amber-500/50 hover:text-amber-400 flex items-center justify-center transition-colors text-slate-300"
                aria-label="Email StoryNest"
                title="Email StoryNest"
              >
                <Mail className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-serif-heading text-sm font-semibold text-slate-100 mb-4 tracking-wide">
              Navigation
            </h4>
            <ul className="space-y-2.5">
              <li>
                <a href="/" onClick={(e) => handleSpaLinkClick(e, '/', navigate)} className={linkClass}>
                  Home
                </a>
              </li>
              <li>
                <a href="/stories" onClick={(e) => handleSpaLinkClick(e, '/stories', navigate)} className={linkClass}>
                  All Stories
                </a>
              </li>
              <li>
                <a href="/series" onClick={(e) => handleSpaLinkClick(e, '/series', navigate)} className={linkClass}>
                  Story Series
                </a>
              </li>
              <li>
                <a href="/genres" onClick={(e) => handleSpaLinkClick(e, '/genres', navigate)} className={linkClass}>
                  Explore Genres
                </a>
              </li>
              <li>
                <a href="/top-reads" onClick={(e) => handleSpaLinkClick(e, '/top-reads', navigate)} className={linkClass}>
                  Top Reads
                </a>
              </li>
              <li>
                <a href="/library" onClick={(e) => handleSpaLinkClick(e, '/library', navigate)} className={linkClass}>
                  My Library
                </a>
              </li>
              <li>
                <a href="/write" onClick={(e) => handleSpaLinkClick(e, '/write', navigate)} className={linkClass}>
                  Publish a Story
                </a>
              </li>
            </ul>
          </div>

          {/* Genres */}
          <div>
            <h4 className="font-serif-heading text-sm font-semibold text-slate-100 mb-4 tracking-wide">
              Popular Genres
            </h4>
            <ul className="space-y-2.5">
              <li>
                <a href="/stories?genre=Romance" onClick={(e) => handleSpaLinkClick(e, '/stories?genre=Romance', navigate)} className={linkClass}>
                  Romance
                </a>
              </li>
              <li>
                <a href="/stories?genre=Drama" onClick={(e) => handleSpaLinkClick(e, '/stories?genre=Drama', navigate)} className={linkClass}>
                  Drama
                </a>
              </li>
              <li>
                <a href="/stories?genre=Emotional" onClick={(e) => handleSpaLinkClick(e, '/stories?genre=Emotional', navigate)} className={linkClass}>
                  Emotional
                </a>
              </li>
              <li>
                <a href="/stories?genre=90's%20Vibes" onClick={(e) => handleSpaLinkClick(e, "/stories?genre=90's%20Vibes", navigate)} className={linkClass}>
                  90's Vibes
                </a>
              </li>
              <li>
                <a href="/stories?genre=Tragedy" onClick={(e) => handleSpaLinkClick(e, '/stories?genre=Tragedy', navigate)} className={linkClass}>
                  Tragedy &amp; Solitude
                </a>
              </li>
            </ul>
          </div>

          {/* Contact and HQ */}
          <div>
            <h4 className="font-serif-heading text-sm font-semibold text-slate-100 mb-4 tracking-wide">
              Connect With Us
            </h4>
            <ul className="space-y-3">
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <a href="mailto:nithinofficial3093@gmail.com" className={linkClass}>
                  nithinofficial3093@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Andhra Pradesh, India</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Instagram className="w-4 h-4 text-pink-400 shrink-0 mt-0.5" />
                <a
                  href="https://www.instagram.com/nithinreddy3093/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-pink-300 transition-colors text-slate-300"
                >
                  @nithinreddy3093
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 mt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 text-center sm:text-left">
          <p>© {new Date().getFullYear()} StoryNest. All rights reserved. Stories that stay with you.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <a href="/about" onClick={(e) => handleSpaLinkClick(e, '/about', navigate)} className={legalClass}>About</a>
            <a href="/guidelines" onClick={(e) => handleSpaLinkClick(e, '/guidelines', navigate)} className={legalClass}>Guidelines</a>
            <a href="/contact" onClick={(e) => handleSpaLinkClick(e, '/contact', navigate)} className={legalClass}>Contact &amp; Help</a>
            <a href="/privacy" onClick={(e) => handleSpaLinkClick(e, '/privacy', navigate)} className={legalClass}>Privacy Policy</a>
            <a href="/terms" onClick={(e) => handleSpaLinkClick(e, '/terms', navigate)} className={legalClass}>Terms of Service</a>
          </div>
        </div>
      </div>
    </footer>
  );
};
