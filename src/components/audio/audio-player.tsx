"use client";

import * as React from "react";
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

interface AudioPlayerProps {
  src: string;
  downloadUrl?: string;
  title?: string;
  initialDuration?: number;
  autoPlay?: boolean;
  compact?: boolean;
  className?: string;
}

export function AudioPlayer({
  src,
  downloadUrl,
  title,
  initialDuration = 0,
  autoPlay = false,
  compact = false,
  className,
}: AudioPlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(initialDuration);
  const [speedIdx, setSpeedIdx] = React.useState(1); // 1x
  const [audioError, setAudioError] = React.useState(false);

  React.useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = SPEEDS[speedIdx];
  }, [speedIdx]);

  React.useEffect(() => {
    const el = audioRef.current;
    if (!el || !autoPlay) return;
    el.play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  }, [src, autoPlay]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      setAudioError(false);
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setAudioError(true);
      }
    }
  };

  const skip = (deltaSeconds: number) => {
    const el = audioRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(el.duration || duration, el.currentTime + deltaSeconds));
    el.currentTime = next;
    setCurrentTime(next);
  };

  const seek = (value: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  const effectiveDuration = duration || initialDuration || 0;

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface p-3.5 shadow-subtle",
        compact && "p-2.5 rounded-xl bg-background",
        className
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onError={() => {
          setPlaying(false);
          setAudioError(true);
        }}
      />

      {title && !compact && (
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-foreground">
          <Volume2 className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="truncate">{title}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <Button
          variant="primary"
          size={compact ? "icon-sm" : "icon"}
          onClick={togglePlay}
          aria-label={playing ? "Pause audio" : "Play audio"}
        >
          {playing ? (
            <Pause className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
          )}
        </Button>

        {!compact && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Back 10 seconds"
            onClick={() => skip(-10)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        )}

        <div className="flex flex-1 items-center gap-2 min-w-0">
          <span className="w-9 text-right text-[11px] font-medium tabular-nums text-muted">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            aria-label="Seek audio"
            min={0}
            max={effectiveDuration || 1}
            step={0.1}
            value={Math.min(currentTime, effectiveDuration || 1)}
            onChange={(e) => seek(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-surface-muted accent-primary"
          />
          <span className="w-9 text-[11px] font-medium tabular-nums text-muted">
            {formatDuration(effectiveDuration)}
          </span>
        </div>

        {!compact && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Forward 10 seconds"
            onClick={() => skip(10)}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
        )}

        <button
          type="button"
          onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
          aria-label="Change playback speed"
          className="h-7 min-w-[42px] rounded-lg border border-border bg-background px-1.5 text-[11px] font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
        >
          {SPEEDS[speedIdx]}×
        </button>

        {downloadUrl && (
          <a
            href={downloadUrl}
            download={downloadUrl.startsWith("data:") ? "sunodocs-audio.mp3" : undefined}
            aria-label="Download audio"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-foreground transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {audioError && (
        <p className="mt-2 text-[11px] text-error-foreground">
          Audio playback failed. Click play to retry fetching a fresh stream.
        </p>
      )}
    </div>
  );
}
