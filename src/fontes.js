// Lista de fontes de dados. Para adicionar outra cidade ou outro meio de
// transporte, basta incluir um item aqui com um feed GTFS-Realtime de posições.
//
// id          identificador usado na URL (?fonte=...)
// cidade      nome da cidade
// modo        onibus | brt | metro | trem | vlt | barca ...
// posicoes    URL do feed GTFS-Realtime "vehicle positions"
// estatico    URL do GTFS estático (zip) para traduzir rota -> número da linha
// centro      [lat, lon] para centralizar o mapa
module.exports = [
  {
    id: 'rio-onibus',
    nome: 'Rio de Janeiro · Ônibus',
    cidade: 'Rio de Janeiro',
    modo: 'onibus',
    posicoes: 'https://dados.mobilidade.rio/gtfs/realtime/onibus/vehicle-positions',
    estatico: 'https://dados.mobilidade.rio/gtfs/schedule',
    centro: [-22.9068, -43.1729],
  },
  {
    id: 'rio-brt',
    nome: 'Rio de Janeiro · BRT',
    cidade: 'Rio de Janeiro',
    modo: 'brt',
    posicoes: 'https://dados.mobilidade.rio/gtfs/realtime/brt/vehicle-positions',
    estatico: 'https://dados.mobilidade.rio/gtfs/schedule',
    centro: [-22.9500, -43.3700],
  },
];
