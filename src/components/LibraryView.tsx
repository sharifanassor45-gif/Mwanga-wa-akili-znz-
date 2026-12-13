import React, { useEffect, useState } from 'react';
import { Download, Film, Play, RotateCcw, Trash2, X } from 'lucide-react';
import { deleteVideoProject } from '../lib/firebase';
import { getCachedVideoBlob, removeCachedVideoBlob } from '../lib/localVideoCache';
import { EMOTION_OPTIONS, VideoProject } from '../types';

interface LibraryViewProps {
  userId: string;
  videos: VideoProject[];
  loading: boolean;
  onDeleteLocal: (videoId: string) => void;
  onRecreateInStudio: (project: VideoProject) => void;
  onGoToStudio: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  userId,
  videos,
  loading,
  onDeleteLocal,
  onRecreateInStudio,
  onGoToStudio,
}) => {
  const [cachedAvailability, setCachedAvailability] = useState<Record<string, boolean>>({});
  const [previewVideo, setPreviewVideo] = useState<{
    title: string;
    url: string;
    fileExtension: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function checkLocalCache() {
      const map: Record<string, boolean> = {};
      for (const v of videos) {
        const rec = await getCachedVideoBlob(v.id, userId);
        map[v.id] = !!rec;
      }
      if (!cancelled) {
        setCachedAvailability(map);
      }
    }
    if (videos.length > 0) {
      checkLocalCache();
    }
    return () => {
      cancelled = true;
    };
  }, [videos, userId]);

  useEffect(() => {
    return () => {
      if (previewVideo?.url) {
        URL.revokeObjectURL(previewVideo.url);
      }
    };
  }, [previewVideo]);

  const handleOpenPreview = async (project: VideoProject) => {
    const rec = await getCachedVideoBlob(project.id, userId);
    if (!rec) return;
    if (previewVideo?.url) URL.revokeObjectURL(previewVideo.url);
    const url = URL.createObjectURL(rec.blob);
    setPreviewVideo({
      title: project.title,
      url,
      fileExtension: rec.fileExtension,
    });
  };

  const handleDownloadCached = async (project: VideoProject) => {
    const rec = await getCachedVideoBlob(project.id, userId);
    if (!rec) return;
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mwangaza-znz-${project.id.slice(0, 8)}.${rec.fileExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDelete = async (videoId: string) => {
    setDeletingId(videoId);
    try {
      await deleteVideoProject(videoId);
      await removeCachedVideoBlob(videoId);
      onDeleteLocal(videoId);
    } finally {
      setDeletingId(null);
    }
  };

  const getEmotionLabel = (key: string) =>
    EMOTION_OPTIONS.find((e) => e.key === key)?.label ?? key;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#121417]">
            Video Zangu
          </h1>
          <p className="mt-1 text-sm text-[#5B6068]">
            Miradi ya video ulizotengeneza kwenye akaunti yako.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToStudio}
          className="min-h-[44px] rounded-xl bg-[#121417] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors whitespace-nowrap shrink-0"
        >
          Video Mpya
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-8 text-center text-sm text-[#5B6068]">
          Inapakia orodha ya video zako...
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-8 sm:p-12 text-center">
          <Film className="w-10 h-10 text-[#C87D12] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#121417]">
            Bado hujatengeneza video
          </h2>
          <p className="mt-1.5 text-sm text-[#5B6068] max-w-md mx-auto">
            Nenda kwenye sehemu ya kutengeneza video ili uandike maandishi yako ya kwanza na uyageuze kuwa video yenye sauti.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 min-h-[46px] rounded-xl bg-[#C87D12] px-6 py-3 text-sm font-semibold text-white hover:bg-[#B06C0D] transition-colors"
          >
            Anza Kutengeneza
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {videos.map((video) => {
            const hasLocalBlob = !!cachedAvailability[video.id];
            return (
              <article
                key={video.id}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold text-[#121417] leading-snug">
                      {video.title}
                    </h2>
                    <button
                      type="button"
                      disabled={deletingId === video.id}
                      onClick={() => handleDelete(video.id)}
                      aria-label={`Futa ${video.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5B6068] hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5B6068]">
                    <span>{getEmotionLabel(video.emotion)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{video.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span>{video.quality}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{Math.round(video.durationSec)}s</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Masalio {video.creditsUsed}</span>
                    <span aria-hidden="true">·</span>
                    <span>{video.imageCount > 0 ? `Picha ${video.imageCount}` : 'Bila picha'}</span>
                  </div>

                  <p className="mt-3 text-sm text-[#363A40] line-clamp-3 leading-relaxed">
                    {video.scriptText}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E6E2DA] flex flex-wrap items-center gap-2">
                  {hasLocalBlob ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(video)}
                        className="flex-1 min-h-[44px] rounded-xl bg-[#121417] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#23272D] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 shrink-0" />
                        <span>Tazama</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadCached(video)}
                        className="min-h-[44px] rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-4 py-2 text-xs sm:text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Hifadhi</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRecreateInStudio(video)}
                      className="flex-1 min-h-[44px] rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-4 py-2 text-xs sm:text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>Tengeneza Tena</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {previewVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E6E2DA] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-display text-base font-bold text-[#121417] truncate">
                {previewVideo.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="Funga video"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6068] hover:bg-[#F3F1EC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-[#121417]">
              <video
                src={previewVideo.url}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[65vh] mx-auto block"
              />
            </div>
            <a
              href={previewVideo.url}
              download={`mwangaza-znz.${previewVideo.fileExtension}`}
              className="mt-4 w-full min-h-[48px] rounded-xl bg-[#121417] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Hifadhi Kwenye Simu</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
