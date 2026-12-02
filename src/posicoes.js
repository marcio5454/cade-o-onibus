// Lê um feed GTFS-Realtime de posições e devolve uma lista simples de veículos.
const { transit_realtime: rt } = require('gtfs-realtime-bindings');
const estatico = require('./gtfsEstatico');

const tem = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const CACHE_MS = 4 * 1000; // guarda a última leitura por 4 s para não sobrecarregar a prefeitura
const cache = new Map(); // fonte.id -> { quando, veiculos }

function decodificar(buffer, dic = { rotas: {}, viagens: {} }) {
  const feed = rt.FeedMessage.decode(new Uint8Array(buffer));
  const lista = [];
  for (const e of feed.entity) {
    const v = e.vehicle;
    if (!v || !v.position) continue;
    const trip = v.trip || {};
    const viagem = trip.tripId ? dic.viagens[trip.tripId] : null;
    const rotaId = trip.routeId || (viagem && viagem.rota) || '';
    const rota = dic.rotas[rotaId];
    const ts = tem(v, 'timestamp') ? Number(v.timestamp) : null;
    lista.push({
      id: (v.vehicle && (v.vehicle.id || v.vehicle.label)) || e.id,
      linha: rota ? rota.linha : rotaId || (v.vehicle && v.vehicle.label) || '',
      nomeLinha: rota ? rota.nome : '',
      destino: viagem ? viagem.destino : '',
      cor: rota ? rota.cor : null,
      lat: v.position.latitude,
      lon: v.position.longitude,
      velocidade: tem(v.position, 'speed') ? Math.round(v.position.speed * 3.6) : null, // m/s -> km/h
      direcao: tem(v.position, 'bearing') ? v.position.bearing : null,
      atualizado: ts ? ts * 1000 : null,
    });
  }
  return lista;
}

async function buscar(fonte, opcoes = {}) {
  const baixar = opcoes.baixar || (async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Posições: HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  });
  const c = cache.get(fonte.id);
  if (c && Date.now() - c.quando < CACHE_MS) return c.veiculos;
  let dic = { rotas: {}, viagens: {} };
  if (fonte.estatico) {
    try { dic = await estatico.carregar(fonte.estatico, opcoes.baixarEstatico || baixar); }
    catch (err) { console.warn('Sem GTFS estático, mostrando códigos de rota:', err.message); }
  }
  const veiculos = decodificar(await baixar(fonte.posicoes), dic);
  cache.set(fonte.id, { quando: Date.now(), veiculos });
  return veiculos;
}

module.exports = { buscar, decodificar };
