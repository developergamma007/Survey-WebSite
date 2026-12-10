"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  fetchSurveyAudioBlobUrl,
  fetchSurveyAudioUrl,
  hasSurveyAudio,
} from "@/lib/audioRecording";
import { claimFieldAudioPlayback, releaseFieldAudioPlayback } from "@/lib/fieldAudioSession";

type Props = {
  surveyId: number;
  hasAudio: boolean;
  /** Session length from survey start/end (seconds) — shown until audio metadata is loaded. */
  fallbackDurationSec?: number | null;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Browser WebM / presigned streams often report NaN or 0 until fully buffered. */
export function readPlaybackDuration(audio: HTMLAudioElement): number {
  const raw = audio.duration;
  if (Number.isFinite(raw) && raw > 0) return raw;
  if (audio.seekable.length > 0) {
    const end = audio.seekable.end(audio.seekable.length - 1);
    if (Number.isFinite(end) && end > 0) return end;
  }
  return 0;
}

function syncDuration(audio: HTMLAudioElement, setDuration: (n: number) => void) {
  const next = readPlaybackDuration(audio);
  if (next > 0) setDuration(next);
}

export function FieldRecordAudio({ surveyId, hasAudio, fallbackDurationSec = null }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const seekPaintRef = useRef<number | null>(null);
  const seekRafRef = useRef<number | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const blobLoadRef = useRef<Promise<string | null> | null>(null);

  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  const loadStreamSrc = useCallback(async (): Promise<boolean> => {
    if (src) return true;
    setLoading(true);
    setError(false);
    try {
      const url = await fetchSurveyAudioUrl(surveyId);
      setSrc(url);
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setLoading(false);
    }
  }, [surveyId, src]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [surveyId]);

  const ensureBlobSrc = useCallback(async (): Promise<boolean> => {
    if (blobUrlRef.current) {
      if (audioRef.current && audioRef.current.src !== blobUrlRef.current) {
        const resumeAt = audioRef.current.currentTime;
        const wasPlaying = !audioRef.current.paused;
        setSrc(blobUrlRef.current);
        await new Promise<void>((resolve) => {
          const el = audioRef.current;
          if (!el) {
            resolve();
            return;
          }
          const onReady = () => {
            el.removeEventListener("loadedmetadata", onReady);
            resolve();
          };
          el.addEventListener("loadedmetadata", onReady);
          el.load();
        });
        if (audioRef.current) {
          audioRef.current.currentTime = resumeAt;
          syncDuration(audioRef.current, setDuration);
          if (wasPlaying) {
            try {
              await audioRef.current.play();
            } catch {
              // ignore
            }
          }
        }
      }
      return true;
    }

    if (!blobLoadRef.current) {
      blobLoadRef.current = fetchSurveyAudioBlobUrl(surveyId)
        .then((url) => {
          blobUrlRef.current = url;
          return url;
        })
        .catch(() => null)
        .finally(() => {
          blobLoadRef.current = null;
        });
    }

    const url = await blobLoadRef.current;
    if (!url) {
      setError(true);
      return false;
    }

    const resumeAt = audioRef.current?.currentTime ?? 0;
    const wasPlaying = audioRef.current ? !audioRef.current.paused : false;
    setSrc(url);
    await new Promise<void>((resolve) => {
      const el = audioRef.current;
      if (!el) {
        resolve();
        return;
      }
      const onReady = () => {
        el.removeEventListener("loadedmetadata", onReady);
        resolve();
      };
      el.addEventListener("loadedmetadata", onReady);
      el.load();
    });
    if (audioRef.current) {
      audioRef.current.currentTime = resumeAt;
      syncDuration(audioRef.current, setDuration);
      if (wasPlaying) {
        try {
          await audioRef.current.play();
        } catch {
          // ignore
        }
      }
    }
    return true;
  }, [surveyId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !src) return;

    const onTime = () => {
      if (!draggingRef.current) setCurrent(audio.currentTime);
    };
    const onMeta = () => syncDuration(audio, setDuration);
    const onProgress = () => syncDuration(audio, setDuration);
    const onEnded = () => {
      setPlaying(false);
      setCurrent(0);
      releaseFieldAudioPlayback(surveyId);
    };
    const onPlay = () => {
      claimFieldAudioPlayback(surveyId, () => {
        audio.pause();
        setPlaying(false);
      });
      setPlaying(true);
    };
    const onPause = () => {
      setPlaying(false);
      releaseFieldAudioPlayback(surveyId);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onMeta);
    audio.addEventListener("progress", onProgress);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    syncDuration(audio, setDuration);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onMeta);
      audio.removeEventListener("progress", onProgress);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [src, surveyId]);

  useEffect(() => {
    return () => {
      releaseFieldAudioPlayback(surveyId);
    };
  }, [surveyId]);

  const seekDurationSec = useCallback(
    (audio: HTMLAudioElement) =>
      readPlaybackDuration(audio) ||
      duration ||
      (fallbackDurationSec != null && fallbackDurationSec > 0 ? fallbackDurationSec : 0),
    [duration, fallbackDurationSec],
  );

  const paintSeekPosition = useCallback((next: number) => {
    seekPaintRef.current = next;
    if (typeof requestAnimationFrame === "undefined") {
      setCurrent(next);
      return;
    }
    if (seekRafRef.current != null) return;
    seekRafRef.current = requestAnimationFrame(() => {
      seekRafRef.current = null;
      const value = seekPaintRef.current;
      if (value != null) setCurrent(value);
    });
  }, []);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const audio = audioRef.current;
      const track = trackRef.current;
      if (!audio || !track) return;
      const dur = seekDurationSec(audio);
      if (dur <= 0) return;
      if (!src) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const next = ratio * dur;
      try {
        audio.currentTime = next;
      } catch {
        // Streaming WebM may reject seek until buffered; still move the scrubber.
      }
      paintSeekPosition(next);
    },
    [seekDurationSec, src, paintSeekPosition],
  );

  const togglePlay = async () => {
    let audio = audioRef.current;
    if (!audio) return;
    try {
      if (playing) {
        audio.pause();
        releaseFieldAudioPlayback(surveyId);
      } else {
        if (!src) {
          const okStream = await loadStreamSrc();
          if (!okStream) return;
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          });
          audio = audioRef.current;
          if (!audio) return;
        }
        if (readPlaybackDuration(audio) <= 0) {
          const ok = await ensureBlobSrc();
          if (!ok) {
            setError(true);
            return;
          }
          audio = audioRef.current;
          if (!audio) return;
        }
        const activeAudio = audio;
        claimFieldAudioPlayback(surveyId, () => {
          activeAudio.pause();
          setPlaying(false);
        });
        await activeAudio.play();
      }
    } catch {
      setError(true);
      releaseFieldAudioPlayback(surveyId);
    }
  };

  if (!hasAudio) {
    return (
      <span className="ps-field-records-badge is-muted" title="No audio file stored for this submission">
        Silent
      </span>
    );
  }

  if (error) {
    return (
      <div className="ps-audio-cell">
        <button
          type="button"
          className="ps-audio-play-btn is-error"
          onClick={() => {
            setError(false);
            setSrc(null);
            blobUrlRef.current = null;
            void togglePlay();
          }}
          title="Could not play audio — tap to try again"
        >
          <Play size={10} fill="currentColor" />
        </button>
        <span className="ps-audio-time text-red-600">Playback failed — retry</span>
      </div>
    );
  }

  const measuredDuration = duration > 0 ? duration : 0;
  const hintDuration =
    fallbackDurationSec != null && Number.isFinite(fallbackDurationSec) && fallbackDurationSec > 0
      ? fallbackDurationSec
      : 0;
  const timelineDuration = measuredDuration > 0 ? measuredDuration : hintDuration;
  const progress =
    timelineDuration > 0 ? Math.min(100, (current / timelineDuration) * 100) : 0;
  const totalLabel =
    measuredDuration > 0
      ? formatTime(measuredDuration)
      : hintDuration > 0
        ? formatTime(hintDuration)
        : "—";
  const durationTitle =
    measuredDuration > 0
      ? "Audio length"
      : hintDuration > 0
        ? "Survey session length (exact audio length loads when you press play)"
        : "Press play to load audio";

  return (
    <div className="ps-audio-cell">
      <audio ref={audioRef} preload={src ? "metadata" : "none"} src={src ?? undefined} className="ps-audio-hidden" />
      <button
        type="button"
        className={`ps-audio-play-btn${playing ? " is-playing" : ""}`}
        onClick={() => void togglePlay()}
        disabled={loading}
        aria-label={playing ? "Pause audio" : "Play audio"}
        aria-busy={loading}
      >
        {loading ? (
          <span className="ps-audio-play-spinner" aria-hidden />
        ) : playing ? (
          <Pause size={10} fill="currentColor" />
        ) : (
          <Play size={10} fill="currentColor" />
        )}
      </button>
      <div className="ps-audio-track-wrap">
        <div
          ref={trackRef}
          className="ps-audio-track"
          role="slider"
          aria-valuemin={0}
          aria-valuemax={timelineDuration || duration}
          aria-valuenow={current}
          aria-label="Audio position"
          tabIndex={0}
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.preventDefault();
            if (!src) {
              void loadStreamSrc();
              return;
            }
            draggingRef.current = true;
            trackRef.current?.setPointerCapture(e.pointerId);
            seekFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            seekFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            if (trackRef.current?.hasPointerCapture(e.pointerId)) {
              trackRef.current.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={(e) => {
            draggingRef.current = false;
            if (trackRef.current?.hasPointerCapture(e.pointerId)) {
              trackRef.current.releasePointerCapture(e.pointerId);
            }
          }}
          onKeyDown={(e) => {
            const audio = audioRef.current;
            if (!audio) return;
            const dur = seekDurationSec(audio);
            if (dur <= 0 || !src) return;
            const step = e.shiftKey ? 10 : 5;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              const next = Math.min(dur, audio.currentTime + step);
              audio.currentTime = next;
              setCurrent(next);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              const next = Math.max(0, audio.currentTime - step);
              audio.currentTime = next;
              setCurrent(next);
            }
          }}
        >
          <div className="ps-audio-track-fill" style={{ width: `${progress}%` }} />
          <div className="ps-audio-track-thumb" style={{ left: `${progress}%` }} />
        </div>
        <span className="ps-audio-time" title={durationTitle}>
          {formatTime(current)} / {totalLabel}
        </span>
      </div>
    </div>
  );
}

export { hasSurveyAudio };