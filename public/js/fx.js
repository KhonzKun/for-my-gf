/* Efek latar: kilau pink-putih lembut + kelopak bunga pink saat burst */
(function () {
  var cv = document.getElementById('fx');
  if (!cv || !cv.getContext) return;
  var cx = cv.getContext('2d'), P = [], W, H, d = window.devicePixelRatio || 1;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COLORS = ['#f497b6', '#f9c2d4', '#e56b96', '#ffffff'];
  function size() { W = cv.width = innerWidth * d; H = cv.height = innerHeight * d; }
  size(); addEventListener('resize', size);
  function spawn(petal, x, y) {
    P.push({
      x: x != null ? x : Math.random() * W,
      y: y != null ? y : H + 12,
      r: (petal ? 6 + Math.random() * 7 : 2 + Math.random() * 3.2) * d,
      vx: (Math.random() - .5) * (petal ? 7 : .45) * d,
      vy: -(petal ? 2.6 + Math.random() * 5.2 : .25 + Math.random() * .6) * d,
      a: petal ? .95 : .22 + Math.random() * .42,
      petal: petal,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - .5) * .07,
      g: petal ? .065 * d : 0
    });
  }
  if (!reduced) {
    for (var i = 0; i < 48; i++) { spawn(false); P[i].y = Math.random() * H; }
  }
  function loop() {
    cx.clearRect(0, 0, W, H);
    if (!reduced && Math.random() < .09 && P.length < 140) spawn(false);
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.rot += p.vr;
      if (p.petal) p.a -= .0065;
      if (p.y < -30 || p.y > H + 50 || p.a <= 0) { P.splice(i, 1); continue; }
      cx.save();
      cx.translate(p.x, p.y);
      cx.rotate(p.rot);
      cx.globalAlpha = Math.max(p.a, 0);
      if (p.petal) {
        cx.fillStyle = p.c === '#ffffff' ? '#ffd6e5' : p.c;
        cx.beginPath();
        cx.ellipse(0, 0, p.r, p.r * .56, 0, 0, Math.PI * 2);
        cx.fill();
      } else {
        cx.fillStyle = p.c;
        cx.shadowColor = '#f497b6';
        cx.shadowBlur = 10 * d;
        cx.beginPath();
        cx.arc(0, 0, p.r, 0, Math.PI * 2);
        cx.fill();
      }
      cx.restore();
    }
    requestAnimationFrame(loop);
  }
  loop();
  window.FX = {
    burst: function (x, y, n) {
      if (reduced) return;
      for (var i = 0; i < n; i++) spawn(true, x * d, y * d);
    }
  };
})();
