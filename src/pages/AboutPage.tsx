import { Lock } from '../components/icons.tsx';
import { Link } from 'react-router-dom';
import { PublicFooter } from '../components/PublicFooter.tsx';
import { PublicNavbar } from '../components/PublicNavbar.tsx';
import { ScenicImage } from '../components/ScenicImage.tsx';

const STORY_IMG = '/src/assets/images/story_travel_connection_1796040853289.jpg';

export function AboutPage() {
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

      </main>

      <PublicFooter />
    </div>
  );
}
