export type EmotionKey =
  | 'furaha'
  | 'huzuni'
  | 'hamasa'
  | 'upole'
  | 'mshtuko'
  | 'simulizi';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type AspectRatioKey = '9:16' | '16:9' | '1:1';

export type VideoQuality = '360p' | '720p';

export type ActivePlanKey = 'free' | 'weekly' | 'monthly';

export type TransactionType =
  | 'daily_reset'
  | 'video_spend'
  | 'plan_weekly'
  | 'plan_monthly'
  | 'topup';

export const LIMITS = {
  TITLE_MAX_LENGTH: 120,
  SCRIPT_MAX_LENGTH: 3000,
  DISPLAY_NAME_MAX_LENGTH: 80,
  MAX_IMAGES: 20,
  DAILY_FREE_CREDITS: 50,
  MINUTE_RATE_LIMIT: 10,
  DURATION_MIN: 2,
  DURATION_MAX: 10,
  MAX_BONUS_CREDITS: 100000,
} as const;

export function calculateCreditCost(durationSec: number, quality: VideoQuality): number {
  const clamped = Math.max(LIMITS.DURATION_MIN, Math.min(LIMITS.DURATION_MAX, Math.round(durationSec)));
  if (quality === '360p') {
    return Math.max(1, Math.ceil(clamped / 2));
  }
  return clamped;
}

export function getVideoResolution(
  aspectRatio: AspectRatioKey,
  quality: VideoQuality
): { width: number; height: number; bitrate: number } {
  const shortEdge = quality === '360p' ? 360 : 720;
  const longEdge = quality === '360p' ? 640 : 1280;
  const bitrate = quality === '360p' ? 1_200_000 : 3_500_000;

  if (aspectRatio === '16:9') {
    return { width: longEdge, height: shortEdge, bitrate };
  }
  if (aspectRatio === '1:1') {
    return { width: shortEdge, height: shortEdge, bitrate };
  }
  return { width: shortEdge, height: longEdge, bitrate };
}

export interface EmotionOption {
  key: EmotionKey;
  label: string;
  subtitle: string;
  accentHex: string;
  bgTintHex: string;
}

export const EMOTION_OPTIONS: EmotionOption[] = [
  {
    key: 'furaha',
    label: 'Furaha',
    subtitle: 'Sauti changamfu na yenye tabasamu',
    accentHex: '#D97706',
    bgTintHex: '#FEF3C7',
  },
  {
    key: 'huzuni',
    label: 'Huzuni',
    subtitle: 'Sauti ya upole, taratibu na yenye hisia nzito',
    accentHex: '#3B82F6',
    bgTintHex: '#DBEAFE',
  },
  {
    key: 'hamasa',
    label: 'Hamasa',
    subtitle: 'Sauti ya nguvu, ujasiri na kutia moyo',
    accentHex: '#DC2626',
    bgTintHex: '#FEE2E2',
  },
  {
    key: 'upole',
    label: 'Upole',
    subtitle: 'Sauti tulivu kama upepo wa pwani',
    accentHex: '#0D9488',
    bgTintHex: '#CCFBF1',
  },
  {
    key: 'mshtuko',
    label: 'Mshtuko',
    subtitle: 'Sauti ya taharuki na msisimko mkali',
    accentHex: '#7C3AED',
    bgTintHex: '#EDE9FE',
  },
  {
    key: 'simulizi',
    label: 'Simulizi',
    subtitle: 'Mtindo wa msimulizi wa hadithi',
    accentHex: '#B45309',
    bgTintHex: '#FFEDD5',
  },
];

export interface VoiceOption {
  id: VoiceName;
  label: string;
  tone: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Kore', label: 'Amina', tone: 'Sauti nyororo na changamfu' },
  { id: 'Puck', label: 'Juma', tone: 'Sauti ya ujana na nguvu' },
  { id: 'Charon', label: 'Mzee Bakari', tone: 'Sauti nzito na ya busara' },
  { id: 'Fenrir', label: 'Tariq', tone: 'Sauti ya hamasa na mamlaka' },
  { id: 'Zephyr', label: 'Zuhura', tone: 'Sauti tulivu na ya upole' },
];

export interface AspectRatioOption {
  key: AspectRatioKey;
  label: string;
  detail: string;
}

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  { key: '9:16', label: 'Simu (9:16)', detail: 'Reels / Status' },
  { key: '16:9', label: 'Pana (16:9)', detail: 'YouTube / TV' },
  { key: '1:1', label: 'Mraba (1:1)', detail: 'Instagram' },
];

export interface QualityOption {
  key: VideoQuality;
  label: string;
  detail: string;
  rateLabel: string;
}

export const QUALITY_OPTIONS: QualityOption[] = [
  {
    key: '360p',
    label: '360p (Kawaida)',
    detail: 'Haraka na inaokoa masalio',
    rateLabel: 'Salio 1 kwa kila sekunde 2',
  },
  {
    key: '720p',
    label: '720p (HD Angavu)',
    detail: 'Mwonekano mwangavu wa juu',
    rateLabel: 'Salio 1 kwa kila sekunde 1',
  },
];

export interface PlanOption {
  key: 'weekly' | 'monthly';
  title: string;
  periodLabel: string;
  priceLabel: string;
  creditsAdded: number;
  durationDays: number;
  highlights: string[];
}

export const PLAN_OPTIONS: PlanOption[] = [
  {
    key: 'weekly',
    title: 'Kifurushi cha Wiki',
    periodLabel: 'Siku 7',
    priceLabel: 'TZS 4,500',
    creditsAdded: 350,
    durationDays: 7,
    highlights: [
      'Masalio 350 ya ziada mara moja',
      'Pamoja na masalio 50 bure kila siku',
      'Ubora wa 360p na 720p bila kikwazo cha siku',
    ],
  },
  {
    key: 'monthly',
    title: 'Kifurushi cha Mwezi',
    periodLabel: 'Siku 30',
    priceLabel: 'TZS 15,000',
    creditsAdded: 1800,
    durationDays: 30,
    highlights: [
      'Masalio 1,800 ya ziada mara moja',
      'Pamoja na masalio 50 bure kila siku',
      'Akiba bora zaidi kwa watengenezaji wa mara kwa mara',
    ],
  },
];

export interface TopUpPack {
  id: string;
  credits: number;
  priceLabel: string;
  note: string;
}

export const TOPUP_PACKS: TopUpPack[] = [
  { id: 'topup_50', credits: 50, priceLabel: 'TZS 1,500', note: 'Kwa video fupi za ziada' },
  { id: 'topup_150', credits: 150, priceLabel: 'TZS 4,000', note: 'Chaguo maarufu la haraka' },
  { id: 'topup_500', credits: 500, priceLabel: 'TZS 11,000', note: 'Akiba kubwa ya muda mrefu' },
];

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  dailyFreeRemaining: number;
  lastDailyResetDate: string;
  bonusCredits: number;
  minuteWindowStartMs: number;
  minuteCreditsUsed: number;
  activePlan: ActivePlanKey;
  planExpiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditTransaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number;
  description: string;
  createdAtMs: number;
}

export interface VideoProject {
  id: string;
  ownerId: string;
  title: string;
  scriptText: string;
  emotion: EmotionKey;
  voiceName: VoiceName;
  aspectRatio: AspectRatioKey;
  quality: VideoQuality;
  creditsUsed: number;
  imageCount: number;
  durationSec: number;
  status: 'completed';
  createdAtMs?: number;
}

export interface ScenePlanItem {
  moodLabel: string;
  primaryColor: string;
  secondaryColor: string;
  motion: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
}

export interface UploadedImageItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
}
