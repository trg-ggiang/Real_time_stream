// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MeetingMediaLayout } from './MeetingMediaLayout';
import { ConnectionQuality } from 'livekit-client';
import { classifyMeetingLoad, classifyNetworkRtt, compareAudioSamples, compareVideoSamples } from '../hooks/use-meeting-load';
import { summarizeRoomPressure } from '../hooks/use-room-media-pressure';

const media = vi.hoisted(() => {
  const cameras = Array.from({ length: 10 }, (_, index) => ({
    participant: { identity: String(index), isLocal: index === 0 },
    publication: { isMuted: index !== 7 },
  }));
  return { cameras, quality: 'good', room: {
    localParticipant: { identity: 'local' }, remoteParticipants: new Map(), on: vi.fn(), off: vi.fn(),
  } };
});

vi.mock('./ScreenShareStage', () => ({ ScreenShareStage: () => null }));
vi.mock('@livekit/components-react', () => {
  function Tracks({ tracks }: { tracks: typeof media.cameras }) {
    return <>{tracks.map(track => <div key={track.participant.identity}>Camera {track.participant.identity}</div>)}</>;
  }
  return {
    useLocalParticipant: () => ({ localParticipant: media.cameras[0].participant }),
    useRoomContext: () => media.room,
    useConnectionQualityIndicator: () => ({ quality: media.quality }),
    useTracks: (sources: unknown[]) => typeof sources[0] === 'object' ? media.cameras : [],
    useSpeakingParticipants: () => [media.cameras[7].participant],
    GridLayout: Tracks,
    TrackLoop: Tracks,
  };
});

it('requires stream degradation before reducing video in a crowded room', () => {
  expect(classifyMeetingLoad(20, 10, ConnectionQuality.Good, undefined, 'healthy')).toBe(1);
  expect(classifyMeetingLoad(12, 6, ConnectionQuality.Good, undefined, 'degraded')).toBe(2);
  expect(classifyMeetingLoad(20, 10, ConnectionQuality.Good, undefined, 'severe')).toBe(3);
  expect(classifyMeetingLoad(3, 2, ConnectionQuality.Lost)).toBe(3);
});

it('uses packet and freeze deltas for each stream', () => {
  const before = { timestamp: 1_000, received: 10_000, lost: 400, frozen: 10 };
  const current = { timestamp: 4_000, received: 10_100, lost: 400, frozen: 10 };
  expect(compareVideoSamples(before, current)).toBe('healthy');
  expect(compareVideoSamples(before, { ...current, lost: 405 })).toBe('degraded');
  expect(compareVideoSamples(before, { ...current, frozen: 11 })).toBe('severe');
  expect(compareVideoSamples(before, { ...current, received: 8 })).toBe('unknown');
});

it('prioritizes audio when loss, concealment or jitter worsens', () => {
  const previous = { received: 100, lost: 10, total: 1000, concealed: 100, jitter: 0 };
  const current = { received: 200, lost: 10, total: 2000, concealed: 100, jitter: 0.01 };
  expect(compareAudioSamples(previous, current)).toBe('healthy');
  expect(compareAudioSamples(previous, { ...current, lost: 15 })).toBe('degraded');
  expect(compareAudioSamples(previous, { ...current, concealed: 230 })).toBe('severe');
  expect(compareAudioSamples(previous, { ...current, jitter: 0.07 })).toBe('severe');
  expect(classifyMeetingLoad(3, 2, ConnectionQuality.Good, undefined, 'healthy', 'severe')).toBe(3);
  expect(classifyNetworkRtt(0.35)).toBe('degraded');
});

it('requires several independent reports before identifying shared pressure', () => {
  expect(summarizeRoomPressure(['severe', 'unknown', 'healthy'])).toBe('unknown');
  expect(summarizeRoomPressure(['severe', 'degraded', 'degraded', 'healthy', 'unknown'])).toBe('degraded');
  expect(summarizeRoomPressure(['severe', 'severe', 'severe', 'healthy', 'unknown'])).toBe('severe');
  expect(summarizeRoomPressure(['severe', 'severe', 'severe', 'healthy', 'unknown', 'unknown', 'unknown'])).toBe('unknown');
});

it('shows the active speaker within four tiles and lets the viewer return to the grid', () => {
  render(<MeetingMediaLayout><div /></MeetingMediaLayout>);
  expect(screen.getAllByText(/^Camera /)).toHaveLength(4);
  expect(screen.getByText('Camera 7')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Xem dạng lưới' }));
  expect(screen.getAllByText(/^Camera /)).toHaveLength(10);
  fireEvent.click(screen.getByRole('button', { name: 'Ưu tiên người nói' }));
  expect(screen.getAllByText(/^Camera /)).toHaveLength(4);
  cleanup();
});

it('requires sustained pressure to reduce camera tiles and recovers after 30 seconds', () => {
  vi.useFakeTimers();
  try {
    const tile = <div />;
    const { rerender } = render(<MeetingMediaLayout>{tile}</MeetingMediaLayout>);
    media.quality = 'poor';
    rerender(<MeetingMediaLayout>{tile}</MeetingMediaLayout>);
    act(() => vi.advanceTimersByTime(4_999));
    expect(screen.getAllByText(/^Camera /)).toHaveLength(4);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getAllByText(/^Camera /)).toHaveLength(2);
    media.quality = 'good';
    rerender(<MeetingMediaLayout>{tile}</MeetingMediaLayout>);
    act(() => vi.advanceTimersByTime(29_999));
    expect(screen.getAllByText(/^Camera /)).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getAllByText(/^Camera /)).toHaveLength(4);
  } finally {
    cleanup();
    media.quality = 'good';
    vi.useRealTimers();
  }
});
