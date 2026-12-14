// 느린 음량 변조로 화음의 각 음이 번갈아 떠오르게 한다.
let context, volume, enabled = false, stopTimer

function setup() {
  context = new AudioContext()
  volume = context.createGain()
  volume.gain.value = 0
  volume.connect(context.destination)
  for (const [i, frequency] of [73.42,110,146.83,220,277.18,329.63,440].entries()) {
    const tone = context.createOscillator()
    const pan = context.createStereoPanner()
    const amp = context.createGain()
    const lfo = context.createOscillator()
    const depth = context.createGain()
    tone.frequency.value = frequency
    pan.pan.value = Math.sin(i*2)*.6
    amp.gain.value = .13/(1+i*.48)
    depth.gain.value = amp.gain.value*.94
    lfo.frequency.value = .021 + i*.0061
    lfo.connect(depth).connect(amp.gain)
    tone.connect(amp).connect(pan).connect(volume)
    tone.start()
    lfo.start()
  }
  document.addEventListener('visibilitychange', fade)
}

async function fade() {
  clearTimeout(stopTimer)
  const play = enabled && !document.hidden
  const now = context.currentTime
  volume.gain.setTargetAtTime(play ? .32 : 0, now, play ? .65 : .09)
  if (play) await context.resume()
  else stopTimer = setTimeout(() => context.suspend(), 650)
}

export async function setSound(on) {
  if (!context) setup()
  enabled = on
  await fade()
}

export function chime(i) {
  if (!enabled || document.hidden) return
  const hz = [293.66,329.63,369.99,440,493.88,587.33,659.25,739.99][i]
  for(const harmonic of [1,2,3.01]) {
    const note = context.createOscillator()
    const envelope = context.createGain()
    const start = context.currentTime+.045*harmonic
    note.frequency.value = hz*harmonic
    envelope.gain.setValueAtTime(0,start)
    envelope.gain.linearRampToValueAtTime(.21/harmonic**2,start+.04)
    envelope.gain.exponentialRampToValueAtTime(.0001,start+2)
    note.connect(envelope).connect(volume)
    note.start(start)
    note.stop(start+2)
  }
}
