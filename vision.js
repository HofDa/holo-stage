/* Holo Stage — camera diagnostics, target selection and tangible story input. */
const StoneTarget = (() => {
  'use strict';

  const panel = document.querySelector('#panel');
  const tab = document.querySelector('#tab-vision');
  const el = name => document.querySelector('#vision' + name);
  let video = el('Video');
  const overlay = el('Overlay');
  const drawing = overlay.getContext('2d');
  const input = document.createElement('canvas');
  const capture = input.getContext('2d', { willReadFrequently: true });
  const switches = [...tab.querySelectorAll('[data-vision-mode]')];
  const intervals = { color: 50, hands: 100, tags: 125 };
  const resultLifetime = 1400;
  const labels = { color: 'OpenCV.js', hands: 'MediaPipe', tags: 'AprilTag' };
  const colors = { red: '#ff6262', yellow: '#ffe26c', green: '#65ed9c', blue: '#70bbff' };
  const fingers = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]];

  let stream, videoRequest, opening = false, overlayDirty = true;
  let session = 0, revision = 0, lastFrame, readoutTime = 0;
  let corners = [], cursor, transform, statusKey, statusVars;
  const modes = {};
  let gameToken = null, editing = null;
  let draft = null, first = null, pointerStart = null;
  let aim = { x: 0.5, y: 0.5 };
  let armed = false, anchor = null, lastObservation = 0, steadySince = 0;
  const surface = document.querySelector('#targetSurface');
  const saveTarget = document.querySelector('#targetSave');
  const targetHelp = document.querySelector('#targetHelp');
  function updateTargetHelp() {
    targetHelp.textContent = first ? t('targetSecond') : draft ? t('targetConfirm') : '';
  }
  const inCameraTab = () => !panel.hidden && !tab.hidden;
  const playingStone = () => panel.hidden && Story.scene?.type === 'stone' && !Story.paused && !document.hidden;
  const active = () => gameToken === null ? inCameraTab() && !document.hidden : playingStone() && Story.token === gameToken;
  function gameStatus(key) {
    if (active() && gameToken !== null) Story.s.stoneStatus = key;
  }
  function status(key, vars) {
    if (gameToken !== null) {
      if (key) gameStatus(['visionRunning', 'visionStarting'].includes(key) ? 'visionStarting' : 'stoneUnavailable');
      return;
    }
    statusKey = key;
    statusVars = vars;
    el('Status').textContent = key ? t(key, vars) : '';
  }

  // Solve the eight homography coefficients for the four normalized board corners.
  function boardTransform(points) {
    const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const turns = points.map((a, i) => {
      const b = points[(i + 1) % 4], c = points[(i + 2) % 4];
      return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    });
    if (!turns.every(n => n > 0.0005)) return null;
    const rows = points.flatMap(({ x, y }, i) => {
      const [u, v] = square[i];
      return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
    });
    for (let i = 0; i < 8; i++) {
      let pivot = i;
      for (let j = i + 1; j < 8; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
      if (Math.abs(rows[pivot][i]) < 1e-9) return null;
      [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
      rows[i] = rows[i].map(n => n / rows[i][i]);
      for (let j = 0; j < 8; j++) {
        if (j !== i) rows[j] = rows[j].map((n, k) => n - rows[j][i] * rows[i][k]);
      }
    }
    const [a, b, c, d, e, f, g, h] = rows.map(row => row[8]);
    return ({ x, y }) => {
      const z = g * x + h * y + 1;
      return { x: (a * x + b * y + c) / z, y: (d * x + e * y + f) / z };
    };
  }

  function resetCorners() {
    overlayDirty = true;
    corners = [];
    cursor = transform = null;
    el('Corner').hidden = true;
  }

  function stop(key, vars) {
    session++;
    opening = false;
    if (gameToken === null && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(videoRequest);
    else cancelAnimationFrame(videoRequest);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    lastFrame = undefined;
    input.width = input.height = overlay.width = overlay.height = 0;
    readoutTime = 0;
    for (const name of Object.keys(modes)) {
      disposeMode(name);
    }
    resetCorners();
    if (editing) { saveTarget.disabled = true; surface.hidden = true; first = pointerStart = null; }
    el('Start').disabled = el('Width').disabled = false;
    el('Stop').disabled = el('Calibrate').disabled = true;
    el('Live').hidden = el('Torch').hidden = true;
    el('Torch').disabled = false;
    el('Torch').setAttribute('aria-pressed', 'false');
    el('Readout').replaceChildren();
    el('Detectors').textContent = '';
    status(key, vars);
  }

  function updateDetectorStatus() {
    if (gameToken !== null || editing) return;
    el('Detectors').textContent = switches.filter(box => box.checked).map(box => {
      const name = box.dataset.visionMode;
      return t(modes[name]?.status || 'visionLoading', { name: labels[name] });
    }).join(' · ');
  }

  function disposeMode(name) {
    const mode = modes[name];
    if (!mode) return;
    clearTimeout(mode.timeout);
    mode.worker?.terminate();
    delete modes[name];
    overlayDirty = true;
  }

  function loadSelected() {
    if (!stream || opening || editing) return;
    for (const box of switches) {
      const name = box.dataset.visionMode;
      if (gameToken !== null ? name !== 'color' : !box.checked) {
        disposeMode(name);
        continue;
      }
      if (modes[name]) continue;
      const mode = modes[name] = { status: 'visionLoading', sent: -Infinity, results: [] };
      const fail = detail => {
        if (modes[name] !== mode) return;
        disposeMode(name);
        modes[name] = { status: 'visionFailed', results: [] };
        console.warn(labels[name], detail);
        if (gameToken !== null) stop('visionEnded');
        updateDetectorStatus();
      };
      try {
        mode.worker = new Worker('vision-worker.js');
        mode.worker.onmessage = ({ data }) => {
          if (modes[name] !== mode) return;
          if (data.failed) return fail(data.detail);
          if (data.ready) {
            clearTimeout(mode.timeout);
            mode.status = 'visionReady';
            mode.acceptsFrames = data.acceptsFrames && typeof VideoFrame === 'function';
            updateDetectorStatus();
            return;
          }
          mode.pending = false;
          if (data.pixelsRequired) { mode.acceptsFrames = false; return; }
          if (data.revision !== revision) return;
          const now = performance.now();
          if (mode.received !== undefined) {
            const hz = 1000 / Math.max(1, now - mode.received);
            mode.hz = mode.hz === undefined ? hz : 0.8 * mode.hz + 0.2 * hz;
          }
          mode.results = data.results[name];
          mode.received = now;
          mode.duration = data.duration[name];
          if (gameToken !== null && name === 'color' && active()) observePieces(mode.results, mode.sent);
          overlayDirty = true;
        };
        mode.worker.onerror = event => fail(event.message);
        mode.timeout = setTimeout(() => fail('Detector load timed out'), 30000);
        mode.worker.postMessage({ load: name });
      } catch (error) { fail(error.message); }
    }
    updateDetectorStatus();
    renderReadout();
  }

  async function start() {
    if (!active() || stream || opening) return;
    if (!navigator.mediaDevices?.getUserMedia) return status('visionSecure');
    const attempt = ++session;
    opening = true;
    el('Start').disabled = el('Width').disabled = true;
    el('Stop').disabled = false;
    status('visionStarting');
    try {
      const selectedWidth = Number(el('Width').value);
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: selectedWidth }, frameRate: { ideal: 30 } },
      });
      if (attempt !== session || !active()) {
        acquired.getTracks().forEach(track => track.stop());
        if (attempt === session) stop();
        return;
      }
      stream = acquired;
      const track = stream.getVideoTracks()[0];
      track.addEventListener('ended', () => { if (attempt === session) stop('visionEnded'); });
      video.srcObject = stream;
      await video.play();
      if (attempt !== session) return;
      opening = false;
      el('Live').hidden = false;
      el('Calibrate').disabled = false;
      el('Torch').hidden = track.getCapabilities?.().torch !== true;
      status('visionRunning');
      loadSelected();
      scheduleFrame();
    } catch (error) {
      if (attempt === session) stop('visionError', { error: error.name || error.message });
    }
  }

  function scheduleFrame() {
    videoRequest = gameToken === null && video.requestVideoFrameCallback
      ? video.requestVideoFrameCallback(frame)
      : requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!stream) return;
    if (!active()) return stop();
    scheduleFrame();
    const { videoWidth: width, videoHeight: height } = video;
    if (!width || !height) return;
    if (gameToken !== null && Math.abs(width / height / Story.scene.target.aspect - 1) > 0.025) {
      stop();
      gameStatus('stoneAspect');
      return;
    }
    if (input.width !== width || input.height !== height) {
      input.width = overlay.width = width;
      input.height = overlay.height = height;
      if (editing) {
        if (draft && Math.abs(width / height / draft.aspect - 1) > 0.025) draft = null;
        first = pointerStart = null;
        surface.hidden = false;
        saveTarget.disabled = !draft;
        updateTargetHelp();
      }
      revision++;
      overlayDirty = true;
      for (const mode of Object.values(modes)) mode.results = [];
      if (corners.length || cursor) {
        resetCorners();
        status('visionRecalibrate');
      }
      const fps = stream.getVideoTracks()[0].getSettings().frameRate;
      el('Stream').textContent = `${width} × ${height} px${fps ? ' · ' + Math.round(fps) + ' FPS' : ''}`;
    }
    for (const mode of Object.values(modes)) {
      if (mode.results.length && now - mode.received >= resultLifetime) {
        mode.results = [];
        overlayDirty = true;
      }
    }
    if (overlayDirty && gameToken === null) { draw(); overlayDirty = false; }
    if (!editing && gameToken === null && now - readoutTime > 250) {
      renderReadout();
      readoutTime = now;
    }
    if (video.currentTime === lastFrame) return;
    lastFrame = video.currentTime;
    const needsPixels = [];
    for (const [name, mode] of Object.entries(modes)) {
      if (mode.status !== 'visionReady' || mode.pending || now - mode.sent < intervals[name]) continue;
      const message = { modes: [name], timestamp: now, width, height, revision };
      if (mode.acceptsFrames) {
        let snapshot;
        try {
          snapshot = new VideoFrame(video, { timestamp: Math.round(now * 1000) });
          mode.worker.postMessage({ ...message, frame: snapshot }, [snapshot]);
        } catch {
          snapshot?.close();
          mode.acceptsFrames = false;
        }
      }
      if (!mode.acceptsFrames) needsPixels.push({ mode, message });
      mode.sent = now;
      mode.pending = true;
    }
    if (needsPixels.length) {
      // Read once even when several detectors are due. Transfer to the final
      // worker after the others have taken their structured clones.
      capture.drawImage(video, 0, 0, width, height);
      const image = capture.getImageData(0, 0, width, height);
      needsPixels.forEach(({ mode, message }, index) => {
        const transfer = index === needsPixels.length - 1 ? [image.data.buffer] : [];
        mode.worker.postMessage({ ...message, image }, transfer);
      });
    }
  }

  function normalized({ x, y }) { return { x: x / input.width, y: y / input.height }; }
  function display({ x, y }) { return { x: x * overlay.width, y: y * overlay.height }; }
  function position(point) {
    const p = transform?.(normalized(point));
    const side = el('Board').valueAsNumber * 10;
    if (p && Number.isFinite(side) && el('Board').validity.valid) {
      return `${Math.round(p.x * side)}, ${Math.round(p.y * side)} mm`;
    }
    return `${Math.round(point.x)}, ${Math.round(point.y)} px`;
  }

  function onBoard(point) {
    if (!transform) return true;
    const p = transform(normalized(point));
    return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  }

  function current(name) {
    const mode = modes[name];
    return mode && performance.now() - mode.received < resultLifetime ? mode.results : [];
  }

  function path(points, color, close = false) {
    if (!points.length) return;
    drawing.strokeStyle = color;
    drawing.beginPath();
    for (const p of points) drawing.lineTo(p.x, p.y);
    if (close) drawing.closePath();
    drawing.stroke();
  }

  function dot({ x, y }, radius, color) {
    drawing.strokeStyle = color;
    drawing.beginPath();
    drawing.arc(x, y, radius, 0, 2 * Math.PI);
    drawing.stroke();
  }

  function draw() {
    drawing.clearRect(0, 0, overlay.width, overlay.height);
    drawing.lineWidth = Math.max(2, overlay.width / 400);
    if (editing) {
      const rect = first ? makeRect(first, aim) : draft;
      if (rect) {
        const x = rect.left * overlay.width, y = rect.top * overlay.height;
        const w = (rect.right - rect.left) * overlay.width, h = (rect.bottom - rect.top) * overlay.height;
        drawing.fillStyle = '#ffffff28'; drawing.strokeStyle = '#fff';
        drawing.fillRect(x, y, w, h); drawing.strokeRect(x, y, w, h);
      }
      dot(display(aim), 7, '#fff');
      return;
    }
    path(corners.map(display), '#fff', corners.length === 4);
    for (const p of corners) dot(display(p), 7, '#fff');
    if (cursor) dot(display(cursor), 10, '#fff');
    for (const p of current('color')) if (onBoard(p)) dot(p, p.diameter / 2, colors[p.color]);
    for (const hand of current('hands')) {
      for (const finger of fingers) path(finger.map(i => hand.points[i]), hand.pinch ? '#ffe26c' : '#70eaff');
      dot(hand.points[8], 7, '#fff');
    }
    for (const tag of current('tags')) {
      if (!onBoard(tag.center)) continue;
      path(tag.corners, '#fc8cff', true);
      dot(tag.corners[0], 5, '#fff');
    }
  }

  function renderReadout() {
    const lines = [];
    for (const [name, mode] of Object.entries(modes)) {
      if (mode.status === 'visionReady' && performance.now() - mode.received < resultLifetime) {
        lines.push(`${labels[name]} · ${Math.round(mode.duration)} ms · ${mode.hz?.toFixed(1) || '—'} Hz`);
      }
    }
    for (const p of current('color').filter(onBoard)) {
      lines.push(`${t('vision_' + p.color)} · ${position(p)} · Ø ${p.diameter.toFixed(1)} px`);
    }
    for (const [i, hand] of current('hands').entries()) {
      lines.push(`${t('visionHand', { n: i + 1 })} · ${Math.round(hand.points[8].x)}, ${Math.round(hand.points[8].y)} px${hand.pinch ? ' · ' + t('visionPinch') : ''}`);
    }
    for (const tag of current('tags').filter(tag => onBoard(tag.center))) {
      const [a, b] = tag.corners.map(p => transform ? transform(normalized(p)) : p);
      const angle = (Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI) + 360) % 360;
      lines.push(`#${tag.id} · ${position(tag.center)} · ${angle}°`);
    }
    const list = el('Readout');
    while (list.children.length > lines.length) list.lastElementChild.remove();
    lines.forEach((line, i) => {
      const item = list.children[i] || list.appendChild(document.createElement('li'));
      if (item.textContent !== line) item.textContent = line;
    });
  }

  const defaults = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
  const corner = el('Corner');
  function promptCorner() {
    overlayDirty = true;
    cursor = { ...defaults[corners.length] };
    status('visionPick' + corners.length);
  }

  el('Calibrate').onclick = () => {
    resetCorners();
    corner.hidden = false;
    promptCorner();
    corner.focus();
  };
  corner.onclick = event => {
    if (!cursor) return;
    const rect = corner.getBoundingClientRect();
    const point = event.detail ? { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height } : cursor;
    overlayDirty = true;
    corners.push(point);
    if (corners.length < 4) return promptCorner();
    transform = boardTransform(corners);
    if (!transform) resetCorners();
    cursor = null;
    corner.hidden = true;
    el('Calibrate').focus();
    status(transform ? 'visionCalibrated' : 'visionBadCorners');
  };
  corner.onkeydown = event => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction || !cursor) return;
    event.preventDefault();
    event.stopPropagation();
    overlayDirty = true;
    const step = event.shiftKey ? 0.002 : 0.015;
    cursor.x = Math.max(0, Math.min(1, cursor.x + direction[0] * step));
    cursor.y = Math.max(0, Math.min(1, cursor.y + direction[1] * step));
  };

  el('Torch').onclick = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    const button = el('Torch');
    const on = button.getAttribute('aria-pressed') === 'true';
    button.disabled = true;
    try {
      await track.applyConstraints({ advanced: [{ torch: !on }] });
      if (stream?.getVideoTracks()[0] === track) button.setAttribute('aria-pressed', String(!on));
    } catch (error) {
      if (stream?.getVideoTracks()[0] === track) status('visionTorchError');
    } finally {
      if (stream?.getVideoTracks()[0] === track) button.disabled = false;
    }
  };
  el('Start').onclick = start;
  el('Stop').onclick = () => stop();
  switches.forEach(box => { box.onchange = loadSelected; });
  function syncContext() {
    if (editing && !inCameraTab()) endEdit();
    const token = playingStone() && Story.scene.target ? Story.token : null;
    if (token !== gameToken) {
      stop();
      gameToken = token;
      video = token === null ? el('Video') : document.querySelector('#stoneFeed');
      anchor = null; armed = false; lastObservation = 0;
      if (token !== null) start();
    } else if (!active() && (opening || stream)) stop();
  }
  document.addEventListener('stagechange', () => queueMicrotask(syncContext));
  const visibility = new MutationObserver(syncContext);
  for (const node of [panel, tab]) visibility.observe(node, { attributes: true, attributeFilter: ['hidden'] });
  const language = new MutationObserver(() => {
    if (gameToken !== null) return;
    if (editing) updateTargetHelp();
    status(statusKey, statusVars);
    if (stream && !opening) updateDetectorStatus();
  });
  language.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  document.addEventListener('visibilitychange', syncContext);
  addEventListener('pagehide', () => { stop(); gameToken = null; video = el('Video'); });
  addEventListener('pageshow', syncContext);

  function observePieces(results, timestamp) {
    const sc = Story.scene, target = sc.target;
    if (!target || performance.now() - timestamp > 500) { anchor = null; return; }
    const inside = results.filter(p => {
      const { x, y } = normalized(p);
      return p.color === sc.color && x >= target.left && x <= target.right && y >= target.top && y <= target.bottom;
    });
    if (!inside.length) {
      armed = true; anchor = null;
      gameStatus('stonePlace');
    } else if (!armed) {
      gameStatus('stoneClear');
    } else {
      const same = anchor && timestamp - lastObservation <= 400 &&
        inside.some(p => Math.hypot(p.x - anchor.x, p.y - anchor.y) <= Math.max(3, anchor.diameter * 0.45));
      if (!same) { anchor = inside[0]; steadySince = timestamp; }
      gameStatus('stoneHold');
      if (timestamp - steadySince >= 600) {
        SFX.play('good');
        Story.advance();
      }
    }
    lastObservation = timestamp;
  }

  function makeRect(a, b) {
    return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
      right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y), aspect: input.width / input.height };
  }
  function setCorner(point) {
    overlayDirty = true;
    aim = point;
    if (!first) {
      first = point;
      saveTarget.disabled = true;
      updateTargetHelp();
      return;
    }
    const rect = makeRect(first, point);
    if (!validStoneTarget(rect)) return;
    draft = rect; first = null;
    saveTarget.disabled = false;
    updateTargetHelp();
  }
  function surfacePoint(e) {
    const r = surface.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) };
  }
  surface.onpointerdown = e => {
    if (!e.isPrimary) return;
    pointerStart = surfacePoint(e);
    surface.setPointerCapture(e.pointerId);
    if (!first) setCorner(pointerStart);
    else { setCorner(pointerStart); pointerStart = null; }
  };
  surface.onpointermove = e => {
    if (!e.isPrimary || !first) return;
    aim = surfacePoint(e); overlayDirty = true;
  };
  surface.onpointerup = e => {
    if (e.isPrimary && pointerStart && first && validStoneTarget(makeRect(first, surfacePoint(e)))) setCorner(surfacePoint(e));
    pointerStart = null;
  };
  surface.onpointercancel = () => { pointerStart = null; };
  surface.onclick = e => { if (!e.detail && !e.pointerType) setCorner(aim); };
  surface.onkeydown = e => {
    const step = e.shiftKey ? 0.01 : 0.05;
    const move = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }[e.key];
    if (!move) return;
    e.preventDefault(); e.stopPropagation();
    aim = { x: Math.max(0, Math.min(1, aim.x + move[0])), y: Math.max(0, Math.min(1, aim.y + move[1])) };
    overlayDirty = true;
  };

  function endEdit() {
    editing = draft = first = pointerStart = null;
    tab.classList.remove('picking-target');
    document.querySelector('#targetSetup').hidden = document.querySelector('#targetActions').hidden = surface.hidden = true;
    overlayDirty = true;
  }
  function returnToStory(commit) {
    if (commit && editing && validStoneTarget(draft) && state.story.scenes.includes(editing)) {
      editing.target = draft;
      save();
    }
    endEdit(); stop();
    selectTab(document.querySelector('#tab-btn-story'));
    renderScenes();
    scenesEl.querySelector('[data-act="target"]')?.focus();
  }
  saveTarget.onclick = () => returnToStory(true);
  document.querySelector('#targetCancel').onclick = () => returnToStory(false);

  return {
    edit(sc) {
      stop();
      editing = sc; draft = sc.target; first = pointerStart = null;
      aim = { x: 0.5, y: 0.5 };
      selectTab(document.querySelector('#tab-btn-vision'));
      tab.classList.add('picking-target');
      document.querySelector('#targetSetup').hidden = document.querySelector('#targetActions').hidden = false;
      updateTargetHelp();
      saveTarget.disabled = surface.hidden = true;
      document.querySelector('#targetHeading').focus();
      start();
    },
  };
})();
