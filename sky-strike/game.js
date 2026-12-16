(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const clamp = Phaser.Math.Clamp;
  const stages = ['碧潮群岛', '远洋航道', '风暴海峡'];
  const bosses = ['赤翼', '雷暴', '黑曜'];
  const weapons = ['VULCAN', 'SPREAD', 'PLASMA'];
  const scoreText = n => String(n).padStart(7, '0');
  const read = (key, fallback) => {
    try { return localStorage.getItem('sky.' + key) ?? fallback; }
    catch { return fallback; }
  };
  const save = (key, value) => {
    try { localStorage.setItem('sky.' + key, value); } catch { /* Private browsing */ }
  };

  class AudioBus {
    enabled = read('sound', 'yes') === 'yes';
    unlock() {
      if (!this.enabled || !window.AudioContext) return;
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(start, end, length, volume = .04, type = 'sine', delay = 0) {
      const ctx = this.ctx;
      if (!this.enabled || !ctx || ctx.state !== 'running') return;
      const wave = ctx.createOscillator(), amp = ctx.createGain();
      const t = ctx.currentTime + delay;
      wave.type = type;
      wave.frequency.setValueAtTime(start, t);
      wave.frequency.exponentialRampToValueAtTime(end, t + length);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(volume, t + .005);
      amp.gain.exponentialRampToValueAtTime(.0001, t + length);
      wave.connect(amp).connect(ctx.destination);
      wave.start(t);
      wave.stop(t + length);
    }
    blast(big) {
      this.tone(145, 27, big ? .82 : .3, big ? .22 : .085, 'triangle');
      this.tone(78, 18, big ? .6 : .18, big ? .085 : .03, 'sawtooth');
    }
    chime() {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, .22, .045, 'sine', .065 * i));
    }
  }

  class Battle extends Phaser.Scene {
    constructor() { super('battle'); }
    create() {
      const icon = SkyArt.build(this);
      document.querySelectorAll('#lives img').forEach(img => img.src = icon);
      this.audio = new AudioBus();
      this.best = Number(read('best', 0)) || 0;
      this.route = new SkyMap(this);
      this.shots = this.physics.add.group({ maxSize: 240 });
      this.missiles = this.physics.add.group({ maxSize: 80 });
      this.rounds = this.physics.add.group({ maxSize: 360 });
      this.fleet = this.physics.add.group();
      this.drops = this.physics.add.group();
      this.hero = this.physics.add.image(0, 0, 'hero').setDepth(7);
      this.exhaust = [-1, 1].map(() => this.add.image(0, 0, 'jet').setOrigin(.5, 0).setDepth(6));
      this.effects = this.add.group();
      this.keys = new Set();
      this.resize(this.scale.gameSize);
      this.scale.on('resize', this.resize, this);
      this.physics.add.overlap(this.shots, this.fleet, (shot, enemy) => {
        if (!shot.active || !enemy.active || enemy.y < 0) return;
        this.spark(shot.x, shot.y - 6 * this.unit, 3, 0x83edff);
        this.recycle(shot);
        this.damage(enemy, shot.damage || 1);
      });
      this.physics.add.overlap(this.missiles, this.fleet, (missile, enemy) => {
        if (!missile.active || !enemy.active || enemy.y < 0) return;
        this.explode(missile.x, missile.y, .42);
        this.recycle(missile);
        this.damage(enemy, missile.damage || 3);
      });
      this.physics.add.overlap(this.hero, this.rounds, (_, shot) => {
        this.recycle(shot);
        this.hit();
      });
      this.physics.add.overlap(this.hero, this.fleet, (_, enemy) => {
        if (!this.hit() || enemy.isBoss) return;
        this.removeEnemy(enemy);
      });
      this.physics.add.overlap(this.hero, this.drops, (_, drop) => this.pickup(drop));
      this.bindControls();
      this.reset(true);
    }

    resize({ width, height }) {
      if (!width || !height) return;
      const oldW = this.w || width, oldH = this.h || height;
      this.w = width;
      this.h = height;
      this.unit = clamp(Math.min(width / 480, height / 820), .54, 1.55);
      this.route.resize(width, height);
      for (const group of [this.shots, this.missiles, this.rounds, this.drops, this.fleet]) {
        for (const obj of group.getChildren()) {
          if (!obj.active) continue;
          obj.x *= width / oldW;
          obj.y *= height / oldH;
          if (obj.anchor != null) obj.anchor *= width / oldW;
          this.fit(obj);
          obj.body.updateFromGameObject();
        }
      }
      this.hero.x *= width / oldW;
      this.hero.y *= height / oldH;
      this.size(this.hero, 100, 100, .26, .38);
      this.hero.body.updateFromGameObject();
      this.drag = null;
    }

    size(obj, w, h, hitW, hitH) {
      obj.dims = [w, h, hitW, hitH];
      this.fit(obj);
      return obj;
    }
    fit(obj) {
      const [w, h, hitW, hitH] = obj.dims;
      obj.setDisplaySize(w * this.unit, h * this.unit);
      obj.body.setSize(obj.width * hitW, obj.height * hitH, true);
    }
    reset(demo = false) {
      this.tweens.killAll();
      this.tweens.resumeAll();
      this.effects.clear(true, true);
      this.clearField();
      this.cameras.main.resetFX();
      this.demo = demo;
      this.mode = 'play';
      this.score = 0;
      this.power = 1;
      this.weapon = 0;
      this.lives = 3;
      this.bombs = 3;
      this.elapsed = this.cooldown = this.immune = this.kills = this.bombLock = 0;
      this.missileCooldown = .9;
      this.drag = null;
      this.hero.enableBody(true, this.w / 2, this.h * .79, true, true).setAlpha(1).setAngle(0);
      this.exhaust.forEach(jet => jet.setVisible(true));
      this.physics.resume();
      $('overlay').hidden = true;
      $('notice').hidden = true;
      this.button('pause', 'pause', '暂停');
      this.startStage(0);
      this.opening();
      this.renderHud();
    }
    startStage(index) {
      this.stage = index;
      this.stageTime = this.wave = 0;
      this.nextWave = 2.5;
      this.phase = 'waves';
      $('stage').textContent = `STAGE 0${index + 1}`;
      $('area').textContent = stages[index];
      $('boss').hidden = true;
      if (index) this.message(`STAGE 0${index + 1}   ${stages[index]}`, 2);
    }
    opening() {
      const wide = this.w > this.h;
      const layout = wide ? [[.17,.19], [.27,.33], [.36,.21], [.63,.28], [.76,.16], [.83,.37], [.55,.12,1], [.41,.43]] :
        [[.18,.21], [.32,.33], [.73,.28], [.85,.15], [.52,.115,1], [.67,.45]];
      for (const [x, y, heavy] of layout) {
        const e = this.spawn(x, y, heavy, 0);
        e.age = x * 8;
        if (y > .2) this.aim(e, 1, .14 * this.h);
      }
      for (let y = this.hero.y - 66 * this.unit; y > this.h * .24; y -= 85 * this.unit) {
        this.volley(y);
      }
    }
    clearField() {
      this.fleet.getChildren().slice().forEach(e => this.removeEnemy(e));
      this.drops.clear(true, true);
      for (const group of [this.rounds, this.shots, this.missiles]) {
        group.getChildren().forEach(s => { if (s.active) this.recycle(s); });
      }
      this.boss = null;
    }
    takeOver() {
      this.audio.unlock();
      if (this.demo && this.mode === 'play') this.reset();
    }
    button(id, icon, label) {
      const el = $(id);
      el.querySelector('img').src = `icons/${icon}.svg`;
      el.dataset.tip = label;
      el.setAttribute('aria-label', label);
    }
    bindControls() {
      const canvas = this.game.canvas;
      canvas.setAttribute('draggable', 'false');
      const soundIcon = () => this.button('sound', this.audio.enabled ? 'volume-2' : 'volume-x', this.audio.enabled ? '关闭音效' : '开启音效');
      soundIcon();
      $('sound').onclick = () => {
        this.audio.enabled = !this.audio.enabled;
        save('sound', this.audio.enabled ? 'yes' : 'no');
        this.audio.unlock();
        this.audio.tone(660, 880, .13);
        soundIcon();
      };
      $('pause').onclick = $('resume').onclick = () => this.togglePause();
      $('restart').onclick = () => { this.audio.unlock(); this.reset(); };
      $('bomb').onclick = () => { this.takeOver(); this.bomb(); };
      if (!document.fullscreenEnabled) $('fullscreen').hidden = true;
      $('fullscreen').onclick = async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await $('game').requestFullscreen();
        } catch { this.message('无法进入全屏'); }
      };
      document.addEventListener('fullscreenchange', () => {
        const full = !!document.fullscreenElement;
        this.button('fullscreen', full ? 'minimize' : 'maximize', full ? '退出全屏' : '全屏');
      });
      const moveKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD'];
      window.addEventListener('keydown', e => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.code === 'Enter' && e.target.closest('button')) return;
        if (![...moveKeys, 'KeyP', 'Escape', 'Space', 'Enter'].includes(e.code)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (moveKeys.includes(e.code)) {
          this.takeOver();
          this.keys.add(e.code);
        } else if (e.code === 'Space') {
          this.takeOver();
          this.bomb();
        } else if (e.code === 'Enter' && this.mode === 'over') {
          this.reset();
        } else if (e.code === 'Enter' && this.demo && this.mode === 'play') this.takeOver();
        else this.togglePause();
      });
      window.addEventListener('keyup', e => this.keys.delete(e.code));
      canvas.addEventListener('pointerdown', e => {
        if (this.mode !== 'play' || this.drag || e.button !== 0) return;
        e.preventDefault();
        this.takeOver();
        canvas.setPointerCapture(e.pointerId);
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, targetX: this.hero.x, targetY: this.hero.y };
      });
      canvas.addEventListener('pointermove', e => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        e.preventDefault();
        d.targetX = clamp(d.targetX + (e.clientX - d.x) * 1.2, 32 * this.unit, this.w - 32 * this.unit);
        d.targetY = clamp(d.targetY + (e.clientY - d.y) * 1.2, 65 * this.unit, this.h - 48 * this.unit);
        d.x = e.clientX;
        d.y = e.clientY;
      });
      const releaseDrag = e => {
        if (!this.drag || (e.pointerId != null && this.drag.id !== e.pointerId)) return;
        const id = this.drag.id;
        this.drag = null;
        if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
      };
      canvas.addEventListener('pointerup', releaseDrag);
      canvas.addEventListener('pointercancel', releaseDrag);
      canvas.addEventListener('lostpointercapture', releaseDrag);
      window.addEventListener('pointerup', releaseDrag);
      window.addEventListener('pointercancel', releaseDrag);
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('dragstart', e => e.preventDefault());
      const blur = () => {
        this.keys.clear();
        this.drag = null;
        if (!this.demo && this.mode === 'play') this.togglePause();
      };
      window.addEventListener('blur', blur);
      document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); });
    }
    togglePause() {
      if (this.mode === 'over') return;
      const paused = this.mode === 'play';
      this.mode = paused ? 'paused' : 'play';
      this.drag = null;
      this.keys.clear();
      if (paused) {
        this.physics.pause();
        this.tweens.pauseAll();
        this.showPanel('PAUSED', '游戏暂停', true);
      } else {
        this.physics.resume();
        this.tweens.resumeAll();
        $('overlay').hidden = true;
      }
      this.button('pause', paused ? 'play' : 'pause', paused ? '继续' : '暂停');
    }
    showPanel(caption, title, resume) {
      $('caption').textContent = caption;
      $('title').textContent = title;
      $('total').textContent = scoreText(this.score);
      $('resume').hidden = !resume;
      $('overlay').hidden = false;
    }
    finish(won) {
      this.mode = 'over';
      this.physics.pause();
      this.keys.clear();
      $('notice').hidden = true;
      this.showPanel(won ? 'MISSION CLEAR' : 'GAME OVER', won ? '全线通关' : '任务结束', false);
      if (won) this.audio.chime();
    }
    renderHud() {
      if (!this.demo && this.score > this.best) {
        this.best = this.score;
        save('best', this.best);
      }
      $('score').textContent = scoreText(this.score);
      $('best').textContent = scoreText(this.best);
      $('weapon').textContent = weapons[this.weapon];
      $('level').textContent = `LV.${this.power}`;
      $('stock').textContent = this.bombs;
      $('bomb').disabled = !this.bombs;
      document.querySelectorAll('#lives img').forEach((img, i) => img.classList.toggle('lost', i >= this.lives));
      document.querySelectorAll('#pips i').forEach((el, i) => el.classList.toggle('on', i < this.power));
    }
    message(text, seconds = 1.35) {
      $('notice').textContent = text;
      $('notice').hidden = false;
      this.noticeUntil = this.elapsed + seconds;
    }

    spawn(x, y, heavy = false, pattern = 0, boss = false) {
      const key = boss ? 'flagship' : heavy ? 'heavy' : 'enemy';
      const e = this.fleet.create(x * this.w, y * this.h, key).setAngle(180).setDepth(boss ? 4 : 2);
      const span = boss ? 300 : heavy ? 145 : 76;
      this.size(e, span, heavy ? span * 116 / 180 : span, .72, .62);
      e.heavy = !!heavy;
      e.isBoss = boss;
      e.pattern = pattern;
      e.anchor = e.x;
      e.age = 0;
      e.hp = e.full = boss ? 200 + 100 * this.stage : heavy ? 13 + this.stage * 3 : 3 + this.stage;
      e.fire = .6 + Math.random() * 1.25;
      e.salvo = 0;
      e.jet = this.add.image(e.x, e.y, 'jetRed').setOrigin(.5, 0).setAngle(180).setDepth(1);
      return e;
    }
    removeEnemy(e) {
      e.jet.destroy();
      e.destroy();
    }
    formation() {
      const n = this.wave++;
      const count = clamp(Math.floor(this.w / (108 * this.unit)), 3, 7);
      const mode = n % 5;
      if (mode === 2 || mode === 4) {
        const side = mode === 2 ? 1 : -1;
        for (let i = 0; i < Math.min(count + 1, 6); i++) {
          this.spawn(.5 - side * (.37 - .04 * i), -.06 - i * .102, false, side);
        }
      } else {
        const offset = (n % 2 ? -1 : 1) * .04;
        for (let i = 0; i < count; i++) {
          const x = (i + .5) / count;
          this.spawn(x + offset, -.07 - Math.abs(.5 - x) * .38, mode === 1 && i === Math.floor(count / 2), mode === 3 ? 2 : 0);
        }
      }
      this.nextWave = this.stageTime + (this.demo ? 2.35 : 2.8 - this.stage * .27);
    }
    fly(e, dt) {
      const t = e.age += dt;
      const u = this.unit;
      const pace = this.demo ? .72 : 1 + this.stage * .12;
      let vx = 0, vy = this.h * (e.heavy ? .087 : .155) * pace;
      if (e.isBoss) {
        const margin = 155 * u;
        const dest = this.w / 2 + Math.sin(t * .91) * (this.w / 2 - margin) * .84;
        vx = (dest - e.x) * 3;
        vy = (Math.max(this.h * .218, 145 * u) + 22 * u * Math.sin(t * 1.6) - e.y) * 1.65;
      } else if (Math.abs(e.pattern) === 1) {
        vx = this.w * e.pattern * .138 * pace;
      } else {
        const range = Math.min(this.w * .075, 72 * u);
        vx = (e.anchor + Math.sin(t * (e.pattern ? 2 : 1.2)) * range - e.x) * 3;
      }
      e.setVelocity(vx, vy);
      const tilt = clamp(vx / this.w * 100, -22, 22);
      e.setAngle(180 - tilt);
      const length = e.displayHeight * .36;
      e.jet.setPosition(e.x - Math.sin(Phaser.Math.DegToRad(tilt)) * length, e.y - length)
        .setAngle(e.angle).setDisplaySize(e.displayWidth * .15, e.displayHeight * (.42 + Math.sin(t * 41) * .06));
      if (e.y > this.h + e.displayHeight || e.x < -e.displayWidth || e.x > this.w + e.displayWidth) {
        this.removeEnemy(e);
        return;
      }
      e.fire -= dt;
      if (e.fire <= 0 && e.y > 50 * u && e.y < this.h * .77) {
        if (e.isBoss) this.bossAttack(e);
        else {
          this.aim(e, e.heavy ? 3 + 2 * this.stage : 1);
          e.fire = (e.heavy ? 1.75 : 3.6) / pace;
        }
      }
    }
    bossAttack(e) {
      const fast = e.hp < e.full * .45;
      const n = e.salvo++;
      if (n % 3 === 0) {
        this.aim(e, 5 + this.stage * 2);
      } else {
        const count = 12 + this.stage * 3;
        for (let i = 0; i <= count; i++) {
          const angle = (i / count - .5) * 3.05 + (n % 2 ? .09 : -.09);
          this.enemyShot(e.x, e.y + e.displayHeight * .23, angle, this.h * .25);
        }
      }
      e.fire = (fast ? .71 : 1.05) - this.stage * .08;
    }
    aim(e, count, ahead = 0) {
      const base = Math.atan2(this.hero.x - e.x, Math.max(this.hero.y - e.y, this.h * .3));
      for (let i = 0; i < count; i++) {
        const angle = base + (i - (count - 1) / 2) * .235;
        this.enemyShot(e.x + ahead * Math.sin(angle), e.y + 22 * this.unit + ahead * Math.cos(angle), angle, this.h * (this.demo ? .211 : .31 + this.stage * .035));
      }
    }
    enemyShot(x, y, angle, speed) {
      const s = this.rounds.get(x, y, 'bullet');
      if (!s) return;
      s.enableBody(true, x, y, true, true).setDepth(5);
      this.size(s, 24, 24, .47, .47);
      s.damage = 0;
      s.setVelocity(Math.sin(angle) * speed, Math.cos(angle) * speed);
    }
    recycle(s) { s.disableBody(true, true); }
    volley(y) {
      if (this.weapon === 0) {
        const spread = [[-13, 0], [13, 0]];
        if (this.power >= 2) spread.push([0, 0]);
        if (this.power >= 3) spread.push([-27, -.14], [27, .14]);
        if (this.power >= 4) spread.push([-35, -.27], [35, .27]);
        if (this.power >= 5) spread.push([-18, -.065], [18, .065]);
        for (const [dx, slope] of spread) {
          this.playerShot(this.hero.x + dx * this.unit, y, slope ? 'tracer' : 'vulcan', slope, 1, 19, 49);
        }
      } else if (this.weapon === 1) {
        const count = 3 + Math.floor((this.power - 1) * 1.25);
        for (let i = 0; i < count; i++) {
          const slope = (i - (count - 1) / 2) * .12;
          this.playerShot(this.hero.x, y, 'tracer', slope, 1, 19, 49);
        }
      } else {
        const count = this.power >= 4 ? 3 : this.power >= 2 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const dx = (i - (count - 1) / 2) * 24;
          this.playerShot(this.hero.x + dx * this.unit, y, 'plasma', 0, 2, 28, 70);
        }
      }
    }
    playerShot(x, y, key, slope, damage, width, height) {
      const s = this.shots.get(x, y, key);
      if (!s) return;
      s.setTexture(key).enableBody(true, x, y, true, true).setDepth(4).setRotation(slope);
      this.size(s, width, height, .48, .69);
      s.damage = damage;
      s.setVelocity(this.h * slope * 1.02, -this.h * (key === 'plasma' ? .82 : 1.02));
    }
    launchMissiles() {
      if (this.power < 3) return;
      for (const side of [-1, 1]) {
        const x = this.hero.x + side * 22 * this.unit;
        const missile = this.missiles.get(x, this.hero.y - 18 * this.unit, 'missile');
        if (!missile) return;
        missile.setTexture('missile').enableBody(true, x, this.hero.y - 18 * this.unit, true, true).setDepth(5);
        this.size(missile, 18, 36, .52, .7);
        missile.speed = this.h * .58;
        missile.turn = 2.8;
        missile.damage = 3;
        missile.target = this.closestEnemy(missile.x, missile.y);
        missile.setRotation(0).setVelocity(side * this.h * .18, -missile.speed);
      }
    }
    closestEnemy(x, y) {
      let best = null, distance = Infinity;
      for (const enemy of this.fleet.getChildren()) {
        if (!enemy.active || enemy.y < 0) continue;
        const d = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
        if (d < distance) { distance = d; best = enemy; }
      }
      return best;
    }
    guideMissiles(dt) {
      for (const missile of this.missiles.getChildren()) {
        if (!missile.active) continue;
        const target = missile.target?.active ? missile.target : this.closestEnemy(missile.x, missile.y);
        if (!target) continue;
        missile.target = target;
        const desired = Phaser.Math.Angle.Between(missile.x, missile.y, target.x, target.y);
        const current = Math.atan2(missile.body.velocity.y, missile.body.velocity.x);
        const delta = Phaser.Math.Angle.Wrap(desired - current);
        const angle = current + clamp(delta, -missile.turn * dt, missile.turn * dt);
        missile.setVelocity(Math.cos(angle) * missile.speed, Math.sin(angle) * missile.speed).setRotation(angle + Math.PI / 2);
      }
    }
    drop(x, y, key) {
      const d = this.drops.create(x, y, key).setDepth(5);
      this.size(d, 48, 48, 1.15, 1.15);
      d.setVelocity(34 * this.unit, this.h * .117);
    }
    pickup(d) {
      if (this.demo) return;
      const power = d.texture.key === 'P';
      let bonus = false;
      if (power && this.power < 5) this.power++;
      else if (power) {
        this.weapon = (this.weapon + 1) % weapons.length;
        this.message(`武器切换  ${weapons[this.weapon]}`);
      }
      else if (!power && this.bombs < 5) this.bombs++;
      else bonus = true;
      d.destroy();
      this.score += bonus ? 1000 : 250;
      this.audio.chime();
      if (!power || this.power < 5) this.message(bonus ? '+1,000' : power ? `火力升级  LV.${this.power}` : '炸弹 +1');
      this.renderHud();
    }
    damage(e, amount) {
      e.hp -= amount;
      if (e.isBoss) $('boss').querySelector('i').style.transform = `scaleX(${Math.max(0, e.hp / e.full)})`;
      if (e.hp > 0) {
        e.setTintFill(0xfff3cb);
        e.flashEnd = this.elapsed + .045;
        return;
      }
      const { x, y, isBoss, heavy } = e;
      this.explode(x, y, isBoss ? 2.8 : heavy ? 1.55 : 1);
      this.removeEnemy(e);
      this.score += isBoss ? 15000 : heavy ? 900 : 150;
      this.kills++;
      if (isBoss) {
        this.boss = null;
        for (const group of [this.rounds, this.missiles]) {
          group.getChildren().forEach(s => { if (s.active) this.recycle(s); });
        }
        $('boss').hidden = true;
        this.phase = 'clear';
        this.transitionAt = this.elapsed + 2.6;
        this.message('区域肃清   +15,000', 2.25);
        this.immune = 3;
        this.cameras.main.shake(400, .009);
      } else if (!this.demo && y > 0 && (heavy || this.kills % 8 === 3)) {
        this.drop(x, y, heavy || this.kills % 24 !== 19 ? 'P' : 'B');
      }
      this.renderHud();
    }
    hit() {
      if (this.demo || this.immune > 0 || this.mode !== 'play') return false;
      this.lives--;
      this.immune = 2.6;
      this.power = Math.max(1, this.power - 1);
      this.explode(this.hero.x, this.hero.y, 1.8);
      this.cameras.main.shake(240, .007);
      this.renderHud();
      if (!this.lives) {
        this.hero.setVisible(false);
        this.exhaust.forEach(jet => jet.setVisible(false));
        this.finish(false);
      }
      return true;
    }
    bomb() {
      if (!this.bombs || this.bombLock > 0 || this.mode !== 'play' || this.phase === 'clear') return;
      this.bombs--;
      this.bombLock = .8;
      this.immune = Math.max(this.immune, 1.3);
      this.rounds.getChildren().forEach(s => { if (s.active) this.recycle(s); });
      this.fleet.getChildren().slice().forEach(e => {
        if (e.y >= 0) this.damage(e, e.isBoss ? 35 : 100);
      });
      this.cameras.main.flash(330, 168, 240, 255);
      this.cameras.main.shake(240, .005);
      const ring = this.add.circle(this.hero.x, this.hero.y, 32 * this.unit).setStrokeStyle(4, 0xcbfaff).setDepth(9);
      this.fade(ring, { scale: Math.hypot(this.w, this.h) / (32 * this.unit), duration: 550 });
      this.audio.blast(true);
      this.renderHud();
    }
    fade(obj, options) {
      this.effects.add(obj);
      this.tweens.add({ targets: obj, ...options, alpha: 0, ease: 'Quad.Out', onComplete: () => obj.destroy() });
    }
    spark(x, y, count, tint) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = this.unit * (10 + Math.random() * (count > 4 ? 72 : 21));
        const s = this.add.image(x, y, 'spark').setDisplaySize(5 * this.unit, 17 * this.unit).setTint(tint).setDepth(8).setRotation(-a);
        this.fade(s, { x: x + Math.sin(a) * dist, y: y + Math.cos(a) * dist, duration: count > 4 ? 450 : 160 });
      }
    }
    explode(x, y, weight) {
      if (!this.demo) this.audio.blast(weight > 1.5);
      const diameter = 155 * weight * this.unit;
      const flare = this.add.image(x, y, 'flare').setDepth(8).setDisplaySize(diameter * .45, diameter * .45);
      this.fade(flare, { scale: diameter / flare.width, duration: 430 });
      this.spark(x, y, Math.round(13 * weight), 0xffb240);
    }

    pilot(dt) {
      const p = this.hero, u = this.unit, d = this.drag;
      let dx = 0, dy = 0;
      if (this.demo) {
        dx = this.w * (.5 + .19 * Math.sin(this.elapsed * .84) + .08 * Math.sin(this.elapsed * 1.47)) - p.x;
        dy = this.h * (.79 + .04 * Math.sin(this.elapsed * 1.42)) - p.y;
      } else if (d) {
        dx = d.targetX - p.x;
        dy = d.targetY - p.y;
      } else {
        const down = (a, b) => Number(this.keys.has(a) || this.keys.has(b));
        dx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
        dy = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp');
        const speed = Math.max(420 * u, this.w * .48) * dt / (Math.hypot(dx, dy) || 1);
        dx *= speed;
        dy *= speed;
      }
      p.x = clamp(p.x + dx, 32 * u, this.w - 32 * u);
      p.y = clamp(p.y + dy, 65 * u, this.h - 48 * u);
      p.body.updateFromGameObject();
      const tilt = clamp(dx * 1.2 / u, -12, 12);
      p.angle += (tilt - p.angle) * Math.min(1, dt * 13);
      p.setAlpha(this.immune > 0 && Math.floor(this.elapsed * 13) % 2 ? .42 : 1);
      const bank = p.rotation;
      this.exhaust.forEach((jet, i) => {
        const x = (i ? 1 : -1) * 12 * u;
        jet.setPosition(p.x + x * Math.cos(bank) - 30 * u * Math.sin(bank), p.y + x * Math.sin(bank) + 30 * u * Math.cos(bank))
          .setDisplaySize(20 * u, (62 + 9 * Math.sin(this.elapsed * 50 + i)) * u).setRotation(bank).setAlpha(p.alpha);
      });
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.cooldown += .117 - this.power * .004;
        this.volley(p.y - 40 * u);
        if (!this.demo) this.audio.tone(810, 150, .085, .015, 'triangle');
      }
      this.missileCooldown -= dt;
      if (!this.demo && this.missileCooldown <= 0) {
        this.launchMissiles();
        this.missileCooldown = Math.max(.72, 1.45 - this.power * .08);
      }
    }
    progress() {
      if (this.phase === 'waves') {
        if (!this.demo && this.stageTime >= 33 + 4 * this.stage) {
          this.phase = 'warning';
          this.transitionAt = this.elapsed + 2.8;
          this.message('警报   敌方旗舰接近', 2.65);
          this.audio.tone(230, 440, .65, .067, 'triangle');
        } else if (this.stageTime >= this.nextWave) this.formation();
      } else if (this.phase === 'warning' && this.elapsed >= this.transitionAt) {
        this.phase = 'boss';
        this.boss = this.spawn(.5, -.15, true, 0, true);
        $('boss-name').textContent = bosses[this.stage];
        $('boss').querySelector('i').style.transform = 'scaleX(1)';
        $('boss').hidden = false;
      } else if (this.phase === 'clear' && this.elapsed >= this.transitionAt) {
        if (this.stage === stages.length - 1) this.finish(true);
        else {
          this.startStage(this.stage + 1);
          this.bombs = Math.min(5, this.bombs + 1);
          this.renderHud();
          this.formation();
        }
      }
    }
    update(_, delta) {
      if (this.mode !== 'play') return;
      const dt = Math.min(delta / 1000, .05);
      this.elapsed += dt;
      this.stageTime += dt;
      this.immune -= dt;
      this.bombLock -= dt;
      if (this.elapsed > this.noticeUntil) $('notice').hidden = true;
      this.route.update(dt);
      this.progress();
      if (this.mode !== 'play') return;
      this.pilot(dt);
      this.guideMissiles(dt);
      for (const e of this.fleet.getChildren().slice()) {
        if (e.flashEnd && this.elapsed >= e.flashEnd) { e.clearTint(); e.flashEnd = 0; }
        this.fly(e, dt);
      }
      for (const group of [this.shots, this.missiles, this.rounds]) {
        for (const s of group.getChildren()) {
          if (s.active && (s.y < -45 || s.y > this.h + 45 || s.x < -35 || s.x > this.w + 35)) this.recycle(s);
        }
      }
      for (const d of this.drops.getChildren().slice()) {
        if (d.y > this.h + 35) d.destroy();
        else if (d.x < 23 * this.unit || d.x > this.w - 23 * this.unit) d.setVelocityX((d.x < this.w / 2 ? 34 : -34) * this.unit);
      }
    }
  }

  new Phaser.Game({
    type: Phaser.CANVAS, parent: 'world', backgroundColor: '#087699',
    render: { clearBeforeRender: true, antialias: true },
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
    audio: { noAudio: true }, scene: Battle, banner: false
  });
})();
