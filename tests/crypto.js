/* Acceso con usuario y contraseña individuales.
   Los tests y los PDF protegidos están cifrados (AES-256-GCM). Cada persona tiene una entrada en
   tests/access.json que solo se abre con su contraseña (PBKDF2) y le da la clave para descifrar. */
(function () {
  'use strict';
  var enc = new TextEncoder();
  var Auth = window.Auth = { payload: null, K: null, KA: null, isAdmin: false };

  /* ---------- utilidades ---------- */
  function b64d(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function b64e(a) { var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function hex(a) { return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  Auth.b64d = b64d; Auth.b64e = b64e;
  Auth.norm = function (u) { return String(u).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); };
  Auth.idOf = function (alias) {
    return crypto.subtle.digest('SHA-256', enc.encode(Auth.norm(alias))).then(function (h) { return hex(new Uint8Array(h)).slice(0, 32); });
  };
  Auth.pbkdf = function (password, salt, iter) {
    return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  };
  Auth.importKey = function (raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); };
  /* formato: 12 bytes de IV + texto cifrado */
  Auth.seal = function (key, bytes) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, bytes).then(function (ct) {
      ct = new Uint8Array(ct); var out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
    });
  };
  Auth.open = function (key, blob) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: blob.slice(0, 12) }, key, blob.slice(12)).then(function (b) { return new Uint8Array(b); });
  };

  /* ---------- lista de accesos ---------- */
  Auth.accessList = function () {
    return fetch('tests/access.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('noaccess'); return r.json();
    });
  };

  /* ---------- sesión ---------- */
  function setPayload(bytes) {
    Auth.payload = bytes; Auth.isAdmin = bytes.length >= 64; Auth.KA = null;
    return Auth.importKey(bytes.slice(0, 32)).then(function (k) {
      Auth.K = k;
      if (Auth.isAdmin) return Auth.importKey(bytes.slice(32, 64)).then(function (ka) { Auth.KA = ka; });
    });
  }
  function save(bytes, remember) {
    try { sessionStorage.removeItem('ccoo_p'); localStorage.removeItem('ccoo_p'); } catch (e) { }
    try { (remember ? localStorage : sessionStorage).setItem('ccoo_p', b64e(bytes)); } catch (e) { }
  }
  Auth.has = function () { return !!Auth.K; };
  Auth.restore = function () {
    if (Auth.K) return Promise.resolve(true);
    var s = null;
    try { s = sessionStorage.getItem('ccoo_p') || localStorage.getItem('ccoo_p'); } catch (e) { }
    if (!s) return Promise.resolve(false);
    return setPayload(b64d(s)).then(function () { return true; }, function () { return false; });
  };
  Auth.logout = function () {
    Auth.K = null; Auth.KA = null; Auth.payload = null; Auth.isAdmin = false;
    try { sessionStorage.removeItem('ccoo_p'); localStorage.removeItem('ccoo_p'); } catch (e) { }
  };
  Auth.login = function (alias, password, remember) {
    return Auth.accessList().then(function (acc) {
      return Auth.idOf(alias).then(function (id) {
        var u = null;
        for (var i = 0; i < acc.users.length; i++) if (acc.users[i].id === id) u = acc.users[i];
        if (!u) throw new Error('bad');
        return Auth.pbkdf(password, b64d(u.s), acc.iter).then(function (W) {
          return Auth.open(W, b64d(u.w));
        }).then(function (payload) {
          return setPayload(payload).then(function () { save(payload, remember); });
        }, function () { throw new Error('bad'); });
      });
    });
  };

  /* ---------- descifrar archivos ---------- */
  Auth.fetchDec = function (url) {
    /* Si el archivo no está en su carpeta, se busca también en la raíz de la web */
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok && url.indexOf('/') > -1) return fetch(url.split('/').pop(), { cache: 'no-store' });
      return r;
    }).then(function (r) {
      if (!r.ok) throw new Error('404'); return r.arrayBuffer();
    }).then(function (buf) { return Auth.open(Auth.K, new Uint8Array(buf)); });
  };
  Auth.openPdf = function (url, name, page, print) {
    var w = window.open('', '_blank');
    if (w) { try { w.document.write('<p style="font-family:sans-serif">Abriendo documento…</p>'); } catch (e) { } }
    return Auth.fetchDec(url).then(function (bytes) {
      var u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (w && print) {
        w.document.open();
        w.document.write('<!doctype html><title>' + (name || 'Documento') + '</title><body style="margin:0"><iframe id="f" style="border:0;width:100vw;height:100vh"></iframe>');
        w.document.close();
        var fr = w.document.getElementById('f');
        fr.onload = function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { } };
        fr.src = u;
      }
      else if (w) { w.location.href = u + (page ? '#page=' + page : ''); }
      else { var a = document.createElement('a'); a.href = u; a.download = name || 'documento.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
    }).catch(function () { if (w) w.close(); alert('No se ha podido abrir el documento. Cierra sesión y vuelve a entrar.'); });
  };

  /* ---------- formulario de acceso ---------- */
  var css = document.createElement('style');
  css.textContent = '.auth-card{background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:22px;max-width:420px}' +
    '.auth-card h3{margin:0 0 6px}.auth-card label{display:block;font-weight:600;margin:12px 0 4px;font-size:.92rem}' +
    '.auth-card input[type=text],.auth-card input[type=password]{width:100%;padding:11px 12px;border:2px solid #e3e6ea;border-radius:10px;font:inherit}' +
    '.auth-card input:focus{outline:none;border-color:#d7001f}' +
    '.auth-card .chk{display:flex;gap:8px;align-items:center;font-weight:400;margin-top:12px}' +
    '.auth-card .err{color:#a80018;font-weight:600;margin:10px 0 0;min-height:1.2em}' +
    '.auth-card button.go{margin-top:14px;background:#d7001f;color:#fff;border:0;border-radius:999px;padding:11px 24px;font:inherit;font-weight:700;cursor:pointer}' +
    '.auth-card button.go:disabled{opacity:.6;cursor:wait}' +
    '.auth-over{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:100;padding:16px}';
  document.head.appendChild(css);

  Auth.form = function (container, onOk, title, subtitle) {
    var f = document.createElement('form');
    f.setAttribute('autocomplete', 'on');
    f.innerHTML = '<h3></h3><p class="meta" style="color:#5b6470;margin:0 0 4px"></p>' +
      '<label>Usuario</label><input type="text" name="username" autocomplete="username" autocapitalize="none" required>' +
      '<label>Contraseña</label><input type="password" name="password" autocomplete="current-password" required>' +
      '<label class="chk"><input type="checkbox" name="rec"> Mantener la sesión en este dispositivo</label>' +
      '<p class="err" role="alert"></p><button class="go" type="submit">Entrar</button>';
    f.querySelector('h3').textContent = title || 'Acceso para personas autorizadas';
    f.querySelector('.meta').textContent = subtitle || 'Pide tu usuario y contraseña a la sección sindical.';
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var b = f.querySelector('button.go'), err = f.querySelector('.err');
      b.disabled = true; b.textContent = 'Comprobando…'; err.textContent = '';
      Auth.login(f.username.value, f.password.value, f.rec.checked).then(function () { onOk(); }, function (e) {
        b.disabled = false; b.textContent = 'Entrar';
        err.textContent = e && e.message === 'noaccess' ? 'No se ha podido cargar la lista de accesos.' : 'Usuario o contraseña incorrectos.';
        f.password.value = ''; f.password.focus();
      });
    });
    container.appendChild(f);
    setTimeout(function () { f.username.focus(); }, 50);
    return f;
  };
  Auth.modal = function (onOk) {
    var over = document.createElement('div'); over.className = 'auth-over';
    var card = document.createElement('div'); card.className = 'auth-card';
    over.appendChild(card);
    Auth.form(card, function () { over.remove(); onOk(); });
    var c = document.createElement('button'); c.type = 'button'; c.textContent = 'Cancelar';
    c.style.cssText = 'margin-top:10px;background:none;border:0;color:#a80018;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline';
    c.addEventListener('click', function () { over.remove(); });
    card.appendChild(c);
    over.addEventListener('click', function (e) { if (e.target === over) over.remove(); });
    document.body.appendChild(over);
  };
  /* Ejecuta fn cuando haya sesión; si no, pide acceso */
  Auth.require = function (fn) {
    Auth.restore().then(function (ok) { if (ok) fn(); else Auth.modal(fn); });
  };
})();
