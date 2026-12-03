// Contas de direção e distância usadas no mapa (também testadas no Node).
(function (raiz) {
  const R = 6371000; // raio da Terra em metros
  const rad = (g) => (g * Math.PI) / 180;

  // Distância em metros entre dois pontos [lat, lon].
  function distancia(a, b) {
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Para onde se vai de a até b, em graus: 0 = norte, 90 = leste, 180 = sul, 270 = oeste.
  function rumo(a, b) {
    const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
    const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  // Direção a mostrar: a que o GPS informa; se não vier, a do deslocamento desde a última
  // posição (se andou o bastante para não ser ruído); senão, mantém a anterior.
  function direcaoDoVeiculo(v, anterior) {
    if (v.direcao != null && Number.isFinite(Number(v.direcao))) return Number(v.direcao) % 360;
    if (anterior && anterior.pos && distancia(anterior.pos, [v.lat, v.lon]) >= 15) return rumo(anterior.pos, [v.lat, v.lon]);
    return anterior ? anterior.direcao : null;
  }

  const api = { distancia, rumo, direcaoDoVeiculo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Rumo = api;
})(typeof window !== 'undefined' ? window : globalThis);
