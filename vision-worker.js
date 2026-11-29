/* Camera frames stay on the device. Detectors are loaded on first use. */
'use strict';

const mediaPipe = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32';
const aprilTag = 'https://cdn.jsdelivr.net/gh/arenaxr/apriltag-js-standalone@1c1eb8856e14b3e14516c935b1438c68abc6ae0c/html';
const detectors = {};
const loading = new Set();

const colorNames = ['red', 'yellow', 'green', 'blue'];
const hueColor = new Uint8Array(180);
hueColor.fill(1, 0, 11).fill(1, 170);
hueColor.fill(2, 21, 38).fill(3, 40, 87).fill(4, 94, 134);

// OpenCV's 8-bit HSV conversion uses 12 fractional bits. Classify RGBA
// directly so dim and low-saturation pixels never need a hue or a WASM copy.
const saturationScale = new Int32Array(256);
const hueScale = new Int32Array(256);
for (let i = 1; i < 256; i++) {
  saturationScale[i] = Math.round(255 * 4096 / i);
  hueScale[i] = Math.round(180 * 4096 / (6 * i));
}
function colorLabel(r, g, b) {
  const value = Math.max(r, g, b);
  if (value < 65) return 0;
  const range = value - Math.min(r, g, b);
  if (((range * saturationScale[value] + 2048) >> 12) < 100) return 0;
  let hue;
  if (value === r) hue = g - b;
  else if (value === g) hue = b - r + 2 * range;
  else hue = r - g + 4 * range;
  hue = (hue * hueScale[range] + 2048) >> 12;
  return hueColor[hue < 0 ? hue + 180 : hue];
}

async function loadColor() {
  if (!self.cv) {
    // Both Emscripten loaders use this global during initialization.
    const previous = self.Module;
    self.Module = undefined;
    try { importScripts('https://docs.opencv.org/4.12.0/opencv.js'); }
    finally { self.Module = previous; }
  }
  // OpenCV's runtime thenable passes itself to its callback.
  const { cv } = await new Promise(resolve => self.cv.then(cv => resolve({ cv })));
  const mask = new cv.Mat();
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  let labels;
  return image => {
    const { width, height } = image;
    const pixels = image.data;
    if (labels?.length !== width * height) labels = new Uint8Array(width * height);
    const bounds = colorNames.map(() => ({ left: width, right: -1, top: height, bottom: -1, count: 0 }));
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const j = i * 4;
        const label = colorLabel(pixels[j], pixels[j + 1], pixels[j + 2]);
        labels[i] = label;
        if (!label) continue;
        const box = bounds[label - 1];
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = y;
        box.count++;
      }
    }
    const spots = [];
    for (const [index, box] of bounds.entries()) {
      if (box.count < 60) continue;
      // Run contours only where this color actually occurred, at full camera resolution.
      const w = box.right - box.left + 1;
      mask.create(box.bottom - box.top + 1, w, cv.CV_8UC1);
      const channel = mask.data;
      for (let y = box.top, k = 0; y <= box.bottom; y++) {
        const row = y * width + box.left;
        for (let x = 0; x < w; x++) channel[k++] = labels[row + x] === index + 1 ? 255 : 0;
      }
      cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE, new cv.Point(box.left, box.top));
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        try {
          const area = cv.contourArea(contour);
          if (area < 60 || area > width * height * 0.06) continue;
          const perimeter = cv.arcLength(contour, true);
          if (4 * Math.PI * area / (perimeter * perimeter) < 0.45) continue;
          const m = cv.moments(contour);
          spots.push({ color: colorNames[index], x: m.m10 / m.m00, y: m.m01 / m.m00, diameter: 2 * Math.sqrt(area / Math.PI) });
        } finally { contour.delete(); }
      }
    }
    return spots.sort((a, b) => b.diameter - a.diameter).slice(0, 24);
  };
}

async function loadHands() {
  const { FilesetResolver, HandLandmarker } = await import(`${mediaPipe}/vision_bundle.mjs`);
  const vision = await FilesetResolver.forVisionTasks(`${mediaPipe}/wasm`);
  const model = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
      delegate: 'CPU',
    },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  return (image, timestamp) => model.detectForVideo(image, timestamp).landmarks.map(landmarks => {
    const points = landmarks.map(p => ({ x: p.x * image.width, y: p.y * image.height }));
    const distance = (a, b) => Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
    return { points, pinch: distance(4, 8) < distance(0, 9) * 0.3 };
  });
}

async function loadTags() {
  importScripts(`${aprilTag}/apriltag_wasm.js`);
  const wasm = await self.AprilTagWasm({ locateFile: file => `${aprilTag}/${file}` });
  wasm._atagjs_init();
  wasm._atagjs_set_detector_options(1, 0, 1, 1, 0, 0, 0);
  const decoder = new TextDecoder();
  return ({ width, height, data }) => {
    const buffer = wasm._atagjs_set_img_buffer(width, height, width);
    const pixels = wasm.HEAPU8;
    for (let i = 0, j = 0; i < width * height; i++, j += 4) {
      pixels[buffer + i] = (77 * data[j] + 150 * data[j + 1] + 29 * data[j + 2]) >> 8;
    }
    const result = wasm._atagjs_detect();
    const length = wasm.getValue(result, 'i32');
    if (!length) return [];
    const start = wasm.getValue(result + 4, 'i32');
    return JSON.parse(decoder.decode(wasm.HEAPU8.subarray(start, start + length)));
  };
}

const loaders = { color: loadColor, hands: loadHands, tags: loadTags };

let frameContext;
self.onmessage = async ({ data }) => {
  if (data.load) {
    const name = data.load;
    if (detectors[name] || loading.has(name)) return;
    loading.add(name);
    try {
      detectors[name] = await loaders[name]();
      postMessage({ ready: name, acceptsFrames: typeof OffscreenCanvas === 'function' && typeof VideoFrame === 'function' });
    } catch (error) {
      postMessage({ failed: name, detail: error.message });
    } finally { loading.delete(name); }
    return;
  }

  let image = data.image;
  if (data.frame) {
    try {
      if (!frameContext) {
        const canvas = new OffscreenCanvas(data.width, data.height);
        frameContext = canvas.getContext('2d', { willReadFrequently: !data.modes.includes('hands') });
      }
      const canvas = frameContext.canvas;
      if (canvas.width !== data.width) canvas.width = data.width;
      if (canvas.height !== data.height) canvas.height = data.height;
      frameContext.drawImage(data.frame, 0, 0, data.width, data.height);
      image = data.modes.includes('hands') ? canvas : frameContext.getImageData(0, 0, data.width, data.height);
    } catch {
      postMessage({ pixelsRequired: true });
      return;
    } finally { data.frame.close(); }
  }

  const results = {};
  const duration = {};
  for (const name of data.modes) {
    try {
      const start = performance.now();
      results[name] = detectors[name](image, data.timestamp);
      duration[name] = performance.now() - start;
    } catch (error) {
      delete detectors[name];
      postMessage({ failed: name, detail: error.message });
    }
  }
  postMessage({ results, duration, revision: data.revision });
};
