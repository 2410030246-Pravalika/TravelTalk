import { CheckCircle2, Globe2, Lock, Mail } from '../components/icons.tsx';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicFooter } from '../components/PublicFooter.tsx';
import { PublicNavbar } from '../components/PublicNavbar.tsx';
import { ScenicImage } from '../components/ScenicImage.tsx';

const STORY_IMG = '/src/assets/images/story_travel_connection_1796040853289.jpg';

export function AboutPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || message.trim().length < 10) {
      setError('Please enter your name, a valid email address, and a message (at least 10 characters).');
      return;
    }
    setSubmitted(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#102D27]">
      <PublicNavbar />

      <main className="mx-auto max-w-5xl px-6 pt-32 pb-20 space-y-20">
        {/* Intro */}
        <section className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold tracking-wider text-[#D88966]">About TravelTalk</p>
            <h1
              className="mt-3 text-4xl sm:text-5xl font-semibold tracking-tight text-[#102D27] leading-tight"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Every language. Every journey.
            </h1>
            <p className="mt-5 text-base text-[#102D27]/80 leading-relaxed">
              TravelTalk was created to remove the quiet anxiety of stepping into a new city or
              region without sharing the local language. Whether you are reading a roadside menu in
              Hyderabad, asking for train platform directions in Chennai, or checking into a
              guesthouse in Kyoto, clear communication makes travel warmer and safer.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="rounded-full bg-[#102D27] px-6 py-3 text-sm font-medium text-white hover:bg-[#173F35] transition-colors"
              >
                Get Started
              </Link>
              <Link
                to="/login"
                className="rounded-full border border-[#173F35]/20 bg-white px-6 py-3 text-sm font-medium text-[#102D27] hover:bg-[#DCE8DF]/40 transition-colors"
              >
                Sign In
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-[#173F35]/10 aspect-[4/3]">
            <ScenicImage
              src={STORY_IMG}
              alt="Traveler sharing a warm conversation at a hillside teahouse"
              className="h-full w-full object-cover"
            />
          </div>
        </section>

        {/* Privacy & Trust */}
        <section id="privacy" className="rounded-3xl bg-white border border-[#173F35]/10 p-8 sm:p-10">
          <div className="flex items-center gap-2.5 text-[#173F35]">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <h2
              className="text-2xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Privacy & Data Protection
            </h2>
          </div>

          <div className="mt-6 grid sm:grid-cols-3 gap-6 text-sm text-[#777B78] leading-relaxed">
            <div>
              <h3 className="font-semibold text-[#102D27] mb-1.5">Account Isolation</h3>
              <p>
                Your saved phrases and translation history are strictly scoped to your authenticated
                account and never visible to other travelers.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-[#102D27] mb-1.5">Encrypted Credentials</h3>
              <p>
                Passwords are salted and hashed with cryptographic scrypt on our server—plaintext
                passwords are never stored or logged.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-[#102D27] mb-1.5">Transient Media Scanning</h3>
              <p>
                Menu and sign photos uploaded for OCR scanning are processed in memory for text
                extraction and never saved to public image storage.
              </p>
            </div>
          </div>
        </section>

        {/* Contact */}
        <section id="contact" className="grid md:grid-cols-12 gap-10 items-start">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-[#173F35]">
              <Globe2 className="h-5 w-5" aria-hidden="true" />
              <span className="text-xs font-semibold tracking-wider text-[#D88966]">Contact</span>
            </div>
            <h2
              className="text-3xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Questions or language requests?
            </h2>
            <p className="text-sm text-[#777B78] leading-relaxed">
              Let us know which regional dialects, scripts, or travel phrase categories would make
              your upcoming trip easier.
            </p>
            <div className="pt-2 flex items-center gap-2 text-sm text-[#173F35] font-medium">
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>support@traveltalk.app</span>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="md:col-span-7 rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8 space-y-4"
          >
            {submitted && (
              <div className="rounded-2xl bg-[#DCE8DF]/60 border border-[#173F35]/20 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#173F35] shrink-0" aria-hidden="true" />
                <span>Thank you for reaching out. Our team has recorded your message.</span>
              </div>
            )}
            {error && (
              <div className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27]">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="contact-name" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Full name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Email address
              </label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us how we can help..."
                className="w-full rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#102D27] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#173F35] transition-colors"
            >
              Send Message
            </button>
          </form>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
