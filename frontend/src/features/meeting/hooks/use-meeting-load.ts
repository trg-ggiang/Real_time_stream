import { useEffect, useState } from 'react';
import { ConnectionQuality, type Room } from 'livekit-client';
import type { MeetingMediaPolicy } from '../types';

export type MeetingLoad = 0 | 1 | 2 | 3;
export type MediaPressure = 'unknown' | 'healthy' | 'degraded' | 'severe';
type VideoSample = { timestamp: number; received: number; lost: number; frozen: number };
type AudioSample = { received: number; lost: number; concealed: number; total: number; jitter: number };

const defaultPolicy: MeetingMediaPolicy = {
  focusParticipants: 5,
  reducedParticipants: 12,
  reducedCameras: 6,
  essentialParticipants: 20,
  essentialCameras: 10,
};

export function classifyMeetingLoad(
  participants: number,
  cameras: number,
  quality: ConnectionQuality,
  policy = defaultPolicy,
  pressure: MediaPressure = 'unknown',
  audio: MediaPressure = 'unknown',
  room: MediaPressure = 'unknown',
): MeetingLoad {
  const crowded = participants >= policy.reducedParticipants || cameras >= policy.reducedCameras;
  const veryCrowded = participants >= policy.essentialParticipants || cameras >= policy.essentialCameras;
  if (quality === ConnectionQuality.Lost || audio === 'severe' || (veryCrowded && (pressure === 'severe' || room === 'severe'))) return 3;
  if (quality === ConnectionQuality.Poor || audio === 'degraded'
      || (crowded && (pressure === 'degraded' || pressure === 'severe' || room === 'degraded' || room === 'severe'))) return 2;
  return participants >= policy.focusParticipants ? 1 : 0;
}

export function compareVideoSamples(previous: VideoSample, current: VideoSample): MediaPressure {
  const received = current.received - previous.received;
  const lost = Math.max(0, current.lost - previous.lost);
  const seconds = (current.timestamp - previous.timestamp) / 1000;
  if (received < 0 || seconds <= 0) return 'unknown';
  const loss = received + lost >= 100 ? lost / (received + lost) : 0;
  const frozen = Math.max(0, current.frozen - previous.frozen) / seconds;
  if (loss >= 0.08 || frozen >= 0.2) return 'severe';
  if (loss >= 0.03 || frozen >= 0.08) return 'degraded';
  return received + lost >= 100 ? 'healthy' : 'unknown';
}

const pressureRank = { unknown: 0, healthy: 1, degraded: 2, severe: 3 };

export function higherPressure(left: MediaPressure, right: MediaPressure): MediaPressure {
  return pressureRank[right] > pressureRank[left] ? right : left;
}

export function compareAudioSamples(previous: AudioSample, current: AudioSample): MediaPressure {
  const received = current.received - previous.received;
  const lost = Math.max(0, current.lost - previous.lost);
  const total = current.total - previous.total;
  if (received < 0 || (received + lost < 30 && total <= 0)) return 'unknown';
  const loss = received + lost >= 30 ? lost / (received + lost) : 0;
  const concealment = total > 0 ? Math.max(0, current.concealed - previous.concealed) / total : 0;
  if (loss >= 0.08 || concealment >= 0.12 || current.jitter >= 0.06) return 'severe';
  if (loss >= 0.03 || concealment >= 0.05 || current.jitter >= 0.03) return 'degraded';
  return 'healthy';
}

export function classifyNetworkRtt(seconds: number): MediaPressure {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'unknown';
  if (seconds >= 0.6) return 'severe';
  return seconds >= 0.3 ? 'degraded' : 'healthy';
}

export function useInboundMediaPressure(room: Room) {
  const [pressure, setPressure] = useState<{ video: MediaPressure; audio: MediaPressure; network: MediaPressure }>(
    { video: 'unknown', audio: 'unknown', network: 'unknown' },
  );
  useEffect(() => {
    let disposed = false;
    let sampling = false;
    let previousVideo = new Map<string, VideoSample>();
    let previousAudio = new Map<string, AudioSample>();

    async function sample() {
      if (sampling) return;
      sampling = true;
      const nextVideo = new Map<string, VideoSample>();
      const nextAudio = new Map<string, AudioSample>();
      let video: MediaPressure = 'unknown';
      let audio: MediaPressure = 'unknown';
      let network: MediaPressure = 'unknown';
      try {
        const tracks = Array.from(room.remoteParticipants.values()).flatMap(participant =>
          Array.from(participant.trackPublications.values()).filter(publication =>
            !publication.isMuted && publication.track));
        const reports = await Promise.allSettled(tracks.map(publication => publication.track?.getRTCStatsReport()));
        reports.forEach((report, index) => {
          if (report.status !== 'fulfilled') return;
          report.value?.forEach(entry => {
            if (entry.type === 'transport' && entry.selectedCandidatePairId) {
              const pair = report.value?.get(entry.selectedCandidatePairId);
              network = higherPressure(network, classifyNetworkRtt(pair?.currentRoundTripTime));
            }
            if (entry.type !== 'inbound-rtp') return;
            const key = `${tracks[index].trackSid}:${entry.id}`;
            const received = entry.packetsReceived ?? 0;
            const lost = entry.packetsLost ?? 0;
            const kind = entry.kind ?? entry.mediaType;
            if (kind === 'video') {
              const current = { timestamp: entry.timestamp, received, lost, frozen: entry.totalFreezesDuration ?? 0 };
              nextVideo.set(key, current);
              const before = previousVideo.get(key);
              if (before) video = higherPressure(video, compareVideoSamples(before, current));
            } else if (kind === 'audio') {
              const current = { received, lost, concealed: entry.concealedSamples ?? 0,
                total: entry.totalSamplesReceived ?? 0, jitter: entry.jitter ?? 0 };
              nextAudio.set(key, current);
              const before = previousAudio.get(key);
              if (before) audio = higherPressure(audio, compareAudioSamples(before, current));
            }
          });
        });
        previousVideo = nextVideo;
        previousAudio = nextAudio;
        if (!disposed) setPressure(current => current.video === video && current.audio === audio && current.network === network
          ? current : { video, audio, network });
      } finally {
        sampling = false;
      }
    }

    const timer = window.setInterval(() => void sample(), 3_000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [room]);
  return pressure;
}

export function useMeetingLoad(target: MeetingLoad): MeetingLoad {
  const [level, setLevel] = useState(target);
  useEffect(() => {
    if (target === level) return;
    const delay = target > level ? 5_000 : 30_000;
    const timer = window.setTimeout(() => setLevel(target), delay);
    return () => window.clearTimeout(timer);
  }, [target, level]);
  return level;
}
