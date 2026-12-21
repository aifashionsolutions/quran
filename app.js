/* ورد الصلاة — صفحة حفظ وتسميع */
(function () {
  'use strict';

  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbx9R4dg9GNI6m1rEY0ECW-QfefCp5ji2646PtGCidfNGYYE_1KoRbOv0lHKDtGPSqTa/exec';
  var RECITE_KEY = 'tasmie-labeeb-7f3k9q2x';
  var AUDIO_BASE = 'https://cdn.islamic.network/quran/audio/';
  var STORE = 'hifz.state.v1';

  var RECITERS = [
    { id: 'ar.alafasy', name: 'مشاري العفاسي', b: 128 },
    { id: 'ar.husary', name: 'محمود خليل الحصري (مرتّل)', b: 128 },
    { id: 'ar.minshawi', name: 'محمد صديق المنشاوي (مرتّل)', b: 128 },
    { id: 'ar.mahermuaiqly', name: 'ماهر المعيقلي', b: 128 },
    { id: 'ar.hudhaify', name: 'علي الحذيفي', b: 128 },
    { id: 'ar.muhammadayyoub', name: 'محمد أيوب', b: 128 },
    { id: 'ar.shaatree', name: 'أبو بكر الشاطري', b: 128 },
    { id: 'ar.abdulbasitmurattal', name: 'عبد الباسط عبد الصمد (مرتّل)', b: 64 },
    { id: 'ar.abdullahbasfar', name: 'عبد الله بصفر', b: 64 }
  ];

  var state = null;
  var surahs = null;
  var currentSurah = null;
  var audioA = new Audio();
  var audioB = new Audio();
  audioA.preload = 'auto';
  audioB.preload = 'auto';
  var audio = audioA;
  var playing = false;
  var playToken = 0;

  var reciterId = 'ar.alafasy';
  var repeatCount = 3;
  var pauseSec = 2;

  var recorder = null, stream = null, chunks = [], recBlob = null, recTimer = null, recStart = 0;

  function $(id) { return document.getElementById(id); }
  function ar(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function store(key, val) { try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; } }

  function fetchJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  function loadState() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    return fetchJson('data/state.json?t=' + Date.now())
      .then(function (s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {} return s; })
      .catch(function () { return cached; });
  }

  function unlocked(s) { return (s.verified || []).indexOf(s.number) >= 0 || s.number === state.current; }
  function isMemorized(n) { return (state.verified || []).indexOf(n) >= 0; }

  function renderList() {
    var order = state.order || [];
    var list = $('list'); list.innerHTML = '';
    var memList = $('list-mem'); memList.innerHTML = '';

    var doneInOrder = order.filter(isMemorized).length;
    $('bar').style.width = Math.round((doneInOrder / order.length) * 100) + '%';
    $('prog-txt').textContent = 'خلصت ' + ar(doneInOrder) + ' من ' + ar(order.length) + ' سورة من الورد';

    order.forEach(function (n) {
      var s = surahs[n]; if (!s) return;
      var open = unlocked(s);
      var mem = isMemorized(n);
      var li = el('li');
      var b = el('button', 'item' + (open || mem ? '' : ' locked'));
      b.type = 'button';
      b.appendChild(el('span', 'badge ' + (mem ? 'b-mem' : (open ? 'b-open' : 'b-lock')),
        mem ? 'محفوظ' : (open ? 'مفتوحة' : 'مقفولة')));
      b.appendChild(el('span', 'nm', s.short || s.name.replace('سُورَةُ ', '')));
      b.appendChild(el('span', 'badge b-lock', ar(s.ayahs.length) + ' آية'));
      b.addEventListener('click', function () {
        if (open || mem) openSurah(n);
        else flashLocked();
      });
      li.appendChild(b); list.appendChild(li);
      if (n === state.current && !mem) {
        $('cc-name').textContent = s.name.replace('سُورَةُ ', '');
        $('current-card').hidden = false;
        $('btn-open-current').onclick = function () { openSurah(n); };
      }
    });

    (state.memorized || []).forEach(function (n) {
      var s = surahs[n]; if (!s) return;
      var li = el('li');
      var b = el('button', 'item');
      b.type = 'button';
      b.appendChild(el('span', 'badge b-mem', 'محفوظ'));
      b.appendChild(el('span', 'nm', s.short || s.name.replace('سُورَةُ ', '')));
      b.appendChild(el('span', 'badge b-lock', ar(s.ayahs.length) + ' آية'));
      b.addEventListener('click', function () { openSurah(n); });
      li.appendChild(b); memList.appendChild(li);
    });
  }

  function flashLocked() {
    var card = $('current-card');
    if (card.animate) card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 260 });
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function openSurah(n) {
    var s = surahs[n]; if (!s) return;
    currentSurah = s;
    $('s-name').textContent = s.name.replace('سُورَةُ ', '');
    $('s-meta').textContent = ar(s.ayahs.length) + ' آية · ' + (isMemorized(n) ? 'محفوظة قبل كده' : 'ورد النهاردة');
    var box = $('ayat'); box.innerHTML = '';
    s.ayahs.forEach(function (a, i) {
      var d = el('div', 'ayah');
      d.dataset.i = i;
      d.appendChild(document.createTextNode(a.t + ' '));
      d.appendChild(el('span', 'num', '﴿' + ar(a.n) + '﴾'));
      d.addEventListener('click', function () { playFrom(i); });
      box.appendChild(d);
    });
    resetRecUI();
    show('surah');
    window.scrollTo({ top: 0 });
    location.hash = 's' + n;
  }

  function show(which) {
    $('screen-list').hidden = which !== 'list';
    $('screen-surah').hidden = which !== 'surah';
    stopAudio();
  }

  /* ---------- التشغيل ---------- */
  function audioUrl(g) {
    var r = null;
    for (var i = 0; i < RECITERS.length; i++) { if (RECITERS[i].id === reciterId) r = RECITERS[i]; }
    if (!r) r = RECITERS[0];
    return AUDIO_BASE + r.b + '/' + r.id + '/' + g + '.mp3';
  }

  function highlight(i, rep) {
    var nodes = document.querySelectorAll('.ayah');
    for (var k = 0; k < nodes.length; k++) {
      var on = k === i;
      nodes[k].classList.toggle('active', on);
      if (on && repeatCount > 1) nodes[k].setAttribute('data-rep', ar(rep) + ' / ' + ar(repeatCount));
      else nodes[k].removeAttribute('data-rep');
    }
    if (nodes[i]) nodes[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function wait(ms, token) {
    return new Promise(function (res) {
      setTimeout(function () { res(token === playToken); }, ms);
    });
  }

  function playOn(el, src) {
    return new Promise(function (res, rej) {
      var done = function () {
        el.removeEventListener('ended', done);
        el.removeEventListener('error', done);
        res();
      };
      el.addEventListener('ended', done);
      el.addEventListener('error', done);
      if (el.getAttribute('src') !== src) el.src = src;
      try { el.currentTime = 0; } catch (e) {}
      var pr = el.play();
      if (pr && pr.catch) pr.catch(function (err) {
        el.removeEventListener('ended', done);
        el.removeEventListener('error', done);
        rej(err);
      });
    });
  }

  function preload(el, src) {
    if (el.getAttribute('src') === src) return;
    el.src = src;
    try { el.load(); } catch (e) {}
  }

  function runSequence(list) {
    var token = ++playToken;
    playing = true;
    $('btn-play').textContent = '■ إيقاف';
    var cur = audio;
    var other = (cur === audioA) ? audioB : audioA;
    (async function () {
      for (var n = 0; n < list.length; n++) {
        var idx = list[n];
        var src = audioUrl(currentSurah.ayahs[idx].g);
        var nextIdx = list[n + 1];
        if (nextIdx !== undefined) preload(other, audioUrl(currentSurah.ayahs[nextIdx].g));
        for (var rep = 1; rep <= repeatCount; rep++) {
          if (token !== playToken) return;
          audio = cur;
          highlight(idx, rep);
          try {
            await playOn(cur, src);
          } catch (e) {
            if (token !== playToken) return;
            stopAudio();
            var hint = $('play-hint');
            if (hint) { hint.textContent = 'المتصفح منع التشغيل - دوس على «اسمع السورة» تاني.'; hint.hidden = false; }
            return;
          }
          if (token !== playToken) return;
          var lastRep = rep === repeatCount;
          var lastAyah = n === list.length - 1;
          if (pauseSec > 0 && !(lastRep && lastAyah)) {
            if (!(await wait(pauseSec * 1000, token))) return;
          }
        }
        var tmp = cur; cur = other; other = tmp;
      }
      if (token === playToken) stopAudio();
    })();
  }

  function playFrom(i) {
    if (!currentSurah) return;
    var list = [];
    for (var k = i; k < currentSurah.ayahs.length; k++) list.push(k);
    runSequence(list);
  }

  function playAll() {
    if (!currentSurah) return;
    var hint = $('play-hint');
    if (hint) hint.hidden = true;
    var list = [];
    for (var k = 0; k < currentSurah.ayahs.length; k++) list.push(k);
    runSequence(list);
  }

  function stopAudio() {
    playToken++;
    playing = false;
    try { audioA.pause(); } catch (e) {}
    try { audioB.pause(); } catch (e) {}
    audioA.removeAttribute('src');
    audioB.removeAttribute('src');
    audio = audioA;
    var nodes = document.querySelectorAll('.ayah');
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].classList.remove('active');
      nodes[k].removeAttribute('data-rep');
    }
    $('btn-play').textContent = '▶ اسمع السورة';
  }

  /* ---------- التسجيل ---------- */
  function resetRecUI() {
    recBlob = null;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    $('rec-idle').hidden = false;
    $('rec-live').hidden = true;
    $('rec-done').hidden = true;
    $('rec-sent').hidden = true;
    $('rec-error').hidden = true;
    $('btn-dl').hidden = true;
    $('rec-error').textContent = '';
    $('btn-send').disabled = false;
    $('btn-send').textContent = 'إرسال التسميع';
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
  }

  function pickMime() {
    var opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < opts.length; i++) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(opts[i])) return opts[i];
    }
    return '';
  }

  function startRec() {
    $('rec-error').hidden = true;
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      recError('المتصفح ده مش بيدعم التسجيل. افتح الصفحة في كروم.');
      return;
    }
    stopAudio();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (s) {
        stream = s;
        chunks = [];
        var mime = pickMime();
        try { recorder = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s); }
        catch (e) { recorder = new MediaRecorder(s); }
        recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        recorder.onstop = function () {
          var type = (chunks[0] && chunks[0].type) || 'audio/webm';
          recBlob = new Blob(chunks, { type: type });
          $('rec-audio').src = URL.createObjectURL(recBlob);
          $('rec-idle').hidden = true;
          $('rec-live').hidden = true;
          $('rec-done').hidden = false;
          if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
        };
        recorder.start();
        recStart = Date.now();
        $('rec-idle').hidden = true;
        $('rec-live').hidden = false;
        $('rec-done').hidden = true;
        $('rec-timer').textContent = '0:00';
        recTimer = setInterval(function () {
          var s2 = Math.floor((Date.now() - recStart) / 1000);
          $('rec-timer').textContent = Math.floor(s2 / 60) + ':' + ('0' + (s2 % 60)).slice(-2);
        }, 500);
      })
      .catch(function () {
        recError('مش قادر أوصل للميكروفون. لازم تسمح للمتصفح بالميكروفون من إعدادات الموقع.');
      });
  }

  function stopRec() {
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  function recError(msg) {
    var e = $('rec-error');
    e.textContent = msg;
    e.hidden = false;
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  function sendRec() {
    if (!recBlob || !currentSurah) return;
    var btn = $('btn-send');
    btn.disabled = true;
    btn.textContent = 'جاري الإرسال…';
    $('rec-error').hidden = true;
    blobToDataUrl(recBlob).then(function (dataUrl) {
      var body = JSON.stringify({
        type: 'recitation',
        key: RECITE_KEY,
        surah: currentSurah.number,
        surah_name: currentSurah.name,
        ayahs: currentSurah.ayahs.length,
        audio: dataUrl
      });
      return fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: body
      }).then(function (r) { return r.json(); });
    }).then(function (json) {
      if (!json || json.ok === false) throw new Error((json && json.error) || 'send failed');
      $('rec-done').hidden = true;
      $('rec-sent').hidden = false;
      try { localStorage.setItem('hifz.sent.' + currentSurah.number, String(Date.now())); } catch (e) {}
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'إرسال التسميع';
      $('btn-dl').hidden = false;
      recError('الإرسال ما تمش. اتأكد إن النت شغال وجرّب تاني — أو نزّل التسجيل وبعته بأي طريقة تانية.');
    });
  }

  /* ---------- الخيارات ---------- */
  function paintSegs() {
    [['seg-repeat', repeatCount], ['seg-pause', pauseSec]].forEach(function (pair) {
      var box = $(pair[0]);
      if (!box) return;
      var kids = box.querySelectorAll('button');
      for (var i = 0; i < kids.length; i++) {
        kids[i].classList.toggle('on', Number(kids[i].dataset.v) === Number(pair[1]));
      }
    });
  }

  function wireSeg(id, onPick) {
    var box = $(id);
    if (!box) return;
    box.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || t.tagName !== 'BUTTON') return;
      onPick(Number(t.dataset.v));
      paintSegs();
    });
  }

  /* ---------- تشغيل ---------- */
  function boot() {
    var savedReciter = store('hifz.reciter');
    if (savedReciter) reciterId = savedReciter;
    var savedRep = Number(store('hifz.repeat'));
    if (savedRep === 1 || savedRep === 3 || savedRep === 5) repeatCount = savedRep;
    var savedPause = store('hifz.pause');
    if (savedPause === '0' || savedPause === '1' || savedPause === '2') pauseSec = Number(savedPause);

    var sel = $('reciter');
    if (sel) {
      RECITERS.forEach(function (r) {
        var o = document.createElement('option');
        o.value = r.id; o.textContent = r.name;
        if (r.id === reciterId) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        reciterId = sel.value;
        store('hifz.reciter', reciterId);
        stopAudio();
      });
    }

    wireSeg('seg-repeat', function (v) { repeatCount = v; store('hifz.repeat', String(v)); stopAudio(); });
    wireSeg('seg-pause', function (v) { pauseSec = v; store('hifz.pause', String(v)); stopAudio(); });
    paintSegs();

    Promise.all([loadState(), fetchJson('data/surahs.json?v=6')]).then(function (res) {
      state = res[0]; surahs = res[1];
      if (!state) { $('prog-txt').textContent = 'مش قادر أحمّل حالة الورد. جرّب تحديث الصفحة.'; return; }
      renderList();
      var m = (location.hash || '').match(/^#s(\d+)$/);
      if (m && surahs[m[1]] && (unlocked(surahs[m[1]]) || isMemorized(+m[1]))) openSurah(+m[1]);
    }).catch(function () {
      $('prog-txt').textContent = 'مش قادر أحمّل بيانات الصفحة. اتأكد من النت وجرّب تحديث.';
    });
  }

  $('btn-back').addEventListener('click', function () { location.hash = ''; show('list'); renderList(); });
  $('btn-play').addEventListener('click', function () { if (playing) stopAudio(); else playAll(); });
  $('btn-replay').addEventListener('click', function () { playAll(); });
  $('btn-rec').addEventListener('click', startRec);
  $('btn-stop').addEventListener('click', stopRec);
  $('btn-again').addEventListener('click', function () { resetRecUI(); startRec(); });
  $('btn-again2').addEventListener('click', function () { resetRecUI(); startRec(); });
  $('btn-send').addEventListener('click', sendRec);
  $('btn-dl').addEventListener('click', function () {
    if (!recBlob) return;
    var url = URL.createObjectURL(recBlob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'تسميع-' + (currentSurah ? currentSurah.number : 'surah') + '.webm';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });
  $('btn-refresh').addEventListener('click', function () {
    try { localStorage.removeItem(STORE); } catch (e) {}
    loadState().then(function (s) { if (s) { state = s; renderList(); } });
  });

  boot();
})();
