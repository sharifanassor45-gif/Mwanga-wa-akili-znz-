import 'dotenv/config';
import http from 'http';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_EMOTIONS = new Set([
  'furaha',
  'huzuni',
  'hamasa',
  'upole',
  'mshtuko',
  'simulizi',
]);

const ALLOWED_VOICES = new Set([
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
]);

const EMOTION_DIRECTIONS: Record<string, string> = {
  furaha: 'Joyful, radiant, warm smile in the voice, bright lively cadence, uplifting storytelling energy',
  huzuni: 'Deeply sorrowful, tender, slow reflective pacing, gentle poignant pauses, heartfelt melancholy',
  hamasa: 'Bold, inspiring, confident motivational speaker, powerful clear articulation, rising energy',
  upole: 'Calm, gentle, peaceful coastal breeze tone, soft soothing reassurance, unhurried warmth',
  mshtuko: 'Dramatic, intense suspense, urgent expressive emphasis, gripping cinematic tension',
  simulizi: 'Classic East African Swahili oral storyteller, rhythmic engaging cadence, vivid expressive tone',
};

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Ufunguo wa Gemini API haupatikani au haukubaliki. Tafadhali kagua Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Kiwango cha matumizi ya API kimefikiwa kwa sasa. Tafadhali jaribu tena baada ya muda mfupi.',
    };
  }
  return {
    status: 500,
    message: raw || 'Hitilafu imetokea wakati wa kuchakata ombi.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('400') || msg.includes('403') || msg.includes('INVALID_ARGUMENT')) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 700 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'Mwangaza ZNZ' });
  });

  app.post('/api/video/plan', async (req: Request, res: Response) => {
    try {
      const { scriptText, emotion, imageCount, targetDurationSec } = req.body ?? {};
      if (typeof scriptText !== 'string' || scriptText.trim().length === 0 || scriptText.length > 3000) {
        res.status(400).json({ error: 'Maandishi lazima yawe kati ya herufi 1 na 3000.' });
        return;
      }
      if (typeof emotion !== 'string' || !ALLOWED_EMOTIONS.has(emotion)) {
        res.status(400).json({ error: 'Hisia iliyochaguliwa si sahihi.' });
        return;
      }
      const safeImageCount = typeof imageCount === 'number' && Number.isFinite(imageCount)
        ? Math.max(0, Math.min(20, Math.floor(imageCount)))
        : 0;
      const safeTargetSec =
        typeof targetDurationSec === 'number' && Number.isFinite(targetDurationSec)
          ? Math.max(2, Math.min(10, Math.round(targetDurationSec)))
          : 5;

      const emotionGuide = EMOTION_DIRECTIONS[emotion];
      const sceneTarget = safeImageCount > 0 ? Math.min(8, Math.max(3, safeImageCount)) : 4;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Chambua maandishi haya ya mtumiaji kwa ajili ya video ya Mwangaza ZNZ.\nHisia iliyochaguliwa: "${emotion}" (${emotionGuide}).\nMuda lengwa wa video: sekunde ${safeTargetSec}.\nIdadi ya picha za mtumiaji: ${safeImageCount}.\n\nMaandishi:\n"""${scriptText.trim()}"""\n\nTengeneza:\n1) "title": Kichwa kifupi cha kuvutia cha video (herufi 4 hadi 70, kwa lugha ya maandishi hayo).\n2) "speechStyle": Maelekezo mafupi ya Kiingereza kwa msomaji wa sauti (voice actor style direction) yakionyesha hisia ya "${emotion}", mwendo unaoendana na sekunde ${safeTargetSec}, na muktadha wa maandishi.\n3) "scenes": Orodha ya mandhari ${sceneTarget} zinazoonyesha rangi zinazoendana na hisia hiyo (hex colors zenye mwonekano mzuri) na aina ya mwendo wa kamera.`,
          config: {
            systemInstruction:
              'You are a creative director for Mwangaza ZNZ, a clean Swahili & multilingual text-to-video studio. Output strictly valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short video title, max 70 characters.' },
                speechStyle: {
                  type: Type.STRING,
                  description: 'Concise English vocal style direction for TTS actor.',
                },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      moodLabel: { type: Type.STRING },
                      primaryColor: { type: Type.STRING, description: 'Hex color like #162430' },
                      secondaryColor: { type: Type.STRING, description: 'Hex color like #E5A93B' },
                      motion: {
                        type: Type.STRING,
                        description: 'One of: zoom-in, zoom-out, pan-left, pan-right',
                      },
                    },
                    required: ['moodLabel', 'primaryColor', 'secondaryColor', 'motion'],
                  },
                },
              },
              required: ['title', 'speechStyle', 'scenes'],
            },
          },
        })
      );

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);

      res.json({
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 100) : 'Video ya Mwangaza ZNZ',
        speechStyle:
          typeof parsed.speechStyle === 'string' && parsed.speechStyle.trim()
            ? parsed.speechStyle.trim().slice(0, 220)
            : emotionGuide,
        scenes: Array.isArray(parsed.scenes) && parsed.scenes.length > 0
          ? parsed.scenes
          : [
              {
                moodLabel: emotion,
                primaryColor: '#13222E',
                secondaryColor: '#E5A93B',
                motion: 'zoom-in',
              },
            ],
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/video/tts', async (req: Request, res: Response) => {
    try {
      const { text, speechStyle, voiceName } = req.body ?? {};
      if (typeof text !== 'string' || text.trim().length === 0 || text.length > 900) {
        res.status(400).json({ error: 'Sehemu ya maandishi ya sauti si sahihi.' });
        return;
      }
      const safeVoice = typeof voiceName === 'string' && ALLOWED_VOICES.has(voiceName) ? voiceName : 'Kore';
      const safeStyle =
        typeof speechStyle === 'string' && speechStyle.trim().length > 0
          ? speechStyle.trim().slice(0, 220)
          : 'Warm, expressive natural narrator';

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.trim(),
                  speechMetadata: {
                    style: safeStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoice },
              },
            },
          },
        })
      );

      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const base64Audio = part?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Imeshindikana kutengeneza sauti kutoka Gemini TTS.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: part?.inlineData?.mimeType || 'audio/wav',
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mwangaza ZNZ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mwangaza ZNZ server:', err);
  process.exit(1);
});
