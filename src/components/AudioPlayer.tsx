import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Generation } from "../types";
import { buildAudioFacts, formatPlaybackTime, formatRemainingTime, getTransportControls } from "../audioPlayer";

type PlaybackSnapshot = {
  currentTime: number;
  duration: number;
  playing: boolean;
};

export function AudioPlayer({ generation }: { generation: Generation }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playback, setPlayback] = useState<PlaybackSnapshot>({ currentTime: 0, duration: 0, playing: false });
  const hasDuration = playback.duration > 0;
  const progress = hasDuration ? Math.min((playback.currentTime / playback.duration) * 100, 100) : 0;
  const transport = getTransportControls(playback.playing);

  function sync(playing = playback.playing) {
    const audio = audioRef.current;
    if (!audio) return;
    setPlayback({
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      playing,
    });
  }

  function play() {
    audioRef.current?.play().catch(() => undefined);
  }

  function pause() {
    audioRef.current?.pause();
  }

  function seek(value: number) {
    if (!audioRef.current || !Number.isFinite(value)) return;
    audioRef.current.currentTime = value;
    sync();
  }

  return (
    <div className="audio-player">
      <audio
        ref={audioRef}
        preload="metadata"
        src={generation.audio.url}
        onLoadedMetadata={() => sync(false)}
        onDurationChange={() => sync(playback.playing)}
        onTimeUpdate={() => sync(playback.playing)}
        onPlay={() => sync(true)}
        onPause={() => sync(false)}
        onEnded={() => sync(false)}
      />
      <div className="transport-controls">
        <button type="button" className="transport-button primary" onClick={play} disabled={transport.playDisabled} aria-label={`Play ${generation.title}`}>
          <Play size={17} />
        </button>
        <button type="button" className="transport-button" onClick={pause} disabled={transport.pauseDisabled} aria-label={`Pause ${generation.title}`}>
          <Pause size={17} />
        </button>
        <span>{transport.statusLabel}</span>
      </div>
      <div className="playback-timeline">
        <span className="timecode">{formatPlaybackTime(playback.currentTime)}</span>
        <input
          className="seek-slider"
          type="range"
          min={0}
          max={playback.duration || 0}
          step={0.1}
          value={hasDuration ? Math.min(playback.currentTime, playback.duration) : 0}
          disabled={!hasDuration}
          aria-label={`Seek ${generation.title}`}
          onChange={(event) => seek(Number(event.target.value))}
          style={{ "--progress": `${progress}%` } as CSSProperties}
        />
        <span className="timecode">{formatRemainingTime(playback.currentTime, playback.duration)}</span>
      </div>
      <div className="audio-facts">
        {buildAudioFacts(generation, playback.duration).map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
      </div>
    </div>
  );
}
