(function () {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  const STORE_KEY = "synth-breaker-best";
  const COLORS = ["#ec4899", "#f97316", "#eab308", "#22d3ee", "#a855f7"];
  let muted = false, paused = false, running = false;
  let score = 0, best = Number(localStorage.getItem(STORE_KEY) || 0), wave = 1, lives = 3, shake = 0;
  let audioCtx = null;
  const keys = { left: false, right: false };
  const paddle = { x: W / 2, y: H - 44, w: 120, h: 14 };
  let balls = [], bricks = [], particles = [], powerups = [];

  function beep(freq, dur, type) {
    if (muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "triangle";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function updateHud() {
    document.getElementById("score").textContent = String(score);
    document.getElementById("best").textContent = String(best);
    document.getElementById("wave").textContent = String(wave);
    document.getElementById("lives").textContent = String(lives);
  }

  function spawnWave() {
    bricks = [];
    const cols = Math.max(6, Math.min(12, Math.floor((W - 40) / 76)));
    const rows = Math.min(4 + wave, 8);
    const gap = 8;
    const bw = (W - 40 - gap * (cols - 1)) / cols;
    const bh = 22;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        bricks.push({
          x: 20 + c * (bw + gap),
          y: 72 + r * (bh + gap),
          w: bw, h: bh,
          color: COLORS[r % COLORS.length],
          hp: r < 1 && wave >= 2 ? 2 : 1,
        });
      }
    }
  }

  function spawnBall(stuck) {
    balls.push({
      x: paddle.x, y: paddle.y - 12,
      vx: (Math.random() > 0.5 ? 1 : -1) * 260,
      vy: -380 - wave * 18,
      r: 8, stuck: !!stuck, trail: []
    });
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 220;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.45 + Math.random() * 0.25, color });
    }
  }

  function startGame() {
    score = 0; wave = 1; lives = 3; paused = false; running = true;
    paddle.w = Math.max(96, Math.min(150, W * 0.16));
    paddle.x = W / 2; paddle.y = H - 44;
    balls = []; powerups = []; particles = [];
    spawnWave();
    spawnBall(false);
    updateHud();
    document.getElementById("overlay").classList.add("hidden");
  }

  function gameOver() {
    running = false;
    if (score > best) { best = score; localStorage.setItem(STORE_KEY, String(best)); }
    updateHud();
    const ov = document.getElementById("overlay");
    ov.querySelector("h1").textContent = "GAME OVER";
    ov.querySelector("p").textContent = `Score: ${score} · Wave: ${wave}`;
    ov.querySelector("#btn-start").textContent = "PLAY AGAIN";
    ov.classList.remove("hidden");
  }

  document.getElementById("btn-start").addEventListener("click", startGame);
  document.getElementById("btn-mute").addEventListener("click", (e) => {
    muted = !muted; e.target.textContent = muted ? "SFX OFF" : "SFX ON";
  });
  document.getElementById("btn-pause").addEventListener("click", (e) => {
    if (!running) return;
    paused = !paused; e.target.textContent = paused ? "RESUME" : "PAUSE";
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d") keys.right = true;
    if (e.key === " " && !running) startGame();
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d") keys.right = false;
  });
  canvas.addEventListener("mousemove", (e) => { paddle.x = e.clientX; });
  canvas.addEventListener("touchmove", (e) => {
    if (e.touches[0]) paddle.x = e.touches[0].clientX;
    e.preventDefault();
  }, { passive: false });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.033);
    last = now;
    if (running && !paused) update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    paddle.y = H - 44;
    if (keys.left) paddle.x -= 560 * dt;
    if (keys.right) paddle.x += 560 * dt;
    paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, paddle.x));
    if (shake > 0) shake = Math.max(0, shake - dt * 28);

    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 10) b.trail.shift();
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); beep(240, 0.05); }
      if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); beep(240, 0.05); }
      if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); beep(280, 0.05); }

      if (b.vy > 0 && b.y + b.r >= paddle.y - paddle.h / 2 && b.y - b.r <= paddle.y + paddle.h / 2 &&
          b.x >= paddle.x - paddle.w / 2 && b.x <= paddle.x + paddle.w / 2) {
        const hit = (b.x - paddle.x) / (paddle.w / 2);
        const speed = Math.min(Math.hypot(b.vx, b.vy) * 1.015, 760);
        b.vx = hit * speed * 0.78;
        b.vy = -Math.sqrt(Math.max(speed * speed - b.vx * b.vx, 25000));
        b.y = paddle.y - paddle.h / 2 - b.r;
        beep(360, 0.06, "square");
      }

      for (let j = bricks.length - 1; j >= 0; j--) {
        const br = bricks[j];
        if (b.x + b.r > br.x && b.x - b.r < br.x + br.w && b.y + b.r > br.y && b.y - b.r < br.y + br.h) {
          b.vy = -b.vy;
          br.hp--;
          burst(br.x + br.w / 2, br.y + br.h / 2, br.color, 12);
          shake = 5;
          beep(520 + (j % 6) * 40, 0.08, "sawtooth");
          if (br.hp <= 0) {
            bricks.splice(j, 1);
            score += 10 * wave;
            if (Math.random() < 0.14) powerups.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, vy: 150 });
          }
          if (score > best) { best = score; localStorage.setItem(STORE_KEY, String(best)); }
          updateHud();
          break;
        }
      }

      if (b.y - b.r > H) balls.splice(i, 1);
    }

    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (Math.abs(p.y - paddle.y) < 18 && Math.abs(p.x - paddle.x) < paddle.w / 2 + 12) {
        powerups.splice(i, 1);
        spawnBall(false);
        beep(740, 0.12, "triangle");
      } else if (p.y > H + 20) powerups.splice(i, 1);
    }

    if (balls.length === 0) {
      lives--;
      updateHud();
      if (lives <= 0) gameOver();
      else spawnBall(false);
    }
    if (bricks.length === 0 && running) {
      wave++;
      spawnWave();
      balls = [];
      spawnBall(false);
      updateHud();
      beep(880, 0.2, "triangle");
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = "#060714";
    ctx.fillRect(0, 0, W, H);

    // Subtle synth grid
    ctx.strokeStyle = "rgba(34,211,238,0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    for (const br of bricks) {
      ctx.fillStyle = br.color;
      ctx.shadowBlur = 12; ctx.shadowColor = br.color;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      if (br.hp > 1) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(br.x + 2, br.y + 2, br.w - 4, br.h - 4); }
    }
    ctx.shadowBlur = 0;

    for (const p of powerups) {
      ctx.fillStyle = "#facc15";
      ctx.shadowBlur = 10; ctx.shadowColor = "#facc15";
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = "#22d3ee";
    ctx.shadowBlur = 16; ctx.shadowColor = "#22d3ee";
    ctx.fillRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h);

    for (const b of balls) {
      b.trail.forEach((t, idx) => {
        ctx.fillStyle = `rgba(236,72,153,${idx / 18})`;
        ctx.beginPath(); ctx.arc(t.x, t.y, b.r * (idx / 11), 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = "#f8fafc";
      ctx.shadowBlur = 16; ctx.shadowColor = "#ec4899";
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  updateHud();
  requestAnimationFrame(loop);
})();
