// Shared data for the climate history pack (3D viewer index.html and 2D explainer explain.html).
// Rounded, smoothed teaching values – good for the overall shape, not for exact numbers.
window.CLIMATE = {
  // [million years ago, global mean surface temperature °C], after the PhanDA reconstruction
  // (Judd et al. 2024, Science 385, eadk3705), which starts 485 million years ago
  TEMP: [
    [485, 33], [470, 30], [458, 27], [445, 19], [435, 24], [420, 28], [405, 30], [385, 28], [372, 30],
    [360, 24], [345, 20], [320, 16], [300, 15], [285, 19], [270, 24], [259, 27], [252, 35], [245, 33],
    [230, 30], [210, 28], [190, 27], [170, 25], [150, 24], [135, 22], [120, 25], [105, 27], [94, 31],
    [80, 27], [66, 25], [56, 29], [50, 28], [42, 24], [34, 19], [25, 19], [16, 20], [10, 18],
    [5, 17], [2.6, 15], [0, 13.5],
  ],
  // [million years ago, atmospheric CO2 ppm], very rough: Palaeozoic/Mesozoic after GEOCARB III
  // (Berner & Kothavala 2001), Cenozoic after proxy compilations (CenCO2PIP 2023). Often ±50 %.
  CO2: [
    [540, 5000], [510, 4300], [485, 3800], [460, 3300], [445, 3000], [420, 2600], [400, 2000],
    [380, 1300], [360, 800], [340, 450], [310, 320], [290, 350], [270, 600], [255, 1100], [240, 1500],
    [220, 1800], [200, 2000], [180, 2000], [160, 1800], [140, 1500], [120, 1200], [100, 1000],
    [80, 800], [66, 750], [52, 1200], [40, 900], [34, 700], [25, 500], [15, 450], [5, 380],
    [2.6, 300], [0, 280],
  ],
  // [million years ago, sea level in metres above today], very rough: Palaeozoic after Haq & Schutter
  // (2008), Mesozoic/Cenozoic after Haq (2014, 2018) and Miller et al. (2005). Estimates differ by
  // up to a factor of two; glacial swings of the last 2.6 million years are averaged out.
  SEA: [
    [540, 30], [520, 80], [500, 140], [480, 170], [460, 210], [450, 200], [445, 80], [438, 140],
    [420, 130], [400, 100], [385, 170], [372, 190], [360, 120], [340, 90], [320, 60], [300, 40],
    [280, 40], [260, 20], [252, 10], [240, 20], [220, 20], [200, 20], [180, 60], [160, 100],
    [145, 120], [120, 140], [100, 180], [92, 220], [80, 180], [66, 120], [56, 100], [45, 80],
    [34, 30], [25, 40], [15, 50], [5, 20], [2.6, 0], [0, 0],
  ],
  SEA_RISE_1900: 0.2,   // m since 1900 (IPCC AR6)
  T_PREIND: 13.5,   // 1850–1900, Copernicus ERA5
  T_TODAY: 15.1,    // 2024, Copernicus ERA5
  CO2_PREIND: 280,
  CO2_TODAY: 425,   // about 2025, Mauna Loa
};

// linear interpolation in a [[ma, value], ...] list (ma descending), then a light box blur
window.CLIMATE.sampler = function (data, step = 0.5, blur = 8) {
  const ma0 = data[0][0], n = Math.round(ma0 / step), raw = [];
  for (let i = 0; i <= n; i++) {
    const ma = ma0 - i * step;
    let k = 0;
    while (k + 1 < data.length && data[k + 1][0] >= ma) k++;
    const [a0, v0] = data[k], [a1, v1] = data[Math.min(k + 1, data.length - 1)];
    raw.push(a0 === a1 ? v0 : v0 + (v1 - v0) * (a0 - ma) / (a0 - a1));
  }
  const out = raw.map((_, i) => {
    const w = Math.min(blur, i, raw.length - 1 - i);
    let s = 0;
    for (let j = -w; j <= w; j++) s += raw[i + j];
    return s / (2 * w + 1);
  });
  return ma => {
    const f = Math.max(0, Math.min(out.length - 1, (ma0 - ma) / step)), i = Math.floor(f), u = f - i;
    return out[i] + (out[Math.min(i + 1, out.length - 1)] - out[i]) * u;
  };
};

// The time of humans: the last 300 000 years and the measured era since 1850.
// Rows are [thousand years ago, value] and [year AD, value]; both are converted to million years ago.
// Very rough teaching values: temperature after Tierney et al. 2020 / Osman et al. 2021 (glacial −6 °C),
// CO2 after the EPICA ice core composite (Bereiter et al. 2015) and Mauna Loa, sea level after
// Spratt & Lisiecki 2016 and Lambeck et al. 2014, measurements since 1850 after Copernicus, NOAA and IPCC.
(function recent() {
  const NOW = 2024;
  const ka = rows => rows.map(([k, v]) => [k / 1000, v]);
  const ad = rows => rows.map(([y, v]) => [(NOW - y) / 1e6, v]);
  const dT = rows => rows.map(([m, v]) => [m, 13.5 + v]);        // anomaly against 1850–1900 → °C
  window.CLIMATE.RECENT = {
    NOW,
    TEMP: dT(ka([
      [300, -3.5], [290, -4.5], [270, -5.5], [255, -5], [245, -1], [240, -0.5], [230, -3], [218, -1.5],
      [200, -2.5], [190, -4], [175, -4.5], [160, -5.5], [145, -6], [135, -3], [129, 0], [125, 0.7],
      [118, -1.5], [110, -3], [105, -2.5], [95, -3.5], [85, -2.5], [75, -4], [65, -5], [55, -4],
      [45, -4.5], [35, -4.5], [25, -5.8], [20, -6], [17, -5.5], [15, -4.8], [14.6, -3.6], [13.5, -3.8],
      [12.8, -4.3], [11.6, -2.2], [10.5, -1.2], [9, -0.6], [7, -0.2], [6, 0], [4, 0], [2, 0], [1, 0.05],
      [0.5, -0.15], [0.3, -0.1],
    ]).concat(ad([
      [1850, 0], [1900, 0], [1910, -0.1], [1940, 0.3], [1960, 0.25], [1980, 0.45], [2000, 0.8],
      [2010, 1.0], [2016, 1.2], [2020, 1.25], [2023, 1.45], [2024, 1.6],
    ]))),
    CO2: ka([
      [300, 245], [290, 230], [270, 200], [255, 215], [245, 250], [240, 275], [230, 210], [218, 245],
      [200, 230], [190, 205], [175, 200], [160, 190], [145, 188], [135, 210], [129, 275], [125, 280],
      [118, 265], [110, 245], [105, 240], [95, 230], [85, 235], [75, 225], [65, 200], [55, 210],
      [45, 205], [35, 205], [25, 195], [20, 187], [17, 190], [15, 215], [14.6, 235], [13.5, 240],
      [12.8, 240], [11.6, 255], [10.5, 262], [9, 265], [7, 262], [6, 265], [4, 272], [2, 277], [1, 279],
      [0.5, 282], [0.3, 278],
    ]).concat(ad([
      [1850, 285], [1900, 296], [1925, 305], [1950, 311], [1960, 317], [1970, 325], [1980, 339],
      [1990, 354], [2000, 369], [2010, 389], [2020, 414], [2024, 424],
    ])),
    SEA: ka([
      [300, -50], [290, -70], [270, -110], [255, -90], [245, -15], [240, -10], [230, -60], [218, -20],
      [200, -40], [190, -70], [175, -80], [160, -100], [145, -125], [138, -120], [132, -60], [129, 0],
      [125, 7], [118, 0], [112, -40], [105, -25], [95, -50], [85, -20], [75, -55], [65, -85], [55, -65],
      [45, -70], [35, -80], [29, -95], [25, -115], [20, -125], [17, -118], [15, -105], [14.6, -95],
      [14.2, -75], [12.8, -65], [11.6, -58], [10.5, -45], [9, -30], [8, -17], [7, -6], [6, -3],
      [4, -1.5], [2, -0.5], [0.3, -0.25],
    ]).concat(ad([
      [1850, -0.23], [1900, -0.21], [1950, -0.13], [1993, -0.08], [2010, -0.03], [2024, 0],
    ])),
  };
})();

// smooth curve through uneven points without overshoot (monotone cubic, Fritsch–Carlson)
window.CLIMATE.smooth = function (data) {
  const pts = data.slice().sort((a, b) => a[0] - b[0]), n = pts.length;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] > x) hi = mid; else lo = mid; }
    const h = xs[hi] - xs[lo], t = (x - xs[lo]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * m[lo] + (-2 * t3 + 3 * t2) * ys[hi] + (t3 - t2) * h * m[hi];
  };
};
