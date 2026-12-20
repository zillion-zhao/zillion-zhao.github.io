/**
 * midi.js — Standard MIDI File (SMF Type 1) Encoder & Decoder
 * Features:
 *   - Bass-histogram exact sub-beat phase calibration (0.01-beat precision)
 *   - Automatic Downbeat (Beat 1) bar-phase alignment across all tracks (eliminates 1-3 beat barline drift!)
 *   - Extracts MELODY track AND preserves original MIDI accompaniment track (PIANO / harmony) for A/B comparison
 *   - Phrase-boundary-aware Chorus (climax) bar locator
 */
(function (global) {
  'use strict';

  const T = global.MusicTheory;

  function writeVLQ(val) {
    let v = Math.max(0, Math.floor(val));
    const bytes = [v & 0x7F];
    v >>= 7;
    while (v > 0) {
      bytes.unshift((v & 0x7F) | 0x80);
      v >>= 7;
    }
    return bytes;
  }

  function strBytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0x7F);
    return out;
  }

  function uint32Bytes(n) {
    return [(n >>> 24) & 0xFF, (n >>> 16) & 0xFF, (n >>> 8) & 0xFF, n & 0xFF];
  }

  function uint16Bytes(n) {
    return [(n >>> 8) & 0xFF, n & 0xFF];
  }

  function buildTrackChunk(events) {
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const data = [];
    let lastTick = 0;
    for (const ev of events) {
      const delta = Math.max(0, ev.tick - lastTick);
      data.push(...writeVLQ(delta));
      data.push(...ev.bytes);
      lastTick = ev.tick;
    }
    data.push(0x00, 0xFF, 0x2F, 0x00);
    return [...strBytes('MTrk'), ...uint32Bytes(data.length), ...data];
  }

  function makeNoteTrack(name, channel, program, notes, ppq) {
    const events = [
      { tick: 0, order: 0, bytes: [0xFF, 0x03, name.length, ...strBytes(name)] },
      { tick: 0, order: 1, bytes: [0xC0 | (channel & 0x0F), program & 0x7F] }
    ];
    for (const n of notes) {
      const startTick = Math.round(n.start * ppq);
      const endTick = Math.max(startTick + 12, Math.round((n.start + n.duration) * ppq));
      const vel = Math.max(25, Math.min(127, Math.round(n.velocity || 85)));
      const pitch = Math.max(0, Math.min(127, Math.round(n.midi)));
      events.push({ tick: startTick, order: 3, bytes: [0x90 | (channel & 0x0F), pitch, vel] });
      events.push({ tick: endTick, order: 2, bytes: [0x80 | (channel & 0x0F), pitch, 0x40] });
    }
    return buildTrackChunk(events);
  }

  function exportMidi({ melodyNotes, accompanimentNotes, progression, bpm, beatsPerBar, keyRoot, mode, instrument }) {
    const ppq = 480;
    const progMap = { piano: 0, epiano: 4, choir: 48, pluck: 46 };
    const gmProgram = progMap[instrument] ?? 0;

    const usPerBeat = Math.round(60000000 / Math.max(30, bpm || 108));
    const sf = T.getKeySignatureCount(keyRoot, mode);
    const sfByte = sf < 0 ? (256 + sf) : sf;
    const miByte = mode === 'minor' ? 1 : 0;

    const metaEvents = [
      { tick: 0, order: 0, bytes: [0xFF, 0x03, 15, ...strBytes('Harmonia Studio')] },
      { tick: 0, order: 1, bytes: [0xFF, 0x51, 0x03, (usPerBeat >> 16) & 0xFF, (usPerBeat >> 8) & 0xFF, usPerBeat & 0xFF] },
      { tick: 0, order: 2, bytes: [0xFF, 0x58, 0x04, beatsPerBar || 4, 2, 24, 8] },
      { tick: 0, order: 3, bytes: [0xFF, 0x59, 0x02, sfByte & 0xFF, miByte] }
    ];

    if (progression) {
      for (const seg of progression) {
        const label = `${seg.chord.symbol} (${seg.chord.roman})`.replace(/[^\x20-\x7E]/g, '');
        if (label.length > 0) {
          metaEvents.push({
            tick: Math.round(seg.start * ppq),
            order: 4,
            bytes: [0xFF, 0x06, label.length, ...strBytes(label)]
          });
        }
      }
    }

    const altoNotes = accompanimentNotes.filter(n => n.voice === 'alto');
    const tenorNotes = accompanimentNotes.filter(n => n.voice === 'tenor');
    const bassNotes = accompanimentNotes.filter(n => n.voice === 'bass');

    const tracks = [
      buildTrackChunk(metaEvents),
      makeNoteTrack('MELODY', 0, gmProgram, melodyNotes, ppq),
      makeNoteTrack('ALTO', 1, gmProgram, altoNotes, ppq),
      makeNoteTrack('TENOR', 2, gmProgram, tenorNotes, ppq),
      makeNoteTrack('BASS', 3, gmProgram, bassNotes, ppq)
    ];

    const header = [
      ...strBytes('MThd'),
      ...uint32Bytes(6),
      ...uint16Bytes(1),
      ...uint16Bytes(tracks.length),
      ...uint16Bytes(ppq)
    ];

    const totalLen = header.length + tracks.reduce((sum, tr) => sum + tr.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    out.set(header, pos);
    pos += header.length;
    for (const tr of tracks) {
      out.set(tr, pos);
      pos += tr.length;
    }

    return new Blob([out], { type: 'audio/midi' });
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
  }

  /**
   * Detect exact sub-beat phase in (-0.15 .. +0.85] using a 100-bin bass/long-note histogram,
   * then detect the true Downbeat (Beat 1) residue in [0 .. beatsPerBar-1] via bass root changes & chord stacks.
   */
  function detectTrueBarGrid(melTrack, accTracks, beatsPerBar) {
    const accNotes = accTracks.flatMap(tr => tr.notes);
    const bassPool = (accNotes.length >= 16 ? accNotes : melTrack.notes).filter(n => n.midi < 58);
    const phaseSrc = bassPool.length >= 10 ? bassPool : (accNotes.length >= 10 ? accNotes : melTrack.notes);

    // 1. Sub-beat phase via 100-bin smoothed histogram
    const bins = new Float64Array(100);
    for (const n of phaseSrc) {
      const frac = ((n.start % 1) + 1) % 1;
      const idx = Math.round(frac * 100) % 100;
      const w = Math.min(4, n.duration) * (n.midi < 50 ? 2.2 : 1.0);
      bins[idx] += w;
      bins[(idx + 99) % 100] += w * 0.5;
      bins[(idx + 1) % 100] += w * 0.5;
    }
    let bestBin = 0;
    for (let i = 1; i < 100; i++) {
      if (bins[i] > bins[bestBin]) bestBin = i;
    }
    let phase = bestBin / 100;
    if (phase > 0.85) phase -= 1;

    // 2. Downbeat residue r in [0 .. beatsPerBar-1]
    const scores = new Array(beatsPerBar).fill(0);
    const sortedBass = (bassPool.length >= 6 ? bassPool : melTrack.notes)
      .slice()
      .sort((a, b) => a.start - b.start);

    let prevBassPc = -1;
    let prevBassBeat = -99;
    for (const n of sortedBass) {
      const b = n.start - phase;
      const bRound = Math.round(b);
      if (Math.abs(b - bRound) > 0.14) continue;
      const r = ((bRound % beatsPerBar) + beatsPerBar) % beatsPerBar;
      const pc = n.midi % 12;
      let w = Math.min(4, n.duration) * (n.midi < 50 ? 2.0 : 1.2);
      if (pc !== prevBassPc && bRound - prevBassBeat >= 1) {
        w *= 2.8; // New harmonic root in bass!
        prevBassPc = pc;
        prevBassBeat = bRound;
      }
      scores[r] += w;
    }

    // Simultaneous vertical chord stacks in accompaniment
    if (accNotes.length > 0) {
      const byBeat = new Map();
      for (const n of accNotes) {
        const b = n.start - phase;
        const bRound = Math.round(b);
        if (Math.abs(b - bRound) > 0.12) continue;
        byBeat.set(bRound, (byBeat.get(bRound) || 0) + 1);
      }
      for (const [bRound, cnt] of byBeat.entries()) {
        if (cnt >= 3) {
          const r = ((bRound % beatsPerBar) + beatsPerBar) % beatsPerBar;
          scores[r] += cnt * 0.9;
        }
      }
    }

    // Anchor boost for the very first bass hit of the arrangement (disambiguates Beat 1 vs Beat 3 in 4/4)
    if (sortedBass.length > 0) {
      const firstB = Math.round(sortedBass[0].start - phase);
      const r0 = ((firstB % beatsPerBar) + beatsPerBar) % beatsPerBar;
      scores[r0] *= 1.18;
    }

    let bestR = 0;
    for (let r = 1; r < beatsPerBar; r++) {
      if (scores[r] > scores[bestR]) bestR = r;
    }

    const downbeatOffset = phase + bestR; // True Bar Downbeats occur at downbeatOffset + k * beatsPerBar

    // Align Bar 1 Beat 1 to the true downbeat at or immediately before the first vocal note
    const firstMelBeat = melTrack.notes[0].start;
    const kStart = Math.floor((firstMelBeat - downbeatOffset + 0.14) / beatsPerBar);
    const barZeroBeat = downbeatOffset + kStart * beatsPerBar;

    return { phase, bestR, downbeatOffset, barZeroBeat };
  }

  /**
   * Parse Standard MIDI File (.mid) with true barline alignment + preserved original MIDI accompaniment!
   */
  function parseMidiFile(arrayBuffer, options) {
    const opts = Object.assign({
      beatsPerBarHint: null,
      maxBars: null
    }, options || {});

    const view = new DataView(arrayBuffer);
    let pos = 0;

    function readStr(n) {
      let s = '';
      for (let i = 0; i < n && pos < view.byteLength; i++) s += String.fromCharCode(view.getUint8(pos++));
      return s;
    }
    function readU32() { const v = view.getUint32(pos); pos += 4; return v; }
    function readU16() { const v = view.getUint16(pos); pos += 2; return v; }
    function readVLQ() {
      let v = 0;
      while (pos < view.byteLength) {
        const b = view.getUint8(pos++);
        v = (v << 7) | (b & 0x7F);
        if ((b & 0x80) === 0) break;
      }
      return v;
    }

    const magic = readStr(4);
    if (magic !== 'MThd') throw new Error('无效的 MIDI 文件头 (缺少 MThd)');
    const headerLen = readU32();
    readU16();
    const numTracks = readU16();
    const division = readU16();
    const ppq = (division & 0x8000) ? 480 : division;
    pos = 8 + headerLen;

    const tempos = [];
    let detectedBeatsPerBar = opts.beatsPerBarHint || 4;
    const tracks = [];

    for (let t = 0; t < numTracks && pos + 8 <= view.byteLength; t++) {
      const chunkId = readStr(4);
      const chunkLen = readU32();
      const endPos = Math.min(view.byteLength, pos + chunkLen);

      if (chunkId !== 'MTrk') { pos = endPos; continue; }

      let tick = 0;
      let runningStatus = 0;
      let trackName = '';
      const openNotes = new Map();
      const notes = [];

      while (pos < endPos) {
        tick += readVLQ();
        if (pos >= endPos) break;
        let status = view.getUint8(pos);
        if (status < 0x80) status = runningStatus;
        else { pos++; if (status < 0xF0) runningStatus = status; }

        if (status === 0xFF) {
          const metaType = view.getUint8(pos++);
          const len = readVLQ();
          if (metaType === 0x03 && len > 0 && pos + len <= endPos) {
            let nm = '';
            for (let k = 0; k < len; k++) nm += String.fromCharCode(view.getUint8(pos + k));
            trackName = nm.trim();
          } else if (metaType === 0x51 && len === 3 && pos + 3 <= endPos) {
            const us = (view.getUint8(pos) << 16) | (view.getUint8(pos + 1) << 8) | view.getUint8(pos + 2);
            if (us > 0) tempos.push(60000000 / us);
          } else if (metaType === 0x58 && len >= 2 && pos + 2 <= endPos && !opts.beatsPerBarHint) {
            const num = view.getUint8(pos);
            if (num === 3 || num === 6) detectedBeatsPerBar = 3;
            else if (num === 4 || num === 2) detectedBeatsPerBar = 4;
          }
          pos += len;
        } else if (status === 0xF0 || status === 0xF7) {
          pos += readVLQ();
        } else {
          const type = status & 0xF0;
          const ch = status & 0x0F;
          const d1 = view.getUint8(pos++);
          const d2 = (type === 0xC0 || type === 0xD0) ? 0 : view.getUint8(pos++);

          if (ch === 9) continue; // Skip drums

          if (type === 0x90 && d2 > 0) {
            openNotes.set(`${ch}_${d1}`, { startTick: tick, midi: d1, velocity: d2 });
          } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
            const key = `${ch}_${d1}`;
            const on = openNotes.get(key);
            if (on) {
              const durTicks = Math.max(ppq / 8, tick - on.startTick);
              notes.push({
                start: on.startTick / ppq,
                duration: durTicks / ppq,
                midi: on.midi,
                velocity: on.velocity
              });
              openNotes.delete(key);
            }
          }
        }
      }

      if (notes.length > 0) {
        notes.sort((a, b) => a.start - b.start || b.midi - a.midi);
        const avgPitch = notes.reduce((s, n) => s + n.midi, 0) / notes.length;
        tracks.push({ name: trackName, notes, avgPitch });
      }
      pos = endPos;
    }

    if (tracks.length === 0) throw new Error('该 MIDI 文件中未找到音符轨');

    // 1. Identify MELODY track vs Original Accompaniment tracks (PIANO / harmony)
    let melodyTrack = tracks.find(tr => /melody|vocal|voice|lead|soprano/i.test(tr.name));
    if (!melodyTrack) {
      const sorted = tracks.slice().sort((a, b) => b.avgPitch - a.avgPitch);
      melodyTrack = sorted[0];
    }
    const pianoTrack = tracks.find(tr => tr !== melodyTrack && /piano|accomp|chord|harmony|keys/i.test(tr.name));
    const accTracks = pianoTrack ? [pianoTrack] : tracks.filter(tr => tr !== melodyTrack);

    const detectedBpm = tempos.length > 0
      ? Math.max(55, Math.min(176, Math.round(median(tempos))))
      : 108;

    // 2. Detect true Downbeat barline grid!
    const grid = detectTrueBarGrid(melodyTrack, accTracks, detectedBeatsPerBar);
    const barZero = grid.barZeroBeat;

    // 3. Quantize MELODY notes onto the true bar-aligned 1/16th grid
    const quantizedMel = [];
    for (const n of melodyTrack.notes) {
      const adjStart = n.start - barZero;
      if (adjStart < -0.15) continue;
      const startQ = Math.max(0, Math.round(adjStart * 4) / 4);
      const durQ = Math.max(0.25, Math.round(n.duration * 4) / 4);
      if (opts.maxBars && startQ >= opts.maxBars * detectedBeatsPerBar) break;

      const existing = quantizedMel.find(q => Math.abs(q.start - startQ) < 0.05);
      if (existing) {
        if (n.midi > existing.midi) {
          existing.midi = n.midi;
          existing.duration = durQ;
        }
      } else {
        let midi = n.midi;
        while (midi < 52) midi += 12;
        while (midi > 84) midi -= 12;
        quantizedMel.push({ start: startQ, duration: durQ, midi, velocity: n.velocity || 96 });
      }
    }

    quantizedMel.sort((a, b) => a.start - b.start);
    for (let i = 0; i < quantizedMel.length - 1; i++) {
      const maxDur = quantizedMel[i + 1].start - quantizedMel[i].start;
      if (quantizedMel[i].duration > maxDur && maxDur >= 0.25) {
        quantizedMel[i].duration = maxDur;
      }
    }

    // 4. Preserve Original MIDI Accompaniment notes aligned to the EXACT same barZero!
    const originalAccompaniment = [];
    for (const tr of accTracks) {
      for (const n of tr.notes) {
        const adjStart = n.start - barZero;
        if (adjStart < -0.12) continue;
        const startQ = Math.max(0, Math.round(adjStart * 4) / 4);
        const durQ = Math.max(0.25, Math.round(n.duration * 4) / 4);
        if (opts.maxBars && startQ >= opts.maxBars * detectedBeatsPerBar) continue;
        const voice = n.midi < 53 ? 'bass' : (n.midi < 63 ? 'tenor' : 'alto');
        originalAccompaniment.push({
          start: startQ,
          duration: durQ,
          midi: n.midi,
          velocity: Math.min(86, Math.max(42, Math.round((n.velocity || 70) * 0.85))),
          voice
        });
      }
    }
    originalAccompaniment.sort((a, b) => a.start - b.start || a.midi - b.midi);

    const lastEnd = quantizedMel.reduce((m, n) => Math.max(m, n.start + n.duration), detectedBeatsPerBar * 4);
    const totalBars = Math.max(4, Math.ceil(lastEnd / detectedBeatsPerBar));

    // 5. Phrase-aware Chorus locator on the TRUE bar grid!
    // Rewards high-register melodic climax bars that begin right after a vocal rest/breath boundary.
    let chorusBar = 0;
    if (totalBars >= 16) {
      const winBars = 8;
      let bestScore = -1e9;
      const minBar = Math.max(4, Math.floor(totalBars * 0.20));
      const maxBar = Math.min(totalBars - winBars, Math.floor(totalBars * 0.68));
      for (let b = minBar; b <= maxBar; b++) {
        const sBeat = b * detectedBeatsPerBar;
        const eBeat = (b + winBars) * detectedBeatsPerBar;
        const slice = quantizedMel.filter(n => n.start >= sBeat && n.start < eBeat);
        if (slice.length < 10) continue;

        const avgP = slice.reduce((s, n) => s + n.midi, 0) / slice.length;
        const maxP = Math.max(...slice.map(n => n.midi));

        // Check for a vocal phrase break right before bar b (or before a pickup at bar b - 1 beat)
        const prevNotes = quantizedMel.filter(n => n.start < sBeat - 0.1);
        const lastPrev = prevNotes[prevNotes.length - 1];
        const firstInBar = slice[0];
        const gapBefore = lastPrev ? (firstInBar.start - (lastPrev.start + lastPrev.duration)) : 4;
        const startsNearDownbeat = (firstInBar.start - sBeat) <= 1.25;
        let phraseBonus = 0;
        if (gapBefore >= 0.75 && startsNearDownbeat) phraseBonus += 8.0;
        else if (gapBefore >= 0.35 && startsNearDownbeat) phraseBonus += 3.5;
        // Prefer even/4-bar hypermeter boundaries slightly
        if (b % 4 === 0) phraseBonus += 2.5;
        else if (b % 2 === 0) phraseBonus += 1.0;

        const score = avgP * 1.3 + maxP * 0.55 + Math.min(35, slice.length) * 0.35 + phraseBonus;
        if (score > bestScore) {
          bestScore = score;
          chorusBar = b;
        }
      }
    }

    return {
      notes: quantizedMel,
      originalAccompaniment,
      hasOriginalHarmony: originalAccompaniment.length >= 12,
      bpm: detectedBpm,
      beatsPerBar: detectedBeatsPerBar,
      bars: totalBars,
      chorusBar,
      trackName: melodyTrack.name || 'Melody',
      barGridInfo: grid
    };
  }

  function sliceNotesByBars(allNotes, startBar, numBars, beatsPerBar) {
    const startBeat = startBar * beatsPerBar;
    const endBeat = (startBar + numBars) * beatsPerBar;
    return allNotes
      .filter(n => n.start >= startBeat - 0.01 && n.start < endBeat - 0.01)
      .map(n => ({
        start: Math.max(0, Math.round((n.start - startBeat) * 16) / 16),
        duration: Math.max(0.25, Math.min(endBeat - n.start, n.duration)),
        midi: n.midi,
        velocity: n.velocity || 96,
        voice: n.voice
      }));
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  global.MidiIO = {
    exportMidi,
    parseMidiFile,
    sliceNotesByBars,
    base64ToArrayBuffer
  };
})(window);
