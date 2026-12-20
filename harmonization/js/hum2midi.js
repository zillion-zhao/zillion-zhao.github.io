/**
 * hum2midi.js — Real Human Humming-to-MIDI Engine
 * Implements:
 *   - YIN Fundamental Frequency Estimator (de Cheveigné & Kawahara 2002) with parabolic interpolation
 *   - Adaptive noise-floor gating & vocal-band pre-filtering (80Hz - 900Hz)
 *   - Median pitch contour smoothing + octave-jump repair
 *   - Global vocal tuning-offset calibration (compensates for singing slightly sharp/flat of A=440Hz)
 *   - Pitch-change + Energy re-articulation onset detection (handles repeated notes like "da-da-da")
 *   - Beat quantization + automatic baritone-to-melody octave centering
 * Supports both Live Microphone recording (with real-time pitch/level telemetry) and Audio File upload!
 */
(function (global) {
  'use strict';

  const T = global.MusicTheory;

  // Vocal humming frequency bounds (E2 ~82Hz up to A5 ~880Hz)
  const MIN_F0 = 80;
  const MAX_F0 = 900;

  /**
   * Estimate fundamental frequency f0 of a single mono PCM frame using YIN + CMNDF + parabolic interpolation.
   * Returns { freq, confidence, rms } where freq is 0 if unvoiced.
   */
  function yinDetectFrame(frame, sampleRate, yinThreshold = 0.16) {
    const N = frame.length;
    const halfN = Math.floor(N / 2);

    // 1. Remove DC offset & compute RMS energy
    let mean = 0;
    for (let i = 0; i < N; i++) mean += frame[i];
    mean /= N;

    let energy = 0;
    const x = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const v = frame[i] - mean;
      x[i] = v;
      energy += v * v;
    }
    const rms = Math.sqrt(energy / N);
    if (rms < 0.004) {
      return { freq: 0, confidence: 0, rms };
    }

    // 2. Simple 1-pole low-pass pre-filter (~1100Hz cutoff) to attenuate breath hiss & upper formants
    const rc = 1 / (2 * Math.PI * 1100);
    const dt = 1 / sampleRate;
    const alpha = dt / (rc + dt);
    const xf = new Float32Array(N);
    xf[0] = x[0];
    for (let i = 1; i < N; i++) {
      xf[i] = xf[i - 1] + alpha * (x[i] - xf[i - 1]);
    }

    const minTau = Math.max(2, Math.floor(sampleRate / MAX_F0));
    const maxTau = Math.min(halfN - 2, Math.ceil(sampleRate / MIN_F0));
    if (maxTau <= minTau) return { freq: 0, confidence: 0, rms };

    // 3. YIN Difference Function d(tau) & Cumulative Mean Normalized Difference d'(tau)
    const cmndf = new Float32Array(maxTau + 1);
    cmndf[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= maxTau; tau++) {
      let sum = 0;
      for (let j = 0; j < halfN; j++) {
        const diff = xf[j] - xf[j + tau];
        sum += diff * diff;
      }
      runningSum += sum;
      cmndf[tau] = runningSum > 0 ? (sum * tau) / runningSum : 1;
    }

    // 4. Absolute threshold search: find first local minimum below threshold
    let tauEstimate = -1;
    for (let tau = minTau; tau < maxTau; tau++) {
      if (cmndf[tau] < yinThreshold) {
        while (tau + 1 < maxTau && cmndf[tau + 1] < cmndf[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    // Fallback: global minimum within vocal lag bounds if still reasonably periodic
    if (tauEstimate === -1) {
      let minVal = 1;
      let minIdx = -1;
      for (let tau = minTau; tau < maxTau; tau++) {
        if (cmndf[tau] < minVal) {
          minVal = cmndf[tau];
          minIdx = tau;
        }
      }
      if (minIdx !== -1 && minVal < 0.34) {
        tauEstimate = minIdx;
      } else {
        return { freq: 0, confidence: 0, rms };
      }
    }

    // 5. Parabolic interpolation around tauEstimate for sub-sample precision
    let betterTau = tauEstimate;
    if (tauEstimate > minTau && tauEstimate < maxTau) {
      const s0 = cmndf[tauEstimate - 1];
      const s1 = cmndf[tauEstimate];
      const s2 = cmndf[tauEstimate + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) {
        const delta = (s2 - s0) / denom;
        if (Math.abs(delta) < 1) {
          betterTau = tauEstimate + delta;
        }
      }
    }

    const freq = sampleRate / betterTau;
    const confidence = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
    if (freq < MIN_F0 || freq > MAX_F0) {
      return { freq: 0, confidence: 0, rms };
    }
    return { freq, confidence, rms };
  }

  function freqToFloatMidi(freq) {
    return 69 + 12 * Math.log2(freq / 440);
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
  }

  /**
   * Core offline transcription pipeline:
   * Takes mono Float32Array samples + sampleRate + musical options -> quantized MIDI melody notes + diagnostics!
   */
  function transcribeSamples(samples, sampleRate, options) {
    const opts = Object.assign({
      bpm: 108,
      beatsPerBar: 4,
      maxBars: 8,
      quantizeGrid: 0.5, // 0.5 = eighth note, 0.25 = sixteenth note
      trimLeadingSilence: true,
      autoOctaveCenter: true, // transpose male baritone humming up into melody register C4-C6
      minNoteMs: 85,
      scaleSnap: false,
      keyRoot: 0,
      mode: 'major'
    }, options || {});

    const frameSize = sampleRate >= 40000 ? 2048 : 1024;
    const hopSize = Math.floor(frameSize / 4); // ~11ms hop
    const hopSec = hopSize / sampleRate;

    if (!samples || samples.length < frameSize) {
      return { notes: [], frames: [], tuningOffsetCents: 0, rawSegments: [], pitchRange: null };
    }

    // 1. Frame-by-frame YIN pitch & RMS extraction
    const frames = [];
    const rmsList = [];
    for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
      const slice = samples.subarray(start, start + frameSize);
      const res = yinDetectFrame(slice, sampleRate, 0.16);
      const timeSec = (start + frameSize * 0.5) / sampleRate;
      const floatMidi = res.freq > 0 ? freqToFloatMidi(res.freq) : 0;
      frames.push({
        time: timeSec,
        freq: res.freq,
        midi: floatMidi,
        conf: res.confidence,
        rms: res.rms,
        voiced: false
      });
      rmsList.push(res.rms);
    }

    // 2. Adaptive noise-floor energy gating
    const sortedRms = rmsList.slice().sort((a, b) => a - b);
    const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.18)] || 0.004;
    const peakRms = sortedRms[Math.floor(sortedRms.length * 0.98)] || 0.05;
    const energyGate = Math.max(0.008, noiseFloor * 2.2, peakRms * 0.11);

    for (const f of frames) {
      f.voiced = f.freq > 0 && f.rms >= energyGate && f.conf >= 0.68;
    }

    // Bridge tiny 1-2 frame unvoiced dropouts inside continuous humming
    for (let i = 1; i < frames.length - 1; i++) {
      if (!frames[i].voiced && frames[i - 1].voiced && frames[i + 1].voiced) {
        if (Math.abs(frames[i - 1].midi - frames[i + 1].midi) < 1.5) {
          frames[i].voiced = true;
          frames[i].midi = (frames[i - 1].midi + frames[i + 1].midi) / 2;
        }
      }
    }

    // 3. 5-frame median smoothing on voiced pitch contour to strip vocal scoop/jitter
    const smoothedMidi = frames.map((f, idx) => {
      if (!f.voiced) return 0;
      const win = [];
      for (let k = -2; k <= 2; k++) {
        const nb = frames[idx + k];
        if (nb && nb.voiced) win.push(nb.midi);
      }
      return win.length ? median(win) : f.midi;
    });

    // Octave-jump glitch suppression (isolated frames jumping +/-12 semitones from local median)
    const voicedAll = smoothedMidi.filter(m => m > 0);
    if (voicedAll.length === 0) {
      return { notes: [], frames, tuningOffsetCents: 0, rawSegments: [], pitchRange: null };
    }
    const globalMedianMidi = median(voicedAll);
    for (let i = 0; i < frames.length; i++) {
      if (!frames[i].voiced) continue;
      let m = smoothedMidi[i];
      if (m - globalMedianMidi > 10.5 && m - 12 >= 36) m -= 12;
      else if (globalMedianMidi - m > 10.5 && m + 12 <= 88) m += 12;
      frames[i].smoothMidi = m;
    }

    // 4. Global vocal tuning-offset calibration (circular median fractional deviation mod 1 semitone)
    const deviations = [];
    for (const f of frames) {
      if (f.voiced && f.smoothMidi > 0) {
        const dev = f.smoothMidi - Math.round(f.smoothMidi);
        deviations.push(dev);
      }
    }
    const tuningOffset = deviations.length >= 6 ? median(deviations) : 0;
    const tuningOffsetCents = Math.round(tuningOffset * 100);

    for (const f of frames) {
      if (f.voiced && f.smoothMidi > 0) {
        f.calMidi = f.smoothMidi - tuningOffset;
      } else {
        f.calMidi = 0;
      }
    }

    // 5. Note Segmentation (voicing boundary + pitch change >= 0.85 semitone + energy dip/re-attack onset)
    const rawSegments = [];
    let segStart = -1;
    let segMidis = [];
    let segPeakRms = 0;
    let localMinRms = Infinity;
    let pitchShiftStreak = 0;

    const flushSegment = (endIdx) => {
      if (segStart < 0 || segMidis.length === 0) {
        segStart = -1;
        segMidis = [];
        return;
      }
      const startTime = frames[segStart].time;
      const endTime = frames[Math.min(frames.length - 1, endIdx)].time + hopSec;
      const durMs = (endTime - startTime) * 1000;
      if (durMs >= opts.minNoteMs && segMidis.length >= 4) {
        // Use interior 70% of frames to avoid vocal attack scoop & release droop
        const trim = Math.floor(segMidis.length * 0.15);
        const core = segMidis.slice(trim, segMidis.length - trim);
        const estMidi = Math.round(median(core.length ? core : segMidis));
        rawSegments.push({
          startSec: startTime,
          endSec: endTime,
          durSec: endTime - startTime,
          midi: estMidi,
          peakRms: segPeakRms
        });
      }
      segStart = -1;
      segMidis = [];
      segPeakRms = 0;
      localMinRms = Infinity;
      pitchShiftStreak = 0;
    };

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (!f.voiced) {
        flushSegment(i - 1);
        continue;
      }

      if (segStart < 0) {
        segStart = i;
        segMidis = [f.calMidi];
        segPeakRms = f.rms;
        localMinRms = f.rms;
        pitchShiftStreak = 0;
        continue;
      }

      const curAnchor = median(segMidis.slice(-Math.min(segMidis.length, 10)));
      const pitchDiff = Math.abs(f.calMidi - curAnchor);

      // Check for pitch change sustained for 3 frames (~33ms)
      if (pitchDiff >= 0.82) {
        pitchShiftStreak++;
        if (pitchShiftStreak >= 3) {
          flushSegment(i - 3);
          segStart = i - 2;
          segMidis = [frames[i - 2].calMidi, frames[i - 1].calMidi, f.calMidi];
          segPeakRms = Math.max(frames[i - 2].rms, frames[i - 1].rms, f.rms);
          localMinRms = f.rms;
          pitchShiftStreak = 0;
          continue;
        }
      } else {
        pitchShiftStreak = 0;
      }

      // Check for repeated-note re-articulation (energy dips below 45% of peak, then rebounds sharply by > 1.75x)
      if (f.rms < localMinRms) localMinRms = f.rms;
      if (f.rms > segPeakRms) segPeakRms = f.rms;

      const segDurSoFar = (i - segStart) * hopSec;
      const dippedLow = localMinRms < segPeakRms * 0.45;
      const rebounded = f.rms > localMinRms * 1.75 && f.rms > energyGate * 1.5;
      if (segDurSoFar >= 0.14 && dippedLow && rebounded && i >= 2 && f.rms > frames[i - 1].rms && frames[i - 1].rms > frames[i - 2].rms) {
        flushSegment(i - 2);
        segStart = i - 1;
        segMidis = [frames[i - 1].calMidi, f.calMidi];
        segPeakRms = f.rms;
        localMinRms = f.rms;
        continue;
      }

      segMidis.push(f.calMidi);
    }
    flushSegment(frames.length - 1);

    if (rawSegments.length === 0) {
      return { notes: [], frames, tuningOffsetCents, rawSegments: [], pitchRange: null };
    }

    // 6. Optional octave lift if user hummed in lower vocal register (< C4 = 60)
    let octaveShift = 0;
    if (opts.autoOctaveCenter) {
      const medNote = median(rawSegments.map(s => s.midi));
      while (medNote + octaveShift < 61) octaveShift += 12;
      while (medNote + octaveShift > 77) octaveShift -= 12;
    }

    // 7. Convert seconds -> beats & rhythmic quantization
    const secPerBeat = 60 / Math.max(40, opts.bpm);
    const grid = opts.quantizeGrid || 0.5;
    const t0 = opts.trimLeadingSilence ? rawSegments[0].startSec : 0;
    const maxBeats = opts.maxBars * opts.beatsPerBar;

    let quantized = [];
    for (const seg of rawSegments) {
      const rawStartBeat = Math.max(0, (seg.startSec - t0) / secPerBeat);
      const rawDurBeat = Math.max(grid, seg.durSec / secPerBeat);

      const startQ = Math.round(rawStartBeat / grid) * grid;
      const durQ = Math.max(grid, Math.round(rawDurBeat / grid) * grid);
      if (startQ >= maxBeats - 0.01) break;

      let midi = seg.midi + octaveShift;
      midi = Math.max(48, Math.min(84, midi));

      // Velocity proportional to vocal loudness (78..108)
      const relLoud = Math.min(1, seg.peakRms / Math.max(0.01, peakRms));
      const velocity = Math.round(78 + relLoud * 30);

      quantized.push({
        start: Math.round(startQ * 16) / 16,
        duration: Math.round(Math.min(maxBeats - startQ, durQ) * 16) / 16,
        midi,
        velocity
      });
    }

    // Merge collisions at identical quantized start times & close micro legato gaps (< 0.26 beats)
    const cleaned = [];
    for (const n of quantized) {
      const prev = cleaned[cleaned.length - 1];
      if (prev && Math.abs(prev.start - n.start) < 0.05) {
        if (n.duration >= prev.duration) cleaned[cleaned.length - 1] = n;
        continue;
      }
      if (prev) {
        const gap = n.start - (prev.start + prev.duration);
        if (gap < 0) {
          // Trim overlap for clean monophonic melody
          prev.duration = Math.max(grid, Math.round((n.start - prev.start) * 16) / 16);
        } else if (gap > 0 && gap <= 0.26 && n.start - prev.start <= 4) {
          // Smooth out slight breath gaps in legato humming
          prev.duration = Math.round((n.start - prev.start) * 16) / 16;
        }
      }
      cleaned.push(n);
    }

    // 8. Optional scale-aware snap (nudges stray 1-semitone out-of-key vocal slips to nearest scale tone)
    let detected = T.detectKey(cleaned);
    if (opts.scaleSnap && cleaned.length >= 3) {
      const scaleSet = new Set(T.getScalePitchClasses(detected.root, detected.mode));
      for (const n of cleaned) {
        const pc = T.mod12(n.midi);
        if (!scaleSet.has(pc)) {
          const upIn = scaleSet.has(T.mod12(pc + 1));
          const downIn = scaleSet.has(T.mod12(pc - 1));
          if (upIn && !downIn) n.midi += 1;
          else if (downIn && !upIn) n.midi -= 1;
          else if (upIn && downIn) n.midi -= 1;
        }
      }
      detected = T.detectKey(cleaned);
    }

    const lastEnd = cleaned.reduce((m, n) => Math.max(m, n.start + n.duration), opts.beatsPerBar);
    const recommendedBars = lastEnd <= opts.beatsPerBar * 2 ? 2 : (lastEnd <= opts.beatsPerBar * 4 ? 4 : 8);

    return {
      notes: cleaned,
      frames,
      rawSegments,
      tuningOffsetCents,
      octaveShift,
      detectedKey: detected,
      recommendedBars
    };
  }

  /**
   * Live Microphone Hum Recorder with real-time YIN pitch monitoring & optional count-in / metronome.
   */
  class HumRecorder {
    constructor() {
      this.ctx = null;
      this.stream = null;
      this.source = null;
      this.processor = null;
      this.chunks = [];
      this.sampleRate = 44100;
      this.isRecording = false;
      this.recordStartTime = 0;
      this.metronomeTimer = null;

      // Live callbacks
      this.onTelemetry = null; // ({ rms, freq, midi, noteName, elapsedSec })
    }

    async start({ bpm = 108, beatsPerBar = 4, useMetronome = true } = {}) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('当前浏览器环境不支持麦克风录音（若通过 file:// 打开，请改用本地 http 服务或直接上传人声音频文件）');
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.sampleRate = this.ctx.sampleRate;

      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });
      } catch (_) {
        // Fallback to plain audio constraint
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      this.chunks = [];
      this.isRecording = true;
      this.recordStartTime = performance.now();

      this.source = this.ctx.createMediaStreamSource(this.stream);
      // ScriptProcessorNode works cleanly under both localhost & file:// without requiring AudioWorklet module CORS
      const bufSize = 2048;
      this.processor = this.ctx.createScriptProcessor(bufSize, 1, 1);

      // Connect through a muted gain node so mic doesn't feedback into speakers
      const silentSink = this.ctx.createGain();
      silentSink.gain.value = 0;

      this.processor.onaudioprocess = (ev) => {
        if (!this.isRecording) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        this.chunks.push(copy);

        if (this.onTelemetry) {
          const det = yinDetectFrame(copy, this.sampleRate, 0.17);
          const midiFloat = det.freq > 0 ? freqToFloatMidi(det.freq) : 0;
          const midiRound = midiFloat > 0 ? Math.round(midiFloat) : 0;
          const cents = midiFloat > 0 ? Math.round((midiFloat - midiRound) * 100) : 0;
          this.onTelemetry({
            rms: det.rms,
            freq: det.freq,
            confidence: det.confidence,
            midi: midiRound,
            cents,
            noteName: midiRound > 0 ? T.midiToName(midiRound, false) : '—',
            elapsedSec: (performance.now() - this.recordStartTime) / 1000,
            waveform: copy
          });
        }
      };

      this.source.connect(this.processor);
      this.processor.connect(silentSink);
      silentSink.connect(this.ctx.destination);

      // Soft visual/audio metronome click to help user stay on beat
      if (useMetronome) {
        let beatIdx = 0;
        const playClick = () => {
          if (!this.isRecording || !this.ctx) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(beatIdx % beatsPerBar === 0 ? 1150 : 780, now);
          g.gain.setValueAtTime(beatIdx % beatsPerBar === 0 ? 0.14 : 0.08, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
          osc.connect(g);
          g.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.045);
          beatIdx++;
        };
        playClick();
        this.metronomeTimer = setInterval(playClick, (60 / bpm) * 1000);
      }
    }

    stop() {
      this.isRecording = false;
      if (this.metronomeTimer) {
        clearInterval(this.metronomeTimer);
        this.metronomeTimer = null;
      }
      if (this.processor) {
        try { this.processor.disconnect(); } catch (_) {}
        this.processor = null;
      }
      if (this.source) {
        try { this.source.disconnect(); } catch (_) {}
        this.source = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach(t => t.stop());
        this.stream = null;
      }
      const sr = this.sampleRate;
      if (this.ctx) {
        try { this.ctx.close(); } catch (_) {}
        this.ctx = null;
      }

      // Concatenate recorded mono PCM chunks
      const totalLen = this.chunks.reduce((sum, c) => sum + c.length, 0);
      const merged = new Float32Array(totalLen);
      let off = 0;
      for (const c of this.chunks) {
        merged.set(c, off);
        off += c.length;
      }
      this.chunks = [];
      return { samples: merged, sampleRate: sr };
    }
  }

  /**
   * Decode an uploaded audio file (WAV/MP3/M4A/OGG/WebM) into mono Float32Array PCM for transcription.
   */
  async function decodeAudioFile(arrayBuffer) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const audioBuf = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const len = audioBuf.length;
      const mono = new Float32Array(len);
      const numCh = audioBuf.numberOfChannels;
      for (let ch = 0; ch < numCh; ch++) {
        const data = audioBuf.getChannelData(ch);
        for (let i = 0; i < len; i++) mono[i] += data[i] / numCh;
      }
      return { samples: mono, sampleRate: audioBuf.sampleRate, durationSec: audioBuf.duration };
    } finally {
      try { ctx.close(); } catch (_) {}
    }
  }

  global.HumToMidi = {
    yinDetectFrame,
    transcribeSamples,
    decodeAudioFile,
    HumRecorder
  };
})(window);
