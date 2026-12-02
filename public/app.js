{
  const ATUALIZAR_MS = 30000;
  const $ = (id) => document.getElementById(id);
  const mapa = L.map('mapa', { preferCanvas: true }).setView([-22.9068, -43.1729], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  const camada = L.layerGroup().addTo(mapa);
  let fontes = [], linhaAtual = '', timer = null, primeiraVez = true;
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const lembrar = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hora = (ms) => (ms ? new Date(ms).toLocaleTimeString('pt-BR') : '—');

  function popup(v) {
    return `<b>Linha ${esc(v.linha)}</b>${v.nomeLinha ? '<br>' + esc(v.nomeLinha) : ''}` +
      `${v.destino ? '<br>Sentido: ' + esc(v.destino) : ''}` +
      `<br>Veículo: ${esc(v.id)}` +
      `${v.velocidade != null ? '<br>Velocidade: ' + esc(v.velocidade) + ' km/h' : ''}` +
      `<br>Posição às ${esc(hora(v.atualizado))}`;
  }

  async function carregar() {
    const fonte = $('fonte').value;
    const q = new URLSearchParams({ fonte });
    if (linhaAtual) q.set('linha', linhaAtual);
    try {
      const r = await fetch('/api/veiculos?' + q);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || r.status);
      desenhar(d.veiculos);
      $('info').textContent = `${d.total} veículo(s)${linhaAtual ? ' na linha ' + linhaAtual : ''} · atualizado às ${new Date().toLocaleTimeString('pt-BR')} · atualiza a cada 30 s`;
      if (!linhaAtual) preencherLinhas(d.veiculos);
    } catch (e) {
      $('info').textContent = 'Erro ao buscar dados: ' + e.message + ' (tento de novo em 30 s)';
    }
  }

  function desenhar(veiculos) {
    camada.clearLayers();
    const pontos = [];
    for (const v of veiculos) {
      const p = [v.lat, v.lon];
      pontos.push(p);
      const m = linhaAtual
        ? L.marker(p, { icon: L.divIcon({ className: '', html: `<div class="rotulo">${esc(v.linha)}</div>`, iconSize: null }) })
        : L.circleMarker(p, { radius: 5, weight: 1, color: '#fff', fillColor: v.cor || '#e63946', fillOpacity: 0.9 });
      m.bindPopup(popup(v)).addTo(camada);
    }
    if (linhaAtual && primeiraVez && pontos.length) mapa.fitBounds(pontos, { padding: [40, 40], maxZoom: 15 });
    primeiraVez = false;
  }

  function preencherLinhas(veiculos) {
    const linhas = [...new Set(veiculos.map((v) => v.linha).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }));
    $('linhas').innerHTML = linhas.map((l) => `<option value="${esc(l)}">`).join('');
  }

  function iniciar() {
    guardar('linha', linhaAtual); guardar('fonte', $('fonte').value);
    clearInterval(timer);
    primeiraVez = true;
    carregar();
    timer = setInterval(carregar, ATUALIZAR_MS);
  }

  $('busca').addEventListener('submit', (e) => { e.preventDefault(); linhaAtual = $('linha').value.trim().toUpperCase(); iniciar(); });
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
