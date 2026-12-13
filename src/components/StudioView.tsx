import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Film,
  ImagePlus,
  Loader2,
  RotateCcw,
  Share2,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  getEffectiveWalletState,
  saveVideoProject,
  spendCreditsForVideo,
} from '../lib/firebase';
import { cacheVideoBlob } from '../lib/localVideoCache';
import { renderMwangazaVideo } from '../lib/videoRenderer';
import {
  ASPECT_RATIO_OPTIONS,
  AspectRatioKey,
  calculateCreditCost,
  EMOTION_OPTIONS,
  EmotionKey,
  LIMITS,
  QUALITY_OPTIONS,
  UploadedImageItem,
  UserProfile,
  VideoProject,
  VideoQuality,
  VOICE_OPTIONS,
  VoiceName,
} from '../types';

interface StudioViewProps {
  profile: UserProfile;
  onProfileUpdate: (updated: UserProfile) => void;
  draftRestore?: VideoProject | null;
  onDraftConsumed?: () => void;
  onVideoSaved: (project: VideoProject) => void;
  onOpenPlans: () => void;
}

const SAMPLE_SCRIPTS: { label: string; emotion: EmotionKey; text: string }[] = [
  {
    label: 'Furaha ya Asubuhi',
    emotion: 'furaha',
    text: 'Asubuhi njema kutoka pwani ya Zanzibar! Jua linachomoza kwa mwangaza wa dhahabu juu ya bahari tulivu.',
  },
  {
    label: 'Ujumbe wa Huzuni',
    emotion: 'huzuni',
    text: 'Kuna nyakati moyo unakumbuka yale yaliyopita kwa ukimya mzito. Kumbukumbu za upendo zitaishi moyoni milele.',
  },
  {
    label: 'Hamasa ya Kazi',
    emotion: 'hamasa',
    text: 'Usikate tamaa hata kama njia inaonekana ndefu! Kila hatua ndogo unayopiga leo inajenga kesho yako imara.',
  },
];

function createSafeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
  }
  return `vid_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export const StudioView: React.FC<StudioViewProps> = ({
  profile,
  onProfileUpdate,
  draftRestore,
  onDraftConsumed,
  onVideoSaved,
  onOpenPlans,
}) => {
  const [scriptText, setScriptText] = useState('');
  const [emotion, setEmotion] = useState<EmotionKey>('furaha');
  const [voiceName, setVoiceName] = useState<VoiceName>('Kore');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>('9:16');
  const [durationSec, setDurationSec] = useState<number>(5);
  const [quality, setQuality] = useState<VideoQuality>('720p');
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [isGenerating, setIsGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [completedVideo, setCompletedVideo] = useState<{
    id: string;
    title: string;
    url: string;
    blob: Blob;
    mimeType: string;
    fileExtension: string;
    durationSec: number;
    quality: VideoQuality;
    creditsUsed: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imagesRef = useRef<UploadedImageItem[]>([]);
  const completedUrlRef = useRef<string | null>(null);

  const wallet = getEffectiveWalletState(profile, nowMs);
  const creditCost = calculateCreditCost(durationSec, quality);
  const hasEnoughCredits = wallet.totalAvailable >= creditCost;
  const withinRateLimit = wallet.minuteUsed + creditCost <= LIMITS.MINUTE_RATE_LIMIT;

  useEffect(() => {
    if (wallet.secondsUntilMinuteReset <= 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [wallet.secondsUntilMinuteReset]);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      if (completedUrlRef.current) {
        URL.revokeObjectURL(completedUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (draftRestore) {
      setScriptText(draftRestore.scriptText);
      setEmotion(draftRestore.emotion);
      setVoiceName(draftRestore.voiceName);
      setAspectRatio(draftRestore.aspectRatio);
      setQuality(draftRestore.quality || '720p');
      const clampedDur = Math.max(
        LIMITS.DURATION_MIN,
        Math.min(LIMITS.DURATION_MAX, Math.round(draftRestore.durationSec || 5))
      );
      setDurationSec(clampedDur);
      onDraftConsumed?.();
    }
  }, [draftRestore, onDraftConsumed]);

  const handleSelectImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remaining = LIMITS.MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setErrorMsg(`Unaweza kuweka picha zisizozidi ${LIMITS.MAX_IMAGES}.`);
      e.target.value = '';
      return;
    }

    const picked = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remaining)
      .map((file) => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name,
      }));

    if (picked.length > 0) {
      setImages((prev) => [...prev, ...picked]);
      setErrorMsg(null);
    }
    e.target.value = '';
  };

  const handleRemoveImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleMoveImage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleGenerate = async () => {
    const trimmed = scriptText.trim();
    if (!trimmed) {
      setErrorMsg('Tafadhali andika maandishi unayotaka kugeuza kuwa video.');
      return;
    }

    const currentWallet = getEffectiveWalletState(profile, Date.now());
    if (currentWallet.minuteUsed + creditCost > LIMITS.MINUTE_RATE_LIMIT) {
      setErrorMsg(
        `Umefikia kikomo cha masalio ${LIMITS.MINUTE_RATE_LIMIT} kwa dakika. Subiri sekunde ${currentWallet.secondsUntilMinuteReset} au punguza muda/ubora.`
      );
      return;
    }
    if (currentWallet.totalAvailable < creditCost) {
      setErrorMsg(
        `Salio halitoshi (unahitaji masalio ${creditCost}, una ${currentWallet.totalAvailable}). Ongeza masalio kwenye ukurasa wa Vifurushi.`
      );
      return;
    }

    setErrorMsg(null);
    if (completedUrlRef.current) {
      URL.revokeObjectURL(completedUrlRef.current);
      completedUrlRef.current = null;
    }
    setCompletedVideo(null);
    setIsGenerating(true);
    setProgressPct(2);
    setStageLabel('Inakagua masalio na kuanza studio...');

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => undefined);
    }

    try {
      const updatedProfile = await spendCreditsForVideo(
        profile,
        creditCost,
        `Video (${durationSec}s · ${quality}) — ${trimmed.slice(0, 48)}`
      );
      onProfileUpdate(updatedProfile);
      setNowMs(Date.now());

      const rendered = await renderMwangazaVideo({
        scriptText: trimmed,
        emotion,
        voiceName,
        aspectRatio,
        quality,
        targetDurationSec: durationSec,
        imageFiles: images.map((i) => i.file),
        audioCtx,
        onProgress: (pct, label) => {
          setProgressPct(pct);
          setStageLabel(label);
        },
      });

      const videoId = createSafeId();
      const videoUrl = URL.createObjectURL(rendered.blob);
      completedUrlRef.current = videoUrl;

      setCompletedVideo({
        id: videoId,
        title: rendered.title,
        url: videoUrl,
        blob: rendered.blob,
        mimeType: rendered.mimeType,
        fileExtension: rendered.fileExtension,
        durationSec: rendered.durationSec,
        quality,
        creditsUsed: creditCost,
      });

      await cacheVideoBlob(
        videoId,
        profile.uid,
        rendered.blob,
        rendered.mimeType,
        rendered.fileExtension
      );

      const savedProject = await saveVideoProject({
        id: videoId,
        ownerId: profile.uid,
        title: rendered.title,
        scriptText: trimmed,
        emotion,
        voiceName,
        aspectRatio,
        quality,
        creditsUsed: creditCost,
        imageCount: images.length,
        durationSec: rendered.durationSec,
      });
      onVideoSaved(savedProject);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg || 'Imeshindikana kutengeneza video. Tafadhali jaribu tena.');
    } finally {
      setIsGenerating(false);
      await audioCtx.close().catch(() => undefined);
    }
  };

  const handleDownload = () => {
    if (!completedVideo) return;
    const slug =
      completedVideo.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 32) || 'video';
    const a = document.createElement('a');
    a.href = completedVideo.url;
    a.download = `mwangaza-znz-${slug}.${completedVideo.fileExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShare = async () => {
    if (!completedVideo || typeof navigator.share !== 'function') return;
    try {
      const file = new File(
        [completedVideo.blob],
        `mwangaza-znz.${completedVideo.fileExtension}`,
        { type: completedVideo.mimeType }
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: completedVideo.title,
          text: 'Video imetengenezwa kwa Mwangaza ZNZ',
          files: [file],
        });
      }
    } catch {
      // User cancelled share sheet
    }
  };

  const handleResetOutput = () => {
    if (completedUrlRef.current) {
      URL.revokeObjectURL(completedUrlRef.current);
      completedUrlRef.current = null;
    }
    setCompletedVideo(null);
    setProgressPct(0);
    setStageLabel('');
  };

  const selectedEmotionObj = EMOTION_OPTIONS.find((e) => e.key === emotion) ?? EMOTION_OPTIONS[0];
  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#121417]">
            Tengeneza Video Mpya
          </h1>
          <p className="mt-1 text-sm text-[#5B6068]">
            Andika maandishi yako, chagua hisia, muda (2–10s), ubora (360p/720p), na picha za hiari.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPlans}
          className="min-h-[44px] rounded-xl border border-[#E6E2DA] bg-white px-4 py-2 text-left hover:bg-[#F3F1EC] transition-colors flex items-center gap-3"
        >
          <Coins className="w-4 h-4 text-[#C87D12] shrink-0" />
          <div className="text-xs">
            <span className="font-semibold text-[#121417] font-mono tabular-nums">
              Salio: {wallet.totalAvailable}
            </span>
            <span className="text-[#5B6068] ml-1.5">
              (Bure {wallet.dailyFree}/50)
            </span>
          </div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Text input */}
          <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-3">
              <label htmlFor="script-input" className="text-base font-semibold text-[#121417]">
                1. Andika Maandishi
              </label>
              <span className="font-mono text-xs tabular-nums text-[#5B6068]">
                {scriptText.length}/{LIMITS.SCRIPT_MAX_LENGTH}
              </span>
            </div>

            <textarea
              id="script-input"
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value.slice(0, LIMITS.SCRIPT_MAX_LENGTH))}
              disabled={isGenerating}
              rows={4}
              placeholder="Andika hapa hadithi, ujumbe, shairi, au maneno yoyote unayotaka yageuzwe kuwa video yenye sauti..."
              className="w-full rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-4 py-3 text-sm sm:text-base text-[#121417] placeholder:text-[#8E939B] focus:border-[#121417] focus:bg-white focus:outline-none transition-colors resize-y min-h-[130px] disabled:opacity-60"
            />

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#5B6068] mr-1">Mifano ya haraka:</span>
              {SAMPLE_SCRIPTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setScriptText(sample.text);
                    setEmotion(sample.emotion);
                    setErrorMsg(null);
                  }}
                  className="min-h-[36px] rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#121417] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </section>

          {/* Step 2: Emotion selection */}
          <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
            <div className="mb-3">
              <h2 className="text-base font-semibold text-[#121417]">2. Chagua Hisia ya Sauti</h2>
              <p className="text-xs text-[#5B6068] mt-0.5">
                Sauti itabadilika kulingana na hisia unayoichagua.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {EMOTION_OPTIONS.map((item) => {
                const active = emotion === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setEmotion(item.key)}
                    className={`min-h-[68px] rounded-xl border p-3 text-left transition-all flex flex-col justify-between ${
                      active
                        ? 'border-[#121417] bg-[#121417] text-white'
                        : 'border-[#E6E2DA] bg-[#FAF9F6] text-[#121417] hover:bg-[#F3F1EC]'
                    } disabled:opacity-60`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold whitespace-nowrap">{item.label}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.accentHex }}
                        aria-hidden="true"
                      />
                    </div>
                    <span
                      className={`mt-1 text-[11px] leading-snug line-clamp-2 ${
                        active ? 'text-white/80' : 'text-[#5B6068]'
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 3: Duration (2-10s), Quality (360p/720p), Voice & Ratio */}
          <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#121417]">
              3. Muda, Ubora na Sauti
            </h2>

            {/* Duration 2-10s */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <label htmlFor="duration-range" className="text-xs font-medium text-[#5B6068]">
                  Muda wa Video (Sekunde {LIMITS.DURATION_MIN}–{LIMITS.DURATION_MAX})
                </label>
                <span className="font-mono text-sm font-bold tabular-nums text-[#121417]">
                  Sekunde {durationSec}
                </span>
              </div>
              <input
                id="duration-range"
                type="range"
                min={LIMITS.DURATION_MIN}
                max={LIMITS.DURATION_MAX}
                step={1}
                disabled={isGenerating}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="w-full accent-[#C87D12] cursor-pointer"
              />
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {[2, 4, 6, 8, 10].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setDurationSec(sec)}
                    className={`min-h-[38px] rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors ${
                      durationSec === sec
                        ? 'border-[#121417] bg-[#121417] text-white'
                        : 'border-[#E6E2DA] bg-[#FAF9F6] text-[#121417] hover:bg-[#F3F1EC]'
                    } disabled:opacity-50`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Quality 360p / 720p */}
            <div>
              <p className="text-xs font-medium text-[#5B6068] mb-2">
                Ubora wa Video na Gharama ya Masalio
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {QUALITY_OPTIONS.map((opt) => {
                  const active = quality === opt.key;
                  const optCost = calculateCreditCost(durationSec, opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setQuality(opt.key)}
                      className={`min-h-[64px] rounded-xl border p-3 text-left transition-colors flex flex-col justify-between ${
                        active
                          ? 'border-[#121417] bg-[#121417] text-white'
                          : 'border-[#E6E2DA] bg-[#FAF9F6] text-[#121417] hover:bg-[#F3F1EC]'
                      } disabled:opacity-60`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{opt.label}</span>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            active ? 'text-[#E5A93B]' : 'text-[#C87D12]'
                          }`}
                        >
                          {optCost} {optCost === 1 ? 'salio' : 'masalio'}
                        </span>
                      </div>
                      <span
                        className={`mt-1 text-[11px] ${
                          active ? 'text-white/75' : 'text-[#5B6068]'
                        }`}
                      >
                        {opt.rateLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Voice selection */}
            <div>
              <p className="text-xs font-medium text-[#5B6068] mb-2 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                <span>Msomaji wa Sauti</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {VOICE_OPTIONS.map((v) => {
                  const active = voiceName === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setVoiceName(v.id)}
                      className={`min-h-[48px] rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#121417] bg-[#121417] text-white'
                          : 'border-[#E6E2DA] bg-[#FAF9F6] text-[#121417] hover:bg-[#F3F1EC]'
                      } disabled:opacity-60`}
                    >
                      <div className="text-xs font-semibold truncate">{v.label}</div>
                      <div
                        className={`text-[11px] truncate ${
                          active ? 'text-white/75' : 'text-[#5B6068]'
                        }`}
                      >
                        {v.tone}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio */}
            <div>
              <p className="text-xs font-medium text-[#5B6068] mb-2">Umbo la Video</p>
              <div className="grid grid-cols-3 gap-2">
                {ASPECT_RATIO_OPTIONS.map((ratio) => {
                  const active = aspectRatio === ratio.key;
                  return (
                    <button
                      key={ratio.key}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setAspectRatio(ratio.key)}
                      className={`min-h-[48px] rounded-xl border px-3 py-2 text-center transition-colors ${
                        active
                          ? 'border-[#121417] bg-[#121417] text-white'
                          : 'border-[#E6E2DA] bg-[#FAF9F6] text-[#121417] hover:bg-[#F3F1EC]'
                      } disabled:opacity-60`}
                    >
                      <div className="text-xs font-semibold whitespace-nowrap">{ratio.label}</div>
                      <div
                        className={`text-[11px] whitespace-nowrap ${
                          active ? 'text-white/75' : 'text-[#5B6068]'
                        }`}
                      >
                        {ratio.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 4: Optional multiple photos */}
          <section className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-2">
              <div>
                <h2 className="text-base font-semibold text-[#121417]">
                  4. Picha za Hiari
                </h2>
                <p className="text-xs text-[#5B6068] mt-0.5">
                  Weka picha nyingi ukipenda, au acha bila picha kabisa.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#5B6068]">
                {images.length}/{LIMITS.MAX_IMAGES}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleSelectImages}
              className="hidden"
            />

            <button
              type="button"
              disabled={isGenerating || images.length >= LIMITS.MAX_IMAGES}
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 w-full min-h-[56px] rounded-xl border border-dashed border-[#C7C1B5] bg-[#FAF9F6] px-4 py-3 text-sm font-medium text-[#121417] hover:bg-[#F3F1EC] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
            >
              <ImagePlus className="w-5 h-5 text-[#C87D12] shrink-0" />
              <span>
                {images.length === 0
                  ? 'Chagua Picha Kutoka Kwenye Simu (Hiari)'
                  : 'Ongeza Picha Zaidi'}
              </span>
            </button>

            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative rounded-xl overflow-hidden border border-[#E6E2DA] bg-[#121417]"
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.name}
                      className="w-full h-28 object-cover"
                    />
                    <div className="p-1.5 bg-white flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0 || isGenerating}
                          onClick={() => handleMoveImage(idx, -1)}
                          aria-label="Sogeza nyuma"
                          className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5B6068] hover:bg-[#F3F1EC] disabled:opacity-30"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1 || isGenerating}
                          onClick={() => handleMoveImage(idx, 1)}
                          aria-label="Sogeza mbele"
                          className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-[#5B6068] hover:bg-[#F3F1EC] disabled:opacity-30"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label="Ondoa picha"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right / Bottom column: Credit Cost Summary, Generate CTA, Live Progress & Video Player */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800"
            >
              {errorMsg}
            </div>
          )}

          {!completedVideo && (
            <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-[#121417]">
                {isGenerating ? 'Video Inatengenezwa' : 'Muhtasari na Gharama'}
              </h2>
              <div className="mt-1 text-xs text-[#5B6068] flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Hisia: {selectedEmotionObj.label}</span>
                <span aria-hidden="true">·</span>
                <span>{durationSec}s · {quality}</span>
                <span aria-hidden="true">·</span>
                <span>{images.length > 0 ? `Picha ${images.length}` : 'Bila picha'}</span>
              </div>

              {/* Cost & Balance Breakdown */}
              <div className="mt-4 pt-4 border-t border-[#E6E2DA] space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#5B6068]">Gharama ya video hii</span>
                  <span className="font-mono font-bold tabular-nums text-[#121417]">
                    {creditCost} {creditCost === 1 ? 'salio' : 'masalio'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5B6068]">Salio lililobaki</span>
                  <span className="font-mono font-semibold tabular-nums text-[#121417]">
                    {wallet.totalAvailable} masalio
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#5B6068]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Kikomo cha dakika</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {wallet.minuteUsed}/{LIMITS.MINUTE_RATE_LIMIT}
                    {wallet.secondsUntilMinuteReset > 0 ? ` (${wallet.secondsUntilMinuteReset}s)` : ''}
                  </span>
                </div>
              </div>

              {isGenerating ? (
                <div className="mt-6">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5 text-sm font-medium text-[#121417]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#C87D12]" />
                      <span>{stageLabel || 'Inachakata...'}</span>
                    </div>
                    <span className="font-mono text-2xl font-bold tabular-nums text-[#121417]">
                      {progressPct}%
                    </span>
                  </div>

                  <div className="w-full h-3 rounded-full bg-[#F3F1EC] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#C87D12] transition-all duration-200"
                      style={{ width: `${Math.max(2, progressPct)}%` }}
                    />
                  </div>

                  <p className="mt-4 text-xs text-[#5B6068] leading-relaxed">
                    Tafadhali subiri kidogo bila kufunga ukurasa huu mpaka asilimia zifike 100%.
                  </p>
                </div>
              ) : !hasEnoughCredits ? (
                <div className="mt-5 space-y-3">
                  <p className="text-xs text-red-700 font-medium">
                    Salio lako ({wallet.totalAvailable}) halitoshi kwa video hii ({creditCost} masalio).
                  </p>
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="w-full min-h-[50px] rounded-xl bg-[#121417] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors flex items-center justify-center gap-2"
                  >
                    <Coins className="w-4 h-4 text-[#E5A93B]" />
                    <span>Ongeza Masalio au Chagua Kifurushi</span>
                  </button>
                </div>
              ) : !withinRateLimit ? (
                <div className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                  Umefikia kikomo cha masalio {LIMITS.MINUTE_RATE_LIMIT} kwa dakika. Subiri{' '}
                  <strong className="font-mono tabular-nums">{wallet.secondsUntilMinuteReset}s</strong>{' '}
                  au punguza muda/ubora wa video.
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={!scriptText.trim()}
                  className="mt-5 w-full min-h-[52px] rounded-xl bg-[#C87D12] px-6 py-3.5 text-base font-semibold text-white hover:bg-[#B06C0D] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-45 disabled:pointer-events-none"
                >
                  <Film className="w-5 h-5 shrink-0" />
                  <span>Tengeneza Video ({creditCost} {creditCost === 1 ? 'salio' : 'masalio'})</span>
                </button>
              )}
            </div>
          )}

          {completedVideo && (
            <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2 text-[#0D9488]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-semibold">Video Imekamilika · 100%</span>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#5B6068]">
                  {Math.round(completedVideo.durationSec)}s · {completedVideo.quality} · -{completedVideo.creditsUsed} masalio
                </span>
              </div>

              <h3 className="font-display text-lg font-bold text-[#121417] mb-3">
                {completedVideo.title}
              </h3>

              <div className="rounded-xl overflow-hidden bg-[#121417] border border-[#E6E2DA]">
                <video
                  src={completedVideo.url}
                  controls
                  playsInline
                  className="w-full max-h-[460px] mx-auto block"
                />
              </div>

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full min-h-[50px] rounded-xl bg-[#121417] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23272D] active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Hifadhi Video Kwenye Simu</span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {canShareFiles && (
                    <button
                      type="button"
                      onClick={handleShare}
                      className="min-h-[46px] rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-4 py-2.5 text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors flex items-center justify-center gap-2"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>Shiriki</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetOutput}
                    className={`min-h-[46px] rounded-xl border border-[#E6E2DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors flex items-center justify-center gap-2 ${
                      !canShareFiles ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Tengeneza Nyingine</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
