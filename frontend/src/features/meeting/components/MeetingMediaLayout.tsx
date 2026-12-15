import { useEffect, useState, type ReactElement } from 'react';
import { GridLayout, TrackLoop, useConnectionQualityIndicator, useLocalParticipant, useRoomContext, useSpeakingParticipants, useTracks } from '@livekit/components-react';
import { ConnectionQuality, Track } from 'livekit-client';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { ScreenShareStage } from './ScreenShareStage';
import type { OpenTrackPictureInPicture } from '../hooks/use-meeting-picture-in-picture';
import { classifyMeetingLoad, higherPressure, useInboundMediaPressure, useMeetingLoad } from '../hooks/use-meeting-load';
import { useRoomMediaPressure } from '../hooks/use-room-media-pressure';
import type { MeetingMediaPolicy } from '../types';

const CAMERA_TILES_PER_PAGE = 3;

export function MeetingMediaLayout({ children, onPictureInPicture, mediaPolicy }: {
  children: ReactElement;
  onPictureInPicture?: OpenTrackPictureInPicture;
  mediaPolicy?: MeetingMediaPolicy;
}) {
  const cameras = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false });
  const screens = useTracks([Track.Source.ScreenShare], { onlySubscribed: false });
  const speakers = useSpeakingParticipants();
  const { localParticipant } = useLocalParticipant();
  const { quality } = useConnectionQualityIndicator({ participant: localParticipant });
  const room = useRoomContext();
  const media = useInboundMediaPressure(room);
  const videoAndNetwork = higherPressure(media.video, media.network);
  const connectionPressure = quality === ConnectionQuality.Lost ? 'severe' : quality === ConnectionQuality.Poor ? 'degraded' : 'unknown';
  const roomPressure = useRoomMediaPressure(room, higherPressure(higherPressure(videoAndNetwork, media.audio), connectionPressure));
  const activeCameraCount = cameras.filter(camera => camera.publication && !camera.publication.isMuted).length;
  const loadLevel = useMeetingLoad(classifyMeetingLoad(cameras.length, activeCameraCount, quality, mediaPolicy, videoAndNetwork, media.audio, roomPressure));
  const thumbnailCount = loadLevel === 3 ? 0 : loadLevel === 2 ? 1 : CAMERA_TILES_PER_PAGE;
  const presentationPageSize = Math.max(1, thumbnailCount);
  const [layout, setLayout] = useState<'focus' | 'grid'>('focus');
  const selfCamera = cameras.filter(track => track.participant.isLocal);
  const others = cameras.filter(track => !track.participant.isLocal);
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(others.length / presentationPageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleTracks = others.slice(currentPage * presentationPageSize, (currentPage + 1) * presentationPageSize);
  useEffect(() => setPage(current => Math.min(current, pageCount - 1)), [pageCount]);

  if (screens.length === 0) {
    if (loadLevel > 0 && cameras.length > 0) {
      const focus = speakers
        .map(speaker => cameras.find(camera => camera.participant === speaker))
        .find(camera => camera?.publication && !camera.publication.isMuted)
        ?? others.find(camera => camera.publication && !camera.publication.isMuted)
        ?? others[0]
        ?? cameras[0];
      const thumbnails = cameras.filter(camera => camera !== focus).slice(0, thumbnailCount);

      return <div className="meeting-layout-options">
        {loadLevel === 1 && <button type="button" className="lk-button" onClick={() => setLayout(current => current === 'focus' ? 'grid' : 'focus')}>
          {layout === 'focus' ? 'Xem dạng lưới' : 'Ưu tiên người nói'}
        </button>}
        {loadLevel >= 2 && <span role="status">{loadLevel === 3 ? 'Chỉ hiển thị camera chính' : 'Giảm số camera hiển thị'}</span>}
        {loadLevel === 1 && layout === 'grid'
          ? <div className="video-grid"><GridLayout tracks={cameras}>{children}</GridLayout></div>
          : <div className={`meeting-media-layout${thumbnails.length === 0 ? ' meeting-media-layout--presentation-only' : ''}`}>
            <div className="meeting-focus-camera"><TrackLoop tracks={[focus]}>{children}</TrackLoop></div>
            {thumbnails.length > 0 && <aside className="meeting-camera-sidebar" aria-label="Camera thành viên">
              <TrackLoop tracks={thumbnails}>{children}</TrackLoop>
            </aside>}
          </div>}
      </div>;
    }
    return <div className="video-grid"><GridLayout tracks={cameras}>{children}</GridLayout></div>;
  }

  const showCameraSidebar = loadLevel < 3 && (others.length > 0 || selfCamera.length > 0);
  const showSelfCamera = currentPage === 0 && selfCamera.length > 0 && (loadLevel < 2 || others.length === 0);
  return <div className={`meeting-media-layout${showCameraSidebar ? '' : ' meeting-media-layout--presentation-only'}`}>
    <ScreenShareStage onPictureInPicture={onPictureInPicture} />
    {showCameraSidebar && <aside className="meeting-camera-sidebar" aria-label="Camera trong phòng">
      {showSelfCamera ? <section className="meeting-self-camera" aria-label="Camera của bạn">
        <TrackLoop tracks={selfCamera}>{children}</TrackLoop>
      </section> : null}
      {others.length > 0 ? <>
        <section className="meeting-other-cameras" aria-label="Camera thành viên">
          <TrackLoop tracks={visibleTracks}>{children}</TrackLoop>
        </section>
        {pageCount > 1 ? <nav className="meeting-camera-pagination" aria-label="Phân trang camera thành viên">
        <button type="button" aria-label="Camera trang trước" title="Trang trước" disabled={page === 0}
          onClick={() => setPage(current => Math.max(0, current - 1))}><CaretLeft size={17} aria-hidden="true" /></button>
        <span aria-live="polite">{page + 1}/{pageCount}</span>
        <button type="button" aria-label="Camera trang sau" title="Trang sau" disabled={page >= pageCount - 1}
          onClick={() => setPage(current => Math.min(pageCount - 1, current + 1))}><CaretRight size={17} aria-hidden="true" /></button>
        </nav> : null}
      </> : null}
    </aside>}
  </div>;
}
