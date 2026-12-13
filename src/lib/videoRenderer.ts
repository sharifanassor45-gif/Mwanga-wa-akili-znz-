import {
  AspectRatioKey,
  EmotionKey,
  getVideoResolution,
  LIMITS,
  ScenePlanItem,
  VideoQuality,
  VoiceName,
} from '../types';

export interface RenderVideoParams {
  scriptText: string;
  emotion: EmotionKey;
  voiceName: VoiceName;
  aspectRatio: AspectRatioKey;
  quality: VideoQuality;
  targetDurationSec: number;
  imageFiles: File[];
  audioCtx: AudioContext;
  onProgress: (percent: number, stageLabel: string) => void;
}

export interface RenderedVideoResult {
  title: string;
  blob: Blob;
  mimeType: string;
  fileExtension: string;
  durationSec: number;
}

interface CaptionSegment {
  text: string;
  startSec: number;
  endSec: number;
}

function splitTextIntoChunks(text: string, maxChars = 240): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const sentences = normalized.split(/(?<=[.!?])\s+|\n+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;

    if (s.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const words = s.split(/\s+/);
      let line = '';
      for (const word of words) {
        if ((line + ' ' + word).trim().length > maxChars) {
          if (line) chunks.push(line.trim());
          line = word;
        } else {
          line = (line + ' ' + word).trim();
        }
      }
      if (line) chunks.push(line.trim());
      continue;
    }

    if ((current + ' ' + s).trim().length <= maxChars) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current.trim());
      current = s;
    }
  }

  if (current) chunks.push(current.trim());
  return chunks;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function concatAudioBuffers(ctx: AudioContext, buffers: AudioBuffer[]): AudioBuffer {
  const sampleRate = buffers[0].sampleRate;
  const pauseSamples = Math.floor(sampleRate * 0.14);
  const totalLength = buffers.reduce(
    (sum, buf, idx) => sum + buf.length + (idx < buffers.length - 1 ? pauseSamples : 0),
    0
  );
  const output = ctx.createBuffer(1, totalLength, sampleRate);
  const channel = output.getChannelData(0);

  let offset = 0;
  for (let i = 0; i < buffers.length; i++) {
    const src = buffers[i].getChannelData(0);
    channel.set(src, offset);
    offset += src.length;
    if (i < buffers.length - 1) {
      offset += pauseSamples;
    }
  }
  return output;
}

function computeAmplitudeTimeline(buffer: AudioBuffer, fps = 30): number[] {
  const data = buffer.getChannelData(0);
  const samplesPerFrame = Math.max(1, Math.floor(buffer.sampleRate / fps));
  const frames = Math.ceil(data.length / samplesPerFrame);
  const env: number[] = new Array(frames).fill(0);

  for (let f = 0; f < frames; f++) {
    const start = f * samplesPerFrame;
    const end = Math.min(data.length, start + samplesPerFrame);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      sumSq += data[i] * data[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    env[f] = Math.min(1, rms * 3.2);
  }
  return env;
}

function loadImages(files: File[]): Promise<HTMLImageElement[]> {
  return Promise.all(
    files.map(
      (file) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`Imeshindikana kusoma picha: ${file.name}`));
          };
          img.src = url;
        })
    )
  );
}

function pickSupportedMimeType(): { mimeType: string; fileExtension: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', fileExtension: 'mp4' },
    { mimeType: 'video/mp4', fileExtension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', fileExtension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', fileExtension: 'webm' },
    { mimeType: 'video/webm', fileExtension: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', fileExtension: 'webm' };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  scale: number,
  offsetX: number,
  offsetY: number
) {
  const imgRatio = img.width / img.height;
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = h * imgRatio;
  } else {
    drawW = w;
    drawH = w / imgRatio;
  }
  drawW *= scale;
  drawH *= scale;
  const dx = (w - drawW) / 2 + offsetX;
  const dy = (h - drawH) / 2 + offsetY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildCaptionSegments(chunkTexts: string[], chunkDurations: number[]): CaptionSegment[] {
  const segments: CaptionSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < chunkTexts.length; i++) {
    const dur = chunkDurations[i];
    const words = chunkTexts[i].split(/\s+/).filter(Boolean);
    const wordsPerCaption = 8;
    const totalWords = Math.max(1, words.length);

    if (words.length <= wordsPerCaption) {
      segments.push({ text: chunkTexts[i], startSec: cursor, endSec: cursor + dur });
    } else {
      let localStart = cursor;
      for (let w = 0; w < words.length; w += wordsPerCaption) {
        const slice = words.slice(w, w + wordsPerCaption);
        const sliceDur = (slice.length / totalWords) * dur;
        segments.push({
          text: slice.join(' '),
          startSec: localStart,
          endSec: localStart + sliceDur,
        });
        localStart += sliceDur;
      }
    }
    cursor += dur + (i < chunkTexts.length - 1 ? 0.14 : 0);
  }
  return segments;
}

function getEmotionTheme(emotion: EmotionKey): {
  bg1: string;
  bg2: string;
  accent: string;
  vignetteAlpha: number;
} {
  switch (emotion) {
    case 'furaha':
      return { bg1: '#1E293B', bg2: '#78350F', accent: '#F59E0B', vignetteAlpha: 0.35 };
    case 'huzuni':
      return { bg1: '#0F172A', bg2: '#1E3A5F', accent: '#60A5FA', vignetteAlpha: 0.55 };
    case 'hamasa':
      return { bg1: '#1C1917', bg2: '#7F1D1D', accent: '#F97316', vignetteAlpha: 0.42 };
    case 'upole':
      return { bg1: '#0F292E', bg2: '#134E4A', accent: '#2DD4BF', vignetteAlpha: 0.38 };
    case 'mshtuko':
      return { bg1: '#181024', bg2: '#4C1D95', accent: '#A78BFA', vignetteAlpha: 0.5 };
    case 'simulizi':
    default:
      return { bg1: '#181613', bg2: '#452A14', accent: '#E5A93B', vignetteAlpha: 0.42 };
  }
}

export async function renderMwangazaVideo(params: RenderVideoParams): Promise<RenderedVideoResult> {
  const {
    scriptText,
    emotion,
    voiceName,
    aspectRatio,
    quality,
    targetDurationSec,
    imageFiles,
    audioCtx,
    onProgress,
  } = params;

  const clampedDuration = Math.max(
    LIMITS.DURATION_MIN,
    Math.min(LIMITS.DURATION_MAX, Math.round(targetDurationSec))
  );

  onProgress(6, 'Inachambua maandishi na hisia...');

  const planRes = await fetch('/api/video/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scriptText,
      emotion,
      imageCount: imageFiles.length,
      targetDurationSec: clampedDuration,
    }),
  });

  if (!planRes.ok) {
    const errData = await planRes.json().catch(() => ({}));
    throw new Error(errData.error || 'Imeshindikana kupanga muundo wa video.');
  }

  const plan = (await planRes.json()) as {
    title: string;
    speechStyle: string;
    scenes: ScenePlanItem[];
  };

  onProgress(18, 'Inaandaa sauti yenye hisia...');

  const chunks = splitTextIntoChunks(scriptText, 230);
  if (chunks.length === 0) {
    throw new Error('Tafadhali andika maandishi kabla ya kutengeneza video.');
  }

  const decodedBuffers: AudioBuffer[] = [];
  const chunkDurations: number[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const pctBase = 18 + Math.round((i / chunks.length) * 32);
    onProgress(
      pctBase,
      chunks.length > 1
        ? `Inarekodi sauti (${i + 1}/${chunks.length})...`
        : 'Inarekodi sauti yenye hisia...'
    );

    const ttsRes = await fetch('/api/video/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: chunks[i],
        speechStyle: plan.speechStyle,
        voiceName,
      }),
    });

    if (!ttsRes.ok) {
      const errData = await ttsRes.json().catch(() => ({}));
      throw new Error(errData.error || 'Imeshindikana kutengeneza sauti ya video.');
    }

    const ttsData = (await ttsRes.json()) as { audioBase64: string };
    const wavArrayBuf = base64ToArrayBuffer(ttsData.audioBase64);
    const audioBuf = await audioCtx.decodeAudioData(wavArrayBuf);
    decodedBuffers.push(audioBuf);
    chunkDurations.push(audioBuf.duration);
  }

  onProgress(52, 'Inatayarisha picha na mandhari...');

  const fullAudio = concatAudioBuffers(audioCtx, decodedBuffers);
  const rawAudioDuration = Math.max(1, fullAudio.duration);
  const playbackRate =
    rawAudioDuration > clampedDuration
      ? Math.min(1.45, rawAudioDuration / clampedDuration)
      : 1;
  const totalDuration = Math.max(clampedDuration, rawAudioDuration / playbackRate);

  const amplitudeTimeline = computeAmplitudeTimeline(fullAudio, 30);
  const captions = buildCaptionSegments(chunks, chunkDurations);
  const loadedImages = imageFiles.length > 0 ? await loadImages(imageFiles) : [];

  const { width, height, bitrate } = getVideoResolution(aspectRatio, quality);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kivinjari hakijaweza kuwasha ubao wa video.');
  }

  onProgress(56, `Inaunganisha video (${quality})...`);

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const audioDest = audioCtx.createMediaStreamDestination();
  const sourceNode = audioCtx.createBufferSource();
  sourceNode.buffer = fullAudio;
  sourceNode.playbackRate.value = playbackRate;
  sourceNode.connect(audioDest);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const { mimeType, fileExtension } = pickSupportedMimeType();
  const recordedChunks: Blob[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: bitrate,
    audioBitsPerSecond: 128_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      recordedChunks.push(ev.data);
    }
  };

  const emotionTheme = getEmotionTheme(emotion);
  const sceneColors = plan.scenes.length > 0 ? plan.scenes : [
    {
      moodLabel: emotion,
      primaryColor: emotionTheme.bg1,
      secondaryColor: emotionTheme.bg2,
      motion: 'zoom-in' as const,
    },
  ];

  const drawFrame = (elapsedSec: number) => {
    const t = Math.max(0, Math.min(totalDuration, elapsedSec));
    const audioSampleTime = Math.min(rawAudioDuration, t * playbackRate);
    const progressRatio = t / totalDuration;
    const ampIdx = Math.min(amplitudeTimeline.length - 1, Math.floor(audioSampleTime * 30));
    const amp = t * playbackRate <= rawAudioDuration ? (amplitudeTimeline[ampIdx] ?? 0) : 0;

    ctx.clearRect(0, 0, width, height);

    if (loadedImages.length > 0) {
      const segDur = totalDuration / loadedImages.length;
      const imgIdx = Math.min(loadedImages.length - 1, Math.floor(t / segDur));
      const nextIdx = Math.min(loadedImages.length - 1, imgIdx + 1);
      const localProgress = (t - imgIdx * segDur) / segDur;
      const crossfadeWindow = 0.65 / Math.max(0.75, segDur);

      const drawSinglePhoto = (img: HTMLImageElement, idx: number, p: number, alpha: number) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        const motionMode = idx % 4;
        let scale = 1.05;
        let ox = 0;
        if (motionMode === 0) {
          scale = 1.0 + p * 0.1;
        } else if (motionMode === 1) {
          scale = 1.1 - p * 0.1;
        } else if (motionMode === 2) {
          scale = 1.08;
          ox = (0.5 - p) * (width * 0.04);
        } else {
          scale = 1.08;
          ox = (p - 0.5) * (width * 0.04);
        }
        drawCoverImage(ctx, img, width, height, scale, ox, 0);
        ctx.restore();
      };

      drawSinglePhoto(loadedImages[imgIdx], imgIdx, localProgress, 1);

      if (imgIdx !== nextIdx && localProgress > 1 - crossfadeWindow) {
        const fadeAlpha = Math.min(
          1,
          Math.max(0, (localProgress - (1 - crossfadeWindow)) / crossfadeWindow)
        );
        drawSinglePhoto(loadedImages[nextIdx], nextIdx, 0, fadeAlpha);
      }

      const scrim = ctx.createLinearGradient(0, 0, 0, height);
      scrim.addColorStop(0, `rgba(10, 12, 16, ${emotionTheme.vignetteAlpha * 0.55})`);
      scrim.addColorStop(0.5, 'rgba(10, 12, 16, 0.12)');
      scrim.addColorStop(1, 'rgba(10, 12, 16, 0.82)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    } else {
      const sceneSeg = totalDuration / sceneColors.length;
      const scIdx = Math.min(sceneColors.length - 1, Math.floor(t / sceneSeg));
      const activeScene = sceneColors[scIdx];

      const bgGrad = ctx.createLinearGradient(0, 0, width * 0.4, height);
      bgGrad.addColorStop(0, emotionTheme.bg1);
      bgGrad.addColorStop(0.55, activeScene.primaryColor || emotionTheme.bg2);
      bgGrad.addColorStop(1, '#090B0E');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const orbX = width * (0.5 + 0.08 * Math.sin(t * 0.45));
      const orbY = height * (0.34 + 0.04 * Math.cos(t * 0.35));
      const orbRadius = Math.min(width, height) * (0.34 + amp * 0.1);
      const orbGrad = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, orbRadius);
      orbGrad.addColorStop(0, `${emotionTheme.accent}66`);
      orbGrad.addColorStop(0.5, `${emotionTheme.accent}22`);
      orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orbGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let p = 0; p < 18; p++) {
        const px = ((p * 173 + t * (12 + (p % 5) * 4)) % (width + 40)) - 20;
        const py = ((p * 257 + Math.sin(t * 0.7 + p) * 28) % (height * 0.78)) + height * 0.08;
        const pr = (quality === '360p' ? 1.0 : 1.5) + (p % 3) * 0.9;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      const barCount = 24;
      const barSpacing = Math.min(width * 0.72, quality === '360p' ? 220 : 420) / barCount;
      const startX = width / 2 - ((barCount - 1) * barSpacing) / 2;
      const baseWaveY = height * 0.36;
      const barW = quality === '360p' ? 3.5 : 6;
      for (let b = 0; b < barCount; b++) {
        const distCenter = Math.abs(b - (barCount - 1) / 2) / (barCount / 2);
        const envelope = Math.max(0.18, 1 - distCenter * 0.75);
        const wave = 0.5 + 0.5 * Math.sin(t * 9 + b * 0.65);
        const barH = ((quality === '360p' ? 7 : 12) + amp * (quality === '360p' ? 52 : 92) * wave) * envelope;
        const bx = startX + b * barSpacing;
        ctx.fillStyle = emotionTheme.accent;
        ctx.globalAlpha = 0.35 + amp * 0.55;
        ctx.beginPath();
        ctx.roundRect(bx - barW / 2, baseWaveY - barH / 2, barW, barH, barW / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const activeCaption =
      captions.find((c) => audioSampleTime >= c.startSec && audioSampleTime <= c.endSec) ??
      captions[captions.length - 1];

    if (activeCaption) {
      const isPortrait = height > width;
      const fontSize = Math.round(width * (isPortrait ? 0.052 : 0.036));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const maxTextW = width * 0.82;
      const lines = wrapTextLines(ctx, activeCaption.text, maxTextW);
      const lineHeight = fontSize * 1.38;
      const blockH = lines.length * lineHeight;

      const centerY = loadedImages.length > 0 ? height * 0.8 : height * 0.63;
      const padX = quality === '360p' ? 16 : 28;
      const padY = quality === '360p' ? 10 : 18;
      const widestLine = Math.max(...lines.map((l) => ctx.measureText(l).width), 80);
      const boxW = Math.min(width * 0.9, widestLine + padX * 2);
      const boxH = blockH + padY * 2;

      ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
      ctx.beginPath();
      ctx.roundRect(width / 2 - boxW / 2, centerY - boxH / 2, boxW, boxH, quality === '360p' ? 10 : 16);
      ctx.fill();

      ctx.fillStyle = '#FAF9F6';
      const firstLineY = centerY - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, firstLineY + idx * lineHeight);
      });
    }

    const headerFont = Math.round(width * (height > width ? 0.032 : 0.022));
    ctx.font = `600 ${headerFont}px "Outfit", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(250, 249, 246, 0.85)';
    const marginX = quality === '360p' ? 20 : 36;
    const marginY = quality === '360p' ? 28 : 48;
    ctx.fillText(plan.title.slice(0, 42), marginX, marginY);

    const barHeight = quality === '360p' ? 3 : 5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(0, height - barHeight, width, barHeight);
    ctx.fillStyle = emotionTheme.accent;
    ctx.fillRect(0, height - barHeight, width * progressRatio, barHeight);
  };

  drawFrame(0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    let finished = false;
    let intervalId: number | null = null;
    let rafId: number | null = null;

    const cleanupTimers = () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };

    recorder.onstop = () => {
      cleanupTimers();
      if (finished) return;
      finished = true;
      onProgress(99, 'Inamalizia kuhifadhi video...');
      const finalBlob = new Blob(recordedChunks, { type: mimeType });
      resolve(finalBlob);
    };

    recorder.onerror = () => {
      cleanupTimers();
      if (finished) return;
      finished = true;
      reject(new Error('Hitilafu imetokea wakati wa kurekodi video.'));
    };

    recorder.start(250);
    const startAudioTime = audioCtx.currentTime;
    sourceNode.start(startAudioTime);

    const endTarget = totalDuration + 0.2;

    const tick = () => {
      if (finished) return;
      const elapsed = audioCtx.currentTime - startAudioTime;
      drawFrame(elapsed);

      const pct = Math.min(98, 56 + Math.round((elapsed / endTarget) * 42));
      onProgress(pct, 'Inatengeneza video...');

      if (elapsed >= endTarget) {
        if (recorder.state !== 'inactive') {
          try {
            sourceNode.stop();
          } catch {
            // Already ended
          }
          recorder.stop();
        }
        return;
      }

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    intervalId = window.setInterval(() => {
      if (document.hidden && !finished) {
        tick();
      }
    }, 33);
  });

  onProgress(100, 'Video iko tayari!');

  return {
    title: plan.title,
    blob,
    mimeType,
    fileExtension,
    durationSec: totalDuration,
  };
}
