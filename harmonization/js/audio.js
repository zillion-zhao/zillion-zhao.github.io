/**
 * audio.js — Web Audio Multi-Timbral Synthesizer, Glitch-Free Hot-Swap Scheduler & Offline WAV Exporter
 * Fixed live style/texture/chord/BPM hot-swapping so playback NEVER drops out or stops mid-stream!
 */
(function (global) {
  'use strict';

  const T = global.MusicTheory;

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.dryGain = null;
      this.wetGain = null;
      this.reverbNode = null;
      this.reverbBuffer = null;

      // Mixer state
      this.mixer = {
        melody: { vol: 0.9, muted: false },
        harmony: { vol: 0.72, muted: false },
        bass: { vol: 0.8, muted: false },
        metronome: { vol: 0.35, muted: true }
      };

      this.instrument = 'piano'; // 'piano' | 'epiano' | 'choir' | 'pluck'
      this.bpm = 108;
      this.loop = true;

      // Playback state (strictly monotonic linear beat cursor while playing)
      this.isPlaying = false;
      this.playStartCtxTime = 0;
      this.playStartBeat = 0;
      this.currentBeat = 0;
      this.totalBeats = 16;
      this.beatsPerBar = 4;
      this.scheduleTimer = null;
      this.rafId = null;
      this.scheduledUntilBeat = 0;

      // Track active voice handles with role & gain node so we can hot-swap harmony cleanly mid-playback
      this.activeVoices = new Set();

      this.melodyNotes = [];
      this.accompanimentNotes = [];

      // Callbacks
      this.onPlayheadUpdate = null;
      this.onPlayStateChange = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.84;

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -12;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.15;

        this.dryGain = this.ctx.createGain();
        this.dryGain.gain.value = 0.82;

        this.wetGain = this.ctx.createGain();
        this.wetGain.gain.value = 0.28;

        this.reverbNode = this.ctx.createConvolver();
        this.reverbBuffer = this._createImpulseResponse(this.ctx, 1.8, 2.6);
        this.reverbNode.buffer = this.reverbBuffer;

        this.dryGain.connect(this.compressor);
        this.wetGain.connect(this.reverbNode);
        this.reverbNode.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return this.ctx;
    }

    _createImpulseResponse(ctx, duration, decay) {
      const rate = ctx.sampleRate;
      const length = Math.floor(rate * duration);
      const impulse = ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          const env = Math.pow(1 - i / length, decay);
          const noise = Math.random() * 2 - 1;
          data[i] = (i > 0 ? data[i - 1] * 0.45 + noise * 0.55 : noise) * env * 0.5;
        }
      }
      return impulse;
    }

    _scheduleSynthNote(ctx, dryDest, wetDest, midi, startTime, durationSec, velocity, role, instName) {
      const freq = T.midiToFreq(midi);
      const vel = Math.max(0.08, Math.min(1, (velocity || 85) / 127));
      const gainScale = role === 'melody' ? 0.24 : (role === 'bass' ? 0.23 : 0.145);
      const peakGain = vel * gainScale;

      const noteGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

      if (panner) {
        let pan = 0;
        if (role === 'melody') pan = 0.08;
        else if (role === 'alto') pan = -0.22;
        else if (role === 'tenor') pan = 0.22;
        else if (role === 'bass') pan = -0.05;
        panner.pan.setValueAtTime(pan, startTime);
      }

      const nodesToStop = [];
      const inst = instName || this.instrument;
      const safeDur = Math.max(0.08, durationSec);

      if (inst === 'piano') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc2.type = 'sine';
        osc3.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, startTime);
        osc2.frequency.setValueAtTime(freq * 2, startTime);
        osc3.frequency.setValueAtTime(freq * 1.0012, startTime);

        const g1 = ctx.createGain(); g1.gain.value = 0.68;
        const g2 = ctx.createGain(); g2.gain.value = 0.22;
        const g3 = ctx.createGain(); g3.gain.value = 0.14;

        osc1.connect(g1); g1.connect(filter);
        osc2.connect(g2); g2.connect(filter);
        osc3.connect(g3); g3.connect(filter);

        filter.type = 'lowpass';
        const bright = Math.min(6500, freq * (3.2 + vel * 4.2));
        filter.frequency.setValueAtTime(bright, startTime);
        filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.6), startTime + Math.min(1.4, safeDur + 0.35));
        filter.Q.value = 0.9;

        const release = 0.28;
        noteGain.gain.setValueAtTime(0.0001, startTime);
        noteGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
        noteGain.gain.exponentialRampToValueAtTime(Math.max(0.0008, peakGain * 0.42), startTime + Math.min(0.65, safeDur * 0.7 + 0.08));
        noteGain.gain.setValueAtTime(Math.max(0.0008, peakGain * 0.38), startTime + safeDur);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur + release);

        [osc1, osc2, osc3].forEach(o => {
          o.start(startTime);
          o.stop(startTime + safeDur + release + 0.03);
          nodesToStop.push(o);
        });
      } else if (inst === 'epiano') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const tineGain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(freq, startTime);
        osc2.frequency.setValueAtTime(freq * 3.0, startTime);

        tineGain.gain.setValueAtTime(0.28 * vel, startTime);
        tineGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);

        osc1.connect(filter);
        osc2.connect(tineGain);
        tineGain.connect(filter);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(5000, freq * 5.0), startTime);

        const release = 0.35;
        noteGain.gain.setValueAtTime(0.0001, startTime);
        noteGain.gain.linearRampToValueAtTime(peakGain * 1.15, startTime + 0.012);
        noteGain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.55), startTime + safeDur);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur + release);

        [osc1, osc2].forEach(o => {
          o.start(startTime);
          o.stop(startTime + safeDur + release + 0.03);
          nodesToStop.push(o);
        });
      } else if (inst === 'choir') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc3.type = 'triangle';
        osc1.frequency.setValueAtTime(freq * 0.9965, startTime);
        osc2.frequency.setValueAtTime(freq * 1.0035, startTime);
        osc3.frequency.setValueAtTime(freq, startTime);

        const gSaw = ctx.createGain(); gSaw.gain.value = 0.28;
        const gTri = ctx.createGain(); gTri.gain.value = 0.45;
        osc1.connect(gSaw); osc2.connect(gSaw); gSaw.connect(filter);
        osc3.connect(gTri); gTri.connect(filter);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(2600, freq * 3.1), startTime);
        filter.Q.value = 1.6;

        const attack = Math.min(0.14, safeDur * 0.35);
        const release = 0.38;
        noteGain.gain.setValueAtTime(0.0001, startTime);
        noteGain.gain.linearRampToValueAtTime(peakGain * 0.9, startTime + attack);
        noteGain.gain.setValueAtTime(peakGain * 0.85, startTime + safeDur);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur + release);

        [osc1, osc2, osc3].forEach(o => {
          o.start(startTime);
          o.stop(startTime + safeDur + release + 0.04);
          nodesToStop.push(o);
        });
      } else {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, startTime);
        osc2.frequency.setValueAtTime(freq * 2, startTime);

        const g2 = ctx.createGain(); g2.gain.value = 0.18;
        osc1.connect(filter);
        osc2.connect(g2); g2.connect(filter);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(7000, freq * 6.5), startTime);
        filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.3), startTime + Math.min(0.8, safeDur + 0.25));

        const tail = Math.min(1.1, safeDur + 0.45);
        noteGain.gain.setValueAtTime(0.0001, startTime);
        noteGain.gain.linearRampToValueAtTime(peakGain * 1.15, startTime + 0.006);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + tail);

        [osc1, osc2].forEach(o => {
          o.start(startTime);
          o.stop(startTime + tail + 0.03);
          nodesToStop.push(o);
        });
      }

      filter.connect(noteGain);
      if (panner) {
        noteGain.connect(panner);
        panner.connect(dryDest);
        panner.connect(wetDest);
      } else {
        noteGain.connect(dryDest);
        noteGain.connect(wetDest);
      }

      if (ctx === this.ctx) {
        const voiceHandle = { oscs: nodesToStop, gain: noteGain, role, startTime };
        this.activeVoices.add(voiceHandle);
        const lastOsc = nodesToStop[0];
        if (lastOsc) {
          lastOsc.onended = () => this.activeVoices.delete(voiceHandle);
        }
      }
    }

    _scheduleClick(ctx, dest, startTime, isAccent) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1280 : 880, startTime);
      const v = this.mixer.metronome.vol * (isAccent ? 0.35 : 0.22);
      g.gain.setValueAtTime(v, startTime);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
      osc.connect(g);
      g.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + 0.05);
      if (ctx === this.ctx) {
        const handle = { oscs: [osc], gain: g, role: 'metronome', startTime };
        this.activeVoices.add(handle);
        osc.onended = () => this.activeVoices.delete(handle);
      }
    }

    previewNote(midi, durationSec = 0.45, role = 'melody') {
      const ctx = this.ensureContext();
      this._scheduleSynthNote(ctx, this.dryGain, this.wetGain, midi, ctx.currentTime + 0.005, durationSec, 94, role);
    }

    previewChord(midiNotes, durationSec = 0.9) {
      const ctx = this.ensureContext();
      const now = ctx.currentTime + 0.01;
      midiNotes.forEach((m, idx) => {
        const role = idx === 0 ? 'bass' : 'alto';
        this._scheduleSynthNote(ctx, this.dryGain, this.wetGain, m, now + idx * 0.018, durationSec, 82, role);
      });
    }

    /**
     * Play back a raw mono Float32Array recording (e.g. user's hummed audio preview).
     */
    playRawBuffer(samples, sampleRate) {
      if (!samples || !samples.length) return;
      const ctx = this.ensureContext();
      const buf = ctx.createBuffer(1, samples.length, sampleRate);
      buf.getChannelData(0).set(samples);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.9;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      const handle = { oscs: [src], gain: g, role: 'preview', startTime: ctx.currentTime };
      this.activeVoices.add(handle);
      src.onended = () => this.activeVoices.delete(handle);
    }

    /**
     * Update score safely — supports seamless hot-swapping during live playback!
     */
    setScore(melodyNotes, accompanimentNotes, totalBeats, beatsPerBar, { hotSwapHarmony = false } = {}) {
      const newTotal = Math.max(4, totalBeats || 16);
      const totalChanged = newTotal !== this.totalBeats;

      this.melodyNotes = melodyNotes || [];
      this.accompanimentNotes = accompanimentNotes || [];
      this.totalBeats = newTotal;
      this.beatsPerBar = beatsPerBar || 4;

      if (this.isPlaying && this.ctx) {
        const now = this.ctx.currentTime;
        if (totalChanged) {
          const curBeat = this.getCurrentBeat() % newTotal;
          this.playStartBeat = curBeat;
          this.playStartCtxTime = now;
          this.scheduledUntilBeat = curBeat;
        } else if (hotSwapHarmony) {
          // Gently cancel any lookahead-scheduled FUTURE harmony notes and immediately re-schedule
          // the upcoming lookahead window with the new harmony style, without touching Melody or stopping playback!
          const secPerBeat = 60 / this.bpm;
          const elapsedBeats = Math.max(0, (now - this.playStartCtxTime) / secPerBeat);
          const curLinear = this.playStartBeat + elapsedBeats;
          const prevScheduled = this.scheduledUntilBeat;

          for (const v of Array.from(this.activeVoices)) {
            if (v.role !== 'melody' && v.role !== 'metronome' && v.startTime >= now - 0.015) {
              try {
                v.gain.gain.cancelScheduledValues(now);
                v.gain.gain.setValueAtTime(Math.max(0.0001, v.gain.gain.value), now);
                v.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
                v.oscs.forEach(o => { try { o.stop(now + 0.025); } catch (_) {} });
              } catch (_) {}
              this.activeVoices.delete(v);
            }
          }

          if (prevScheduled > curLinear) {
            this._scheduleRange(curLinear, prevScheduled, /* harmonyOnly = */ true);
          }
        }
      }
    }

    /**
     * Update BPM safely without ever stalling scheduledUntilBeat!
     */
    setBpm(bpm) {
      const newBpm = Math.max(40, Math.min(200, bpm));
      if (newBpm === this.bpm) return; // Critical: no-op if BPM unchanged!

      if (this.isPlaying && this.ctx) {
        const curBeat = this.getCurrentBeat();
        this.bpm = newBpm;
        this.playStartBeat = curBeat;
        this.playStartCtxTime = this.ctx.currentTime;
        // CRITICAL FIX: keep scheduledUntilBeat aligned with the new linear baseline!
        this.scheduledUntilBeat = curBeat;
      } else {
        this.bpm = newBpm;
      }
    }

    getCurrentBeat() {
      if (!this.isPlaying || !this.ctx) return this.currentBeat;
      const elapsedSec = Math.max(0, this.ctx.currentTime - this.playStartCtxTime);
      const beatsElapsed = elapsedSec * (this.bpm / 60);
      let beat = this.playStartBeat + beatsElapsed;
      if (this.loop) {
        beat = beat % this.totalBeats;
      } else if (beat >= this.totalBeats) {
        beat = this.totalBeats;
      }
      return beat;
    }

    play(fromBeat) {
      const ctx = this.ensureContext();
      if (this.isPlaying) this.stop(false);

      this.isPlaying = true;
      this.playStartBeat = fromBeat !== undefined ? fromBeat : (this.currentBeat >= this.totalBeats ? 0 : this.currentBeat);
      this.playStartCtxTime = ctx.currentTime + 0.04;
      this.scheduledUntilBeat = this.playStartBeat - 0.0001;

      if (this.onPlayStateChange) this.onPlayStateChange(true);

      this._scheduleChunk();
      this.scheduleTimer = setInterval(() => this._scheduleChunk(), 25);

      const tickUI = () => {
        if (!this.isPlaying) return;
        const beat = this.getCurrentBeat();
        this.currentBeat = beat;
        if (this.onPlayheadUpdate) this.onPlayheadUpdate(beat);
        if (!this.loop && beat >= this.totalBeats) {
          this.stop(true);
          return;
        }
        this.rafId = requestAnimationFrame(tickUI);
      };
      this.rafId = requestAnimationFrame(tickUI);
    }

    _scheduleRange(fromLinear, toLinear, harmonyOnly = false) {
      if (!this.ctx || toLinear <= fromLinear) return;
      const secPerBeat = 60 / this.bpm;
      const now = this.ctx.currentTime;

      const scheduleSlice = (startLin, endLin) => {
        const loopIndex = Math.floor(startLin / this.totalBeats);
        const segStart = startLin - loopIndex * this.totalBeats;
        const segEnd = endLin - loopIndex * this.totalBeats;

        const beatToCtxTime = (bLocal) => {
          const bLin = loopIndex * this.totalBeats + bLocal;
          return this.playStartCtxTime + (bLin - this.playStartBeat) * secPerBeat;
        };

        // 1. Melody track
        if (!harmonyOnly && !this.mixer.melody.muted && this.mixer.melody.vol > 0.01) {
          for (const n of this.melodyNotes) {
            if (n.start >= segStart - 0.0005 && n.start < segEnd - 0.0005) {
              const t = beatToCtxTime(n.start);
              if (t >= now - 0.05) {
                const vel = (n.velocity || 96) * this.mixer.melody.vol;
                this._scheduleSynthNote(this.ctx, this.dryGain, this.wetGain, n.midi, Math.max(now, t), n.duration * secPerBeat, vel, 'melody');
              }
            }
          }
        }

        // 2. Accompaniment tracks (Harmony + Bass)
        for (const n of this.accompanimentNotes) {
          if (n.start >= segStart - 0.0005 && n.start < segEnd - 0.0005) {
            const isBass = n.voice === 'bass';
            const channel = isBass ? this.mixer.bass : this.mixer.harmony;
            if (channel.muted || channel.vol <= 0.01) continue;
            const t = beatToCtxTime(n.start);
            if (t >= now - 0.05) {
              const vel = (n.velocity || 72) * channel.vol;
              this._scheduleSynthNote(this.ctx, this.dryGain, this.wetGain, n.midi, Math.max(now, t), n.duration * secPerBeat, vel, n.voice || 'alto');
            }
          }
        }

        // 3. Metronome clicks
        if (!harmonyOnly && !this.mixer.metronome.muted && this.mixer.metronome.vol > 0.01) {
          const firstBeat = Math.ceil(segStart - 0.0005);
          for (let b = firstBeat; b < segEnd - 0.0005; b++) {
            const t = beatToCtxTime(b);
            if (t >= now - 0.05) {
              this._scheduleClick(this.ctx, this.dryGain, Math.max(now, t), (b % this.beatsPerBar) === 0);
            }
          }
        }
      };

      if (this.loop) {
        let cur = fromLinear;
        while (cur < toLinear) {
          const nextBoundary = (Math.floor(cur / this.totalBeats) + 1) * this.totalBeats;
          const chunkEnd = Math.min(toLinear, nextBoundary);
          scheduleSlice(cur, chunkEnd);
          cur = chunkEnd;
        }
      } else {
        const clippedEnd = Math.min(toLinear, this.totalBeats);
        if (clippedEnd > fromLinear) {
          scheduleSlice(fromLinear, clippedEnd);
        }
      }
    }

    _scheduleChunk() {
      if (!this.isPlaying || !this.ctx) return;
      const secPerBeat = 60 / this.bpm;
      const now = this.ctx.currentTime;
      const lookaheadBeats = 0.16 / secPerBeat;
      const elapsedBeats = Math.max(0, (now - this.playStartCtxTime) / secPerBeat);
      const windowEndLinear = this.playStartBeat + elapsedBeats + lookaheadBeats;

      const fromLinear = Math.max(this.scheduledUntilBeat, this.playStartBeat + elapsedBeats - 0.02);
      if (windowEndLinear <= fromLinear) return;

      this._scheduleRange(fromLinear, windowEndLinear, false);
      this.scheduledUntilBeat = windowEndLinear;
    }

    pause() {
      if (!this.isPlaying) return;
      this.currentBeat = this.getCurrentBeat();
      this.stop(false);
    }

    stop(resetToStart = true) {
      this.isPlaying = false;
      if (this.scheduleTimer) {
        clearInterval(this.scheduleTimer);
        this.scheduleTimer = null;
      }
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      for (const v of this.activeVoices) {
        v.oscs.forEach(o => { try { o.stop(); } catch (_) {} });
      }
      this.activeVoices.clear();

      if (resetToStart) {
        this.currentBeat = 0;
        if (this.onPlayheadUpdate) this.onPlayheadUpdate(0);
      }
      if (this.onPlayStateChange) this.onPlayStateChange(false);
    }

    async exportWav() {
      const sampleRate = 44100;
      const secPerBeat = 60 / this.bpm;
      const totalSec = this.totalBeats * secPerBeat + 1.6;
      const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const offCtx = new OfflineCtx(2, Math.ceil(totalSec * sampleRate), sampleRate);

      const compressor = offCtx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.ratio.value = 3.5;

      const dryGain = offCtx.createGain();
      dryGain.gain.value = 0.85;
      const wetGain = offCtx.createGain();
      wetGain.gain.value = 0.28;
      const reverb = offCtx.createConvolver();
      reverb.buffer = this._createImpulseResponse(offCtx, 1.8, 2.6);

      dryGain.connect(compressor);
      wetGain.connect(reverb);
      reverb.connect(compressor);
      compressor.connect(offCtx.destination);

      const leadIn = 0.08;
      if (!this.mixer.melody.muted && this.mixer.melody.vol > 0.01) {
        for (const n of this.melodyNotes) {
          this._scheduleSynthNote(offCtx, dryGain, wetGain, n.midi, leadIn + n.start * secPerBeat, n.duration * secPerBeat, (n.velocity || 96) * this.mixer.melody.vol, 'melody');
        }
      }
      for (const n of this.accompanimentNotes) {
        const ch = n.voice === 'bass' ? this.mixer.bass : this.mixer.harmony;
        if (ch.muted || ch.vol <= 0.01) continue;
        this._scheduleSynthNote(offCtx, dryGain, wetGain, n.midi, leadIn + n.start * secPerBeat, n.duration * secPerBeat, (n.velocity || 72) * ch.vol, n.voice || 'alto');
      }

      const rendered = await offCtx.startRendering();
      return this._audioBufferToWavBlob(rendered);
    }

    _audioBufferToWavBlob(buffer) {
      const numChannels = buffer.numberOfChannels;
      const sampleRate = buffer.sampleRate;
      const length = buffer.length;
      const bytesPerSample = 2;
      const blockAlign = numChannels * bytesPerSample;
      const dataSize = length * blockAlign;
      const ab = new ArrayBuffer(44 + dataSize);
      const view = new DataView(ab);

      const writeStr = (off, s) => {
        for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
      };

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, numChannels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * blockAlign, true);
      view.setUint16(32, blockAlign, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);

      const channels = [];
      for (let ch = 0; ch < numChannels; ch++) channels.push(buffer.getChannelData(ch));

      let offset = 44;
      for (let i = 0; i < length; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          const s = Math.max(-1, Math.min(1, channels[ch][i]));
          view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
          offset += 2;
        }
      }
      return new Blob([ab], { type: 'audio/wav' });
    }
  }

  global.AudioEngine = AudioEngine;
})(window);
