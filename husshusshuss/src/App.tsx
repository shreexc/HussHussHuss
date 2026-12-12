import { useCallback, useEffect, useRef, useState } from 'react'
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { MultiPalmMotionDetector } from './gesture'
import './App.css'
import './theme.css'

type CameraState = 'idle' | 'requesting' | 'loading' | 'running' | 'error'

const VISION_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const DETECTION_FRAME_INTERVAL_MS = 33

function getCameraErrorMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Camera access was blocked. Allow camera permission in your browser settings, then try again.'
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'No camera was found. Connect a camera and try again.'
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'Your camera is busy in another app. Close that app and try again.'
    }
  }
  return 'We couldn’t start the camera or hand tracker. Check your connection and camera, then try again.'
}

function getAudioErrorMessage(error: unknown) {
  return error instanceof Error
    ? 'Your browser couldn’t play the sound. Check that audio is enabled and try again.'
    : 'Sound playback is unavailable in this browser.'
}

function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const soundRef = useRef<HTMLAudioElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const generationRef = useRef(0)
  const detectorRef = useRef(new MultiPalmMotionDetector())
  const soundEnabledRef = useRef(true)
  const [cameraState, setCameraState] = useState<CameraState>('idle')
  const [gestureMessage, setGestureMessage] = useState('Show your hand')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [soundError, setSoundError] = useState('')
  const [detected, setDetected] = useState(false)
  const detectedUntilRef = useRef(0)

  const getSound = () => {
    if (!soundRef.current) {
      soundRef.current = new Audio('/husshusshuss.mp3')
      soundRef.current.preload = 'auto'
    }
    return soundRef.current
  }

  const playHussSound = async () => {
    const sound = getSound()
    sound.currentTime = 0
    await sound.play()
  }

  const releaseCameraResources = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    landmarkerRef.current?.close()
    landmarkerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    detectorRef.current.reset()
  }, [])

  const stopCamera = useCallback(() => {
    generationRef.current += 1
    releaseCameraResources()
    setCameraState('idle')
    setGestureMessage('Show your hand')
    setDetected(false)
    setErrorMessage('')
  }, [releaseCameraResources])

  useEffect(() => {
    return () => {
      generationRef.current += 1
      releaseCameraResources()
      if (soundRef.current) {
        soundRef.current.pause()
        soundRef.current.removeAttribute('src')
        soundRef.current.load()
        soundRef.current = null
      }
    }
  }, [releaseCameraResources])

  const startCamera = async () => {
    setSoundError('')
    getSound().load()

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error')
      setErrorMessage(
        'Camera access needs a secure connection. Open this page over HTTPS (or localhost during development).',
      )
      return
    }

    const generation = generationRef.current + 1
    generationRef.current = generation
    releaseCameraResources()
    setErrorMessage('')
    setGestureMessage('Show your hand')
    setDetected(false)
    setCameraState('requesting')

    let stream: MediaStream | null = null

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })

      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable')

      video.srcObject = stream
      await video.play()
      if (generation !== generationRef.current) return
      setCameraState('loading')

      const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL)
      if (generation !== generationRef.current) return
      let handLandmarker: HandLandmarker
      try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })
      } catch {
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })
      }

      if (generation !== generationRef.current) {
        handLandmarker.close()
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      landmarkerRef.current = handLandmarker
      setCameraState('running')

      let lastDetectionTime = 0
      const detectFrame = () => {
        if (generation !== generationRef.current) return
        const currentVideo = videoRef.current
        if (!currentVideo || currentVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          animationFrameRef.current = requestAnimationFrame(detectFrame)
          return
        }

        const now = performance.now()
        if (now - lastDetectionTime >= DETECTION_FRAME_INTERVAL_MS) {
          lastDetectionTime = now
          try {
            const result = handLandmarker.detectForVideo(currentVideo, now)
            const hands = result.landmarks.map((hand, index) => ({
              id:
                result.handedness[index]?.[0]?.categoryName ??
                `hand-${index}`,
              x:
                (hand[0].x +
                  hand[5].x +
                  hand[9].x +
                  hand[13].x +
                  hand[17].x) /
                5,
            }))
            const gestureDetected = detectorRef.current.update(hands, now)
            if (hands.length === 0) {
              setDetected(false)
              detectedUntilRef.current = 0
              setGestureMessage('Show your hand')
            } else {
              if (gestureDetected) {
                detectedUntilRef.current = now + 1800
                setDetected(true)
                setGestureMessage('Gesture detected!')
                if (soundEnabledRef.current) {
                  void playHussSound().catch((error: unknown) => {
                    setSoundError(getAudioErrorMessage(error))
                  })
                }
              } else if (now >= detectedUntilRef.current) {
                setDetected(false)
                setGestureMessage('Move side to side')
              }
            }
          } catch {
            generationRef.current += 1
            releaseCameraResources()
            setCameraState('error')
            setErrorMessage(
              'Hand tracking stopped unexpectedly. Check your browser and try starting the camera again.',
            )
            return
          }
        }
        animationFrameRef.current = requestAnimationFrame(detectFrame)
      }
      animationFrameRef.current = requestAnimationFrame(detectFrame)
    } catch (error) {
      if (generation !== generationRef.current) return
      stream?.getTracks().forEach((track) => track.stop())
      releaseCameraResources()
      setCameraState('error')
      setErrorMessage(getCameraErrorMessage(error))
    }
  }

  const testSound = async () => {
    setSoundError('')
    try {
      await playHussSound()
    } catch (error) {
      setSoundError(getAudioErrorMessage(error))
    }
  }

  const toggleSound = () => {
    const nextEnabled = !soundEnabledRef.current
    soundEnabledRef.current = nextEnabled
    setSoundEnabled(nextEnabled)
    setSoundError('')
  }

  const isStarting = cameraState === 'requesting' || cameraState === 'loading'
  const isRunning = cameraState === 'running'

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Huss Huss home">
          <span>huss huss huss</span>
        </a>
        <div className="header-controls" role="group" aria-label="Camera and sound controls">
          {errorMessage || soundError ? (
            <span className="header-message" role="alert">
              {errorMessage || soundError}
            </span>
          ) : isRunning ? (
            <span className="header-message" role="status" aria-live="polite">
              {gestureMessage}
            </span>
          ) : isStarting ? (
            <span className="header-message" role="status" aria-live="polite">
              {cameraState === 'requesting'
                ? 'Waiting for camera'
                : 'Loading hand tracker'}
            </span>
          ) : null}
          {!isRunning && (
            <button
              className="header-control"
              type="button"
              onClick={() => void startCamera()}
              disabled={isStarting}
            >
              {isStarting ? (
                <span className="button-spinner" aria-hidden="true" />
              ) : (
                <CameraIcon />
              )}
              <span>{cameraState === 'error' ? 'Try again' : 'Start camera'}</span>
            </button>
          )}
          {isRunning && (
            <button
              className="header-control stop-control"
              type="button"
              onClick={stopCamera}
            >
              <StopIcon />
              <span>Stop camera</span>
            </button>
          )}
          <button
            className={`header-control sound-toggle${soundEnabled ? ' checked' : ''}`}
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            onClick={toggleSound}
          >
            {soundEnabled ? <SoundIcon /> : <MutedIcon />}
          </button>
          <button
            className="header-control"
            type="button"
            onClick={() => void testSound()}
          >
            <PlayIcon />
            <span>Test sound</span>
          </button>
        </div>
      </header>

      <section className="camera-stage" aria-label="Hand motion camera">
        <div className={`camera-card${isRunning ? ' is-live' : ''}${detected ? ' is-detected' : ''}`}>
          <div className="preview-frame">
            <video
              ref={videoRef}
              className={`camera-video${isRunning ? ' visible' : ''}`}
              autoPlay
              muted
              playsInline
              aria-label="Live camera preview"
            />
          </div>
        </div>
      </section>
    </main>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="13" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 10 5-3v10l-5-3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

function SoundIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 10v4h4l5 4V6l-5 4H4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M16 9a5 5 0 0 1 0 6m2-8a8 8 0 0 1 0 10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
    </svg>
  )
}

function MutedIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 10v4h4l5 4V6l-5 4H4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="m17 9 5 6m0-6-5 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

export default App