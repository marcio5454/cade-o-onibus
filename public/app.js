{
  const $ = (id) => document.getElementById(id);
  const mapa = L.map('mapa', { preferCanvas: true }).setView([-22.9068, -43.1729], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  const camada = L.layerGroup().addTo(mapa);
  let fontes = [], linhaAtual = '', timer = null, primeiraVez = true, rodada = 0, pedido = null;
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const lembrar = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const OPCOES = [5, 10, 15, 60];
  let segundos = OPCOES.includes(Number(lembrar('segundos'))) ? Number(lembrar('segundos')) : 5;
  $('intervalo').innerHTML = OPCOES.map((n) => `<option value="${n}">${n} s</option>`).join('');
  $('intervalo').value = String(segundos);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = (ms) => (ms ? new Date(ms).toLocaleTimeString('pt-BR') : '—');

  function popup(v) {
    return `<b>Linha ${esc(v.linha)}</b>${v.nomeLinha ? '<br>' + esc(v.nomeLinha) : ''}` +
      `${v.destino ? '<br>Sentido: ' + esc(v.destino) : ''}` +
      `<br>Veículo: ${esc(v.id)}` +
      `${v.velocidade != null ? '<br>Velocidade: ' + esc(v.velocidade) + ' km/h' : ''}` +
      `<br>Posição às ${esc(hora(v.atualizado))}`;
  }

  // Busca os veículos e só agenda a próxima busca quando esta termina, assim os pedidos
  // nunca se encavalam e uma resposta atrasada não sobrescreve uma mais nova.
  async function carregar() {
    const minha = ++rodada;
    clearTimeout(timer);
    if (pedido) pedido.abort();
    const ctrl = pedido = new AbortController();
    const fonte = $('fonte').value;
    const q = new URLSearchParams({ fonte, _: Date.now() });
    if (linhaAtual) q.set('linha', linhaAtual);
    const limite = setTimeout(() => ctrl.abort(), Math.max(segundos, 20) * 1000);
    try {
      const r = await fetch('/api/veiculos?' + q, { cache: 'no-store', signal: ctrl.signal });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || r.status);
      if (minha !== rodada) return;
      desenhar(d.veiculos);
      const dados = d.horaDados ? ` · dados da prefeitura das ${hora(d.horaDados)}` : '';
      $('info').textContent = `${d.total} veículo(s)${linhaAtual ? ' na linha ' + linhaAtual : ''} · atualizado às ${new Date().toLocaleTimeString('pt-BR')}${dados} · atualiza a cada ${segundos} s`;
      if (!linhaAtual) preencherLinhas(d.veiculos);
    } catch (e) {
      if (minha !== rodada) return;
      const motivo = e.name === 'AbortError' ? 'demorou demais' : e.message;
      $('info').textContent = 'Erro ao buscar dados: ' + motivo + ' (tento de novo em ' + segundos + ' s)';
    } finally {
      clearTimeout(limite);
      if (minha === rodada) {
        pedido = null;
        if (!document.hidden) timer = setTimeout(carregar, segundos * 1000);
      }
    }
  }

  // Com a aba escondida o navegador atrasa os relógios; ao voltar, atualiza na hora.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && $('fonte').value) carregar();
  });

  // De longe, cada veículo é um ponto. Com zoom de bairro para cima (ZOOM_ONIBUS), vira um
  // ônibus com uma seta que aponta para onde ele está indo e que desliza até a nova posição.
  const ZOOM_ONIBUS = 15;
  const DURACAO = 1500; // ms que o ônibus leva deslizando até a posição nova
  const SALTO_MAX = 3000; // m: pulos maiores não são animados (falha do GPS ou ônibus que reapareceu)
  const marcadores = new Map(); // id -> { m, tipo }
  const memoria = new Map(); // id -> { pos, direcao, giro }: última posição e direção conhecidas
  const animando = new Map(); // marcador -> { de, para, inicio }
  let veiculos = [], aberto = null, trocando = false, quadro = null;
  const SVG_ONIBUS = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><rect x="3" y="2" width="14" height="13" rx="3" fill="#fff"/><rect x="5" y="4" width="10" height="5" rx="1" fill="currentColor"/><circle cx="6.5" cy="12" r="1.3" fill="currentColor"/><circle cx="13.5" cy="12" r="1.3" fill="currentColor"/><rect x="5" y="14" width="3" height="4" rx="1" fill="#fff"/><rect x="12" y="14" width="3" height="4" rx="1" fill="#fff"/></svg>';
  const cor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#e63946');

  // Mantém aberto o balão do ônibus que você está olhando quando o mapa se atualiza.
  mapa.on('popupopen', (e) => { aberto = e.popup._source && e.popup._source.veiculoId; });
  mapa.on('popupclose', () => { if (!trocando) aberto = null; });

  function iconeOnibus(v, giro) {
    const seta = giro == null ? '<div class="bus-seta" hidden></div>' : `<div class="bus-seta" style="transform:rotate(${giro}deg)"></div>`;
    const rotulo = linhaAtual ? `<span class="bus-linha">${esc(v.linha)}</span>` : '';
    return L.divIcon({
      className: 'bus', iconSize: [32, 32], iconAnchor: [16, 16], popupAnchor: [0, -14],
      html: `${seta}<div class="bus-corpo" style="background:${cor(v.cor)};color:${cor(v.cor)}">${SVG_ONIBUS}</div>${rotulo}`,
    });
  }

  function criar(tipo, v) {
    const p = [v.lat, v.lon];
    if (tipo === 'onibus') return L.marker(p, { icon: iconeOnibus(v, (memoria.get(v.id) || {}).giro) });
    if (tipo === 'rotulo') return L.marker(p, { icon: L.divIcon({ className: '', html: `<div class="rotulo">${esc(v.linha)}</div>`, iconSize: null }) });
    return L.circleMarker(p, { radius: 5, weight: 1, color: '#fff', fillColor: cor(v.cor), fillOpacity: 0.9 });
  }

  function apontar(m, giro) {
    const s = m.getElement && m.getElement() && m.getElement().querySelector('.bus-seta');
    if (!s) return;
    s.hidden = giro == null;
    if (giro != null) s.style.transform = `rotate(${giro}deg)`;
  }

  // Leva o marcador até a posição nova: deslizando, ou direto quando não há o que animar.
  function mover(m, para, animar) {
    para = L.latLng(para);
    const alvo = animando.has(m) ? animando.get(m).para : m.getLatLng();
    if (alvo.equals(para)) return;
    const de = m.getLatLng();
    if (!animar || mapa.distance(de, para) > SALTO_MAX) { animando.delete(m); m.setLatLng(para); return; }
    animando.set(m, { de, para, inicio: performance.now() });
    if (!quadro) quadro = requestAnimationFrame(passo);
  }

  function passo(agora) {
    quadro = null;
    for (const [m, a] of animando) {
      const t = Math.min(1, (agora - a.inicio) / DURACAO);
      const k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2; // começa e termina devagar
      m.setLatLng([a.de.lat + (a.para.lat - a.de.lat) * k, a.de.lng + (a.para.lng - a.de.lng) * k]);
      if (t === 1) animando.delete(m);
    }
    if (animando.size) quadro = requestAnimationFrame(passo);
  }

  // Ao dar zoom, termina na hora os deslizes em curso para o mapa não tremer.
  function terminarAnimacoes() {
    for (const [m, a] of animando) m.setLatLng(a.para);
    animando.clear();
  }

  // Põe no mapa o que deve aparecer no zoom atual. Com zoom de perto, só os ônibus da
  // área visível (e um pouco em volta) ganham ícone, para o celular não pesar.
  function sincronizar(animar) {
    const perto = mapa.getZoom() >= ZOOM_ONIBUS;
    const tipo = perto ? 'onibus' : linhaAtual ? 'rotulo' : 'ponto';
    const area = perto ? mapa.getBounds().pad(0.5) : null;
    const vistos = new Set();
    trocando = true;
    for (const v of veiculos) {
      if (area && !area.contains([v.lat, v.lon])) continue;
      vistos.add(v.id);
      let e = marcadores.get(v.id);
      if (e && e.tipo !== tipo) { animando.delete(e.m); camada.removeLayer(e.m); e = null; }
      if (!e) {
        const m = criar(tipo, v);
        m.veiculoId = v.id;
        m.bindPopup(popup(v), { autoPan: v.id !== aberto }).addTo(camada);
        if (v.id === aberto) m.openPopup();
        marcadores.set(v.id, { m, tipo });
      } else {
        mover(e.m, [v.lat, v.lon], animar && tipo === 'onibus');
        if (tipo === 'onibus') apontar(e.m, (memoria.get(v.id) || {}).giro);
        e.m.setPopupContent(popup(v));
      }
    }
    for (const [id, e] of marcadores) {
      if (!vistos.has(id)) { animando.delete(e.m); camada.removeLayer(e.m); marcadores.delete(id); }
    }
    trocando = false;
  }

  function limparMapa() {
    animando.clear();
    camada.clearLayers();
    marcadores.clear();
    veiculos = [];
  }

  function desenhar(lista) {
    // Guarda a direção de cada ônibus: a do GPS, ou a calculada pelo quanto ele andou.
    if (memoria.size > 20000) memoria.clear();
    for (const v of lista) {
      const ant = memoria.get(v.id);
      const direcao = Rumo.direcaoDoVeiculo(v, ant);
      const pos = !ant || !ant.pos || Rumo.distancia(ant.pos, [v.lat, v.lon]) >= 15 ? [v.lat, v.lon] : ant.pos;
      let giro = ant ? ant.giro : null;
      if (direcao != null) giro = giro == null ? direcao : giro + ((((direcao - giro) % 360) + 540) % 360) - 180;
      memoria.set(v.id, { pos, direcao, giro });
    }
    veiculos = lista;
    sincronizar(true);
    if (linhaAtual && primeiraVez && lista.length) mapa.fitBounds(lista.map((v) => [v.lat, v.lon]), { padding: [40, 40], maxZoom: 15 });
    primeiraVez = false;
  }

  mapa.on('zoomstart', terminarAnimacoes);
  mapa.on('moveend', () => { if (veiculos.length) sincronizar(false); });

  function preencherLinhas(veiculos) {
    const linhas = [...new Set(veiculos.map((v) => v.linha).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }));
    $('linhas').innerHTML = linhas.map((l) => `<option value="${esc(l)}">`).join('');
  }

  function iniciar() {
    guardar('linha', linhaAtual); guardar('fonte', $('fonte').value);
    primeiraVez = true;
    limparMapa();
    carregar();
  }

  $('busca').addEventListener('submit', (e) => { e.preventDefault(); linhaAtual = $('linha').value.trim().toUpperCase(); iniciar(); });
  $('intervalo').addEventListener('change', () => { segundos = Number($('intervalo').value); guardar('segundos', segundos); iniciar(); });
  $('limpar').addEventListener('click', () => { $('linha').value = ''; linhaAtual = ''; iniciar(); });
  $('fonte').addEventListener('change', () => {
    const f = fontes.find((x) => x.id === $('fonte').value);
    if (f) mapa.setView(f.centro, 11);
    $('linha').value = ''; linhaAtual = ''; iniciar();
  });
  $('local').addEventListener('click', () => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { mapa.setView([p.coords.latitude, p.coords.longitude], 15); L.circleMarker([p.coords.latitude, p.coords.longitude], { radius: 8, color: '#1d4ed8' }).addTo(mapa); },
      () => { $('info').textContent = 'Não consegui pegar sua localização.'; });
  });

  fetch('/api/fontes').then((r) => r.json()).then((lista) => {
    fontes = lista;
    $('fonte').innerHTML = lista.map((f) => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('');
    const f = lista.find((x) => x.id === lembrar('fonte'));
    if (f) { $('fonte').value = f.id; mapa.setView(f.centro, 11); }
    linhaAtual = lembrar('linha'); $('linha').value = linhaAtual;
    iniciar();
  });
}
