// Synthesised sound effects, WebAudio only: no audio files, no network. The
// context is created lazily on the first user gesture (browsers forbid sound
// before one) and every effect is a short envelope over an oscillator or a
// burst of filtered noise. Mute is a single flag the loop toggles.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(dur, vol, freq) {
    if (!ensure() || muted) return;
    try {
      const now = context.currentTime;
      const length = Math.max(1, Math.floor(context.sampleRate * dur));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(now);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call on the first gesture so later effects have a context to play in. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Axe hitting wood, stone or hide: a woody thock. */
    chop() {
      noise(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.4, 70);
    },
    /** A resource landing in the pack. */
    pickup() {
      tone(660, 0.09, 'sine', 0.35, 990);
    },
    /** Something built: a small wooden chime. */
    craft() {
      tone(523, 0.12, 'triangle', 0.35);
      setTimeout(() => tone(784, 0.16, 'triangle', 0.3), 90);
    },
    /** Eating: two soft munches. */
    eat() {
      noise(0.07, 0.35, 500);
      setTimeout(() => noise(0.07, 0.3, 450), 120);
    },
    /** The player takes a bite: a low thud and a wince. */
    hurt() {
      tone(110, 0.25, 'sawtooth', 0.4, 55);
      noise(0.12, 0.3, 400);
    },
    /** A wolf notices the player: a low growl. */
    growl() {
      tone(70, 0.5, 'sawtooth', 0.3, 55);
    },
    /** A wolf howls as night falls. */
    howl() {
      tone(620, 0.9, 'sine', 0.16, 880);
      setTimeout(() => tone(740, 0.7, 'sine', 0.12, 520), 350);
    },
    /** Dawn breaks: a short bright jingle. */
    dayJingle() {
      [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => tone(freq, 0.18, 'triangle', 0.3), i * 100));
    },
    /** A wolf dies: a short yelp. */
    wolfDown() {
      tone(320, 0.2, 'square', 0.25, 90);
    },
    /** A wall takes a hit. */
    thud() {
      noise(0.08, 0.4, 300);
    },
    /** Fire crackle while a campfire burns nearby: sparse random pops. */
    startCrackle() {
      if (crackleTimer !== null || !ensure()) return;
      crackleTimer = setInterval(() => {
        if (!muted && Math.random() < 0.5) noise(0.05, 0.12, 1400);
      }, 240);
    },
    stopCrackle() {
      if (crackleTimer !== null) {
        clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };
}
