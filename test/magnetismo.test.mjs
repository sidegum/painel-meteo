// Testes da declinação magnética (js/magnetismo.js) contra os valores de teste oficiais do WMM2025
// (NOAA NCEI, arquivo WMM2025_TestValues): data decimal, altura em km, latitude, longitude e declinação em graus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoMagnetico, declinacaoMagnetica } from '../js/magnetismo.js';

const OFICIAIS = [
  [2025.0, 65, 43, 93, 0.50], [2025.0, 94, -29, -110, 15.74], [2025.5, 63, 26, 81, 0.51], [2025.5, 8, -66, 17, -33.14],
  [2025.5, 50, -81, -67, 28.13], [2026.0, 33, -3, -147, 9.71], [2026.0, 82, -64, 87, -81.74], [2026.5, 12, 33, -145, 11.96],
  [2026.5, 86, -11, 167, 10.24], [2027.0, 54, 54, 178, 0.63], [2027.0, 38, 27, -169, 8.48], [2027.5, 77, -68, -7, -16.19],
  [2027.5, 73, -72, 95, -102.64], [2028.0, 1, -76, -75, 29.87], [2028.5, 68, -58, 156, 41.57], [2028.5, 95, 30, 28, 4.56],
  [2029.0, 58, 32, 19, 4.11], [2029.0, 90, -55, -171, 38.65], [2029.5, 93, -2, 158, 7.09], [2029.5, 66, -21, 32, -14.63],
];
const msDoAno = (ano) => { const a = Math.floor(ano), ini = Date.UTC(a, 0, 1); return ini + (ano - a) * (Date.UTC(a + 1, 0, 1) - ini); };

test('declinação confere com os valores de teste oficiais do WMM2025', () => {
  for (const [ano, alt, lat, lon, decl] of OFICIAIS) {
    const d = declinacaoMagnetica(lat, lon, msDoAno(ano), alt);
    assert.ok(Math.abs(d - decl) <= 0.011, `${ano} ${lat},${lon}: esperado ${decl}, veio ${d.toFixed(3)}`);
  }
});

test('Campo Bom: declinação para oeste, perto de 18 graus, e campo fraco da Anomalia do Atlântico Sul', () => {
  const c = campoMagnetico(-29.68, -51.05, Date.parse('2026-12-20T00:00:00Z'));
  assert.ok(c.declinacao < -15 && c.declinacao > -22, `declinação ${c.declinacao}`);
  assert.ok(c.total > 20000 && c.total < 25000, `campo total ${c.total} nT`);
  assert.equal(c.valido, true);
  assert.equal(campoMagnetico(-29.68, -51.05, Date.parse('2031-01-01T00:00:00Z')).valido, false);
});
