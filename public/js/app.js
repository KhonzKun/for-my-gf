/* Logika halaman: ambil data dari API, alur gerbang -> pertanyaan -> isi, dan playlist musik */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var CAPTIONS = ['bulan ke-2 kita', 'favoritku', 'senyum itu', 'hari manis itu', 'selalu kamu', 'selamanya'];
  var bgm = $('#bgm');
  var toggleBtn = $('#music-toggle');
  var drawer = $('#music-drawer');
  var seek = $('#md-seek');
  var tracks = [];
  var current = -1;
  var io;
  var isSeeking = false;
  var opened = false;

  /* pertanyaan: huruf muncul satu per satu */
  var qe = $('#q');
  'Apakah kamu mencintaiku?'.split(' ').forEach(function (w, wi) {
    var s = document.createElement('span');
    s.style.display = 'inline-block';
    s.style.whiteSpace = 'nowrap';
    w.split('').forEach(function (c, ci) {
      var i = document.createElement('i');
      i.textContent = c;
      i.style.animationDelay = (0.85 + wi * 0.28 + ci * 0.05) + 's';
      s.appendChild(i);
    });
    qe.appendChild(s);
    qe.appendChild(document.createTextNode(' '));
  });

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fillCover(el, url, alt) {
    el.innerHTML = '';
    if (url) {
      var im = new Image();
      im.src = url;
      im.alt = alt || '';
      im.loading = 'lazy';
      el.appendChild(im);
    } else {
      el.textContent = '♪';
    }
  }

  function setDrawerOpen(open) {
    drawer.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      $('#md-close').focus();
    }
  }

  function updateMusicUI() {
    var hasTracks = tracks.length > 0;
    toggleBtn.hidden = !(hasTracks && opened);
    $('#playlist-sec').hidden = !hasTracks;
    if (!hasTracks) {
      setDrawerOpen(false);
      return;
    }

    var t = tracks[current] || tracks[0];
    var playing = !bgm.paused && !bgm.ended && !!bgm.src;

    toggleBtn.classList.toggle('playing', playing);
    $('#mt-title').textContent = t.title;
    $('#mt-status').textContent = playing ? 'Sedang diputar • ganti' : 'Dijeda • pilih lagu';
    fillCover($('#mt-thumb'), t.coverUrl, '');

    $('#md-title').textContent = t.title;
    $('#md-artist').textContent = t.artist || 'Lagu pilihan kita';
    fillCover($('#md-cover'), t.coverUrl, '');
    $('#md-play').textContent = playing ? '⏸ Jeda' : '▶ Putar';
    $('#md-play').setAttribute('aria-label', playing ? 'Jeda lagu' : 'Putar lagu');

    $('#pl-now-title').textContent = t.title;
    $('#pl-now-artist').textContent = t.artist || 'Lagu pilihan kita';
    $('#pl-now-state').textContent = playing ? '♪ Sedang diputar' : '⏸ Dijeda';
    fillCover($('#pl-now-cover'), t.coverUrl, '');
    $('#pl-play').textContent = playing ? '⏸' : '▶';
    $('#pl-play').setAttribute('aria-label', playing ? 'Jeda lagu' : 'Putar lagu');

    var single = tracks.length < 2;
    $('#md-prev').disabled = single;
    $('#md-next').disabled = single;
    $('#pl-prev').disabled = single;
    $('#pl-next').disabled = single;

    document.querySelectorAll('.md-item').forEach(function (btn) {
      var idx = Number(btn.getAttribute('data-idx'));
      var active = idx === current;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
      var st = btn.querySelector('.md-item-state');
      if (st) st.textContent = active ? (playing ? '♪' : '⏸') : '▶';
    });

    document.querySelectorAll('.track-card').forEach(function (btn) {
      var idx = Number(btn.getAttribute('data-idx'));
      var active = idx === current;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
      var badge = btn.querySelector('.tc-badge');
      if (badge) badge.textContent = active ? (playing ? '⏸' : '▶') : '▶';
    });
  }

  function loadTrack(idx, autoPlay) {
    if (!tracks.length) return;
    current = ((idx % tracks.length) + tracks.length) % tracks.length;
    var t = tracks[current];
    if (bgm.getAttribute('data-id') !== t.id) {
      bgm.src = t.url;
      bgm.setAttribute('data-id', t.id);
      seek.value = 0;
      $('#md-cur').textContent = '0:00';
      $('#md-dur').textContent = '0:00';
    }
    bgm.volume = 0.85;
    if (autoPlay) {
      bgm.play().catch(function () { updateMusicUI(); });
    }
    updateMusicUI();
  }

  function togglePlay() {
    if (!tracks.length) return;
    if (current < 0) { loadTrack(0, true); return; }
    if (bgm.paused) bgm.play().catch(function () {});
    else bgm.pause();
  }

  function renderPlaylist() {
    var list = $('#md-list');
    var grid = $('#pl-grid');
    list.innerHTML = '';
    grid.innerHTML = '';

    tracks.forEach(function (t, idx) {
      /* Item di drawer mengambang */
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'md-item';
      btn.setAttribute('data-idx', String(idx));
      var cov = document.createElement('div');
      cov.className = 'md-item-cover';
      fillCover(cov, t.coverUrl, '');
      var info = document.createElement('div');
      info.className = 'md-item-info';
      var ti = document.createElement('span');
      ti.className = 'md-item-title';
      ti.textContent = t.title;
      var ar = document.createElement('span');
      ar.className = 'md-item-artist';
      ar.textContent = t.artist || 'Lagu #' + (idx + 1);
      info.appendChild(ti);
      info.appendChild(ar);
      var st = document.createElement('span');
      st.className = 'md-item-state';
      st.setAttribute('aria-hidden', 'true');
      st.textContent = '▶';
      btn.appendChild(cov);
      btn.appendChild(info);
      btn.appendChild(st);
      btn.addEventListener('click', function () {
        if (idx === current) togglePlay();
        else loadTrack(idx, true);
      });
      li.appendChild(btn);
      list.appendChild(li);

      /* Kartu di halaman utama */
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'track-card';
      card.setAttribute('data-idx', String(idx));
      var ccov = document.createElement('div');
      ccov.className = 'tc-cover';
      fillCover(ccov, t.coverUrl, '');
      var cbadge = document.createElement('span');
      cbadge.className = 'tc-badge';
      cbadge.setAttribute('aria-hidden', 'true');
      cbadge.textContent = '▶';
      ccov.appendChild(cbadge);
      var ctitle = document.createElement('span');
      ctitle.className = 'tc-title';
      ctitle.textContent = t.title;
      var cart = document.createElement('span');
      cart.className = 'tc-artist';
      cart.textContent = t.artist || 'Lagu favorit';
      card.appendChild(ccov);
      card.appendChild(ctitle);
      card.appendChild(cart);
      card.addEventListener('click', function () {
        if (idx === current) togglePlay();
        else loadTrack(idx, true);
      });
      grid.appendChild(card);
    });
  }

  /* data dari backend */
  function render(cfg) {
    $('#hello').textContent = 'untuk kamu, ' + cfg.nama;
    var wa = $('#wa');
    if (cfg.wa) {
      wa.href = 'https://wa.me/' + cfg.wa + '?text=' + encodeURIComponent(cfg.pesan);
      wa.classList.remove('off');
    } else {
      wa.removeAttribute('href');
      wa.classList.add('off');
    }

    var g = $('#gallery');
    g.innerHTML = '';
    var list = cfg.photos && cfg.photos.length ? cfg.photos : [1, 2, 3, 4, 5, 6].map(function () { return null; });
    list.forEach(function (p, i) {
      var f = document.createElement('figure');
      f.className = 'pol';
      f.style.setProperty('--r', ((i % 2 ? 1 : -1) * (1.8 + Math.random() * 3.5)).toFixed(1) + 'deg');
      f.style.setProperty('--y', i % 3 === 1 ? '26px' : '0px');
      var ph = document.createElement('div');
      ph.className = 'ph';
      if (p) {
        var im = new Image();
        im.alt = p.caption || 'Foto kenangan kita';
        im.loading = 'lazy';
        im.src = p.url;
        ph.appendChild(im);
      } else {
        ph.textContent = '♡';
      }
      var c = document.createElement('figcaption');
      c.textContent = p ? (p.caption || CAPTIONS[i % CAPTIONS.length]) : CAPTIONS[i % CAPTIONS.length];
      f.appendChild(ph);
      f.appendChild(c);
      g.appendChild(f);
    });

    if (Array.isArray(cfg.tracks) && cfg.tracks.length) {
      tracks = cfg.tracks;
    } else if (cfg.music) {
      tracks = [{ id: 'legacy', title: 'Lagu Spesial Kita', artist: '', url: cfg.music, coverUrl: null }];
    } else {
      tracks = [];
    }
    renderPlaylist();
    if (tracks.length) loadTrack(0, false);
    else updateMusicUI();
  }

  fetch('/api/config', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(render)
    .catch(function () { render({ nama: 'sayangku', wa: '', pesan: '', photos: [], tracks: [] }); });

  /* event audio */
  bgm.addEventListener('play', updateMusicUI);
  bgm.addEventListener('pause', updateMusicUI);
  bgm.addEventListener('ended', function () {
    if (tracks.length > 1) loadTrack(current + 1, true);
    else { bgm.currentTime = 0; bgm.play().catch(function () {}); }
  });
  bgm.addEventListener('loadedmetadata', function () {
    $('#md-dur').textContent = fmtTime(bgm.duration);
  });
  bgm.addEventListener('timeupdate', function () {
    if (isSeeking || !isFinite(bgm.duration) || bgm.duration <= 0) return;
    seek.value = String((bgm.currentTime / bgm.duration) * 100);
    $('#md-cur').textContent = fmtTime(bgm.currentTime);
    $('#md-dur').textContent = fmtTime(bgm.duration);
  });

  seek.addEventListener('input', function () {
    isSeeking = true;
    if (isFinite(bgm.duration) && bgm.duration > 0) {
      $('#md-cur').textContent = fmtTime((Number(seek.value) / 100) * bgm.duration);
    }
  });
  seek.addEventListener('change', function () {
    if (isFinite(bgm.duration) && bgm.duration > 0) {
      bgm.currentTime = (Number(seek.value) / 100) * bgm.duration;
    }
    isSeeking = false;
  });

  /* kontrol musik */
  toggleBtn.addEventListener('click', function () { setDrawerOpen(drawer.hidden); });
  $('#md-close').addEventListener('click', function () { setDrawerOpen(false); toggleBtn.focus(); });
  $('#md-play').addEventListener('click', togglePlay);
  $('#pl-play').addEventListener('click', togglePlay);
  $('#md-prev').addEventListener('click', function () { loadTrack(current - 1, true); });
  $('#pl-prev').addEventListener('click', function () { loadTrack(current - 1, true); });
  $('#md-next').addEventListener('click', function () { loadTrack(current + 1, true); });
  $('#pl-next').addEventListener('click', function () { loadTrack(current + 1, true); });

  document.addEventListener('click', function (e) {
    if (!drawer.hidden && !drawer.contains(e.target) && !toggleBtn.contains(e.target)) {
      setDrawerOpen(false);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) {
      setDrawerOpen(false);
      toggleBtn.focus();
    }
  });

  /* gerbang: ketukan pertama memutar lagu */
  $('#open').onclick = function () {
    opened = true;
    if (tracks.length) {
      if (current < 0) loadTrack(0, true);
      else bgm.play().catch(function () {});
    }
    updateMusicUI();
    $('#gate').classList.add('hide');
    $('#ask').classList.remove('hide');
  };

  /* tombol Tidak menghindar */
  var no = $('#no'), yes = $('#yes'), n = 0;
  var T = ['hampir…', 'sedikit lagi', 'tombolnya pemalu', 'yakin nih?', 'pilih yang pink dong', 'jawabannya sudah jelas, kan?'];
  function dodge(e) {
    if (e && e.preventDefault) e.preventDefault();
    n++;
    no.classList.add('run');
    var w = no.offsetWidth, h = no.offsetHeight, m = 16;
    no.style.left = m + Math.random() * Math.max(0, innerWidth - w - m * 2) + 'px';
    no.style.top = m + Math.random() * Math.max(0, innerHeight - h - m * 2) + 'px';
    yes.style.transform = 'scale(' + Math.min(1 + n * 0.1, 2.2) + ')';
    $('#tease').textContent = T[(n - 1) % T.length];
  }
  ['pointerenter', 'pointerdown', 'touchstart', 'click', 'focus'].forEach(function (ev) {
    no.addEventListener(ev, dodge, { passive: false });
  });
  document.addEventListener('pointermove', function (e) {
    if (!no.classList.contains('run')) return;
    var r = no.getBoundingClientRect();
    if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < 95) dodge();
  });

  /* Ya */
  yes.onclick = function () {
    var r = yes.getBoundingClientRect();
    if (window.FX) window.FX.burst(r.left + r.width / 2, r.top + r.height / 2, 75);
    setTimeout(function () {
      $('#ask').classList.add('hide');
      document.body.classList.remove('lock');
      scrollTo(0, 0);
      observe();
    }, 850);
  };

  /* muncul saat scroll */
  function observe() {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.25 });
    document.querySelectorAll('.pol,.w').forEach(function (el) { io.observe(el); });
  }
})();
