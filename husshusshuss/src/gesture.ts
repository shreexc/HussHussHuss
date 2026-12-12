export const MOVEMENT_WINDOW_MS = 2200
export const MIN_SINGLE_MOVEMENT = 0.01
export const MOVEMENT_CONFIRMATION_FRAMES = 2
export const GESTURE_COOLDOWN_MS = 1600
const PALM_SMOOTHING = 0.65

export class PalmMotionDetector {
  private anchorX = 0
  private anchorTime = 0
  private smoothedX = 0
  private started = false
  private confirmationFrames = 0
  private lastTriggeredAt = Number.NEGATIVE_INFINITY

  reset() {
    this.anchorX = 0
    this.anchorTime = 0
    this.smoothedX = 0
    this.started = false
    this.confirmationFrames = 0
  }

  update(x: number, time: number) {
    if (!this.started) {
      this.started = true
      this.anchorX = x
      this.anchorTime = time
      this.smoothedX = x
      return false
    }

    this.smoothedX += PALM_SMOOTHING * (x - this.smoothedX)

    if (time - this.lastTriggeredAt < GESTURE_COOLDOWN_MS) {
      this.anchorX = this.smoothedX
      this.anchorTime = time
      this.confirmationFrames = 0
      return false
    }

    if (time - this.anchorTime > MOVEMENT_WINDOW_MS) {
      this.anchorX = this.smoothedX
      this.anchorTime = time
      this.confirmationFrames = 0
      return false
    }

    const movement = Math.abs(this.smoothedX - this.anchorX)
    if (movement >= MIN_SINGLE_MOVEMENT) {
      this.confirmationFrames += 1
      if (this.confirmationFrames >= MOVEMENT_CONFIRMATION_FRAMES) {
        this.lastTriggeredAt = time
        this.anchorX = this.smoothedX
        this.anchorTime = time
        this.confirmationFrames = 0
        return true
      }
    } else if (movement < MIN_SINGLE_MOVEMENT * 0.55) {
      this.confirmationFrames = 0
    }

    return false
  }
}

export class MultiPalmMotionDetector {
  private detectors = new Map<string, PalmMotionDetector>()
  private pairDetector = new PalmMotionDetector()
  private lastTriggeredAt = Number.NEGATIVE_INFINITY

  reset() {
    this.detectors.forEach((detector) => detector.reset())
    this.detectors.clear()
    this.pairDetector.reset()
  }

  update(hands: { id: string; x: number }[], time: number) {
    const visibleHands = new Set<string>()
    let handTriggered = false

    for (const hand of hands) {
      visibleHands.add(hand.id)
      let detector = this.detectors.get(hand.id)
      if (!detector) {
        detector = new PalmMotionDetector()
        this.detectors.set(hand.id, detector)
      }
      if (detector.update(hand.x, time)) handTriggered = true
    }

    for (const [id, detector] of this.detectors) {
      if (!visibleHands.has(id)) {
        detector.reset()
        this.detectors.delete(id)
      }
    }

    if (hands.length === 2) {
      const [first, second] = [...hands].sort((a, b) =>
        a.id.localeCompare(b.id),
      )
      if (this.pairDetector.update(Math.abs(first.x - second.x), time)) {
        handTriggered = true
      }
    } else {
      this.pairDetector.reset()
    }

    if (
      !handTriggered ||
      time - this.lastTriggeredAt < GESTURE_COOLDOWN_MS
    ) {
      return false
    }

    this.lastTriggeredAt = time
    return true
  }
}
