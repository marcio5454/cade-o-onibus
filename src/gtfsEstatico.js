// Baixa o GTFS estático (zip) uma vez por dia e monta os dicionários
// rota -> linha e viagem -> rota, usados para mostrar o número da linha.
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { lerCsv } = require('./csv');

// Na Vercel só a pasta temporária aceita escrita.
const PASTA_CACHE = process.env.CACHE_DIR
  || (process.env.VERCEL ? path.join(require('os').tmpdir(), 'gtfs') : path.join(__dirname, '..', 'cache'));
const UM_DIA = 24 * 60 * 60 * 1000;
const memoria = new Map(); // url -> { quando, dados }

function montar(zipBuffer) {
  const zip = new AdmZip(zipBuffer);
  const ler = (nome) => {
    const e = zip.getEntry(nome);
    return e ? lerCsv(e.getData().toString('utf8')) : [];
  };
  const rotas = {};
  for (const r of ler('routes.txt')) {
    rotas[r.route_id] = {
      linha: r.route_short_name || r.route_id,
      nome: r.route_long_name || '',
      cor: r.route_color ? '#' + r.route_color : null,
    };
  }
  const viagens = {};
  for (const t of ler('trips.txt')) viagens[t.trip_id] = { rota: t.route_id, destino: t.trip_headsign || '' };
  return { rotas, viagens };
}

async function carregar(url, baixar) {
  baixar = baixar || defaultBaixar;
  const m = memoria.get(url);
  if (m && Date.now() - m.quando < UM_DIA) return m.dados;
  const arquivo = path.join(PASTA_CACHE, Buffer.from(url).toString('base64url') + '.zip');
  let buffer = null;
  try {
    const st = fs.statSync(arquivo);
    if (Date.now() - st.mtimeMs < UM_DIA) buffer = fs.readFileSync(arquivo);
  } catch {}
  if (!buffer) {
    buffer = await baixar(url);
    fs.mkdirSync(PASTA_CACHE, { recursive: true });
    fs.writeFileSync(arquivo, buffer);
  }
  const dados = montar(buffer);
  memoria.set(url, { quando: Date.now(), dados });
  return dados;
}

async function defaultBaixar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`GTFS estático: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

module.exports = { carregar, montar };
