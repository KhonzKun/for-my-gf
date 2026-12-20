(function () {
  var $ = function (s) { return document.querySelector(s); };
  var token = sessionStorage.getItem('tk') || '';
  var previewObjectUrl = '';

  function say(t, type) {
    var m = $('#msg');
    if (!t) { m.textContent = ''; m.className = ''; return; }
    var prefix = type === 'ok' ? '✓ ' : (type === 'err' ? '! ' : '');
    m.textContent = prefix + t;
    m.className = type || '';
  }

  function api(path, opt) {
    opt = opt || {};
    opt.headers = Object.assign({}, opt.headers, token ? { Authorization: 'Bearer ' + token } : {});
    if (opt.json) {
      opt.body = JSON.stringify(opt.json);
      opt.headers['Content-Type'] = 'application/json';
      delete opt.json;
    }
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && path !== '/api/admin/login') logout();
        if (!r.ok) throw new Error(d.error || 'Gagal.');
        return d;
      });
    });
  }

  function logout() {
    token = '';
    sessionStorage.removeItem('tk');
    $('#panel').hidden = true;
    $('#login').hidden = false;
  }

  function titleFromFilename(name) {
    return String(name || '')
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
  }

  function clearCoverPreview() {
    if (previewObjectUrl) { URL.revokeObjectURL(previewObjectUrl); previewObjectUrl = ''; }
    $('#track-cover').value = '';
    var box = $('#cover-preview');
    box.innerHTML = '';
    box.textContent = '♪';
    $('#clear-cover').hidden = true;
  }

  function renderTracks(tracks) {
    tracks = Array.isArray(tracks) ? tracks : [];
    $('#track-count').textContent = tracks.length + ' / 20';
    $('#nomusic').hidden = tracks.length > 0;
    var delAll = $('#del-all-tracks');
    if (delAll) delAll.hidden = tracks.length < 2;
    var wrap = $('#tracks');
    wrap.innerHTML = '';

    tracks.forEach(function (t, i) {
      var item = document.createElement('div');
      item.className = 'track-item';

      /* kolom cover */
      var ccol = document.createElement('div');
      ccol.className = 'ti-cover-col';
      var cov = document.createElement('div');
      cov.className = 'ti-cover';
      if (t.coverUrl) {
        var im = new Image();
        im.src = t.coverUrl + '?t=' + Date.now();
        im.alt = 'Cover ' + t.title;
        cov.appendChild(im);
      } else {
        cov.textContent = '♪';
      }
      ccol.appendChild(cov);

      var covId = 'cov-' + t.id;
      var covLabel = document.createElement('label');
      covLabel.className = 'file-btn';
      covLabel.setAttribute('for', covId);
      covLabel.textContent = t.coverUrl ? 'Ganti Foto' : 'Tambah Foto';
      var covInput = document.createElement('input');
      covInput.id = covId;
      covInput.type = 'file';
      covInput.accept = 'image/jpeg,image/png,image/webp,image/gif';
      covInput.hidden = true;
      covInput.onchange = function () {
        var f = covInput.files[0];
        if (!f) return;
        var fd = new FormData();
        fd.append('cover', f);
        say('Mengunggah foto cover…');
        api('/api/admin/tracks/' + t.id, { method: 'PATCH', body: fd })
          .then(function () { say('Foto cover diperbarui.', 'ok'); return load(); })
          .catch(function (e) { say(e.message, 'err'); });
      };
      ccol.appendChild(covLabel);
      ccol.appendChild(covInput);

      if (t.coverUrl) {
        var rmCov = document.createElement('button');
        rmCov.type = 'button';
        rmCov.className = 'tiny-link';
        rmCov.textContent = 'Hapus foto';
        rmCov.onclick = function () {
          api('/api/admin/tracks/' + t.id, { method: 'PATCH', json: { removeCover: true } })
            .then(function () { say('Foto cover dihapus.', 'ok'); return load(); })
            .catch(function (e) { say(e.message, 'err'); });
        };
        ccol.appendChild(rmCov);
      }

      /* kolom info & aksi */
      var body = document.createElement('div');
      body.className = 'ti-body';
      if (i === 0) {
        var badge = document.createElement('span');
        badge.className = 'badge-main';
        badge.textContent = '★ Diputar pertama';
        body.appendChild(badge);
      }

      var inputs = document.createElement('div');
      inputs.className = 'ti-inputs';

      var f1 = document.createElement('div');
      var l1 = document.createElement('label');
      l1.setAttribute('for', 'title-' + t.id);
      l1.textContent = 'Judul lagu';
      var titleIn = document.createElement('input');
      titleIn.id = 'title-' + t.id;
      titleIn.value = t.title;
      titleIn.maxLength = 80;
      titleIn.required = true;
      f1.appendChild(l1);
      f1.appendChild(titleIn);

      var f2 = document.createElement('div');
      var l2 = document.createElement('label');
      l2.setAttribute('for', 'artist-' + t.id);
      l2.textContent = 'Penyanyi / keterangan';
      var artistIn = document.createElement('input');
      artistIn.id = 'artist-' + t.id;
      artistIn.value = t.artist || '';
      artistIn.maxLength = 60;
      artistIn.placeholder = 'Opsional';
      f2.appendChild(l2);
      f2.appendChild(artistIn);

      inputs.appendChild(f1);
      inputs.appendChild(f2);
      body.appendChild(inputs);

      var aud = document.createElement('audio');
      aud.className = 'ti-audio';
      aud.controls = true;
      aud.preload = 'none';
      aud.src = t.url;
      body.appendChild(aud);

      var row = document.createElement('div');
      row.className = 'row';

      var saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'ghost';
      saveBtn.textContent = 'Simpan Judul';
      saveBtn.onclick = function () {
        api('/api/admin/tracks/' + t.id, {
          method: 'PATCH',
          json: { title: titleIn.value, artist: artistIn.value }
        })
          .then(function () { say('Judul lagu disimpan.', 'ok'); return load(); })
          .catch(function (e) { say(e.message, 'err'); });
      };
      row.appendChild(saveBtn);

      var audId = 'aud-' + t.id;
      var audLabel = document.createElement('label');
      audLabel.className = 'file-btn';
      audLabel.setAttribute('for', audId);
      audLabel.textContent = 'Ganti File Lagu';
      var audInput = document.createElement('input');
      audInput.id = audId;
      audInput.type = 'file';
      audInput.accept = 'audio/*,.mp3,.m4a,.aac,.ogg,.wav,.flac,.webm';
      audInput.hidden = true;
      audInput.onchange = function () {
        var f = audInput.files[0];
        if (!f) return;
        var fd = new FormData();
        fd.append('audio', f);
        say('Mengganti file lagu…');
        api('/api/admin/tracks/' + t.id, { method: 'PATCH', body: fd })
          .then(function () { say('File lagu diperbarui.', 'ok'); return load(); })
          .catch(function (e) { say(e.message, 'err'); });
      };
      row.appendChild(audLabel);
      row.appendChild(audInput);

      var upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'ghost';
      upBtn.textContent = '↑';
      upBtn.disabled = i === 0;
      upBtn.setAttribute('aria-label', 'Naikkan urutan lagu');
      upBtn.onclick = function () { moveTrack(t.id, 'up'); };
      row.appendChild(upBtn);

      var dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'ghost';
      dnBtn.textContent = '↓';
      dnBtn.disabled = i === tracks.length - 1;
      dnBtn.setAttribute('aria-label', 'Turunkan urutan lagu');
      dnBtn.onclick = function () { moveTrack(t.id, 'down'); };
      row.appendChild(dnBtn);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ghost danger';
      delBtn.textContent = 'Hapus Lagu';
      delBtn.onclick = function () {
        if (!confirm('Hapus lagu "' + t.title + '"?')) return;
        delBtn.disabled = true;
        aud.pause();
        aud.removeAttribute('src');
        aud.load();
        say('Menghapus lagu…');
        api('/api/admin/tracks/' + t.id, { method: 'DELETE' })
          .then(function () { say('Lagu berhasil dihapus.', 'ok'); return load(); })
          .catch(function (e) { delBtn.disabled = false; say(e.message, 'err'); });
      };
      row.appendChild(delBtn);

      body.appendChild(row);
      item.appendChild(ccol);
      item.appendChild(body);
      wrap.appendChild(item);
    });
  }

  function renderPhotos(photos) {
    photos = Array.isArray(photos) ? photos : [];
    $('#count').textContent = photos.length + ' / 24';
    var g = $('#photos');
    g.innerHTML = '';
    photos.forEach(function (p, i) {
      var d = document.createElement('div');
      d.className = 'item';
      var im = new Image();
      im.src = p.url;
      im.alt = p.caption || 'Foto ' + (i + 1);
      d.appendChild(im);
      var cap = document.createElement('input');
      cap.value = p.caption;
      cap.maxLength = 60;
      cap.placeholder = 'Keterangan (opsional)';
      cap.setAttribute('aria-label', 'Keterangan foto ' + (i + 1));
      cap.onchange = function () {
        api('/api/admin/photos/' + p.id, { method: 'PATCH', json: { caption: cap.value } })
          .then(function () { say('Keterangan foto disimpan.', 'ok'); })
          .catch(function (e) { say(e.message, 'err'); });
      };
      d.appendChild(cap);
      var row = document.createElement('div');
      row.className = 'row';
      [
        ['↑', function () { return movePhoto(p.id, 'up'); }],
        ['↓', function () { return movePhoto(p.id, 'down'); }],
        ['Hapus', function () {
          if (!confirm('Hapus foto ini?')) return;
          api('/api/admin/photos/' + p.id, { method: 'DELETE' })
            .then(function () { say('Foto dihapus.', 'ok'); return load(); })
            .catch(function (e) { say(e.message, 'err'); });
        }]
      ].forEach(function (b, k) {
        var bt = document.createElement('button');
        bt.type = 'button';
        bt.textContent = b[0];
        bt.className = k === 2 ? 'ghost danger' : 'ghost';
        bt.onclick = b[1];
        row.appendChild(bt);
      });
      d.appendChild(row);
      g.appendChild(d);
    });
  }

  function load() {
    return fetch('/api/config', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (c) {
      $('#nama').value = c.nama;
      $('#wa').value = c.wa;
      $('#pesan').value = c.pesan;
      renderPhotos(c.photos);
      renderTracks(c.tracks);
    });
  }

  function movePhoto(id, dir) {
    return api('/api/admin/photos/' + id + '/move', { method: 'POST', json: { dir: dir } })
      .then(load)
      .catch(function (e) { say(e.message, 'err'); });
  }
  function moveTrack(id, dir) {
    return api('/api/admin/tracks/' + id + '/move', { method: 'POST', json: { dir: dir } })
      .then(load)
      .catch(function (e) { say(e.message, 'err'); });
  }

  function enter() {
    $('#login').hidden = true;
    $('#panel').hidden = false;
    say('');
    return load();
  }

  $('#login').onsubmit = function (e) {
    e.preventDefault();
    api('/api/admin/login', { method: 'POST', json: { password: $('#pw').value } })
      .then(function (d) {
        token = d.token;
        sessionStorage.setItem('tk', token);
        $('#pw').value = '';
        return enter();
      })
      .catch(function (er) { say(er.message, 'err'); });
  };

  $('#info').onsubmit = function (e) {
    e.preventDefault();
    api('/api/admin/config', {
      method: 'PUT',
      json: { nama: $('#nama').value, wa: $('#wa').value, pesan: $('#pesan').value }
    })
      .then(function () { say('Info tersimpan.', 'ok'); })
      .catch(function (er) { say(er.message, 'err'); });
  };

  $('#track-audio').onchange = function () {
    var f = this.files[0];
    if (f && !$('#track-title').value.trim()) {
      $('#track-title').value = titleFromFilename(f.name);
    }
  };

  $('#track-cover').onchange = function () {
    var f = this.files[0];
    if (!f) { clearCoverPreview(); return; }
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(f);
    var box = $('#cover-preview');
    box.innerHTML = '';
    var im = new Image();
    im.src = previewObjectUrl;
    im.alt = 'Preview cover';
    box.appendChild(im);
    $('#clear-cover').hidden = false;
  };
  $('#clear-cover').onclick = clearCoverPreview;

  $('#add-track').onsubmit = function (e) {
    e.preventDefault();
    var aud = $('#track-audio').files[0];
    var cov = $('#track-cover').files[0];
    var title = $('#track-title').value.trim();
    var artist = $('#track-artist').value.trim();
    if (!aud) { say('Pilih file lagu dulu dari folder.', 'err'); return; }
    if (!title) { say('Isi judul lagu dulu.', 'err'); return; }
    var fd = new FormData();
    fd.append('audio', aud);
    if (cov) fd.append('cover', cov);
    fd.append('title', title);
    fd.append('artist', artist);
    var btn = $('#add-track-btn');
    btn.disabled = true;
    say('Mengunggah lagu & foto cover…');
    api('/api/admin/tracks', { method: 'POST', body: fd })
      .then(function () {
        say('Lagu ditambahkan ke playlist.', 'ok');
        $('#add-track').reset();
        clearCoverPreview();
        return load();
      })
      .catch(function (er) { say(er.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  };

  $('#up').onchange = function () {
    var f = this.files;
    if (!f.length) return;
    var fd = new FormData();
    for (var i = 0; i < f.length; i++) fd.append('photos', f[i]);
    say('Mengunggah foto…');
    api('/api/admin/photos', { method: 'POST', body: fd })
      .then(function (d) { say(d.added + ' foto ditambahkan.', 'ok'); $('#up').value = ''; return load(); })
      .catch(function (er) { say(er.message, 'err'); $('#up').value = ''; });
  };

  $('#del-all-tracks').onclick = function () {
    if (!confirm('Hapus SEMUA lagu di playlist? Tindakan ini tidak bisa dibatalkan.')) return;
    var btn = this;
    btn.disabled = true;
    document.querySelectorAll('#tracks audio').forEach(function (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    });
    say('Menghapus semua lagu…');
    api('/api/admin/tracks', { method: 'DELETE' })
      .then(function () { say('Semua lagu berhasil dihapus.', 'ok'); return load(); })
      .catch(function (e) { say(e.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  };

  $('#logout').onclick = logout;

  if (token) api('/api/admin/check').then(enter).catch(function () {});
})();
