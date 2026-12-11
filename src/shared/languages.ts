export interface LanguageOption {
  code: string;
  bcp47: string;
  name: string;
  nativeName: string;
  group: 'Indian & Regional' | 'International';
  rtl?: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  // Prioritized Indian & regional languages
  { code: 'en', bcp47: 'en-IN', name: 'English', nativeName: 'English', group: 'Indian & Regional' },
  { code: 'te', bcp47: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', group: 'Indian & Regional' },
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', group: 'Indian & Regional' },
  { code: 'ta', bcp47: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', group: 'Indian & Regional' },
  { code: 'kn', bcp47: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', group: 'Indian & Regional' },
  { code: 'ml', bcp47: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', group: 'Indian & Regional' },
  { code: 'bn', bcp47: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', group: 'Indian & Regional' },
  { code: 'mr', bcp47: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', group: 'Indian & Regional' },
  { code: 'gu', bcp47: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', group: 'Indian & Regional' },
  { code: 'pa', bcp47: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', group: 'Indian & Regional' },
  { code: 'ur', bcp47: 'ur-PK', name: 'Urdu', nativeName: 'اردو', group: 'Indian & Regional', rtl: true },
  // International languages
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', group: 'International' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', group: 'International' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', group: 'International' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', group: 'International' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어', group: 'International' },
  { code: 'zh', bcp47: 'zh-CN', name: 'Chinese', nativeName: '中文', group: 'International' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', group: 'International', rtl: true },
  { code: 'pt', bcp47: 'pt-PT', name: 'Portuguese', nativeName: 'Português', group: 'International' },
];

export const LANGUAGE_NAMES = new Set(SUPPORTED_LANGUAGES.map((l) => l.name));

export function getLanguageByName(name: string): LanguageOption | undefined {
  return SUPPORTED_LANGUAGES.find((l) => l.name.toLowerCase() === name.toLowerCase());
}

export const PHRASE_CATEGORIES = [
  'Greetings',
  'Restaurant & Food',
  'Hotel & Accommodation',
  'Taxi & Transportation',
  'Shopping',
  'Directions',
  'Emergency',
  'Medical Assistance',
  'Airport',
  'Train Station',
] as const;

export type PhraseCategory = (typeof PHRASE_CATEGORIES)[number];
