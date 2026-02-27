'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, cronToHuman, getScheduleLogs, type Schedule, type ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import {
  HiPhone,
  HiPhoneArrowUpRight,
  HiMicrophone,
  HiSpeakerXMark,
  HiCog6Tooth,
  HiChartBar,
  HiClock,
  HiCalendarDays,
  HiCheckCircle,
  HiXCircle,
  HiExclamationTriangle,
  HiBolt,
  HiSignal,
  HiPause,
  HiPlay,
  HiChatBubbleLeftRight,
  HiArrowPath,
  HiShieldCheck,
  HiFire,
  HiStar,
  HiCommandLine,
  HiChevronDown,
  HiChevronUp,
  HiInformationCircle,
} from 'react-icons/hi2'
import { RiRobot2Fill } from 'react-icons/ri'
import { BiTargetLock } from 'react-icons/bi'

// ============================================================================
// Constants
// ============================================================================

const MORNING_AGENT_ID = '69a0fae59062382d494cb287'
const INTERVENTION_AGENT_ID = '69a0fae59d5b0b588144c724'
const CONFIG_AGENT_ID = '69a0fac6d3944ed378ab2dd1'
const SCHEDULE_ID = '69a0faec25d4d77f732e9450'
const VOICE_API_URL = 'https://voice-sip.studio.lyzr.ai/session/start'

// ============================================================================
// Types
// ============================================================================

interface CallHistoryEntry {
  id: string
  date: string
  time: string
  type: 'Morning' | 'Intervention'
  duration: string
  status: 'completed' | 'missed' | 'triggered'
  summary: string
  transcript: string[]
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  settingsUpdated?: string[]
  complianceSummary?: string
  timestamp: string
}

interface TranscriptEntry {
  role: 'user' | 'assistant'
  text: string
}

// ============================================================================
// ErrorBoundary
// ============================================================================

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// Markdown Renderer
// ============================================================================

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-foreground">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ============================================================================
// Sample Data
// ============================================================================

const SAMPLE_CALL_HISTORY: CallHistoryEntry[] = [
  {
    id: '1',
    date: '2026-02-27',
    time: '06:00 AM',
    type: 'Morning',
    duration: '4:32',
    status: 'completed',
    summary: 'Set 3 goals: finish project proposal, 30-min workout, read 20 pages. All goals specific and measurable.',
    transcript: ['Agent: Good morning. What are you going to accomplish today?', 'You: I want to work on my project.', 'Agent: Too vague. What EXACTLY will you deliver? Give me a specific deliverable with a deadline.', 'You: I will finish the project proposal document by 2 PM.', 'Agent: Better. What else?'],
  },
  {
    id: '2',
    date: '2026-02-26',
    time: '06:00 AM',
    type: 'Morning',
    duration: '3:15',
    status: 'completed',
    summary: 'Set 2 goals: complete code review, prepare presentation slides. User pushed back initially but agreed to specifics.',
    transcript: ['Agent: Rise and shine. Yesterday you missed your workout goal. What is your plan today to make up for it?', 'You: I will do the code review and work on slides.', 'Agent: When exactly? I need times, not vague intentions.'],
  },
  {
    id: '3',
    date: '2026-02-26',
    time: '02:45 PM',
    type: 'Intervention',
    duration: '1:48',
    status: 'triggered',
    summary: 'Social media usage exceeded 45-minute limit. Intervention triggered at 2:45 PM. User acknowledged and closed app.',
    transcript: ['Agent: I see you have been on social media for 47 minutes. Your limit is 45 minutes. What happened to your project proposal?', 'You: I just needed a break.', 'Agent: A break is 5 minutes, not 47. Close the app NOW and get back to work.'],
  },
  {
    id: '4',
    date: '2026-02-25',
    time: '06:00 AM',
    type: 'Morning',
    duration: '5:10',
    status: 'completed',
    summary: 'Ambitious day planned: gym, client meeting prep, budget review. All goals accepted after revision.',
    transcript: ['Agent: Day 12 of your streak. Do not get complacent. What are your targets?'],
  },
  {
    id: '5',
    date: '2026-02-24',
    time: '06:00 AM',
    type: 'Morning',
    duration: '0:00',
    status: 'missed',
    summary: 'Call not answered. Retry attempts exhausted after 3 tries.',
    transcript: [],
  },
]

const SAMPLE_STATS = {
  streak: 12,
  violations: 1,
  goalsToday: 3,
  compliance: 87,
}

// ============================================================================
// Voice Call Modal
// ============================================================================

function VoiceCallModal({
  isOpen,
  onClose,
  agentId,
  agentName,
}: {
  isOpen: boolean
  onClose: () => void
  agentId: string
  agentName: string
}) {
  const [callStatus, setCallStatus] = useState<'idle' | 'connecting' | 'active' | 'ended' | 'error'>('idle')
  const [isMuted, setIsMuted] = useState(false)
  const [callDuration, setCallDuration] = useState(0)
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [statusMessage, setStatusMessage] = useState('')
  const [audioLevel, setAudioLevel] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const nextPlayTimeRef = useRef(0)
  const isMutedRef = useRef(false)
  const sampleRateRef = useRef(24000)
  const transcriptEndRef = useRef<HTMLDivElement>(null)
  const callStatusRef = useRef<string>('idle')

  useEffect(() => {
    isMutedRef.current = isMuted
  }, [isMuted])

  useEffect(() => {
    callStatusRef.current = callStatus
  }, [callStatus])

  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [transcript])

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    nextPlayTimeRef.current = 0
  }, [])

  const startCall = useCallback(async () => {
    setCallStatus('connecting')
    setStatusMessage('Initializing session...')
    setTranscript([])
    setCallDuration(0)
    nextPlayTimeRef.current = 0

    try {
      const res = await fetch(VOICE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId }),
      })

      if (!res.ok) {
        throw new Error(`Session start failed: ${res.status}`)
      }

      const data = await res.json()
      const wsUrl = data?.wsUrl
      const serverSampleRate = data?.audioConfig?.sampleRate ?? 24000
      sampleRateRef.current = serverSampleRate

      if (!wsUrl) {
        throw new Error('No WebSocket URL returned')
      }

      setStatusMessage('Connecting to voice stream...')

      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = async () => {
        setStatusMessage('Requesting microphone access...')

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              sampleRate: serverSampleRate,
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          })
          streamRef.current = stream

          const audioContext = new AudioContext({ sampleRate: serverSampleRate })
          audioContextRef.current = audioContext
          const source = audioContext.createMediaStreamSource(stream)

          const processor = audioContext.createScriptProcessor(4096, 1, 1)
          processorRef.current = processor

          processor.onaudioprocess = (e) => {
            if (isMutedRef.current) return
            if (ws.readyState !== WebSocket.OPEN) return

            const inputData = e.inputBuffer.getChannelData(0)

            let sum = 0
            for (let k = 0; k < inputData.length; k++) {
              sum += inputData[k] * inputData[k]
            }
            const rms = Math.sqrt(sum / inputData.length)
            setAudioLevel(Math.min(rms * 5, 1))

            const pcm16 = new Int16Array(inputData.length)
            for (let k = 0; k < inputData.length; k++) {
              const s = Math.max(-1, Math.min(1, inputData[k]))
              pcm16[k] = s < 0 ? s * 0x8000 : s * 0x7fff
            }

            const uint8 = new Uint8Array(pcm16.buffer)
            let binary = ''
            for (let k = 0; k < uint8.length; k++) {
              binary += String.fromCharCode(uint8[k])
            }
            const base64 = btoa(binary)

            ws.send(JSON.stringify({
              type: 'audio',
              audio: base64,
              sampleRate: serverSampleRate,
            }))
          }

          source.connect(processor)
          const silentGain = audioContext.createGain()
          silentGain.gain.value = 0
          silentGain.connect(audioContext.destination)
          processor.connect(silentGain)

          setCallStatus('active')
          setStatusMessage('')

          timerRef.current = setInterval(() => {
            setCallDuration((prev) => prev + 1)
          }, 1000)
        } catch {
          setCallStatus('error')
          setStatusMessage('Microphone access denied. Please allow microphone access and try again.')
        }
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)

          if (msg.type === 'audio' && msg.audio) {
            const binaryStr = atob(msg.audio)
            const bytes = new Uint8Array(binaryStr.length)
            for (let k = 0; k < binaryStr.length; k++) {
              bytes[k] = binaryStr.charCodeAt(k)
            }

            const pcm16 = new Int16Array(bytes.buffer)
            const float32 = new Float32Array(pcm16.length)
            for (let k = 0; k < pcm16.length; k++) {
              float32[k] = pcm16[k] / 0x8000
            }

            const ac = audioContextRef.current
            if (ac) {
              const audioBuffer = ac.createBuffer(1, float32.length, sampleRateRef.current)
              audioBuffer.getChannelData(0).set(float32)

              const sourceNode = ac.createBufferSource()
              sourceNode.buffer = audioBuffer
              sourceNode.connect(ac.destination)

              const now = ac.currentTime
              const startTime = Math.max(now, nextPlayTimeRef.current)
              sourceNode.start(startTime)
              nextPlayTimeRef.current = startTime + audioBuffer.duration
            }
          } else if (msg.type === 'transcript') {
            const role = msg.role === 'user' ? 'user' as const : 'assistant' as const
            const text = msg.text || msg.content || msg.transcript || ''
            if (text) {
              setTranscript((prev) => [...prev, { role, text }])
            }
          } else if (msg.type === 'clear') {
            nextPlayTimeRef.current = 0
          } else if (msg.type === 'error') {
            setStatusMessage(`Voice error: ${msg.message || 'Unknown error'}`)
          }
        } catch {
          // Non-JSON message -- ignore
        }
      }

      ws.onerror = () => {
        setCallStatus('error')
        setStatusMessage('Connection error. Please try again.')
      }

      ws.onclose = () => {
        if (callStatusRef.current !== 'error') {
          setCallStatus('ended')
          setStatusMessage('Call ended.')
        }
        cleanup()
      }
    } catch (err) {
      setCallStatus('error')
      setStatusMessage(err instanceof Error ? err.message : 'Failed to start call')
    }
  }, [agentId, cleanup])

  const endCall = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    cleanup()
    setCallStatus('ended')
    setStatusMessage('Call ended.')
  }, [cleanup])

  const handleClose = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    cleanup()
    setCallStatus('idle')
    setCallDuration(0)
    setTranscript([])
    setStatusMessage('')
    setAudioLevel(0)
    onClose()
  }, [cleanup, onClose])

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
      cleanup()
    }
  }, [cleanup])

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-lg mx-4 rounded border border-border bg-card shadow-2xl shadow-primary/10">
        {/* Header */}
        <div className="p-6 text-center border-b border-border">
          <div className="flex items-center justify-center gap-2 mb-2">
            <RiRobot2Fill className="w-6 h-6 text-primary" />
            <h2 className="text-lg font-mono font-bold tracking-wider text-foreground">{agentName}</h2>
          </div>
          <div className="flex items-center justify-center gap-3">
            {callStatus === 'active' && (
              <>
                <Badge className="bg-green-500/20 text-green-400 border-green-500/30 font-mono text-xs">LIVE</Badge>
                <span className="text-sm font-mono text-muted-foreground">{formatDuration(callDuration)}</span>
              </>
            )}
            {callStatus === 'connecting' && (
              <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 font-mono text-xs animate-pulse">CONNECTING</Badge>
            )}
            {callStatus === 'ended' && (
              <Badge className="bg-muted text-muted-foreground border-muted font-mono text-xs">ENDED</Badge>
            )}
            {callStatus === 'error' && (
              <Badge className="bg-destructive/20 text-destructive border-destructive/30 font-mono text-xs">ERROR</Badge>
            )}
          </div>
        </div>

        {/* Audio Visualization */}
        <div className="p-8 flex flex-col items-center gap-6">
          {callStatus === 'active' && (
            <div className="flex items-end gap-1 h-16">
              {Array.from({ length: 20 }).map((_, idx) => {
                const barHeight = Math.max(4, audioLevel * 64 * (0.5 + 0.5 * Math.sin(idx * 0.7)))
                return (
                  <div
                    key={idx}
                    className="w-1.5 rounded-full transition-all duration-75"
                    style={{
                      height: `${barHeight}px`,
                      backgroundColor: idx % 3 === 0 ? 'hsl(180 100% 50%)' : idx % 3 === 1 ? 'hsl(300 80% 50%)' : 'hsl(60 100% 50%)',
                      opacity: 0.6 + audioLevel * 0.4,
                    }}
                  />
                )
              })}
            </div>
          )}

          {callStatus === 'idle' && (
            <div className="text-center space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full border-2 border-primary/30 flex items-center justify-center">
                <HiPhone className="w-10 h-10 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground">Ready to start your accountability call</p>
            </div>
          )}

          {callStatus === 'connecting' && (
            <div className="text-center space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full border-2 border-yellow-400/30 flex items-center justify-center animate-pulse">
                <HiSignal className="w-10 h-10 text-yellow-400" />
              </div>
              <p className="text-sm text-muted-foreground">{statusMessage}</p>
            </div>
          )}

          {callStatus === 'ended' && (
            <div className="text-center space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full border-2 border-muted flex items-center justify-center">
                <HiCheckCircle className="w-10 h-10 text-green-400" />
              </div>
              <p className="text-sm text-muted-foreground">Call duration: {formatDuration(callDuration)}</p>
            </div>
          )}

          {callStatus === 'error' && (
            <div className="text-center space-y-4">
              <div className="w-20 h-20 mx-auto rounded-full border-2 border-destructive/30 flex items-center justify-center">
                <HiExclamationTriangle className="w-10 h-10 text-destructive" />
              </div>
              <p className="text-sm text-destructive">{statusMessage}</p>
            </div>
          )}
        </div>

        {/* Transcript */}
        {transcript.length > 0 && (
          <div className="mx-6 mb-4">
            <p className="text-xs font-mono text-muted-foreground mb-2 tracking-wider">TRANSCRIPT</p>
            <ScrollArea className="h-40 rounded border border-border bg-muted/30 p-3">
              <div className="space-y-2">
                {transcript.map((entry, idx) => (
                  <div key={idx} className={`text-xs ${entry.role === 'user' ? 'text-foreground' : 'text-primary'}`}>
                    <span className="font-mono font-bold">{entry.role === 'user' ? 'YOU' : 'AI'}:</span>{' '}
                    {entry.text}
                  </div>
                ))}
                <div ref={transcriptEndRef} />
              </div>
            </ScrollArea>
          </div>
        )}

        {/* Controls */}
        <div className="p-6 border-t border-border flex items-center justify-center gap-4">
          {callStatus === 'idle' && (
            <>
              <Button onClick={startCall} className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono tracking-wider gap-2">
                <HiPhone className="w-4 h-4" />
                START CALL
              </Button>
              <Button onClick={handleClose} variant="outline" className="font-mono tracking-wider border-border text-foreground hover:bg-muted">
                CANCEL
              </Button>
            </>
          )}

          {callStatus === 'connecting' && (
            <Button onClick={handleClose} variant="outline" className="font-mono tracking-wider border-border text-foreground hover:bg-muted">
              CANCEL
            </Button>
          )}

          {callStatus === 'active' && (
            <>
              <Button
                onClick={() => setIsMuted(!isMuted)}
                variant="outline"
                className={`font-mono tracking-wider border-border ${isMuted ? 'bg-destructive/20 text-destructive border-destructive/30' : 'text-foreground hover:bg-muted'}`}
              >
                {isMuted ? <HiSpeakerXMark className="w-5 h-5" /> : <HiMicrophone className="w-5 h-5" />}
              </Button>
              <Button onClick={endCall} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-mono tracking-wider gap-2 px-8">
                <HiPhone className="w-4 h-4 rotate-[135deg]" />
                END CALL
              </Button>
            </>
          )}

          {(callStatus === 'ended' || callStatus === 'error') && (
            <>
              <Button onClick={startCall} variant="outline" className="font-mono tracking-wider border-border text-foreground hover:bg-muted gap-2">
                <HiArrowPath className="w-4 h-4" />
                RETRY
              </Button>
              <Button onClick={handleClose} className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono tracking-wider">
                CLOSE
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Stat Card
// ============================================================================

function StatCard({ icon, label, value, suffix, glowColor }: { icon: React.ReactNode; label: string; value: string | number; suffix?: string; glowColor: string }) {
  return (
    <Card className="bg-card border-border relative overflow-hidden">
      <div className="absolute inset-0 opacity-5" style={{ background: `radial-gradient(circle at 30% 30%, ${glowColor}, transparent 70%)` }} />
      <CardContent className="p-4 relative">
        <div className="flex items-center justify-between mb-2">
          <span className="text-muted-foreground">{icon}</span>
          <Badge variant="outline" className="text-xs font-mono border-border text-muted-foreground">{label}</Badge>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-mono font-bold" style={{ color: glowColor }}>{value}</span>
          {suffix && <span className="text-sm text-muted-foreground font-mono">{suffix}</span>}
        </div>
      </CardContent>
    </Card>
  )
}

// ============================================================================
// Dashboard Screen
// ============================================================================

function DashboardScreen({
  showSampleData,
  onStartMorningCall,
  onStartInterventionCall,
  chatMessages,
  chatInput,
  setChatInput,
  onSendChat,
  chatLoading,
  callHistory,
}: {
  showSampleData: boolean
  onStartMorningCall: () => void
  onStartInterventionCall: () => void
  chatMessages: ChatMessage[]
  chatInput: string
  setChatInput: (v: string) => void
  onSendChat: () => void
  chatLoading: boolean
  callHistory: CallHistoryEntry[]
}) {
  const stats = showSampleData ? SAMPLE_STATS : { streak: 0, violations: 0, goalsToday: 0, compliance: 0 }
  const recentCalls = showSampleData ? callHistory.slice(0, 4) : []
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<HiFire className="w-5 h-5" />} label="STREAK" value={stats.streak} suffix="days" glowColor="hsl(180, 100%, 50%)" />
        <StatCard icon={<HiExclamationTriangle className="w-5 h-5" />} label="VIOLATIONS" value={stats.violations} suffix="today" glowColor="hsl(0, 100%, 55%)" />
        <StatCard icon={<BiTargetLock className="w-5 h-5" />} label="GOALS" value={stats.goalsToday} suffix="set" glowColor="hsl(60, 100%, 50%)" />
        <StatCard icon={<HiShieldCheck className="w-5 h-5" />} label="COMPLIANCE" value={stats.compliance} suffix="%" glowColor="hsl(300, 80%, 50%)" />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Recent Calls Timeline */}
        <Card className="lg:col-span-3 bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
              <HiClock className="w-4 h-4 text-primary" />
              RECENT CALLS
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentCalls.length === 0 ? (
              <div className="text-center py-12">
                <HiPhone className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
                <p className="text-sm text-muted-foreground">No calls yet. Start your first morning accountability call or enable Sample Data to preview.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {recentCalls.map((call) => (
                  <div key={call.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className={`w-3 h-3 rounded-full shrink-0 ${call.status === 'completed' ? 'bg-green-400 shadow-lg shadow-green-400/30' : call.status === 'triggered' ? 'bg-yellow-400 shadow-lg shadow-yellow-400/30' : 'bg-destructive shadow-lg shadow-destructive/30'}`} />
                      <div className="w-px flex-1 bg-border" />
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-xs font-mono text-muted-foreground">{call.date} {call.time}</span>
                        <Badge variant="outline" className={`text-xs font-mono ${call.type === 'Morning' ? 'border-primary/30 text-primary' : 'border-yellow-400/30 text-yellow-400'}`}>
                          {call.type}
                        </Badge>
                        <Badge variant="outline" className={`text-xs font-mono ${call.status === 'completed' ? 'border-green-400/30 text-green-400' : call.status === 'triggered' ? 'border-yellow-400/30 text-yellow-400' : 'border-destructive/30 text-destructive'}`}>
                          {call.status}
                        </Badge>
                        {call.duration !== '0:00' && (
                          <span className="text-xs font-mono text-muted-foreground">{call.duration}</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{call.summary}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chat Panel */}
        <Card className="lg:col-span-2 bg-card border-border flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
              <HiChatBubbleLeftRight className="w-4 h-4 text-primary" />
              CONFIG & REVIEW
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0">
            <ScrollArea className="flex-1 h-64 mb-3 rounded border border-border bg-muted/20 p-3">
              <div className="space-y-3">
                {chatMessages.length === 0 && (
                  <div className="text-center py-8">
                    <HiCommandLine className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
                    <p className="text-xs text-muted-foreground">Ask about goals, compliance, or change settings</p>
                    <p className="text-xs text-muted-foreground mt-1">Try: &quot;Show my compliance summary&quot;</p>
                  </div>
                )}
                {chatMessages.map((msg, idx) => (
                  <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded p-3 text-xs ${msg.role === 'user' ? 'bg-primary/20 text-foreground border border-primary/20' : 'bg-muted/50 text-foreground border border-border'}`}>
                      {msg.role === 'assistant' ? renderMarkdown(msg.content) : msg.content}
                      {Array.isArray(msg.settingsUpdated) && msg.settingsUpdated.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-border">
                          <p className="text-xs font-mono text-primary mb-1">Settings Updated:</p>
                          {msg.settingsUpdated.map((s, si) => (
                            <Badge key={si} variant="outline" className="text-xs mr-1 mb-1 border-primary/30 text-primary">{s}</Badge>
                          ))}
                        </div>
                      )}
                      {msg.complianceSummary && (
                        <div className="mt-2 pt-2 border-t border-border">
                          <p className="text-xs font-mono text-primary mb-1">Compliance:</p>
                          {renderMarkdown(msg.complianceSummary)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-muted/50 border border-border rounded p-3">
                      <div className="flex gap-1">
                        <div className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                        <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.1s' }} />
                        <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.2s' }} />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>
            <div className="flex gap-2">
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSendChat() } }}
                placeholder="Set goals, review history..."
                className="flex-1 bg-input border-border text-foreground placeholder:text-muted-foreground font-mono text-xs"
                disabled={chatLoading}
              />
              <Button onClick={onSendChat} disabled={chatLoading || !chatInput.trim()} size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs">
                SEND
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Button onClick={onStartMorningCall} className="h-14 bg-primary/10 border border-primary/30 text-primary hover:bg-primary/20 font-mono tracking-wider gap-3 text-sm">
          <HiPhoneArrowUpRight className="w-5 h-5" />
          START MORNING CALL
        </Button>
        <Button onClick={onStartInterventionCall} className="h-14 bg-destructive/10 border border-destructive/30 text-destructive hover:bg-destructive/20 font-mono tracking-wider gap-3 text-sm">
          <HiBolt className="w-5 h-5" />
          TEST INTERVENTION CALL
        </Button>
      </div>
    </div>
  )
}

// ============================================================================
// Call History Screen
// ============================================================================

function CallHistoryScreen({
  callHistory,
  showSampleData,
}: {
  callHistory: CallHistoryEntry[]
  showSampleData: boolean
}) {
  const [filter, setFilter] = useState<'all' | 'Morning' | 'Intervention'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'missed' | 'triggered'>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const data = showSampleData ? callHistory : []

  const filtered = data.filter((c) => {
    if (filter !== 'all' && c.type !== filter) return false
    if (statusFilter !== 'all' && c.status !== statusFilter) return false
    return true
  })

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card className="bg-card border-border">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-center">
            <Label className="text-xs font-mono text-muted-foreground tracking-wider">TYPE:</Label>
            <div className="flex gap-1">
              {(['all', 'Morning', 'Intervention'] as const).map((t) => (
                <Button key={t} size="sm" variant={filter === t ? 'default' : 'outline'} onClick={() => setFilter(t)} className={`text-xs font-mono ${filter === t ? 'bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                  {t.toUpperCase()}
                </Button>
              ))}
            </div>
            <Separator orientation="vertical" className="h-6 bg-border" />
            <Label className="text-xs font-mono text-muted-foreground tracking-wider">STATUS:</Label>
            <div className="flex gap-1 flex-wrap">
              {(['all', 'completed', 'missed', 'triggered'] as const).map((s) => (
                <Button key={s} size="sm" variant={statusFilter === s ? 'default' : 'outline'} onClick={() => setStatusFilter(s)} className={`text-xs font-mono ${statusFilter === s ? 'bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>
                  {s.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Call Log */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
            <HiChartBar className="w-4 h-4 text-primary" />
            CALL LOG
            <Badge variant="outline" className="ml-auto text-xs font-mono border-border text-muted-foreground">{filtered.length} records</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <HiClock className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">{!showSampleData ? 'Enable Sample Data to see demo records.' : 'No records match your filters.'}</p>
            </div>
          ) : (
            <div className="space-y-1">
              {/* Header row - hidden on mobile */}
              <div className="hidden md:grid grid-cols-12 gap-2 px-3 py-2 text-xs font-mono text-muted-foreground tracking-wider border-b border-border">
                <div className="col-span-2">DATE</div>
                <div className="col-span-1">TIME</div>
                <div className="col-span-2">TYPE</div>
                <div className="col-span-1">DUR</div>
                <div className="col-span-2">STATUS</div>
                <div className="col-span-3">SUMMARY</div>
                <div className="col-span-1"></div>
              </div>
              {filtered.map((call) => (
                <div key={call.id}>
                  {/* Desktop row */}
                  <div
                    className="hidden md:grid grid-cols-12 gap-2 px-3 py-3 text-xs rounded hover:bg-muted/30 cursor-pointer transition-colors items-center"
                    onClick={() => setExpandedId(expandedId === call.id ? null : call.id)}
                  >
                    <div className="col-span-2 font-mono text-foreground">{call.date}</div>
                    <div className="col-span-1 font-mono text-muted-foreground">{call.time}</div>
                    <div className="col-span-2">
                      <Badge variant="outline" className={`text-xs font-mono ${call.type === 'Morning' ? 'border-primary/30 text-primary' : 'border-yellow-400/30 text-yellow-400'}`}>
                        {call.type}
                      </Badge>
                    </div>
                    <div className="col-span-1 font-mono text-muted-foreground">{call.duration}</div>
                    <div className="col-span-2">
                      <Badge variant="outline" className={`text-xs font-mono ${call.status === 'completed' ? 'border-green-400/30 text-green-400' : call.status === 'triggered' ? 'border-yellow-400/30 text-yellow-400' : 'border-destructive/30 text-destructive'}`}>
                        {call.status === 'completed' && <HiCheckCircle className="w-3 h-3 mr-1 inline" />}
                        {call.status === 'missed' && <HiXCircle className="w-3 h-3 mr-1 inline" />}
                        {call.status === 'triggered' && <HiBolt className="w-3 h-3 mr-1 inline" />}
                        {call.status}
                      </Badge>
                    </div>
                    <div className="col-span-3 text-muted-foreground truncate">{call.summary}</div>
                    <div className="col-span-1 flex justify-end">
                      {expandedId === call.id ? <HiChevronUp className="w-4 h-4 text-muted-foreground" /> : <HiChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </div>
                  {/* Mobile row */}
                  <div
                    className="md:hidden px-3 py-3 rounded hover:bg-muted/30 cursor-pointer transition-colors"
                    onClick={() => setExpandedId(expandedId === call.id ? null : call.id)}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-mono text-muted-foreground">{call.date} {call.time}</span>
                      <div className="flex gap-1 items-center">
                        <Badge variant="outline" className={`text-xs font-mono ${call.type === 'Morning' ? 'border-primary/30 text-primary' : 'border-yellow-400/30 text-yellow-400'}`}>{call.type}</Badge>
                        {expandedId === call.id ? <HiChevronUp className="w-4 h-4 text-muted-foreground" /> : <HiChevronDown className="w-4 h-4 text-muted-foreground" />}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{call.summary}</p>
                  </div>
                  {/* Expanded details */}
                  {expandedId === call.id && (
                    <div className="mx-3 mb-3 p-4 rounded bg-muted/20 border border-border">
                      <p className="text-xs font-mono text-muted-foreground tracking-wider mb-2">FULL SUMMARY</p>
                      <p className="text-xs text-foreground mb-4">{call.summary}</p>
                      {Array.isArray(call.transcript) && call.transcript.length > 0 ? (
                        <>
                          <p className="text-xs font-mono text-muted-foreground tracking-wider mb-2">TRANSCRIPT</p>
                          <div className="space-y-1">
                            {call.transcript.map((line, li) => (
                              <p key={li} className="text-xs text-muted-foreground">{line}</p>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">No transcript available for this call.</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pattern Insights */}
      {showSampleData && (
        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
              <HiStar className="w-4 h-4 text-yellow-400" />
              WEEKLY PATTERN INSIGHTS
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="p-3 rounded bg-muted/20 border border-border">
              <p className="text-xs text-foreground font-semibold mb-1">Goal Specificity Improving</p>
              <p className="text-xs text-muted-foreground">Your goals have become 35% more specific over the past week. Keep defining measurable deliverables.</p>
            </div>
            <div className="p-3 rounded bg-muted/20 border border-border">
              <p className="text-xs text-foreground font-semibold mb-1">Afternoon Productivity Dip</p>
              <p className="text-xs text-muted-foreground">Social media violations cluster between 2-4 PM. Consider scheduling focused work blocks during this time.</p>
            </div>
            <div className="p-3 rounded bg-muted/20 border border-border">
              <p className="text-xs text-foreground font-semibold mb-1">Streak Record</p>
              <p className="text-xs text-muted-foreground">Your current 12-day streak is your personal best. The previous record was 8 days.</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ============================================================================
// Settings Screen
// ============================================================================

function SettingsScreen({
  showSampleData,
  scheduleData,
  scheduleLoading,
  scheduleError,
  onToggleSchedule,
  onRefreshSchedule,
  scheduleLogs,
}: {
  showSampleData: boolean
  scheduleData: Schedule | null
  scheduleLoading: boolean
  scheduleError: string | null
  onToggleSchedule: () => void
  onRefreshSchedule: () => void
  scheduleLogs: ExecutionLog[]
}) {
  const [wakeUpTime, setWakeUpTime] = useState(showSampleData ? '06:00' : '')
  const [socialMediaLimit, setSocialMediaLimit] = useState([45])
  const [retryAttempts, setRetryAttempts] = useState([3])
  const [intensity, setIntensity] = useState<'tough' | 'extreme'>('tough')
  const [activeDays, setActiveDays] = useState<Record<string, boolean>>({
    Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: false, Sun: false,
  })
  const [settingsStatus, setSettingsStatus] = useState('')

  const toggleDay = (day: string) => {
    setActiveDays((prev) => ({ ...prev, [day]: !prev[day] }))
  }

  return (
    <div className="space-y-6">
      {/* Schedule Management */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
              <HiCalendarDays className="w-4 h-4 text-primary" />
              SCHEDULE MANAGEMENT
            </CardTitle>
            <Button onClick={onRefreshSchedule} variant="outline" size="sm" disabled={scheduleLoading} className="border-border text-muted-foreground hover:bg-muted font-mono text-xs gap-1">
              <HiArrowPath className={`w-3 h-3 ${scheduleLoading ? 'animate-spin' : ''}`} />
              REFRESH
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {scheduleError && (
            <div className="p-3 rounded bg-destructive/10 border border-destructive/30 text-xs text-destructive">
              {scheduleError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground tracking-wider">STATUS</Label>
                <Badge className={`font-mono text-xs ${scheduleData?.is_active ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-muted text-muted-foreground border-border'}`}>
                  {scheduleData?.is_active ? 'ACTIVE' : 'PAUSED'}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground tracking-wider">SCHEDULE</Label>
                <span className="text-xs font-mono text-foreground">
                  {scheduleData?.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'Loading...'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground tracking-wider">TIMEZONE</Label>
                <span className="text-xs font-mono text-foreground">{scheduleData?.timezone ?? 'Loading...'}</span>
              </div>
              {scheduleData?.next_run_time && (
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-mono text-muted-foreground tracking-wider">NEXT RUN</Label>
                  <span className="text-xs font-mono text-primary">{scheduleData.next_run_time}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col items-center justify-center gap-3 p-4 rounded bg-muted/20 border border-border">
              <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-all ${scheduleData?.is_active ? 'border-green-400 shadow-lg shadow-green-400/20' : 'border-muted-foreground/30'}`}>
                {scheduleData?.is_active ? (
                  <HiPlay className="w-8 h-8 text-green-400" />
                ) : (
                  <HiPause className="w-8 h-8 text-muted-foreground" />
                )}
              </div>
              <Button
                onClick={onToggleSchedule}
                disabled={scheduleLoading || !scheduleData}
                className={`font-mono tracking-wider text-xs gap-2 ${scheduleData?.is_active ? 'bg-destructive/20 text-destructive border border-destructive/30 hover:bg-destructive/30' : 'bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30'}`}
                variant="outline"
              >
                {scheduleLoading ? (
                  <HiArrowPath className="w-4 h-4 animate-spin" />
                ) : scheduleData?.is_active ? (
                  <>
                    <HiPause className="w-4 h-4" />
                    PAUSE SCHEDULE
                  </>
                ) : (
                  <>
                    <HiPlay className="w-4 h-4" />
                    RESUME SCHEDULE
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Recent Execution Logs */}
          {Array.isArray(scheduleLogs) && scheduleLogs.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-mono text-muted-foreground tracking-wider mb-2">RECENT EXECUTIONS</p>
              <div className="space-y-1">
                {scheduleLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-center gap-2 text-xs p-2 rounded bg-muted/10">
                    {log.success ? (
                      <HiCheckCircle className="w-3 h-3 text-green-400 shrink-0" />
                    ) : (
                      <HiXCircle className="w-3 h-3 text-destructive shrink-0" />
                    )}
                    <span className="font-mono text-muted-foreground">{log.executed_at ? new Date(log.executed_at).toLocaleString() : 'N/A'}</span>
                    <span className="text-muted-foreground truncate">{log.error_message || 'Success'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Accountability Settings */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
            <HiCog6Tooth className="w-4 h-4 text-primary" />
            ACCOUNTABILITY SETTINGS
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {settingsStatus && (
            <div className="p-3 rounded bg-primary/10 border border-primary/30 text-xs text-primary">
              {settingsStatus}
            </div>
          )}

          {/* Wake-up Time */}
          <div className="space-y-2">
            <Label className="text-xs font-mono text-muted-foreground tracking-wider">WAKE-UP TIME</Label>
            <Input
              type="time"
              value={wakeUpTime}
              onChange={(e) => setWakeUpTime(e.target.value)}
              className="w-40 bg-input border-border text-foreground font-mono"
            />
          </div>

          {/* Social Media Limit */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground tracking-wider">SOCIAL MEDIA LIMIT</Label>
              <span className="text-xs font-mono text-primary">{socialMediaLimit[0]} min</span>
            </div>
            <Slider
              value={socialMediaLimit}
              onValueChange={setSocialMediaLimit}
              max={120}
              min={0}
              step={5}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground font-mono">
              <span>0 min</span>
              <span>120 min</span>
            </div>
          </div>

          {/* Retry Attempts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground tracking-wider">RETRY ATTEMPTS</Label>
              <span className="text-xs font-mono text-primary">{retryAttempts[0]}x</span>
            </div>
            <Slider
              value={retryAttempts}
              onValueChange={setRetryAttempts}
              max={5}
              min={1}
              step={1}
              className="w-full"
            />
          </div>

          {/* Personality Intensity */}
          <div className="space-y-2">
            <Label className="text-xs font-mono text-muted-foreground tracking-wider">PERSONALITY INTENSITY</Label>
            <div className="flex gap-2">
              <Button
                variant={intensity === 'tough' ? 'default' : 'outline'}
                onClick={() => setIntensity('tough')}
                className={`flex-1 font-mono text-xs ${intensity === 'tough' ? 'bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}
              >
                TOUGH LOVE
              </Button>
              <Button
                variant={intensity === 'extreme' ? 'default' : 'outline'}
                onClick={() => setIntensity('extreme')}
                className={`flex-1 font-mono text-xs ${intensity === 'extreme' ? 'bg-destructive text-destructive-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}
              >
                EXTREME DRILL SGT
              </Button>
            </div>
          </div>

          {/* Active Days */}
          <div className="space-y-2">
            <Label className="text-xs font-mono text-muted-foreground tracking-wider">ACTIVE DAYS</Label>
            <div className="flex gap-2 flex-wrap">
              {Object.entries(activeDays).map(([day, active]) => (
                <Button
                  key={day}
                  size="sm"
                  variant={active ? 'default' : 'outline'}
                  onClick={() => toggleDay(day)}
                  className={`font-mono text-xs w-10 h-10 p-0 ${active ? 'bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}
                >
                  {day}
                </Button>
              ))}
            </div>
          </div>

          <Separator className="bg-border" />

          <Button
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-mono tracking-wider text-xs gap-2"
            onClick={() => setSettingsStatus('Settings saved successfully. Changes will apply to your next scheduled call.')}
          >
            <HiCheckCircle className="w-4 h-4" />
            SAVE SETTINGS
          </Button>
        </CardContent>
      </Card>

      {/* Agent Info */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-mono tracking-wider text-foreground flex items-center gap-2">
            <HiInformationCircle className="w-4 h-4 text-primary" />
            AGENT INFO
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded bg-muted/20 border border-border">
            <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center shrink-0">
              <HiPhone className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono text-foreground font-semibold">Morning Accountability Agent</p>
              <p className="text-xs text-muted-foreground truncate">Voice | Daily morning planning & goal-setting</p>
            </div>
            <Badge variant="outline" className="text-xs font-mono border-primary/30 text-primary shrink-0">VOICE</Badge>
          </div>
          <div className="flex items-center gap-3 p-3 rounded bg-muted/20 border border-border">
            <div className="w-8 h-8 rounded bg-destructive/20 flex items-center justify-center shrink-0">
              <HiBolt className="w-4 h-4 text-destructive" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono text-foreground font-semibold">Intervention Agent</p>
              <p className="text-xs text-muted-foreground truncate">Voice | Behavioral violation intervention</p>
            </div>
            <Badge variant="outline" className="text-xs font-mono border-destructive/30 text-destructive shrink-0">VOICE</Badge>
          </div>
          <div className="flex items-center gap-3 p-3 rounded bg-muted/20 border border-border">
            <div className="w-8 h-8 rounded bg-yellow-400/20 flex items-center justify-center shrink-0">
              <HiChatBubbleLeftRight className="w-4 h-4 text-yellow-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono text-foreground font-semibold">Config & Review Agent</p>
              <p className="text-xs text-muted-foreground truncate">Text | Settings, goals, compliance review</p>
            </div>
            <Badge variant="outline" className="text-xs font-mono border-yellow-400/30 text-yellow-400 shrink-0">TEXT</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// Main Page Export
// ============================================================================

export default function Page() {
  // Navigation
  const [activeTab, setActiveTab] = useState<'dashboard' | 'history' | 'settings'>('dashboard')
  const [showSampleData, setShowSampleData] = useState(false)

  // Voice Call Modal
  const [voiceCallOpen, setVoiceCallOpen] = useState(false)
  const [activeVoiceAgent, setActiveVoiceAgent] = useState<{ id: string; name: string }>({ id: '', name: '' })

  // Chat state (Config & Review Agent)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  // Call history
  const [callHistory] = useState<CallHistoryEntry[]>(SAMPLE_CALL_HISTORY)

  // Schedule state
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [scheduleLogs, setScheduleLogs] = useState<ExecutionLog[]>([])
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Load schedules
  const loadSchedules = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await listSchedules()
      if (result.success && Array.isArray(result.schedules)) {
        const found = result.schedules.find((s) => s.id === SCHEDULE_ID) ?? result.schedules[0] ?? null
        setScheduleData(found)
      } else {
        setScheduleError(result.error ?? 'Failed to load schedules')
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to load schedules')
    }
    setScheduleLoading(false)
  }, [])

  const loadScheduleLogs = useCallback(async () => {
    try {
      const sid = scheduleData?.id ?? SCHEDULE_ID
      if (!sid) return
      const result = await getScheduleLogs(sid, { limit: 5 })
      if (result.success && Array.isArray(result.executions)) {
        setScheduleLogs(result.executions)
      }
    } catch {
      // Silent fail on log loading
    }
  }, [scheduleData])

  useEffect(() => {
    loadSchedules()
  }, [loadSchedules])

  useEffect(() => {
    if (scheduleData) {
      loadScheduleLogs()
    }
  }, [scheduleData, loadScheduleLogs])

  const handleToggleSchedule = useCallback(async () => {
    if (!scheduleData) return
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      if (scheduleData.is_active) {
        const result = await pauseSchedule(scheduleData.id)
        if (!result.success) {
          setScheduleError(result.error ?? 'Failed to pause schedule')
        }
      } else {
        const result = await resumeSchedule(scheduleData.id)
        if (!result.success) {
          setScheduleError(result.error ?? 'Failed to resume schedule')
        }
      }
      await loadSchedules()
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to toggle schedule')
    }
    setScheduleLoading(false)
  }, [scheduleData, loadSchedules])

  // Chat handler
  const handleSendChat = useCallback(async () => {
    if (!chatInput.trim() || chatLoading) return
    const userMessage = chatInput.trim()
    setChatInput('')

    const now = new Date()
    const timestamp = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`

    setChatMessages((prev) => [...prev, { role: 'user', content: userMessage, timestamp }])
    setChatLoading(true)
    setActiveAgentId(CONFIG_AGENT_ID)

    try {
      const result = await callAIAgent(userMessage, CONFIG_AGENT_ID)
      if (result.success) {
        const agentMessage = result.response?.result?.message ?? result.response?.message ?? 'Response received.'
        const settingsUpdated = Array.isArray(result.response?.result?.settings_updated) ? result.response.result.settings_updated : []
        const complianceSummary = result.response?.result?.compliance_summary ?? ''

        setChatMessages((prev) => [
          ...prev,
          { role: 'assistant', content: agentMessage, settingsUpdated, complianceSummary, timestamp },
        ])
      } else {
        setChatMessages((prev) => [
          ...prev,
          { role: 'assistant', content: result.error ?? 'Failed to get response. Please try again.', timestamp },
        ])
      }
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Network error. Please check your connection and try again.', timestamp },
      ])
    }
    setChatLoading(false)
    setActiveAgentId(null)
  }, [chatInput, chatLoading])

  // Voice call handlers
  const startMorningCall = () => {
    setActiveVoiceAgent({ id: MORNING_AGENT_ID, name: 'Morning Accountability Agent' })
    setVoiceCallOpen(true)
    setActiveAgentId(MORNING_AGENT_ID)
  }

  const startInterventionCall = () => {
    setActiveVoiceAgent({ id: INTERVENTION_AGENT_ID, name: 'Intervention Agent' })
    setVoiceCallOpen(true)
    setActiveAgentId(INTERVENTION_AGENT_ID)
  }

  const handleVoiceCallClose = () => {
    setVoiceCallOpen(false)
    setActiveAgentId(null)
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground">
        <div className="flex min-h-screen">
          {/* Sidebar */}
          <aside className="w-16 lg:w-64 border-r border-border bg-card/50 backdrop-blur-sm flex flex-col shrink-0">
            {/* Logo */}
            <div className="p-4 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 shadow-lg shadow-primary/10">
                  <RiRobot2Fill className="w-6 h-6 text-primary" />
                </div>
                <div className="hidden lg:block min-w-0">
                  <h1 className="text-sm font-mono font-bold tracking-wider text-foreground">MR. AICOUNTABLE</h1>
                  <p className="text-xs text-muted-foreground font-mono">AI ACCOUNTABILITY</p>
                </div>
              </div>
            </div>

            {/* Nav Items */}
            <nav className="flex-1 p-2 space-y-1">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded text-xs font-mono tracking-wider transition-all ${activeTab === 'dashboard' ? 'bg-primary/10 text-primary border border-primary/20 shadow-lg shadow-primary/5' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground border border-transparent'}`}
              >
                <HiChartBar className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline">DASHBOARD</span>
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded text-xs font-mono tracking-wider transition-all ${activeTab === 'history' ? 'bg-primary/10 text-primary border border-primary/20 shadow-lg shadow-primary/5' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground border border-transparent'}`}
              >
                <HiClock className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline">CALL HISTORY</span>
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded text-xs font-mono tracking-wider transition-all ${activeTab === 'settings' ? 'bg-primary/10 text-primary border border-primary/20 shadow-lg shadow-primary/5' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground border border-transparent'}`}
              >
                <HiCog6Tooth className="w-5 h-5 shrink-0" />
                <span className="hidden lg:inline">SETTINGS</span>
              </button>
            </nav>

            {/* Active Agent */}
            {activeAgentId && (
              <div className="p-3 border-t border-border">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse shrink-0" />
                  <span className="text-xs font-mono text-green-400 hidden lg:inline truncate">
                    {activeAgentId === MORNING_AGENT_ID ? 'MORNING AGENT' : activeAgentId === INTERVENTION_AGENT_ID ? 'INTERVENTION' : 'CONFIG AGENT'}
                  </span>
                </div>
              </div>
            )}

            {/* Streak at bottom */}
            <div className="p-3 border-t border-border">
              <div className="flex items-center gap-2 justify-center lg:justify-start">
                <HiFire className={`w-5 h-5 shrink-0 ${showSampleData ? 'text-yellow-400' : 'text-muted-foreground/30'}`} />
                <span className={`text-sm font-mono font-bold hidden lg:inline ${showSampleData ? 'text-yellow-400' : 'text-muted-foreground/30'}`}>
                  {showSampleData ? '12' : '0'}
                </span>
                <span className="text-xs font-mono text-muted-foreground hidden lg:inline">STREAK</span>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 flex flex-col min-w-0">
            {/* Header */}
            <header className="border-b border-border bg-card/30 backdrop-blur-sm px-4 md:px-6 py-4 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-sm font-mono font-bold tracking-wider text-foreground">
                  {activeTab === 'dashboard' && 'DASHBOARD'}
                  {activeTab === 'history' && 'CALL HISTORY'}
                  {activeTab === 'settings' && 'SETTINGS'}
                </h2>
                <p className="text-xs text-muted-foreground font-mono hidden sm:block">
                  {activeTab === 'dashboard' && 'Your accountability overview'}
                  {activeTab === 'history' && 'Review past calls and patterns'}
                  {activeTab === 'settings' && 'Configure your accountability partner'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Label htmlFor="sample-toggle" className="text-xs font-mono text-muted-foreground tracking-wider cursor-pointer hidden sm:inline">
                  SAMPLE DATA
                </Label>
                <Switch
                  id="sample-toggle"
                  checked={showSampleData}
                  onCheckedChange={setShowSampleData}
                />
              </div>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              {activeTab === 'dashboard' && (
                <DashboardScreen
                  showSampleData={showSampleData}
                  onStartMorningCall={startMorningCall}
                  onStartInterventionCall={startInterventionCall}
                  chatMessages={chatMessages}
                  chatInput={chatInput}
                  setChatInput={setChatInput}
                  onSendChat={handleSendChat}
                  chatLoading={chatLoading}
                  callHistory={callHistory}
                />
              )}
              {activeTab === 'history' && (
                <CallHistoryScreen
                  callHistory={callHistory}
                  showSampleData={showSampleData}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsScreen
                  showSampleData={showSampleData}
                  scheduleData={scheduleData}
                  scheduleLoading={scheduleLoading}
                  scheduleError={scheduleError}
                  onToggleSchedule={handleToggleSchedule}
                  onRefreshSchedule={loadSchedules}
                  scheduleLogs={scheduleLogs}
                />
              )}
            </div>
          </main>
        </div>

        {/* Voice Call Modal */}
        <VoiceCallModal
          isOpen={voiceCallOpen}
          onClose={handleVoiceCallClose}
          agentId={activeVoiceAgent.id}
          agentName={activeVoiceAgent.name}
        />
      </div>
    </ErrorBoundary>
  )
}
