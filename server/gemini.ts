import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getLanguageByName } from '../src/shared/languages.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  return (
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('INTERNAL') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('TIMED OUT') ||
    msg.includes('FETCH FAILED')
  );
}

function safeParseJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label = 'Model request'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        const delayMs = 450 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export interface TranslationOutput {
  translatedText: string;
  detectedLanguage: string;
  transliteration: string;
  culturalTip: string;
}

function formatGeminiErrorMessage(err: unknown, fallbackMessage: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'The translation service is briefly busy. Please try again in a moment.';
  }
  if (raw.includes('timed out')) {
    return 'The translation request took too long. Please try again.';
  }
  return raw && !raw.trim().startsWith('{') ? raw : fallbackMessage;
}

const LATIN_TARGET_LANGS = new Set(['English', 'French', 'Spanish', 'German', 'Portuguese']);

export async function translateTextWithGemini(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
  context?: string;
}): Promise<TranslationOutput> {
  const ai = getGeminiClient();
  const { text, sourceLang, targetLang, context } = params;
  const targetIsLatin = LATIN_TARGET_LANGS.has(targetLang);

  const sourcePrompt =
    sourceLang === 'Auto-detect'
      ? 'Automatically detect the language(s) of the input text (including mixed-language or Romanized phrases).'
      : `The expected source language is ${sourceLang} (note: the traveler may have mixed in another language or typed phonetic/Romanized regional words; interpret every word faithfully).`;

  const translitRule = targetIsLatin
    ? `Because the target language (${targetLang}) uses the Latin alphabet, transliteration MUST be an empty string "". Never output source-text transliteration.`
    : `Provide a clean Romanized pronunciation guide ONLY for the ${targetLang} translation in transliteration (never transliterate the input).`;

  const runModel = (modelName: string, useLowThinking: boolean) =>
    ai.models.generateContent({
      model: modelName,
      contents: `Translate the entire input below completely and naturally into ${targetLang}.\n${sourcePrompt}${
        context ? `\nContext: ${context}.` : ''
      }\n${translitRule}\n\nInput text:\n${text}`,
      config: {
        systemInstruction:
          'You are TravelTalk, an accurate, natural multilingual travel translator. Follow these strict rules:\n' +
          '1. Translate EVERY sentence, clause, and greeting into the target language. Never omit or drop sentences even in bilingual or mixed-language inputs (for example, if one sentence is English and the next is Telugu/Hindi/Japanese, translate all of them into the target language).\n' +
          '2. If the input contains code-switching (e.g., Hinglish, Tenglish, Tanglish) or phonetic/Romanized words (such as "restorrent ki dari ela"), understand the natural intended meaning and produce fluent, polite, idiomatic phrasing that a native speaker actually uses—avoid stiff word-for-word literal translations.\n' +
          '3. Never leave source-language non-proper-noun words untranslated when translating into the target language.\n' +
          '4. Keep `transliteration` strictly for the TARGET translation when the target uses a non-Latin script, and empty string "" when the target uses Latin script.',
        responseMimeType: 'application/json',
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: {
              type: Type.STRING,
              description: 'Complete, natural, idiomatic translation of every part of the input in the target language.',
            },
            detectedLanguage: {
              type: Type.STRING,
              description: 'Detected source language(s) in English (e.g., "Telugu", "English", or "English & Telugu").',
            },
            transliteration: {
              type: Type.STRING,
              description: 'Romanized pronunciation guide ONLY for the translatedText if target uses a non-Latin script; otherwise empty string "".',
            },
            culturalTip: {
              type: Type.STRING,
              description: 'One brief practical travel etiquette tip when genuinely helpful, or empty string.',
            },
          },
          required: ['translatedText', 'detectedLanguage', 'transliteration', 'culturalTip'],
        },
      },
    });

  let response;
  try {
    try {
      response = await withRetry(
        () => withTimeout(runModel('gemini-4-hydrogen', false), 15000, 'Primary translation'),
        2
      );
    } catch {
      response = await withRetry(
        () => withTimeout(runModel('gemini-3.1-flash-lite', false), 18000, 'Fallback translation'),
        3
      );
    }
  } catch (err) {
    throw new Error(formatGeminiErrorMessage(err, 'Translation failed. Please try again.'));
  }

  let parsed = safeParseJson<Partial<TranslationOutput>>(response.text, {});
  if (!parsed.translatedText || !parsed.translatedText.trim()) {
    const fallbackResp = await withRetry(
      () => withTimeout(runModel('gemini-3.1-flash-lite', false), 20000, 'Fallback translation'),
      2
    );
    parsed = safeParseJson<Partial<TranslationOutput>>(fallbackResp.text, {});
  }

  const translatedText = typeof parsed.translatedText === 'string' ? parsed.translatedText.trim() : '';
  if (!translatedText) {
    throw new Error('Translation service returned an empty result. Please try again.');
  }

  const detectedLanguage =
    typeof parsed.detectedLanguage === 'string' && parsed.detectedLanguage.trim()
      ? parsed.detectedLanguage.trim()
      : sourceLang === 'Auto-detect'
      ? 'Detected'
      : sourceLang;

  const transliteration = targetIsLatin
    ? ''
    : typeof parsed.transliteration === 'string'
    ? parsed.transliteration.trim()
    : '';

  const culturalTip =
    typeof parsed.culturalTip === 'string' ? parsed.culturalTip.trim() : '';

  return {
    translatedText,
    detectedLanguage,
    transliteration,
    culturalTip,
  };
}

export interface OcrScanOutput {
  extractedText: string;
  detectedLanguage: string;
  translatedText: string;
  items: Array<{
    original: string;
    translated: string;
    note: string;
  }>;
}

export async function scanAndTranslateImageWithGemini(params: {
  base64Data: string;
  mimeType: string;
  sourceLang: string;
  targetLang: string;
}): Promise<OcrScanOutput> {
  const ai = getGeminiClient();
  const { base64Data, sourceLang, targetLang } = params;
  const rawMime = (params.mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  const sourceDirective =
    sourceLang === 'Auto-detect'
      ? 'Auto-detect the language printed in the image.'
      : `The text in the image is primarily in ${sourceLang}.`;

  const runModel = (modelName: string, useLowThinking: boolean) =>
    ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Read all visible printed or handwritten text from this travel image (menu, signboard, notice, ticket, document, or label). ${sourceDirective} Then translate the meaningful content cleanly and accurately into natural ${targetLang}. If the image is bilingual (for example, showing both a local language and ${targetLang}), produce a clean, non-redundant ${targetLang} translation and preserve each distinct line in items. If no readable text is present in the image, state that clearly in extractedText and translatedText, and leave items empty.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are an OCR and travel sign/menu translation engine. Extract the real text visible in the image faithfully without inventing words, and provide clear, natural, non-redundant line-by-line translations for menus, bilingual signs, and notices.',
        responseMimeType: 'application/json',
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: {
              type: Type.STRING,
              description: 'Full extracted text exactly as seen in the image.',
            },
            detectedLanguage: {
              type: Type.STRING,
              description: 'Detected source language of the text in the image.',
            },
            translatedText: {
              type: Type.STRING,
              description: 'Full translation in the target language.',
            },
            items: {
              type: Type.ARRAY,
              description: 'Individual sign lines or menu items extracted and translated.',
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  translated: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['original', 'translated', 'note'],
              },
            },
          },
          required: ['extractedText', 'detectedLanguage', 'translatedText', 'items'],
        },
      },
    });

  let response;
  try {
    response = await withTimeout(runModel('gemini-4-hydrogen', true), 18000, 'Primary OCR scan');
  } catch {
    response = await withRetry(
      () => withTimeout(runModel('gemini-3.1-flash-lite', false), 18000, 'Fallback OCR scan'),
      2
    );
  }

  const parsed = safeParseJson<Partial<OcrScanOutput>>(response.text, {});
  const extractedText = typeof parsed.extractedText === 'string' ? parsed.extractedText.trim() : '';
  const detectedLanguage =
    typeof parsed.detectedLanguage === 'string' && parsed.detectedLanguage.trim()
      ? parsed.detectedLanguage.trim()
      : sourceLang === 'Auto-detect'
      ? 'Unknown'
      : sourceLang;
  const items = Array.isArray(parsed.items)
    ? parsed.items
        .filter((it) => it && (typeof it.original === 'string' || typeof it.translated === 'string'))
        .map((it) => ({
          original: typeof it.original === 'string' ? it.original : '',
          translated: typeof it.translated === 'string' ? it.translated : '',
          note: typeof it.note === 'string' ? it.note : '',
        }))
    : [];
  let translatedText = typeof parsed.translatedText === 'string' ? parsed.translatedText.trim() : '';
  if (!translatedText && items.length > 0) {
    translatedText = items
      .map((it) => it.translated)
      .filter(Boolean)
      .join('\n');
  }
  if (!extractedText && !translatedText) {
    throw new Error('Could not extract readable text from this image. Please try a clearer photo.');
  }

  return {
    extractedText,
    detectedLanguage,
    translatedText: translatedText || extractedText,
    items,
  };
}

export async function translatePhraseBatchWithGemini(params: {
  phrases: string[];
  targetLang: string;
}): Promise<Array<{ original: string; translation: string; pronunciation: string }>> {
  const ai = getGeminiClient();

  const runModel = (modelName: string, useLowThinking: boolean) =>
    ai.models.generateContent({
      model: modelName,
      contents: `Translate these English travel phrases into natural, polite ${params.targetLang}. Provide a Romanized pronunciation guide for non-Latin scripts.\n\nPhrases:\n${params.phrases
        .map((p, i) => `${i + 1}. ${p}`)
        .join('\n')}`,
      config: {
        responseMimeType: 'application/json',
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              original: { type: Type.STRING },
              translation: { type: Type.STRING },
              pronunciation: { type: Type.STRING },
            },
            required: ['original', 'translation', 'pronunciation'],
          },
        },
      },
    });

  let response;
  try {
    response = await withRetry(() => runModel('gemini-4-hydrogen', true), 2);
  } catch (err) {
    if (isTransientError(err)) {
      response = await withRetry(() => runModel('gemini-3.1-flash-lite', false), 2);
    } else {
      throw err;
    }
  }

  const raw = (response.text ?? '[]').trim();
  return JSON.parse(raw) as Array<{ original: string; translation: string; pronunciation: string }>;
}

function getGeminiBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function transcribeAudioWithGemini(params: {
  base64Audio: string;
  mimeType: string;
  languageHint?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const betaAi = getGeminiBetaClient();
  const hint = params.languageHint ? ` The speaker is likely speaking ${params.languageHint}.` : '';

  const runModel = (client: GoogleGenAI, modelName: string) =>
    client.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.base64Audio,
            },
          },
          {
            text: `Transcribe the spoken words accurately in the original language script.${hint} Return only the spoken transcription text with no commentary.`,
          },
        ],
      },
    });

  let response;
  try {
    response = await withRetry(() => runModel(betaAi, 'gemini-3.5-transcribe'), 2);
  } catch {
    response = await withRetry(() => runModel(ai, 'gemini-4-hydrogen'), 2);
  }

  return (response.text ?? '').trim();
}

function splitTextForTts(text: string, maxLen = 175): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let splitIdx = -1;
    const slice = remaining.slice(0, maxLen);
    for (const sep of ['। ', '。', '. ', '! ', '? ', ', ', '、', ' ']) {
      const idx = slice.lastIndexOf(sep);
      if (idx > Math.floor(maxLen * 0.4)) {
        splitIdx = idx + sep.length;
        break;
      }
    }
    if (splitIdx <= 0) splitIdx = maxLen;
    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function synthesizeWithFallbackTts(
  text: string,
  language: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const langObj = getLanguageByName(language);
  const rawCode = (langObj?.code || 'en').toLowerCase();
  const tl = rawCode === 'zh' ? 'zh-CN' : rawCode;
  const chunks = splitTextForTts(text, 175);

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
      tl
    )}&q=${encodeURIComponent(chunk)}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      throw new Error(`Fallback TTS failed with HTTP ${resp.status}`);
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > 0) {
      buffers.push(buf);
    }
  }

  if (buffers.length === 0) {
    throw new Error('Speech synthesis did not return audio data.');
  }

  return {
    audioBase64: Buffer.concat(buffers).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

export async function synthesizeSpeechWithGemini(params: {
  text: string;
  language: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const betaAi = getGeminiBetaClient();

  const runTtsModel = (modelName: string) =>
    withTimeout(
      betaAi.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [{ text: params.text }],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }),
      12000,
      'TTS synthesis'
    );

  for (const modelName of ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']) {
    try {
      const response = await runTtsModel(modelName);
      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (base64Audio) {
        return {
          audioBase64: base64Audio,
          mimeType: inlineData?.mimeType || 'audio/wav',
        };
      }
    } catch {
      // Fall through to next TTS model or multilingual audio fallback
    }
  }

  return synthesizeWithFallbackTts(params.text, params.language);
}
