/* Original top-down airframes. Coordinates are relative to the aircraft centre. */
const SkyArt = (() => {
  function texture(scene, key, w, h, draw, scale = 2) {
    const tex = scene.textures.createCanvas(key, w * scale, h * scale);
    const c = tex.context;
    c.save();
    c.scale(scale, scale);
    c.translate(w / 2, h / 2);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    draw(c);
    c.restore();
    tex.refresh();
    return tex;
  }

  function gradient(c, x, y, x2, y2, colors) {
    const g = c.createLinearGradient(x, y, x2, y2);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  function shape(c, d, fill, stroke, weight = 1) {
    const path = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(path); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(path); }
  }

  function mirror(c, draw) {
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      draw(side);
      c.restore();
    }
  }

  function glow(c, x, y, r, colors) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function fighter(c, player) {
    const edge = '#091e39';
    const paint = player ? ['#65efff', '#1d91ff', '#1746c7', '#0b2372'] : ['#ffa55e', '#ff4a33', '#d51324', '#660e26'];
    const metal = gradient(c, -10, 0, 10, 0, ['#415577', '#d8effa', '#ffffff', '#859fbe', '#304260']);
    const enamel = gradient(c, -9, 0, 9, 0, paint);
    const trim = player ? '#ffd144' : '#ffce63';
    const glass = gradient(c, -5, -15, 7, 1, ['#ddffff', '#39eaff', '#138dce', '#082245', '#020e29']);
    mirror(c, side => {
      const steel = gradient(c, 10, -15, 42, 19, side > 0 ? ['#a9c9ec', '#fcffff', '#7992af'] : ['#fbffff', '#d5eeff', '#90b0d7']);
      const panel = gradient(c, 28, -13, 17, 26, paint);
      shape(c, 'M4 14L13 15L29 30L29 35L9 32L4 37Z', panel, edge, 1.8);
      shape(c, 'M10 18L27 30L15 29Z', steel);
      shape(c, 'M26 28L29 30V34L26 33Z', trim);
      shape(c, 'M8 -22L16 -12L45 7L47 19L19 15L8 21Z', player ? steel : panel, edge, 2);
      shape(c, 'M10 -18L44 7L39 8L12 -9Z', player ? '#ffffff' : '#ff9772');
      shape(c, 'M18 -7L33 3L28 14L17 12Z', player ? panel : steel, edge, .8);
      shape(c, 'M20 -3L31 4L30 7L20 1Z', player ? '#42c9ff' : '#596a88');
      shape(c, 'M36 2L45 8L46 18L32 16Z', panel, edge, .9);
      shape(c, 'M41 6L44 8L45 17L41 16Z', trim);
      shape(c, 'M20 10L45 16M34 7L37 8M7 -7L14 -3', null, '#1e3557', .8);
      shape(c, 'M24 3L25 -12L27 -16L29 -11L30 5L27 11Z', metal, edge, 1.4);
      shape(c, 'M26 -13L27 -19L28 -13V-8H26Z', '#344866', edge, .8);
      shape(c, 'M25 -4H29V0H25Z', paint[1]);
      shape(c, 'M7 18L17 18L16 32H8Z', '#26304d', edge, 2);
      shape(c, 'M8 26H16L15 30H9Z', '#94acc4');
      shape(c, 'M8 31H16', null, player ? '#9dffff' : '#ffc379', 2.2);
      shape(c, 'M7 -22L12 -19L19 -4L18 21L15 26L7 23Z', panel, edge, 1.5);
      shape(c, 'M11 -16L16 -5L16 16L12 20L10 2Z', player ? steel : '#ff7d58');
      shape(c, 'M13 -6L17 -3L17 3L13 1Z', edge);
      shape(c, 'M13 7L16 8M13 10L16 11M13 13L16 14', null, '#23436a', .9);
    });
    shape(c, 'M0 -47Q7 -41 9 -23L11 4L7 24L0 37L-7 24L-11 4L-9 -23Q-7 -41 0 -47Z', player ? metal : enamel, edge, 1.8);
    shape(c, 'M0 -46L-4 -34L0 -31L4 -34Z', trim);
    shape(c, 'M0 -32Q9 -18 8 -2L0 19L-8 -2Q-9 -18 0 -32Z', enamel, edge, 1);
    shape(c, 'M0 -25Q7 -21 6 -8L4 -3L0 1L-4 -3L-6 -8Q-7 -21 0 -25Z', glass, '#071635', 1.5);
    shape(c, 'M-4 -12Q-4 -20 0 -22', null, '#e0ffff', 1.5);
    shape(c, 'M-5 -6L0 -3L5 -6M-6 3L0 7L6 3', null, player ? '#71dfff' : '#ffd4a0', 1.2);
    shape(c, 'M0 9L5 21L0 38L-5 21Z', enamel, edge, 1.2);
    shape(c, 'M0 10L1 26L0 35L-1 24Z', '#f7feff');
    if (!player) shape(c, 'M-7 11L0 16L7 11L6 16L0 21L-6 16Z', '#ffe7b5');
  }

  function heavy(c, boss) {
    const edge = '#150f25';
    const red = gradient(c, 0, -35, 0, 41, ['#ff9b68', '#e63232', '#940e29', '#480d26']);
    const alloy = gradient(c, 0, -24, 0, 26, ['#e5f1f6', '#66748d', '#263953', '#121827']);
    const gold = '#ffbd45';
    mirror(c, () => {
      shape(c, 'M6 22L43 29L54 41L52 45L7 39Z', red, edge, 2.8);
      shape(c, 'M10 -29L33 -19L74 1L85 24L79 30L35 19L13 24Z', alloy, edge, 3);
      shape(c, 'M18 -23L72 3L79 18L40 8L18 0Z', red, edge, 1.5);
      shape(c, 'M64 0L71 4L78 19L72 17Z', gold);
      shape(c, 'M12 -27L22 -32L29 -16L29 21L24 36H13L10 16Z', red, edge, 2.5);
      shape(c, 'M14 9H26L25 29H15Z', alloy, edge, 1.4);
      shape(c, 'M16 14H24M16 18H24M16 22H24', null, '#020819', 2);
      shape(c, 'M15 34H24', null, '#ffdc76', 3);
      shape(c, 'M42 -15L45 -28H51L55 -14L56 14L51 24H44L39 10Z', alloy, edge, 2);
      shape(c, 'M41 -12L48 -17L54 -12V9L48 17L41 8Z', red, edge, 1.5);
      shape(c, 'M43 -10L48 -12L53 -10L52 -4L48 -1L44 -4Z', '#ffb32f', edge, 1.5);
      shape(c, 'M42 2L48 6L54 2M42 6L48 10L54 6', null, '#ff8761', 1.6);
      if (boss) {
        shape(c, 'M64 -10L71 -29L77 -17L81 32L72 40L62 29Z', alloy, edge, 2);
        shape(c, 'M65 3L72 -10L79 4L77 24L72 30L65 25Z', red, edge, 2);
        shape(c, 'M67 6L72 1L77 6V14L72 11L67 14Z', gold);
      }
    });
    shape(c, 'M0 -55L10 -40L17 -8L12 25L0 44L-12 25L-17 -8L-10 -40Z', red, edge, 3);
    shape(c, 'M0 -41L9 -23L10 -10L0 -1L-10 -10L-9 -23Z', alloy, edge, 2);
    shape(c, 'M0 -35L6 -22L7 -13L0 -8L-7 -13L-6 -22Z', '#43bcdc', edge, 1.8);
    shape(c, 'M-10 6L0 13L10 6L8 16L0 22L-8 16Z', gold, edge, 1.3);
    if (boss) glow(c, 0, -15, 23, ['#ffffff', '#ffb128', '#ff300a88', '#ff000000']);
  }

  function effects(scene) {
    for (const [key, warm] of [['laser', false], ['tracer', true]]) {
      texture(scene, key, 22, 54, c => {
        const tone = warm ? '#ff4a14' : '#00cbff';
        c.shadowBlur = 10;
        c.shadowColor = tone;
        shape(c, 'M0 -23Q8 -17 0 26Q-8 -17 0 -23', gradient(c, 0, -23, 0, 25, ['#fff', tone, tone + '00']), tone + '70');
        shape(c, 'M0 -22Q4 -17 0 14Q-4 -17 0 -22', '#ffffff');
      });
      texture(scene, warm ? 'jetRed' : 'jet', 28, 74, c => {
        const tone = warm ? '#ff5511' : '#00bfff';
        shape(c, 'M-6 -35Q-10 -25 0 36Q10 -25 6 -35Z', gradient(c, 0, -35, 0, 36, ['#fff', tone, tone + '33', tone + '00']));
        shape(c, 'M-4 -35L0 1L4 -35Z', gradient(c, 0, -35, 0, 1, ['#fff', '#ffffff00']));
        glow(c, 0, -24, 13, ['#fff', tone + 'cc', tone + '00']);
      });
    }
    texture(scene, 'vulcan', 20, 48, c => {
      c.shadowBlur = 11;
      c.shadowColor = '#ffb21c';
      shape(c, 'M0 -23Q7 -14 0 24Q-7 -14 0 -23', gradient(c, 0, -23, 0, 24, ['#fff', '#ffe36b', '#ff8b13', '#ff2a0000']), '#ffb21c');
      shape(c, 'M0 -21Q3 -13 0 14Q-3 -13 0 -21', '#fff8d2');
    });
    texture(scene, 'plasma', 30, 78, c => {
      c.shadowBlur = 16;
      c.shadowColor = '#23eaff';
      glow(c, 0, 0, 24, ['#ffffff', '#43eaffaa', '#00a9ff22', '#00a9ff00']);
      shape(c, 'M0 -38Q10 -20 6 0Q10 20 0 38Q-10 20 -6 0Q-10 -20 0 -38Z', '#dfffff', '#36eaff', 1.4);
      shape(c, 'M0 -32Q4 -12 2 0Q4 12 0 32Q-4 12 -2 0Q-4 -12 0 -32Z', '#fff');
    });
    texture(scene, 'missile', 24, 44, c => {
      c.shadowBlur = 9;
      c.shadowColor = '#ff6b2a';
      shape(c, 'M0 -21L7 -9L6 11L3 17L0 21L-3 17L-6 11L-7 -9Z', gradient(c, -6, -8, 7, 12, ['#ffe8a8', '#ff7a31', '#b91e31']), '#5b1724', 1.2);
      shape(c, 'M0 -15L3 -6L2 10L0 15L-2 10L-3 -6Z', '#fff4b5');
      shape(c, 'M-7 3L-12 11L-4 9M7 3L12 11L4 9', null, '#ffbb43', 2);
    });
    texture(scene, 'bullet', 30, 30, c => {
      glow(c, 0, 0, 15, ['#fff', '#ffcc20', '#ff5614af', '#ff240000']);
      glow(c, 0, 0, 7.5, ['#fff', '#ffffd6', '#ffda38', '#ff3a11', '#a41025']);
    });
    texture(scene, 'flare', 80, 80, c => glow(c, 0, 0, 40, ['#fff', '#ffe985', '#ff7a19ae', '#ff381537', '#ff371200']));
    texture(scene, 'spark', 10, 26, c => shape(c, 'M0 -12L3 -4L0 12L-3 -4Z', '#ffea8a'));
    for (const key of ['P', 'B']) {
      texture(scene, key, 50, 50, c => {
        const tone = key === 'P' ? '#ff8a13' : '#07cee1';
        glow(c, 0, 0, 25, ['#fff', tone, tone + '00']);
        shape(c, 'M0 -18L16 -9V9L0 18L-16 9V-9Z', '#0a2538', '#fff', 2);
        shape(c, 'M0 -15L13 -7V7L0 15L-13 7V-7Z', tone, '#0008');
        c.fillStyle = 'white'; c.font = 'italic 900 21px Arial';
        c.textAlign = 'center'; c.fillText(key, -1, 7);
      });
    }
  }

  function build(scene) {
    const hero = texture(scene, 'hero', 100, 100, c => fighter(c, true));
    texture(scene, 'enemy', 100, 100, c => fighter(c, false));
    texture(scene, 'heavy', 180, 116, c => heavy(c, false));
    texture(scene, 'flagship', 180, 116, c => heavy(c, true), 3);
    effects(scene);
    return hero.canvas.toDataURL();
  }

  return { build };
})();
