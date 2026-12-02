# Cadê o Ônibus

Mapa que mostra onde estão os ônibus agora, com busca por linha e atualização automática a cada 30 segundos. Funciona no celular.

Começa pelo **Rio de Janeiro** (ônibus e BRT), usando os dados abertos de GPS da prefeitura.

## Como rodar

Precisa do Node.js 18 ou mais novo.

```bash
npm install
npm start
```

Depois abra http://localhost:3000.

## Como funciona

- A prefeitura do Rio publica a posição dos veículos no padrão aberto **GTFS-Realtime**:
  - Ônibus: `https://dados.mobilidade.rio/gtfs/realtime/onibus/vehicle-positions`
  - BRT: `https://dados.mobilidade.rio/gtfs/realtime/brt/vehicle-positions`
- O número da linha vem do GTFS "estático" da prefeitura (`https://dados.mobilidade.rio/gtfs/schedule`), baixado uma vez por dia.
- O navegador não lê esse formato direto, então um pequeno servidor (`server.js`) busca, traduz e entrega os dados para a página.
- O mapa usa Leaflet com o mapa do OpenStreetMap.

## Outras cidades e outros transportes

Muitas cidades do mundo publicam no mesmo padrão GTFS-Realtime (ônibus, metrô, trem, VLT, barcas). Para incluir uma, basta adicionar um item em `src/fontes.js` com o endereço do feed de posições e, se houver, o GTFS estático.

## Testes

```bash
npm test
```

## Licença

MIT
