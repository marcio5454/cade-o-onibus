// Respostas da API, usadas pelo servidor local (server.js) e pela Vercel (pasta api/).
const fontes = require('./fontes');
const { buscarComHora } = require('./posicoes');

function json(res, status, dados) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(dados));
}

function listarFontes(req, res) {
  json(res, 200, fontes.map(({ id, nome, cidade, modo, centro }) => ({ id, nome, cidade, modo, centro })));
}

async function listarVeiculos(req, res) {
  const url = new URL(req.url, 'http://local');
  const fonte = fontes.find((f) => f.id === (url.searchParams.get('fonte') || fontes[0].id));
  if (!fonte) return json(res, 404, { erro: 'Fonte não encontrada' });
  try {
    const { veiculos: todos, horaDados } = await buscarComHora(fonte);
    let veiculos = todos;
    const linha = (url.searchParams.get('linha') || '').trim().toUpperCase();
    if (linha) veiculos = veiculos.filter((v) => String(v.linha).toUpperCase() === linha);
    json(res, 200, { fonte: fonte.id, total: veiculos.length, horaDados, veiculos });
  } catch (err) {
    console.error(err);
    json(res, 502, { erro: 'Não consegui ler os dados agora: ' + err.message });
  }
}

module.exports = { listarFontes, listarVeiculos, json };
