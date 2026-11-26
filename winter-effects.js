/* Original synthesized arrangement of the public-domain melody "Jingle Bells".
   No recordings, remote audio files, or audio requests are used. */
(() => {
  'use strict';

  const MUSIC_KEY = 'kkoomi-winter-music';
  const SNOW_KEY = 'kkoomi-winter-snow';
  const readPreference = (key) => {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  };
  const savePreference = (key, value) => {
    try { localStorage.setItem(key, value); } catch (_) { /* Private browsing is fine. */ }
  };

  function init({ snowCanvas, musicButton, snowButton, liveRegion } = {}) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let snowOn = !reducedMotion.matches && readPreference(SNOW_KEY) !== 'off';
    let userMuted = readPreference(MUSIC_KEY) === 'off';
    let musicWanted = false;
    let audioContext = null;
    let output = null;
    let reverbSend = null;
    let scheduler = null;
    let nextEvent = 0;
    let songStart = 0;
    let musicStarting = false;
    let musicRequest = 0;
    const activeVoices = new Set();

    const announce = (message) => {
      if (liveRegion) liveRegion.textContent = message;
    };

    function updateMusicButton() {
      if (!musicButton) return;
      const playing = musicWanted && audioContext?.state === 'running';
      const supported = Boolean(window.AudioContext || window.webkitAudioContext);
      musicButton.setAttribute('aria-pressed', String(playing));
      musicButton.setAttribute('aria-label', supported
        ? (playing ? '크리스마스 배경음악 끄기' : '크리스마스 배경음악 켜기')
        : '이 브라우저에서는 배경음악을 재생할 수 없습니다');
      musicButton.title = supported
        ? (playing ? 'Jingle Bells · 오르골 연주 끄기' : 'Jingle Bells · 오르골 연주 켜기')
        : '배경음악을 지원하지 않는 브라우저입니다';
      musicButton.dataset.state = supported ? (playing ? 'playing' : 'paused') : 'unavailable';
      musicButton.disabled = !supported;
      const label = musicButton.querySelector('[data-music-label]');
      if (label) label.textContent = supported ? (playing ? '음악 켜짐' : '음악 꺼짐') : '음악 미지원';
    }

    function updateSnowButton() {
      if (!snowButton) return;
      snowButton.setAttribute('aria-pressed', String(snowOn));
      snowButton.setAttribute('aria-label', snowOn ? '내리는 눈 끄기' : '내리는 눈 켜기');
      snowButton.title = snowOn ? '내리는 눈 끄기' : '내리는 눈 켜기';
      snowButton.dataset.state = snowOn ? 'on' : 'off';
      const label = snowButton.querySelector('[data-snow-label]');
      if (label) label.textContent = snowOn ? '눈 켜짐' : '눈 꺼짐';
    }

    // Each bar has four beats. This is our own gentle music-box arrangement.
    const bars = [
      [['E5', 1], ['E5', 1], ['E5', 2]],
      [['E5', 1], ['E5', 1], ['E5', 2]],
      [['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5]],
      [['E5', 4]],
      [['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5]],
      [['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5]],
      [['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1]],
      [['D5', 2], ['G5', 2]],
      [['E5', 1], ['E5', 1], ['E5', 2]],
      [['E5', 1], ['E5', 1], ['E5', 2]],
      [['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5]],
      [['E5', 4]],
      [['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5]],
      [['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5]],
      [['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1]],
      [['C5', 4]],
    ];
    const chords = [
      ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'],
      ['F3', 'A4', 'C5'], ['C3', 'E4', 'G4'], ['D3', 'F4', 'A4'], ['G3', 'B4', 'D5'],
      ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'], ['C3', 'E4', 'G4'],
      ['F3', 'A4', 'C5'], ['C3', 'E4', 'G4'], ['G3', 'B4', 'D5'], ['C3', 'E4', 'G4'],
    ];
    const secondsPerBeat = 60 / 94;
    const cycleDuration = (bars.length * 4 + 2) * secondsPerBeat;
    const events = [];
    const semitones = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
    const frequency = (note) => 440 * 2 ** ((semitones[note[0]] + (Number(note[1]) - 4) * 12) / 12);

    bars.forEach((bar, index) => {
      let beat = index * 4;
      bar.forEach(([note, length]) => {
        events.push({ time: beat * secondsPerBeat, note, duration: Math.min(length * secondsPerBeat, 1.8), gain: 0.17, bell: true });
        beat += length;
      });
      const harmony = chords[index];
      events.push({ time: index * 4 * secondsPerBeat, note: harmony[0], duration: 1.8, gain: 0.08, bell: false });
      [1, 3].forEach((beatOffset) => {
        harmony.slice(1).forEach((note, chordIndex) => {
          events.push({ time: (index * 4 + beatOffset) * secondsPerBeat + chordIndex * 0.025, note, duration: 1.15, gain: 0.025, bell: false });
        });
      });
    });
    events.sort((a, b) => a.time - b.time);

    function createAudio() {
      if (audioContext) return true;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      audioContext = new Audio();
      output = audioContext.createGain();
      output.gain.value = 0.42;
      const compressor = audioContext.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 20;
      compressor.ratio.value = 3;
      output.connect(compressor);
      compressor.connect(audioContext.destination);

      // A quiet, short room reflection gives the synthesized bells some warmth.
      const impulse = audioContext.createBuffer(2, audioContext.sampleRate * 1.35, audioContext.sampleRate);
      for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.5;
      }
      const reverb = audioContext.createConvolver();
      reverb.buffer = impulse;
      reverbSend = audioContext.createGain();
      reverbSend.gain.value = 0.14;
      reverbSend.connect(reverb);
      reverb.connect(output);
      audioContext.addEventListener('statechange', updateMusicButton);
      return true;
    }

    function playNote(event, when) {
      const voice = audioContext.createGain();
      const length = event.duration + 0.7;
      voice.gain.setValueAtTime(0.0001, when);
      voice.gain.exponentialRampToValueAtTime(event.gain, when + 0.015);
      voice.gain.exponentialRampToValueAtTime(event.gain * 0.22, when + 0.3);
      voice.gain.exponentialRampToValueAtTime(0.0001, when + length);
      voice.connect(output);
      voice.connect(reverbSend);
      const partials = event.bell ? [[1, 1], [2, 0.15], [3, 0.035]] : [[1, 1]];
      let remaining = partials.length;
      const oscillators = partials.map(([multiple, volume]) => {
        const oscillator = audioContext.createOscillator();
        const partialGain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency(event.note) * multiple;
        partialGain.gain.value = volume;
        oscillator.connect(partialGain);
        partialGain.connect(voice);
        oscillator.onended = () => {
          oscillator.disconnect();
          partialGain.disconnect();
          remaining -= 1;
          if (!remaining) {
            voice.disconnect();
            activeVoices.delete(oscillators);
          }
        };
        oscillator.start(when);
        oscillator.stop(when + length + 0.03);
        return oscillator;
      });
      activeVoices.add(oscillators);
    }

    function scheduleMusic() {
      if (!musicWanted || audioContext?.state !== 'running') return;
      const horizon = audioContext.currentTime + 0.28;
      while (songStart + events[nextEvent].time < horizon) {
        const event = events[nextEvent];
        const when = songStart + event.time;
        if (when >= audioContext.currentTime - 0.02) playNote(event, Math.max(when, audioContext.currentTime));
        nextEvent += 1;
        if (nextEvent >= events.length) {
          nextEvent = 0;
          songStart += cycleDuration;
        }
      }
    }

    function stopScheduler() {
      if (scheduler !== null) window.clearInterval(scheduler);
      scheduler = null;
    }

    async function startMusic(force = false) {
      force = force === true;
      if (disposed || musicStarting || (userMuted && !force) || document.hidden) return false;
      if (musicWanted && audioContext?.state === 'running') return true;
      musicStarting = true;
      const request = ++musicRequest;
      try {
        if (!createAudio()) {
          updateMusicButton();
          return false;
        }
        // resume() is initiated synchronously inside the user's gesture.
        await audioContext.resume();
        if (disposed || document.hidden || request !== musicRequest || (userMuted && !force)) {
          if (!musicWanted && audioContext.state === 'running') audioContext.suspend().catch(() => {});
          return false;
        }
        userMuted = false;
        musicWanted = true;
        savePreference(MUSIC_KEY, 'on');
        if (!songStart) songStart = audioContext.currentTime + 0.08;
        stopScheduler();
        scheduleMusic();
        scheduler = window.setInterval(scheduleMusic, 90);
        updateMusicButton();
        return true;
      } catch (_) {
        musicWanted = false;
        updateMusicButton();
        announce('배경음악 버튼을 다시 누르면 재생을 시작할 수 있어요.');
        return false;
      } finally {
        musicStarting = false;
      }
    }

    function pauseMusic() {
      musicRequest += 1;
      userMuted = true;
      musicWanted = false;
      savePreference(MUSIC_KEY, 'off');
      stopScheduler();
      if (audioContext?.state === 'running') audioContext.suspend().catch(() => {});
      updateMusicButton();
    }

    function toggleMusic() {
      if (musicWanted || musicStarting) pauseMusic();
      else startMusic(true);
    }

    // Snow is drawn on one noninteractive canvas, rather than many DOM nodes.
    const context = snowCanvas?.getContext('2d');
    let width = 0;
    let height = 0;
    let snowFrame = null;
    let lastFrame = 0;
    let flakes = [];

    function resizeSnow() {
      if (!context || disposed) return;
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      snowCanvas.width = Math.round(width * ratio);
      snowCanvas.height = Math.round(height * ratio);
      snowCanvas.style.width = `${width}px`;
      snowCanvas.style.height = `${height}px`;
      snowCanvas.style.pointerEvents = 'none';
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = width < 650 ? 38 : 78;
      flakes = Array.from({ length: count }, (_, index) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: index % 13 === 0 ? 3.1 : 0.65 + Math.random() * 1.65,
        speed: 13 + Math.random() * 26,
        drift: 4 + Math.random() * 9,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.22 + Math.random() * 0.5,
      }));
      if (!snowOn) context.clearRect(0, 0, width, height);
    }

    function renderSnow(timestamp) {
      snowFrame = null;
      if (!snowOn || document.hidden || disposed || !context) return;
      snowFrame = window.requestAnimationFrame(renderSnow);
      if (lastFrame && timestamp - lastFrame < 32) return;
      const elapsed = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.08) : 0.016;
      lastFrame = timestamp;
      context.clearRect(0, 0, width, height);
      flakes.forEach((flake) => {
        flake.y += flake.speed * elapsed;
        flake.x += Math.sin(timestamp * 0.00028 + flake.phase) * flake.drift * elapsed + elapsed * 4;
        if (flake.y > height + 8) { flake.y = -8; flake.x = Math.random() * width; }
        if (flake.x > width + 8) flake.x = -8;
        if (flake.x < -8) flake.x = width + 8;
        context.beginPath();
        context.fillStyle = `rgba(243,249,255,${flake.opacity})`;
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fill();
      });
    }

    function startSnow() {
      if (context && snowOn && !document.hidden && snowFrame === null) {
        lastFrame = 0;
        snowFrame = window.requestAnimationFrame(renderSnow);
      }
    }

    function stopSnow() {
      if (snowFrame !== null) window.cancelAnimationFrame(snowFrame);
      snowFrame = null;
      lastFrame = 0;
    }

    function toggleSnow() {
      snowOn = !snowOn;
      savePreference(SNOW_KEY, snowOn ? 'on' : 'off');
      if (snowOn) startSnow();
      else {
        stopSnow();
        context?.clearRect(0, 0, width, height);
      }
      updateSnowButton();
    }

    function onMotionChange() {
      snowOn = !reducedMotion.matches && readPreference(SNOW_KEY) !== 'off';
      if (snowOn) startSnow();
      else {
        stopSnow();
        context?.clearRect(0, 0, width, height);
      }
      updateSnowButton();
    }

    function onVisibilityChange() {
      if (document.hidden) {
        stopSnow();
        stopScheduler();
        if (audioContext?.state === 'running') audioContext.suspend().catch(() => {});
      } else {
        startSnow();
        if (musicWanted && !userMuted) startMusic();
      }
    }

    function destroy() {
      disposed = true;
      musicWanted = false;
      stopScheduler();
      stopSnow();
      activeVoices.forEach((oscillators) => oscillators.forEach((oscillator) => {
        try { oscillator.stop(); } catch (_) { /* A voice may have just ended. */ }
      }));
      activeVoices.clear();
      if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
      window.removeEventListener('resize', resizeSnow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotion.removeEventListener('change', onMotionChange);
      musicButton?.removeEventListener('click', toggleMusic);
      snowButton?.removeEventListener('click', toggleSnow);
    }

    musicButton?.addEventListener('click', toggleMusic);
    snowButton?.addEventListener('click', toggleSnow);
    window.addEventListener('resize', resizeSnow, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotion.addEventListener('change', onMotionChange);
    if (snowCanvas) snowCanvas.setAttribute('aria-hidden', 'true');
    resizeSnow();
    updateMusicButton();
    updateSnowButton();
    startSnow();
    return { startMusic, toggleMusic, toggleSnow, destroy };
  }

  window.KkoomiWinter = { init };
})();
