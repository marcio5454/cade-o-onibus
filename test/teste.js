// Testes com um feed de exemplo (sem internet): node --test
process.env.CACHE_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'onibus-'));
const test = require('node:test');
const assert = require('node:assert');
const AdmZip = require('adm-zip');
const { transit_realtime: rt } = require('gtfs-realtime-bindings');

function feedExemplo() {
  const msg = rt.FeedMessage.create({
    header: { gtfsRealtimeVersion: '2.0', timestamp: 1764700000 },
    entity: [
      { id: '1', vehicle: { trip: { tripId: 'T1' }, vehicle: { id: 'A12345' }, position: { latitude: -22.97, longitude: -43.18, speed: 10 }, timestamp: 1764700000 } },
      { id: '2', vehicle: { trip: { routeId: 'R2' }, vehicle: { id: 'B999' }, position: { latitude: -22.90, longitude: -43.20 } } },
      { id: '3', vehicle: { vehicle: { id: 'C1', label: 'X' } } }, // sem posição: ignorado
    ],
  });
  return Buffer.from(rt.FeedMessage.encode(msg).finish());
}
function zipExemplo() {
  const z = new AdmZip();
  z.addFile('routes.txt', Buffer.from('route_id,route_short_name,route_long_name,route_color\nR1,474,"Jacaré x Copacabana, via Centro",FF0000\nR2,SV10,Teste,\n'));
  z.addFile('trips.txt', Buffer.from('route_id,trip_id,trip_headsign\nR1,T1,Copacabana\n'));
  return z.toBuffer();
}

global.fetch = async (url) => ({
  ok: true, status: 200,
  arrayBuffer: async () => (String(url).includes('schedule') ? zipExemplo() : feedExemplo()),
});

test('decodifica posições e traduz a linha', async () => {
  const { buscar } = require('../src/posicoes');
  const fontes = require('../src/fontes');
  const v = await buscar({ ...fontes[0], id: 'teste' });
  assert.equal(v.length, 2);
  assert.equal(v[0].linha, '474');
  assert.equal(v[0].nomeLinha, 'Jacaré x Copacabana, via Centro');
  assert.equal(v[0].destino, 'Copacabana');
  assert.equal(v[0].velocidade, 36);
  assert.equal(v[1].linha, 'SV10');
});

test('API filtra por linha', async () => {
  const servidor = require('../server');
  await new Promise((ok) => servidor.listen(0, ok));
  const porta = servidor.address().port;
  const http = require('http');
  const get = (p) => new Promise((ok) => http.get(`http://127.0.0.1:${porta}${p}`, (r) => { let s = ''; r.on('data', (c) => (s += c)); r.on('end', () => ok({ status: r.statusCode, body: s })); }));
  const fontes = JSON.parse((await get('/api/fontes')).body);
  assert.ok(fontes.find((f) => f.id === 'rio-onibus'));
  const d = JSON.parse((await get('/api/veiculos?fonte=rio-onibus&linha=474')).body);
  assert.equal(d.total, 1);
  assert.equal(d.veiculos[0].id, 'A12345');
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/../server.js')).status, 404);
  servidor.close();
});

test('não repete leitura em andamento e devolve a hora dos dados', async () => {
  const { buscarComHora } = require('../src/posicoes');
  let baixou = 0;
  const baixar = async () => { baixou++; await new Promise((ok) => setTimeout(ok, 20)); return feedExemplo(); };
  const fonte = { id: 'teste-hora', posicoes: 'http://x/vehicle-positions' };
  const [a, b] = await Promise.all([buscarComHora(fonte, { baixar }), buscarComHora(fonte, { baixar })]);
  assert.equal(baixou, 1);
  assert.equal(a, b);
  assert.equal(a.horaDados, 1764700000 * 1000);
});

test('campos ausentes ficam vazios', () => {
  const { decodificar } = require('../src/posicoes');
  const v = decodificar(feedExemplo());
  assert.equal(v[1].velocidade, null);
  assert.equal(v[1].atualizado, null);
});

test('direção do ônibus: usa a do GPS, senão calcula pelo deslocamento', () => {
  const { rumo, distancia, direcaoDoVeiculo } = require('../public/rumo');
  assert.ok(Math.abs(rumo([-22.9, -43.2], [-22.8, -43.2]) - 0) < 0.5); // norte
  assert.ok(Math.abs(rumo([-22.9, -43.2], [-22.9, -43.1]) - 90) < 0.5); // leste
  assert.ok(Math.abs(rumo([-22.9, -43.2], [-23.0, -43.2]) - 180) < 0.5); // sul
  assert.ok(Math.abs(distancia([-22.9, -43.2], [-22.8, -43.2]) - 11119) < 20);
  assert.equal(direcaoDoVeiculo({ lat: 0, lon: 0, direcao: 370 }, null), 10);
  const ant = { pos: [-22.9, -43.2], direcao: 45 };
  assert.ok(Math.abs(direcaoDoVeiculo({ lat: -22.9, lon: -43.19, direcao: null }, ant) - 90) < 0.5);
  assert.equal(direcaoDoVeiculo({ lat: -22.90001, lon: -43.2, direcao: null }, ant), 45); // parado: mantém
  assert.equal(direcaoDoVeiculo({ lat: 0, lon: 0, direcao: null }, null), null);
});
