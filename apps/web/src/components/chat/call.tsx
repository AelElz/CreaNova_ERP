'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff } from 'lucide-react';
import { toast } from 'sonner';
import { useSocketCtx, useSocketEvent } from '@/lib/socket';
import { useMe } from '@/lib/session';
import type { UserMini } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';
import { tr } from '@/lib/i18n';

export type CallParticipant = { socketId: string; id: string; name: string; username: string; avatarKey: string | null; muted?: boolean; video?: boolean };
type Peer = { pc: RTCPeerConnection; stream: MediaStream | null; user?: Partial<UserMini> };

// STUN finds a route between browsers. Production across the internet also needs a TURN server
// (e.g. coturn on the VPS) — set NEXT_PUBLIC_ICE_SERVERS to a JSON array of RTCIceServer.
function iceServers(): RTCIceServer[] {
  try {
    if (process.env.NEXT_PUBLIC_ICE_SERVERS) return JSON.parse(process.env.NEXT_PUBLIC_ICE_SERVERS);
  } catch {}
  return [{ urls: 'stun:stun.l.google.com:19302' }];
}

/**
 * Mesh WebRTC call bound to one channel. Signaling goes through the Socket.IO gateway.
 *
 * Media rules (so the Mac camera light is only on when the camera is really used):
 *  - a voice call opens the microphone only;
 *  - every connection gets a video "slot" from the start, so the camera (or a shared screen)
 *    can be plugged in / pulled out with replaceTrack — no renegotiation;
 *  - turning the camera off STOPS the camera track (hardware released, light off);
 *  - leaving the call stops every track.
 */
export function useCall(channelId: string) {
  const { socket } = useSocketCtx();
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [inCall, setInCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const peersRef = useRef<Record<string, Peer & { videoSender?: RTCRtpSender }>>({});
  const localRef = useRef<MediaStream | null>(null); // mic (+ camera when on)
  const camRef = useRef<MediaStreamTrack | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const mutedRef = useRef(false);

  const sync = () => setPeers({ ...peersRef.current });
  const refreshLocal = () => setLocal(localRef.current ? new MediaStream(localRef.current.getTracks()) : null);
  /** The track that should go out on the video slot right now. */
  const outgoingVideo = () => screenRef.current?.getVideoTracks()[0] ?? camRef.current ?? null;

  useSocketEvent<{ channelId: string; participants: CallParticipant[] }>('call:participants', (d) => {
    if (d.channelId === channelId) setParticipants(d.participants);
  });

  const makePeer = useCallback((remoteId: string, initiator: boolean) => {
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const entry: Peer & { videoSender?: RTCRtpSender } = { pc, stream: null };
    if (initiator && localRef.current) {
      localRef.current.getAudioTracks().forEach((t) => pc.addTrack(t, localRef.current!));
      entry.videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
      const v = outgoingVideo();
      if (v) entry.videoSender.replaceTrack(v);
    }
    pc.onicecandidate = (e) => e.candidate && socket?.emit('call:signal', { to: remoteId, channelId, data: { type: 'ice', candidate: e.candidate } });
    pc.ontrack = (e) => {
      const cur = peersRef.current[remoteId];
      if (!cur) return;
      const stream = cur.stream ?? new MediaStream();
      if (!stream.getTracks().includes(e.track)) stream.addTrack(e.track);
      cur.stream = stream;
      sync();
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) {
        delete peersRef.current[remoteId];
        sync();
      }
    };
    peersRef.current[remoteId] = entry;
    sync();
    return entry;
  }, [socket, channelId]);

  useSocketEvent<{ from: string; user: UserMini; channelId: string; data: any }>('call:signal', async ({ from, user, channelId: cid, data }) => {
    if (cid !== channelId || !localRef.current) return;
    const peer = peersRef.current[from];
    if (data.type === 'offer') {
      const entry = peer ?? makePeer(from, false);
      entry.user = user;
      const { pc } = entry;
      await pc.setRemoteDescription(data.sdp);
      // reuse the transceivers the offer created: mic on the audio one, our video slot on the video one
      localRef.current.getAudioTracks().forEach((t) => pc.addTrack(t, localRef.current!));
      const vt = pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video');
      if (vt) {
        vt.direction = 'sendrecv';
        entry.videoSender = vt.sender;
        const v = outgoingVideo();
        if (v) await vt.sender.replaceTrack(v);
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket?.emit('call:signal', { to: from, channelId, data: { type: 'answer', sdp: pc.localDescription } });
      sync();
    } else if (data.type === 'answer' && peer) {
      peer.user = user;
      await peer.pc.setRemoteDescription(data.sdp);
    } else if (data.type === 'ice' && peer) {
      await peer.pc.addIceCandidate(data.candidate).catch(() => undefined);
    }
  });

  useSocketEvent<{ channelId: string; socketId: string }>('call:left', ({ channelId: cid, socketId }) => {
    if (cid !== channelId) return;
    peersRef.current[socketId]?.pc.close();
    delete peersRef.current[socketId];
    sync();
  });

  const pushVideo = () => {
    const v = outgoingVideo();
    Object.values(peersRef.current).forEach((p) => p.videoSender?.replaceTrack(v).catch(() => undefined));
  };
  const emitState = (m = mutedRef.current, video = !!camRef.current || !!screenRef.current) => socket?.emit('call:state', { channelId, muted: m, video });

  async function cameraOn() {
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
      camRef.current = cam.getVideoTracks()[0];
      localRef.current?.addTrack(camRef.current);
      setVideoOn(true);
      pushVideo();
      refreshLocal();
      emitState();
      return true;
    } catch {
      toast.error(tr('Camera access is blocked or no camera was found'));
      return false;
    }
  }
  function cameraOff() {
    const cam = camRef.current;
    if (cam) {
      cam.stop(); // releases the camera — the green light turns off
      localRef.current?.removeTrack(cam);
    }
    camRef.current = null;
    setVideoOn(false);
    pushVideo();
    refreshLocal();
    emitState();
  }

  const join = useCallback(async (withVideo: boolean) => {
    if (!socket || localRef.current) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast.error(tr('Microphone access is blocked — allow it in the browser to join the call'));
      return;
    }
    localRef.current = stream;
    mutedRef.current = false;
    setMuted(false);
    if (withVideo) await cameraOn();
    refreshLocal();
    socket.emit('call:join', { channelId, video: !!camRef.current }, async (res: { ok: boolean; peers?: string[]; error?: string }) => {
      if (!res?.ok) {
        toast.error(res?.error ?? tr('Could not join the call'));
        stopAll();
        return;
      }
      setInCall(true);
      for (const remote of res.peers ?? []) {
        const { pc } = makePeer(remote, true);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:signal', { to: remote, channelId, data: { type: 'offer', sdp: pc.localDescription } });
      }
    });
  }, [socket, channelId, makePeer]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopAll() {
    localRef.current?.getTracks().forEach((t) => t.stop());
    camRef.current?.stop();
    screenRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    camRef.current = null;
    screenRef.current = null;
    setLocal(null);
    setVideoOn(false);
    setSharing(false);
  }

  const leave = useCallback(() => {
    socket?.emit('call:leave', { channelId });
    Object.values(peersRef.current).forEach((p) => p.pc.close());
    peersRef.current = {};
    sync();
    stopAll();
    setInCall(false);
  }, [socket, channelId]); // eslint-disable-line react-hooks/exhaustive-deps

  // leaving the page / closing the tab ends the call and frees mic + camera
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    const onUnload = () => leaveRef.current();
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      if (localRef.current) leaveRef.current();
    };
  }, [channelId]);

  const toggleMute = () => {
    const next = !mutedRef.current;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    mutedRef.current = next;
    setMuted(next);
    emitState(next);
  };
  const toggleVideo = () => (camRef.current ? cameraOff() : cameraOn());
  const toggleShare = async () => {
    if (screenRef.current) {
      screenRef.current.getTracks().forEach((t) => t.stop());
      screenRef.current = null;
      setSharing(false);
      pushVideo();
      emitState();
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = screen;
      const track = screen.getVideoTracks()[0];
      track.onended = () => { screenRef.current = null; setSharing(false); pushVideo(); emitState(); };
      setSharing(true);
      pushVideo();
      emitState();
    } catch {}
  };

  return { participants, inCall, join, leave, muted, videoOn, sharing, toggleMute, toggleVideo, toggleShare, local, peers, screen: sharing ? screenRef.current : null };
}

function Tile({ stream, user, isLocal, muted, video }: { stream: MediaStream | null; user: Partial<UserMini> & { name?: string }; isLocal?: boolean; muted?: boolean; video?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  // simple active-speaker detection
  useEffect(() => {
    if (!stream || !stream.getAudioTracks().length) return;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const t = setInterval(() => {
      an.getByteFrequencyData(buf);
      setSpeaking(buf.reduce((s, v) => s + v, 0) / buf.length > 18);
    }, 200);
    return () => { clearInterval(t); ctx.close(); };
  }, [stream]);
  const showVideo = !!stream && video === true && stream.getVideoTracks().some((t) => t.readyState === 'live');
  return (
    <div className={cn('relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-[#111315] ring-2 transition', speaking && !muted ? 'ring-emerald-500' : 'ring-transparent')}>
      <video ref={ref} autoPlay playsInline muted={isLocal} className={cn('h-full w-full object-cover', !showVideo && 'hidden', isLocal && 'scale-x-[-1]')} />
      {!showVideo && user.id && <Avatar user={{ id: user.id, name: user.name ?? '?', avatarKey: user.avatarKey ?? null }} size={64} className="ring-0" />}
      <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-md bg-black/60 px-2 py-0.5 text-[12px] font-medium text-white">
        {muted && <MicOff className="h-3 w-3 text-red-400" />}{user.name}{isLocal && ' (you)'}
      </span>
    </div>
  );
}

export function CallStage({ call }: { call: ReturnType<typeof useCall> }) {
  const me = useMe();
  const meta = (socketId: string) => call.participants.find((p) => p.socketId === socketId);
  const tiles = Object.entries(call.peers);
  const count = tiles.length + 1;
  return (
    <div className="border-b border-line bg-[#0b0c0d] p-3">
      <div className={cn('mx-auto grid max-w-5xl gap-2', count <= 1 ? 'max-w-md grid-cols-1' : count === 2 ? 'grid-cols-2' : count <= 4 ? 'grid-cols-2' : 'grid-cols-3')}>
        <Tile stream={call.screen ?? call.local} user={me} isLocal={!call.screen} muted={call.muted} video={call.videoOn || call.sharing} />
        {tiles.map(([sid, p]) => {
          const m = meta(sid);
          return <Tile key={sid} stream={p.stream} user={m ?? p.user ?? { name: tr('Connecting…') }} muted={m?.muted} video={m?.video} />;
        })}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        <CallBtn onClick={call.toggleMute} active={!call.muted} label={call.muted ? tr('Unmute') : tr('Mute')}>{call.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</CallBtn>
        <CallBtn onClick={call.toggleVideo} active={call.videoOn} label={call.videoOn ? tr('Turn camera off') : tr('Turn camera on')}>{call.videoOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</CallBtn>
        <CallBtn onClick={call.toggleShare} active={call.sharing} label={call.sharing ? tr('Stop sharing') : tr('Share screen')}><MonitorUp className="h-5 w-5" /></CallBtn>
        <button onClick={call.leave} className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-[13px] font-semibold text-white hover:bg-red-700" aria-label={tr('Leave call')}><PhoneOff className="h-5 w-5" />{tr('Leave')}</button>
      </div>
    </div>
  );
}

function CallBtn({ onClick, active, label, children }: { onClick: () => void; active: boolean; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex h-11 w-11 items-center justify-center rounded-full transition', active ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-white text-black hover:bg-white/90')}>
      {children}
    </button>
  );
}
