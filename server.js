// Servidor local: entrega a página e a API (o navegador não lê o feed da prefeitura direto).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { listarFontes, listarVeiculos } = require('./src/api');

const PORTA = process.env.PORT || 3000;
const PUBLICO = path.join(__dirname, 'public');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const servidor = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://local');
  if (pathname === '/api/fontes') return listarFontes(req, res);
  if (pathname === '/api/veiculos') return listarVeiculos(req, res);
  const arquivo = path.join(PUBLICO, pathname === '/' ? 'index.html' : path.normalize(pathname));
  if (!arquivo.startsWith(PUBLICO) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    res.writeHead(404); return res.end('Não encontrado');
  }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
  fs.createReadStream(arquivo).pipe(res);
});

if (require.main === module) servidor.listen(PORTA, () => console.log(`Abra http://localhost:${PORTA}`));
module.exports = servidor;
