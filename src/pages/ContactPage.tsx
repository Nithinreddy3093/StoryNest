import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Sparkles,
  Mail,
  MapPin,
  Send,
  CheckCircle2,
  Instagram,
  ChevronDown,
  HelpCircle,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ContactPageProps {
  navigate: (route: string) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ navigate }) => {
  const { submitContact } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    subject?: string;
    message?: string;
  }>({});

  // FAQ Accordion State
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (!name.trim()) nextErrors.name = 'Please enter your name.';
    if (!email.trim()) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!subject.trim()) nextErrors.subject = 'Please add a short subject.';
    if (!message.trim()) nextErrors.message = 'Please write your message.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await submitContact(name.trim(), email.trim(), subject.trim(), message.trim());
      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      setErrors({});
    } finally {
      setIsSubmitting(false);
    }
  };

  const faqs = [
    {
      q: 'How do I upload my story or PDF?',
      a: 'Click the "Upload Story" button in the top navigation bar. Fill out your story details, genre, and synopsis, and either upload a PDF document or paste your chapters manually. Once submitted, we review it before publishing.',
    },
    {
      q: 'Is it completely free to read and download on StoryNest?',
      a: 'Yes! All stories published on StoryNest can be read online for free without paywalls or subscription fees. You can also generate high-resolution PDF copies for personal offline reading.',
    },
    {
      q: 'How can I report copyright violations or inappropriate content?',
      a: 'When viewing any story, click the "Report Story" flag button in the bottom or side control bar. We inspect every report within 24 hours.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      {/* Header (Recreated from Screenshot #6) */}
      <div className="text-center max-w-3xl mx-auto mb-12">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-3">
          <Sparkles className="w-3.5 h-3.5" /> Get in Touch
        </div>

        <h1 className="font-serif-heading text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-100">
          We'd love to <span className="text-amber-400 font-normal italic">hear</span> from you.
        </h1>

        <p className="text-xs sm:text-sm text-slate-400 mt-3 max-w-lg mx-auto leading-relaxed">
          Have a question, feedback, or a story to share? Reach out to us anytime and our team will get back to you.
        </p>
      </div>

      {/* Main Grid: Form on Left, Contact Info on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-16">
        {/* Left Form Box (7 cols) */}
        <div className="lg:col-span-7 bg-[#0b111e] border border-slate-800/90 rounded-2xl p-6 sm:p-8 shadow-xl">
          <h2 className="font-serif-heading text-xl font-bold text-slate-100 mb-1">
            Send Us a Message
          </h2>
          <p className="text-xs text-slate-400 mb-6">
            Fill in the details below and we will respond within 24 business hours.
          </p>

          {submitted ? (
            <div
              role="status"
              className="py-12 text-center space-y-4 bg-slate-900/40 rounded-xl border border-emerald-500/30 p-6"
            >
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h3 className="font-serif-heading text-lg font-bold text-slate-100">
                Message Sent Successfully!
              </h3>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Thank you for reaching out. We have received your message and will reply to your email address shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    placeholder="Enter your name"
                    value={name}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'contact-name-error' : undefined}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    className={`w-full bg-[#070b14] border rounded-lg px-3.5 py-2.5 text-sm sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 ${
                      errors.name
                        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
                        : 'border-slate-700/80 focus:border-amber-500 focus:ring-amber-500/30'
                    }`}
                  />
                  {errors.name && (
                    <p id="contact-name-error" className="mt-1 text-[11px] text-rose-400">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Your Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'contact-email-error' : undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    className={`w-full bg-[#070b14] border rounded-lg px-3.5 py-2.5 text-sm sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 ${
                      errors.email
                        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
                        : 'border-slate-700/80 focus:border-amber-500 focus:ring-amber-500/30'
                    }`}
                  />
                  {errors.email && (
                    <p id="contact-email-error" className="mt-1 text-[11px] text-rose-400">
                      {errors.email}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  placeholder="How can we assist you?"
                  value={subject}
                  aria-invalid={Boolean(errors.subject)}
                  aria-describedby={errors.subject ? 'contact-subject-error' : undefined}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (errors.subject) setErrors((prev) => ({ ...prev, subject: undefined }));
                  }}
                  className={`w-full bg-[#070b14] border rounded-lg px-3.5 py-2.5 text-sm sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 ${
                    errors.subject
                      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
                      : 'border-slate-700/80 focus:border-amber-500 focus:ring-amber-500/30'
                  }`}
                />
                {errors.subject && (
                  <p id="contact-subject-error" className="mt-1 text-[11px] text-rose-400">
                    {errors.subject}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Your Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  placeholder="Write your message here..."
                  value={message}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? 'contact-message-error' : undefined}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                  }}
                  className={`w-full bg-[#070b14] border rounded-lg p-3.5 text-sm sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 resize-y ${
                    errors.message
                      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
                      : 'border-slate-700/80 focus:border-amber-500 focus:ring-amber-500/30'
                  }`}
                />
                {errors.message && (
                  <p id="contact-message-error" className="mt-1 text-[11px] text-rose-400">
                    {errors.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-6 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs transition-all duration-200 shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <span>Send Message</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Right Info Box (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6 bg-[#0b111e] border border-slate-800/90 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div>
            <h2 className="font-serif-heading text-xl font-bold text-slate-100 mb-1">
              Contact Information
            </h2>
            <p className="text-xs text-slate-400 mb-6">
              Connect directly via email, Instagram, or the contact form.
            </p>

            <div className="space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">Email Address</h3>
                  <a
                    href="mailto:nithinofficial3093@gmail.com"
                    className="text-xs text-slate-300 hover:text-amber-400 mt-0.5 block transition-colors"
                  >
                    nithinofficial3093@gmail.com
                  </a>
                  <p className="text-[11px] text-slate-400">Official Author & Support Desk</p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">Location</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Andhra Pradesh, India
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Social Links Section */}
          <div className="pt-6 border-t border-slate-800">
            <h3 className="text-xs font-semibold text-slate-300 mb-3">Connect on Instagram & Socials</h3>
            <div className="flex items-center gap-3">
              <a
                href="https://www.instagram.com/nithinreddy3093/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-pink-500/10 border border-pink-500/30 hover:border-pink-500 hover:bg-pink-500/20 text-pink-300 text-xs font-medium transition-all"
                aria-label="Instagram @nithinreddy3093"
              >
                <Instagram className="w-4 h-4 text-pink-400" />
                <span>@nithinreddy3093</span>
              </a>
              <a
                href="mailto:nithinofficial3093@gmail.com"
                className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-500/40 text-slate-300 hover:text-amber-400 flex items-center justify-center transition-colors"
                aria-label="Email StoryNest"
                title="Send Email"
              >
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Help FAQ Section (Recreated from Screenshot #6) */}
      <div className="border-t border-slate-800/80 pt-12">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <HelpCircle className="w-3.5 h-3.5" /> Frequently Asked Questions
          </div>
          <h2 className="font-serif-heading text-2xl font-bold text-slate-100">
            Looking for quick help?
          </h2>
        </div>

        <div className="max-w-3xl mx-auto space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = expandedFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-xl bg-[#0b111e] border border-slate-800 overflow-hidden transition-colors"
              >
                <button
                  id={`faq-button-${idx}`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${idx}`}
                  onClick={() => setExpandedFaq(isOpen ? null : idx)}
                  className="w-full p-4 text-left flex items-center justify-between gap-4 text-xs font-bold text-slate-200 hover:text-amber-300 transition-colors cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-amber-400' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      id={`faq-panel-${idx}`}
                      role="region"
                      aria-labelledby={`faq-button-${idx}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="px-4 pb-4 text-xs text-slate-300 leading-relaxed border-t border-slate-800/60 pt-3"
                    >
                      {faq.a}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
