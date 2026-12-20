/**
 * theory.js — Music Theory, Key Detection, Jianpu/Note Parser & Presets
 * Pure ES5/ES6 browser module attached to window.MusicTheory (works under file:// and http://)
 */
(function (global) {
  'use strict';

  const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTE_NAMES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  // Keys that prefer flat spellings
  const FLAT_MAJOR_KEYS = new Set([5, 10, 3, 8, 1, 6]); // F, Bb, Eb, Ab, Db, Gb
  const FLAT_MINOR_KEYS = new Set([2, 7, 0, 5, 10, 3]); // Dm, Gm, Cm, Fm, Bbm, Ebm

  const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
  const NATURAL_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
  const HARMONIC_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 11];
  const PENTATONIC_MAJOR = [0, 2, 4, 7, 9];
  const PENTATONIC_MINOR = [0, 3, 5, 7, 10];

  // Krumhansl-Schmuckler key-finding profiles
  const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

  // Key signatures: number of sharps (>0) or flats (<0)
  const KEY_SIG_MAJOR = {
    0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6,
    5: -1, 10: -2, 3: -3, 8: -4, 1: -5
  };
  const KEY_SIG_MINOR = {
    9: 0, 4: 1, 11: 2, 6: 3, 1: 4, 8: 5, 3: -6,
    2: -1, 7: -2, 0: -3, 5: -4, 10: -5
  };

  // Chord qualities & intervals from chord root (in semitones)
  const CHORD_QUALITIES = {
    'maj':   { intervals: [0, 4, 7],           suffix: '',      label: '大三和弦' },
    'min':   { intervals: [0, 3, 7],           suffix: 'm',     label: '小三和弦' },
    'dim':   { intervals: [0, 3, 6],           suffix: '°',     label: '减三和弦' },
    'aug':   { intervals: [0, 4, 8],           suffix: '+',     label: '增三和弦' },
    'sus2':  { intervals: [0, 2, 7],           suffix: 'sus2',  label: '挂二和弦' },
    'sus4':  { intervals: [0, 5, 7],           suffix: 'sus4',  label: '挂四和弦' },
    '5':     { intervals: [0, 7],              suffix: '5',     label: '五度开放和弦' },
    '6':     { intervals: [0, 4, 7, 9],        suffix: '6',     label: '大六和弦' },
    'm6':    { intervals: [0, 3, 7, 9],        suffix: 'm6',    label: '小六和弦' },
    '69':    { intervals: [0, 4, 7, 9, 14],    suffix: '6/9',   label: '六九和弦' },
    'add9':  { intervals: [0, 4, 7, 14],       suffix: 'add9',  label: '加九和弦' },
    'madd9': { intervals: [0, 3, 7, 14],       suffix: 'm(add9)', label: '小加九和弦' },
    '7':     { intervals: [0, 4, 7, 10],       suffix: '7',     label: '属七和弦' },
    'maj7':  { intervals: [0, 4, 7, 11],       suffix: 'maj7',  label: '大七和弦' },
    'min7':  { intervals: [0, 3, 7, 10],       suffix: 'm7',    label: '小七和弦' },
    'm7b5':  { intervals: [0, 3, 6, 10],       suffix: 'ø7',    label: '半减七和弦' },
    'dim7':  { intervals: [0, 3, 6, 9],        suffix: '°7',    label: '减七和弦' },
    '7sus4': { intervals: [0, 5, 7, 10],       suffix: '7sus4', label: '属七挂四和弦' },
    'maj9':  { intervals: [0, 4, 7, 11, 14],   suffix: 'maj9',  label: '大九和弦' },
    'min9':  { intervals: [0, 3, 7, 10, 14],   suffix: 'm9',    label: '小九和弦' },
    '9':     { intervals: [0, 4, 7, 10, 14],   suffix: '9',     label: '属九和弦' },
    '13':    { intervals: [0, 4, 7, 10, 14, 21], suffix: '13',  label: '属十三和弦' },
    'min11': { intervals: [0, 3, 7, 10, 14, 17], suffix: 'm11', label: '小十一和弦' },
    '7b9':   { intervals: [0, 4, 7, 10, 13],   suffix: '7b9',   label: '属七降九和弦' },
    'mMaj7': { intervals: [0, 3, 7, 11],       suffix: 'm(maj7)', label: '小大七和弦' }
  };

  function mod12(n) {
    return ((n % 12) + 12) % 12;
  }

  function preferFlats(keyRoot, mode) {
    const r = mod12(keyRoot);
    return mode === 'minor' ? FLAT_MINOR_KEYS.has(r) : FLAT_MAJOR_KEYS.has(r);
  }

  function pcToName(pc, useFlats) {
    const idx = mod12(pc);
    return useFlats ? NOTE_NAMES_FLAT[idx] : NOTE_NAMES_SHARP[idx];
  }

  function midiToName(midi, useFlats) {
    const pc = mod12(midi);
    const octave = Math.floor(midi / 12) - 1;
    return pcToName(pc, useFlats) + octave;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function nameToMidi(str) {
    const m = String(str).trim().match(/^([A-Ga-g])([#b♯♭]?)(-?\d)$/);
    if (!m) return null;
    const baseMap = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let pc = baseMap[m[1].toUpperCase()];
    if (m[2] === '#' || m[2] === '♯') pc += 1;
    else if (m[2] === 'b' || m[2] === '♭') pc -= 1;
    const octave = parseInt(m[3], 10);
    return (octave + 1) * 12 + pc;
  }

  function getScalePitchClasses(keyRoot, mode) {
    const intervals = mode === 'minor' ? NATURAL_MINOR_SCALE : MAJOR_SCALE;
    return intervals.map(i => mod12(keyRoot + i));
  }

  function getKeySignatureCount(keyRoot, mode) {
    const r = mod12(keyRoot);
    return mode === 'minor' ? (KEY_SIG_MINOR[r] ?? 0) : (KEY_SIG_MAJOR[r] ?? 0);
  }

  function getKeyLabel(keyRoot, mode) {
    const flats = preferFlats(keyRoot, mode);
    const name = pcToName(keyRoot, flats);
    return mode === 'minor' ? `${name} 小调 (${name}m)` : `${name} 大调 (${name})`;
  }

  function getChordPitchClasses(rootPc, quality) {
    const q = CHORD_QUALITIES[quality] || CHORD_QUALITIES.maj;
    return q.intervals.map(iv => mod12(rootPc + iv));
  }

  function formatChordSymbol(chord, useFlats) {
    const q = CHORD_QUALITIES[chord.quality] || CHORD_QUALITIES.maj;
    const rootName = pcToName(chord.rootPc, useFlats);
    let sym = rootName + q.suffix;
    if (chord.bassPc !== undefined && mod12(chord.bassPc) !== mod12(chord.rootPc)) {
      sym += '/' + pcToName(chord.bassPc, useFlats);
    }
    return sym;
  }

  /**
   * Krumhansl-Schmuckler key detection using duration & metric-accent weighting.
   */
  function detectKey(notes) {
    if (!notes || notes.length === 0) {
      return { root: 0, mode: 'major', confidence: 0, candidates: [] };
    }
    const weights = new Array(12).fill(0);
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const pc = mod12(n.midi);
      // Slight bonus for downbeat notes & last note (tonic gravity)
      let w = Math.max(0.25, n.duration || 1);
      if (Math.abs((n.start % 4)) < 0.05) w *= 1.45;
      if (i === notes.length - 1) w *= 1.15;
      if (i === 0) w *= 1.25;
      weights[pc] += w;
    }

    function pearson(vec, profile, shift) {
      let sumX = 0, sumY = 0;
      for (let i = 0; i < 12; i++) {
        sumX += vec[i];
        sumY += profile[(i - shift + 12) % 12];
      }
      const meanX = sumX / 12;
      const meanY = sumY / 12;
      let num = 0, denX = 0, denY = 0;
      for (let i = 0; i < 12; i++) {
        const dx = vec[i] - meanX;
        const dy = profile[(i - shift + 12) % 12] - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
      }
      if (denX === 0 || denY === 0) return 0;
      return num / Math.sqrt(denX * denY);
    }

    const lastPc = mod12(notes[notes.length - 1].midi);
    const totalDur = notes.reduce((s, n) => s + Math.max(0.25, n.duration || 1), 0) || 1;
    const candidates = [];
    for (let root = 0; root < 12; root++) {
      let rMaj = pearson(weights, KS_MAJOR, root);
      let rMin = pearson(weights, KS_MINOR, root);

      // Diatonic scale coverage (huge signal: e.g. Ode to Joy has F natural, ruling out E minor!)
      const majScale = new Set(MAJOR_SCALE.map(iv => mod12(root + iv)));
      const minScale = new Set([...NATURAL_MINOR_SCALE, 11].map(iv => mod12(root + iv)));
      let majIn = 0, minIn = 0;
      for (const n of notes) {
        const pc = mod12(n.midi);
        const d = Math.max(0.25, n.duration || 1);
        if (majScale.has(pc)) majIn += d;
        if (minScale.has(pc)) minIn += d;
      }
      rMaj += (majIn / totalDur) * 0.95;
      rMin += (minIn / totalDur) * 0.95;

      // Ending on tonic strongly anchors tonal resolution
      if (lastPc === root) {
        rMaj += 0.08;
        rMin += 0.08;
      }
      candidates.push({ root, mode: 'major', score: rMaj });
      candidates.push({ root, mode: 'minor', score: rMin });
    }
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    const second = candidates[1] || { score: 0 };
    const confidence = Math.max(0, Math.min(1, (best.score + 1) / 2 * 0.7 + Math.max(0, best.score - second.score) * 1.2));
    return {
      root: best.root,
      mode: best.mode,
      confidence: Number(confidence.toFixed(2)),
      candidates: candidates.slice(0, 4)
    };
  }

  /**
   * Parse melody text input supporting BOTH:
   * 1) Note names:  C5:1 D5:1 E5:2 | G5:1 E5:1 D5:2   (or C5:q D5:q E5:h, or C5 D5 E5)
   *    Rests: R:1 or 0:1
   * 2) Jianpu (简谱): 1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 -
   *    Supports ' (octave up), , (octave down), #/b accidentals, - (extend +1 beat), . (dotted x1.5),
   *    /2 or _ (eighth note = 0.5 beat), 0 (rest), and | (barline separator, visual only).
   */
  function parseMelodyText(text, keyRoot, mode) {
    const cleaned = String(text || '').replace(/[|｜\n\r]+/g, ' ').trim();
    if (!cleaned) return [];
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const scale = mode === 'minor' ? NATURAL_MINOR_SCALE : MAJOR_SCALE;
    const baseOctave = 5; // C5 region for soprano/melody
    const notes = [];
    let cursor = 0;

    const durMap = {
      'w': 4, 'h': 2, 'q': 1, 'e': 0.5, 's': 0.25,
      'h.': 3, 'q.': 1.5, 'e.': 0.75
    };

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];

      // Sustain dash "-" extends previous note by 1 beat
      if (tok === '-') {
        if (notes.length > 0) {
          notes[notes.length - 1].duration += 1;
        }
        cursor += 1;
        continue;
      }

      // 1) Check scientific note name: e.g. C5, F#4:0.5, Bb5:q., R:1
      const noteMatch = tok.match(/^([A-Ga-g][#b♯♭]?-?\d|[Rr])(?::([0-9.]+|[whqes]\.?))?$/);
      if (noteMatch) {
        const pitchStr = noteMatch[1];
        const durToken = noteMatch[2];
        let dur = 1;
        if (durToken) {
          dur = durMap[durToken.toLowerCase()] ?? parseFloat(durToken);
          if (!Number.isFinite(dur) || dur <= 0) dur = 1;
        }
        if (pitchStr.toUpperCase() === 'R') {
          cursor += dur;
        } else {
          const midi = nameToMidi(pitchStr);
          if (midi !== null && midi >= 36 && midi <= 96) {
            notes.push({ start: cursor, duration: dur, midi, velocity: 96 });
          }
          cursor += dur;
        }
        continue;
      }

      // 2) Check Jianpu token: e.g. 1, #4, b7, 5', 6,, 3_, 5., 1:2, 0, 5'-
      const jianpuMatch = tok.match(/^([#b♯♭]?)([0-7])(['`’]*)(,*)(_*)(\.?)(?::([0-9.]+|[whqes]\.?))?(-*)$/);
      if (jianpuMatch) {
        const acc = jianpuMatch[1];
        const deg = parseInt(jianpuMatch[2], 10);
        const upOct = jianpuMatch[3].length;
        const downOct = jianpuMatch[4].length;
        const underscores = jianpuMatch[5].length;
        const dotted = jianpuMatch[6] === '.';
        const durToken = jianpuMatch[7];
        const dashes = jianpuMatch[8].length;

        let dur = 1;
        if (durToken) {
          dur = durMap[durToken.toLowerCase()] ?? parseFloat(durToken);
          if (!Number.isFinite(dur) || dur <= 0) dur = 1;
        } else {
          if (underscores === 1) dur = 0.5;
          else if (underscores >= 2) dur = 0.25;
          if (dotted) dur *= 1.5;
          dur += dashes;
        }

        if (deg === 0) {
          cursor += dur;
          continue;
        }

        // Convert scale degree (1..7) relative to keyRoot
        const semi = scale[deg - 1];
        let accOffset = 0;
        if (acc === '#' || acc === '♯') accOffset = 1;
        else if (acc === 'b' || acc === '♭') accOffset = -1;

        // Place comfortably in C4..C6 melody range (C5 = 72, C4 = 60)
        // Base root in octave 4 (60..71) if keyRoot >= 7 (G..B), or octave 4/5
        const rootBase = (keyRoot <= 6 ? 60 : 58 + (keyRoot - 10)); // wait, compute properly:
        let baseMidi = 60 + mod12(keyRoot);
        if (baseMidi > 68) baseMidi -= 12; // Keep G..B anchored around G3/A3/B3? No, melody around C4-G5: G4=67, A4=69 is great!
        baseMidi = 60 + mod12(keyRoot);
        if (baseMidi > 69) baseMidi -= 12; // Bb3/B3 -> 58/59 so 5 is around F4/F#4

        let midi = baseMidi + semi + accOffset + (upOct - downOct) * 12;
        while (midi < 55) midi += 12;
        while (midi > 84) midi -= 12;

        notes.push({ start: cursor, duration: dur, midi, velocity: 96 });
        cursor += dur;
      }
    }

    return notes;
  }

  /**
   * Built-in demonstration melodies across styles & modes.
   */
  const PRESETS = [
    {
      id: 'ode-to-joy',
      name: '欢乐颂 (贝多芬)',
      tag: '古典 · C大调',
      keyRoot: 0,
      mode: 'major',
      bpm: 112,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'classical',
      recommendedTexture: 'satb',
      jianpu: '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2_ 2 -',
      notes: [
        { start: 0, duration: 1, midi: 64 },
        { start: 1, duration: 1, midi: 64 },
        { start: 2, duration: 1, midi: 65 },
        { start: 3, duration: 1, midi: 67 },
        { start: 4, duration: 1, midi: 67 },
        { start: 5, duration: 1, midi: 65 },
        { start: 6, duration: 1, midi: 64 },
        { start: 7, duration: 1, midi: 62 },
        { start: 8, duration: 1, midi: 60 },
        { start: 9, duration: 1, midi: 60 },
        { start: 10, duration: 1, midi: 62 },
        { start: 11, duration: 1, midi: 64 },
        { start: 12, duration: 1.5, midi: 64 },
        { start: 13.5, duration: 0.5, midi: 62 },
        { start: 14, duration: 2, midi: 62 }
      ]
    },
    {
      id: 'twinkle',
      name: '小星星变奏动机',
      tag: '经典 · C大调',
      keyRoot: 0,
      mode: 'major',
      bpm: 108,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'classical',
      recommendedTexture: 'satb',
      jianpu: '1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 -',
      notes: [
        { start: 0, duration: 1, midi: 60 },
        { start: 1, duration: 1, midi: 60 },
        { start: 2, duration: 1, midi: 67 },
        { start: 3, duration: 1, midi: 67 },
        { start: 4, duration: 1, midi: 69 },
        { start: 5, duration: 1, midi: 69 },
        { start: 6, duration: 2, midi: 67 },
        { start: 8, duration: 1, midi: 65 },
        { start: 9, duration: 1, midi: 65 },
        { start: 10, duration: 1, midi: 64 },
        { start: 11, duration: 1, midi: 64 },
        { start: 12, duration: 1, midi: 62 },
        { start: 13, duration: 1, midi: 62 },
        { start: 14, duration: 2, midi: 60 }
      ]
    },
    {
      id: 'jasmine',
      name: '茉莉花 (江南民歌)',
      tag: '五声 · F大调',
      keyRoot: 5,
      mode: 'major',
      bpm: 92,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'folk',
      recommendedTexture: 'arpeggio',
      jianpu: '3 3_ 5_ 6_ 1\'_ 1\'_ 6_ | 5 5_ 6_ 5 - | 3 3_ 5_ 6_ 1\'_ 1\'_ 6_ | 5 3_ 2_ 1 -',
      notes: [
        { start: 0, duration: 1, midi: 69 },
        { start: 1, duration: 0.5, midi: 69 },
        { start: 1.5, duration: 0.5, midi: 72 },
        { start: 2, duration: 0.5, midi: 74 },
        { start: 2.5, duration: 0.5, midi: 77 },
        { start: 3, duration: 0.5, midi: 77 },
        { start: 3.5, duration: 0.5, midi: 74 },
        { start: 4, duration: 1, midi: 72 },
        { start: 5, duration: 0.5, midi: 72 },
        { start: 5.5, duration: 0.5, midi: 74 },
        { start: 6, duration: 2, midi: 72 },
        { start: 8, duration: 1, midi: 69 },
        { start: 9, duration: 0.5, midi: 69 },
        { start: 9.5, duration: 0.5, midi: 72 },
        { start: 10, duration: 0.5, midi: 74 },
        { start: 10.5, duration: 0.5, midi: 77 },
        { start: 11, duration: 0.5, midi: 77 },
        { start: 11.5, duration: 0.5, midi: 74 },
        { start: 12, duration: 1, midi: 72 },
        { start: 13, duration: 0.5, midi: 69 },
        { start: 13.5, duration: 0.5, midi: 67 },
        { start: 14, duration: 2, midi: 65 }
      ]
    },
    {
      id: 'pop-ballad',
      name: '都市抒情乐句',
      tag: '流行 · G大调',
      keyRoot: 7,
      mode: 'major',
      bpm: 84,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'pop',
      recommendedTexture: 'pop_piano',
      jianpu: '3 5 6 5_ 3_ | 2 3 2 - | 1 2 3 5 | 6 5_ 3_ 2 -',
      notes: [
        { start: 0, duration: 1, midi: 71 },
        { start: 1, duration: 1, midi: 74 },
        { start: 2, duration: 1, midi: 76 },
        { start: 3, duration: 0.5, midi: 74 },
        { start: 3.5, duration: 0.5, midi: 71 },
        { start: 4, duration: 1, midi: 69 },
        { start: 5, duration: 1, midi: 71 },
        { start: 6, duration: 2, midi: 69 },
        { start: 8, duration: 1, midi: 67 },
        { start: 9, duration: 1, midi: 69 },
        { start: 10, duration: 1, midi: 71 },
        { start: 11, duration: 1, midi: 74 },
        { start: 12, duration: 1, midi: 76 },
        { start: 13, duration: 0.5, midi: 74 },
        { start: 13.5, duration: 0.5, midi: 71 },
        { start: 14, duration: 2, midi: 67 }
      ]
    },
    {
      id: 'autumn-jazz',
      name: '秋叶漫步 (Jazz 标准动机)',
      tag: '爵士 · A小调',
      keyRoot: 9,
      mode: 'minor',
      bpm: 118,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'jazz',
      recommendedTexture: 'jazz_comp',
      jianpu: '3 4 5 1\' | 7 - 6 5 | 4 5 6 7 | 6 - - -',
      notes: [
        { start: 0, duration: 1, midi: 69 },
        { start: 1, duration: 1, midi: 71 },
        { start: 2, duration: 1, midi: 72 },
        { start: 3, duration: 1, midi: 77 },
        { start: 4, duration: 2, midi: 76 },
        { start: 6, duration: 1, midi: 74 },
        { start: 7, duration: 1, midi: 72 },
        { start: 8, duration: 1, midi: 71 },
        { start: 9, duration: 1, midi: 72 },
        { start: 10, duration: 1, midi: 74 },
        { start: 11, duration: 1, midi: 76 },
        { start: 12, duration: 4, midi: 69 }
      ]
    },
    {
      id: 'greensleeves',
      name: '绿袖子 (古典小调)',
      tag: '小调 · A小调 (3/4)',
      keyRoot: 9,
      mode: 'minor',
      bpm: 96,
      timeSig: [3, 4],
      bars: 4,
      recommendedStyle: 'classical',
      recommendedTexture: 'arpeggio',
      jianpu: '1 3 4 | 5. 6_ 5 | 4 2 7, | 1. 2_ 3',
      notes: [
        { start: 0, duration: 1, midi: 69 },
        { start: 1, duration: 1, midi: 72 },
        { start: 2, duration: 1, midi: 74 },
        { start: 3, duration: 1.5, midi: 76 },
        { start: 4.5, duration: 0.5, midi: 77 },
        { start: 5, duration: 1, midi: 76 },
        { start: 6, duration: 1, midi: 74 },
        { start: 7, duration: 1, midi: 71 },
        { start: 8, duration: 1, midi: 67 },
        { start: 9, duration: 1.5, midi: 69 },
        { start: 10.5, duration: 0.5, midi: 71 },
        { start: 11, duration: 1, midi: 72 }
      ]
    },
    {
      id: 'chorale',
      name: '巴赫风格圣咏主题',
      tag: '四部和声 · D大调',
      keyRoot: 2,
      mode: 'major',
      bpm: 80,
      timeSig: [4, 4],
      bars: 4,
      recommendedStyle: 'classical',
      recommendedTexture: 'satb',
      jianpu: '5 6 7 1\' | 7 6 5 - | 6 5 4 3 | 2 2 1 -',
      notes: [
        { start: 0, duration: 1, midi: 69 },
        { start: 1, duration: 1, midi: 71 },
        { start: 2, duration: 1, midi: 73 },
        { start: 3, duration: 1, midi: 74 },
        { start: 4, duration: 1, midi: 73 },
        { start: 5, duration: 1, midi: 71 },
        { start: 6, duration: 2, midi: 69 },
        { start: 8, duration: 1, midi: 71 },
        { start: 9, duration: 1, midi: 69 },
        { start: 10, duration: 1, midi: 67 },
        { start: 11, duration: 1, midi: 66 },
        { start: 12, duration: 1, midi: 64 },
        { start: 13, duration: 1, midi: 64 },
        { start: 14, duration: 2, midi: 62 }
      ]
    }
  ];

  /**
   * Generate a musical, singable random melody phrase in the given key/mode/style.
   */
  function generateRandomMelody(keyRoot, mode, bars, beatsPerBar, style) {
    const scale = style === 'folk'
      ? (mode === 'minor' ? PENTATONIC_MINOR : PENTATONIC_MAJOR)
      : (mode === 'minor' ? NATURAL_MINOR_SCALE : MAJOR_SCALE);

    const baseRoot = 60 + mod12(keyRoot);
    const anchor = baseRoot > 67 ? baseRoot - 12 : baseRoot;
    const pool = [];
    for (let oct = 0; oct <= 1; oct++) {
      for (const iv of scale) {
        const m = anchor + iv + oct * 12;
        if (m >= 60 && m <= 79) pool.push(m);
      }
    }
    pool.sort((a, b) => a - b);

    const totalBeats = bars * beatsPerBar;
    const notes = [];
    let curIdx = Math.floor(pool.length * 0.35);
    let t = 0;

    while (t < totalBeats - 0.001) {
      const rem = totalBeats - t;
      const inBar = t % beatsPerBar;
      let dur;
      if (rem <= 2 && t >= totalBeats - 2) {
        dur = rem; // Cadential long note
      } else {
        const choices = rem >= 2 && inBar === 0 ? [1, 1, 1.5, 2, 0.5] : [0.5, 1, 1, 1.5];
        dur = choices[Math.floor(Math.random() * choices.length)];
        if (dur > rem) dur = rem;
        // Avoid crossing barline awkwardly
        const leftInBar = beatsPerBar - inBar;
        if (dur > leftInBar && leftInBar > 0) dur = leftInBar;
      }

      if (t >= totalBeats - 2) {
        // Resolve toward tonic (degree 0)
        const tonicCandidates = pool.filter(m => mod12(m) === mod12(keyRoot));
        const midi = tonicCandidates.length ? tonicCandidates[0] : pool[0];
        notes.push({ start: t, duration: dur, midi, velocity: 98 });
      } else {
        if (t === 0) {
          // Start on tonic, 3rd, or 5th
          const stable = pool.filter(m => {
            const d = mod12(m - keyRoot);
            return d === 0 || d === 4 || d === 3 || d === 7;
          });
          const pick = stable[Math.floor(Math.random() * stable.length)] || pool[curIdx];
          curIdx = pool.indexOf(pick);
        } else {
          // Stepwise bias with occasional 3rd/4th leap
          const stepOptions = [-2, -1, -1, 0, 1, 1, 2];
          const delta = stepOptions[Math.floor(Math.random() * stepOptions.length)];
          curIdx = Math.max(0, Math.min(pool.length - 1, curIdx + delta));
        }
        notes.push({ start: t, duration: dur, midi: pool[curIdx], velocity: 94 });
      }
      t = Math.round((t + dur) * 100) / 100;
    }

    return notes;
  }

  global.MusicTheory = {
    NOTE_NAMES_SHARP,
    NOTE_NAMES_FLAT,
    MAJOR_SCALE,
    NATURAL_MINOR_SCALE,
    HARMONIC_MINOR_SCALE,
    PENTATONIC_MAJOR,
    PENTATONIC_MINOR,
    CHORD_QUALITIES,
    PRESETS,
    mod12,
    preferFlats,
    pcToName,
    midiToName,
    midiToFreq,
    nameToMidi,
    getScalePitchClasses,
    getKeySignatureCount,
    getKeyLabel,
    getChordPitchClasses,
    formatChordSymbol,
    detectKey,
    parseMelodyText,
    generateRandomMelody
  };
})(window);
