// Servidor do app: entrega a página e repassa os dados de posição já
// decodificados (o navegador não consegue ler o feed da prefeitura direto).
const http = require('http');
const fs = require('fs');
const path = require('path');
const fontes = require('./src/fontes');
const { buscar } = require('./src/posicoes');

const PORTA = process.env.PORT || 3000;
const PUBLICO = path.join(__dirname, 'public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

function json(res, status, dados) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(dados));
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname === '/api/fontes') {
      return json(res, 200, fontes.map(({ id, nome, cidade, modo, centro }) => ({ id, nome, cidade, modo, centro })));
    }
    if (url.pathname === '/api/veiculos') {
      const fonte = fontes.find((f) => f.id === (url.searchParams.get('fonte') || fontes[0].id));
      if (!fonte) return json(res, 404, { erro: 'Fonte não encontrada' });
      let veiculos = await buscar(fonte);
      const linha = (url.searchParams.get('linha') || '').trim().toUpperCase();
      if (linha) veiculos = veiculos.filter((v) => String(v.linha).toUpperCase() === linha);
      return json(res, 200, { fonte: fonte.id, total: veiculos.length, veiculos });
    }
    const arquivo = path.join(PUBLICO, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
    if (!arquivo.startsWith(PUBLICO) || !fs.existsSync(arquivo)) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    fs.createReadStream(arquivo).pipe(res);
  } catch (err) {
    console.error(err);
    json(res, 502, { erro: 'Não consegui ler os dados agora: ' + err.message });
  }
});

if (require.main === module) servidor.listen(PORTA, () => console.log(`Abra http://localhost:${PORTA}`));
module.exports = servidor;
