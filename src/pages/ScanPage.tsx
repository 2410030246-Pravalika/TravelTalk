import {
  AlertCircle,
  Bookmark,
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanText,
  SwitchCamera,
  Upload,
  X,
} from '../components/icons.tsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';
import { SUPPORTED_LANGUAGES } from '../shared/languages.ts';

interface ScanResult {
  extractedText: string;
  detectedLanguage: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  items: Array<{
    original: string;
    translated: string;
    note: string;
  }>;
}

type ProgressStage = 'idle' | 'uploading' | 'extracting' | 'translating' | 'done';

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;
const LANGUAGE_DISPLAY_NAMES = new Intl.DisplayNames(['en'], { type: 'language' });

function getDetectedLanguageName(language: string): string {
  const normalized = language.trim();
  const code = normalized.split(/[-_]/)[0].toLowerCase();
  const knownLanguage = SUPPORTED_LANGUAGES.find(
    (option) =>
      option.code.toLowerCase() === code ||
      option.name.toLowerCase() === normalized.toLowerCase()
  )?.name;
  if (knownLanguage) return knownLanguage;

  const displayName = LANGUAGE_DISPLAY_NAMES.of(code);
  return displayName && displayName.toLowerCase() !== code
    ? displayName
    : normalized;
}

function isSupportedImageFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name || '');
}

async function normalizeImageFile(file: File): Promise<File> {
  const type = (file.type || '').toLowerCase();
  const isAlreadyOptimal =
    (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') &&
    file.size <= 2.5 * 1024 * 1024;

  // HEIC/HEIF often can't be decoded into <img> on desktop Chromium; send as-is to Gemini
  if (type === 'image/heic' || type === 'image/heif' || /\.(heic|heif)$/i.test(file.name)) {
    return file;
  }

  if (isAlreadyOptimal) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    if (!blob) return file;

    const baseName = (file.name || 'scan').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ScanPage() {
  const { user } = useAuth();

  const [sourceLang, setSourceLang] = useState('Auto-detect');
  const [targetLang, setTargetLang] = useState(user?.preferredTargetLang || 'English');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [stage, setStage] = useState<ProgressStage>('idle');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  // Live Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanSeqRef = useRef(0);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraStream(null);
    setCameraOpen(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!cameraOpen || !cameraStream || !videoEl) return;
    videoEl.srcObject = cameraStream;
    videoEl.play().catch(() => {
      // Autoplay handled by muted + playsInline; ignore AbortError on quick close
    });
  }, [cameraOpen, cameraStream]);

  const runScan = useCallback(
    async (fileToScan: File, srcLang: string, tgtLang: string) => {
      const requestSeq = ++scanSeqRef.current;
      setError('');
      setResult(null);
      setSaved(false);
      setStage('uploading');

      const extractTimer = window.setTimeout(() => {
        if (scanSeqRef.current === requestSeq) {
          setStage((curr) => (curr === 'uploading' ? 'extracting' : curr));
        }
      }, 350);
      const translateTimer = window.setTimeout(() => {
        if (scanSeqRef.current === requestSeq) {
          setStage((curr) => (curr === 'extracting' ? 'translating' : curr));
        }
      }, 1100);

      try {
        const preparedFile = await normalizeImageFile(fileToScan);
        if (scanSeqRef.current !== requestSeq) return;

        const formData = new FormData();
        formData.append('image', preparedFile);
        formData.append('sourceLang', srcLang);
        formData.append('targetLang', tgtLang);

        const data = await apiFetch<ScanResult>('/api/scan/ocr-translate', {
          method: 'POST',
          body: formData,
        });

        if (scanSeqRef.current !== requestSeq) return;
        setStage('done');
        setResult(data);
      } catch (err: unknown) {
        if (scanSeqRef.current !== requestSeq) return;
        setStage('idle');
        setError(
          err instanceof Error
            ? err.message
            : 'Could not extract and translate text from this image.'
        );
      } finally {
        window.clearTimeout(extractTimer);
        window.clearTimeout(translateTimer);
      }
    },
    []
  );

  const attachFile = useCallback(
    (file: File, autoScan = true) => {
      setError('');
      setResult(null);
      setStage('idle');
      setSaved(false);

      if (!isSupportedImageFile(file)) {
        setError('Unsupported file type. Please choose a JPG, PNG, WebP, or HEIC image.');
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError('Image is larger than 15 MB. Please select a smaller photo.');
        return;
      }

      stopCameraTracks();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));

      if (autoScan) {
        void runScan(file, sourceLang, targetLang);
      }
    },
    [previewUrl, runScan, sourceLang, stopCameraTracks, targetLang]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attachFile(file, true);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) attachFile(file, true);
  };

  const clearImage = () => {
    scanSeqRef.current += 1;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    setStage('idle');
    setError('');
    setSaved(false);
  };

  const openCamera = async (preferredFacing: 'environment' | 'user' = facingMode) => {
    setError('');

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setError(
        'Live camera preview is not supported in this browser context. Opening photo selector instead.'
      );
      cameraInputRef.current?.click();
      return;
    }

    stopCameraTracks();
    setCameraStarting(true);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        // Fallback when facingMode or resolution constraints aren't supported (e.g. desktop webcams)
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      setCameraStream(stream);
      setFacingMode(preferredFacing);
      setCameraOpen(true);
    } catch (err: unknown) {
      const domName = err instanceof DOMException ? err.name : '';
      if (domName === 'NotAllowedError' || domName === 'PermissionDeniedError') {
        setError(
          'Camera permission was denied. Please allow camera access in your browser settings or upload a photo.'
        );
      } else if (domName === 'NotFoundError' || domName === 'DevicesNotFoundError') {
        setError(
          'No camera was detected on this device. You can upload an image file instead.'
        );
      } else {
        setError(
          'Could not access the live camera. Please upload an image or check browser camera permissions.'
        );
      }
    } finally {
      setCameraStarting(false);
    }
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    void openCamera(nextFacing);
  };

  const handleCapturePhoto = () => {
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      setError('Camera feed is still warming up. Please wait a second and try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Unable to capture photo frame.');
      return;
    }

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not save captured camera frame. Please try again.');
          return;
        }
        const capturedFile = new File([blob], `camera-scan-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        attachFile(capturedFile, true);
      },
      'image/jpeg',
      0.92
    );
  };

  const handleSourceLangChange = (nextSource: string) => {
    setSourceLang(nextSource);
    if (selectedFile) {
      void runScan(selectedFile, nextSource, targetLang);
    }
  };

  const handleTargetLangChange = (nextTarget: string) => {
    setTargetLang(nextTarget);
    if (selectedFile) {
      void runScan(selectedFile, sourceLang, nextTarget);
    }
  };

  const handleScan = () => {
    if (!selectedFile) {
      setError('Please upload or capture an image first.');
      return;
    }
    void runScan(selectedFile, sourceLang, targetLang);
  };

  const handleCopy = async () => {
    if (!result?.translatedText) return;
    try {
      await navigator.clipboard.writeText(result.translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not copy translation.');
    }
  };

  const handleSave = async () => {
    if (!result?.extractedText || !result?.translatedText) return;
    try {
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          originalText: result.extractedText,
          translatedText: result.translatedText,
          sourceLang: result.sourceLang,
          targetLang: result.targetLang,
          category: 'Sign & Menu Scan',
        }),
      });
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save scanned translation.');
    }
  };

  const isBusy = stage === 'uploading' || stage === 'extracting' || stage === 'translating';

  return (
    <AppShell
      title="Scan & Translate"
      subtitle="Upload or photograph restaurant menus, street signboards, or transit notices to extract and translate text."
    >
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Language Controls */}
        <div className="rounded-3xl bg-white border border-[#173F35]/10 p-5 grid sm:grid-cols-2 gap-4">
          <LanguageSelect
            id="scan-source"
            label="Language in image"
            value={sourceLang}
            onChange={handleSourceLangChange}
            includeAutoDetect
          />
          <LanguageSelect
            id="scan-target"
            label="Translate into"
            value={targetLang}
            onChange={handleTargetLangChange}
          />
        </div>

        {/* Workspace Split */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Upload, Camera & Preview */}
          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#173F35]/10 p-6 space-y-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            {cameraOpen ? (
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden border border-[#173F35]/15 bg-[#102D27]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-h-[340px] object-cover mx-auto"
                  />
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    aria-label="Switch camera"
                    className="absolute top-3 left-3 h-9 w-9 rounded-full bg-[#102D27]/80 text-white flex items-center justify-center hover:bg-[#102D27]"
                  >
                    <SwitchCamera className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraTracks}
                    aria-label="Close camera"
                    className="absolute top-3 right-3 h-9 w-9 rounded-full bg-[#102D27]/80 text-white flex items-center justify-center hover:bg-[#102D27]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="flex-1 min-h-[44px] rounded-full bg-[#102D27] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173F35] inline-flex items-center justify-center gap-2"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>Capture & Translate</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraTracks}
                    className="min-h-[44px] rounded-full border border-[#173F35]/20 px-4 py-2.5 text-xs font-medium text-[#102D27] hover:bg-[#F7F5EF]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : !previewUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                  dragOver
                    ? 'border-[#173F35] bg-[#DCE8DF]/40'
                    : 'border-[#173F35]/20 bg-[#F7F5EF]/50'
                }`}
              >
                <div className="mx-auto h-12 w-12 rounded-2xl bg-[#DCE8DF] text-[#173F35] flex items-center justify-center">
                  <ImagePlus className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-4 text-sm font-semibold text-[#102D27]">
                  Drop a menu or signboard photo here
                </p>
                <p className="mt-1 text-xs text-[#777B78]">
                  Supports JPG, PNG, WebP, or HEIC up to 15 MB
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#102D27] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173F35]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload Image</span>
                  </button>
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void openCamera('environment')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#173F35]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#102D27] hover:bg-[#DCE8DF]/40 disabled:opacity-60"
                  >
                    {cameraStarting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{cameraStarting ? 'Opening Camera...' : 'Use Camera'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden border border-[#173F35]/10 bg-[#F7F5EF]">
                  <img
                    src={previewUrl}
                    alt="Selected sign or menu for translation"
                    className="w-full max-h-[340px] object-contain mx-auto"
                  />
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="Remove selected image"
                    className="absolute top-3 right-3 h-8 w-8 rounded-full bg-[#102D27]/80 text-white flex items-center justify-center hover:bg-[#102D27]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={isBusy}
                    className="flex-1 min-h-[44px] rounded-full bg-[#102D27] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173F35] disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Scanning...</span>
                      </>
                    ) : result ? (
                      <>
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>Re-scan</span>
                      </>
                    ) : (
                      <>
                        <ScanText className="h-4 w-4" aria-hidden="true" />
                        <span>Scan & Translate</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] rounded-full border border-[#173F35]/20 px-4 py-2.5 text-xs font-medium text-[#102D27] hover:bg-[#F7F5EF]"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || cameraStarting}
                    onClick={() => void openCamera('environment')}
                    aria-label="Take another photo with camera"
                    className="min-h-[44px] rounded-full border border-[#173F35]/20 px-4 py-2.5 text-xs font-medium text-[#102D27] hover:bg-[#F7F5EF] inline-flex items-center gap-1.5"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Camera</span>
                  </button>
                </div>
              </div>
            )}

            {/* Progress steps */}
            {stage !== 'idle' && (
              <ol className="pt-3 border-t border-[#173F35]/10 space-y-2 text-xs">
                {[
                  { id: 'uploading', label: '1. Image upload' },
                  { id: 'extracting', label: '2. Text extraction (OCR)' },
                  { id: 'translating', label: `3. Translating into ${targetLang}` },
                ].map((step, index) => {
                  const order = ['uploading', 'extracting', 'translating', 'done'];
                  const currentIdx = order.indexOf(stage);
                  const completed = currentIdx > index || stage === 'done';
                  const active = currentIdx === index;
                  return (
                    <li
                      key={step.id}
                      className={`flex items-center gap-2 ${
                        completed
                          ? 'text-[#173F35] font-medium'
                          : active
                          ? 'text-[#102D27] font-semibold'
                          : 'text-[#777B78]'
                      }`}
                    >
                      {completed ? (
                        <Check className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
                      ) : active ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <span className="h-3.5 w-3.5 inline-block text-center">·</span>
                      )}
                      <span>{step.label}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* RIGHT: Extracted Text & Translation */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-3xl bg-white border border-[#173F35]/10 p-6">
              <div className="flex items-center justify-between pb-3 border-b border-[#173F35]/10">
                <h2 className="text-sm font-semibold text-[#102D27]">Extracted Text</h2>
                {result?.detectedLanguage && (
                  <span className="text-xs text-[#777B78]">
                    Detected: {getDetectedLanguageName(result.detectedLanguage)}
                  </span>
                )}
              </div>
              <div className="mt-4">
                {isBusy ? (
                  <div className="flex items-center gap-2.5 text-sm text-[#777B78]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#173F35]" aria-hidden="true" />
                    <span>Reading text from your image...</span>
                  </div>
                ) : result ? (
                  <p className="text-sm text-[#102D27]/85 whitespace-pre-wrap leading-relaxed">
                    {result.extractedText || 'No readable text was detected in this image.'}
                  </p>
                ) : (
                  <p className="text-sm text-[#777B78]">
                    Upload or capture a photo to automatically read menus, directions, or street signs.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-3xl bg-white border border-[#173F35]/10 p-6">
              <div className="flex items-center justify-between pb-3 border-b border-[#173F35]/10">
                <h2 className="text-sm font-semibold text-[#173F35]">
                  Translation · {targetLang}
                </h2>
                {result?.translatedText && (
                  <div className="flex items-center gap-2">
                    <AudioPlayButton
                      text={result.translatedText}
                      language={result.targetLang}
                      rate={user?.voiceRate || 1.0}
                      playbackKey="scan-output"
                      idleLabel="Listen"
                      variant="outline"
                      onError={setError}
                      className="px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 rounded-full border border-[#173F35]/15 px-3 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      className="inline-flex items-center gap-1 rounded-full border border-[#173F35]/15 px-3 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50"
                    >
                      {saved ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Save</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4">
                {isBusy ? (
                  <div className="flex items-center gap-2.5 text-sm text-[#777B78]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#173F35]" aria-hidden="true" />
                    <span>Translating into {targetLang}...</span>
                  </div>
                ) : result ? (
                  <>
                    <p className="text-base sm:text-lg font-medium text-[#102D27] whitespace-pre-wrap leading-relaxed">
                      {result.translatedText}
                    </p>

                    {result.items && result.items.length > 0 && (
                      <div className="mt-6 pt-5 border-t border-[#173F35]/10">
                        <h3 className="text-xs font-semibold text-[#777B78] mb-3">
                          Line-by-Line Breakdown
                        </h3>
                        <ul className="divide-y divide-[#173F35]/8">
                          {result.items.map((item, idx) => (
                            <li
                              key={idx}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-sm"
                            >
                              <span className="text-[#777B78]">{item.original}</span>
                              <span className="font-medium text-[#173F35] sm:text-right">
                                {item.translated}
                                {item.note ? (
                                  <span className="block text-xs font-normal text-[#777B78]">
                                    {item.note}
                                  </span>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[#777B78]">
                    Your translated text and item breakdown will appear here automatically after selecting or capturing an image.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
