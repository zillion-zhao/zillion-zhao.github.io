/**
 * app.js — Harmonia Studio Upgraded Controller
 *  - Always-Visible Top Now Playing / Current Track Banner (persists across all input tabs)
 *  - 30-Song Real Chinese Pop MIDI Library (/midi/*.mid) with Search, Quick Chips & Verse/Chorus/Full Sections
 *  - Separated Upper Melody Deck & Lower Harmonization Deck with Auto-Follow Horizontal Playhead
 *  - Unified Melody Input Hub (Chinese Pop Library, Human Humming-to-MIDI, Jianpu, Local MIDI, Virtual Piano)
 *  - Dedicated Output Zone (MIDI & WAV Export) + Glitch-Free Live Playback Style Hot-Swapping
 */
(function () {
  'use strict';

  const T = window.MusicTheory;
  const H = window.AutoHarmonizer;
  const Hum = window.HumToMidi;
  const MidiIO = window.MidiIO;
  const Staff = window.GrandStaffRenderer;
  const POP_LIB = window.CHINESE_POP_LIBRARY || [];
  const audio = new window.AudioEngine();
  const humRecorder = new Hum.HumRecorder();

  const MEL_MIN = 52; // E3
  const MEL_MAX = 84; // C6
  const MEL_ROWS = MEL_MAX - MEL_MIN + 1;
  const MEL_ROW_H = 15;

  const HARM_MIN = 36; // C2
  const HARM_MAX = 76; // E5
  const HARM_ROWS = HARM_MAX - HARM_MIN + 1;
  const HARM_ROW_H = 13;

  const RULER_H = 24;
  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

  const state = {
    // Current Track Metadata (always reflected in top Now Playing bar!)
    currentTrackId: null,
    currentTrackTitle: '周杰伦 · 晴天',
    currentTrackSource: '副歌高潮',
    loadedFullSong: null, // { item, parsed } when a full-length MIDI song is loaded
    activeSection: 'chorus', // 'chorus' | 'verse' | 'full'
    harmonySource: 'generated', // 'generated' | 'original' (A/B compare AI vs original MIDI accompaniment)
    originalAccompanimentSlice: [],

    melodyNotes: [],
    undoStack: [],
    keyRoot: 7,
    mode: 'major',
    autoKey: true,
    style: 'pop',
    harmonicRhythm: 'adaptive',
    complexity: 'medium',
    texture: 'pop_piano',
    instrument: 'piano',
    bpm: 70,
    beatsPerBar: 4,
    bars: 16,
    snap: 0.5,
    showVoiceLines: true,
    viewMode: 'pianoroll', // 'pianoroll' | 'notation'
    activeInputTab: 'library',
    lockedChords: {},
    stepRecord: true,
    stepCursor: 0,
    stepDuration: 1,
    playheadBeat: 0,
    result: null,
    activePopoverSeg: null,
    lastHumAudio: null,
    humPitchTrail: []
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    // Top Now Playing
    nowPlayingPill: $('nowPlayingPill'),
    npStatusBadge: $('npStatusBadge'),
    npTrackTitle: $('npTrackTitle'),
    npTrackMeta: $('npTrackMeta'),
    // Transport & Output
    btnPlay: $('btnPlay'),
    btnPlayLabel: $('btnPlayLabel'),
    btnStop: $('btnStop'),
    btnLoop: $('btnLoop'),
    bpmRange: $('bpmRange'),
    bpmValue: $('bpmValue'),
    timeSigSelect: $('timeSigSelect'),
    barsSelect: $('barsSelect'),
    btnExportMidi: $('btnExportMidi'),
    btnExportWav: $('btnExportWav'),
    // Input Hub — Chinese Pop Library
    librarySearchInput: $('librarySearchInput'),
    presetSelect: $('presetSelect'),
    sectionPills: $('sectionPills'),
    libraryQuickChips: $('libraryQuickChips'),
    btnRandomMelody: $('btnRandomMelody'),
    // Input Hub — Jianpu / MIDI / Virtual Piano
    melodyTextInput: $('melodyTextInput'),
    btnApplyTextMelody: $('btnApplyTextMelody'),
    btnImportMidi: $('btnImportMidi'),
    midiFileInput: $('midiFileInput'),
    virtualPiano: $('virtualPiano'),
    stepRecordToggle: $('stepRecordToggle'),
    stepDurSelect: $('stepDurSelect'),
    btnResetCursor: $('btnResetCursor'),
    // Humming Studio
    btnHumRecord: $('btnHumRecord'),
    btnHumRecordLabel: $('btnHumRecordLabel'),
    btnHumUpload: $('btnHumUpload'),
    humFileInput: $('humFileInput'),
    btnHumPlayRaw: $('btnHumPlayRaw'),
    btnHumRetranscribe: $('btnHumRetranscribe'),
    humMetronome: $('humMetronome'),
    humOctaveCenter: $('humOctaveCenter'),
    humScaleSnap: $('humScaleSnap'),
    humGridSelect: $('humGridSelect'),
    humPitchNote: $('humPitchNote'),
    humPitchCents: $('humPitchCents'),
    humStatusText: $('humStatusText'),
    humMonitorCanvas: $('humMonitorCanvas'),
    // Deck 01: Melody
    melodyMetaTag: $('melodyMetaTag'),
    snapSelect: $('snapSelect'),
    btnUndo: $('btnUndo'),
    btnClearMelody: $('btnClearMelody'),
    melodyRollWrap: $('melodyRollWrap'),
    melodyKeysCanvas: $('melodyKeysCanvas'),
    melodyRollScroll: $('melodyRollScroll'),
    melodyRollCanvas: $('melodyRollCanvas'),
    melodyStaffWrap: $('melodyStaffWrap'),
    melodyStaffContainer: $('melodyStaffContainer'),
    // Bridge: Chord Track
    chordTrack: $('chordTrack'),
    lockedCountBadge: $('lockedCountBadge'),
    btnUnlockAll: $('btnUnlockAll'),
    btnHarmonize: $('btnHarmonize'),
    // Deck 02: Harmonization
    harmonySourceSwitch: $('harmonySourceSwitch'),
    showVoiceLinesToggle: $('showVoiceLinesToggle'),
    harmonyStyleBadge: $('harmonyStyleBadge'),
    harmonyRollWrap: $('harmonyRollWrap'),
    harmonyKeysCanvas: $('harmonyKeysCanvas'),
    harmonyRollScroll: $('harmonyRollScroll'),
    harmonyRollCanvas: $('harmonyRollCanvas'),
    harmonyStaffWrap: $('harmonyStaffWrap'),
    harmonyStaffContainer: $('harmonyStaffContainer'),
    // Inspector
    autoKeyToggle: $('autoKeyToggle'),
    keyRootSelect: $('keyRootSelect'),
    keyModeSelect: $('keyModeSelect'),
    keyDetectBadge: $('keyDetectBadge'),
    styleGrid: $('styleGrid'),
    rhythmSelect: $('rhythmSelect'),
    complexitySelect: $('complexitySelect'),
    textureSelect: $('textureSelect'),
    instrumentSelect: $('instrumentSelect'),
    cadenceBadge: $('cadenceBadge'),
    metricSmoothness: $('metricSmoothness'),
    metricContrary: $('metricContrary'),
    metricParallels: $('metricParallels'),
    funcSummaryText: $('funcSummaryText'),
    funcBarT: $('funcBarT'),
    funcBarS: $('funcBarS'),
    funcBarD: $('funcBarD'),
    analysisNotes: $('analysisNotes'),
    // Popover & Toast
    chordPopover: $('chordPopover'),
    popoverTitle: $('popoverTitle'),
    popoverSub: $('popoverSub'),
    popoverList: $('popoverList'),
    btnClosePopover: $('btnClosePopover'),
    btnPopoverUnlock: $('btnPopoverUnlock'),
    toast: $('toast')
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2600);
  }

  function cloneNotes(notes) {
    return notes.map(n => ({ start: n.start, duration: n.duration, midi: n.midi, velocity: n.velocity || 96 }));
  }

  function pushUndo() {
    state.undoStack.push(cloneNotes(state.melodyNotes));
    if (state.undoStack.length > 35) state.undoStack.shift();
  }

  function getTotalBeats() {
    return state.bars * state.beatsPerBar;
  }

  function getBeatWidth() {
    // Keep beats comfortably legible (38..56px) so 16-64 bar Chinese pop songs scroll cleanly!
    const avail = Math.max(620, (el.melodyRollScroll.clientWidth || 760) - 6);
    const tb = getTotalBeats();
    if (tb <= 16) return Math.max(46, Math.floor(avail / tb));
    return Math.max(36, Math.min(48, Math.floor(avail / 20)));
  }

  function getStyleLabel(style) {
    return { classical: '古典四部', pop: '现代流行', jazz: '爵士色彩', folk: '民族五声' }[style] || style;
  }

  function getTextureLabel(tex) {
    return { satb: 'SATB', block: '柱式和弦', arpeggio: '分解琶音', pop_piano: '流行钢琴', jazz_comp: '爵士伴奏' }[tex] || tex;
  }

  function parseKeyHint(hint) {
    if (!hint) return null;
    const m = String(hint).trim().match(/^([A-G][#b]?):?(maj|min|major|minor)?$/i);
    if (!m) return null;
    const map = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
    const root = map[m[1]];
    if (root === undefined) return null;
    const mode = (m[2] && m[2].toLowerCase().startsWith('min')) ? 'minor' : 'major';
    return { root, mode };
  }

  function getActiveAccompaniment() {
    if (state.harmonySource === 'original' && state.originalAccompanimentSlice.length > 0) {
      return state.originalAccompanimentSlice;
    }
    return state.result ? state.result.accompaniment : [];
  }

  function updateHarmonySourceUI() {
    const hasOrig = state.originalAccompanimentSlice && state.originalAccompanimentSlice.length > 0;
    if (!hasOrig && state.harmonySource === 'original') {
      state.harmonySource = 'generated';
    }
    el.harmonySourceSwitch.classList.toggle('hidden', !hasOrig);
    el.harmonySourceSwitch.querySelectorAll('.src-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.src === state.harmonySource);
    });
    if (state.harmonySource === 'original') {
      el.harmonyStyleBadge.textContent = '原版 MIDI 自带伴奏';
    } else {
      el.harmonyStyleBadge.textContent = `${getStyleLabel(state.style)} · ${getTextureLabel(state.texture)}`;
    }
  }

  // ---------------- Always-Visible Top Now Playing Banner ----------------
  function updateNowPlayingBanner() {
    const playing = audio.isPlaying;
    el.nowPlayingPill.classList.toggle('is-playing', playing);
    el.npStatusBadge.textContent = playing ? '正在播放' : (state.playheadBeat > 0.05 ? '已暂停' : '当前乐曲');
    el.npTrackTitle.textContent = state.currentTrackTitle || '未命名旋律';
    const keyShort = T.getKeyLabel(state.keyRoot, state.mode).replace(/\s*\(.*\)/, '');
    const modeTag = state.harmonySource === 'original' ? '原版伴奏' : getStyleLabel(state.style);
    el.npTrackMeta.textContent = `${state.currentTrackSource} · ${state.bars} 小节 · ${keyShort} · ${modeTag}`;
  }

  // ---------------- Harmonization Pipeline ----------------
  function runHarmonize(keepPlayhead = true, { hotSwapHarmony = false } = {}) {
    const totalBeats = getTotalBeats();
    state.melodyNotes = state.melodyNotes
      .filter(n => n.start < totalBeats - 0.01)
      .map(n => ({
        start: Math.max(0, Math.round(n.start * 16) / 16),
        duration: Math.max(0.25, Math.min(totalBeats - n.start, Math.round(n.duration * 16) / 16)),
        midi: Math.max(MEL_MIN, Math.min(MEL_MAX, Math.round(n.midi))),
        velocity: n.velocity || 96
      }))
      .sort((a, b) => a.start - b.start);

    const res = H.harmonize(state.melodyNotes, {
      keyRoot: state.keyRoot,
      mode: state.mode,
      autoKey: state.autoKey,
      style: state.style,
      harmonicRhythm: state.harmonicRhythm,
      complexity: state.complexity,
      texture: state.texture,
      beatsPerBar: state.beatsPerBar,
      bars: state.bars,
      lockedChords: state.lockedChords
    });

    state.result = res;
    if (state.autoKey) {
      state.keyRoot = res.keyRoot;
      state.mode = res.mode;
      el.keyRootSelect.value = String(state.keyRoot);
      el.keyModeSelect.value = state.mode;
    }

    el.melodyMetaTag.textContent = `${state.melodyNotes.length} 音符 · ${T.getKeyLabel(state.keyRoot, state.mode)}`;
    el.harmonyStyleBadge.textContent = `${getStyleLabel(state.style)} · ${getTextureLabel(state.texture)}`;

    const det = res.detectedKey;
    if (state.melodyNotes.length > 0 && det) {
      el.keyDetectBadge.textContent = `检测建议 · ${T.getKeyLabel(det.root, det.mode)} (${Math.round(det.confidence * 100)}%)`;
    } else {
      el.keyDetectBadge.textContent = '添加旋律或哼唱一段后自动检测调性';
    }

    // Sync Audio Engine WITHOUT stopping playback!
    audio.instrument = state.instrument;
    audio.setBpm(state.bpm);
    audio.setScore(state.melodyNotes, getActiveAccompaniment(), totalBeats, state.beatsPerBar, { hotSwapHarmony });

    updateHarmonySourceUI();
    updateNowPlayingBanner();
    renderChordTrack();
    renderAnalysisPanel();
    drawBothRolls();
    if (state.viewMode === 'notation') {
      renderBothStaffs(true);
    }
    if (!keepPlayhead && !audio.isPlaying) {
      state.playheadBeat = 0;
    }
  }

  // ---------------- Chord Bridge & Popover ----------------
  const FUNC_LABELS = { T: '主', S: '下属', D: '属' };

  function renderChordTrack() {
    const res = state.result;
    if (!res) return;
    el.chordTrack.innerHTML = '';

    const lockedCount = Object.keys(state.lockedChords).length;
    el.lockedCountBadge.textContent = `已锁定 ${lockedCount} 槽`;
    el.lockedCountBadge.classList.toggle('hidden', lockedCount === 0);
    el.btnUnlockAll.classList.toggle('hidden', lockedCount === 0);

    res.progression.forEach((seg, idx) => {
      const card = document.createElement('button');
      card.className = `chord-card func-${seg.chord.func}${seg.locked ? ' locked' : ''}`;
      card.dataset.segIndex = String(idx);

      card.innerHTML = `
        <div class="cc-top">
          <span class="cc-sym">${seg.chord.symbol}</span>
          ${seg.locked ? '<span class="cc-lock" title="已锁定">🔒</span>' : ''}
        </div>
        <div class="cc-bot">
          <span class="cc-roman">${seg.chord.roman}</span>
          <span class="cc-fn ${seg.chord.func}">${FUNC_LABELS[seg.chord.func] || seg.chord.func}</span>
        </div>
      `;

      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (seg.voicing && !audio.isPlaying) {
          audio.previewChord([seg.voicing.b, seg.voicing.t, seg.voicing.a, seg.voicing.s], 0.9);
        }
        openChordPopover(idx, card);
      });

      el.chordTrack.appendChild(card);
    });
  }

  function openChordPopover(segIdx, anchorEl) {
    const seg = state.result && state.result.progression[segIdx];
    if (!seg) return;
    state.activePopoverSeg = segIdx;

    const barNum = Math.floor(seg.start / state.beatsPerBar) + 1;
    const beatNum = (seg.start % state.beatsPerBar) + 1;
    el.popoverTitle.textContent = `第 ${barNum} 小节 · 第 ${beatNum} 拍`;
    el.popoverSub.textContent = `当前 ${seg.chord.symbol} (${seg.chord.roman}) — 点击即刻替换并重算声部`;
    el.btnPopoverUnlock.classList.toggle('hidden', !seg.locked);

    el.popoverList.innerHTML = '';
    seg.alternatives.forEach((alt) => {
      const btn = document.createElement('button');
      const isCurrent = alt.chord.id === seg.chord.id;
      btn.className = `alt-btn${isCurrent ? ' selected' : ''}`;
      const qInfo = T.CHORD_QUALITIES[alt.chord.quality];
      btn.innerHTML = `
        <span class="alt-left">
          <span class="alt-sym">${alt.chord.symbol}</span>
          <span class="alt-rom">${alt.chord.roman}</span>
        </span>
        <span class="alt-sc">${qInfo ? qInfo.label : ''} · ${alt.score > 0 ? '+' : ''}${alt.score}</span>
      `;
      btn.addEventListener('click', () => {
        state.harmonySource = 'generated';
        state.lockedChords[segIdx] = alt.chord.id;
        runHarmonize(true, { hotSwapHarmony: true });
        const updated = state.result.progression[segIdx];
        if (updated && updated.voicing && !audio.isPlaying) {
          audio.previewChord([updated.voicing.b, updated.voicing.t, updated.voicing.a, updated.voicing.s], 0.85);
        }
        closeChordPopover();
        showToast(`已切换为 ${alt.chord.symbol} (${alt.chord.roman})`);
      });
      el.popoverList.appendChild(btn);
    });

    el.chordPopover.classList.remove('hidden');
    const rect = anchorEl.getBoundingClientRect();
    const popW = 278;
    const popH = el.chordPopover.offsetHeight || 280;
    let left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) top = Math.max(12, rect.top - popH - 6);
    el.chordPopover.style.left = `${left}px`;
    el.chordPopover.style.top = `${top}px`;
  }

  function closeChordPopover() {
    el.chordPopover.classList.add('hidden');
    state.activePopoverSeg = null;
  }

  // ---------------- Analysis Panel ----------------
  function renderAnalysisPanel() {
    const a = state.result && state.result.analysis;
    if (!a) return;

    el.cadenceBadge.textContent = a.cadence;
    el.metricSmoothness.textContent = `${a.smoothness}%`;
    el.metricContrary.textContent = `${a.contraryRatio}%`;

    const parallels = a.parallel5ths + a.parallel8ves;
    el.metricParallels.textContent = `${parallels} 处`;
    el.metricParallels.className = `kpi-val ${parallels === 0 ? 'ok' : 'warn'}`;

    const tot = Math.max(1, a.funcCounts.T + a.funcCounts.S + a.funcCounts.D);
    const pT = Math.round((a.funcCounts.T / tot) * 100);
    const pS = Math.round((a.funcCounts.S / tot) * 100);
    const pD = Math.max(0, 100 - pT - pS);

    el.funcSummaryText.textContent = `T ${pT}% · S ${pS}% · D ${pD}%`;
    el.funcBarT.style.width = `${pT}%`;
    el.funcBarS.style.width = `${pS}%`;
    el.funcBarD.style.width = `${pD}%`;

    if (parallels === 0) {
      el.analysisNotes.className = 'diag-note ok';
      el.analysisNotes.textContent = `✓ ${a.keyLabel} · 无平行五八度；内声部平均移动 ${a.avgInnerStep} 半音，连接顺畅。`;
    } else if (state.style === 'folk') {
      el.analysisNotes.className = 'diag-note';
      el.analysisNotes.textContent = `五声国风包含 ${parallels} 处开放空五度色彩进行，属民族风格特征。`;
    } else {
      el.analysisNotes.className = 'diag-note';
      el.analysisNotes.innerHTML = a.issues.slice(0, 3).map(s => `⚠ ${s}`).join('<br/>');
    }
  }

  // ---------------- Dual Separated Piano Roll Renderers ----------------
  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function getCanvasTheme() {
    const isLight = document.body.classList.contains('theme-light');
    if (isLight) {
      return {
        keyBlackBg: '#d2eaf5',
        keyWhiteBg: '#f6fcff',
        keyBlackCap: '#1f495e',
        keySepOctave: 'rgba(18, 92, 128, 0.28)',
        keySep: 'rgba(18, 92, 128, 0.1)',
        keyTonicText: '#0a8230',
        keyCText: '#466c7e',
        rulerBg: 'rgba(226, 246, 255, 0.96)',
        rulerLine: 'rgba(85, 165, 205, 0.45)',
        rulerLabel: '#3b6478',
        tonicRow: 'rgba(32, 185, 82, 0.1)',
        scaleBlackRow: '#e3f4fb',
        scaleWhiteRow: '#eff9fd',
        offScaleRow: '#d9edf6',
        rowSepOctave: 'rgba(20, 96, 134, 0.22)',
        rowSep: 'rgba(20, 96, 134, 0.08)',
        barLine: 'rgba(18, 92, 128, 0.26)',
        beatLine: 'rgba(18, 92, 128, 0.12)',
        subLine: 'rgba(18, 92, 128, 0.05)',
        chordText: '#0b3042',
        fnS: '#0b8a42',
        fnD: '#b86200',
        fnT: '#0077b3',
        playhead: '#12a342',
        melHitTop: '#a5f3fc',
        melHitBot: '#0096d6',
        melTop: '#2cb3e8',
        melBot: '#0077b3',
        melStroke: 'rgba(0, 98, 150, 0.55)',
        melHitStroke: '#082838',
        melText: '#ffffff',
        voices: {
          alto:  { fill: 'rgba(109, 60, 199, 0.24)', stroke: '#6d3cc7', line: 'rgba(109, 60, 199, 0.52)', text: '#3b1578' },
          tenor: { fill: 'rgba(11, 138, 66, 0.22)', stroke: '#0b8a42', line: 'rgba(11, 138, 66, 0.52)', text: '#064e24' },
          bass:  { fill: 'rgba(184, 98, 0, 0.22)', stroke: '#b86200', line: 'rgba(184, 98, 0, 0.52)', text: '#6e3800' }
        },
        hitNoteText: '#ffffff',
        humMidline: 'rgba(20, 96, 134, 0.16)',
        humWave: 'rgba(0, 120, 180, 0.65)',
        humPitch: '#0a8a34'
      };
    }
    return {
      keyBlackBg: '#121818',
      keyWhiteBg: '#1c2424',
      keyBlackCap: '#090d0d',
      keySepOctave: 'rgba(130, 230, 175, 0.18)',
      keySep: 'rgba(255, 255, 255, 0.045)',
      keyTonicText: '#55ec70',
      keyCText: '#8db2a2',
      rulerBg: 'rgba(16, 22, 22, 0.96)',
      rulerLine: 'rgba(130, 230, 175, 0.18)',
      rulerLabel: '#7ea294',
      tonicRow: 'rgba(85, 236, 112, 0.075)',
      scaleBlackRow: '#0f1616',
      scaleWhiteRow: '#131b1b',
      offScaleRow: '#0a0f0f',
      rowSepOctave: 'rgba(130, 230, 175, 0.12)',
      rowSep: 'rgba(255, 255, 255, 0.03)',
      barLine: 'rgba(130, 230, 175, 0.16)',
      beatLine: 'rgba(255, 255, 255, 0.06)',
      subLine: 'rgba(255, 255, 255, 0.025)',
      chordText: '#eef8f2',
      fnS: '#6df59a',
      fnD: '#ffd080',
      fnT: '#7ee8ff',
      playhead: '#55ec70',
      melHitTop: '#e0faff',
      melHitBot: '#66d9ff',
      melTop: '#7ee8ff',
      melBot: '#2998c9',
      melStroke: 'rgba(205, 245, 255, 0.55)',
      melHitStroke: '#ffffff',
      melText: '#071a24',
      voices: {
        alto:  { fill: 'rgba(198, 168, 255, 0.34)', stroke: '#c6a8ff', line: 'rgba(198, 168, 255, 0.5)', text: '#f3ebff' },
        tenor: { fill: 'rgba(109, 245, 154, 0.3)', stroke: '#6df59a', line: 'rgba(109, 245, 154, 0.5)', text: '#dcfce7' },
        bass:  { fill: 'rgba(255, 208, 128, 0.32)', stroke: '#ffd080', line: 'rgba(255, 208, 128, 0.5)', text: '#fef3c7' }
      },
      hitNoteText: '#07140d',
      humMidline: 'rgba(130, 230, 175, 0.12)',
      humWave: 'rgba(126, 232, 255, 0.6)',
      humPitch: '#55ec70'
    };
  }

  function drawKeysStrip(canvas, scrollEl, minMidi, maxMidi, rowH, label) {
    const theme = getCanvasTheme();
    const dpr = window.devicePixelRatio || 1;
    const w = 52;
    const h = scrollEl.clientHeight || 224;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const scrollTop = scrollEl.scrollTop || 0;
    const useFlats = T.preferFlats(state.keyRoot, state.mode);

    ctx.save();
    ctx.translate(0, -scrollTop);
    for (let m = maxMidi; m >= minMidi; m--) {
      const y = RULER_H + (maxMidi - m) * rowH;
      if (y + rowH < scrollTop + RULER_H || y > scrollTop + h) continue;
      const pc = T.mod12(m);
      const isBlack = BLACK_PCS.has(pc);

      ctx.fillStyle = isBlack ? theme.keyBlackBg : theme.keyWhiteBg;
      ctx.fillRect(0, y, w, rowH);

      if (isBlack) {
        ctx.fillStyle = theme.keyBlackCap;
        ctx.fillRect(0, y + 1, w * 0.62, rowH - 2);
      }

      ctx.strokeStyle = pc === 0 ? theme.keySepOctave : theme.keySep;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y + rowH);
      ctx.lineTo(w, y + rowH);
      ctx.stroke();

      if (pc === 0 || pc === state.keyRoot) {
        ctx.fillStyle = pc === state.keyRoot ? theme.keyTonicText : theme.keyCText;
        ctx.font = '600 9px "SF Mono", Menlo, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(T.midiToName(m, useFlats), w - 5, y + rowH / 2 + 0.5);
      }
    }
    ctx.restore();

    ctx.fillStyle = theme.rulerBg;
    ctx.fillRect(0, 0, w, RULER_H);
    ctx.strokeStyle = theme.rulerLine;
    ctx.beginPath();
    ctx.moveTo(0, RULER_H);
    ctx.lineTo(w, RULER_H);
    ctx.stroke();
    ctx.fillStyle = theme.rulerLabel;
    ctx.font = '700 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, RULER_H / 2);
  }

  function drawGridBase(ctx, w, h, totalBeats, beatW, minMidi, maxMidi, rowH) {
    const theme = getCanvasTheme();
    const scaleSet = new Set(T.getScalePitchClasses(state.keyRoot, state.mode));

    for (let m = maxMidi; m >= minMidi; m--) {
      const y = RULER_H + (maxMidi - m) * rowH;
      const pc = T.mod12(m);
      const inScale = scaleSet.has(pc);
      const isTonic = pc === state.keyRoot;

      if (isTonic) ctx.fillStyle = theme.tonicRow;
      else if (inScale) ctx.fillStyle = BLACK_PCS.has(pc) ? theme.scaleBlackRow : theme.scaleWhiteRow;
      else ctx.fillStyle = theme.offScaleRow;

      ctx.fillRect(0, y, w, rowH);

      ctx.strokeStyle = pc === 0 ? theme.rowSepOctave : theme.rowSep;
      ctx.lineWidth = pc === 0 ? 0.9 : 0.6;
      ctx.beginPath();
      ctx.moveTo(0, y + rowH);
      ctx.lineTo(w, y + rowH);
      ctx.stroke();
    }

    const subStep = state.snap;
    for (let b = 0; b <= totalBeats + 0.001; b += subStep) {
      const x = Math.round(b * beatW) + 0.5;
      const isBar = Math.abs(b % state.beatsPerBar) < 0.001;
      const isBeat = Math.abs(b % 1) < 0.001;
      ctx.strokeStyle = isBar ? theme.barLine : (isBeat ? theme.beatLine : theme.subLine);
      ctx.lineWidth = isBar ? 1.1 : 0.7;
      ctx.beginPath();
      ctx.moveTo(x, RULER_H);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  }

  function drawStickyRulerAndPlayhead(ctx, scrollEl, w, h, beatW, showChords) {
    const theme = getCanvasTheme();
    const rulerY = scrollEl.scrollTop || 0;
    ctx.fillStyle = theme.rulerBg;
    ctx.fillRect(0, rulerY, w, RULER_H);
    ctx.strokeStyle = theme.rulerLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, rulerY + RULER_H);
    ctx.lineTo(w, rulerY + RULER_H);
    ctx.stroke();

    for (let bar = 0; bar < state.bars; bar++) {
      const bx = bar * state.beatsPerBar * beatW;
      ctx.fillStyle = theme.rulerLabel;
      ctx.font = '600 10px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`M${bar + 1}`, bx + 5, rulerY + RULER_H / 2);
    }

    if (showChords && state.result && state.result.progression) {
      for (const seg of state.result.progression) {
        const sx = seg.start * beatW;
        const sw = seg.duration * beatW;
        const fnColor = seg.chord.func === 'S' ? theme.fnS : (seg.chord.func === 'D' ? theme.fnD : theme.fnT);
        ctx.fillStyle = fnColor;
        ctx.fillRect(sx + 1, rulerY + RULER_H - 2, sw - 2, 2);
        ctx.fillStyle = theme.chordText;
        ctx.font = '600 10px sans-serif';
        const isBarStart = Math.abs(seg.start % state.beatsPerBar) < 0.01;
        ctx.fillText(seg.chord.symbol, sx + (isBarStart ? 26 : 6), rulerY + RULER_H / 2);
      }
    }

    const px = state.playheadBeat * beatW;
    ctx.strokeStyle = theme.playhead;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px, rulerY);
    ctx.lineTo(px, h);
    ctx.stroke();

    ctx.fillStyle = theme.playhead;
    ctx.beginPath();
    ctx.moveTo(px - 4.5, rulerY);
    ctx.lineTo(px + 4.5, rulerY);
    ctx.lineTo(px, rulerY + 7);
    ctx.closePath();
    ctx.fill();
  }

  function drawMelodyRoll() {
    const canvas = el.melodyRollCanvas;
    const dpr = window.devicePixelRatio || 1;
    const totalBeats = getTotalBeats();
    const beatW = getBeatWidth();
    const w = Math.max(620, Math.round(totalBeats * beatW));
    const h = RULER_H + MEL_ROWS * MEL_ROW_H;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    drawGridBase(ctx, w, h, totalBeats, beatW, MEL_MIN, MEL_MAX, MEL_ROW_H);

    const theme = getCanvasTheme();
    const useFlats = T.preferFlats(state.keyRoot, state.mode);

    for (const n of state.melodyNotes) {
      if (n.midi < MEL_MIN || n.midi > MEL_MAX) continue;
      const x = n.start * beatW + 1;
      const nw = Math.max(9, n.duration * beatW - 2);
      const y = RULER_H + (MEL_MAX - n.midi) * MEL_ROW_H + 1.5;
      const nh = MEL_ROW_H - 3;
      const isHit = audio.isPlaying && state.playheadBeat >= n.start && state.playheadBeat < n.start + n.duration;

      const grad = ctx.createLinearGradient(x, y, x, y + nh);
      if (isHit) {
        grad.addColorStop(0, theme.melHitTop);
        grad.addColorStop(1, theme.melHitBot);
      } else {
        grad.addColorStop(0, theme.melTop);
        grad.addColorStop(1, theme.melBot);
      }

      drawRoundRect(ctx, x, y, nw, nh, 3.5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = isHit ? theme.melHitStroke : theme.melStroke;
      ctx.lineWidth = isHit ? 1.4 : 0.8;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + nw - 3.5, y + 2.5, 1.8, nh - 5);

      if (nw >= 24) {
        ctx.fillStyle = theme.melText;
        ctx.font = '700 9px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(T.midiToName(n.midi, useFlats), x + 4, y + nh / 2 + 0.5);
      }
    }

    if (state.activeInputTab === 'keyboard' && state.stepRecord) {
      const cx = state.stepCursor * beatW;
      ctx.strokeStyle = 'rgba(229, 83, 101, 0.75)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, RULER_H);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    drawStickyRulerAndPlayhead(ctx, el.melodyRollScroll, w, h, beatW, false);
    drawKeysStrip(el.melodyKeysCanvas, el.melodyRollScroll, MEL_MIN, MEL_MAX, MEL_ROW_H, 'MEL');
  }

  function drawHarmonyRoll() {
    const canvas = el.harmonyRollCanvas;
    const dpr = window.devicePixelRatio || 1;
    const totalBeats = getTotalBeats();
    const beatW = getBeatWidth();
    const w = Math.max(620, Math.round(totalBeats * beatW));
    const h = RULER_H + HARM_ROWS * HARM_ROW_H;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    drawGridBase(ctx, w, h, totalBeats, beatW, HARM_MIN, HARM_MAX, HARM_ROW_H);

    const theme = getCanvasTheme();
    const useFlats = T.preferFlats(state.keyRoot, state.mode);
    const voiceStyles = theme.voices;

    if (state.harmonySource === 'generated' && state.showVoiceLines && state.result && state.result.progression && state.result.progression.length > 1) {
      const prog = state.result.progression;
      for (const [vk, styleKey] of [['a', 'alto'], ['t', 'tenor'], ['b', 'bass']]) {
        const vs = voiceStyles[styleKey];
        ctx.strokeStyle = vs.line;
        ctx.lineWidth = 1.3;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        let started = false;
        for (const seg of prog) {
          if (!seg.voicing) continue;
          const m = seg.voicing[vk];
          if (m < HARM_MIN || m > HARM_MAX) continue;
          const cx = (seg.start + seg.duration * 0.5) * beatW;
          const cy = RULER_H + (HARM_MAX - m) * HARM_ROW_H + HARM_ROW_H / 2;
          if (!started) { ctx.moveTo(cx, cy); started = true; }
          else ctx.lineTo(cx, cy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    const activeAcc = getActiveAccompaniment();
    if (activeAcc.length > 0) {
      for (const n of activeAcc) {
        if (n.midi < HARM_MIN || n.midi > HARM_MAX) continue;
        const x = n.start * beatW + 1;
        const nw = Math.max(7, n.duration * beatW - 2);
        const y = RULER_H + (HARM_MAX - n.midi) * HARM_ROW_H + 1;
        const nh = HARM_ROW_H - 2;
        const vs = voiceStyles[n.voice] || voiceStyles.alto;
        const isHit = audio.isPlaying && state.playheadBeat >= n.start && state.playheadBeat < n.start + n.duration;

        drawRoundRect(ctx, x, y, nw, nh, 3);
        ctx.fillStyle = isHit ? vs.stroke : vs.fill;
        ctx.fill();
        ctx.strokeStyle = vs.stroke;
        ctx.lineWidth = isHit ? 1.4 : 0.9;
        ctx.stroke();

        if (nw >= 24) {
          ctx.fillStyle = isHit ? theme.hitNoteText : vs.text;
          ctx.font = '600 8.5px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(T.midiToName(n.midi, useFlats), x + 3.5, y + nh / 2 + 0.5);
        }
      }
    }

    drawStickyRulerAndPlayhead(ctx, el.harmonyRollScroll, w, h, beatW, true);
    drawKeysStrip(el.harmonyKeysCanvas, el.harmonyRollScroll, HARM_MIN, HARM_MAX, HARM_ROW_H, 'ATB');
  }

  function drawBothRolls() {
    drawMelodyRoll();
    drawHarmonyRoll();
  }

  function centerBothRollScrolls(resetHorizontal = true) {
    if (resetHorizontal) {
      el.melodyRollScroll.scrollLeft = 0;
      el.harmonyRollScroll.scrollLeft = 0;
      el.chordTrack.scrollLeft = 0;
    }

    if (state.melodyNotes.length > 0) {
      const minM = Math.min(...state.melodyNotes.map(n => n.midi));
      const maxM = Math.max(...state.melodyNotes.map(n => n.midi));
      const topY = RULER_H + (MEL_MAX - maxM) * MEL_ROW_H;
      const midY = RULER_H + ((MEL_MAX - maxM) + (MEL_MAX - minM)) * 0.5 * MEL_ROW_H;
      const vh = el.melodyRollScroll.clientHeight || 224;
      el.melodyRollScroll.scrollTop = Math.max(0, Math.min(Math.round(midY - (vh + RULER_H) / 2), topY - RULER_H - 10));
    }

    const acc = getActiveAccompaniment();
    if (acc.length > 0) {
      const minH = Math.min(...acc.map(n => n.midi));
      const maxH = Math.max(...acc.map(n => n.midi));
      const topNoteY = RULER_H + (HARM_MAX - maxH) * HARM_ROW_H;
      const midY = RULER_H + ((HARM_MAX - maxH) + (HARM_MAX - minH)) * 0.5 * HARM_ROW_H;
      const vh = el.harmonyRollScroll.clientHeight || 248;
      const idealTop = Math.round(midY - (vh + RULER_H) / 2);
      el.harmonyRollScroll.scrollTop = Math.max(0, Math.min(idealTop, topNoteY - RULER_H - 12));
    }

    drawBothRolls();
  }

  // Horizontal scroll sync
  let syncingScroll = false;
  el.melodyRollScroll.addEventListener('scroll', () => {
    if (!syncingScroll) {
      syncingScroll = true;
      el.harmonyRollScroll.scrollLeft = el.melodyRollScroll.scrollLeft;
      syncingScroll = false;
    }
    drawMelodyRoll();
  });
  el.harmonyRollScroll.addEventListener('scroll', () => {
    if (!syncingScroll) {
      syncingScroll = true;
      el.melodyRollScroll.scrollLeft = el.harmonyRollScroll.scrollLeft;
      syncingScroll = false;
    }
    drawHarmonyRoll();
  });

  // ---------------- Melody Piano Roll Mouse Editing ----------------
  let dragOp = null;

  function melodyCoords(e) {
    const rect = el.melodyRollCanvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function melRowToMidi(y) {
    const row = Math.floor((y - RULER_H) / MEL_ROW_H);
    return Math.max(MEL_MIN, Math.min(MEL_MAX, MEL_MAX - row));
  }

  function findMelodyNoteAt(x, y) {
    const beatW = getBeatWidth();
    for (let i = state.melodyNotes.length - 1; i >= 0; i--) {
      const n = state.melodyNotes[i];
      const nx = n.start * beatW;
      const nw = Math.max(10, n.duration * beatW);
      const ny = RULER_H + (MEL_MAX - n.midi) * MEL_ROW_H;
      if (x >= nx - 2 && x <= nx + nw + 3 && y >= ny && y <= ny + MEL_ROW_H) {
        return { index: i, onRightEdge: x >= nx + nw - 8 };
      }
    }
    return null;
  }

  function seekToX(x) {
    const seekBeat = Math.max(0, Math.min(getTotalBeats(), x / getBeatWidth()));
    state.playheadBeat = seekBeat;
    audio.currentBeat = seekBeat;
    if (audio.isPlaying) audio.play(seekBeat);
    else {
      drawBothRolls();
      if (state.viewMode === 'notation') renderBothStaffs(true);
    }
    updateNowPlayingBanner();
  }

  el.melodyRollCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const { x, y } = melodyCoords(e);
    if (y < (el.melodyRollScroll.scrollTop || 0) + RULER_H) return;
    const hit = findMelodyNoteAt(x, y);
    if (hit) {
      pushUndo();
      state.melodyNotes.splice(hit.index, 1);
      runHarmonize(true, { hotSwapHarmony: true });
    }
  });

  el.melodyRollCanvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) return;
    const { x, y } = melodyCoords(e);
    const beatW = getBeatWidth();
    const scrollTop = el.melodyRollScroll.scrollTop || 0;

    if (y < scrollTop + RULER_H) { seekToX(x); return; }

    const hit = findMelodyNoteAt(x, y);
    if (hit && e.shiftKey) {
      pushUndo();
      state.melodyNotes.splice(hit.index, 1);
      runHarmonize(true, { hotSwapHarmony: true });
      return;
    }

    if (hit) {
      pushUndo();
      const note = state.melodyNotes[hit.index];
      if (!audio.isPlaying) audio.previewNote(note.midi, 0.25, 'melody');
      dragOp = { mode: hit.onRightEdge ? 'resize' : 'move', noteIdx: hit.index, offsetBeat: (x / beatW) - note.start, lastMidi: note.midi };
    } else {
      pushUndo();
      const snap = state.snap;
      const startBeat = Math.max(0, Math.floor((x / beatW) / snap) * snap);
      const midi = melRowToMidi(y);
      const defaultDur = Math.max(snap, Math.min(1, getTotalBeats() - startBeat));
      if (startBeat < getTotalBeats()) {
        state.melodyNotes = state.melodyNotes.filter(n => Math.abs(n.start - startBeat) > 0.05);
        state.melodyNotes.push({ start: startBeat, duration: defaultDur, midi, velocity: 96 });
        if (!audio.isPlaying) audio.previewNote(midi, 0.35, 'melody');
        dragOp = { mode: 'resize', noteIdx: state.melodyNotes.length - 1, offsetBeat: 0, lastMidi: midi };
        drawMelodyRoll();
      }
    }
  });

  el.harmonyRollCanvas.addEventListener('mousedown', (e) => {
    const rect = el.harmonyRollCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (y < (el.harmonyRollScroll.scrollTop || 0) + RULER_H) { seekToX(x); return; }
    const beatW = getBeatWidth();
    const acc = getActiveAccompaniment();
    for (const n of acc) {
      const nx = n.start * beatW;
      const nw = Math.max(8, n.duration * beatW);
      const ny = RULER_H + (HARM_MAX - n.midi) * HARM_ROW_H;
      if (x >= nx && x <= nx + nw && y >= ny && y <= ny + HARM_ROW_H) {
        audio.previewNote(n.midi, 0.45, n.voice || 'alto');
        break;
      }
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragOp) {
      if (e.target === el.melodyRollCanvas) {
        const { x, y } = melodyCoords(e);
        if (y < (el.melodyRollScroll.scrollTop || 0) + RULER_H) el.melodyRollCanvas.style.cursor = 'pointer';
        else {
          const hit = findMelodyNoteAt(x, y);
          el.melodyRollCanvas.style.cursor = hit ? (hit.onRightEdge ? 'ew-resize' : 'grab') : 'crosshair';
        }
      }
      return;
    }

    const { x, y } = melodyCoords(e);
    const beatW = getBeatWidth();
    const snap = state.snap;
    const totalBeats = getTotalBeats();
    const note = state.melodyNotes[dragOp.noteIdx];
    if (!note) return;

    if (dragOp.mode === 'resize') {
      const endBeat = Math.max(note.start + snap, Math.min(totalBeats, Math.round((x / beatW) / snap) * snap));
      note.duration = Math.max(snap, endBeat - note.start);
    } else if (dragOp.mode === 'move') {
      const newStart = Math.max(0, Math.min(totalBeats - note.duration, Math.round(((x / beatW) - dragOp.offsetBeat) / snap) * snap));
      const newMidi = melRowToMidi(y);
      note.start = newStart;
      if (newMidi !== dragOp.lastMidi) {
        note.midi = newMidi;
        dragOp.lastMidi = newMidi;
        if (!audio.isPlaying) audio.previewNote(newMidi, 0.22, 'melody');
      }
    }
    drawMelodyRoll();
  });

  window.addEventListener('mouseup', () => {
    if (!dragOp) return;
    dragOp = null;
    runHarmonize(true, { hotSwapHarmony: true });
  });

  el.melodyKeysCanvas.addEventListener('mousedown', (e) => {
    const rect = el.melodyKeysCanvas.getBoundingClientRect();
    const y = e.clientY - rect.top + (el.melodyRollScroll.scrollTop || 0);
    if (y < RULER_H) return;
    audio.previewNote(melRowToMidi(y), 0.45, 'melody');
  });

  el.harmonyKeysCanvas.addEventListener('mousedown', (e) => {
    const rect = el.harmonyKeysCanvas.getBoundingClientRect();
    const y = e.clientY - rect.top + (el.harmonyRollScroll.scrollTop || 0);
    if (y < RULER_H) return;
    const row = Math.floor((y - RULER_H) / HARM_ROW_H);
    const midi = Math.max(HARM_MIN, Math.min(HARM_MAX, HARM_MAX - row));
    audio.previewNote(midi, 0.45, midi < 50 ? 'bass' : 'alto');
  });

  // ---------------- Separated Upper & Lower Staff Views ----------------
  let lastNotationTs = 0;
  function renderBothStaffs(force = true) {
    if (!force && performance.now() - lastNotationTs < 100) return;
    lastNotationTs = performance.now();
    const res = state.result;
    if (!res) return;
    const payload = {
      melodyNotes: state.melodyNotes,
      accompanimentNotes: getActiveAccompaniment(),
      progression: res.progression,
      keyRoot: state.keyRoot,
      mode: state.mode,
      bars: state.bars,
      beatsPerBar: state.beatsPerBar,
      playheadBeat: audio.isPlaying ? state.playheadBeat : -1
    };
    Staff.renderMelodyStaff(el.melodyStaffContainer, payload);
    Staff.renderHarmonyStaff(el.harmonyStaffContainer, payload);
  }

  // ---------------- Virtual Piano & Computer Keyboard ----------------
  const VP_START = 48;
  const VP_END = 76;
  const vpKeyEls = new Map();

  function buildVirtualPiano() {
    el.virtualPiano.innerHTML = '';
    vpKeyEls.clear();
    const whites = [];
    for (let m = VP_START; m <= VP_END; m++) {
      if (!BLACK_PCS.has(T.mod12(m))) whites.push(m);
    }
    whites.forEach((m) => {
      const key = document.createElement('div');
      key.className = 'vp-white';
      if (T.mod12(m) === 0) key.textContent = T.midiToName(m, false);
      key.addEventListener('mousedown', () => handlePianoKeyPress(m));
      el.virtualPiano.appendChild(key);
      vpKeyEls.set(m, key);
    });
    for (let m = VP_START; m <= VP_END; m++) {
      if (!BLACK_PCS.has(T.mod12(m))) continue;
      const idx = whites.indexOf(m - 1);
      if (idx < 0) continue;
      const bkey = document.createElement('div');
      bkey.className = 'vp-black';
      bkey.style.left = `calc(${((idx + 1) / whites.length) * 100}% - 8px)`;
      bkey.addEventListener('mousedown', (e) => { e.stopPropagation(); handlePianoKeyPress(m); });
      el.virtualPiano.appendChild(bkey);
      vpKeyEls.set(m, bkey);
    }
  }

  function handlePianoKeyPress(midi) {
    audio.previewNote(midi, 0.45, 'melody');
    const node = vpKeyEls.get(midi);
    if (node) {
      node.classList.add('active-melody');
      setTimeout(() => node.classList.remove('active-melody'), 240);
    }
    if (state.activeInputTab === 'keyboard' && state.stepRecord) {
      pushUndo();
      state.loadedFullSong = null;
      state.currentTrackId = null;
      state.currentTrackTitle = '虚拟琴键步进录入';
      state.currentTrackSource = '自定义旋律';
      const totalBeats = getTotalBeats();
      if (state.stepCursor >= totalBeats - 0.01) state.stepCursor = 0;
      const dur = Math.min(state.stepDuration, totalBeats - state.stepCursor);
      state.melodyNotes = state.melodyNotes.filter(n => Math.abs(n.start - state.stepCursor) > 0.05);
      state.melodyNotes.push({ start: state.stepCursor, duration: dur, midi, velocity: 96 });
      state.stepCursor = Math.round((state.stepCursor + dur) * 100) / 100;
      if (state.stepCursor >= totalBeats) state.stepCursor = 0;
      runHarmonize(true, { hotSwapHarmony: true });
    }
  }

  function updateVirtualPianoHighlights(beat) {
    if (state.activeInputTab !== 'keyboard') return;
    vpKeyEls.forEach((node) => node.classList.remove('active-melody', 'active-alto', 'active-tenor', 'active-bass'));
    if (!audio.isPlaying || !state.result) return;
    for (const n of getActiveAccompaniment()) {
      if (beat >= n.start && beat < n.start + n.duration) {
        const node = vpKeyEls.get(n.midi);
        if (node) node.classList.add(`active-${n.voice || 'alto'}`);
      }
    }
    for (const n of state.melodyNotes) {
      if (beat >= n.start && beat < n.start + n.duration) {
        const node = vpKeyEls.get(n.midi);
        if (node) node.classList.add('active-melody');
      }
    }
  }

  const KEY_TO_MIDI = {
    z: 60, s: 61, x: 62, d: 63, c: 64, v: 65, g: 66, b: 67, h: 68, n: 69, j: 70, m: 71,
    q: 72, '2': 73, w: 74, '3': 75, e: 76, r: 77, '5': 78, t: 79, '6': 80, y: 81, '7': 82, u: 83, i: 84
  };

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoLastEdit(); return; }
    if (e.repeat) return;
    const midi = KEY_TO_MIDI[e.key.toLowerCase()];
    if (midi !== undefined) { e.preventDefault(); handlePianoKeyPress(midi); }
  });

  // ---------------- Human Humming-to-MIDI Monitor & Actions ----------------
  function drawHumMonitor(waveform, pitchTrail) {
    const canvas = el.humMonitorCanvas;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 44;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const theme = getCanvasTheme();
    ctx.strokeStyle = theme.humMidline;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (waveform && waveform.length > 0) {
      ctx.strokeStyle = theme.humWave;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const step = Math.max(1, Math.floor(waveform.length / w));
      for (let x = 0; x < w; x++) {
        const s = waveform[Math.min(waveform.length - 1, x * step)] || 0;
        const y = h / 2 - s * h * 1.4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    if (pitchTrail && pitchTrail.length > 1) {
      ctx.strokeStyle = theme.humPitch;
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      const len = pitchTrail.length;
      for (let i = 0; i < len; i++) {
        const m = pitchTrail[i];
        if (!m || m <= 0) { started = false; continue; }
        const x = (i / Math.max(1, len - 1)) * w;
        const norm = Math.max(0, Math.min(1, (m - 45) / 34));
        const y = h - 4 - norm * (h - 8);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function transcribeAndApplyHum(samples, sampleRate, sourceLabel) {
    const out = Hum.transcribeSamples(samples, sampleRate, {
      bpm: state.bpm,
      beatsPerBar: state.beatsPerBar,
      maxBars: 16,
      quantizeGrid: parseFloat(el.humGridSelect.value) || 0.5,
      autoOctaveCenter: el.humOctaveCenter.checked,
      scaleSnap: el.humScaleSnap.checked,
      trimLeadingSilence: true
    });

    const contour = out.frames.map(f => (f.voiced && f.calMidi > 0 ? f.calMidi : 0));
    drawHumMonitor(samples, contour);

    if (out.notes.length === 0) {
      el.humStatusText.textContent = '未检测到清晰的人声哼唱音高，请靠近麦克风用「嗯 / 啦」清晰哼唱，或检查音频音量。';
      showToast('未识别到有效哼唱音符');
      return;
    }

    pushUndo();
    audio.stop(true);
    state.loadedFullSong = null;
    state.originalAccompanimentSlice = [];
    state.harmonySource = 'generated';
    state.currentTrackId = null;
    state.currentTrackTitle = sourceLabel;
    state.currentTrackSource = '人声哼唱转 MIDI';
    state.melodyNotes = out.notes;
    state.bars = out.recommendedBars <= 4 ? 4 : (out.recommendedBars <= 8 ? 8 : 16);
    state.autoKey = true;
    state.lockedChords = {};
    syncControlsFromState();
    runHarmonize(false);
    centerBothRollScrolls(true);
    refreshLibrarySelectionHighlight();

    const tuneSign = out.tuningOffsetCents >= 0 ? '+' : '';
    const octMsg = out.octaveShift !== 0 ? ` · 八度校正 ${out.octaveShift > 0 ? '+' : ''}${out.octaveShift / 12}` : '';
    const keyName = T.getKeyLabel(state.keyRoot, state.mode);
    el.humStatusText.textContent =
      `✓ ${sourceLabel}转换完成：提取 ${out.notes.length} 音符 · 音准校准 ${tuneSign}${out.tuningOffsetCents}¢${octMsg} · 调性 ${keyName}`;
    el.btnHumPlayRaw.classList.remove('hidden');
    el.btnHumRetranscribe.classList.remove('hidden');
    showToast(`哼唱转 MIDI 成功：已生成 ${out.notes.length} 个音符并配和声`);
  }

  humRecorder.onTelemetry = (tel) => {
    el.humPitchNote.textContent = tel.noteName;
    el.humPitchCents.textContent = tel.midi > 0 ? `${tel.cents >= 0 ? '+' : ''}${tel.cents} ¢` : '—';
    el.humStatusText.textContent = `正在录音 (${tel.elapsedSec.toFixed(1)}s) · 请持续清晰哼唱，结束后再次点击红色按钮转 MIDI`;
    state.humPitchTrail.push(tel.midi > 0 ? tel.midi : 0);
    if (state.humPitchTrail.length > 90) state.humPitchTrail.shift();
    drawHumMonitor(tel.waveform, state.humPitchTrail);
  };

  async function toggleHumRecord() {
    if (humRecorder.isRecording) {
      el.btnHumRecord.classList.remove('recording');
      el.btnHumRecordLabel.textContent = '开始麦克风哼唱';
      const rec = humRecorder.stop();
      state.lastHumAudio = rec;
      el.humPitchNote.textContent = '分析中';
      el.humPitchCents.textContent = '';
      transcribeAndApplyHum(rec.samples, rec.sampleRate, '麦克风哼唱录音');
    } else {
      audio.stop(false);
      state.humPitchTrail = [];
      try {
        await humRecorder.start({
          bpm: state.bpm,
          beatsPerBar: state.beatsPerBar,
          useMetronome: el.humMetronome.checked
        });
        el.btnHumRecord.classList.add('recording');
        el.btnHumRecordLabel.textContent = '停止并转为 MIDI';
        el.humStatusText.textContent = '麦克风已开启，请跟着节拍用「嗯 / 啦」清晰哼出旋律...';
      } catch (err) {
        el.humStatusText.textContent = `无法开启麦克风：${err.message || err}`;
        showToast('麦克风权限受限，可直接点击右侧「上传哼唱音频」');
      }
    }
  }

  // ---------------- Playback UI Sync + Smooth Auto-Follow Scroll ----------------
  function togglePlay() {
    if (audio.isPlaying) audio.pause();
    else audio.play();
  }

  audio.onPlayStateChange = (playing) => {
    el.btnPlay.classList.toggle('playing', playing);
    el.btnPlay.querySelector('.icon-play').textContent = playing ? '⏸' : '▶';
    el.btnPlayLabel.textContent = playing ? '暂停' : '播放';
    updateNowPlayingBanner();
    if (playing && window.parent && window.parent !== window) {
      try { window.parent.postMessage({ type: 'harmonia-playing' }, '*'); } catch (e) {}
    }
    if (!playing) {
      updateVirtualPianoHighlights(-1);
      document.querySelectorAll('.chord-card.active-play').forEach(c => c.classList.remove('active-play'));
      drawBothRolls();
      if (state.viewMode === 'notation') renderBothStaffs(true);
    }
  };

  let lastActiveChordIdx = -1;
  audio.onPlayheadUpdate = (beat) => {
    state.playheadBeat = beat;
    drawBothRolls();
    updateVirtualPianoHighlights(beat);

    // Smooth auto-follow horizontal scroll when song is longer than viewport
    const beatW = getBeatWidth();
    const px = beat * beatW;
    const viewW = el.melodyRollScroll.clientWidth || 760;
    const curLeft = el.melodyRollScroll.scrollLeft;
    if (px > curLeft + viewW * 0.78 || px < curLeft + 20) {
      const targetLeft = Math.max(0, px - viewW * 0.25);
      syncingScroll = true;
      el.melodyRollScroll.scrollLeft = targetLeft;
      el.harmonyRollScroll.scrollLeft = targetLeft;
      syncingScroll = false;
    }

    if (state.result && state.result.progression) {
      const cards = el.chordTrack.querySelectorAll('.chord-card');
      let activeIdx = -1;
      state.result.progression.forEach((seg, idx) => {
        const isAct = beat >= seg.start && beat < seg.end;
        if (isAct) activeIdx = idx;
        if (cards[idx]) cards[idx].classList.toggle('active-play', isAct);
      });
      if (activeIdx >= 0 && activeIdx !== lastActiveChordIdx && cards[activeIdx]) {
        lastActiveChordIdx = activeIdx;
        const c = cards[activeIdx];
        const cLeft = c.offsetLeft;
        const ctW = el.chordTrack.clientWidth;
        if (cLeft + c.offsetWidth > el.chordTrack.scrollLeft + ctW - 20 || cLeft < el.chordTrack.scrollLeft) {
          el.chordTrack.scrollTo({ left: Math.max(0, cLeft - ctW * 0.25), behavior: 'smooth' });
        }
      }
    }

    if (state.viewMode === 'notation') {
      renderBothStaffs(false);
    }
  };

  // ---------------- 30-Song Chinese Pop MIDI Library Loader ----------------
  function buildLibraryUI(filterText = '') {
    const q = filterText.trim().toLowerCase();
    const filteredPop = POP_LIB.filter(s => !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q));

    // 1. Populate Dropdown (<optgroup> for Chinese Pop + Classics)
    el.presetSelect.innerHTML = '';

    const grpPop = document.createElement('optgroup');
    grpPop.label = `华语流行 MIDI 曲库 (${filteredPop.length} 首 · midi/ 文件夹)`;
    filteredPop.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.artist} - ${s.title}${s.keyHint ? ` (${s.keyHint.replace(':maj', '').replace(':min', 'm')})` : ''}`;
      grpPop.appendChild(opt);
    });
    el.presetSelect.appendChild(grpPop);

    const filteredClassics = T.PRESETS.filter(p => !q || p.name.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q));
    if (filteredClassics.length > 0) {
      const grpCl = document.createElement('optgroup');
      grpCl.label = '经典和声练习曲';
      filteredClassics.forEach(p => {
        const opt = document.createElement('option');
        opt.value = `classic:${p.id}`;
        opt.textContent = `${p.name} — ${p.tag}`;
        grpCl.appendChild(opt);
      });
      el.presetSelect.appendChild(grpCl);
    }

    if (state.currentTrackId) {
      el.presetSelect.value = state.currentTrackId;
    }

    // 2. Populate Quick Chips Bar (all matching Chinese Pop songs)
    el.libraryQuickChips.innerHTML = '';
    filteredPop.forEach(s => {
      const btn = document.createElement('button');
      btn.className = `song-chip${state.currentTrackId === s.id ? ' active' : ''}`;
      btn.dataset.songId = s.id;
      btn.innerHTML = `<span>${s.title}</span><span class="song-chip-artist">${s.artist}</span>`;
      btn.addEventListener('click', () => loadChinesePopSong(s.id, state.activeSection));
      el.libraryQuickChips.appendChild(btn);
    });
  }

  function refreshLibrarySelectionHighlight() {
    el.libraryQuickChips.querySelectorAll('.song-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.songId === state.currentTrackId);
    });
    if (state.currentTrackId) {
      el.presetSelect.value = state.currentTrackId;
    }
    el.sectionPills.querySelectorAll('.sec-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sec === state.activeSection);
    });
    // Only show section switcher when a full-length song is loaded
    el.sectionPills.classList.toggle('hidden', !state.loadedFullSong);
  }

  function applyFullSongSection(sectionMode, customBars = null) {
    if (!state.loadedFullSong) return;
    const { item, parsed } = state.loadedFullSong;
    state.activeSection = sectionMode;

    let startBar = 0;
    let numBars = customBars || 16;
    let secLabel = '副歌高潮';

    if (sectionMode === 'chorus') {
      startBar = parsed.chorusBar || 0;
      numBars = customBars || Math.min(16, Math.max(8, parsed.bars - startBar));
      secLabel = '副歌高潮';
    } else if (sectionMode === 'verse') {
      startBar = 0;
      numBars = customBars || Math.min(16, parsed.bars);
      secLabel = '主歌片段';
    } else {
      startBar = 0;
      numBars = Math.min(64, parsed.bars);
      secLabel = `完整全曲 (${numBars}小节)`;
    }

    // Snap bars to dropdown options when possible or keep exact
    const sliced = MidiIO.sliceNotesByBars(parsed.notes, startBar, numBars, parsed.beatsPerBar);
    state.originalAccompanimentSlice = parsed.hasOriginalHarmony
      ? MidiIO.sliceNotesByBars(parsed.originalAccompaniment, startBar, numBars, parsed.beatsPerBar)
      : [];
    state.harmonySource = 'generated';
    state.bars = numBars;
    state.beatsPerBar = parsed.beatsPerBar;
    state.melodyNotes = sliced;
    state.currentTrackSource = secLabel;
    state.lockedChords = {};

    // Ensure barsSelect has an option matching numBars if full song is e.g. 52 bars
    ensureBarsOption(numBars);

    // Key: use autoKey on chorus (handles real pop final-chorus modulations!), or keyHint on verse
    const hintKey = parseKeyHint(item.keyHint);
    if (hintKey && sectionMode === 'verse') {
      state.autoKey = false;
      state.keyRoot = hintKey.root;
      state.mode = hintKey.mode;
    } else {
      state.autoKey = true;
    }

    syncControlsFromState();
    runHarmonize(false, { hotSwapHarmony: true });
    centerBothRollScrolls(true);
    refreshLibrarySelectionHighlight();
  }

  function ensureBarsOption(numBars) {
    const val = String(numBars);
    const exists = Array.from(el.barsSelect.options).some(o => o.value === val);
    // Remove previous dynamic custom option if any
    Array.from(el.barsSelect.options).forEach(o => { if (o.dataset.dynamic === '1') o.remove(); });
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = `${numBars} 小节`;
      opt.dataset.dynamic = '1';
      el.barsSelect.appendChild(opt);
    }
    el.barsSelect.value = val;
  }

  async function loadChinesePopSong(songId, section = 'chorus') {
    const item = POP_LIB.find(s => s.id === songId);
    if (!item) return;

    audio.stop(true);
    let arrayBuffer = null;

    // Prefer fetching the real /midi/*.mid file over HTTP, with instant offline fallback to base64 bundle under file://
    if (window.location.protocol.startsWith('http')) {
      try {
        const resp = await fetch(encodeURI(item.path));
        if (resp.ok) arrayBuffer = await resp.arrayBuffer();
      } catch (_) {}
    }
    if (!arrayBuffer && item.b64) {
      arrayBuffer = MidiIO.base64ToArrayBuffer(item.b64);
    }
    if (!arrayBuffer) {
      showToast(`无法读取 MIDI 文件：${item.file}`);
      return;
    }

    const parsed = MidiIO.parseMidiFile(arrayBuffer, { beatsPerBarHint: item.beatsPerBar });
    state.loadedFullSong = { item, parsed };
    state.currentTrackId = item.id;
    state.currentTrackTitle = `${item.artist} · ${item.title}`;
    state.bpm = parsed.bpm;
    state.style = item.recommendedStyle || 'pop';
    state.texture = state.style === 'classical' ? 'satb' : (state.style === 'jazz' ? 'jazz_comp' : (state.style === 'folk' ? 'arpeggio' : 'pop_piano'));
    state.undoStack = [];
    state.stepCursor = 0;

    applyFullSongSection(section, section === 'full' ? null : 16);
    showToast(`已加载 ${item.artist}《${item.title}》（${parsed.bpm} BPM · ${item.file}）`);
  }

  function loadClassicPreset(presetId) {
    const p = T.PRESETS.find(item => item.id === presetId) || T.PRESETS[0];
    audio.stop(true);
    state.loadedFullSong = null;
    state.originalAccompanimentSlice = [];
    state.harmonySource = 'generated';
    state.currentTrackId = `classic:${p.id}`;
    state.currentTrackTitle = p.name;
    state.currentTrackSource = p.tag;
    state.keyRoot = p.keyRoot;
    state.mode = p.mode;
    state.autoKey = false;
    state.bpm = p.bpm;
    state.beatsPerBar = p.timeSig[0];
    state.bars = p.bars;
    state.style = p.recommendedStyle || 'classical';
    state.texture = p.recommendedTexture || 'satb';
    state.lockedChords = {};
    state.undoStack = [];
    state.stepCursor = 0;
    state.melodyNotes = cloneNotes(p.notes);

    ensureBarsOption(state.bars);
    syncControlsFromState();
    if (p.jianpu) el.melodyTextInput.value = p.jianpu;
    runHarmonize(false);
    centerBothRollScrolls(true);
    refreshLibrarySelectionHighlight();
  }

  function syncControlsFromState() {
    el.bpmRange.value = String(state.bpm);
    el.bpmValue.textContent = String(state.bpm);
    el.timeSigSelect.value = String(state.beatsPerBar);
    ensureBarsOption(state.bars);
    el.keyRootSelect.value = String(state.keyRoot);
    el.keyModeSelect.value = state.mode;
    el.autoKeyToggle.checked = state.autoKey;
    el.rhythmSelect.value = state.harmonicRhythm;
    el.complexitySelect.value = state.complexity;
    el.textureSelect.value = state.texture;
    el.instrumentSelect.value = state.instrument;

    el.styleGrid.querySelectorAll('.style-card').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.style === state.style);
    });
  }

  function undoLastEdit() {
    if (state.undoStack.length === 0) { showToast('没有可撤销的操作'); return; }
    state.melodyNotes = state.undoStack.pop();
    runHarmonize(true, { hotSwapHarmony: true });
    showToast('已撤销上一步编辑');
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function applyTextMelody() {
    const raw = el.melodyTextInput.value.trim();
    if (!raw) { showToast('请先输入简谱或音名序列'); return; }
    const parsed = T.parseMelodyText(raw, state.keyRoot, state.mode);
    if (parsed.length === 0) { showToast('未识别到有效音符，请检查输入格式'); return; }
    pushUndo();
    state.loadedFullSong = null;
    state.originalAccompanimentSlice = [];
    state.harmonySource = 'generated';
    state.currentTrackId = null;
    state.currentTrackTitle = '简谱 / 音名输入旋律';
    state.currentTrackSource = '文本输入';
    const lastEnd = parsed.reduce((m, n) => Math.max(m, n.start + n.duration), 4);
    const needed = Math.max(4, Math.min(32, Math.ceil(lastEnd / state.beatsPerBar)));
    state.bars = needed <= 4 ? 4 : (needed <= 8 ? 8 : (needed <= 16 ? 16 : 32));
    state.melodyNotes = parsed;
    state.lockedChords = {};
    syncControlsFromState();
    runHarmonize(false, { hotSwapHarmony: true });
    centerBothRollScrolls(true);
    refreshLibrarySelectionHighlight();
    showToast(`已解析 ${parsed.length} 个旋律音符并配和声`);
  }

  // ---------------- Event Wiring ----------------
  function bindEvents() {
    // Transport
    el.btnPlay.addEventListener('click', togglePlay);
    el.btnStop.addEventListener('click', () => audio.stop(true));
    el.btnLoop.addEventListener('click', () => {
      audio.loop = !audio.loop;
      el.btnLoop.classList.toggle('active', audio.loop);
    });

    el.bpmRange.addEventListener('input', () => {
      state.bpm = parseInt(el.bpmRange.value, 10);
      el.bpmValue.textContent = String(state.bpm);
      audio.setBpm(state.bpm);
    });

    el.timeSigSelect.addEventListener('change', () => {
      state.beatsPerBar = parseInt(el.timeSigSelect.value, 10);
      state.lockedChords = {};
      runHarmonize(true, { hotSwapHarmony: true });
    });

    el.barsSelect.addEventListener('change', () => {
      const nBars = parseInt(el.barsSelect.value, 10);
      if (state.loadedFullSong) {
        applyFullSongSection(state.activeSection, nBars);
      } else {
        state.bars = nBars;
        state.lockedChords = {};
        runHarmonize(true, { hotSwapHarmony: true });
      }
    });

    // Dedicated Input Hub tabs
    document.querySelectorAll('.in-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.input;
        state.activeInputTab = key;
        document.querySelectorAll('.in-tab').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.input-panel').forEach(p => p.classList.toggle('hidden', p.id !== `panel-${key}`));
        if (key === 'hum') {
          drawHumMonitor(state.lastHumAudio ? state.lastHumAudio.samples : null, state.humPitchTrail);
        }
        drawMelodyRoll();
      });
    });

    // View mode switch
    document.querySelectorAll('.vs-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.vs-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.viewMode = btn.dataset.view;
        const isStaff = state.viewMode === 'notation';
        el.melodyRollWrap.classList.toggle('hidden', isStaff);
        el.harmonyRollWrap.classList.toggle('hidden', isStaff);
        el.melodyStaffWrap.classList.toggle('hidden', !isStaff);
        el.harmonyStaffWrap.classList.toggle('hidden', !isStaff);
        if (isStaff) renderBothStaffs(true);
        else drawBothRolls();
      });
    });

    // Chinese Pop Library search, select & section switch
    el.librarySearchInput.addEventListener('input', () => {
      buildLibraryUI(el.librarySearchInput.value);
    });

    el.presetSelect.addEventListener('change', () => {
      const val = el.presetSelect.value;
      if (val.startsWith('classic:')) loadClassicPreset(val.slice(8));
      else loadChinesePopSong(val, state.activeSection);
    });

    el.sectionPills.querySelectorAll('.sec-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        applyFullSongSection(btn.dataset.sec);
      });
    });

    el.btnRandomMelody.addEventListener('click', () => {
      pushUndo();
      state.loadedFullSong = null;
      state.originalAccompanimentSlice = [];
      state.harmonySource = 'generated';
      state.currentTrackId = null;
      state.currentTrackTitle = `随机生成旋律 (${T.getKeyLabel(state.keyRoot, state.mode).replace(/\s*\(.*\)/, '')})`;
      state.currentTrackSource = '算法生成';
      state.bars = Math.min(8, state.bars);
      state.lockedChords = {};
      state.melodyNotes = T.generateRandomMelody(state.keyRoot, state.mode, state.bars, state.beatsPerBar, state.style);
      syncControlsFromState();
      runHarmonize(true, { hotSwapHarmony: true });
      centerBothRollScrolls(true);
      refreshLibrarySelectionHighlight();
      showToast(`已生成 ${state.bars} 小节旋律并完成配和声`);
    });

    // Humming Studio
    el.btnHumRecord.addEventListener('click', toggleHumRecord);
    el.btnHumUpload.addEventListener('click', () => el.humFileInput.click());
    el.humFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      el.humStatusText.textContent = `正在解码并分析音频「${file.name}」...`;
      try {
        const buf = await file.arrayBuffer();
        const decoded = await Hum.decodeAudioFile(buf);
        state.lastHumAudio = decoded;
        transcribeAndApplyHum(decoded.samples, decoded.sampleRate, `音频 · ${file.name}`);
      } catch (err) {
        el.humStatusText.textContent = `音频解析失败：${err.message || err}`;
        showToast('音频解码失败，请确认文件格式');
      } finally {
        el.humFileInput.value = '';
      }
    });
    el.btnHumPlayRaw.addEventListener('click', () => {
      if (state.lastHumAudio) audio.playRawBuffer(state.lastHumAudio.samples, state.lastHumAudio.sampleRate);
    });
    el.btnHumRetranscribe.addEventListener('click', () => {
      if (state.lastHumAudio) transcribeAndApplyHum(state.lastHumAudio.samples, state.lastHumAudio.sampleRate, state.currentTrackTitle);
    });

    // Jianpu input
    el.btnApplyTextMelody.addEventListener('click', applyTextMelody);
    el.melodyTextInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyTextMelody(); });

    // Local MIDI Import
    el.btnImportMidi.addEventListener('click', () => el.midiFileInput.click());
    el.midiFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const parsed = MidiIO.parseMidiFile(buf);
        pushUndo();
        audio.stop(true);
        const cleanTitle = file.name.replace(/\.(mid|midi)$/i, '');
        state.loadedFullSong = { item: { title: cleanTitle, artist: '本地 MIDI', keyHint: '' }, parsed };
        state.currentTrackId = null;
        state.currentTrackTitle = cleanTitle;
        state.bpm = parsed.bpm;
        state.style = 'pop';
        state.texture = 'pop_piano';
        applyFullSongSection(parsed.bars >= 16 ? 'chorus' : 'verse', Math.min(16, parsed.bars));
        showToast(`已导入本地 MIDI「${file.name}」（提取 ${parsed.notes.length} 音符）`);
      } catch (err) {
        showToast(`MIDI 导入失败：${err.message || err}`);
      } finally {
        el.midiFileInput.value = '';
      }
    });

    // Virtual Keyboard Step Controls
    el.stepRecordToggle.addEventListener('change', () => { state.stepRecord = el.stepRecordToggle.checked; drawMelodyRoll(); });
    el.stepDurSelect.addEventListener('change', () => { state.stepDuration = parseFloat(el.stepDurSelect.value); });
    el.btnResetCursor.addEventListener('click', () => { state.stepCursor = 0; drawMelodyRoll(); showToast('录入游标已归零'); });

    // Deck Tools
    el.snapSelect.addEventListener('change', () => { state.snap = parseFloat(el.snapSelect.value); drawBothRolls(); });
    el.btnUndo.addEventListener('click', undoLastEdit);
    el.btnClearMelody.addEventListener('click', () => {
      pushUndo();
      audio.stop(true);
      state.loadedFullSong = null;
      state.originalAccompanimentSlice = [];
      state.harmonySource = 'generated';
      state.currentTrackId = null;
      state.currentTrackTitle = '空白画布';
      state.currentTrackSource = '等待输入';
      state.melodyNotes = [];
      state.lockedChords = {};
      state.stepCursor = 0;
      runHarmonize(false);
      refreshLibrarySelectionHighlight();
      showToast('已清空主旋律轨');
    });
    el.showVoiceLinesToggle.addEventListener('change', () => { state.showVoiceLines = el.showVoiceLinesToggle.checked; drawHarmonyRoll(); });

    // A/B Switch: Generated Harmonization vs Original MIDI Accompaniment (seamless mid-playback!)
    el.harmonySourceSwitch.querySelectorAll('.src-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const src = btn.dataset.src;
        if (src === 'original' && state.originalAccompanimentSlice.length === 0) return;
        state.harmonySource = src;
        audio.setScore(state.melodyNotes, getActiveAccompaniment(), getTotalBeats(), state.beatsPerBar, { hotSwapHarmony: true });
        updateHarmonySourceUI();
        updateNowPlayingBanner();
        drawHarmonyRoll();
        if (state.viewMode === 'notation') renderBothStaffs(true);
        showToast(src === 'original' ? '已切换至：原版 MIDI 自带钢琴伴奏（用于 A/B 对比）' : '已切换至：Harmonia 算法实时生成和声');
      });
    });

    // Chord Bridge
    el.btnHarmonize.addEventListener('click', () => {
      state.harmonySource = 'generated';
      state.lockedChords = {};
      runHarmonize(true, { hotSwapHarmony: true });
      showToast(`已按「${getStyleLabel(state.style)}」重新完成全局配和声`);
    });
    el.btnUnlockAll.addEventListener('click', () => {
      state.lockedChords = {};
      runHarmonize(true, { hotSwapHarmony: true });
      showToast('已解除全部和弦锁定');
    });

    // Popover
    el.btnClosePopover.addEventListener('click', closeChordPopover);
    el.btnPopoverUnlock.addEventListener('click', () => {
      if (state.activePopoverSeg !== null) {
        delete state.lockedChords[state.activePopoverSeg];
        closeChordPopover();
        runHarmonize(true, { hotSwapHarmony: true });
      }
    });
    document.addEventListener('click', (e) => {
      if (!el.chordPopover.classList.contains('hidden') && !el.chordPopover.contains(e.target)) closeChordPopover();
    });

    // Inspector: Key & Live Hot-Swappable Style
    el.autoKeyToggle.addEventListener('change', () => { state.autoKey = el.autoKeyToggle.checked; state.lockedChords = {}; runHarmonize(true, { hotSwapHarmony: true }); });
    el.keyRootSelect.addEventListener('change', () => { state.autoKey = false; el.autoKeyToggle.checked = false; state.keyRoot = parseInt(el.keyRootSelect.value, 10); state.lockedChords = {}; runHarmonize(true, { hotSwapHarmony: true }); });
    el.keyModeSelect.addEventListener('change', () => { state.autoKey = false; el.autoKeyToggle.checked = false; state.mode = el.keyModeSelect.value; state.lockedChords = {}; runHarmonize(true, { hotSwapHarmony: true }); });

    el.styleGrid.querySelectorAll('.style-card').forEach(btn => {
      btn.addEventListener('click', () => {
        state.harmonySource = 'generated';
        state.style = btn.dataset.style;
        state.lockedChords = {};
        if (state.style === 'classical') state.texture = 'satb';
        else if (state.style === 'pop') state.texture = 'pop_piano';
        else if (state.style === 'jazz') state.texture = 'jazz_comp';
        else if (state.style === 'folk') state.texture = 'arpeggio';
        syncControlsFromState();
        runHarmonize(true, { hotSwapHarmony: true });
        showToast(`已无缝切换至「${getStyleLabel(state.style)}」风格`);
      });
    });

    el.rhythmSelect.addEventListener('change', () => { state.harmonySource = 'generated'; state.harmonicRhythm = el.rhythmSelect.value; state.lockedChords = {}; runHarmonize(true, { hotSwapHarmony: true }); });
    el.complexitySelect.addEventListener('change', () => { state.harmonySource = 'generated'; state.complexity = el.complexitySelect.value; state.lockedChords = {}; runHarmonize(true, { hotSwapHarmony: true }); });
    el.textureSelect.addEventListener('change', () => { state.harmonySource = 'generated'; state.texture = el.textureSelect.value; runHarmonize(true, { hotSwapHarmony: true }); });
    el.instrumentSelect.addEventListener('change', () => { state.instrument = el.instrumentSelect.value; audio.instrument = state.instrument; });

    // Mixer
    document.querySelectorAll('.mix-slider').forEach(slider => {
      slider.addEventListener('input', () => {
        const ch = slider.dataset.ch;
        const val = parseInt(slider.value, 10);
        audio.mixer[ch].vol = val / 100;
        const pctEl = $(`pct-${ch}`);
        if (pctEl) pctEl.textContent = String(val);
      });
    });
    document.querySelectorAll('.mute-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const ch = btn.dataset.ch;
        audio.mixer[ch].muted = !audio.mixer[ch].muted;
        btn.classList.toggle('muted', audio.mixer[ch].muted);
      });
    });

    // Output Zone
    el.btnExportMidi.addEventListener('click', () => {
      if (!state.result) return;
      const blob = MidiIO.exportMidi({
        melodyNotes: state.melodyNotes,
        accompanimentNotes: getActiveAccompaniment(),
        progression: state.result.progression,
        bpm: state.bpm,
        beatsPerBar: state.beatsPerBar,
        keyRoot: state.keyRoot,
        mode: state.mode,
        instrument: state.instrument
      });
      const safeName = (state.currentTrackTitle || 'Harmonia').replace(/[\\/:*?"<>|]/g, '_');
      downloadBlob(blob, `${safeName}_${state.style}.mid`);
      showToast('已导出 4 声部多轨 MIDI 文件 (.mid)');
    });

    el.btnExportWav.addEventListener('click', async () => {
      if (!state.result) return;
      const orig = el.btnExportWav.textContent;
      el.btnExportWav.textContent = '渲染中...';
      el.btnExportWav.disabled = true;
      try {
        const blob = await audio.exportWav();
        const safeName = (state.currentTrackTitle || 'Harmonia').replace(/[\\/:*?"<>|]/g, '_');
        downloadBlob(blob, `${safeName}_${state.style}.wav`);
        showToast('WAV 高品质音频已渲染并下载');
      } catch (err) {
        showToast(`音频渲染失败：${err.message || err}`);
      } finally {
        el.btnExportWav.textContent = orig;
        el.btnExportWav.disabled = false;
      }
    });

    window.addEventListener('resize', () => drawBothRolls());
  }

  // ---------------- Frutiger Aero Theme Sync & Embedded Iframe Bridge ----------------
  function applyAeroTheme(mode) {
    const isLight = mode === 'light';
    document.body.classList.toggle('theme-light', isLight);
    const darkBtn = $('harmoniaThemeDark');
    const lightBtn = $('harmoniaThemeLight');
    if (darkBtn) darkBtn.classList.toggle('active', !isLight);
    if (lightBtn) lightBtn.classList.toggle('active', isLight);
    try { localStorage.setItem('zzl_aero_theme', isLight ? 'light' : 'dark'); } catch (e) {}
    if (state.result) {
      drawBothRolls();
      if (state.activeView === 'notation') renderBothStaffs(true);
    }
  }

  function initAeroIntegration() {
    const params = new URLSearchParams(window.location.search);
    const isEmbedded = params.get('embed') === '1' || window.self !== window.top;
    if (isEmbedded) {
      document.body.classList.add('is-embedded');
    }

    let initialMode = params.get('theme') || 'dark';
    if (initialMode !== 'light' && initialMode !== 'dark') {
      try {
        const saved = localStorage.getItem('zzl_aero_theme');
        initialMode = saved === 'light' ? 'light' : 'dark';
      } catch (e) {
        initialMode = 'dark';
      }
    }
    applyAeroTheme(initialMode);

    const darkBtn = $('harmoniaThemeDark');
    const lightBtn = $('harmoniaThemeLight');
    if (darkBtn) darkBtn.addEventListener('click', () => applyAeroTheme('dark'));
    if (lightBtn) lightBtn.addEventListener('click', () => applyAeroTheme('light'));

    window.addEventListener('message', (ev) => {
      if (!ev || !ev.data) return;
      if (ev.data.type === 'aero-theme') {
        applyAeroTheme(ev.data.mode);
      } else if (ev.data.type === 'harmonia-pause' && audio.isPlaying) {
        audio.pause();
      }
    });

    if (isEmbedded && window.parent && window.parent !== window) {
      const shell = document.querySelector('.app-shell');
      const postHeight = () => {
        const h = shell ? Math.ceil(shell.scrollHeight) : document.documentElement.scrollHeight;
        try { window.parent.postMessage({ type: 'harmonia-height', height: h }, '*'); } catch (e) {}
      };
      if (typeof ResizeObserver !== 'undefined' && shell) {
        new ResizeObserver(postHeight).observe(shell);
      }
      window.addEventListener('load', postHeight);
      setTimeout(postHeight, 250);
    }
  }

  function init() {
    initAeroIntegration();
    buildVirtualPiano();
    buildLibraryUI('');
    bindEvents();
    // Default startup track: 周杰伦 · 晴天 (real Chinese Pop MIDI!)
    if (POP_LIB.length > 0) {
      loadChinesePopSong(POP_LIB[0].id, 'chorus');
    } else {
      loadClassicPreset('ode-to-joy');
    }
  }

  init();
})();
