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
