export interface MeetingMediaPolicy {
  focusParticipants: number;
  reducedParticipants: number;
  reducedCameras: number;
  essentialParticipants: number;
  essentialCameras: number;
}

export interface JoinCredentials {
  mediaPolicy?: MeetingMediaPolicy;
  role?: 'host' | 'moderator' | 'participant';
  hostUserId?: string;
  serverUrl: string;
  participantIdentity: string;
  roomName: string;
  token: string;
  sessionId?: string;
}
