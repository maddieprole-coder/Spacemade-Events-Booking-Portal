/* Seasonal FX - vector-drawn effects over Home Assistant dashboards.
 * Every shape is drawn at the size it is shown and at the screen's real pixel
 * density, so nothing is ever scaled up. No images, no libraries. */
(() => {
  if (window.seasonalFx) return;

  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[(Math.random() * list.length) | 0];
  const DASHBOARDS = ["lovelace", "home", "light", "climate", "security", "energy"];

  let canvas, ctx, W = 0, H = 0, dpr = 1, dark = true;
  let quality = 1; // lowered on slow screens: fewer objects, never fewer pixels

  /* ---------- drawing helpers ---------- */

  // Draw once to an off-screen canvas centred on 0,0. Size is in CSS pixels.
  function sprite(size, draw) {
    const c = document.createElement("canvas");
    c.width = c.height = Math.max(1, Math.ceil(size * dpr));
    const g = c.getContext("2d");
    g.scale(c.width / size, c.height / size);
    g.translate(size / 2, size / 2);
    draw(g, size / 2);
    return { c, size };
  }

  function stamp(s, x, y, { rot = 0, sx = 1, sy = 1, alpha = 1 } = {}) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(s.c, -s.size / 2, -s.size / 2, s.size, s.size);
    ctx.restore();
  }

  const glow = (size, rgb, core = 0.9) =>
    sprite(size, (g, r) => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, `rgba(${rgb},${core})`);
      f.addColorStop(0.25, `rgba(${rgb},${core * 0.45})`);
      f.addColorStop(0.6, `rgba(${rgb},${core * 0.1})`);
      f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
    });

  // Out-of-focus disc, as a camera would show something close to the lens.
  const bokeh = (size, rgb, a) =>
    sprite(size, (g, r) => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, `rgba(${rgb},${a})`);
      f.addColorStop(0.55, `rgba(${rgb},${a * 0.8})`);
      f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
    });

  /* ---------- drifting objects, shared by most effects ---------- */

  // spec: make() -> {s, vy, sway, spin, flip, alpha}; negative vy rises.
  function drift(base, make) {
    const items = [];
    const spawn = (anywhere) => {
      const p = {
        x: rand(-0.05, 1.05) * W, phase: rand(0, TAU), rot: rand(0, TAU),
        freq: rand(0.4, 1), spin: 0, flip: 0, sway: 10, alpha: 1, wind: 0, ...make(),
      };
      const edge = p.s.size;
      p.y = anywhere ? rand(-edge, H + edge) : p.vy > 0 ? -edge : H + edge;
      return p;
    };
    return (dt, t, amount) => {
      const want = Math.round(base * amount * Math.min(2.2, Math.max(0.35, (W * H) / 1.3e6)));
      while (items.length < want) items.push(spawn(true));
      if (items.length > want) items.length = want;
      const gust = Math.sin(t * 0.13) * 12 + Math.sin(t * 0.37) * 6;
      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        p.y += p.vy * dt;
        p.x += (gust * p.wind + Math.cos(t * p.freq + p.phase) * p.sway) * dt;
        p.rot += p.spin * dt;
        const e = p.s.size;
        if (p.vy > 0 ? p.y > H + e : p.y < -e) items[i] = spawn(false);
        else if (p.x < -e * 2) p.x = W + e;
        else if (p.x > W + e * 2) p.x = -e;
        const turn = p.flip ? Math.cos(t * p.flip + p.phase) : 1;
        stamp(p.s, p.x, p.y, {
          rot: p.rot, sx: 1, sy: p.flip ? 0.25 + 0.75 * Math.abs(turn) : 1, alpha: p.alpha,
        });
      }
    };
  }

  /* ---------- shapes ---------- */

  function crystal(size, style) {
    return sprite(size, (g, r) => {
      const ink = dark ? "255,255,255" : "96,140,190";
      g.strokeStyle = `rgba(${ink},.95)`;
      g.lineCap = "round";
      const len = r * 0.86;
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * TAU) / 6);
        g.lineWidth = Math.max(0.7, size / 24);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -len);
        const twigs = style === 0 ? [[0.45, 0.3], [0.7, 0.2]]
          : style === 1 ? [[0.35, 0.2], [0.55, 0.32], [0.78, 0.18]] : [[0.62, 0.34]];
        for (const [at, l] of twigs)
          for (const side of [-1, 1]) {
            g.moveTo(0, -len * at);
            g.lineTo(side * len * l * 0.87, -len * (at + l * 0.5));
          }
        g.stroke();
        g.restore();
      }
      g.lineWidth = Math.max(0.6, size / 30);
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + TAU / 12;
        g[i ? "lineTo" : "moveTo"](Math.cos(a) * len * 0.2, Math.sin(a) * len * 0.2);
      }
      g.closePath();
      g.fillStyle = `rgba(${ink},.35)`;
      g.fill();
      g.stroke();
    });
  }

  function leaf(size, kind, [light, deep, vein]) {
    return sprite(size, (g, r) => {
      g.scale(r / 50, r / 50);
      const f = g.createLinearGradient(-30, -40, 30, 40);
      f.addColorStop(0, light);
      f.addColorStop(1, deep);
      g.fillStyle = f;
      g.strokeStyle = vein;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      if (kind === "maple") {
        const half = [[0, -46], [7, -30], [15, -34], [13, -14], [27, -27], [30, -19], [44, -20],
          [38, -7], [43, -2], [22, 12], [25, 20], [4, 18]];
        const all = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])];
        all.forEach(([x, y], i) => {
          const [nx, ny] = all[(i + 1) % all.length];
          if (!i) g.moveTo(x, y);
          g.quadraticCurveTo((x + nx) / 2 * 0.93, (y + ny) / 2 * 0.93, nx, ny);
        });
      } else if (kind === "oak") {
        g.moveTo(0, -46);
        for (const s of [1, -1]) {
          const pts = s > 0
            ? [[16, -44, 13, -30], [30, -32, 17, -14], [36, -12, 19, 3], [32, 10, 14, 17], [12, 28, 0, 30]]
            : [[12, 28, 14, 17], [32, 10, 19, 3], [36, -12, 17, -14], [30, -32, 13, -30], [16, -44, 0, -46]];
          for (const [a, b, c, d] of pts) g.quadraticCurveTo(s * a, b, s * c, d);
        }
      } else {
        g.moveTo(0, -46);
        g.bezierCurveTo(34, -22, 28, 18, 0, 32);
        g.bezierCurveTo(-28, 18, -34, -22, 0, -46);
      }
      g.closePath();
      g.fill();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -38);
      g.quadraticCurveTo(2, 10, -4, 47);
      g.stroke();
      g.lineWidth = 1.1;
      g.beginPath();
      const veins = kind === "maple" ? [[33, -16], [24, -22], [18, 13]] : [[17, -28], [20, -10], [15, 8]];
      const roots = kind === "maple" ? [14, 6, 16] : [-14, 4, 20];
      veins.forEach(([x, y], i) => {
        for (const s of [-1, 1]) { g.moveTo(0, roots[i]); g.lineTo(s * x, y); }
      });
      g.stroke();
    });
  }

  const petal = (size, a, b) =>
    sprite(size, (g, r) => {
      g.scale(r / 50, r / 50);
      const f = g.createLinearGradient(0, -42, 0, 42);
      f.addColorStop(0, a);
      f.addColorStop(1, b);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, 42);
      g.bezierCurveTo(-42, 14, -34, -36, -9, -42);
      g.quadraticCurveTo(-3, -40, 0, -32);
      g.quadraticCurveTo(3, -40, 9, -42);
      g.bezierCurveTo(34, -36, 42, 14, 0, 42);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.35)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, 34);
      g.quadraticCurveTo(3, 5, 0, -20);
      g.stroke();
    });

  const heart = (size, a, b) =>
    sprite(size, (g, r) => {
      g.scale(r / 50, r / 50);
      const f = g.createRadialGradient(-14, -18, 4, 0, 0, 56);
      f.addColorStop(0, a);
      f.addColorStop(1, b);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, 42);
      g.bezierCurveTo(-62, 0, -44, -44, -20, -40);
      g.bezierCurveTo(-9, -39, -2, -30, 0, -23);
      g.bezierCurveTo(2, -30, 9, -39, 20, -40);
      g.bezierCurveTo(44, -44, 62, 0, 0, 42);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.38)";
      g.beginPath();
      g.ellipse(-22, -23, 10, 6, -0.7, 0, TAU);
      g.fill();
    });

  const balloon = (size, a, b) =>
    sprite(size, (g, r) => {
      g.scale(r / 50, r / 50);
      const f = g.createRadialGradient(-8, -32, 2, 0, -20, 34);
      f.addColorStop(0, a);
      f.addColorStop(1, b);
      g.strokeStyle = dark ? "rgba(255,255,255,.45)" : "rgba(60,60,70,.45)";
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(0, 8);
      g.bezierCurveTo(6, 20, -6, 32, 1, 48);
      g.stroke();
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, 8);
      g.bezierCurveTo(-30, -8, -26, -48, 0, -48);
      g.bezierCurveTo(26, -48, 30, -8, 0, 8);
      g.fill();
      g.beginPath();
      g.moveTo(0, 6); g.lineTo(-3.5, 11); g.lineTo(3.5, 11);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.45)";
      g.beginPath();
      g.ellipse(-10, -34, 3.5, 7, 0.5, 0, TAU);
      g.fill();
    });

  const seed = (size) =>
    sprite(size, (g, r) => {
      g.scale(r / 50, r / 50);
      const ink = dark ? "255,250,235" : "150,130,90";
      g.lineCap = "round";
      g.strokeStyle = `rgba(${ink},.8)`;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, 40); g.lineTo(0, -8);
      for (let i = -6; i <= 6; i++) {
        const a = -Math.PI / 2 + i * 0.2;
        g.moveTo(0, -8);
        g.lineTo(Math.cos(a) * 36, -8 + Math.sin(a) * 36);
      }
      g.stroke();
      g.fillStyle = dark ? "#b98d55" : "#7d5a2c";
      g.beginPath();
      g.ellipse(0, 41, 2.6, 6, 0, 0, TAU);
      g.fill();
    });

  /* ---------- scenes: each returns a draw(dt, t, amount) function ---------- */

  function snow() {
    const ink = dark ? "255,255,255" : "120,160,205";
    const dots = [2, 3, 4.5, 6].map((s) => bokeh(s * 1.6, ink, 0.95));
    const flakes = [10, 13, 17, 22, 28].flatMap((s) => [0, 1, 2].map((k) => crystal(s, k)));
    const near = [38, 60].map((s) => bokeh(s, ink, dark ? 0.16 : 0.14));
    const layers = [
      drift(110, () => { const s = pick(dots); return { s, vy: 14 + s.size * 4, sway: 8, wind: 0.6, alpha: rand(0.45, 0.9) }; }),
      drift(34, () => { const s = pick(flakes); return { s, vy: 22 + s.size * 1.6, sway: 16, wind: 1, spin: rand(-0.6, 0.6), alpha: rand(0.7, 1) }; }),
      drift(7, () => ({ s: pick(near), vy: rand(80, 120), sway: 22, wind: 2 })),
    ];
    return (dt, t, n) => layers.forEach((l) => l(dt, t, n));
  }

  function fairyLights() {
    const colours = [["255,72,66", "#ff4842"], ["255,190,70", "#ffbe46"], ["72,205,110", "#48cd6e"],
      ["80,150,255", "#5096ff"], ["240,110,220", "#f06edc"]];
    const halos = colours.map(([rgb]) => glow(64, rgb, 0.75));
    const bulbs = colours.map(([, hex]) => sprite(22, (g) => {
      g.fillStyle = "#2f4a38";
      g.beginPath();
      g.roundRect(-3, -10, 6, 6, 1.5);
      g.fill();
      const f = g.createRadialGradient(-1.5, -1, 0.5, 0, 1, 8);
      f.addColorStop(0, "#fff");
      f.addColorStop(0.35, hex);
      f.addColorStop(1, hex);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(-3, -4.5);
      g.bezierCurveTo(-7, 0, -4.5, 6, 0, 10);
      g.bezierCurveTo(4.5, 6, 7, 0, 3, -4.5);
      g.fill();
    }));
    return (dt, t) => {
      const { left, top, right } = headerBox();
      const n = Math.max(2, Math.round((right - left) / 230));
      const span = (right - left) / n, sag = 24, per = 5;
      ctx.strokeStyle = dark ? "#3d5a48" : "#2f4a38";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(left, top);
      for (let i = 0; i < n; i++)
        ctx.quadraticCurveTo(left + (i + 0.5) * span, top + sag * 2, left + (i + 1) * span, top);
      ctx.stroke();
      for (let i = 0; i < n * per; i++) {
        const u = ((i % per) + 0.5) / per;
        const x = left + (Math.floor(i / per) + u) * span;
        const y = top + 4 * sag * u * (1 - u);
        const k = i % colours.length;
        const on = 0.55 + 0.45 * Math.sin(t * 1.5 + i * 2.4);
        const rot = Math.sin(t * 0.9 + i) * 0.09;
        stamp(halos[k], x, y + 10, { alpha: on });
        stamp(bulbs[k], x, y + 9, { rot, alpha: 1 });
      }
    };
  }

  // Santa is drawn facing right and mirrored for the trip back, so the
  // reindeer always lead and the sleigh always follows.
  let launch = false; // set by seasonalFx.santa()

  function santa() {
    const nose = glow(30, "255,60,50", 1);
    const sparkle = [7, 11].map((z) => glow(z, dark ? "255,225,140" : "225,150,20", 1));
    const line = (g, colour, width, pts) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y));
      g.stroke();
    };
    const oval = (g, colour, x, y, rx, ry, rot = 0) => {
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(x, y, rx, ry, rot, 0, TAU);
      g.fill();
    };

    function reindeer(g, x, y, run, leader) {
      const coat = "#b57d4b", shade = "#855631", horn = dark ? "#ecd3a4" : "#8a6536";
      g.save();
      g.translate(x, y);
      // Gallop: hind and front pairs swing in opposite phase.
      const leg = (hx, phase, colour) => {
        const a = Math.sin(run + phase) * 0.75, bend = 0.35 + 0.45 * Math.cos(run + phase);
        const kx = hx + Math.sin(a) * 10, ky = 5 + Math.cos(a) * 10;
        const fx = kx + Math.sin(a - bend) * 11, fy = ky + Math.cos(a - bend) * 11;
        line(g, colour, 3.4, [[hx, 4], [kx, ky], [fx, fy]]);
        oval(g, "#3b2718", fx, fy, 2.1, 1.7);
      };
      leg(-11, 0.5, shade);
      leg(12, 3.4, shade);
      oval(g, "#f3e6d2", -19, -5, 4.2, 2.7, 0.7);
      oval(g, coat, 0, 0, 18, 8.6, -0.06);
      oval(g, "#d3a273", 1, 4.6, 12, 3.4, -0.06);
      g.fillStyle = coat;
      g.beginPath();
      g.moveTo(8, -6);
      g.quadraticCurveTo(15, -12, 18, -23);
      g.lineTo(26, -19);
      g.quadraticCurveTo(24, -6, 16, 3);
      g.fill();
      leg(-13, 0, coat);
      leg(13, 2.9, coat);
      for (const [dx, colour] of [[3, shade], [0, horn]]) {
        line(g, colour, 1.7, [[20 + dx, -26], [16 + dx, -34], [18 + dx, -43]]);
        line(g, colour, 1.5, [[16 + dx, -34], [10 + dx, -38]]);
        line(g, colour, 1.5, [[17 + dx, -38], [23 + dx, -42]]);
      }
      oval(g, shade, 16.5, -25, 4.6, 2, 0.5);
      oval(g, coat, 24, -22, 7.2, 5, 0.3);
      oval(g, "#d3a273", 29.5, -19.6, 3.8, 3, 0.3);
      oval(g, "#1d120b", 24.5, -23.6, 1.1, 1.2);
      oval(g, leader ? "#ff3a30" : "#2a1a10", 32.6, -20.4, leader ? 2.5 : 1.6, leader ? 2.5 : 1.4);
      if (leader) g.drawImage(nose.c, 17.6, -35.4, 30, 30);
      line(g, "#d22f35", 2.4, [[7, -8], [9, 8]]);
      line(g, "#d22f35", 2.4, [[14, -9], [21, -5]]);
      oval(g, "#ffc83d", 19, -3.5, 2, 2);
      g.restore();
    }

    function sleigh(g, t) {
      // Runners, with a curl at the front.
      g.strokeStyle = "#e8b33c";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-52, 24);
      g.lineTo(28, 24);
      g.bezierCurveTo(48, 24, 50, 4, 38, 5);
      g.stroke();
      line(g, "#e8b33c", 2.4, [[-32, 12], [-36, 24]]);
      line(g, "#e8b33c", 2.4, [[12, 12], [16, 24]]);

      // Sack and presents, behind Santa.
      g.fillStyle = "#3d8fd9"; g.fillRect(-29, -33, 13, 14);
      g.fillStyle = "#ffd75e"; g.fillRect(-24, -33, 3, 14);
      g.fillStyle = "#8a5a2f";
      g.beginPath();
      g.moveTo(-50, -4);
      g.bezierCurveTo(-60, -34, -42, -38, -38, -36);
      g.bezierCurveTo(-24, -38, -18, -20, -22, -4);
      g.fill();
      line(g, "#e8c98d", 2, [[-45, -34], [-35, -34]]);
      g.fillStyle = "#8a5a2f";
      g.beginPath(); g.moveTo(-41, -35); g.lineTo(-46, -43); g.lineTo(-34, -43); g.lineTo(-38, -35); g.fill();

      // Santa.
      g.fillStyle = "#d7262e";
      g.beginPath();
      g.moveTo(-17, 0);
      g.bezierCurveTo(-20, -28, -8, -34, 0, -33);
      g.bezierCurveTo(12, -31, 15, -14, 13, 0);
      g.fill();
      line(g, "#231815", 4, [[-17, -7], [13, -7]]);
      g.strokeStyle = "#ffc83d"; g.lineWidth = 1.6; g.strokeRect(3, -9.5, 6, 5);
      const wave = Math.sin(t * 5) * 0.25; // the far arm waves
      line(g, "#b51d25", 6.5, [[-7, -26], [-15 + wave * 6, -40]]);
      oval(g, "#fff", -15.5 + wave * 6, -41, 4, 2.8, -0.4);
      oval(g, "#2f7d4a", -17 + wave * 8, -45.5, 3.6, 3.9);
      oval(g, "#f6c9a6", 3, -40, 8, 8);
      g.fillStyle = "#fff";
      g.beginPath();
      g.moveTo(-5, -41);
      g.bezierCurveTo(-7, -27, 1, -21, 7, -22);
      g.bezierCurveTo(14, -25, 13, -34, 11, -37);
      g.quadraticCurveTo(5, -34, 0, -38);
      g.quadraticCurveTo(-2, -42, -5, -41);
      g.fill();
      oval(g, "#ee9f86", 11, -39.5, 2.2, 2);
      oval(g, "#23150f", 7, -42.6, 1.1, 1.3);
      const flap = Math.sin(t * 7) * 2; // hat streams out behind
      g.fillStyle = "#d7262e";
      g.beginPath();
      g.moveTo(11, -46);
      g.bezierCurveTo(8, -60, -8, -60, -20, -52 + flap);
      g.quadraticCurveTo(-10, -52, -5, -44);
      g.fill();
      oval(g, "#fff", -21, -51 + flap, 3.6, 3.6);
      line(g, "#fff", 5, [[-5, -44.5], [11, -47]]);
      line(g, "#d7262e", 7, [[2, -25], [12, -18], [20, -20]]);
      line(g, "#fff", 5, [[18.5, -22], [19.5, -17.5]]);
      oval(g, "#2f7d4a", 23.5, -20.3, 3.8, 3.4);

      // Sleigh body, in front of him.
      const f = g.createLinearGradient(0, -14, 0, 18);
      f.addColorStop(0, "#e23a3f");
      f.addColorStop(1, "#941820");
      g.fillStyle = f;
      g.strokeStyle = "#f0bf4a";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-60, -20);
      g.bezierCurveTo(-52, -20, -48, -6, -36, -5);
      g.lineTo(10, -5);
      g.bezierCurveTo(24, -5, 26, -16, 38, -17);
      g.bezierCurveTo(47, -16, 44, -7, 38, -8);
      g.bezierCurveTo(37, 8, 26, 15, 12, 15);
      g.lineTo(-34, 15);
      g.bezierCurveTo(-52, 13, -54, -4, -60, -20);
      g.closePath();
      g.fill();
      g.stroke();
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-38, 5);
      g.bezierCurveTo(-26, -5, -20, 14, -8, 5);
      g.bezierCurveTo(4, -5, 10, 14, 22, 4);
      g.stroke();
    }

    const TEAM = [82, 146, 210, 274];
    const FRONT = 310, BACK = -64;
    let dir = 1, trip = null, wait = 4, dust = [];

    return (dt, t) => {
      if (launch) { launch = false; if (!trip) wait = 0; }
      if (!trip && (wait -= dt) <= 0) {
        const k = Math.min(1.15, Math.max(0.5, W / 1100));
        const reach = ((FRONT - BACK) / 2) * k + 20;
        trip = { dir, k, reach, u: 0, time: Math.max(8, (W + reach * 2) / 150), y: rand(0.24, 0.42) * H, arc: Math.min(70, H * 0.09) };
        dir = -dir; // next time he comes back the other way
      }
      dust = dust.filter((p) => {
        p.y += 16 * dt;
        p.x += p.vx * dt;
        stamp(p.s, p.x, p.y, { alpha: p.life * (0.6 + 0.4 * Math.sin(t * 14 + p.p)) });
        return (p.life -= dt * 0.55) > 0;
      });
      if (!trip) return;

      const { k, reach } = trip;
      trip.u += dt / trip.time;
      const run = W + reach * 2;
      const along = -reach + trip.u * run;
      const x = trip.dir > 0 ? along : W - along;
      const y = trip.y - Math.sin(trip.u * Math.PI) * trip.arc + Math.sin(t * 1.7) * 4;
      const slope = Math.atan((-Math.cos(trip.u * Math.PI) * Math.PI * trip.arc) / run);

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(trip.dir * k, k); // mirrors the whole team, never just part of it
      ctx.rotate(slope);
      ctx.translate(-(FRONT + BACK) / 2, 0);
      ctx.lineCap = ctx.lineJoin = "round";
      const bob = (i) => Math.sin(t * 9 + i * 1.1) * 2.5 - 6;
      ctx.strokeStyle = dark ? "#d9a85c" : "#6d431f";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(24, -20);
      ctx.quadraticCurveTo(50, -4, TEAM[0] + 8, bob(0) - 6);
      ctx.moveTo(40, 2);
      TEAM.forEach((rx, i) => ctx.lineTo(rx + 8, bob(i) + 2));
      ctx.stroke();
      TEAM.forEach((rx, i) => reindeer(ctx, rx, bob(i), t * 9 + i * 1.1, i === TEAM.length - 1));
      sleigh(ctx, t);
      ctx.restore();

      if (Math.random() < dt * 34 * quality)
        dust.push({ x: x - trip.dir * (reach - 30), y: y + rand(-6, 24) * k, vx: -trip.dir * rand(4, 26), life: 1, p: rand(0, TAU), s: pick(sparkle) });
      if (trip.u >= 1) { trip = null; wait = rand(40, 70); }
    };
  }

  function christmas() {
    const a = snow(), b = fairyLights(), c = santa();
    return (dt, t, n) => { a(dt, t, n); c(dt, t); b(dt, t); };
  }

  function autumn() {
    const palettes = [["#f6b23c", "#c9641a", "rgba(120,52,10,.55)"], ["#ee7a30", "#a8321a", "rgba(95,20,8,.5)"],
      ["#d9483b", "#86202a", "rgba(70,8,16,.5)"], ["#e3c04c", "#96802a", "rgba(90,70,10,.5)"]];
    const s = [24, 32, 42].flatMap((z) => palettes.flatMap((p) => ["maple", "oak", "birch"].map((k) => leaf(z, k, p))));
    return drift(26, () => ({ s: pick(s), vy: rand(32, 62), sway: 42, wind: 2, spin: rand(-0.9, 0.9), flip: rand(0.7, 1.6) }));
  }

  function spring() {
    const cols = [["#ffe6ef", "#f7a3bf"], ["#fff3f7", "#fbc2d5"], ["#ffd5e3", "#ec7fa6"]];
    const s = [12, 16, 21].flatMap((z) => cols.map(([a, b]) => petal(z, a, b)));
    const near = [bokeh(46, "247,163,191", 0.2)];
    const l = [
      drift(42, () => ({ s: pick(s), vy: rand(22, 46), sway: 34, wind: 2, spin: rand(-1.1, 1.1), flip: rand(0.8, 2) })),
      drift(5, () => ({ s: near[0], vy: rand(60, 90), sway: 24, wind: 3 })),
    ];
    return (dt, t, n) => l.forEach((f) => f(dt, t, n));
  }

  function summer() {
    const seeds = [26, 36, 48].map(seed);
    const flies = [14, 22].map((z) => glow(z, dark ? "255,226,120" : "240,170,30", 1));
    const float = drift(12, () => ({ s: pick(seeds), vy: -rand(8, 20), sway: 22, wind: 1.8, rot: rand(-0.4, 0.4), spin: rand(-0.06, 0.06), alpha: 0.9 }));
    const bugs = [];
    return (dt, t, n) => {
      float(dt, t, n);
      const want = Math.round(26 * n);
      while (bugs.length < want) bugs.push({ x: Math.random(), y: rand(0.15, 1), p: rand(0, TAU), f: rand(0.15, 0.4), s: pick(flies) });
      bugs.length = want;
      for (const b of bugs) {
        const x = b.x * W + Math.sin(t * b.f + b.p) * 70 + Math.sin(t * b.f * 2.3) * 18;
        const y = b.y * H + Math.cos(t * b.f * 1.4 + b.p) * 45;
        stamp(b.s, x, y, { alpha: Math.max(0, Math.sin(t * b.f * 3 + b.p)) });
      }
    };
  }

  function valentines() {
    const cols = [["#ff8fa8", "#e0254f"], ["#ffc1d2", "#f0648c"], ["#f2546f", "#a30f36"]];
    const s = [16, 22, 30, 40].flatMap((z) => cols.map(([a, b]) => heart(z, a, b)));
    const near = bokeh(64, "255,120,155", 0.16);
    const l = [
      drift(24, () => { const h = pick(s); return { s: h, vy: -(18 + h.size), sway: 20, wind: 0.6, rot: rand(-0.3, 0.3), spin: rand(-0.08, 0.08), alpha: rand(0.75, 1) }; }),
      drift(8, () => ({ s: near, vy: -rand(20, 45), sway: 14, wind: 1 })),
    ];
    return (dt, t, n) => l.forEach((f) => f(dt, t, n));
  }

  function birthday() {
    const cols = ["#ff5d73", "#ffc145", "#4ecb8f", "#4d9dff", "#b37bff"];
    const bits = cols.flatMap((c) => [
      sprite(12, (g) => { g.fillStyle = c; g.beginPath(); g.roundRect(-5, -3, 10, 6, 1); g.fill(); }),
      sprite(9, (g) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); g.fill(); }),
      sprite(20, (g) => { g.strokeStyle = c; g.lineWidth = 2; g.lineCap = "round"; g.beginPath(); g.moveTo(-8, 0); g.bezierCurveTo(-4, -9, 0, 9, 8, -1); g.stroke(); }),
    ]);
    const tints = [["#ffb0ba", "#e63a55"], ["#ffe6a6", "#f0a11f"], ["#b9d8ff", "#2f78e0"], ["#dcc3ff", "#8a4fe0"]];
    const balls = [96, 124].flatMap((z) => tints.map(([a, b]) => balloon(z, a, b)));
    const l = [
      drift(5, () => ({ s: pick(balls), vy: -rand(26, 46), sway: 14, wind: 0.8, rot: 0, alpha: 0.95 })),
      drift(60, () => ({ s: pick(bits), vy: rand(38, 80), sway: 30, wind: 1, spin: rand(-2.5, 2.5), flip: rand(2, 5) })),
    ];
    return (dt, t, n) => l.forEach((f) => f(dt, t, n));
  }

  function fireworks() {
    const cols = ["255,196,84", "255,92,100", "96,170,255", "120,230,150", "214,130,255", dark ? "255,245,225" : "230,120,40"];
    const heads = new Map(cols.map((c) => [c, glow(10, c, 1)]));
    const flashes = new Map(cols.map((c) => [c, glow(260, c, 0.5)]));
    let rockets = [], sparks = [], flash = [], wait = 0;
    const burst = (x, y) => {
      const c = pick(cols), c2 = Math.random() < 0.4 ? pick(cols) : c;
      const n = Math.round(95 * quality), power = rand(190, 310), willow = Math.random() < 0.3;
      flash.push({ x, y, c, life: 1 });
      for (let i = 0; i < n; i++) {
        // Even spread over a sphere, seen flat, gives a round shell.
        const z = rand(-1, 1), a = rand(0, TAU), r = Math.sqrt(1 - z * z) * power * rand(0.92, 1.05);
        sparks.push({ x, y, vx: Math.cos(a) * r, vy: Math.sin(a) * r, c: i % 3 ? c : c2,
          life: 1, fade: willow ? rand(0.3, 0.42) : rand(0.5, 0.75), trail: [], long: willow ? 16 : 9 });
      }
    };
    const streak = (trail, c, a, w) => {
      ctx.lineCap = "round";
      for (let i = 2; i < trail.length; i += 2) {
        const k = i / trail.length;
        ctx.strokeStyle = `rgba(${c},${a * k * k})`;
        ctx.lineWidth = w * k;
        ctx.beginPath();
        ctx.moveTo(trail[i - 2], trail[i - 1]);
        ctx.lineTo(trail[i], trail[i + 1]);
        ctx.stroke();
      }
    };
    const push = (p, max) => { p.trail.push(p.x, p.y); if (p.trail.length > max * 2) p.trail.splice(0, 2); };
    return (dt, t, n) => {
      if ((wait -= dt) <= 0 && rockets.length < 5) {
        const top = rand(0.14, 0.42) * H;
        rockets.push({ x: rand(0.12, 0.88) * W, y: H, vx: rand(-25, 25), vy: -Math.sqrt(2 * 260 * (H - top)), trail: [] });
        wait = rand(0.5, 1.7) / n;
      }
      rockets = rockets.filter((p) => {
        p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        push(p, 14);
        streak(p.trail, "255,205,130", 0.9, 2.4);
        if (p.vy < -30) return true;
        burst(p.x, p.y);
        return false;
      });
      flash = flash.filter((f) => { stamp(flashes.get(f.c), f.x, f.y, { alpha: f.life * f.life }); return (f.life -= dt * 2.5) > 0; });
      const drag = Math.exp(-1.35 * dt);
      sparks = sparks.filter((p) => {
        p.vx *= drag; p.vy = p.vy * drag + 62 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        p.life -= p.fade * dt;
        if (p.life <= 0) return false;
        push(p, p.long);
        const a = p.life < 0.35 ? (p.life / 0.35) * rand(0.6, 1) : 1;
        streak(p.trail, p.c, a, 2);
        stamp(heads.get(p.c), p.x, p.y, { alpha: a });
        return true;
      });
    };
  }

  // New Year: gold glitter and fireworks, a 10 to 1 countdown by the screen's own
  // clock, then a greeting. On any other date it plays the countdown as a demo.
  function newyear() {
    const show = fireworks();
    const gold = [6, 9, 14].map((z) => glow(z, dark ? "255,214,120" : "214,150,30", 1));
    const glitter = drift(46, () => ({ s: pick(gold), vy: rand(14, 40), sway: 18, wind: 1, flip: rand(2, 5), alpha: rand(0.5, 1) }));
    const demo = Date.now() + 10500;

    const words = (text, y, size, alpha) => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.font = `800 ${size}px system-ui, Roboto, sans-serif`;
      const f = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      f.addColorStop(0, "#fff0bd");
      f.addColorStop(0.5, "#f7c548");
      f.addColorStop(1, "#c98412");
      ctx.strokeStyle = "rgba(40,22,0,.75)";
      ctx.lineWidth = Math.max(3, size / 14);
      ctx.strokeText(text, W / 2, y);
      ctx.fillStyle = f;
      ctx.fillText(text, W / 2, y);
      ctx.restore();
    };

    return (dt, t, n) => {
      const now = new Date(), year = now.getFullYear();
      const eve = now.getMonth() === 11 && now.getDate() === 31;
      const day = now.getMonth() === 0 && now.getDate() === 1;
      const midnight = eve ? new Date(year + 1, 0, 1) : day ? new Date(year, 0, 1) : demo;
      const left = (midnight - now) / 1000; // negative once midnight has passed

      glitter(dt, t, n);
      show(dt, t, n * (left > 0 ? 0.5 : left > -300 ? 2 : 0.8));

      if (left > 0 && left <= 10) {
        const beat = 1 - (left % 1); // 0 to 1 within each second
        words(String(Math.ceil(left)), H * 0.45, Math.min(W, H) * (0.5 - beat * 0.12), (1 - beat) * 3);
      } else if (left <= 0) {
        const at = -left % 90; // greet at midnight, then every 90 seconds
        const alpha = Math.min(1, at * 2, (12 - at) / 1.5);
        const size = Math.min(W / 9, H / 5, 110);
        words("Happy New Year", H * 0.42, size, alpha);
        words(String(day ? year : year + 1), H * 0.42 + size * 1.25, size * 1.3, alpha);
      }
    };
  }

  function halloween() {
    const fog = [420, 620].map((z) => bokeh(z, dark ? "150,130,185" : "110,95,140", 0.13));
    const ember = [8, 13].map((z) => glow(z, "255,140,40", 1));
    const embers = drift(26, () => ({ s: pick(ember), vy: -rand(22, 55), sway: 26, wind: 1.4, alpha: rand(0.5, 1) }));
    const banks = Array.from({ length: 7 }, (_, i) => ({ x: i / 7, v: rand(6, 16), s: fog[i % 2], p: rand(0, TAU) }));
    const newBat = (start) => {
      const dir = pick([-1, 1]);
      return { dir, size: rand(15, 38), x: start ? rand(0, W) : dir > 0 ? -80 : W + 80, y: rand(0.08, 0.62) * H, v: rand(60, 130), p: rand(0, TAU), f: rand(9, 13) };
    };
    const bats = [];
    const drawBat = (b, t) => {
      const beat = Math.sin(t * b.f + b.p);
      ctx.save();
      ctx.translate(b.x, b.y + Math.sin(t * 1.3 + b.p) * 26 - beat * b.size * 0.08);
      ctx.rotate(Math.cos(t * 1.3 + b.p) * 0.16 * b.dir);
      ctx.scale(b.size / 50, b.size / 50);
      ctx.fillStyle = dark ? "#0b0812" : "#241c33";
      ctx.strokeStyle = dark ? "rgba(178,150,225,.7)" : "rgba(36,28,51,.9)";
      ctx.lineWidth = 60 / b.size;
      ctx.lineJoin = "round";
      const lift = beat * 34, w = 100 - Math.abs(beat) * 16;
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(5, -14); ctx.lineTo(9, -25); ctx.lineTo(13, -9);
      ctx.quadraticCurveTo(w * 0.35, -14 - lift * 0.9, w * 0.52, -24 - lift);
      ctx.quadraticCurveTo(w * 0.86, -18 - lift * 0.9, w, 12 - lift * 0.4);
      ctx.quadraticCurveTo(w * 0.8, -2 - lift * 0.4, w * 0.66, 15 - lift * 0.3);
      ctx.quadraticCurveTo(w * 0.5, 2 - lift * 0.2, w * 0.36, 20 - lift * 0.1);
      ctx.quadraticCurveTo(w * 0.2, 10, 0, 32);
      ctx.quadraticCurveTo(-w * 0.2, 10, -w * 0.36, 20 - lift * 0.1);
      ctx.quadraticCurveTo(-w * 0.5, 2 - lift * 0.2, -w * 0.66, 15 - lift * 0.3);
      ctx.quadraticCurveTo(-w * 0.8, -2 - lift * 0.4, -w, 12 - lift * 0.4);
      ctx.quadraticCurveTo(-w * 0.86, -18 - lift * 0.9, -w * 0.52, -24 - lift);
      ctx.quadraticCurveTo(-w * 0.35, -14 - lift * 0.9, -13, -9);
      ctx.lineTo(-9, -25); ctx.lineTo(-5, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffb03a";
      ctx.beginPath();
      ctx.arc(-4.5, -7, 1.9, 0, TAU); ctx.arc(4.5, -7, 1.9, 0, TAU);
      ctx.fill();
      ctx.restore();
    };
    return (dt, t, n) => {
      for (const f of banks) {
        f.x += (f.v * dt) / W;
        if (f.x * W > W + 320) f.x = -320 / W;
        stamp(f.s, f.x * W, H - 10 + Math.sin(t * 0.3 + f.p) * 18, { sy: 0.45 });
      }
      embers(dt, t, n);
      const want = Math.max(2, Math.round(9 * n));
      while (bats.length < want) bats.push(newBat(true));
      bats.length = want;
      bats.forEach((b, i) => {
        b.x += b.v * b.dir * dt;
        if (b.x < -90 || b.x > W + 90) bats[i] = newBat(false);
        drawBat(b, t);
      });
    };
  }

  const SCENES = { christmas, snow, newyear, fireworks, valentines, spring, summer, autumn, halloween, birthday };

  /* ---------- Home Assistant ---------- */

  const root = () => document.querySelector("home-assistant");
  let header = null;
  const ids = {};

  // Where the dashboard header ends, so the lights hang below it.
  function headerBox() {
    if (header && performance.now() - header.at < 1000) return header;
    let box = null;
    try {
      let el = root();
      for (const tag of ["home-assistant-main", "ha-panel-lovelace", "hui-root", ".header"])
        el = el.shadowRoot.querySelector(tag);
      box = el.getBoundingClientRect();
    } catch { /* another layout or a header-hiding add-on */ }
    header = box && box.width
      ? { left: box.left, right: box.right, top: Math.max(0, box.bottom) }
      : { left: 0, right: W, top: 0 };
    header.at = performance.now();
    return header;
  }

  function find(states, kind) {
    const is = (id) => id && states[id]?.attributes.seasonal_fx === kind;
    if (!is(ids[kind])) ids[kind] = Object.keys(states).find(is);
    return states[ids[kind]];
  }

  function wanted() {
    if (preview) return { effect: preview, amount: 1 };
    const hass = root()?.hass;
    if (!hass?.states || localStorage.getItem("seasonal-fx") === "off") return { effect: "off" };
    const panel = hass.panels?.[hass.panelUrl]?.component_name;
    if (panel && !DASHBOARDS.includes(panel)) return { effect: "off" };
    const amount = Number(find(hass.states, "intensity")?.state);
    return {
      effect: find(hass.states, "effect")?.attributes.active_effect || "off",
      amount: (amount || 100) / 100,
      dark: hass.themes?.darkMode,
    };
  }

  /* ---------- engine ---------- */

  let scene = null, key = "", amount = 1, preview = null, raf = 0, last = 0, clock = 0, slow = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  function setup() {
    canvas = document.createElement("canvas");
    canvas.id = "seasonal-fx";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;opacity:0;transition:opacity .6s";
    document.body.append(canvas);
    ctx = canvas.getContext("2d");
  }

  function frame(now) {
    const real = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, Math.max(0, real));
    clock += dt;
    // Sustained slow frames (not a one-off pause) thin the scene out.
    if (real < 0.5) slow = slow * 0.97 + real * 0.03;
    if (slow > 0.028 && quality > 0.35) { quality *= 0.8; slow = 0.016; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    scene(dt, clock, amount * quality);
    raf = still.matches ? 0 : requestAnimationFrame(frame);
  }

  function sync() {
    const w = wanted();
    amount = w.amount ?? 1;
    const isDark = w.dark ?? dark;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const next = SCENES[w.effect] ? [w.effect, isDark, innerWidth, innerHeight, ratio, still.matches && amount].join() : "";
    if (next === key) return;
    key = next;
    cancelAnimationFrame(raf);
    raf = 0;
    if (!next) {
      if (canvas) canvas.style.opacity = 0;
      scene = null;
      return;
    }
    if (!canvas) setup();
    dark = isDark;
    dpr = ratio;
    W = innerWidth;
    H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    header = null;
    quality = 1; // re-judge speed for each new scene
    scene = SCENES[w.effect]();
    slow = 0.016;
    canvas.style.opacity = 1;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // Per-screen switch: open any dashboard once with ?seasonal_fx=off (or =on).
  const flag = new URLSearchParams(location.search).get("seasonal_fx");
  if (flag === "off") localStorage.setItem("seasonal-fx", "off");
  if (flag === "on") localStorage.removeItem("seasonal-fx");

  window.seasonalFx = {
    effects: Object.keys(SCENES),
    // Send Santa across now, if the Christmas effect is showing.
    santa() { launch = true; },
    preview(name, seconds = 20) {
      preview = name;
      sync();
      setTimeout(() => { preview = null; sync(); }, seconds * 1000);
    },
  };
  addEventListener("resize", sync);
  setInterval(sync, 1000);
  sync();
})();
