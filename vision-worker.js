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
  return image => {
    const { width, height } = image;
    const src = cv.matFromImageData(image);
    const hsv = new cv.Mat();
    const masks = colorNames.map(() => cv.Mat.zeros(height, width, cv.CV_8UC1));
    const spots = [];
    try {
      cv.cvtColor(src, hsv, cv.COLOR_RGBA2RGB);
      cv.cvtColor(hsv, hsv, cv.COLOR_RGB2HSV);
      const pixels = hsv.data;
      const channels = masks.map(mask => mask.data);
      const counts = new Uint32Array(colorNames.length);
      for (let i = 0, j = 0; i < width * height; i++, j += 3) {
        if (pixels[j + 1] < 100 || pixels[j + 2] < 65) continue;
        const index = hueColor[pixels[j]] - 1;
        if (index < 0) continue;
        channels[index][i] = 255;
        counts[index]++;
      }
      for (const [index, color] of colorNames.entries()) {
        if (counts[index] < 60) continue;
        const contours = new cv.MatVector();
        const hierarchy = new cv.Mat();
        try {
          cv.findContours(masks[index], contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
          for (let i = 0; i < contours.size(); i++) {
            const contour = contours.get(i);
            try {
              const area = cv.contourArea(contour);
              if (area < 60 || area > width * height * 0.06) continue;
              const perimeter = cv.arcLength(contour, true);
              if (4 * Math.PI * area / (perimeter * perimeter) < 0.45) continue;
              const m = cv.moments(contour);
              spots.push({ color, x: m.m10 / m.m00, y: m.m01 / m.m00, diameter: 2 * Math.sqrt(area / Math.PI) });
            } finally { contour.delete(); }
          }
        } finally { contours.delete(); hierarchy.delete(); }
      }
      return spots.sort((a, b) => b.diameter - a.diameter).slice(0, 24);
    } finally {
      for (const mat of [src, hsv, ...masks]) mat.delete();
    }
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

self.onmessage = async ({ data }) => {
  if (data.load) {
    const name = data.load;
    if (detectors[name] || loading.has(name)) return;
    loading.add(name);
    try {
      detectors[name] = await loaders[name]();
      postMessage({ ready: name });
    } catch (error) {
      postMessage({ failed: name, detail: error.message });
    } finally { loading.delete(name); }
    return;
  }

  const results = {};
  const duration = {};
  for (const name of data.modes) {
    try {
      const start = performance.now();
      results[name] = detectors[name](data.image, data.timestamp);
      duration[name] = performance.now() - start;
    } catch (error) {
      delete detectors[name];
      postMessage({ failed: name, detail: error.message });
    }
  }
  postMessage({ results, duration, revision: data.revision });
};
