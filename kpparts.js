// 会社用の写し（かんじピタッ）にだけ入れる。トロッコの「外から読む立体の部品（three.js など）」を、
// トロッコの画面を開く前にゲーム本体が取り寄せて、画面の中へ直接埋め込む。
// - ゲスト専用・職員用（Apps Script 版）の KPCloud.parts と同じ動き。あちらは iPhone でトロッコが走り、
//   埋め込まずにトロッコの画面が自分で取りに行く写しでは「この きかいでは トロッコが うごきません」になった（2026-12-18 代表の iPhone）。
// - 取り寄せは照合の値（integrity）つき。一度取り寄せた部品は端末（IndexedDB）に覚え、次からはすぐ使う（電波が弱くても間に合うように）。
//   覚えたものも使う前に照合の値と合うか確かめる。合わない・読めない・遅いときは埋め込まず、もとの書き方のまま（外から読む）にまかせる。
// - 覚えるのは公開されている部品だけ。名前も記録も扱わない。部品のほかには何も送らない。
(function () {
  'use strict';
  if (window.KPCloud) return;
  var WAIT = 9000; // 部品を待つ上限（覚えた部品を探す時間も含めて。ゲーム側は全体で10秒まで待つ）
  var dbP = null;
  function db() {
    if (!dbP) dbP = new Promise(function (res) {
      var gone = false; // 打ち切った後に開けたものは閉じる
      var ok = function (d) { if (gone) { try { if (d) d.close(); } catch (e) {} return; } gone = true; if (!d) dbP = null; res(d); }; // 開けなかったら次はまた試す
      try {
        if (!window.indexedDB) return ok(null);
        var rq = indexedDB.open('kpparts', 1);
        rq.onupgradeneeded = function () { try { rq.result.createObjectStore('lib'); } catch (e) {} };
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = rq.onblocked = function () { ok(null); };
      } catch (e) { ok(null); }
      setTimeout(function () { ok(null); }, 3000); // 開けないまま止まる端末があっても待ちすぎない
    });
    return dbP;
  }
  function load(k) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (ok) {
        try {
          setTimeout(function () { ok(null); }, 3000);
          var rq = d.transaction('lib', 'readonly').objectStore('lib').get(k);
          rq.onsuccess = function () { ok(typeof rq.result === 'string' ? rq.result : null); };
          rq.onerror = function () { ok(null); };
        } catch (e) { ok(null); }
      });
    }, function () { return null; });
  }
  function keep(name, sum, s) { // 同じ部品の古い版は消して、置き場をふくらませない。書き終わる（または失敗する）と済む
    return db().then(function (d) {
      if (!d) return;
      return new Promise(function (done) {
        try {
          var tx = d.transaction('lib', 'readwrite'), st = tx.objectStore('lib'), cur = st.openCursor(), k0 = name + '@' + sum;
          tx.oncomplete = tx.onerror = tx.onabort = function () { done(); };
          setTimeout(done, 5000);
          cur.onsuccess = function () {
            var c = cur.result;
            if (c) { var k = String(c.key); if (k.indexOf(name + '@') === 0 && k !== k0) c['delete'](); c['continue'](); }
            else st.put(s, k0);
          };
        } catch (e) { done(); }
      });
    }, function () {});
  }
  function same(s, sum) { // 中身が照合の値と合うか（覚えておいたもの・取り寄せたもの、どちらも必ず確かめる）
    try {
      return crypto.subtle.digest('SHA-384', new TextEncoder().encode(s)).then(function (b) {
        return 'sha384-' + btoa(String.fromCharCode.apply(null, new Uint8Array(b))) === sum;
      }, function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  var going = {}; // 取り寄せ中の部品（同じものを二重に取りに行かない）
  function get(url, name, sum, wait) {
    var k = name + '@' + sum;
    if (!going[k]) {
      var ac = window.AbortController ? new AbortController() : null, cap = setTimeout(function () { if (ac) ac.abort(); }, 90000); // 止まったままの取り寄せは90秒で捨てる
      going[k] = fetch(url, { integrity: sum, mode: 'cors', credentials: 'omit', signal: ac ? ac.signal : undefined })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(function (s) { return same(s, sum).then(function (ok) { if (!ok) throw new Error('SUM'); return s; }); }) // 照合を端末まかせにせず自分でも確かめる
        .then(function (s) { return keep(name, sum, s).then(function () { return s; }, function () { return s; }); })
        .then(function (s) { clearTimeout(cap); delete going[k]; return s; }, function (e) { clearTimeout(cap); delete going[k]; throw e; });
    }
    // 待つのは残り時間まで。間に合わなくても取り寄せは続け、届いたら覚えて次に使う（電波が弱い端末でも2回目から埋め込める）
    var job = going[k];
    return new Promise(function (ok, ng) {
      var t = setTimeout(function () { ng(new Error('TIMEOUT')); }, wait);
      job.then(function (s) { clearTimeout(t); ok(s); }, function (e) { clearTimeout(t); ng(e); });
    });
  }
  function parts(html) {
    var t0 = Date.now(), re = /<script src="(https:\/\/[^"]+\/([\w.]+)\.js)" integrity="(sha384-[\w+\/=]+)"[^>]*><\/script>/g, m, jobs = [];
    while ((m = re.exec(html))) jobs.push({ tag: m[0], url: m[1], name: m[2], sum: m[3] });
    return Promise.all(jobs.map(function (j) {
      return load(j.name + '@' + j.sum).then(function (s) { return s ? same(s, j.sum).then(function (ok) { return ok ? s : null; }) : null; }).then(function (s) {
        if (s) return s;
        return get(j.url, j.name, j.sum, Math.max(500, WAIT - (Date.now() - t0)));
      }).then(function (s) { j.js = s; }, function () {});
    })).then(function () {
      jobs.forEach(function (j) {
        if (!j.js) return;
        var body = '<script>\n' + j.js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--') + '\n<\/script>';
        html = html.replace(j.tag, function () { return body; });
      });
      return html;
    }).catch(function () { return html; });
  }
  window.KPCloud = { parts: parts };
})();
