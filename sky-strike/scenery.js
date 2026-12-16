const SkyMap = (() => {
  // Seeded, tileable value noise keeps the sea continuous across scroll wraps.
  function noiseField(seed) {
    const values = new Float32Array(256 * 256);
    for (let i = 0; i < values.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      values[i] = seed / 4294967296;
    }
    return (x, y, period = 256) => {
      const a = Math.floor(x), b = Math.floor(y);
      let u = x - a, v = y - b;
      u *= u * (3 - 2 * u);
      v *= v * (3 - 2 * v);
      const l = a & 255, r = (a + 1) & 255;
      const top = (b & (period - 1)) << 8, bottom = ((b + 1) & (period - 1)) << 8;
      return (values[top + l] * (1 - u) + values[top + r] * u) * (1 - v)
        + (values[bottom + l] * (1 - u) + values[bottom + r] * u) * v;
    };
  }

  function sea(scene, noise) {
    const size = 512;
    const texture = scene.textures.createCanvas('ocean', size, size);
    const ctx = texture.context, image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sample = (sx, sy) => noise(x * sx / size, y * sy / size, sy);
        const fine = sample(32, 128) + sample(64, 256) * 0.7;
        const swell = sample(8, 16) + sample(16, 64) * 0.55;
        const light = (sample(4, 4) * 0.65 + swell * 0.45 + fine * 0.25 - 0.84);
        const glint = Math.max(0, fine - 1.26) * 90;
        const i = 4 * (y * size + x);
        image.data[i] = 9 + 10 * light + glint;
        image.data[i + 1] = 106 + 62 * light + glint;
        image.data[i + 2] = 157 + 46 * light + glint;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  function island(scene, name, n, offset) {
    const size = 512;
    const texture = scene.textures.createCanvas(name, size, size);
    const ctx = texture.context, image = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const roughness = (n(7 * u + offset, 7 * v) - 0.5) * 0.54
          + (n(18 * u, 18 * v + offset) - 0.5) * 0.27
          + (n(47 * u + offset, 47 * v) - 0.5) * 0.12
          + (n(128 * u, 128 * v) - 0.5) * 0.06;
        const edge = Math.hypot((u - 0.5) * 2.46, (v - 0.5) * 2);
        heights[y * size + x] = 0.58 - edge + roughness * Math.min(1, (1 - edge) * 4);
      }
    }
    const palette = [
      [-0.33, 10, 141, 175, 0], [-0.19, 11, 162, 187, 142],
      [-0.09, 27, 193, 195, 223], [-0.035, 96, 220, 204, 244],
      [-0.018, 194, 242, 223, 255], [-0.007, 249, 255, 241, 255],
      [0, 200, 199, 153, 255], [0.033, 251, 233, 175, 255],
      [0.05, 191, 185, 117, 255], [0.062, 73, 125, 71, 255],
      [0.095, 107, 162, 63, 255], [0.18, 55, 127, 69, 255],
      [0.34, 33, 94, 64, 255], [0.75, 96, 142, 80, 255]
    ];
    for (let y = 3; y < size - 3; y++) {
      for (let x = 3; x < size - 3; x++) {
        const i = y * size + x, h = heights[i];
        if (h < -0.33) continue;
        let j = 1;
        while (j < palette.length - 1 && palette[j][0] < h) j++;
        const low = palette[j - 1], high = palette[j];
        const t = (h - low[0]) / (high[0] - low[0]);
        const relief = heights[i + size * 2 + 2] - heights[i - size * 2 - 2];
        const detail = n(x * 0.47, y * 0.47) - 0.5;
        const shade = h > 0.05 ? Math.min(62, Math.max(-50, relief * 465 + detail * 38))
          : h > 0 ? detail * 17 : (n(x / 8, y / 8) - 0.5) * 13 + detail * 7;
        for (let c = 0; c < 4; c++) {
          image.data[i * 4 + c] = low[c + 1] * (1 - t) + high[c + 1] * t + (c === 3 ? 0 : shade);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  function clouds(scene, n) {
    const w = 512, h = 320;
    const texture = scene.textures.createCanvas('clouds', w, h);
    const ctx = texture.context, image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        const d = Math.hypot(u - 0.5, v - 0.5);
        const density = n(u * 6 + 4, v * 5) * 0.54 + n(u * 16, v * 12) * 0.25
          + n(u * 45, v * 28) * 0.13 + n(u * 92, v * 54) * 0.08 - d * 0.88;
        const i = 4 * (y * w + x);
        image.data[i] = 185 + density * 130 - v * 23;
        image.data[i + 1] = 213 + density * 82 - v * 18;
        image.data[i + 2] = 255;
        image.data[i + 3] = Math.min(210, (density - 0.11) * 510) * Math.max(0, Math.min(1, (0.5 - d) * 10));
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  class Route {
    constructor(scene) {
      const noise = noiseField(8496);
      sea(scene, noise);
      for (let i = 0; i < 3; i++) island(scene, 'isle' + i, noise, 33 * i);
      clouds(scene, noise);
      this.sea = scene.add.tileSprite(0, 0, 1, 1, 'ocean').setOrigin(0).setDepth(-6);
      this.layers = [];
      // Coordinates are screen fractions, sizes are in world units.
      const add = (key, x, y, size, angle, depth, alpha = 1) => {
        const tile = scene.add.image(0, 0, key).setAngle(angle).setDepth(depth).setAlpha(alpha);
        this.layers.push({ tile, x, y, size, cloud: key === 'clouds' });
      };
      add('isle0', 0.085, 0.36, 564, 27, -5);
      add('isle1', 0.207, 0.58, 185, 13, -5);
      add('isle2', 0.248, 0.642, 89, -12, -5);
      add('isle1', 0.93, 0.86, 538, -22, -5);
      add('isle2', 0.78, 0.68, 142, -11, -5);
      add('isle2', 0.74, 0.025, 315, 52, -5);
      add('isle1', 0.58, -0.47, 278, 12, -5);
      add('isle2', 0.015, -0.73, 445, -15, -5);
      add('isle0', 0.98, -0.93, 546, 34, -5);
      add('isle1', 0.25, -1.22, 240, 72, -5);
      add('isle2', 0.65, -1.48, 164, -45, -5);
      add('clouds', 0.13, 0.86, 690, -29, -3, 0.69);
      add('clouds', 0.86, 0.34, 735, -22, -3, 0.66);
      add('clouds', 0.45, -0.07, 492, 13, -3, 0.38);
      add('clouds', 0.02, -0.48, 610, 23, -3, 0.71);
      add('clouds', 0.71, -0.89, 540, 164, -3, 0.57);
      add('clouds', 0.3, -1.32, 650, 23, -3, 0.51);
      this.offset = 0;
    }

    resize(w, h) {
      this.sea.setSize(w, h);
      this.w = w;
      this.h = h;
      for (const layer of this.layers) {
        const size = layer.size * Math.min(1.28, Math.max(0.59, w / 1240));
        layer.tile.setDisplaySize(size, size * (layer.cloud ? 0.625 : 1));
      }
      this.update(0);
    }

    update(dt) {
      this.offset += dt * 61;
      this.sea.tilePositionY = -this.offset;
      const span = 2.66 * this.h;
      for (const { tile, x, y, cloud } of this.layers) {
        const scroll = this.offset * (cloud ? 1.87 : 1);
        tile.x = x * this.w;
        tile.y = ((y * this.h + scroll + 4.16 * this.h) % span) - 1.5 * this.h;
      }
    }
  }
  return Route;
})();
