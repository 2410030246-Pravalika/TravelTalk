import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  authenticateSession,
  clearSessionCookie,
  createSession,
  hashPassword,
  hashToken,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import db from './server/db.ts';
import {
  scanAndTranslateImageWithGemini,
  synthesizeSpeechWithGemini,
  transcribeAudioWithGemini,
  translatePhraseBatchWithGemini,
  translateTextWithGemini,
} from './server/gemini.ts';
import { BASE_PHRASES, seedTravelPhrases } from './server/seedPhrases.ts';
import { LANGUAGE_NAMES, PHRASE_CATEGORIES } from './src/shared/languages.ts';
import crypto from 'crypto';

seedTravelPhrases();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/bmp',
  'image/gif',
]);

const ALLOWED_IMAGE_EXTS = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
]);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype.split(';')[0].trim().toLowerCase();
    const hasImageExt = ALLOWED_IMAGE_EXTS.test(file.originalname || '');
    if (
      ALLOWED_IMAGE_MIMES.has(mime) ||
      ((mime === 'application/octet-stream' || mime === '') && hasImageExt)
    ) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Please upload JPG, PNG, WebP, HEIC, or AVIF.'));
    }
  },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const baseMime = file.mimetype.split(';')[0].toLowerCase();
    if (ALLOWED_AUDIO_MIMES.has(baseMime)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format.'));
    }
  },
});

function detectNormalizedImageMime(buf: Buffer, rawMimeType: string): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buf.subarray(0, 3).toString('ascii') === 'GIF') {
    return 'image/gif';
  }
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp';
  }
  const mime = rawMimeType.split(';')[0].trim().toLowerCase();
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (brand.startsWith('hei') || brand.startsWith('hev') || brand === 'mif1') {
      return mime === 'image/heif' ? 'image/heif' : 'image/heic';
    }
  }
  if (mime === 'image/heic' || mime === 'image/heif' || mime === 'image/avif') {
    return mime;
  }
  return null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ======================== AUTHENTICATION ========================

app.post('/api/auth/signup', (req, res) => {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const acceptedTerms = Boolean(req.body.acceptedTerms);

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }
    if (!acceptedTerms) {
      res.status(400).json({ error: 'Please accept the Terms of Service and Privacy Policy.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, preferred_source_lang, preferred_target_lang, created_at)
         VALUES (?, ?, ?, 'English', 'Telugu', ?)`
      )
      .run(fullName, email, passwordHash, createdAt);

    const userId = Number(result.lastInsertRowid);
    const { token, expiresAt } = createSession(userId, true);
    setSessionCookie(res, token, expiresAt, true);

    res.status(201).json({
      token,
      user: {
        id: userId,
        fullName,
        email,
        preferredSourceLang: 'English',
        preferredTargetLang: 'Telugu',
        voiceRate: 1.0,
        voiceAutoPlay: true,
        createdAt,
      },
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body.rememberMe);

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please provide both email and password.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT id, full_name, email, password_hash, preferred_source_lang,
                preferred_target_lang, voice_rate, voice_auto_play, created_at
         FROM users WHERE email = ?`
      )
      .get(email) as
      | {
          id: number;
          full_name: string;
          email: string;
          password_hash: string;
          preferred_source_lang: string;
          preferred_target_lang: string;
          voice_rate: number;
          voice_auto_play: number;
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { token, expiresAt } = createSession(row.id, rememberMe);
    setSessionCookie(res, token, expiresAt, rememberMe);

    res.json({
      token,
      user: {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        preferredSourceLang: row.preferred_source_lang,
        preferredTargetLang: row.preferred_target_lang,
        voiceRate: row.voice_rate,
        voiceAutoPlay: Boolean(row.voice_auto_play),
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

app.post('/api/auth/logout', authenticateSession, (req: AuthenticatedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  clearSessionCookie(res);
  res.json({ success: true });
});

app.delete('/api/auth/account', authenticateSession, (req: AuthenticatedRequest, res) => {
  try {
    const currentPassword =
      typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    if (!currentPassword) {
      res.status(400).json({ error: 'Please enter your current password.' });
      return;
    }

    const userId = req.user!.id;
    const account = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;
    if (!account || !verifyPassword(currentPassword, account.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    const deleteAccount = db.transaction((id: number) => {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM translation_history WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM saved_translations WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    });
    deleteAccount(userId);

    clearSessionCookie(res);
    res.json({ message: 'Your account has been permanently deleted.' });
  } catch (err) {
    console.error('Account deletion error:', err);
    res.status(500).json({ error: 'Unable to delete your account right now. Please try again.' });
  }
});

app.get('/api/auth/me', authenticateSession, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/forgot-password', (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as
      | { id: number }
      | undefined;

    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const createdAt = new Date().toISOString();

      db.prepare(
        `INSERT INTO password_resets (user_id, token_hash, expires_at, used, created_at)
         VALUES (?, ?, ?, 0, ?)`
      ).run(user.id, tokenHash, expiresAt, createdAt);
    }

    res.json({
      message:
        'If an account is registered with that email address, password reset instructions have been issued.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Unable to process reset request right now.' });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  try {
    const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!token) {
      res.status(400).json({ error: 'A valid reset token is required.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const tokenHash = hashToken(token);
    const resetRow = db
      .prepare('SELECT id, user_id, expires_at, used FROM password_resets WHERE token_hash = ?')
      .get(tokenHash) as
      | { id: number; user_id: number; expires_at: string; used: number }
      | undefined;

    if (!resetRow || resetRow.used === 1 || new Date(resetRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    const tx = db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, resetRow.user_id);
      db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(resetRow.user_id);
    });
    tx();

    res.json({ message: 'Your password has been updated. Please sign in with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Unable to reset password right now.' });
  }
});

// ======================== PROFILE & DASHBOARD ========================

app.get('/api/profile', authenticateSession, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/profile', authenticateSession, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;
    const fullName =
      typeof req.body.fullName === 'string' ? req.body.fullName.trim() : req.user!.fullName;
    const preferredSourceLang =
      typeof req.body.preferredSourceLang === 'string'
        ? req.body.preferredSourceLang
        : req.user!.preferredSourceLang;
    const preferredTargetLang =
      typeof req.body.preferredTargetLang === 'string'
        ? req.body.preferredTargetLang
        : req.user!.preferredTargetLang;
    const voiceRateRaw = Number(req.body.voiceRate ?? req.user!.voiceRate);
    const voiceRate = Number.isFinite(voiceRateRaw)
      ? Math.min(1.5, Math.max(0.6, voiceRateRaw))
      : req.user!.voiceRate;
    const voiceAutoPlay =
      typeof req.body.voiceAutoPlay === 'boolean'
        ? req.body.voiceAutoPlay
        : req.user!.voiceAutoPlay;

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    if (!LANGUAGE_NAMES.has(preferredSourceLang) || !LANGUAGE_NAMES.has(preferredTargetLang)) {
      res.status(400).json({ error: 'Please select valid supported languages.' });
      return;
    }

    db.prepare(
      `UPDATE users
       SET full_name = ?, preferred_source_lang = ?, preferred_target_lang = ?,
           voice_rate = ?, voice_auto_play = ?
       WHERE id = ?`
    ).run(
      fullName,
      preferredSourceLang,
      preferredTargetLang,
      voiceRate,
      voiceAutoPlay ? 1 : 0,
      userId
    );

    res.json({
      user: {
        ...req.user!,
        fullName,
        preferredSourceLang,
        preferredTargetLang,
        voiceRate,
        voiceAutoPlay,
      },
    });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Unable to update profile settings.' });
  }
});

app.post('/api/profile/password', authenticateSession, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;
    const currentPassword =
      typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      res.status(400).json({
        error: 'New password must be at least 8 characters and include letters and numbers.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New passwords do not match.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);
    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

app.get('/api/dashboard/summary', authenticateSession, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const recentTranslations = db
    .prepare(
      `SELECT id, original_text AS originalText, translated_text AS translatedText,
              source_lang AS sourceLang, target_lang AS targetLang,
              transliteration, mode, created_at AS createdAt
       FROM translation_history
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 5`
    )
    .all(userId);

  const savedPreview = db
    .prepare(
      `SELECT id, original_text AS originalText, translated_text AS translatedText,
              source_lang AS sourceLang, target_lang AS targetLang,
              transliteration, category, created_at AS createdAt
       FROM saved_translations
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 4`
    )
    .all(userId);

  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM translation_history WHERE user_id = ?) AS historyCount,
        (SELECT COUNT(*) FROM saved_translations WHERE user_id = ?) AS savedCount`
    )
    .get(userId, userId) as { historyCount: number; savedCount: number };

  res.json({
    recentTranslations,
    savedPreview,
    historyCount: counts.historyCount,
    savedCount: counts.savedCount,
  });
});

// ======================== TRANSLATION & VOICE & OCR ========================

app.post('/api/translate', authenticateSession, async (req: AuthenticatedRequest, res) => {
  try {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    const sourceLang = typeof req.body.sourceLang === 'string' ? req.body.sourceLang.trim() : 'Auto-detect';
    const targetLang = typeof req.body.targetLang === 'string' ? req.body.targetLang.trim() : '';
    const mode = typeof req.body.mode === 'string' ? req.body.mode : 'text';
    const saveToHistory = req.body.saveToHistory !== false;

    if (!text) {
      res.status(400).json({ error: 'Please enter text to translate.' });
      return;
    }
    if (text.length > 3000) {
      res.status(400).json({ error: 'Input text cannot exceed 3,000 characters.' });
      return;
    }
    if (!LANGUAGE_NAMES.has(targetLang)) {
      res.status(400).json({ error: 'Please select a valid target language.' });
      return;
    }
    if (sourceLang !== 'Auto-detect' && !LANGUAGE_NAMES.has(sourceLang)) {
      res.status(400).json({ error: 'Please select a valid source language.' });
      return;
    }

    const result = await translateTextWithGemini({
      text,
      sourceLang,
      targetLang,
      context: mode === 'voice' ? 'Spoken traveler conversation' : 'Travel communication',
    });

    const detectedClean = (result.detectedLanguage || '').trim();
    const resolvedSource =
      sourceLang === 'Auto-detect'
        ? detectedClean || 'Auto-detect'
        : detectedClean &&
          (detectedClean.includes('&') ||
            detectedClean.includes(',') ||
            !detectedClean.toLowerCase().includes(sourceLang.toLowerCase()))
        ? detectedClean
        : sourceLang;
    const createdAt = new Date().toISOString();
    let historyId: number | null = null;

    if (saveToHistory) {
      const insert = db
        .prepare(
          `INSERT INTO translation_history
            (user_id, original_text, translated_text, source_lang, target_lang, transliteration, mode, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          text,
          result.translatedText,
          resolvedSource,
          targetLang,
          result.transliteration || '',
          mode === 'voice' ? 'voice' : 'text',
          createdAt
        );
      historyId = Number(insert.lastInsertRowid);
    }

    res.json({
      id: historyId,
      originalText: text,
      translatedText: result.translatedText,
      sourceLang: resolvedSource,
      targetLang,
      detectedLanguage: result.detectedLanguage,
      transliteration: result.transliteration || '',
      culturalTip: result.culturalTip || '',
      createdAt,
    });
  } catch (err: unknown) {
    console.error('Translation API error:', err);
    const message = err instanceof Error ? err.message : 'Translation failed. Please try again.';
    res.status(502).json({ error: message });
  }
});

app.post(
  '/api/voice/transcribe',
  authenticateSession,
  (req: AuthenticatedRequest, res, next) => {
    audioUpload.single('audio')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No audio recording was received.' });
        return;
      }
      const languageHint =
        typeof req.body.language === 'string' && LANGUAGE_NAMES.has(req.body.language)
          ? req.body.language
          : undefined;
      const mimeType = req.file.mimetype.split(';')[0].toLowerCase();
      const base64Audio = req.file.buffer.toString('base64');

      const transcript = await transcribeAudioWithGemini({
        base64Audio,
        mimeType,
        languageHint,
      });

      if (!transcript) {
        res.status(422).json({
          error: 'No clear speech was detected in the recording. Please try speaking closer to the microphone.',
        });
        return;
      }

      res.json({ transcript });
    } catch (err: unknown) {
      console.error('Audio transcription error:', err);
      const message =
        err instanceof Error ? err.message : 'Could not transcribe audio. Please try again.';
      res.status(502).json({ error: message });
    }
  }
);

app.post('/api/tts', authenticateSession, async (req: AuthenticatedRequest, res) => {
  try {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    const language = typeof req.body.language === 'string' ? req.body.language.trim() : 'English';

    if (!text) {
      res.status(400).json({ error: 'Text is required for audio playback.' });
      return;
    }
    if (text.length > 1000) {
      res.status(400).json({ error: 'Audio playback is limited to 1,000 characters at a time.' });
      return;
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${language.toLowerCase()}::${text}`)
      .digest('hex');

    const cached = db
      .prepare('SELECT audio_base64 AS audioBase64, mime_type AS mimeType FROM tts_cache WHERE cache_key = ?')
      .get(cacheKey) as { audioBase64: string; mimeType: string } | undefined;

    if (cached?.audioBase64) {
      res.json({ audioBase64: cached.audioBase64, mimeType: cached.mimeType || 'audio/wav' });
      return;
    }

    const { audioBase64, mimeType } = await synthesizeSpeechWithGemini({ text, language });

    db.prepare(
      `INSERT OR REPLACE INTO tts_cache (cache_key, audio_base64, mime_type, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(cacheKey, audioBase64, mimeType, new Date().toISOString());

    res.json({ audioBase64, mimeType });
  } catch (err: unknown) {
    console.error('TTS error:', err);
    const message = err instanceof Error ? err.message : 'Speech synthesis unavailable.';
    res.status(502).json({ error: message });
  }
});

app.post(
  '/api/scan/ocr-translate',
  authenticateSession,
  (req: AuthenticatedRequest, res, next) => {
    imageUpload.single('image')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please select or capture an image to scan.' });
        return;
      }
      const normalizedMime = detectNormalizedImageMime(req.file.buffer, req.file.mimetype);
      if (!normalizedMime) {
        res.status(400).json({ error: 'The uploaded file does not appear to be a valid image.' });
        return;
      }

      const sourceLang =
        typeof req.body.sourceLang === 'string' ? req.body.sourceLang.trim() : 'Auto-detect';
      const targetLang =
        typeof req.body.targetLang === 'string' ? req.body.targetLang.trim() : 'English';

      if (!LANGUAGE_NAMES.has(targetLang)) {
        res.status(400).json({ error: 'Please select a valid target language.' });
        return;
      }

      const base64Data = req.file.buffer.toString('base64');
      const result = await scanAndTranslateImageWithGemini({
        base64Data,
        mimeType: normalizedMime,
        sourceLang,
        targetLang,
      });

      const resolvedSource =
        sourceLang === 'Auto-detect' ? result.detectedLanguage || 'Detected' : sourceLang;
      let historyId: number | null = null;

      if (result.extractedText && result.translatedText) {
        const insert = db
          .prepare(
            `INSERT INTO translation_history
              (user_id, original_text, translated_text, source_lang, target_lang, transliteration, mode, created_at)
             VALUES (?, ?, ?, ?, ?, '', 'scan', ?)`
          )
          .run(
            req.user!.id,
            result.extractedText,
            result.translatedText,
            resolvedSource,
            targetLang,
            new Date().toISOString()
          );
        historyId = Number(insert.lastInsertRowid);
      }

      res.json({
        ...result,
        sourceLang: resolvedSource,
        targetLang,
        historyId,
      });
    } catch (err: unknown) {
      console.error('OCR scan error:', err);
      const message =
        err instanceof Error ? err.message : 'Unable to extract and translate image text.';
      res.status(502).json({ error: message });
    }
  }
);

// ======================== PHRASEBOOK ========================

app.get('/api/phrases', authenticateSession, async (req: AuthenticatedRequest, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const targetLang =
      typeof req.query.targetLang === 'string' ? req.query.targetLang.trim() : 'Telugu';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    if (!LANGUAGE_NAMES.has(targetLang)) {
      res.status(400).json({ error: 'Invalid target language.' });
      return;
    }
    if (category !== 'All' && !PHRASE_CATEGORIES.includes(category as (typeof PHRASE_CATEGORIES)[number])) {
      res.status(400).json({ error: 'Invalid phrasebook category.' });
      return;
    }

    if (targetLang === 'English') {
      const englishPhrases = BASE_PHRASES.filter(
        (p) => category === 'All' || p.category === category
      )
        .map((p, idx) => ({
          id: idx + 1,
          category: p.category,
          sourceLang: 'English',
          targetLang: 'English',
          originalPhrase: p.original,
          translation: p.original,
          pronunciation: '',
        }))
        .filter(
          (item) =>
            !q ||
            item.originalPhrase.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
        );
      res.json({ phrases: englishPhrases });
      return;
    }

    const categoriesToEnsure =
      category === 'All' ? [...PHRASE_CATEGORIES] : [category];

    // Check which base phrases are missing in SQLite for this targetLang
    const existingRows = db
      .prepare(
        `SELECT original_phrase, category
         FROM travel_phrases
         WHERE target_lang = ?`
      )
      .all(targetLang) as Array<{ original_phrase: string; category: string }>;

    const existingSet = new Set(existingRows.map((r) => `${r.category}::${r.original_phrase}`));
    const missingItems = BASE_PHRASES.filter(
      (b) => categoriesToEnsure.includes(b.category) && !existingSet.has(`${b.category}::${b.original}`)
    );

    if (missingItems.length > 0) {
      const translatedBatch = await translatePhraseBatchWithGemini({
        phrases: missingItems.map((m) => m.original),
        targetLang,
      });

      const insertStmt = db.prepare(
        `INSERT OR IGNORE INTO travel_phrases
          (category, source_lang, target_lang, original_phrase, translation, pronunciation)
         VALUES (?, 'English', ?, ?, ?, ?)`
      );
      const tx = db.transaction(() => {
        for (let i = 0; i < missingItems.length; i++) {
          const base = missingItems[i];
          const tr = translatedBatch[i];
          if (tr && tr.translation) {
            insertStmt.run(
              base.category,
              targetLang,
              base.original,
              tr.translation,
              tr.pronunciation || ''
            );
          }
        }
      });
      tx();
    }

    let querySql = `
      SELECT id, category, source_lang AS sourceLang, target_lang AS targetLang,
             original_phrase AS originalPhrase, translation, pronunciation
      FROM travel_phrases
      WHERE target_lang = ?
    `;
    const params: string[] = [targetLang];
    if (category !== 'All') {
      querySql += ' AND category = ?';
      params.push(category);
    }
    querySql += ' ORDER BY id ASC';

    let phrases = db.prepare(querySql).all(...params) as Array<{
      id: number;
      category: string;
      sourceLang: string;
      targetLang: string;
      originalPhrase: string;
      translation: string;
      pronunciation: string;
    }>;

    if (q) {
      phrases = phrases.filter(
        (p) =>
          p.originalPhrase.toLowerCase().includes(q) ||
          p.translation.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.pronunciation.toLowerCase().includes(q)
      );
    }

    res.json({ phrases });
  } catch (err: unknown) {
    console.error('Phrasebook error:', err);
    const message = err instanceof Error ? err.message : 'Unable to load travel phrases.';
    res.status(502).json({ error: message });
  }
});

// ======================== SAVED TRANSLATIONS ========================

app.get('/api/saved', authenticateSession, (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = db
    .prepare(
      `SELECT id, original_text AS originalText, translated_text AS translatedText,
              source_lang AS sourceLang, target_lang AS targetLang,
              transliteration, category, created_at AS createdAt
       FROM saved_translations
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(req.user!.id) as Array<{
    id: number;
    originalText: string;
    translatedText: string;
    sourceLang: string;
    targetLang: string;
    transliteration: string;
    category: string;
    createdAt: string;
  }>;

  const filtered = q
    ? rows.filter(
        (r) =>
          r.originalText.toLowerCase().includes(q) ||
          r.translatedText.toLowerCase().includes(q) ||
          r.sourceLang.toLowerCase().includes(q) ||
          r.targetLang.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
      )
    : rows;

  res.json({ items: filtered });
});

app.post('/api/saved', authenticateSession, (req: AuthenticatedRequest, res) => {
  const originalText = typeof req.body.originalText === 'string' ? req.body.originalText.trim() : '';
  const translatedText =
    typeof req.body.translatedText === 'string' ? req.body.translatedText.trim() : '';
  const sourceLang = typeof req.body.sourceLang === 'string' ? req.body.sourceLang.trim() : '';
  const targetLang = typeof req.body.targetLang === 'string' ? req.body.targetLang.trim() : '';
  const transliteration =
    typeof req.body.transliteration === 'string' ? req.body.transliteration.trim() : '';
  const category =
    typeof req.body.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().slice(0, 60)
      : 'General';

  if (!originalText || !translatedText || !sourceLang || !targetLang) {
    res.status(400).json({ error: 'Complete translation details are required to save.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT id FROM saved_translations
       WHERE user_id = ? AND original_text = ? AND translated_text = ? AND target_lang = ?`
    )
    .get(req.user!.id, originalText, translatedText, targetLang) as { id: number } | undefined;

  if (existing) {
    res.status(200).json({
      id: existing.id,
      alreadySaved: true,
      message: 'Already in your saved translations.',
    });
    return;
  }

  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO saved_translations
        (user_id, original_text, translated_text, source_lang, target_lang, transliteration, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      originalText,
      translatedText,
      sourceLang,
      targetLang,
      transliteration,
      category,
      createdAt
    );

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    originalText,
    translatedText,
    sourceLang,
    targetLang,
    transliteration,
    category,
    createdAt,
  });
});

app.delete('/api/saved/:id', authenticateSession, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid saved item ID.' });
    return;
  }
  const result = db
    .prepare('DELETE FROM saved_translations WHERE id = ? AND user_id = ?')
    .run(id, req.user!.id);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Saved item not found.' });
    return;
  }
  res.json({ success: true });
});

// ======================== TRANSLATION HISTORY ========================

app.get('/api/history', authenticateSession, (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = db
    .prepare(
      `SELECT id, original_text AS originalText, translated_text AS translatedText,
              source_lang AS sourceLang, target_lang AS targetLang,
              transliteration, mode, created_at AS createdAt
       FROM translation_history
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(req.user!.id) as Array<{
    id: number;
    originalText: string;
    translatedText: string;
    sourceLang: string;
    targetLang: string;
    transliteration: string;
    mode: string;
    createdAt: string;
  }>;

  const filtered = q
    ? rows.filter(
        (r) =>
          r.originalText.toLowerCase().includes(q) ||
          r.translatedText.toLowerCase().includes(q) ||
          r.sourceLang.toLowerCase().includes(q) ||
          r.targetLang.toLowerCase().includes(q)
      )
    : rows;

  res.json({ items: filtered });
});

app.delete('/api/history/:id', authenticateSession, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid history record ID.' });
    return;
  }
  const result = db
    .prepare('DELETE FROM translation_history WHERE id = ? AND user_id = ?')
    .run(id, req.user!.id);

  if (result.changes === 0) {
    res.status(404).json({ error: 'History record not found.' });
    return;
  }
  res.json({ success: true });
});

app.delete('/api/history', authenticateSession, (req: AuthenticatedRequest, res) => {
  db.prepare('DELETE FROM translation_history WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

// ======================== SERVER STARTUP ========================

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TravelTalk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
