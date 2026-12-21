/* ورد الصلاة — صفحة حفظ وتسميع */
(function () {
  'use strict';

  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbx9R4dg9GNI6m1rEY0ECW-QfefCp5ji2646PtGCidfNGYYE_1KoRbOv0lHKDtGPSqTa/exec';
  var RECITE_KEY = 'tasmie-labeeb-7f3k9q2x';
  var AUDIO_BASE = 'https://cdn.islamic.network/quran/audio/';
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
  var reciterId = 'ar.alafasy';
  try { reciterId = localStorage.getItem('hifz.reciter') || 'ar.alafasy'; } catch (e) {}

  function audioUrl(g) {
    var r = null;
    for (var i = 0; i < RECITERS.length; i++) { if (RECITERS[i].id === reciterId) r = RECITERS[i]; }
    if (!r) r = RECITERS[0];
    return AUDIO_BASE + r.b + '/' + r.id + '/' + g + '.mp3';
  }
  var STORE = 'hifz.state.v1';

  var state = null;
  var surahs = null;
  var currentSurah = null;
  var audio = new Audio();
  var playing = false;
  var playIndex = 0;
  var sequential = false;

  var recorder = null, stream = null, chunks = [], recBlob = null, recTimer = null, recStart = 0;

  function $(id) { return document.getElementById(id); }
  function ar(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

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

    order.forEach(function (n, i) {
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
        else flashLocked(s.name);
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

  function flashLocked(name) {
    var card = $('current-card');
    card.animate && card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 260 });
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
      d.addEventListener('click', function () { playOne(i); });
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

  function highlight(i) {
    var nodes = document.querySelectorAll('.ayah');
    for (var k = 0; k < nodes.length; k++) nodes[k].classList.toggle('active', k === i);
    if (nodes[i]) nodes[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function playOne(i) {
    if (!currentSurah) return;
    sequential = false;
    playIndex = i;
    startPlay();
  }

  function playAll() {
    if (!currentSurah) return;
    sequential = true;
    playIndex = 0;
    startPlay();
  }

  function startPlay() {
    var a = currentSurah.ayahs[playIndex];
    if (!a) return stopAudio();
    audio.src = audioUrl(a.g);
    audio.play().catch(function () {});
    playing = true;
    highlight(playIndex);
    $('btn-play').textContent = '■ إيقاف';
    $('btn-replay').hidden = false;
  }

  function stopAudio() {
    playing = false;
    try { audio.pause(); } catch (e) {}
    audio.removeAttribute('src');
    var nodes = document.querySelectorAll('.ayah');
    for (var k = 0; k < nodes.length; k++) nodes[k].classList.remove('active');
    $('btn-play').textContent = '▶ اسمع السورة';
  }

  audio.addEventListener('ended', function () {
    if (!playing) return;
    if (!sequential) { stopAudio(); return; }
    playIndex += 1;
    if (playIndex >= currentSurah.ayahs.length) { stopAudio(); return; }
    startPlay();
  });
  audio.addEventListener('error', function () {
    if (!playing) return;
    if (sequential) {
      playIndex += 1;
      if (playIndex < currentSurah.ayahs.length) { startPlay(); return; }
    }
    stopAudio();
  });

  /* ---------- تسجيل ---------- */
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
      .catch(function (e) {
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
    }).catch(function (err) {
      btn.disabled = false;
      btn.textContent = 'إرسال التسميع';
      $('btn-dl').hidden = false;
      recError('الإرسال ما تمش. اتأكد إن النت شغال وجرّب تاني — أو نزّل التسجيل وبعته بأي طريقة تانية.');
    });
  }

  /* ---------- تشغيل ---------- */
  function boot() {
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
        try { localStorage.setItem('hifz.reciter', reciterId); } catch (e) {}
        stopAudio();
      });
    }
    Promise.all([loadState(), fetchJson('data/surahs.json?v=4')]).then(function (res) {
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
    localStorage.removeItem(STORE);
    loadState().then(function (s) { if (s) { state = s; renderList(); } });
  });

  boot();
})();
