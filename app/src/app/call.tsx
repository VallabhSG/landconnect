import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  AndroidAudioTypePresets, AudioSession, LiveKitRoom, VideoTrack,
  useLocalParticipant, useRemoteParticipants, useTracks, type TrackReference,
} from '@livekit/react-native'
import { Track, type LocalVideoTrack } from 'livekit-client'
import { useSession } from '@/lib/session'
import { RoundButton } from '@/lib/calls'
import { Avatar, colors } from '@/components/ui'

type Params = { mode: 'call' | 'meeting', callId?: string, kind: 'audio' | 'video', url: string, token: string, name: string, outgoing?: string }

const endedText: Record<string, string> = { rejected: 'Call declined', missed: 'No answer', ended: 'Call ended' }

// One screen for 1:1 calls and meeting rooms. Media goes through LiveKit; Socket.IO tells us when the other side
// accepts or hangs up.
export default function CallScreen() {
  const p = useLocalSearchParams<Params>()
  const { socket } = useSession()
  const [status, setStatus] = useState(p.outgoing ? 'Ringing…' : 'Connecting…')
  const closed = useRef(false)

  function close(notifyServer: boolean, message?: string) {
    if (closed.current) return
    closed.current = true
    if (notifyServer && p.mode === 'call') socket?.emit('call:end', { callId: p.callId })
    if (message) setStatus(message)
    setTimeout(() => router.back(), message ? 1200 : 0)
  }

  useEffect(() => {
    AudioSession.configureAudio({
      android: { preferredOutputList: ['speaker'], audioTypeOptions: AndroidAudioTypePresets.communication },
      ios: { defaultOutput: 'speaker' },
    }).then(() => AudioSession.startAudioSession())
    return () => { AudioSession.stopAudioSession() }
  }, [])

  useEffect(() => {
    if (!socket || p.mode !== 'call') return
    const onAccepted = ({ callId }: { callId: string }) => callId === p.callId && setStatus('Connecting…')
    const onEnded = ({ callId, status }: { callId: string, status: string }) => callId === p.callId && close(false, endedText[status])
    socket.on('call:accepted', onAccepted)
    socket.on('call:ended', onEnded)
    return () => { socket.off('call:accepted', onAccepted); socket.off('call:ended', onEnded) }
  }, [socket])

  return (
    <LiveKitRoom
      serverUrl={p.url}
      token={p.token}
      connect
      audio
      video={p.kind === 'video'}
      options={{ adaptiveStream: { pixelDensity: 'screen' } }}
      onError={() => close(true, 'Connection failed')}
    >
      <Stage params={p} status={status} setStatus={setStatus} onHangUp={() => close(true)} />
    </LiveKitRoom>
  )
}

function Stage({ params: p, status, setStatus, onHangUp }: { params: Params, status: string, setStatus: (s: string) => void, onHangUp: () => void }) {
  const remotes = useRemoteParticipants()
  const tracks = useTracks([Track.Source.Camera]) as TrackReference[]
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant()
  const [since, setSince] = useState<number | null>(null)
  const [, tick] = useState(0)
  const hadRemote = useRef(false)
  const facing = useRef<'user' | 'environment'>('user')

  // 1:1 call: when the other person leaves the media room, the call is over.
  useEffect(() => {
    if (remotes.length) {
      hadRemote.current = true
      setSince(t => t ?? Date.now())
    } else if (hadRemote.current && p.mode === 'call') onHangUp()
  }, [remotes.length])

  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => { if (since) setStatus(p.mode === 'meeting' ? '' : 'Connected') }, [since])

  const local = tracks.find(t => t.participant.isLocal)
  const remote = tracks.filter(t => !t.participant.isLocal)
  const video = p.kind === 'video'
  const elapsed = since ? Math.floor((Date.now() - since) / 1000) : 0
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`

  async function flipCamera() {
    facing.current = facing.current === 'user' ? 'environment' : 'user'
    const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as LocalVideoTrack | undefined
    await track?.restartTrack({ facingMode: facing.current })
  }

  return (
    <View style={s.screen}>
      {video && remote.length > 0 ? (
        <View style={s.grid}>
          {remote.map(t => <VideoTrack key={t.publication.trackSid} trackRef={t} style={s.tile} objectFit="cover" />)}
        </View>
      ) : (
        <View style={s.center}>
          <Avatar name={p.name} size={110} />
        </View>
      )}

      <SafeAreaView style={s.top} edges={['top']}>
        <Text style={s.name}>{p.name}</Text>
        <Text style={s.status}>
          {p.mode === 'meeting' ? `${remotes.length + 1} in meeting${since ? ` · ${clock}` : ''}` : since && status === 'Connected' ? clock : status}
        </Text>
      </SafeAreaView>

      {video && local && isCameraEnabled && (
        <VideoTrack trackRef={local} style={s.pip} objectFit="cover" mirror={facing.current === 'user'} zOrder={1} />
      )}

      <SafeAreaView style={s.controls} edges={['bottom']}>
        <RoundButton icon={isMicrophoneEnabled ? 'mic' : 'mic-off'} color="#ffffff33" onPress={() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)} />
        {video && <RoundButton icon={isCameraEnabled ? 'videocam' : 'videocam-off'} color="#ffffff33" onPress={() => localParticipant.setCameraEnabled(!isCameraEnabled)} />}
        {video && <RoundButton icon="camera-reverse" color="#ffffff33" onPress={flipCamera} />}
        <RoundButton icon="call" color={colors.danger} rotate onPress={onHangUp} />
      </SafeAreaView>
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B141A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flex: 1 },
  tile: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingTop: 24, gap: 4 },
  name: { color: '#fff', fontSize: 26, fontWeight: '600', textShadowColor: '#0008', textShadowRadius: 6 },
  status: { color: '#d1d7db', fontSize: 15, textShadowColor: '#0008', textShadowRadius: 6 },
  pip: { position: 'absolute', right: 16, top: 120, width: 110, height: 160, borderRadius: 12, overflow: 'hidden' },
  controls: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly', paddingBottom: 24, paddingTop: 16 },
})
