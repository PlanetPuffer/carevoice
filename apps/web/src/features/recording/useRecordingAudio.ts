import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import { apiBlob } from "@/lib/api";

/** Only one recording plays at a time across the page. */
let playingElement: HTMLAudioElement | null = null;

/**
 * Plays a recording's audio. The audio endpoint needs the bearer token, so the file is fetched as a
 * blob on first play and served to the <audio> element from an object URL.
 */
export function useRecordingAudio(recordingId: number, knownDuration: number | null = null) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const pendingStart = useRef<number | null>(null);
  const [requested, setRequested] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(knownDuration ?? 0);

  const blob = useQuery({
    queryKey: ["recording-audio", recordingId],
    queryFn: () => apiBlob(`/recordings/${recordingId}/audio`),
    enabled: requested,
    staleTime: Infinity,
    gcTime: 60_000,
  });

  useEffect(() => {
    if (!blob.data) return;
    const url = URL.createObjectURL(blob.data);
    setSrc(url);
    return () => {
      URL.revokeObjectURL(url);
      setSrc(null);
    };
  }, [blob.data]);

  const playFrom = useCallback(
    (seconds?: number) => {
      const audio = audioRef.current;
      if (src && audio) {
        if (seconds !== undefined) audio.currentTime = seconds;
        void audio.play().catch(() => setPlaying(false));
        return;
      }
      pendingStart.current = seconds ?? time;
      if (seconds !== undefined) setTime(seconds);
      setRequested(true);
      if (blob.isError) void blob.refetch();
    },
    [src, time, blob],
  );

  const pause = useCallback(() => audioRef.current?.pause(), []);

  const seek = useCallback(
    (seconds: number) => {
      setTime(seconds);
      if (src && audioRef.current) audioRef.current.currentTime = seconds;
    },
    [src],
  );

  const audioProps = {
    ref: audioRef,
    src: src ?? undefined,
    preload: "auto" as const,
    onLoadedMetadata: (event: SyntheticEvent<HTMLAudioElement>) => {
      const audio = event.currentTarget;
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
      if (pendingStart.current !== null) {
        audio.currentTime = pendingStart.current;
        pendingStart.current = null;
        void audio.play().catch(() => setPlaying(false));
      }
    },
    onTimeUpdate: (event: SyntheticEvent<HTMLAudioElement>) => setTime(event.currentTarget.currentTime),
    onPlay: (event: SyntheticEvent<HTMLAudioElement>) => {
      if (playingElement && playingElement !== event.currentTarget) playingElement.pause();
      playingElement = event.currentTarget;
      setPlaying(true);
    },
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    // A new source resets the element without a pause event.
    onEmptied: () => setPlaying(false),
  };

  return {
    audioProps,
    loading: requested && blob.isFetching,
    error: blob.error,
    playing,
    time,
    duration,
    playFrom,
    pause,
    seek,
  };
}

export type RecordingAudio = ReturnType<typeof useRecordingAudio>;
