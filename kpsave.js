// 会社用の写しにだけ入れる、記録の受け渡し（ゲーム本体より先に読む）。
// - 記録は外側の画面（職員の入口）が window.name に入れて渡す。ゲームの保存はここで受け取り、外側へ知らせる。
// - 読んだらすぐ window.name を空にする（別のサイトへ移ったときに記録を持って行かせない）。
//   ゲームが自分で読み直したときは、外側に「もう一度」と頼み、最新の記録で開き直してもらう。
// - このページは名前も番号も知らない。端末にも何も残さない（前の子の記録が次の子に出ない）。
// - 外側が無いとき（直接開いた・おためし）は、閉じると消える。
(function () {
  'use strict';
  var init = {};
  try { init = JSON.parse(window.name) || {}; } catch (e) {}
  try { window.name = ''; } catch (e) {}
  if (!init || init.t !== 'asobi') init = { t: 'asobi', origin: '', kv: {} };
  var mem = Object.create(null), framed = window.parent !== window;
  Object.keys(init.kv || {}).forEach(function (k) { if (typeof init.kv[k] === 'string') mem[k] = init.kv[k]; });
  var snap = function () { var o = {}; Object.keys(mem).forEach(function (k) { o[k] = mem[k]; }); return o; };
  function changed() {
    var kv = snap();
    if (framed && init.origin) try { window.parent.postMessage({ t: 'asobi-save', kv: kv }, init.origin); } catch (e) {}
  }
  function set(k, v) { k = String(k); v = String(v); if (mem[k] === v) return; mem[k] = v; changed(); }
  function del(k) { k = String(k); if (!(k in mem)) return; delete mem[k]; changed(); }
  var fake = {
    getItem: function (k) { k = String(k); return k in mem ? mem[k] : null; },
    setItem: set, removeItem: del,
    clear: function () { if (!Object.keys(mem).length) return; mem = Object.create(null); changed(); },
    key: function (i) { return Object.keys(mem)[i] || null; }
  };
  Object.defineProperty(fake, 'length', { get: function () { return Object.keys(mem).length; } });
  Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return fake; } });

  // わんこアイランド用。交互に2つ書く作りなので、新しいほうだけを残す。こわれた控え・エラーの記録は外へ出さない（その場かぎり）。
  var tmp = Object.create(null), SLOT = /^save_[ab]\.json$/;
  window.__KPFILES = {
    name: 'asobi',
    read: async function (n) { return SLOT.test(n) ? fake.getItem('f:' + n) : (n in tmp ? tmp[n] : null); },
    write: async function (n, v) {
      if (!SLOT.test(n)) { tmp[n] = String(v); return; }
      mem['f:' + n] = String(v); delete mem['f:' + (n === 'save_a.json' ? 'save_b.json' : 'save_a.json')]; changed();
    },
    remove: async function (n) { if (SLOT.test(n)) del('f:' + n); else delete tmp[n]; },
    list: async function () { return Object.keys(mem).filter(function (k) { return k.indexOf('f:') === 0; }).map(function (k) { return k.slice(2); }).concat(Object.keys(tmp)); }
  };
  if (framed && !init.origin) { try { window.parent.postMessage({ t: 'asobi-again' }, '*'); } catch (e) {} } // 中身は何も付けない
  if (framed && init.origin) {
    var tell = function (t) { try { window.parent.postMessage({ t: t }, init.origin); } catch (e) {} };
    window.addEventListener('load', function () { tell('asobi-ready'); });
    // 「おわる」の合図。画面を隠したときと同じ動きをさせて、ゲームに最後の記録を書かせてから返事をする。
    window.addEventListener('message', function (e) {
      if (e.source !== window.parent || e.origin !== init.origin || !e.data || e.data.t !== 'asobi-end') return;
      var hide = function (v) {
        try { if (v) Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } }); else delete document.hidden; } catch (x) {}
        var done = document.hidden === v || !v;             // 本当に変わったか読み直す
        if (done) try { document.dispatchEvent(new Event('visibilitychange')); } catch (x) {}
        return done;
      };
      var done = hide(true);
      setTimeout(function () { hide(false); changed(); tell(done ? 'asobi-ended' : 'asobi-end-ng'); }, 600);   // 返事の前に、いまの記録をもう一度まるごと渡す
    });
  }
})();