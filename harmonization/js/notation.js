/**
 * notation.js — Separated SVG Staff Renderers (Upper Melody Staff + Lower Harmonization Staff)
 * Supports both Frutiger Aero Dark and Light Transparent Glass themes.
 */
(function (global) {
  'use strict';

  const T = global.MusicTheory;

  const PC_TO_DIATONIC_SHARP = [
    { step: 0, acc: 0 }, { step: 0, acc: 1 }, { step: 1, acc: 0 }, { step: 1, acc: 1 },
    { step: 2, acc: 0 }, { step: 3, acc: 0 }, { step: 3, acc: 1 }, { step: 4, acc: 0 },
    { step: 4, acc: 1 }, { step: 5, acc: 0 }, { step: 5, acc: 1 }, { step: 6, acc: 0 }
  ];

  const PC_TO_DIATONIC_FLAT = [
    { step: 0, acc: 0 }, { step: 1, acc: -1 }, { step: 1, acc: 0 }, { step: 2, acc: -1 },
    { step: 2, acc: 0 }, { step: 3, acc: 0 }, { step: 4, acc: -1 }, { step: 4, acc: 0 },
    { step: 5, acc: -1 }, { step: 5, acc: 0 }, { step: 6, acc: -1 }, { step: 6, acc: 0 }
  ];

  const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
  const FLAT_ORDER  = [6, 2, 5, 1, 4, 0, 3];

  function getStaffTheme() {
    const isLight = typeof document !== 'undefined' && document.body.classList.contains('theme-light');
    if (isLight) {
      return {
        bg: '#f2fbff',
        hollowFill: '#f2fbff',
        line: '#a7cadb',
        barline: '#89b3c7',
        finalBar: '#29576d',
        ledger: '#7fa8bd',
        clef: '#1c4a61',
        timeSig: '#0e3347',
        barLabel: '#4f7688',
        chordSym: '#0b3042',
        roman: '#0a8230',
        activeRegion: 'rgba(42, 195, 92, 0.14)',
        idleRegion: 'rgba(0, 145, 210, 0.03)',
        playhead: '#12a342',
        playingNote: '#091f2a',
        palette: {
          melody: '#0077b3',
          alto: '#6d3cc7',
          tenor: '#0b8a42',
          bass: '#b86200'
        }
      };
    }
    return {
      bg: '#0f1414',
      hollowFill: '#0f1414',
      line: '#2a3736',
      barline: '#334442',
      finalBar: '#7ba694',
      ledger: '#556e68',
      clef: '#a7c4b8',
      timeSig: '#d7ebe0',
      barLabel: '#6b8a7e',
      chordSym: '#eef8f2',
      roman: '#55ec70',
      activeRegion: 'rgba(85, 236, 112, 0.14)',
      idleRegion: 'rgba(255, 255, 255, 0.015)',
      playhead: '#55ec70',
      playingNote: '#ffffff',
      palette: {
        melody: '#7ee8ff',
        alto: '#c6a8ff',
        tenor: '#6df59a',
        bass: '#ffd080'
      }
    };
  }

  function midiToStaffPos(midi, useFlats) {
    const pc = T.mod12(midi);
    const octave = Math.floor(midi / 12) - 1;
    const info = useFlats ? PC_TO_DIATONIC_FLAT[pc] : PC_TO_DIATONIC_SHARP[pc];
    return { diatonic: octave * 7 + info.step, step: info.step, acc: info.acc };
  }

  function buildKeySigMap(sigCount) {
    const map = {};
    if (sigCount > 0) {
      for (let i = 0; i < Math.min(7, sigCount); i++) map[SHARP_ORDER[i]] = 1;
    } else if (sigCount < 0) {
      for (let i = 0; i < Math.min(7, -sigCount); i++) map[FLAT_ORDER[i]] = -1;
    }
    return map;
  }

  function escapeXml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function drawNoteSVG(parts, n, role, clef, x, yFn, keySigMap, useFlats, playheadBeat, theme) {
    const { diatonic, step, acc } = midiToStaffPos(n.midi, useFlats);
    const y = yFn(diatonic);
    const isPlaying = playheadBeat >= n.start && playheadBeat < n.start + n.duration;
    const color = isPlaying ? theme.playingNote : (theme.palette[role] || theme.clef);

    if (clef === 'treble') {
      for (let d = 28; d >= diatonic; d -= 2) {
        parts.push(`<line x1="${x - 8}" y1="${yFn(d)}" x2="${x + 8}" y2="${yFn(d)}" stroke="${theme.ledger}" stroke-width="1"/>`);
      }
      for (let d = 40; d <= diatonic; d += 2) {
        parts.push(`<line x1="${x - 8}" y1="${yFn(d)}" x2="${x + 8}" y2="${yFn(d)}" stroke="${theme.ledger}" stroke-width="1"/>`);
      }
    } else {
      for (let d = 16; d >= diatonic; d -= 2) {
        parts.push(`<line x1="${x - 8}" y1="${yFn(d)}" x2="${x + 8}" y2="${yFn(d)}" stroke="${theme.ledger}" stroke-width="1"/>`);
      }
      for (let d = 28; d <= diatonic; d += 2) {
        parts.push(`<line x1="${x - 8}" y1="${yFn(d)}" x2="${x + 8}" y2="${yFn(d)}" stroke="${theme.ledger}" stroke-width="1"/>`);
      }
    }

    const sigAcc = keySigMap[step] || 0;
    if (acc !== sigAcc) {
      const sym = acc === 1 ? '♯' : (acc === -1 ? '♭' : '♮');
      parts.push(`<text x="${x - 14}" y="${y + 4}" fill="${color}" font-size="12.5" font-weight="700">${sym}</text>`);
    }

    const isHollow = n.duration >= 1.9;
    const isWhole = n.duration >= 3.8;
    if (isHollow) {
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="5.3" ry="3.8" transform="rotate(-18 ${x} ${y})" fill="${theme.hollowFill}" stroke="${color}" stroke-width="1.9"/>`);
    } else {
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="5.2" ry="3.7" transform="rotate(-18 ${x} ${y})" fill="${color}"/>`);
    }

    if (Math.abs(n.duration - 1.5) < 0.08 || Math.abs(n.duration - 3) < 0.08 || Math.abs(n.duration - 0.75) < 0.08) {
      parts.push(`<circle cx="${x + 8.5}" cy="${y - 1}" r="1.7" fill="${color}"/>`);
    }

    if (!isWhole) {
      const stemUp = role === 'melody' ? (diatonic < 34) : (role === 'tenor');
      const sx = stemUp ? x + 4.5 : x - 4.5;
      const sy2 = stemUp ? y - 26 : y + 26;
      parts.push(`<line x1="${sx}" y1="${y}" x2="${sx}" y2="${sy2}" stroke="${color}" stroke-width="1.3"/>`);
      if (n.duration <= 0.55) {
        const dir = stemUp ? 1 : -1;
        parts.push(`<path d="M ${sx} ${sy2} C ${sx + 6} ${sy2 + 5 * dir}, ${sx + 7} ${sy2 + 11 * dir}, ${sx + 2} ${sy2 + 15 * dir}" fill="none" stroke="${color}" stroke-width="1.5"/>`);
      }
    }
  }

  function renderMelodyStaff(container, state) {
    if (!container) return;
    const theme = getStaffTheme();
    const { melodyNotes = [], keyRoot = 0, mode = 'major', bars = 4, beatsPerBar = 4, playheadBeat = -1 } = state;
    const totalBeats = bars * beatsPerBar;
    const useFlats = T.preferFlats(keyRoot, mode);
    const sigCount = T.getKeySignatureCount(keyRoot, mode);
    const keySigMap = buildKeySigMap(sigCount);

    const lineGap = 9.5;
    const halfGap = lineGap / 2;
    const topY = 44;
    const beatWidth = Math.max(50, Math.min(76, Math.floor(860 / totalBeats)));
    const leftMargin = 88 + Math.abs(sigCount) * 9;
    const width = Math.max(720, leftMargin + totalBeats * beatWidth + 28);
    const height = 132;
    const trebleY = (d) => topY + (38 - d) * halfGap;
    const xOfBeat = (b) => leftMargin + b * beatWidth;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="staff-svg">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" rx="6" fill="${theme.bg}"/>`);

    const staffStartX = 20;
    const staffEndX = xOfBeat(totalBeats);
    for (let i = 0; i < 5; i++) {
      const yt = topY + i * lineGap;
      parts.push(`<line x1="${staffStartX}" y1="${yt}" x2="${staffEndX}" y2="${yt}" stroke="${theme.line}" stroke-width="1"/>`);
    }

    parts.push(`<text x="${staffStartX + 4}" y="${topY + 35}" fill="${theme.clef}" font-size="46" font-family="'Bravura', 'Apple Symbols', serif">&#x1D11E;</text>`);

    const sigStartX = staffStartX + 34;
    const trebleSharpDiat = [38, 35, 39, 36, 33, 37, 34];
    const trebleFlatDiat  = [34, 37, 33, 36, 32, 35, 31];
    if (sigCount > 0) {
      for (let i = 0; i < sigCount; i++) {
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${trebleY(trebleSharpDiat[i]) + 4.5}" fill="${theme.clef}" font-size="14">♯</text>`);
      }
    } else if (sigCount < 0) {
      for (let i = 0; i < -sigCount; i++) {
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${trebleY(trebleFlatDiat[i]) + 3.5}" fill="${theme.clef}" font-size="15">♭</text>`);
      }
    }

    const tsX = sigStartX + Math.abs(sigCount) * 8.5 + 8;
    parts.push(`<text x="${tsX}" y="${topY + 17}" fill="${theme.timeSig}" font-size="17" font-weight="700" font-family="Georgia, serif">${beatsPerBar}</text>`);
    parts.push(`<text x="${tsX}" y="${topY + 35}" fill="${theme.timeSig}" font-size="17" font-weight="700" font-family="Georgia, serif">4</text>`);

    for (let bar = 0; bar <= bars; bar++) {
      const bx = xOfBeat(bar * beatsPerBar);
      const isFinal = bar === bars;
      parts.push(`<line x1="${bx}" y1="${topY}" x2="${bx}" y2="${topY + 4 * lineGap}" stroke="${isFinal ? theme.finalBar : theme.barline}" stroke-width="${isFinal ? 2.4 : 1}"/>`);
      if (!isFinal) {
        parts.push(`<text x="${bx + 4}" y="${topY - 11}" fill="${theme.barLabel}" font-size="10" font-family="sans-serif">M${bar + 1}</text>`);
      }
    }

    for (const n of melodyNotes) {
      drawNoteSVG(parts, n, 'melody', 'treble', xOfBeat(n.start) + 12, trebleY, keySigMap, useFlats, playheadBeat, theme);
    }

    if (playheadBeat >= 0 && playheadBeat <= totalBeats) {
      const px = xOfBeat(playheadBeat) + 12;
      parts.push(`<line x1="${px}" y1="14" x2="${px}" y2="${height - 14}" stroke="${theme.playhead}" stroke-width="1.8" opacity="0.9"/>`);
    }

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  function renderHarmonyStaff(container, state) {
    if (!container) return;
    const theme = getStaffTheme();
    const { accompanimentNotes = [], progression = [], keyRoot = 0, mode = 'major', bars = 4, beatsPerBar = 4, playheadBeat = -1 } = state;
    const totalBeats = bars * beatsPerBar;
    const useFlats = T.preferFlats(keyRoot, mode);
    const sigCount = T.getKeySignatureCount(keyRoot, mode);
    const keySigMap = buildKeySigMap(sigCount);

    const lineGap = 9;
    const halfGap = lineGap / 2;
    const trebleTopY = 48;
    const bassTopY = 128;
    const beatWidth = Math.max(50, Math.min(76, Math.floor(860 / totalBeats)));
    const leftMargin = 88 + Math.abs(sigCount) * 9;
    const width = Math.max(720, leftMargin + totalBeats * beatWidth + 28);
    const height = 210;

    const trebleY = (d) => trebleTopY + (38 - d) * halfGap;
    const bassY = (d) => bassTopY + (26 - d) * halfGap;
    const xOfBeat = (b) => leftMargin + b * beatWidth;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="staff-svg">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" rx="6" fill="${theme.bg}"/>`);

    for (const seg of progression) {
      const x1 = xOfBeat(seg.start);
      const w = seg.duration * beatWidth;
      const isActive = playheadBeat >= seg.start && playheadBeat < seg.end;
      const fill = isActive ? theme.activeRegion : theme.idleRegion;
      parts.push(`<rect x="${x1}" y="28" width="${w}" height="${height - 58}" fill="${fill}"/>`);
      parts.push(`<text x="${x1 + 8}" y="21" fill="${theme.chordSym}" font-size="12.5" font-weight="700" font-family="sans-serif">${escapeXml(seg.chord.symbol)}</text>`);
      parts.push(`<text x="${x1 + 8}" y="${height - 10}" fill="${theme.roman}" font-size="12" font-weight="600" font-family="Georgia, serif">${escapeXml(seg.chord.roman)}</text>`);
    }

    const staffStartX = 20;
    const staffEndX = xOfBeat(totalBeats);
    for (let i = 0; i < 5; i++) {
      const yt = trebleTopY + i * lineGap;
      const yb = bassTopY + i * lineGap;
      parts.push(`<line x1="${staffStartX}" y1="${yt}" x2="${staffEndX}" y2="${yt}" stroke="${theme.line}" stroke-width="1"/>`);
      parts.push(`<line x1="${staffStartX}" y1="${yb}" x2="${staffEndX}" y2="${yb}" stroke="${theme.line}" stroke-width="1"/>`);
    }

    parts.push(`<line x1="${staffStartX}" y1="${trebleTopY}" x2="${staffStartX}" y2="${bassTopY + 4 * lineGap}" stroke="${theme.ledger}" stroke-width="2"/>`);
    parts.push(`<text x="${staffStartX + 4}" y="${trebleTopY + 33}" fill="${theme.clef}" font-size="43" font-family="'Bravura', 'Apple Symbols', serif">&#x1D11E;</text>`);
    parts.push(`<text x="${staffStartX + 5}" y="${bassTopY + 29}" fill="${theme.clef}" font-size="35" font-family="'Bravura', 'Apple Symbols', serif">&#x1D122;</text>`);

    const sigStartX = staffStartX + 34;
    const trebleSharpDiat = [38, 35, 39, 36, 33, 37, 34];
    const bassSharpDiat   = [24, 21, 25, 22, 19, 23, 20];
    const trebleFlatDiat  = [34, 37, 33, 36, 32, 35, 31];
    const bassFlatDiat    = [20, 23, 19, 22, 18, 21, 17];
    if (sigCount > 0) {
      for (let i = 0; i < sigCount; i++) {
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${trebleY(trebleSharpDiat[i]) + 4}" fill="${theme.clef}" font-size="13.5">♯</text>`);
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${bassY(bassSharpDiat[i]) + 4}" fill="${theme.clef}" font-size="13.5">♯</text>`);
      }
    } else if (sigCount < 0) {
      for (let i = 0; i < -sigCount; i++) {
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${trebleY(trebleFlatDiat[i]) + 3.5}" fill="${theme.clef}" font-size="14.5">♭</text>`);
        parts.push(`<text x="${sigStartX + i * 8.5}" y="${bassY(bassFlatDiat[i]) + 3.5}" fill="${theme.clef}" font-size="14.5">♭</text>`);
      }
    }

    for (let bar = 0; bar <= bars; bar++) {
      const bx = xOfBeat(bar * beatsPerBar);
      const isFinal = bar === bars;
      parts.push(`<line x1="${bx}" y1="${trebleTopY}" x2="${bx}" y2="${bassTopY + 4 * lineGap}" stroke="${isFinal ? theme.finalBar : theme.barline}" stroke-width="${isFinal ? 2.4 : 1}"/>`);
    }

    for (const n of accompanimentNotes) {
      const role = n.voice || 'alto';
      const isTreble = role === 'alto';
      drawNoteSVG(parts, n, role, isTreble ? 'treble' : 'bass', xOfBeat(n.start) + 12, isTreble ? trebleY : bassY, keySigMap, useFlats, playheadBeat, theme);
    }

    if (playheadBeat >= 0 && playheadBeat <= totalBeats) {
      const px = xOfBeat(playheadBeat) + 12;
      parts.push(`<line x1="${px}" y1="26" x2="${px}" y2="${height - 24}" stroke="${theme.playhead}" stroke-width="1.8" opacity="0.9"/>`);
    }

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  global.GrandStaffRenderer = {
    renderMelodyStaff,
    renderHarmonyStaff
  };
})(window);
