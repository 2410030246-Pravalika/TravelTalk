import { ArrowDown, ArrowRight, BookOpen, Camera, Languages, Mic } from '../components/icons.tsx';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PublicFooter } from '../components/PublicFooter.tsx';
import { PublicNavbar } from '../components/PublicNavbar.tsx';
import { ScenicImage } from '../components/ScenicImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { SUPPORTED_LANGUAGES } from '../shared/languages.ts';

const HERO_IMG = '/src/assets/images/hero_mountain_valley_1796040853214.jpg';
const STORY_IMG = '/src/assets/images/story_travel_connection_1796040853289.jpg';
const KERALA_IMG = '/src/assets/images/destination_kerala_hills_1796040853806.jpg';
const KYOTO_IMG = '/src/assets/images/destination_kyoto_street_1796040854304.jpg';

const TRAVEL_SITUATIONS = [
  {
    key: 'Hotel',
    title: 'Hotel & Check-in',
    summary: 'Confirm bookings, request late check-out, or ask for local directions at reception without awkward guesswork.',
    english: 'I have a reservation under my name. What time is check-out?',
    translation: 'నా పేరు మీద గది బుకింగ్ ఉంది. చెక్-అవుట్ సమయం ఎప్పుడు?',
    language: 'Telugu',
    pronunciation: 'Naa peru meeda gadi booking undi. Check-out samayam eppudu?',
  },
  {
    key: 'Restaurant',
    title: 'Restaurant & Dining',
    summary: 'Scan printed regional menus, clarify dietary needs or spice levels, and order regional dishes confidently.',
    english: 'Could I see the menu? Please make it less spicy.',
    translation: 'మెనూ చూడవచ్చా? దయచేసి కారం తక్కువగా వేయండి.',
    language: 'Telugu',
    pronunciation: 'Menu choodavacha? Dayachesi karam takkuvaga veyandi.',
  },
  {
    key: 'Shopping',
    title: 'Markets & Shopping',
    summary: 'Ask prices clearly in local shops, confirm payment options, and verify sizes or materials in seconds.',
    english: 'How much does this cost? Do you accept digital payments?',
    translation: 'इसकी कीमत कितनी है? क्या आप डिजिटल भुगतान स्वीकार करते हैं?',
    language: 'Hindi',
    pronunciation: 'Iski keemat kitni hai? Kya aap digital bhugtan sweekar karte hain?',
  },
  {
    key: 'Transportation',
    title: 'Taxi & Transit',
    summary: 'Share exact drop-off addresses, verify train platforms, and agree on fares before you set off.',
    english: 'Please take me to this address. Which platform does the train arrive on?',
    translation: 'தயவுசெய்து என்னை இந்த முகவரிக்கு அழைத்துச் செல்லுங்கள்.',
    language: 'Tamil',
    pronunciation: 'Dayavuseydhu ennai indha mugavarikku azhaiththu sellungal.',
  },
  {
    key: 'Emergency',
    title: 'Emergency & Health',
    summary: 'Reach pharmacies, clinics, and local authorities immediately when clear communication matters most.',
    english: 'Where is the nearest hospital? I need a pharmacy.',
    translation: '一番近い病院はどこですか？薬局に行きたいです。',
    language: 'Japanese',
    pronunciation: 'Ichiban chikai byouin wa doko desu ka? Yakkyoku ni ikitai desu.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [activeSituation, setActiveSituation] = useState(TRAVEL_SITUATIONS[0]);

  const indianLanguages = SUPPORTED_LANGUAGES.filter((l) => l.group === 'Indian & Regional');
  const internationalLanguages = SUPPORTED_LANGUAGES.filter((l) => l.group === 'International');

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#102D27]">
      <PublicNavbar />

      {/* Full-Screen Scenic Hero */}
      <section className="relative min-h-[94vh] flex flex-col justify-between overflow-hidden">
        <div className="absolute inset-0">
          <ScenicImage
            src={HERO_IMG}
            alt="Sunlit green mountain valley with wildflowers and misty peaks at golden hour"
            className="h-full w-full object-cover object-center"
            fallbackLabel="Scenic alpine valley"
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#F7F5EF]/55 via-[#F7F5EF]/25 to-[#102D27]/65"
            aria-hidden="true"
          />
        </div>

        <div className="relative z-10 flex-1 flex items-center justify-center px-6 pt-28 pb-16">
          <div className="landing-hero-intro mx-auto max-w-3xl text-center">
            <span className="inline-block rounded-full bg-white/88 backdrop-blur-sm px-4 py-1.5 text-xs font-medium tracking-wide text-[#173F35] shadow-sm border border-[#173F35]/10">
              Your travel language companion
            </span>

            <h1
              className="mt-6 text-4xl sm:text-6xl font-semibold tracking-tight text-[#102D27] leading-[1.08]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Travel further.
              <br />
              Connect deeper.
            </h1>

            <p className="mt-5 mx-auto max-w-xl text-base sm:text-lg text-white leading-relaxed font-medium">
              Language shouldn&apos;t stand between you and the world. Speak, understand, and
              explore with confidence wherever your journey takes you.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                to={user ? '/translator' : '/signup'}
                className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#102D27] shadow-[0_8px_24px_rgba(16,45,39,0.16)] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
              >
                <span>Start Translating</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-full bg-[#102D27]/80 backdrop-blur-sm px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#102D27] whitespace-nowrap"
              >
                <span>Explore TravelTalk</span>
              </a>
            </div>
          </div>
        </div>

        <div className="relative z-10 pb-8 flex justify-center">
          <a
            href="#no-borders"
            className="inline-flex items-center gap-2 rounded-full bg-[#102D27]/60 backdrop-blur-md px-4 py-2 text-xs font-medium tracking-wide text-white/95 hover:bg-[#102D27]/80 transition-colors"
          >
            <span>Scroll</span>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Section 1: Language has no borders */}
      <section id="no-borders" className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wider text-[#D88966]">
              01 · Why TravelTalk exists
            </p>
            <h2
              className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#102D27] leading-tight"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Language has no borders. Neither should your curiosity.
            </h2>
            <p className="mt-5 text-base text-[#102D27]/80 leading-relaxed">
              The best moments of any trip happen off the main road—at a hillside tea stall, a
              neighborhood train counter, or a family-run kitchen where menus aren&apos;t printed in
              your native script.
            </p>
            <p className="mt-4 text-base text-[#777B78] leading-relaxed">
              TravelTalk brings text translation, natural two-way voice conversation, camera sign
              scanning, and regional phrasebooks into one calm workspace—built specifically for
              travelers across India and around the world.
            </p>

            <div className="mt-8 pt-6 border-t border-[#173F35]/12 grid grid-cols-3 gap-6">
              <div>
                <p className="text-2xl font-semibold text-[#173F35] tabular-nums">19</p>
                <p className="mt-1 text-xs text-[#777B78]">Indian & global languages</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-[#173F35] tabular-nums">10</p>
                <p className="mt-1 text-xs text-[#777B78]">Curated travel situations</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-[#173F35] tabular-nums">4</p>
                <p className="mt-1 text-xs text-[#777B78]">Seamless communication modes</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-3xl overflow-hidden border border-[#173F35]/10 shadow-sm">
              <ScenicImage
                src={STORY_IMG}
                alt="Traveler conversing warmly with a local teahouse host overlooking lush green hills"
                className="h-full w-full object-cover"
                fallbackLabel="Warm local conversation"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: How TravelTalk works */}
      <section
        id="how-it-works"
        className="bg-white/80 border-y border-[#173F35]/10 py-20 sm:py-28"
      >
        <div id="features" className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#D88966]">
              02 · How TravelTalk works
            </p>
            <h2
              className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Four quiet tools for every moment on the road.
            </h2>
          </div>

          <div className="mt-12 grid md:grid-cols-12 gap-6">
            {/* Feature 1: Translate */}
            <div className="md:col-span-7 rounded-3xl bg-[#F7F5EF] border border-[#173F35]/10 p-8 flex flex-col justify-between">
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE8DF] text-[#173F35]">
                  <Languages className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-[#102D27]">
                  01. Translate text with pronunciation guides
                </h3>
                <p className="mt-2.5 text-sm sm:text-base text-[#777B78] leading-relaxed max-w-lg">
                  Translate between Telugu, Hindi, Tamil, Kannada, Malayalam, French, Japanese, and
                  more—complete with Romanized transliteration and audio playback so you can say it
                  yourself.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-[#173F35]/10 flex items-center justify-between text-sm">
                <span className="text-[#173F35] font-medium">Instant script & phonetic support</span>
                <Link
                  to="/translator"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#102D27] hover:text-[#D88966] transition-colors"
                >
                  <span>Open translator</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Destination Visual 1 */}
            <div className="md:col-span-5 rounded-3xl overflow-hidden border border-[#173F35]/10 min-h-[260px]">
              <ScenicImage
                src={KERALA_IMG}
                alt="Misty emerald tea plantations in the hills of South India"
                className="h-full w-full object-cover"
                fallbackLabel="Munnar, India"
              />
            </div>

            {/* Destination Visual 2 */}
            <div className="md:col-span-5 rounded-3xl overflow-hidden border border-[#173F35]/10 min-h-[260px]">
              <ScenicImage
                src={KYOTO_IMG}
                alt="Quiet stone street with glowing lanterns and storefront banners at dusk"
                className="h-full w-full object-cover"
                fallbackLabel="Kyoto evening street"
              />
            </div>

            {/* Features 2, 3, 4 stacked cleanly */}
            <div className="md:col-span-7 grid sm:grid-cols-3 gap-6">
              <div className="rounded-3xl bg-[#F7F5EF] border border-[#173F35]/10 p-6 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE8DF] text-[#173F35]">
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#102D27]">02. Speak</h3>
                  <p className="mt-2 text-sm text-[#777B78] leading-relaxed">
                    Two-sided voice turns so you and a local host can speak naturally in your own
                    languages.
                  </p>
                </div>
                <Link
                  to="/voice"
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
                >
                  <span>Try voice mode</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="rounded-3xl bg-[#F7F5EF] border border-[#173F35]/10 p-6 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE8DF] text-[#173F35]">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#102D27]">03. Scan</h3>
                  <p className="mt-2 text-sm text-[#777B78] leading-relaxed">
                    Capture menus, street boards, and station notices to extract and translate every
                    line.
                  </p>
                </div>
                <Link
                  to="/scan"
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
                >
                  <span>Scan a sign</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="rounded-3xl bg-[#F7F5EF] border border-[#173F35]/10 p-6 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE8DF] text-[#173F35]">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#102D27]">04. Explore</h3>
                  <p className="mt-2 text-sm text-[#777B78] leading-relaxed">
                    Browse practical phrases across 10 travel categories and save your favorites.
                  </p>
                </div>
                <Link
                  to="/phrases"
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
                >
                  <span>Browse phrases</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Travel situations */}
      <section className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#D88966]">
              03 · Real travel situations
            </p>
            <h2
              className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Built for the moments that actually happen.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Travel situations"
            className="flex flex-wrap gap-1.5 bg-[#DCE8DF]/55 p-1.5 rounded-2xl"
          >
            {TRAVEL_SITUATIONS.map((item) => {
              const active = activeSituation.key === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSituation(item)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#102D27] text-white shadow-sm'
                      : 'text-[#102D27]/75 hover:text-[#102D27]'
                  }`}
                >
                  {item.key}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-10 rounded-3xl bg-white border border-[#173F35]/10 p-8 sm:p-10 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-5">
            <h3
              className="text-2xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeSituation.title}
            </h3>
            <p className="mt-3 text-sm sm:text-base text-[#777B78] leading-relaxed">
              {activeSituation.summary}
            </p>
            <Link
              to={user ? '/phrases' : '/signup'}
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#173F35] hover:text-[#D88966] transition-colors"
            >
              <span>Explore full {activeSituation.key.toLowerCase()} phrasebook</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="md:col-span-7 rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-[#777B78]">
              <span>English</span>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-[#173F35]">{activeSituation.language}</span>
            </div>
            <p className="text-base text-[#102D27] font-medium">
              &ldquo;{activeSituation.english}&rdquo;
            </p>
            <div className="pt-4 border-t border-[#173F35]/10">
              <p className="text-xl sm:text-2xl font-medium text-[#173F35] leading-snug">
                {activeSituation.translation}
              </p>
              <p className="mt-2 text-xs text-[#777B78]">
                Pronunciation: {activeSituation.pronunciation}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Supported Languages */}
      <section className="bg-white/75 border-t border-[#173F35]/10 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#D88966]">
              04 · Supported languages
            </p>
            <h2
              className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Regional depth across India, plus key global destinations.
            </h2>
          </div>

          <div className="mt-12 grid md:grid-cols-2 gap-10">
            <div>
              <h3 className="text-sm font-semibold text-[#173F35] pb-3 border-b border-[#173F35]/12">
                Indian & Regional Languages
              </h3>
              <dl className="mt-4 divide-y divide-[#173F35]/8">
                {indianLanguages.map((lang) => (
                  <div
                    key={lang.code}
                    className="py-3 flex items-center justify-between text-sm"
                  >
                    <dt className="font-medium text-[#102D27]">{lang.name}</dt>
                    <dd className="text-[#777B78]">{lang.nativeName}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#173F35] pb-3 border-b border-[#173F35]/12">
                International Languages
              </h3>
              <dl className="mt-4 divide-y divide-[#173F35]/8">
                {internationalLanguages.map((lang) => (
                  <div
                    key={lang.code}
                    className="py-3 flex items-center justify-between text-sm"
                  >
                    <dt className="font-medium text-[#102D27]">{lang.name}</dt>
                    <dd className="text-[#777B78]">{lang.nativeName}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: CTA Banner */}
      <section className="bg-[#173F35] text-[#F7F5EF] py-20 sm:py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2
            className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Make every conversation part of your journey.
          </h2>
          <p className="mt-4 mx-auto max-w-xl text-base text-[#DCE8DF]/85 leading-relaxed">
            Create your free TravelTalk account to save phrases, keep your translation history, and
            carry a personal language companion everywhere.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={user ? '/dashboard' : '/signup'}
              className="inline-flex items-center gap-2 rounded-full bg-[#F7F5EF] px-7 py-3.5 text-sm font-semibold text-[#102D27] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
            >
              <span>{user ? 'Open Workspace' : 'Create Free Account'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 rounded-full border border-[#DCE8DF]/30 px-6 py-3.5 text-sm font-medium text-[#F7F5EF] hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <span>Learn about TravelTalk</span>
            </Link>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
