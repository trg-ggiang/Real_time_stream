import { useEffect, useRef, useState } from 'react';
import { ConnectionState, RoomEvent, type Room } from 'livekit-client';
import { higherPressure, type MediaPressure } from './use-meeting-load';

const attribute = 'unicircleMediaPressure';
const heartbeatInterval = 9_000;
const reportLifetime = 24_000;

export function summarizeRoomPressure(votes: readonly MediaPressure[]): MediaPressure {
  const quorum = Math.max(3, Math.ceil(votes.length / 2));
  if (votes.filter(vote => vote === 'severe').length >= quorum) return 'severe';
  if (votes.filter(vote => vote === 'severe' || vote === 'degraded').length >= quorum) return 'degraded';
  return 'unknown';
}

function readPressure(value?: string): MediaPressure {
  const status = value?.split(':')[0];
  return status === 'healthy' || status === 'degraded' || status === 'severe' ? status : 'unknown';
}

export function useRoomMediaPressure(room: Room, localPressure: MediaPressure): MediaPressure {
  const [pressure, setPressure] = useState<MediaPressure>('unknown');
  const local = useRef(localPressure);
  useEffect(() => { local.current = localPressure; }, [localPressure]);

  useEffect(() => {
    const reports = new Map<string, { pressure: MediaPressure; receivedAt: number }>();
    let publishing = false;
    let sequence = 0;
    const summarize = () => {
      const now = Date.now();
      const votes = new Map([[room.localParticipant.identity.split(':')[0], local.current]]);
      for (const identity of room.remoteParticipants.keys()) {
        const userId = identity.split(':')[0];
        const report = reports.get(identity);
        const status = report && now - report.receivedAt <= reportLifetime ? report.pressure : 'unknown';
        votes.set(userId, higherPressure(votes.get(userId) ?? 'unknown', status));
      }
      setPressure(summarizeRoomPressure([...votes.values()]));
    };
    const receive = (changed: Record<string, string>, participant: { identity: string }) => {
      if (!(attribute in changed) || !room.remoteParticipants.has(participant.identity)) return;
      reports.set(participant.identity, { pressure: readPressure(changed[attribute]), receivedAt: Date.now() });
      summarize();
    };
    const remove = (participant: { identity: string }) => {
      reports.delete(participant.identity);
      summarize();
    };
    const publish = async () => {
      summarize();
      if (publishing || room.state !== ConnectionState.Connected ||
          !room.localParticipant.permissions?.canUpdateMetadata) return;
      publishing = true;
      try {
        await room.localParticipant.setAttributes({ [attribute]: `${local.current}:${Date.now()}:${++sequence}` });
      } catch {
        // Local mitigation continues while a heartbeat cannot be sent.
      } finally {
        publishing = false;
      }
    };
    room.on(RoomEvent.ParticipantAttributesChanged, receive);
    room.on(RoomEvent.ParticipantDisconnected, remove);
    const timer = window.setInterval(() => void publish(), heartbeatInterval);
    return () => {
      room.off(RoomEvent.ParticipantAttributesChanged, receive);
      room.off(RoomEvent.ParticipantDisconnected, remove);
      window.clearInterval(timer);
    };
  }, [room]);
  return pressure;
}
