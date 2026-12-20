/**
 * harmonizer.js — Viterbi DP Chord Progression Optimizer, SATB Voice-Leading Engine,
 * Accompaniment Texture Realizer & Voice-Leading Quality Analyzer.
 */
(function (global) {
  'use strict';

  const T = global.MusicTheory;

  /**
   * Build the style-specific chord vocabulary in a given key & mode.
   * Each template defines:
   *  id, roman, func ('T' | 'S' | 'D' | 'M'), degOffset (semitones from keyRoot),
   *  quality, bassOffset (optional inversion), complexity (0 = basic, 1 = medium, 2 = rich)
   */
  function buildChordVocabulary(keyRoot, mode, style, complexity) {
    const isMin = mode === 'minor';
    const raw = [];

    if (style === 'classical') {
      if (!isMin) {
        raw.push(
          { id: 'I',      roman: 'I',      func: 'T', deg: 0,  quality: 'maj',  comp: 0 },
          { id: 'I6',     roman: 'I⁶',     func: 'T', deg: 0,  quality: 'maj',  bassDeg: 4, comp: 1 },
          { id: 'ii',     roman: 'ii',     func: 'S', deg: 2,  quality: 'min',  comp: 0 },
          { id: 'ii6',    roman: 'ii⁶',    func: 'S', deg: 2,  quality: 'min',  bassDeg: 5, comp: 1 },
          { id: 'ii7',    roman: 'ii⁷',    func: 'S', deg: 2,  quality: 'min7', comp: 1 },
          { id: 'iii',    roman: 'iii',    func: 'T', deg: 4,  quality: 'min',  comp: 0 },
          { id: 'IV',     roman: 'IV',     func: 'S', deg: 5,  quality: 'maj',  comp: 0 },
          { id: 'IV6',    roman: 'IV⁶',    func: 'S', deg: 5,  quality: 'maj',  bassDeg: 9, comp: 1 },
          { id: 'V',      roman: 'V',      func: 'D', deg: 7,  quality: 'maj',  comp: 0 },
          { id: 'V6',     roman: 'V⁶',     func: 'D', deg: 7,  quality: 'maj',  bassDeg: 11, comp: 1 },
          { id: 'V7',     roman: 'V⁷',     func: 'D', deg: 7,  quality: '7',    comp: 0 },
          { id: 'vi',     roman: 'vi',     func: 'T', deg: 9,  quality: 'min',  comp: 0 },
          { id: 'viio6',  roman: 'vii°⁶',  func: 'D', deg: 11, quality: 'dim',  bassDeg: 2, comp: 1 },
          // Secondary dominants & cadential 6/4
          { id: 'I64',    roman: 'I⁶₄',    func: 'D', deg: 0,  quality: 'maj',  bassDeg: 7, comp: 2 },
          { id: 'V/V',    roman: 'V/V',    func: 'S', deg: 2,  quality: '7',    comp: 2 },
          { id: 'V/vi',   roman: 'V/vi',   func: 'D', deg: 4,  quality: '7',    comp: 2 },
          { id: 'V/ii',   roman: 'V/ii',   func: 'T', deg: 9,  quality: '7',    comp: 2 },
          { id: 'iv',     roman: 'iv',     func: 'S', deg: 5,  quality: 'min',  comp: 2 }
        );
      } else {
        raw.push(
          { id: 'i',      roman: 'i',      func: 'T', deg: 0,  quality: 'min',  comp: 0 },
          { id: 'i6',     roman: 'i⁶',     func: 'T', deg: 0,  quality: 'min',  bassDeg: 3, comp: 1 },
          { id: 'iio6',   roman: 'ii°⁶',   func: 'S', deg: 2,  quality: 'dim',  bassDeg: 5, comp: 1 },
          { id: 'iiø7',   roman: 'iiø⁷',   func: 'S', deg: 2,  quality: 'm7b5', comp: 1 },
          { id: 'III',    roman: 'III',    func: 'T', deg: 3,  quality: 'maj',  comp: 0 },
          { id: 'iv',     roman: 'iv',     func: 'S', deg: 5,  quality: 'min',  comp: 0 },
          { id: 'iv6',    roman: 'iv⁶',    func: 'S', deg: 5,  quality: 'min',  bassDeg: 8, comp: 1 },
          { id: 'V',      roman: 'V',      func: 'D', deg: 7,  quality: 'maj',  comp: 0 },
          { id: 'V7',     roman: 'V⁷',     func: 'D', deg: 7,  quality: '7',    comp: 0 },
          { id: 'v',      roman: 'v',      func: 'D', deg: 7,  quality: 'min',  comp: 1 },
          { id: 'VI',     roman: 'VI',     func: 'S', deg: 8,  quality: 'maj',  comp: 0 },
          { id: 'VII',    roman: 'VII',    func: 'D', deg: 10, quality: 'maj',  comp: 1 },
          { id: 'viio7',  roman: 'vii°⁷',  func: 'D', deg: 11, quality: 'dim7', comp: 2 },
          { id: 'V/iv',   roman: 'V/iv',   func: 'T', deg: 0,  quality: '7',    comp: 2 },
          { id: 'V/V',    roman: 'V/V',    func: 'S', deg: 2,  quality: '7',    comp: 2 }
        );
      }
    } else if (style === 'pop') {
      if (!isMin) {
        raw.push(
          { id: 'I',      roman: 'I',       func: 'T', deg: 0,  quality: 'maj',   comp: 0 },
          { id: 'Iadd9',  roman: 'Iadd9',   func: 'T', deg: 0,  quality: 'add9',  comp: 1 },
          { id: 'Imaj7',  roman: 'Imaj7',   func: 'T', deg: 0,  quality: 'maj7',  comp: 1 },
          { id: 'I/3',    roman: 'I/3',     func: 'T', deg: 0,  quality: 'maj',   bassDeg: 4, comp: 1 },
          { id: 'ii7',    roman: 'ii7',     func: 'S', deg: 2,  quality: 'min7',  comp: 0 },
          { id: 'iii7',   roman: 'iii7',    func: 'T', deg: 4,  quality: 'min7',  comp: 0 },
          { id: 'IV',     roman: 'IV',      func: 'S', deg: 5,  quality: 'maj',   comp: 0 },
          { id: 'IVmaj7', roman: 'IVmaj7',  func: 'S', deg: 5,  quality: 'maj7',  comp: 1 },
          { id: 'IVadd9', roman: 'IVadd9',  func: 'S', deg: 5,  quality: 'add9',  comp: 2 },
          { id: 'V',      roman: 'V',       func: 'D', deg: 7,  quality: 'maj',   comp: 0 },
          { id: 'V/7',    roman: 'V/7',     func: 'D', deg: 7,  quality: 'maj',   bassDeg: 11, comp: 1 },
          { id: 'V7sus4', roman: 'V7sus4',  func: 'D', deg: 7,  quality: '7sus4', comp: 1 },
          { id: 'V7',     roman: 'V7',      func: 'D', deg: 7,  quality: '7',     comp: 1 },
          { id: 'vi',     roman: 'vi',      func: 'T', deg: 9,  quality: 'min',   comp: 0 },
          { id: 'vi7',    roman: 'vi7',     func: 'T', deg: 9,  quality: 'min7',  comp: 1 },
          { id: 'bVII',   roman: '♭VII',    func: 'S', deg: 10, quality: 'maj',   comp: 2 },
          { id: 'iv',     roman: 'iv',      func: 'S', deg: 5,  quality: 'min',   comp: 2 },
          { id: 'IV/V',   roman: 'IV/V',    func: 'D', deg: 5,  quality: 'maj',   bassDeg: 7, comp: 2 }
        );
      } else {
        raw.push(
          { id: 'i',      roman: 'i',       func: 'T', deg: 0,  quality: 'min',   comp: 0 },
          { id: 'i7',     roman: 'i7',      func: 'T', deg: 0,  quality: 'min7',  comp: 1 },
          { id: 'III',    roman: 'III',     func: 'T', deg: 3,  quality: 'maj',   comp: 0 },
          { id: 'IIImaj7',roman: 'IIImaj7', func: 'T', deg: 3,  quality: 'maj7',  comp: 1 },
          { id: 'iv',     roman: 'iv',      func: 'S', deg: 5,  quality: 'min',   comp: 0 },
          { id: 'iv7',    roman: 'iv7',     func: 'S', deg: 5,  quality: 'min7',  comp: 1 },
          { id: 'v7',     roman: 'v7',      func: 'D', deg: 7,  quality: 'min7',  comp: 0 },
          { id: 'V7',     roman: 'V7',      func: 'D', deg: 7,  quality: '7',     comp: 1 },
          { id: 'VI',     roman: 'VI',      func: 'S', deg: 8,  quality: 'maj',   comp: 0 },
          { id: 'VImaj7', roman: 'VImaj7',  func: 'S', deg: 8,  quality: 'maj7',  comp: 1 },
          { id: 'VII',    roman: 'VII',     func: 'D', deg: 10, quality: 'maj',   comp: 0 },
          { id: 'iiø7',   roman: 'iiø7',    func: 'S', deg: 2,  quality: 'm7b5',  comp: 2 }
        );
      }
    } else if (style === 'jazz') {
      if (!isMin) {
        raw.push(
          { id: 'Imaj7',  roman: 'Imaj7',   func: 'T', deg: 0,  quality: 'maj7',  comp: 0 },
          { id: 'Imaj9',  roman: 'Imaj9',   func: 'T', deg: 0,  quality: 'maj9',  comp: 1 },
          { id: 'I69',    roman: 'I6/9',    func: 'T', deg: 0,  quality: '69',    comp: 2 },
          { id: 'ii7',    roman: 'ii7',     func: 'S', deg: 2,  quality: 'min7',  comp: 0 },
          { id: 'ii9',    roman: 'ii9',     func: 'S', deg: 2,  quality: 'min9',  comp: 1 },
          { id: 'iii7',   roman: 'iii7',    func: 'T', deg: 4,  quality: 'min7',  comp: 0 },
          { id: 'IVmaj7', roman: 'IVmaj7',  func: 'S', deg: 5,  quality: 'maj7',  comp: 0 },
          { id: 'IVmaj9', roman: 'IVmaj9',  func: 'S', deg: 5,  quality: 'maj9',  comp: 1 },
          { id: 'V7',     roman: 'V7',      func: 'D', deg: 7,  quality: '7',     comp: 0 },
          { id: 'V9',     roman: 'V9',      func: 'D', deg: 7,  quality: '9',     comp: 1 },
          { id: 'V13',    roman: 'V13',     func: 'D', deg: 7,  quality: '13',    comp: 2 },
          { id: 'vi7',    roman: 'vi7',     func: 'T', deg: 9,  quality: 'min7',  comp: 0 },
          { id: 'vi9',    roman: 'vi9',     func: 'T', deg: 9,  quality: 'min9',  comp: 1 },
          { id: 'viiø7',  roman: 'viiø7',   func: 'D', deg: 11, quality: 'm7b5',  comp: 1 },
          // Tritone sub & secondary dominants
          { id: 'bII7',   roman: '♭II7',    func: 'D', deg: 1,  quality: '7',     comp: 2 },
          { id: 'VI7',    roman: 'V7/ii',   func: 'T', deg: 9,  quality: '7',     comp: 2 },
          { id: 'II7',    roman: 'V7/V',    func: 'S', deg: 2,  quality: '9',     comp: 2 },
          { id: 'III7',   roman: 'V7/vi',   func: 'D', deg: 4,  quality: '7b9',   comp: 2 },
          { id: 'iv7',    roman: 'iv7',     func: 'S', deg: 5,  quality: 'min7',  comp: 2 }
        );
      } else {
        raw.push(
          { id: 'i7',     roman: 'i7',      func: 'T', deg: 0,  quality: 'min7',  comp: 0 },
          { id: 'i9',     roman: 'i9',      func: 'T', deg: 0,  quality: 'min9',  comp: 1 },
          { id: 'imMaj7', roman: 'im(maj7)',func: 'T', deg: 0,  quality: 'mMaj7', comp: 2 },
          { id: 'iiø7',   roman: 'iiø7',    func: 'S', deg: 2,  quality: 'm7b5',  comp: 0 },
          { id: 'IIImaj7',roman: 'IIImaj7', func: 'T', deg: 3,  quality: 'maj7',  comp: 0 },
          { id: 'iv7',    roman: 'iv7',     func: 'S', deg: 5,  quality: 'min7',  comp: 0 },
          { id: 'iv9',    roman: 'iv9',     func: 'S', deg: 5,  quality: 'min9',  comp: 1 },
          { id: 'V7',     roman: 'V7',      func: 'D', deg: 7,  quality: '7',     comp: 0 },
          { id: 'V7b9',   roman: 'V7♭9',    func: 'D', deg: 7,  quality: '7b9',   comp: 1 },
          { id: 'VImaj7', roman: 'VImaj7',  func: 'S', deg: 8,  quality: 'maj7',  comp: 0 },
          { id: 'VII7',   roman: 'VII7',    func: 'D', deg: 10, quality: '7',     comp: 1 },
          { id: 'bII7',   roman: '♭II7',    func: 'D', deg: 1,  quality: '7',     comp: 2 }
        );
      }
    } else {
      // 'folk' — Chinese Pentatonic / Modal Harmony
      if (!isMin) {
        raw.push(
          { id: 'I',      roman: '宫 (I)',      func: 'T', deg: 0, quality: 'maj',   comp: 0 },
          { id: 'Isus2',  roman: '宫sus2',      func: 'T', deg: 0, quality: 'sus2',  comp: 0 },
          { id: 'I6',     roman: '宫6',         func: 'T', deg: 0, quality: '6',     comp: 1 },
          { id: 'Iadd9',  roman: '宫add9',      func: 'T', deg: 0, quality: 'add9',  comp: 1 },
          { id: 'I69',    roman: '宫6/9',       func: 'T', deg: 0, quality: '69',    comp: 2 },
          { id: 'ii7',    roman: '商 (ii7)',    func: 'S', deg: 2, quality: 'min7',  comp: 0 },
          { id: 'iisus4', roman: '商sus4',      func: 'S', deg: 2, quality: 'sus4',  comp: 1 },
          { id: 'iii',    roman: '角 (iii)',    func: 'T', deg: 4, quality: 'min',   comp: 0 },
          { id: 'iii7',   roman: '角7 (iii7)',  func: 'T', deg: 4, quality: 'min7',  comp: 1 },
          { id: 'IVadd9', roman: '清角 (IV)',   func: 'S', deg: 5, quality: 'add9',  comp: 1 },
          { id: 'V',      roman: '徵 (V)',      func: 'D', deg: 7, quality: 'maj',   comp: 0 },
          { id: 'Vsus4',  roman: '徵sus4',      func: 'D', deg: 7, quality: 'sus4',  comp: 0 },
          { id: 'Vsus2',  roman: '徵sus2',      func: 'D', deg: 7, quality: 'sus2',  comp: 1 },
          { id: 'V5',     roman: '徵5 (五度)',  func: 'D', deg: 7, quality: '5',     comp: 1 },
          { id: 'vi',     roman: '羽 (vi)',     func: 'T', deg: 9, quality: 'min',   comp: 0 },
          { id: 'vi7',    roman: '羽7 (vi7)',   func: 'T', deg: 9, quality: 'min7',  comp: 1 },
          { id: 'viadd9', roman: '羽add9',      func: 'T', deg: 9, quality: 'madd9', comp: 2 }
        );
      } else {
        raw.push(
          { id: 'i',      roman: '羽 (i)',      func: 'T', deg: 0, quality: 'min',   comp: 0 },
          { id: 'i7',     roman: '羽7',         func: 'T', deg: 0, quality: 'min7',  comp: 0 },
          { id: 'iadd9',  roman: '羽add9',      func: 'T', deg: 0, quality: 'madd9', comp: 1 },
          { id: 'III',    roman: '宫 (III)',    func: 'T', deg: 3, quality: 'maj',   comp: 0 },
          { id: 'IIIsus2',roman: '宫sus2',      func: 'T', deg: 3, quality: 'sus2',  comp: 1 },
          { id: 'iv',     roman: '商 (iv)',     func: 'S', deg: 5, quality: 'min',   comp: 0 },
          { id: 'ivsus4', roman: '商sus4',      func: 'S', deg: 5, quality: 'sus4',  comp: 1 },
          { id: 'v',      roman: '角 (v)',      func: 'D', deg: 7, quality: 'min',   comp: 0 },
          { id: 'v7',     roman: '角7',         func: 'D', deg: 7, quality: 'min7',  comp: 1 },
          { id: 'VII',    roman: '徵 (VII)',    func: 'D', deg: 10, quality: 'maj',  comp: 0 },
          { id: 'VIIsus4',roman: '徵sus4',      func: 'D', deg: 10, quality: 'sus4', comp: 1 }
        );
      }
    }

    const useFlats = T.preferFlats(keyRoot, mode);
    const maxComp = complexity === 'simple' ? 0 : (complexity === 'rich' ? 2 : 1);

    return raw
      .filter(c => c.comp <= maxComp)
      .map(c => {
        const rootPc = T.mod12(keyRoot + c.deg);
        const bassPc = c.bassDeg !== undefined ? T.mod12(keyRoot + c.bassDeg) : rootPc;
        const pcs = T.getChordPitchClasses(rootPc, c.quality);
        const chordObj = {
          id: c.id,
          roman: c.roman,
          func: c.func,
          deg: c.deg,
          rootPc,
          bassPc,
          quality: c.quality,
          pcs,
          comp: c.comp
        };
        chordObj.symbol = T.formatChordSymbol(chordObj, useFlats);
        return chordObj;
      });
  }

  /**
   * Segment the timeline into harmonic slots based on harmonicRhythm setting.
   */
  function buildHarmonicSegments(notes, totalBeats, beatsPerBar, harmonicRhythm) {
    const segs = [];
    if (harmonicRhythm === 'beat') {
      for (let t = 0; t < totalBeats; t += 1) {
        segs.push({ start: t, end: Math.min(totalBeats, t + 1) });
      }
    } else if (harmonicRhythm === 'half') {
      const step = beatsPerBar === 3 ? 3 : 2;
      if (beatsPerBar === 3) {
        // 3/4: split into 2 + 1 or full 3
        for (let b = 0; b < totalBeats; b += 3) {
          segs.push({ start: b, end: Math.min(totalBeats, b + 2) });
          if (b + 2 < totalBeats) {
            segs.push({ start: b + 2, end: Math.min(totalBeats, b + 3) });
          }
        }
      } else {
        for (let t = 0; t < totalBeats; t += step) {
          segs.push({ start: t, end: Math.min(totalBeats, t + step) });
        }
      }
    } else if (harmonicRhythm === 'bar') {
      for (let t = 0; t < totalBeats; t += beatsPerBar) {
        segs.push({ start: t, end: Math.min(totalBeats, t + beatsPerBar) });
      }
    } else {
      // 'adaptive': usually half-bar (2 beats in 4/4, full bar in 3/4), but subdivides to 1 beat
      // at cadential penultimate bar or when a strong melodic leap/long note occurs.
      if (beatsPerBar === 3) {
        for (let b = 0; b < totalBeats; b += 3) {
          const isLastBar = (b + 3 >= totalBeats);
          if (isLastBar) {
            segs.push({ start: b, end: Math.min(totalBeats, b + 3) });
          } else {
            const notesInBar = notes.filter(n => n.start >= b - 0.01 && n.start < b + 3 - 0.01);
            const hasBeat3 = notesInBar.some(n => Math.abs(n.start - (b + 2)) < 0.05 && n.duration >= 1);
            if (hasBeat3 && b >= totalBeats - 6) {
              segs.push({ start: b, end: b + 2 });
              segs.push({ start: b + 2, end: Math.min(totalBeats, b + 3) });
            } else {
              segs.push({ start: b, end: Math.min(totalBeats, b + 3) });
            }
          }
        }
      } else {
        for (let b = 0; b < totalBeats; b += beatsPerBar) {
          const isLastBar = (b + beatsPerBar >= totalBeats);
          const half = Math.floor(beatsPerBar / 2);
          // Check if the final bar has a single sustained note or cadence (e.g. beat 1-2 V -> beat 3-4 I)
          const firstHalfNotes = notes.filter(n => n.start < b + half && n.start + n.duration > b);
          const secondHalfNotes = notes.filter(n => n.start < b + beatsPerBar && n.start + n.duration > b + half);
          const singleWholeNote = firstHalfNotes.length === 1 && secondHalfNotes.length === 1 &&
            firstHalfNotes[0] === secondHalfNotes[0] && firstHalfNotes[0].duration >= beatsPerBar - 0.05;

          if (singleWholeNote) {
            segs.push({ start: b, end: Math.min(totalBeats, b + beatsPerBar) });
          } else if (isLastBar && beatsPerBar === 4) {
            // Check if melody resolves at beat 3 (start = b + 2)
            const noteAtBeat3 = notes.find(n => Math.abs(n.start - (b + 2)) < 0.05 && n.duration >= 1.5);
            if (noteAtBeat3) {
              segs.push({ start: b, end: b + 2 });
              segs.push({ start: b + 2, end: Math.min(totalBeats, b + 4) });
            } else {
              segs.push({ start: b, end: b + half });
              segs.push({ start: b + half, end: Math.min(totalBeats, b + beatsPerBar) });
            }
          } else {
            segs.push({ start: b, end: Math.min(totalBeats, b + half) });
            segs.push({ start: b + half, end: Math.min(totalBeats, b + beatsPerBar) });
          }
        }
      }
    }

    // Attach melody notes overlapping each segment
    return segs.map((seg, idx) => {
      const overlapping = [];
      for (const n of notes) {
        const os = Math.max(seg.start, n.start);
        const oe = Math.min(seg.end, n.start + n.duration);
        if (oe - os > 0.01) {
          overlapping.push({
            note: n,
            overlap: oe - os,
            onDownbeat: Math.abs(n.start - seg.start) < 0.05,
            isStrongBeat: Math.abs(n.start % 2) < 0.05
          });
        }
      }
      return {
        index: idx,
        start: seg.start,
        end: seg.end,
        duration: seg.end - seg.start,
        melody: overlapping
      };
    });
  }

  /**
   * Emission score: how well a candidate chord harmonizes the melody notes in a segment.
   */
  function scoreChordForSegment(chord, seg, segIdx, totalSegs, style) {
    let score = 0;

    if (seg.melody.length === 0) {
      // Rest segment: mildly prefer stable tonic or dominant continuity
      score += chord.func === 'T' ? 1.5 : 0.5;
    } else {
      const chordSet = new Set(chord.pcs);
      const triadSet = new Set(chord.pcs.slice(0, 3));
      const rootPc = chord.rootPc;
      const thirdPc = chord.pcs[1];
      const fifthPc = chord.pcs[2];
      const seventhPc = chord.pcs[3];

      let totalWeight = 0;
      let matchWeight = 0;

      for (const item of seg.melody) {
        const pc = T.mod12(item.note.midi);
        let w = item.overlap;
        if (item.onDownbeat) w *= 1.9;
        else if (item.isStrongBeat) w *= 1.3;
        totalWeight += w;

        if (triadSet.has(pc)) {
          matchWeight += w;
          // Melody on 3rd or root sounds great; avoid doubling sensitive leading tone/3rd of V too rigidly, fine here
          if (pc === thirdPc) score += w * 4.5;
          else if (pc === rootPc) score += w * 3.8;
          else if (pc === fifthPc) score += w * 3.6;
        } else if (chordSet.has(pc)) {
          // 7th or color tone (9th, 6th, 13th)
          matchWeight += w * 0.92;
          score += w * (style === 'jazz' || style === 'folk' ? 4.4 : 3.2);
          if (pc === seventhPc && item.onDownbeat && style === 'classical') {
            score -= 0.6;
          }
        } else {
          // Non-chord tone: check dissonance severity
          const semiFromRoot = T.mod12(pc - rootPc);
          const minor2ndClash = chord.pcs.some(cp => T.mod12(pc - cp) === 1 || T.mod12(cp - pc) === 1);
          if (minor2ndClash) {
            // Sharp b9 / minor 2nd clash against chord tone on strong beat is harsh!
            score -= w * (item.onDownbeat ? 11.5 : 4.5);
          } else if (semiFromRoot === 2 || semiFromRoot === 9) {
            // Major 2nd/9th or 6th passing/color tone: tolerable in pop/jazz/folk
            score -= w * (style === 'classical' ? (item.onDownbeat ? 6.0 : 1.5) : (item.onDownbeat ? 2.0 : 0.6));
          } else {
            score -= w * (item.onDownbeat ? 7.5 : 2.8);
          }
        }
      }

      if (totalWeight > 0) {
        score += (matchWeight / totalWeight) * 6.0;
      }

      // Avoid putting melody note as exact same pitch class as inverted bass if it weakens voicing
      const firstMel = seg.melody[0];
      if (firstMel && chord.bassPc !== chord.rootPc && T.mod12(firstMel.note.midi) === chord.bassPc && style === 'classical') {
        score -= 1.2;
      }
    }

    // Structural position biases (Opening & Final Cadence)
    const isFirst = segIdx === 0;
    const isLast = segIdx === totalSegs - 1;
    const isPenultimate = segIdx === totalSegs - 2;

    if (isFirst) {
      if (chord.deg === 0 && chord.bassPc === chord.rootPc) score += 5.5;
      else if (chord.func === 'T') score += 2.0;
      else if (chord.id === 'I64') score -= 8.0;
    }

    if (isLast) {
      if (chord.deg === 0 && chord.bassPc === chord.rootPc) {
        score += 9.5; // Strong root-position tonic ending
      } else if (chord.deg === 7 && chord.bassPc === chord.rootPc && style === 'classical') {
        score += 4.5; // Root-position Half Cadence (V) when melody ends on scale degree 2 or 5
      } else if (chord.func === 'T' && chord.bassPc === chord.rootPc) {
        score += 2.5;
      } else {
        score -= 4.5; // Avoid inverted or unstable chords on final cadence
      }
    }

    if (isPenultimate) {
      if (chord.func === 'D' && chord.deg === 7) score += 4.2;
      else if (chord.func === 'D') score += 2.5;
      else if (chord.func === 'S') score += 1.2;
    }

    // Gentle simplicity bias so exotic chords are used purposefully, not randomly
    if (chord.comp === 2) score -= (style === 'jazz' ? 0.35 : 1.1);
    if (chord.comp === 1) score -= (style === 'classical' ? 0.35 : 0.15);

    return score;
  }

  /**
   * Transition score between consecutive chords (functional harmony + root motion + outer-voice counterpoint).
   */
  function scoreTransition(prev, curr, segIdx, totalSegs, style, prevSopMidi, currSopMidi) {
    let score = 0;

    // 0. Outer-voice counterpoint check: avoid forced parallel 5ths/8ves between Soprano and Bass!
    if (prevSopMidi != null && currSopMidi != null && prevSopMidi !== currSopMidi && prev.bassPc !== curr.bassPc) {
      const prevInt = T.mod12(prevSopMidi - prev.bassPc);
      const currInt = T.mod12(currSopMidi - curr.bassPc);
      const melDir = Math.sign(currSopMidi - prevSopMidi);
      // Estimate closest bass step direction
      const upStep = T.mod12(curr.bassPc - prev.bassPc);
      const bassDir = upStep <= 6 ? 1 : -1;
      if (melDir === bassDir) {
        if (prevInt === 7 && currInt === 7) score -= (style === 'classical' ? 11.0 : 3.0);
        if (prevInt === 0 && currInt === 0) score -= (style === 'classical' ? 11.0 : 3.0);
      }
    }

    // 1. Chord repetition handling
    if (prev.id === curr.id) {
      // Repeating exact same chord across adjacent slots is usually stagnant unless harmonic rhythm is fast
      score -= 3.4;
    } else if (prev.rootPc === curr.rootPc && prev.quality === curr.quality) {
      // Changing inversion of same harmony (e.g. I -> I6) is smooth!
      score += 1.4;
    }

    // 2. Functional progression grammar (T -> S -> D -> T)
    const pair = prev.func + '->' + curr.func;
    const funcTable = {
      classical: {
        'T->S': 4.0, 'T->D': 3.2, 'T->T': 1.4,
        'S->D': 4.8, 'S->T': 1.6, 'S->S': 1.0,
        'D->T': 5.5, 'D->S': -3.2, 'D->D': 1.2
      },
      pop: {
        'T->S': 3.8, 'T->D': 3.4, 'T->T': 2.2,
        'S->D': 4.2, 'S->T': 3.0, 'S->S': 1.2,
        'D->T': 4.5, 'D->S': 1.2, 'D->D': 0.8
      },
      jazz: {
        'T->S': 4.2, 'T->D': 2.8, 'T->T': 2.0,
        'S->D': 5.2, 'S->T': 1.8, 'S->S': 1.5,
        'D->T': 5.4, 'D->S': -1.0, 'D->D': 2.2
      },
      folk: {
        'T->S': 3.2, 'T->D': 3.5, 'T->T': 2.6,
        'S->D': 3.6, 'S->T': 3.2, 'S->S': 1.4,
        'D->T': 4.2, 'D->S': 2.2, 'D->D': 1.2
      }
    };
    const table = funcTable[style] || funcTable.classical;
    score += (table[pair] ?? 0);

    // 3. Root motion interval (circle-of-fifths down = +5 semitones up / -7 down)
    const rootInterval = T.mod12(curr.rootPc - prev.rootPc);
    if (rootInterval === 5) score += 3.2;       // Down a 5th (V->I, ii->V, vi->ii, iii->vi) — gold standard!
    else if (rootInterval === 2) score += 1.6;  // Up a step (IV->V, I->ii)
    else if (rootInterval === 9) score += 1.5;  // Down a 3rd (I->vi, IV->ii)
    else if (rootInterval === 7) score += 1.2;  // Up a 5th (I->V)
    else if (rootInterval === 10) score += (style === 'pop' || style === 'folk' ? 2.0 : 0.6); // Down a step (V->IV, I->bVII)
    else if (rootInterval === 11 && style === 'jazz') score += 3.4; // Tritone sub resolution (bII7 -> I)!
    else if (rootInterval === 6) score -= 2.2;  // Tritone root jump (unless jazz)

    // 4. Bass line smoothness
    const bassDiff = Math.min(
      T.mod12(curr.bassPc - prev.bassPc),
      T.mod12(prev.bassPc - curr.bassPc)
    );
    if (bassDiff === 1 || bassDiff === 2) score += 1.5; // Stepwise bass line!
    else if (bassDiff === 5) score += 1.0;

    // 5. Specific idioms
    // Cadential 6/4 should resolve directly to V / V7
    if (prev.id === 'I64') {
      if (curr.deg === 7 && curr.func === 'D') score += 5.0;
      else score -= 6.5;
    }
    // Secondary dominants should resolve down a fifth to their target
    if (prev.id.startsWith('V/')) {
      if (rootInterval === 5) score += 5.5;
      else score -= 5.0;
    }
    // Final authentic cadence boost (V(7) -> I)
    if (segIdx === totalSegs - 1 && prev.func === 'D' && curr.deg === 0) {
      score += 4.5;
    }
    // Deceptive resolution V -> vi
    if (prev.deg === 7 && prev.func === 'D' && curr.deg === 9) {
      score += 2.2;
    }

    return score;
  }

  /**
   * Run Viterbi dynamic programming to find the globally optimal chord progression,
   * respecting any user-locked chords (lockedChords[segIdx] = chordId).
   * Also returns top-K alternative chords per segment for interactive replacement!
   */
  function findOptimalChords(segments, vocab, style, lockedChords) {
    const N = segments.length;
    const M = vocab.length;
    if (N === 0 || M === 0) return [];

    // Precompute emission scores & filter for locked slots
    const emit = Array.from({ length: N }, (_, i) => {
      const lockId = lockedChords && lockedChords[i];
      return vocab.map(chord => {
        if (lockId && chord.id !== lockId) return -1e9;
        return scoreChordForSegment(chord, segments[i], i, N, style);
      });
    });

    // Representative soprano pitch per segment for outer-voice counterpoint awareness
    const anchorSop = segments.map(seg => {
      if (!seg.melody.length) return null;
      const db = seg.melody.find(m => m.onDownbeat);
      return (db || seg.melody[0]).note.midi;
    });

    // Forward DP table
    const dp = Array.from({ length: N }, () => new Array(M).fill(-1e9));
    const back = Array.from({ length: N }, () => new Array(M).fill(0));

    for (let j = 0; j < M; j++) {
      dp[0][j] = emit[0][j];
    }

    for (let i = 1; i < N; i++) {
      for (let j = 0; j < M; j++) {
        if (emit[i][j] <= -1e8) continue;
        let bestVal = -1e9;
        let bestPrev = 0;
        for (let k = 0; k < M; k++) {
          if (dp[i - 1][k] <= -1e8) continue;
          const val = dp[i - 1][k] + scoreTransition(vocab[k], vocab[j], i, N, style, anchorSop[i - 1], anchorSop[i]) + emit[i][j];
          if (val > bestVal) {
            bestVal = val;
            bestPrev = k;
          }
        }
        dp[i][j] = bestVal;
        back[i][j] = bestPrev;
      }
    }

    // Backtrack best path
    let bestLast = 0;
    for (let j = 1; j < M; j++) {
      if (dp[N - 1][j] > dp[N - 1][bestLast]) bestLast = j;
    }

    const chosenIdx = new Array(N);
    chosenIdx[N - 1] = bestLast;
    for (let i = N - 1; i >= 1; i--) {
      chosenIdx[i - 1] = back[i][chosenIdx[i]];
    }

    // Build segment results + top 6 context-aware alternatives for every segment
    return segments.map((seg, i) => {
      const chosen = vocab[chosenIdx[i]];
      const prevChord = i > 0 ? vocab[chosenIdx[i - 1]] : null;
      const nextChord = i < N - 1 ? vocab[chosenIdx[i + 1]] : null;

      const alts = vocab.map(cand => {
        let s = scoreChordForSegment(cand, seg, i, N, style);
        if (prevChord) s += scoreTransition(prevChord, cand, i, N, style) * 0.7;
        if (nextChord) s += scoreTransition(cand, nextChord, i + 1, N, style) * 0.7;
        return { chord: cand, score: Number(s.toFixed(2)) };
      });
      alts.sort((a, b) => b.score - a.score);

      return {
        index: i,
        start: seg.start,
        end: seg.end,
        duration: seg.duration,
        chord: chosen,
        locked: Boolean(lockedChords && lockedChords[i]),
        alternatives: alts.slice(0, 6),
        melody: seg.melody
      };
    });
  }

  /**
   * Generate candidate 3-voice accompaniment voicings (Alto, Tenor, Bass) given Soprano & Chord.
   * Strict SATB ranges:
   *  Alto:  55 (G3) .. 74 (D5), must be <= soprano - 1 (or <= soprano)
   *  Tenor: 48 (C3) .. 67 (G4), must be <= alto
   *  Bass:  40 (E2) .. 60 (C4), must be <= tenor
   */
  function generateSATBCandidates(chord, sopranoMidi, keyRoot) {
    const bassCandidates = [];
    for (let b = 40; b <= 60; b++) {
      if (T.mod12(b) === chord.bassPc) bassCandidates.push(b);
    }
    if (bassCandidates.length === 0) bassCandidates.push(48 + chord.bassPc);

    // Core tones we want represented in the 4 voices (Root, 3rd, 7th if present, 5th)
    const reqPcs = chord.pcs.slice(0, Math.min(4, chord.pcs.length));
    const tonePool = new Set(chord.pcs);
    const leadingTonePc = T.mod12(keyRoot + 11);

    const results = [];

    for (const bass of bassCandidates) {
      // Tenor notes in range above bass
      const tenors = [];
      for (let t = Math.max(48, bass + 3); t <= Math.min(67, sopranoMidi - 3); t++) {
        if (tonePool.has(T.mod12(t))) tenors.push(t);
      }
      // Alto notes in range below soprano
      const altos = [];
      for (let a = Math.max(55, bass + 7); a <= Math.min(76, sopranoMidi - 1); a++) {
        if (tonePool.has(T.mod12(a))) altos.push(a);
      }

      for (const tenor of tenors) {
        for (const alto of altos) {
          if (alto < tenor) continue;
          // Standard SATB spacing rules: S-A <= 12, A-T <= 12, T-B <= 19
          if (sopranoMidi - alto > 12) continue;
          if (alto - tenor > 12) continue;
          if (tenor - bass > 19) continue;

          const voices = [sopranoMidi, alto, tenor, bass];
          const present = new Set(voices.map(v => T.mod12(v)));

          // Evaluate chord completeness & doubling quality
          let staticScore = 0;
          if (present.has(chord.rootPc)) staticScore += 4.0;
          if (reqPcs[1] !== undefined && present.has(reqPcs[1])) staticScore += 4.5; // 3rd is vital!
          else staticScore -= 6.0;
          if (reqPcs[3] !== undefined) {
            // 7th chord: 7th is vital!
            if (present.has(reqPcs[3])) staticScore += 4.2;
            else staticScore -= 5.0;
          } else if (reqPcs[2] !== undefined && present.has(reqPcs[2])) {
            staticScore += 2.2; // 5th present
          }

          // Doubling rules: never double the leading tone!
          const pcCounts = {};
          for (const v of voices) {
            const p = T.mod12(v);
            pcCounts[p] = (pcCounts[p] || 0) + 1;
          }
          if ((pcCounts[leadingTonePc] || 0) > 1) staticScore -= 6.0;
          if (reqPcs[3] !== undefined && (pcCounts[reqPcs[3]] || 0) > 1) staticScore -= 4.5; // don't double 7th
          if ((pcCounts[chord.rootPc] || 0) === 2) staticScore += 1.6; // Root doubling is ideal

          // Balanced register preference (comfortable middle ranges)
          staticScore -= Math.abs(alto - 64) * 0.08;
          staticScore -= Math.abs(tenor - 57) * 0.08;
          staticScore -= Math.abs(bass - 48) * 0.1;

          // Avoid muddy low intervals (tenor - bass < 5 when bass < 48)
          if (bass < 48 && tenor - bass < 5) staticScore -= 3.5;

          results.push({ s: sopranoMidi, a: alto, t: tenor, b: bass, staticScore });
        }
      }
    }

    // Fallback if soprano is unusually low/high
    if (results.length === 0) {
      const bass = 48 + chord.bassPc <= 57 ? 48 + chord.bassPc : 36 + chord.bassPc;
      const tenor = Math.max(bass + 5, 52 + (chord.pcs[1] ?? chord.rootPc) % 12);
      const alto = Math.max(tenor + 3, Math.min(sopranoMidi - 1, 60 + (chord.pcs[2] ?? chord.rootPc) % 12));
      results.push({ s: sopranoMidi, a: alto, t: tenor, b: bass, staticScore: -5 });
    }

    // Keep top 64 candidates per chord slot for high-precision SATB voice-leading DP
    results.sort((x, y) => y.staticScore - x.staticScore);
    return results.slice(0, 64);
  }

  /**
   * Evaluate classical voice-leading transition between prev voicing {s,a,t,b} and curr {s,a,t,b}.
   */
  function scoreVoiceLeading(prev, curr, prevChord, keyRoot) {
    let score = 0;
    const pv = [prev.s, prev.a, prev.t, prev.b];
    const cv = [curr.s, curr.a, curr.t, curr.b];

    // 1. Check all 6 voice pairs for parallel 5ths / 8ves & voice crossing
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const prevInt = Math.abs(pv[i] - pv[j]) % 12;
        const currInt = Math.abs(cv[i] - cv[j]) % 12;
        const d1 = cv[i] - pv[i];
        const d2 = cv[j] - pv[j];

        // Parallel 5ths (7) or parallel octaves/unisons (0) when both voices move in same direction
        if (d1 !== 0 && d2 !== 0 && Math.sign(d1) === Math.sign(d2)) {
          if (prevInt === 7 && currInt === 7) score -= 48; // Strict Parallel 5th avoidance!
          if (prevInt === 0 && currInt === 0) score -= 52; // Strict Parallel 8ve avoidance!
        }

        // Hidden/Direct 5th or 8ve in outer voices (Soprano & Bass)
        if (i === 0 && j === 3 && d1 !== 0 && d2 !== 0 && Math.sign(d1) === Math.sign(d2)) {
          if ((currInt === 0 || currInt === 7) && Math.abs(d1) > 2) {
            score -= 6.5;
          }
        }
      }
    }

    // 2. Voice overlap penalty
    if (curr.a > prev.s || curr.t > prev.a || curr.b > prev.t) score -= 5.0;
    if (curr.s < prev.a || curr.a < prev.t || curr.t < prev.b) score -= 5.0;

    // 3. Smoothness of inner voices (Alto & Tenor prefer common tones or stepwise motion)
    const dA = Math.abs(curr.a - prev.a);
    const dT = Math.abs(curr.t - prev.t);
    const dB = Math.abs(curr.b - prev.b);
    score -= dA * 0.85 + dT * 0.85 + dB * 0.25;
    if (dA <= 2) score += 1.4;
    if (dT <= 2) score += 1.4;
    if (dA > 7) score -= 4.0;
    if (dT > 7) score -= 4.0;
    if (dB > 12) score -= 3.5;

    // 4. Contrary motion between outer voices (Soprano & Bass)
    const dS = curr.s - prev.s;
    const dBass = curr.b - prev.b;
    if (dS !== 0 && dBass !== 0 && Math.sign(dS) !== Math.sign(dBass)) {
      score += 2.2;
    }

    // 5. Tendency tone resolutions: Leading tone -> Tonic, Chord 7th -> step down
    const leadingTonePc = T.mod12(keyRoot + 11);
    const tonicPc = T.mod12(keyRoot);
    for (const voiceKey of ['a', 't']) {
      if (T.mod12(prev[voiceKey]) === leadingTonePc) {
        if (curr[voiceKey] === prev[voiceKey] + 1 && T.mod12(curr[voiceKey]) === tonicPc) {
          score += 3.0;
        }
      }
      if (prevChord && prevChord.pcs.length >= 4 && T.mod12(prev[voiceKey]) === prevChord.pcs[3]) {
        const step = curr[voiceKey] - prev[voiceKey];
        if (step === -1 || step === -2) score += 3.0; // Proper 7th downward resolution!
        else if (step > 0) score -= 3.0;
      }
    }

    return score;
  }

  /**
   * Solve globally optimal SATB voicings via DP across all harmonized segments.
   */
  function solveSATBVoicings(progression, keyRoot) {
    const N = progression.length;
    if (N === 0) return [];

    // Representative soprano note per segment (first/longest melody note, or default C5)
    const sopranoPerSeg = progression.map(seg => {
      if (seg.melody.length > 0) {
        // Choose strongest/longest note in the segment as anchor soprano
        let best = seg.melody[0];
        for (const m of seg.melody) {
          if (m.onDownbeat) { best = m; break; }
          if (m.overlap > best.overlap) best = m;
        }
        return best.note.midi;
      }
      return 72; // C5 default
    });

    const candLists = progression.map((seg, i) =>
      generateSATBCandidates(seg.chord, sopranoPerSeg[i], keyRoot)
    );

    // DP across segments
    const dp = candLists.map(list => new Array(list.length).fill(-1e9));
    const back = candLists.map(list => new Array(list.length).fill(0));

    for (let j = 0; j < candLists[0].length; j++) {
      dp[0][j] = candLists[0][j].staticScore;
    }

    for (let i = 1; i < N; i++) {
      const prevCands = candLists[i - 1];
      const currCands = candLists[i];
      for (let j = 0; j < currCands.length; j++) {
        let bestScore = -1e9;
        let bestPrev = 0;
        for (let k = 0; k < prevCands.length; k++) {
          const vl = scoreVoiceLeading(prevCands[k], currCands[j], progression[i - 1].chord, keyRoot);
          const total = dp[i - 1][k] + vl + currCands[j].staticScore;
          if (total > bestScore) {
            bestScore = total;
            bestPrev = k;
          }
        }
        dp[i][j] = bestScore;
        back[i][j] = bestPrev;
      }
    }

    let bestLast = 0;
    const lastRow = dp[N - 1];
    for (let j = 1; j < lastRow.length; j++) {
      if (lastRow[j] > lastRow[bestLast]) bestLast = j;
    }

    const voicings = new Array(N);
    let idx = bestLast;
    for (let i = N - 1; i >= 0; i--) {
      voicings[i] = candLists[i][idx];
      idx = back[i][idx];
    }

    return voicings;
  }

  /**
   * Analyze SATB voicings for voice-leading diagnostics (parallel 5ths/8ves, cadences, smoothness).
   */
  function analyzeHarmony(progression, voicings, keyRoot, mode) {
    let parallel5ths = 0;
    let parallel8ves = 0;
    let totalInnerMotion = 0;
    let motionSteps = 0;
    let contraryOuter = 0;
    let outerMoves = 0;
    const issues = [];

    for (let i = 1; i < voicings.length; i++) {
      const prev = voicings[i - 1];
      const curr = voicings[i];
      const pv = [prev.s, prev.a, prev.t, prev.b];
      const cv = [curr.s, curr.a, curr.t, curr.b];
      const names = ['S', 'A', 'T', 'B'];

      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
          const pInt = Math.abs(pv[a] - pv[b]) % 12;
          const cInt = Math.abs(cv[a] - cv[b]) % 12;
          const d1 = cv[a] - pv[a];
          const d2 = cv[b] - pv[b];
          if (d1 !== 0 && d2 !== 0 && Math.sign(d1) === Math.sign(d2)) {
            if (pInt === 7 && cInt === 7) {
              parallel5ths++;
              issues.push(`第 ${i + 1} 个和弦 (${progression[i].chord.symbol}): ${names[a]}-${names[b]} 出现平行五度`);
            }
            if (pInt === 0 && cInt === 0) {
              parallel8ves++;
              issues.push(`第 ${i + 1} 个和弦 (${progression[i].chord.symbol}): ${names[a]}-${names[b]} 出现平行八度`);
            }
          }
        }
      }

      totalInnerMotion += Math.abs(curr.a - prev.a) + Math.abs(curr.t - prev.t);
      motionSteps += 2;
      const dS = curr.s - prev.s;
      const dB = curr.b - prev.b;
      if (dS !== 0 && dB !== 0) {
        outerMoves++;
        if (Math.sign(dS) !== Math.sign(dB)) contraryOuter++;
      }
    }

    // Detect cadence type at end
    let cadence = '自由终止';
    if (progression.length >= 2) {
      const pen = progression[progression.length - 2].chord;
      const last = progression[progression.length - 1].chord;
      if (pen.func === 'D' && last.deg === 0) {
        cadence = '正格终止 (D → T)';
      } else if (pen.func === 'S' && last.deg === 0) {
        cadence = '变格终止 (S → T)';
      } else if (last.func === 'D') {
        cadence = '半终止 (→ D)';
      } else if (pen.func === 'D' && last.deg === 9) {
        cadence = '阻碍终止 (V → vi)';
      }
    }

    // Functional distribution
    const funcCounts = { T: 0, S: 0, D: 0 };
    for (const seg of progression) {
      if (funcCounts[seg.chord.func] !== undefined) funcCounts[seg.chord.func]++;
    }

    const avgInnerStep = motionSteps > 0 ? totalInnerMotion / motionSteps : 0;
    const smoothness = Math.max(40, Math.min(100, Math.round(100 - Math.max(0, avgInnerStep - 1.2) * 14)));
    const contraryRatio = outerMoves > 0 ? Math.round((contraryOuter / outerMoves) * 100) : 100;

    return {
      parallel5ths,
      parallel8ves,
      avgInnerStep: Number(avgInnerStep.toFixed(2)),
      smoothness,
      contraryRatio,
      cadence,
      funcCounts,
      issues,
      keyLabel: T.getKeyLabel(keyRoot, mode)
    };
  }

  /**
   * Realize accompaniment notes from progression + SATB voicings according to selected texture.
   * Returns array of notes: { start, duration, midi, velocity, voice: 'alto' | 'tenor' | 'bass' | 'chord' }
   */
  function realizeAccompaniment(progression, voicings, texture, style) {
    const accNotes = [];

    for (let i = 0; i < progression.length; i++) {
      const seg = progression[i];
      const v = voicings[i];
      const dur = seg.duration;
      const start = seg.start;
      const chord = seg.chord;

      // Extra jazz/pop color tone (e.g. 9th/13th) for rich textures
      const upperPitches = [v.t, v.a];
      if (style === 'jazz' && chord.pcs.length >= 5) {
        const extPc = chord.pcs[4];
        let extMidi = 60 + extPc;
        if (extMidi >= v.s - 1) extMidi -= 12;
        if (extMidi > v.b + 5 && !upperPitches.includes(extMidi)) {
          upperPitches.push(extMidi);
        }
      }
      upperPitches.sort((a, b) => a - b);

      if (texture === 'satb') {
        // Pure 4-part chorale: Alto, Tenor, Bass sustain across harmonic slot
        accNotes.push({ start, duration: dur, midi: v.a, velocity: 72, voice: 'alto', segIndex: i });
        accNotes.push({ start, duration: dur, midi: v.t, velocity: 70, voice: 'tenor', segIndex: i });
        accNotes.push({ start, duration: dur, midi: v.b, velocity: 78, voice: 'bass', segIndex: i });
      } else if (texture === 'block') {
        // Warm rhythmic block chords every 1 or 2 beats
        const step = dur >= 2 ? 2 : dur;
        for (let t = 0; t < dur - 0.01; t += step) {
          const d = Math.min(step, dur - t);
          accNotes.push({ start: start + t, duration: d * 0.94, midi: v.b, velocity: 78, voice: 'bass', segIndex: i });
          accNotes.push({ start: start + t, duration: d * 0.94, midi: v.t, velocity: 66, voice: 'tenor', segIndex: i });
          accNotes.push({ start: start + t, duration: d * 0.94, midi: v.a, velocity: 68, voice: 'alto', segIndex: i });
          if (upperPitches.length > 2) {
            accNotes.push({ start: start + t, duration: d * 0.94, midi: upperPitches[2], velocity: 62, voice: 'alto', segIndex: i });
          }
        }
      } else if (texture === 'arpeggio') {
        // Flowing 8th-note piano/harp arpeggio: Bass -> Tenor -> Alto -> Tenor (or Bass -> 5th -> 8ve -> 3rd)
        const arpPool = [v.b, v.t, v.a];
        // Add a nice upper chord tone below soprano if room exists
        const fifthUp = v.b + 7;
        if (fifthUp < v.a && Math.abs(fifthUp - v.t) > 1 && chord.pcs.includes(T.mod12(fifthUp))) {
          arpPool.splice(1, 0, fifthUp);
        }
        const pattern = arpPool.length >= 4
          ? [arpPool[0], arpPool[1], arpPool[2], arpPool[3], arpPool[2], arpPool[1], arpPool[3], arpPool[2]]
          : [arpPool[0], arpPool[1], arpPool[2], arpPool[1]];
        const step = 0.5;
        let idx = 0;
        for (let t = 0; t < dur - 0.01; t += step) {
          const pitch = pattern[idx % pattern.length];
          const isBass = idx === 0;
          const voice = isBass ? 'bass' : (pitch === v.a ? 'alto' : 'tenor');
          accNotes.push({
            start: start + t,
            duration: Math.min(dur - t, isBass ? Math.min(dur, 1.5) : 0.85),
            midi: pitch,
            velocity: isBass ? 78 : (idx % 2 === 0 ? 64 : 56),
            voice,
            segIndex: i
          });
          idx++;
        }
      } else if (texture === 'pop_piano') {
        // Modern Pop Ballad Piano: Deep bass on beat 1, warm inner chord pulses on beats 1, 2, 2.5, 3, 4
        accNotes.push({ start, duration: Math.min(dur, 2), midi: v.b, velocity: 82, voice: 'bass', segIndex: i });
        if (dur >= 3) {
          accNotes.push({ start: start + 2, duration: dur - 2, midi: v.b, velocity: 72, voice: 'bass', segIndex: i });
        }
        // Subtle 5th in LH on beat +0.5 if dur >= 2
        const lhFifth = v.b + 7;
        if (dur >= 2 && lhFifth < v.t && chord.pcs.includes(T.mod12(lhFifth))) {
          accNotes.push({ start: start + 0.5, duration: 1.4, midi: lhFifth, velocity: 58, voice: 'tenor', segIndex: i });
        }
        // RH inner chord pulses
        const hits = dur >= 4 ? [0, 1, 2, 2.5, 3] : (dur >= 2 ? [0, 1, 1.5] : [0]);
        for (let h = 0; h < hits.length; h++) {
          const offset = hits[h];
          if (offset >= dur - 0.01) break;
          const nextOff = hits[h + 1] !== undefined ? Math.min(dur, hits[h + 1]) : dur;
          const nd = Math.max(0.35, (nextOff - offset) * 0.92);
          const vel = offset === 0 ? 70 : (offset % 1 !== 0 ? 54 : 62);
          accNotes.push({ start: start + offset, duration: nd, midi: v.t, velocity: vel, voice: 'tenor', segIndex: i });
          accNotes.push({ start: start + offset, duration: nd, midi: v.a, velocity: vel + 3, voice: 'alto', segIndex: i });
        }
      } else if (texture === 'jazz_comp') {
        // Syncopated Jazz Comping + Walking/Root Bass
        accNotes.push({ start, duration: Math.min(dur, 1.8), midi: v.b, velocity: 80, voice: 'bass', segIndex: i });
        // Walking passing bass tone into next chord if dur >= 2
        if (dur >= 2 && i < progression.length - 1) {
          const nextBass = voicings[i + 1].b;
          const walk = nextBass > v.b ? nextBass - 1 : nextBass + 1;
          accNotes.push({ start: start + dur - 1, duration: 0.9, midi: walk, velocity: 70, voice: 'bass', segIndex: i });
        }
        // Syncopated comping stabs (beat 0, and beat 1.5 if dur >= 2)
        const stabs = dur >= 4 ? [[0, 0.8], [1.5, 1.2], [3, 0.8]] : (dur >= 2 ? [[0, 0.8], [1.5, 0.45]] : [[0, dur * 0.8]]);
        for (const [off, nd] of stabs) {
          if (off >= dur - 0.01) continue;
          const clipD = Math.min(nd, dur - off);
          for (const pitch of upperPitches) {
            accNotes.push({
              start: start + off,
              duration: clipD,
              midi: pitch,
              velocity: off === 0 ? 68 : 60,
              voice: pitch === v.t ? 'tenor' : 'alto',
              segIndex: i
            });
          }
        }
      }
    }

    return accNotes;
  }

  /**
   * Main public API: harmonize(melodyNotes, options)
   */
  function harmonize(melodyNotes, options) {
    const opts = Object.assign({
      keyRoot: 0,
      mode: 'major',
      autoKey: false,
      style: 'classical',
      harmonicRhythm: 'adaptive',
      complexity: 'medium',
      texture: 'satb',
      beatsPerBar: 4,
      bars: 4,
      lockedChords: {}
    }, options || {});

    let keyRoot = opts.keyRoot;
    let mode = opts.mode;
    let detected = T.detectKey(melodyNotes);

    if (opts.autoKey && melodyNotes.length > 0) {
      keyRoot = detected.root;
      mode = detected.mode;
    }

    const totalBeats = opts.bars * opts.beatsPerBar;
    const vocab = buildChordVocabulary(keyRoot, mode, opts.style, opts.complexity);
    const segments = buildHarmonicSegments(melodyNotes, totalBeats, opts.beatsPerBar, opts.harmonicRhythm);
    const progression = findOptimalChords(segments, vocab, opts.style, opts.lockedChords);
    const voicings = solveSATBVoicings(progression, keyRoot);
    const accompaniment = realizeAccompaniment(progression, voicings, opts.texture, opts.style);
    const analysis = analyzeHarmony(progression, voicings, keyRoot, mode);

    // Attach SATB voicing to each progression item for UI / Notation / MIDI export
    progression.forEach((seg, idx) => {
      seg.voicing = voicings[idx];
    });

    return {
      keyRoot,
      mode,
      detectedKey: detected,
      progression,
      voicings,
      accompaniment,
      analysis,
      vocab
    };
  }

  global.AutoHarmonizer = {
    harmonize,
    buildChordVocabulary
  };
})(window);
