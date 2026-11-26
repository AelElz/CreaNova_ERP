'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff } from 'lucide-react';
import { toast } from 'sonner';
import { useSocketCtx, useSocketEvent } from '@/lib/socket';
import { useMe } from '@/lib/session';
import type { UserMini } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';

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

/** Mesh WebRTC call bound to one channel. Signaling goes through the Socket.IO gateway. */
export function useCall(channelId: string) {
  const { socket } = useSocketCtx();
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [inCall, setInCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const peersRef = useRef<Record<string, Peer>>({});
  const localRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);

  const sync = () => setPeers({ ...peersRef.current });

  useSocketEvent<{ channelId: string; participants: CallParticipant[] }>('call:participants', (d) => {
    if (d.channelId === channelId) setParticipants(d.participants);
  });

  const makePeer = useCallback((remoteId: string) => {
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current!));
    pc.onicecandidate = (e) => e.candidate && socket?.emit('call:signal', { to: remoteId, channelId, data: { type: 'ice', candidate: e.candidate } });
    pc.ontrack = (e) => {
      peersRef.current[remoteId] = { ...(peersRef.current[remoteId] ?? { pc }), pc, stream: e.streams[0] };
      sync();
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) {
        delete peersRef.current[remoteId];
        sync();
      }
    };
    peersRef.current[remoteId] = { pc, stream: null };
    sync();
    return pc;
  }, [socket, channelId]);

  useSocketEvent<{ from: string; user: UserMini; channelId: string; data: any }>('call:signal', async ({ from, user, channelId: cid, data }) => {
    if (cid !== channelId || !localRef.current) return;
    let peer = peersRef.current[from];
    if (data.type === 'offer') {
      const pc = peer?.pc ?? makePeer(from);
      peersRef.current[from].user = user;
      await pc.setRemoteDescription(data.sdp);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket?.emit('call:signal', { to: from, channelId, data: { type: 'answer', sdp: pc.localDescription } });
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

  const join = useCallback(async (withVideo: boolean) => {
    if (!socket) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: 640, height: 360 } });
      stream.getVideoTracks().forEach((t) => (t.enabled = withVideo));
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        withVideo = false;
      } catch {
        toast.error('Microphone access is blocked — allow it in the browser to join the call');
        return;
      }
    }
    localRef.current = stream;
    setLocal(stream);
    setVideoOn(withVideo && stream.getVideoTracks().length > 0);
    setMuted(false);
    socket.emit('call:join', { channelId, video: withVideo }, async (res: { ok: boolean; peers?: string[]; error?: string }) => {
      if (!res?.ok) {
        toast.error(res?.error ?? 'Could not join the call');
        stream.getTracks().forEach((t) => t.stop());
        localRef.current = null;
        setLocal(null);
        return;
      }
      setInCall(true);
      for (const remote of res.peers ?? []) {
        const pc = makePeer(remote);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:signal', { to: remote, channelId, data: { type: 'offer', sdp: pc.localDescription } });
      }
    });
  }, [socket, channelId, makePeer]);

  const leave = useCallback(() => {
    socket?.emit('call:leave', { channelId });
    Object.values(peersRef.current).forEach((p) => p.pc.close());
    peersRef.current = {};
    sync();
    localRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    setLocal(null);
    setInCall(false);
    setSharing(false);
  }, [socket, channelId]);

  useEffect(() => () => { if (localRef.current) leave(); }, [leave]);

  const toggleMute = () => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    socket?.emit('call:state', { channelId, muted: next, video: videoOn });
  };
  const toggleVideo = () => {
    const tracks = localRef.current?.getVideoTracks() ?? [];
    if (!tracks.length) return toast('No camera found');
    const next = !videoOn;
    tracks.forEach((t) => (t.enabled = next));
    setVideoOn(next);
    socket?.emit('call:state', { channelId, muted, video: next });
  };
  const toggleShare = async () => {
    const camTrack = localRef.current?.getVideoTracks()[0];
    if (!camTrack) return toast('Screen sharing needs a camera track — allow the camera first');
    const replace = (track: MediaStreamTrack) =>
      Object.values(peersRef.current).forEach((p) => p.pc.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(track));
    if (sharing) {
      screenRef.current?.getTracks().forEach((t) => t.stop());
      replace(camTrack);
      setSharing(false);
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = screen;
      const track = screen.getVideoTracks()[0];
      replace(track);
      track.onended = () => { replace(camTrack); setSharing(false); };
      setSharing(true);
    } catch {}
  };

  return { participants, inCall, join, leave, muted, videoOn, sharing, toggleMute, toggleVideo, toggleShare, local, peers };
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
  const showVideo = !!stream && stream.getVideoTracks().some((t) => t.enabled) && video !== false;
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
        <Tile stream={call.local} user={me} isLocal muted={call.muted} video={call.videoOn} />
        {tiles.map(([sid, p]) => {
          const m = meta(sid);
          return <Tile key={sid} stream={p.stream} user={m ?? p.user ?? { name: 'Connecting…' }} muted={m?.muted} video={m?.video} />;
        })}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        <CallBtn onClick={call.toggleMute} active={!call.muted} label={call.muted ? 'Unmute' : 'Mute'}>{call.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</CallBtn>
        <CallBtn onClick={call.toggleVideo} active={call.videoOn} label={call.videoOn ? 'Turn camera off' : 'Turn camera on'}>{call.videoOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</CallBtn>
        <CallBtn onClick={call.toggleShare} active={call.sharing} label={call.sharing ? 'Stop sharing' : 'Share screen'}><MonitorUp className="h-5 w-5" /></CallBtn>
        <button onClick={call.leave} className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-[13px] font-semibold text-white hover:bg-red-700" aria-label="Leave call"><PhoneOff className="h-5 w-5" />Leave</button>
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
