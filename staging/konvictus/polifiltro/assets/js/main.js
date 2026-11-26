/* Polifiltro v1: shell (super menu, sheets) e pausa do hero. Sem dependencias. Todo o conteudo funciona sem JS. */
(function () {
  'use strict';
  // super menu: reforca aria-expanded + Esc (a abertura em si e CSS puro)
  document.querySelectorAll('li.has-super').forEach(function (li) {
    var a = li.querySelector(':scope > a');
    function set(v) { a.setAttribute('aria-expanded', v); }
    li.addEventListener('mouseenter', function () { set('true'); });
    li.addEventListener('mouseleave', function () { set('false'); });
    li.addEventListener('focusin', function () { set('true'); });
    li.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) set('false'); });
    // Esc fecha e devolve o foco ao gatilho; so reabre quando o foco sai e volta, ou o mouse sai e volta
    li.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { set('false'); li.classList.add('closed'); a.focus(); }
    });
    function reabrivel() { li.classList.remove('closed'); }
    li.addEventListener('mouseleave', reabrivel);
    li.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) reabrivel(); });
  });
  // app shell: abas abrem bottom sheets so no mobile; sem JS cada aba e um link normal
  var mq = matchMedia('(max-width:980px)');
  document.querySelectorAll('[data-sheet]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!mq.matches) return;
      var d = document.getElementById(a.getAttribute('data-sheet'));
      if (!d || !d.showModal) return;
      e.preventDefault();
      document.querySelectorAll('dialog[open]').forEach(function (o) { o.close(); });
      d.showModal();
    });
  });
  document.querySelectorAll('dialog.sheet').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { d.close(); }); });
  });
  // pausa as animacoes de quem sai da viewport (economia de CPU/bateria)
  if ('IntersectionObserver' in window) {
    var po = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('is-off', !e.isIntersecting); });
    }, { threshold: 0.02 });
    document.querySelectorAll('.hero, .rx, .mapa').forEach(function (el) { po.observe(el); });
  }
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // contadores: o valor final ja esta no HTML; a contagem so embeleza
  var cs = document.querySelectorAll('[data-count]');
  if (cs.length && 'IntersectionObserver' in window && !reduce) {
    var co = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        co.unobserve(e.target);
        var el = e.target, to = parseFloat(el.dataset.count), pre = el.dataset.prefix || '', suf = el.dataset.suffix || '', t0 = null, dur = 1400;
        (function tick(t) {
          if (t0 === null) t0 = t;
          var p = Math.min((t - t0) / dur, 1), v = 1 - Math.pow(2, -10 * p);
          el.textContent = pre + Math.round(to * (p === 1 ? 1 : v)) + suf;
          if (p < 1) requestAnimationFrame(tick);
        })(performance.now());
      });
    }, { rootMargin: '0px 0px -15% 0px' });
    cs.forEach(function (el) { co.observe(el); });
  }
  // mapa: lista de unidades acende o pin correspondente
  var pins = document.querySelectorAll('.pin');
  document.querySelectorAll('#uni-list a').forEach(function (a) {
    var i = +a.dataset.i;
    function on(v) { if (pins[i]) pins[i].classList.toggle('on', v); }
    a.addEventListener('mouseenter', function () { on(true); }); a.addEventListener('mouseleave', function () { on(false); });
    a.addEventListener('focus', function () { on(true); }); a.addEventListener('blur', function () { on(false); });
  });
  var sel = document.getElementById('uni-sel');
  var cards = document.querySelectorAll('.un-card');
  function destacar(i) {  // acende o pin e, na pagina de Unidades, o card correspondente
    pins.forEach(function (p) { p.classList.remove('on'); });
    cards.forEach(function (c) { c.classList.remove('on'); });
    if (pins[i]) pins[i].classList.add('on');
    if (cards[i]) cards[i].classList.add('on');
  }
  cards.forEach(function (c) {
    var i = +c.dataset.i;
    c.addEventListener('mouseenter', function () { if (pins[i]) pins[i].classList.add('on'); });
    c.addEventListener('mouseleave', function () { if (pins[i]) pins[i].classList.remove('on'); });
  });
  if (sel) sel.addEventListener('change', function () {
    var i = sel.selectedIndex - 1;
    destacar(i);
    if (i >= 0 && cards[i]) cards[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  });
  // C2: unidades da pagina (<script id="ddsb-unidades">, gerado do cadastro: build.py no prototipo, ddsb_unidades() no WP). Substitui o PTS fixo e o mapa UF fixo.
  var C2 = { municipios: '', unidades: [] }, elC2 = document.getElementById('ddsb-unidades');
  if (elC2) { try { C2 = JSON.parse(elC2.textContent); } catch (e) { /* sem C2: geo e cotacao caem no comportamento sem JS */ } }
  /* rotear:ini — regra C4, igual no PHP (cotacoes.php). Funcoes puras: testadas fora do navegador. */
  function haversine(la1, lo1, la2, lo2) {
    var r = Math.PI / 180, a = Math.pow(Math.sin((la2 - la1) * r / 2), 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.pow(Math.sin((lo2 - lo1) * r / 2), 2);
    return 6371 * 2 * Math.asin(Math.sqrt(a));
  }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  // unidades: lista do C2; uf: sigla; ll: [lat,lng] da cidade (C1) ou null; explicita: slug vindo da pagina da unidade (?unidade=)
  // devolve {slug, motivo}: slug '' = destino geral ("unidade a definir"); slug null = falta a cidade (UF com mais de 1 unidade)
  function rotear(unidades, uf, ll, explicita) {
    var us = unidades.filter(function (u) { return u.uf === uf; });
    if (!us.length) return { slug: '', motivo: 'sem-unidade' };
    if (explicita && us.some(function (u) { return u.slug === explicita; })) return { slug: explicita, motivo: 'escolhida' };
    if (us.length === 1) return { slug: us[0].slug, motivo: 'unica' };
    if (!ll) return { slug: null, motivo: 'falta-cidade' };
    var best = null, bd = Infinity;  // linha reta SO entre as unidades da mesma UF (decisao registrada: comparar com todas mandaria cidades de MG para SP)
    us.forEach(function (u) { var d = haversine(ll[0], ll[1], u.lat, u.lng); if (d < bd) { bd = d; best = u; } });
    return { slug: best.slug, motivo: 'mais-proxima' };
  }
  /* rotear:fim */
  function unidadePor(sl) { for (var i = 0; i < C2.unidades.length; i++) if (C2.unidades[i].slug === sl) return C2.unidades[i]; return null; }
  function daUf(uf) { return C2.unidades.filter(function (u) { return u.uf === uf; }); }
  // "usar minha localizacao": unidade mais proxima em linha reta (lat/lng do cadastro, na ordem do select = ordem do C2)
  document.querySelectorAll('[data-geo]').forEach(function (b) {
    var msg = document.getElementById('geo-msg');
    function say(t) { if (msg) msg.textContent = t; }
    if (!navigator.geolocation || !C2.unidades.length) { b.hidden = true; return; }
    b.addEventListener('click', function () {
      say('Buscando sua localização…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        var best = 0, bd = Infinity;
        C2.unidades.forEach(function (u, i) { var d = haversine(pos.coords.latitude, pos.coords.longitude, u.lat, u.lng); if (d < bd) { bd = d; best = i; } });
        if (sel) { sel.selectedIndex = best + 1; sel.dispatchEvent(new Event('change')); }
        say('Unidade mais próxima: ' + C2.unidades[best].rotulo + ', a cerca de ' + Math.round(bd) + ' km em linha reta.');
      }, function () { say('Não foi possível ler sua localização. Escolha a cidade na lista.'); }, { timeout: 8000, maximumAge: 600000 });
    });
  });

  // municipios (C1): <UF>.json carregado sob demanda, SO quando a UF tem mais de 1 unidade. Formato [["Bauru",-22.3246,-49.0871],...]
  var cacheMun = {};
  function municipios(uf) {
    if (!cacheMun[uf]) cacheMun[uf] = fetch(C2.municipios + uf + '.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (l) { return l.map(function (c) { return { nome: c[0], n: semAcento(c[0]), ll: [c[1], c[2]] }; }); })
      .catch(function (e) { delete cacheMun[uf]; throw e; });
    return cacheMun[uf];
  }

  // combobox ARIA 1.2 (APG "Editable Combobox With List Autocomplete") por cima do <input name="cidade">; sem JS continua texto livre e o servidor resolve.
  // Microcopy: spec de UX da fase 2 (PROPOSTA). So e ligado nas UFs com mais de 1 unidade (SP/MG/MT); nas outras o input e texto puro.
  function combobox(inp, st, aoEscolher) {
    var id = inp.id, lb = document.createElement('ul'), lista = [], ativo = -1, itens = [], tSt = 0, ligado = false;
    lb.id = id + '-lista'; lb.className = 'cbx-lista'; lb.setAttribute('role', 'listbox'); lb.setAttribute('aria-label', 'Cidades'); lb.hidden = true;
    var wrap = inp.closest('.cbx') || inp.parentNode; wrap.appendChild(lb);  // markup da spec de UI 2.1: div.cbx > label.fld > input + ul.cbx-lista
    function status(t, ja) { clearTimeout(tSt); if (ja) st.textContent = t; else tSt = setTimeout(function () { st.textContent = t; }, 500); }
    function fechar() { lb.hidden = true; wrap.classList.remove('is-open'); if (ligado) inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); ativo = -1; }
    function marcar(i) {
      ativo = i;
      itens.forEach(function (li, k) { li.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      if (i >= 0 && itens[i]) { inp.setAttribute('aria-activedescendant', itens[i].id); itens[i].scrollIntoView({ block: 'nearest' }); } else inp.removeAttribute('aria-activedescendant');
    }
    function escolher(c) { inp.value = c.nome; fechar(); clearTimeout(tSt); aoEscolher(c); }
    function negrito(nome, q) {  // destaca o trecho digitado (posicao calculada sem acento; os nomes IBGE mantem o comprimento ao normalizar)
      var i = semAcento(nome).indexOf(q), e = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
      return i < 0 || !q ? e(nome) : e(nome.slice(0, i)) + '<mark>' + e(nome.slice(i, i + q.length)) + '</mark>' + e(nome.slice(i + q.length));
    }
    function achar(q) { var pre = [], meio = []; lista.forEach(function (c) { var k = c.n.indexOf(q); if (k === 0) pre.push(c); else if (k > 0) meio.push(c); }); return pre.concat(meio); }
    function abrir(r, q, ativa) {
      lb.innerHTML = ''; itens = [];
      r.slice(0, 8).forEach(function (c, k) {
        var li = document.createElement('li'); li.id = id + '-op-' + k; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.innerHTML = negrito(c.nome, q); li._c = c;
        li.addEventListener('pointerdown', function (e) { e.preventDefault(); });  // o foco nunca sai do input
        li.addEventListener('click', function () { escolher(c); });
        lb.appendChild(li); itens.push(li);
      });
      lb.hidden = !r.length; wrap.classList.toggle('is-open', !!r.length); inp.setAttribute('aria-expanded', r.length ? 'true' : 'false'); marcar(r.length ? ativa : -1);
    }
    function filtrar() {
      if (!ligado) return;
      var q = semAcento(inp.value);
      aoEscolher(null);
      if (q.length < 2) { fechar(); status('', true); return; }
      var r = achar(q);
      abrir(r, q, -1);
      status(!r.length ? 'Nenhuma cidade encontrada.' : r.length === 1 ? '1 cidade encontrada.' : r.length <= 8 ? r.length + ' cidades encontradas. Use as setas para escolher.'
        : r.length + ' cidades encontradas. Mostrando as 8 primeiras; continue digitando.');
    }
    inp.addEventListener('input', filtrar);
    inp.addEventListener('focus', function () { if (ligado && matchMedia('(max-width:560px)').matches) inp.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); });
    inp.addEventListener('keydown', function (e) {
      if (!ligado) return;
      var n = itens.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (lb.hidden) { var q = semAcento(inp.value); if (q.length < 2) return; var r = achar(q); abrir(r, q, e.altKey ? -1 : (e.key === 'ArrowDown' ? 0 : Math.min(r.length, 8) - 1)); return; }
        marcar(e.key === 'ArrowDown' ? (ativo + 1) % n : (ativo <= 0 ? n - 1 : ativo - 1));
      } else if (e.key === 'Enter') {
        if (!lb.hidden) { e.preventDefault(); if (ativo >= 0) escolher(itens[ativo]._c); else fechar(); }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (!lb.hidden) fechar(); else if (inp.value) { inp.value = ''; aoEscolher(null); status('', true); }
      } else if (e.key === 'Tab') { fechar(); var c = api.porNome(inp.value); if (c) escolher(c); }
    });
    document.addEventListener('pointerdown', function (e) { if (!wrap.contains(e.target)) fechar(); });
    var api = {
      ligar: function (l) {  // E3: lista carregada; o input vira combobox
        lista = l; ligado = true;
        inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', lb.id);
      },
      desligar: function () {  // E1/E2/E8 e E3b (lista falhou): texto puro de novo
        lista = []; ligado = false; fechar(); status('', true);
        ['role', 'aria-autocomplete', 'aria-expanded', 'aria-controls', 'aria-activedescendant'].forEach(function (a) { inp.removeAttribute(a); });
      },
      ligado: function () { return ligado; },
      porNome: function (v) { var q = semAcento(v); if (!q) return null; for (var i = 0; i < lista.length; i++) if (lista[i].n === q) return lista[i]; return null; },
      achar: function (v) { return achar(semAcento(v)); },
      status: status
    };
    return api;
  }

  // formularios de cotacao (#cotacao e o form rapido do celular). Obrigatorios (D5/D6): nome, telefone OU e-mail, UF, cidade quando a unidade precisa ser
  // calculada (SP/MG/MT sem unidade explicita), aceite LGPD. method=post (WP): validou, o POST nativo segue (o servidor recalcula a unidade e responde 303).
  // method=get (prototipo): envio simulado, so dados NAO pessoais na URL (u, p, segmento, solucao, filtro, uf).
  var SS = 'ddsb-cotacao';  // sessionStorage (so a aba, nunca localStorage): repoe os campos depois de um erro de envio; apagado no sucesso
  function cotacao(f) {
    f.setAttribute('novalidate', '');
    var el = f.elements, px = el.uf.id.replace(/-uf$/, ''), box = f.querySelector('.atende'), fldU = f.querySelector('[data-unidade]'), inpC = el.cidade;
    var opc = f.querySelector('.cid-opc'), dica = document.getElementById(px + '-cidade-dica'), stC = document.getElementById(px + '-cidade-status');
    var selU = el.unidade, sug = el.unidade_sugerida, explicita = '', escolha = '', cidade = null, cb = null, pedido = 0, tentou = false;
    var txtOpc = opc ? opc.innerHTML : '';
    if (fldU) fldU.hidden = true;  // com JS a unidade vem da regra; a troca e o "Prefiro outra unidade"
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
    var campo = { nome: el.nome, contato: el.tel, uf: el.uf, cidade: inpC, lgpd: el.lgpd };
    function erro(nome, msg) {
      var p = f.querySelector('[data-erro="' + nome + '"]'), alvos = nome === 'contato' ? [el.tel, el.email] : [campo[nome]];
      if (p) { if (msg) p.querySelector('.msg').textContent = msg; p.hidden = !msg; }
      alvos.forEach(function (a) { if (!a) return; if (msg) a.setAttribute('aria-invalid', 'true'); else a.removeAttribute('aria-invalid'); });
    }
    function caixa(html, cls) { box.className = 'atende' + (cls ? ' ' + cls : ''); var t = box.querySelector('.atende-c') || box; t.innerHTML = html; }  // troca o texto DENTRO da regiao viva
    if (!box.querySelector('.atende-c')) { box.innerHTML = '<div class="atende-c">' + box.innerHTML + '</div>'; }
    function definir(slugU, sugerida) { if (selU) selU.value = slugU || ''; if (sug) sug.value = sugerida || ''; }
    function nomeUf(uf) { var o = el.uf.querySelector('option[value="' + uf + '"]'); return o ? o.textContent : uf; }
    function radios(us, marcada, sugerida, rotSug) {
      return '<fieldset class="atende-opcoes" id="' + px + '-troca" hidden><legend>Unidade que vai atender você</legend>'
        + us.map(function (u) { return '<label><input type="radio" name="' + px + '-un" value="' + u.slug + '"' + (u.slug === marcada ? ' checked' : '') + '> ' + esc(u.rotulo) + (u.slug === sugerida && rotSug ? ' (' + esc(rotSug) + ')' : '') + '</label>'; }).join('') + '</fieldset>';
    }
    function atualizar() {
      var uf = el.uf.value, us = daUf(uf), multi = us.length > 1;
      if (opc) opc.innerHTML = !uf ? txtOpc : multi && !explicita ? '<abbr class="req" title="obrigatório">*</abbr>' : '(opcional)';
      if (dica) dica.hidden = !(multi && !explicita && cb && cb.ligado());
      if (inpC) { if (multi && !explicita) inpC.setAttribute('aria-required', 'true'); else inpC.removeAttribute('aria-required'); }
      if (!uf) { definir(''); caixa('<p class="atende-t">Escolha o estado para ver qual unidade atende você.</p>', 'atende--neutra'); return; }
      var rs = rotear(C2.unidades, uf, cidade && cidade.ll, ''), r = rotear(C2.unidades, uf, cidade && cidade.ll, explicita || escolha);
      var sugerida = rs.slug || '';
      if (r.slug === '') { definir(''); caixa('<p class="atende-t">Ainda não temos unidade em ' + esc(nomeUf(uf)) + '. Seu pedido vai para a nossa equipe, que indica quem vai atender você.</p>', 'atende--sem'); return; }
      var botao = '';
      if (r.slug === null) {  // E3/E5: falta a cidade; com texto sem casamento, a unidade pode ser escolhida a mao (cidade vira opcional)
        definir('', '');
        var semAchar = cb && cb.ligado() && inpC.value.trim().length >= 2 && !cb.achar(inpC.value).length;
        if (semAchar) botao = '<button type="button" class="link atende-troca" aria-expanded="false" aria-controls="' + px + '-troca">Escolher a unidade</button>' + radios(us, '', '', '');
        caixa('<p class="atende-t">Escolha sua cidade para indicarmos a unidade mais próxima.</p>' + botao, 'atende--neutra');
      } else {
        var u = unidadePor(r.slug), t;
        if (explicita) t = 'Você escolheu a <strong>Polifiltro ' + esc(u.rotulo) + '</strong>.';
        else if (escolha && escolha !== sugerida) t = 'Quem atende você: <strong>Polifiltro ' + esc(u.rotulo) + '</strong>, escolhida por você.';
        else if (r.motivo === 'escolhida') t = 'Você escolheu a <strong>Polifiltro ' + esc(u.rotulo) + '</strong>.';
        else t = 'Quem atende você: <strong>Polifiltro ' + esc(u.rotulo) + '</strong>' + (r.motivo === 'mais-proxima' ? ', a unidade mais próxima de ' + esc(cidade.nome) + '.' : '');
        definir(u.slug, sugerida);
        if (multi) botao = '<button type="button" class="link atende-troca" aria-expanded="false" aria-controls="' + px + '-troca">' + (explicita ? 'Trocar' : 'Prefiro outra unidade') + '</button>'
          + radios(us, u.slug, sugerida, cidade && sugerida ? 'mais próxima de ' + cidade.nome : '');
        var ver = multi ? '' : ' <a class="link" href="' + f.dataset.base + 'unidades/' + u.slug + '/">Ver a unidade ' + esc(u.rotulo.split('/')[0]) + '</a>';
        caixa('<p class="atende-t">' + t + ver + '</p>' + botao, 'atende--definida');
      }
      var bt = box.querySelector('.atende-troca'), fs = box.querySelector('.atende-opcoes');
      if (!bt) return;
      bt.addEventListener('click', function () {
        var on = fs.hidden; fs.hidden = !on; bt.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (on) { var m = fs.querySelector(':checked') || fs.querySelector('input'); if (m) m.focus(); }
      });
      fs.addEventListener('change', function (e) {
        if (explicita) explicita = e.target.value; else escolha = e.target.value;
        if (tentou) erro('cidade', '');
        atualizar();
        var b2 = box.querySelector('.atende-troca'), f2 = box.querySelector('.atende-opcoes');  // mantem os radios abertos e o foco neles
        if (b2 && f2) { f2.hidden = false; b2.setAttribute('aria-expanded', 'true'); var m = f2.querySelector(':checked'); if (m) m.focus(); }
      });
    }
    if (inpC && C2.municipios && stC) cb = combobox(inpC, stC, function (c) { cidade = c; escolha = ''; if (c && tentou) erro('cidade', ''); atualizar(); });
    function trocouUf() {
      var uf = el.uf.value, multi = daUf(uf).length > 1, meu = ++pedido;
      if (tentou) erro('uf', uf ? '' : null);
      cidade = null; escolha = '';
      if (explicita && !daUf(uf).some(function (u) { return u.slug === explicita; })) explicita = '';  // E7a
      if (cb) {
        cb.desligar();
        if (dica) dica.textContent = 'Digite e escolha na lista.';
        if (multi) {
          cb.status('Carregando a lista de cidades…', true); var wc = inpC.closest('.cbx'); if (wc) wc.dataset.estado = 'carregando';
          municipios(uf).then(function (l) {
            if (wc) delete wc.dataset.estado;
            if (meu !== pedido) return;
            cb.ligar(l); cb.status('', true);
            var c = inpC.value && cb.porNome(inpC.value); if (c) { inpC.value = c.nome; cidade = c; }  // autofill que bate com a lista vale como escolha
            atualizar();
          }, function () {  // E3b: sem a lista, segue como texto livre (o servidor resolve)
            if (wc) delete wc.dataset.estado;
            if (meu !== pedido) return;
            cb.status('', true); if (dica) { dica.textContent = 'Não conseguimos carregar a lista. Digite o nome da cidade; nós indicamos a unidade.'; dica.hidden = false; }
          });
        }
      }
      atualizar();
    }
    el.uf.addEventListener('change', trocouUf);
    var base = f.getAttribute('action') || ''; f.dataset.base = base.replace(/obrigado\/?$/, '');
    var q = new URLSearchParams(location.search);
    if (f.id === 'cotacao') {  // links "Cotacao para ..." mandam ?segmento= ?solucao= ?filtro= ?uf= ?unidade=: viram campo ja preenchido
      ['segmento', 'solucao', 'filtro', 'uf'].forEach(function (k) { var v = q.get(k), s = el[k]; if (v && s && s.querySelector('option[value="' + CSS.escape(v) + '"]')) s.value = v; });
      if (q.get('filtro') && !q.get('solucao') && el.solucao) el.solucao.value = 'filtros';
      var un = unidadePor(q.get('unidade') || '');
      if (un) { explicita = un.slug; if (!el.uf.value) el.uf.value = un.uf; }  // E7: unidade explicita; a cidade fica dispensada (decisao do gerente, 26/11)
      if (q.get('envio') === 'erro') {  // E10: volta do servidor com erro; repoe os campos guardados nesta aba e apaga a copia
        try { var g = JSON.parse(sessionStorage.getItem(SS) || 'null'); if (g) Object.keys(g).forEach(function (k) { if (el[k] && el[k].type !== 'checkbox') el[k].value = g[k]; }); sessionStorage.removeItem(SS); } catch (e) { /* sem storage: os campos voltam vazios (aceito) */ }
        var rz = f.querySelector('.erros');
        if (rz) { rz.querySelector('.erros-t').textContent = 'Não foi possível enviar agora. Tente de novo.'; rz.querySelector('ul').innerHTML = ''; rz.hidden = false; setTimeout(function () { rz.focus(); }, 0); }
      }
    }
    if (el.uf.value) trocouUf(); else atualizar();
    // depois do 1o envio com erro, cada campo revalida no change/blur (e limpa o erro quando fica valido); nunca enquanto digita a 1a vez
    [el.nome, el.tel, el.email, el.lgpd, inpC].forEach(function (c) { if (c) c.addEventListener(c.type === 'checkbox' ? 'change' : 'blur', function () { if (tentou) validar(false); }); });
    function validar(tudo) {
      var erros = [], tel = (el.tel && el.tel.value || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''), email = el.email ? el.email.value.trim() : '';
      var uf = el.uf.value, multi = daUf(uf).length > 1;
      function add(nome, msg) { erro(nome, msg || ''); if (msg) erros.push(nome); }
      add('nome', el.nome && el.nome.value.trim().length >= 2 ? '' : 'Informe seu nome.');
      add('contato', !tel && !email ? 'Informe um WhatsApp/telefone ou um e-mail.' : tel && (tel.length < 10 || tel.length > 11) ? 'O número parece incompleto: DDD + número.'
        : email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Confira o e-mail: algo como nome@empresa.com.br.' : '');
      add('uf', uf ? '' : 'Escolha o seu estado para direcionarmos ao atendimento certo.');
      if (inpC) {
        if (!cidade && cb && cb.ligado() && inpC.value) { var c = cb.porNome(inpC.value); if (c) { cidade = c; atualizar(); } }
        var precisa = multi && !explicita && !escolha && !cidade && !(cb && !cb.ligado() && inpC.value.trim());  // lista falhou (E3b): texto livre vale
        add('cidade', !precisa ? '' : !inpC.value.trim() || (cb && cb.achar(inpC.value).length) ? 'Escolha a sua cidade na lista.' : 'Nenhuma cidade encontrada. Confira a grafia ou escolha a unidade.');
      }
      if (el.lgpd) add('lgpd', el.lgpd.checked ? '' : 'Marque o aceite para podermos responder ao seu pedido.');
      if (tudo) atualizar();
      return erros;
    }
    function ocupado(on) {  // E9: aria-disabled (nao disabled, para nao perder o foco) + aria-busy no form
      var bt = f.querySelector('[type=submit]'), sp = bt && bt.querySelector('span');
      if (bt && !bt.dataset.rot && sp) bt.dataset.rot = sp.textContent;
      if (on) { f.setAttribute('aria-busy', 'true'); if (bt) bt.setAttribute('aria-disabled', 'true'); if (sp) sp.textContent = 'Enviando…'; }
      else { f.removeAttribute('aria-busy'); delete f.dataset.enviando; if (bt) bt.removeAttribute('aria-disabled'); if (sp && bt.dataset.rot) sp.textContent = bt.dataset.rot; }
    }
    window.addEventListener('pageshow', function () { ocupado(false); });  // volta pelo historico (bfcache)
    f.addEventListener('submit', function (e) {
      tentou = true;
      var erros = validar(true), resumo = f.querySelector('.erros');
      if (erros.length) {
        e.preventDefault();
        if (erros.length > 1 && resumo) {
          resumo.querySelector('.erros-t').textContent = 'Confira ' + erros.length + ' campos antes de enviar:';
          resumo.querySelector('ul').innerHTML = erros.map(function (k) { var p = f.querySelector('[data-erro="' + k + '"] .msg'); return '<li><a href="#' + campo[k].id + '">' + esc(p ? p.textContent : k) + '</a></li>'; }).join('');
          resumo.hidden = false; resumo.focus();
        } else { if (resumo) resumo.hidden = true; campo[erros[0]].focus(); }
        return;
      }
      if (resumo) resumo.hidden = true;
      if (f.dataset.enviando) { e.preventDefault(); return; }  // bloqueio de duplo envio
      f.dataset.enviando = '1'; ocupado(true);
      if (f.method.toLowerCase() === 'post') {  // WP: guarda os campos so nesta aba (para repor se o servidor devolver erro) e deixa o POST nativo seguir
        try { var g = {}; ['nome', 'tel', 'email', 'segmento', 'solucao', 'filtro', 'uf', 'cidade', 'mensagem'].forEach(function (k) { if (el[k]) g[k] = el[k].value; }); sessionStorage.setItem(SS, JSON.stringify(g)); } catch (x) { /* sem storage */ }
        var bt = f.querySelector('[type=submit]');
        setTimeout(function () { if (f.dataset.enviando && resumo) { resumo.querySelector('.erros-t').textContent = 'Está demorando mais que o normal. Confira sua conexão e tente de novo.'; resumo.querySelector('ul').innerHTML = ''; resumo.hidden = false; ocupado(false); } }, 15000);
        return;
      }
      e.preventDefault();  // prototipo (GET): simula o 303 do servidor, sem nenhum dado pessoal na URL
      try { sessionStorage.removeItem(SS); } catch (x) { /* sem storage */ }
      var qs = new URLSearchParams(), pr = '', ab = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (var i = 0; i < 8; i++) pr += ab[Math.floor(Math.random() * ab.length)];
      if (selU && selU.value) qs.set('u', selU.value);
      qs.set('p', pr);
      ['segmento', 'solucao', 'filtro', 'uf'].forEach(function (k) { if (el[k] && el[k].value) qs.set(k, el[k].value); });
      location.href = f.getAttribute('action') + '?' + qs.toString();
    });
    // resumo de erros: o link leva o foco ao campo e rola ate o ROTULO ficar visivel
    var rs0 = f.querySelector('.erros');
    if (rs0) rs0.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]'); if (!a) return;
      var c = document.getElementById(a.getAttribute('href').slice(1)); if (!c) return;
      e.preventDefault(); var l = c.closest('label, .fld') || c; l.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); c.focus({ preventScroll: true });
    });
  }
  document.querySelectorAll('#cotacao, form.cot').forEach(function (f) { if (f.elements.uf) cotacao(f); });
  // Copa Truck: so simula o envio (sem regra de unidade); nada pessoal na URL
  var copa = document.getElementById('copa');
  if (copa) { copa.setAttribute('novalidate', ''); copa.addEventListener('submit', function (e) { if (copa.method.toLowerCase() === 'post') return; e.preventDefault(); location.href = copa.getAttribute('action'); }); }
  // listagens (noticias, lancamentos): chips filtram por categoria (so no navegador; sem dado externo)
  document.querySelectorAll('[data-filtro]').forEach(function (bar) {
    var main = document.querySelector('.nt-lista');
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cat]'); if (!b || !main) return;
      bar.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      var c = b.dataset.cat;
      main.querySelectorAll('li[data-cat]').forEach(function (li) { li.hidden = !(c === 'Todas' || li.dataset.cat === c); });
    });
  });
  // obrigado: resumo dos campos NAO pessoais da URL (?u= unidade, ?p= protocolo, segmento, solucao, filtro, uf) e o botao do WhatsApp da unidade.
  // No WP o href do #ob-wa vem do servidor (wa.me com protocolo, sem dado pessoal); sem numero cadastrado ele fica oculto. Nunca abre sozinho.
  var recap = document.getElementById('recap'), rot = document.getElementById('rotulos');
  if (recap && rot) {
    var L = JSON.parse(rot.textContent), p = new URLSearchParams(location.search), linhas = [['p', 'Protocolo'], ['segmento', 'Segmento'], ['solucao', 'Solução'], ['filtro', 'Filtro'], ['uf', 'Estado'], ['u', 'Unidade'], ['unidade', 'Unidade']];
    linhas.forEach(function (l) {
      var v = p.get(l[0]); if (!v) return;
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = l[1]; dd.textContent = (L[l[0]] && L[l[0]][v]) || v;
      recap.appendChild(dt); recap.appendChild(dd);
    });
    if (recap.children.length) recap.hidden = false;
    var un = p.get('u') || p.get('unidade'), pr = p.get('p'), card = document.getElementById('ob-unidade'), sem = document.getElementById('ob-sem'), lead = document.querySelector('.fil-hero .lead');
    document.querySelectorAll('#ob-p, .ob-p2').forEach(function (s) { s.textContent = pr || ''; });
    if (card && un && pr && L.u && L.u[un] && card.hidden) {  // WP: o servidor ja monta o card (wa.me com protocolo, sem dado pessoal) e decide o que aparece
      card.hidden = false;
      document.getElementById('ob-uni-t').textContent = 'Polifiltro ' + L.u[un];
      if (lead) lead.textContent = 'Seu pedido nº ' + pr + ' chegou à Polifiltro ' + L.u[un] + '.';  // PROPOSTA (UX 1.5); no WP o servidor já escreve
      var wa = document.getElementById('ob-wa'), a = wa && wa.querySelector('a'), tel = document.getElementById('ob-tel'), nt = L.tel && L.tel[un];
      if (wa && a && /wa\.me\/|stub\.html/.test(a.getAttribute('href') || '')) { wa.hidden = false; a.querySelector('span').textContent = 'Abrir o WhatsApp da Polifiltro ' + L.u[un].split('/')[0]; }
      if (tel && nt) { tel.hidden = false; tel.href = 'tel:+' + nt.replace(/\D/g, ''); tel.querySelector('span').textContent = 'Ligar: ' + nt; }
    } else if (sem && pr && !un && sem.hidden) { sem.hidden = false; if (lead) lead.textContent = 'Seu pedido nº ' + pr + ' chegou à nossa equipe.'; }
    try { sessionStorage.removeItem('ddsb-cotacao'); } catch (e) { /* sem storage */ }
  }
})();
