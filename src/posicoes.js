// Lê um feed GTFS-Realtime de posições e devolve uma lista simples de veículos.
const { transit_realtime: rt } = require('gtfs-realtime-bindings');
const estatico = require('./gtfsEstatico');

const tem = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const CACHE_MS = 3 * 1000; // guarda a última leitura por 3 s para não sobrecarregar a prefeitura
const cache = new Map(); // fonte.id -> { quando, veiculos, horaDados }
const emAndamento = new Map(); // fonte.id -> leitura em curso (vários pedidos juntos esperam a mesma)

function lerFeed(buffer) {
  return rt.FeedMessage.decode(new Uint8Array(buffer));
}

function decodificar(buffer, dic = { rotas: {}, viagens: {} }) {
  const feed = Buffer.isBuffer(buffer) || buffer instanceof Uint8Array ? lerFeed(buffer) : buffer;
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

// Baixa sempre a versão mais nova: sem cache do fetch e com um parâmetro que muda a
// cada pedido, para nenhum cache no caminho devolver posições antigas.
async function baixarSemCache(url) {
  const u = new URL(url);
  u.searchParams.set('_', Date.now());
  const r = await fetch(u, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
  if (!r.ok) throw new Error(`Posições: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function ler(fonte, opcoes) {
  const baixar = opcoes.baixar || baixarSemCache;
  let dic = { rotas: {}, viagens: {} };
  if (fonte.estatico) {
    try { dic = await estatico.carregar(fonte.estatico, opcoes.baixarEstatico); }
    catch (err) { console.warn('Sem GTFS estático, mostrando códigos de rota:', err.message); }
  }
  const feed = lerFeed(await baixar(fonte.posicoes));
  const veiculos = decodificar(feed, dic);
  const horaDados = tem(feed.header, 'timestamp') ? Number(feed.header.timestamp) * 1000 : null;
  const c = { quando: Date.now(), veiculos, horaDados };
  cache.set(fonte.id, c);
  return c;
}

// Devolve { veiculos, horaDados }, onde horaDados é a hora em que a prefeitura gerou o feed.
async function buscarComHora(fonte, opcoes = {}) {
  const c = cache.get(fonte.id);
  if (c && Date.now() - c.quando < CACHE_MS) return c;
  if (!emAndamento.has(fonte.id)) {
    emAndamento.set(fonte.id, ler(fonte, opcoes).finally(() => emAndamento.delete(fonte.id)));
  }
  return emAndamento.get(fonte.id);
}

async function buscar(fonte, opcoes = {}) {
  return (await buscarComHora(fonte, opcoes)).veiculos;
}

module.exports = { buscar, buscarComHora, decodificar };
