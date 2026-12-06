/* Tests interactivos CCOO EMAYA
   Los datos de cada puesto están en tests/data/QU-xx-0x.js (se cargan al elegir el puesto). */
(function () {
  var root = document.getElementById('tt-app');
  if (!root) return;

  var PUESTOS = [
    { code: 'QU-SL-02', name: 'Conductor/a 1ª', area: 'Limpieza' },
    { code: 'QU-SL-03', name: 'Conductor/a recogedor/a 1ª', area: 'Limpieza' },
    { code: 'QU-SL-04', name: 'Conductor/a recogedor/a 2ª', area: 'Limpieza' },
    { code: 'QU-SR-02', name: 'Conductor/a 1ª', area: 'Recogida' },
    { code: 'QU-SR-03', name: 'Conductor/a recogedor/a 1ª', area: 'Recogida' },
    { code: 'QU-SR-04', name: 'Conductor/a recogedor/a 2ª', area: 'Recogida' }
  ];
  var LETRAS = ['A', 'B', 'C', 'D'];

  var st = { code: null, data: null, sim: 1, shuffle: true };

  /* ---------- utilidades ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function store(get, key, val) {
    try {
      var o = JSON.parse(localStorage.getItem('ccoo_tests') || '{}');
      if (get) return o[key];
      o[key] = val; localStorage.setItem('ccoo_tests', JSON.stringify(o));
    } catch (e) { }
  }
  function loadData(code, cb) {
    if (window.TESTDATA && window.TESTDATA[code]) return cb(window.TESTDATA[code]);
    Auth.fetchDec('tests/data/' + code + '.enc').then(function (bytes) {
      window.TESTDATA = window.TESTDATA || {};
      window.TESTDATA[code] = JSON.parse(new TextDecoder().decode(bytes));
      cb(window.TESTDATA[code]);
    }).catch(function () {
      clear(root);
      root.appendChild(el('p', { class: 'aviso', text: 'No se han podido cargar los tests. Cierra sesión y vuelve a entrar, o comprueba que la carpeta "tests" está publicada.' }));
      root.appendChild(el('button', { class: 'link', type: 'button', onclick: function () { Auth.logout(); viewLogin(); }, text: 'Cerrar sesión' }));
    });
  }
  function scrollTop() { var s = document.getElementById('test'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  /* ---------- pantalla 1: elegir puesto ---------- */
  function viewLogin() {
    clear(root);
    var box = el('div', { class: 'auth-card' });
    root.appendChild(box);
    Auth.form(box, function () { viewPuestos(); }, 'Acceso para personas autorizadas', 'Los tests son solo para las personas que autoriza la sección sindical. Pide tu usuario y contraseña.');
  }

  function viewPuestos() {
    clear(root);
    st.code = null; st.data = null;
    root.appendChild(el('p', { class: 'meta' }, [
      'Sesión iniciada. ',
      el('button', { class: 'link', type: 'button', onclick: function () { Auth.logout(); window.TESTDATA = {}; viewLogin(); }, text: 'Cerrar sesión' })
    ]));
    ['Limpieza', 'Recogida'].forEach(function (area) {
      root.appendChild(el('h3', { class: 'subt', text: area }));
      var g = el('div', { class: 'grid' });
      PUESTOS.filter(function (p) { return p.area === area; }).forEach(function (p) {
        g.appendChild(el('button', {
          class: 'puesto', type: 'button',
          onclick: function () { selectPuesto(p.code); }
        }, [el('span', { class: 'etiqueta', text: p.code }), el('strong', { text: p.name }), el('span', { class: 'meta', text: 'Elegir puesto →' })]));
      });
      root.appendChild(g);
    });
  }

  function selectPuesto(code) {
    st.code = code; st.sim = 1;
    clear(root); root.appendChild(el('p', { class: 'sub', text: 'Cargando tests…' }));
    loadData(code, function (d) { st.data = d; viewTests(); scrollTop(); });
  }

  /* ---------- pantalla 2: lista de tests ---------- */
  function viewTests() {
    clear(root);
    var d = st.data;
    var top = el('div', { class: 'tt-top' }, [
      el('button', { class: 'link', type: 'button', onclick: viewPuestos, text: '← Cambiar de puesto' }),
      el('h3', { text: d.code + ' · ' + d.name + ' · ' + d.area })
    ]);
    root.appendChild(top);

    var tabs = el('div', { class: 'tabs' });
    d.sims.forEach(function (s) {
      tabs.appendChild(el('button', {
        type: 'button', class: 'tab' + (s.id === st.sim ? ' on' : ''),
        onclick: function () { st.sim = s.id; viewTests(); },
        text: 'Simulacro ' + s.id + ' (' + s.tests.length + ' tests)'
      }));
    });
    root.appendChild(tabs);

    var sim = d.sims.filter(function (s) { return s.id === st.sim; })[0];

    var opts = el('div', { class: 'opts-row' });
    var chk = el('input', { type: 'checkbox', id: 'tt-mezcla' });
    chk.checked = st.shuffle;
    chk.addEventListener('change', function () { st.shuffle = chk.checked; });
    opts.appendChild(el('label', {}, [chk, ' Mezclar el orden de las respuestas']));
    opts.appendChild(el('a', { href: '#', onclick: function (e) { e.preventDefault(); Auth.openPdf(sim.pdf.replace(/\.pdf$/, '.enc'), sim.pdf.split('/').pop()); }, text: 'Abrir este simulacro en PDF' }));
    root.appendChild(opts);

    var rnd = el('button', {
      class: 'btn', type: 'button', style: 'margin-bottom:18px',
      onclick: function () { startRandom(); }, text: 'Examen aleatorio · 20 preguntas de este puesto'
    });
    root.appendChild(rnd);

    var g = el('div', { class: 'grid tgrid' });
    sim.tests.forEach(function (T) {
      var key = d.code + '|' + sim.id + '|' + T.n;
      var best = store(true, key);
      g.appendChild(el('button', {
        class: 'tbtn', type: 'button',
        onclick: function () { startTest(sim, T); }
      }, [
        el('span', { class: 'n', text: 'Test ' + T.n }),
        el('strong', { text: T.t }),
        el('span', { class: 'meta', text: T.q.length + ' preguntas' + (best != null ? ' · mejor: ' + best + '/' + T.q.length : '') })
      ]));
    });
    root.appendChild(g);
  }

  /* ---------- preparar preguntas ---------- */
  function prepare(rows) {
    return rows.map(function (r) {
      var idx = [0, 1, 2, 3];
      if (st.shuffle && !r[3]) idx = shuffle(idx);
      return { q: r[0], o: idx.map(function (i) { return r[1][i]; }), c: idx.indexOf(r[2]), ns: !!r[3] };
    });
  }
  function startTest(sim, T) {
    run({ title: 'Test ' + T.n + ' · ' + T.t, qs: prepare(T.q), key: st.code + '|' + sim.id + '|' + T.n });
  }
  function startRandom() {
    var all = [];
    st.data.sims.forEach(function (s) { s.tests.forEach(function (T) { T.q.forEach(function (r) { all.push(r); }); }); });
    run({ title: 'Examen aleatorio · ' + st.data.code, qs: prepare(shuffle(all).slice(0, 20)), key: null });
  }

  /* ---------- pantalla 3: hacer el test ---------- */
  function run(cfg) {
    var i = 0, score = 0, wrong = [];
    function show() {
      clear(root);
      var q = cfg.qs[i];
      root.appendChild(el('div', { class: 'tt-top' }, [
        el('button', { class: 'link', type: 'button', onclick: function () { if (confirm('¿Salir del test? Se perderá el progreso.')) viewTests(); }, text: '← Salir del test' }),
        el('h3', { text: cfg.title })
      ]));
      root.appendChild(el('div', { class: 'prog' }, [el('div', { class: 'bar', style: 'width:' + (i / cfg.qs.length * 100) + '%' })]));
      var box = el('div', { class: 'test' });
      box.appendChild(el('div', { class: 'meta', text: 'Pregunta ' + (i + 1) + ' de ' + cfg.qs.length + ' · Aciertos: ' + score }));
      box.appendChild(el('h4', { class: 'preg', text: q.q }));
      var done = false;
      var ops = el('div');
      q.o.forEach(function (txt, k) {
        var b = el('button', { class: 'opcion', type: 'button' }, [el('b', { text: LETRAS[k] + ') ' }), txt]);
        b.addEventListener('click', function () {
          if (done) return; done = true;
          var all = ops.querySelectorAll('button');
          for (var x = 0; x < all.length; x++) all[x].disabled = true;
          all[q.c].classList.add('ok');
          if (k === q.c) { score++; } else { b.classList.add('mal'); wrong.push({ q: q, mine: k }); }
          var last = i === cfg.qs.length - 1;
          var nx = el('button', { class: 'btn', type: 'button', text: last ? 'Ver resultado' : 'Siguiente →' });
          nx.addEventListener('click', function () { i++; if (i >= cfg.qs.length) result(); else show(); });
          box.appendChild(nx); nx.focus();
        });
        ops.appendChild(b);
      });
      box.appendChild(ops);
      root.appendChild(box);
    }
    function result() {
      clear(root);
      var n = cfg.qs.length, pct = Math.round(score / n * 100);
      if (cfg.key) { var prev = store(true, cfg.key); if (prev == null || score > prev) store(false, cfg.key, score); }
      var box = el('div', { class: 'test' });
      box.appendChild(el('h3', { text: cfg.title }));
      box.appendChild(el('p', { class: 'resultado', text: score + ' / ' + n + ' (' + pct + ' %)' }));
      box.appendChild(el('p', { text: pct >= 90 ? '¡Excelente!' : pct >= 70 ? 'Muy bien, sigue así.' : pct >= 50 ? 'Vas por buen camino. Repasa los fallos.' : 'Hay que repasar un poco más. ¡Ánimo!' }));
      var bt = el('div', { class: 'btns', style: 'margin:14px 0' });
      bt.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { run({ title: cfg.title, key: cfg.key, qs: cfg.qs.map(function (x) { var o = x.o, c = x.c; if (st.shuffle && !x.ns) { var idx = shuffle([0, 1, 2, 3]); o = idx.map(function (j) { return x.o[j]; }); c = idx.indexOf(x.c); } return { q: x.q, o: o, c: c, ns: x.ns }; }) }); }, text: 'Repetir' }));
      bt.appendChild(el('button', { class: 'btn', type: 'button', onclick: viewTests, text: 'Volver a los tests' }));
      box.appendChild(bt);
      if (wrong.length) {
        box.appendChild(el('h4', { text: 'Preguntas falladas (' + wrong.length + ')' }));
        wrong.forEach(function (w) {
          box.appendChild(el('div', { class: 'fallo' }, [
            el('p', { class: 'preg', text: w.q.q }),
            el('p', { class: 'mal-t', text: 'Tu respuesta: ' + w.q.o[w.mine] }),
            el('p', { class: 'ok-t', text: 'Correcta: ' + w.q.o[w.q.c] })
          ]));
        });
      }
      root.appendChild(box);
      scrollTop();
    }
    show();
  }

  Auth.restore().then(function (ok) { if (ok) viewPuestos(); else viewLogin(); });
})();
