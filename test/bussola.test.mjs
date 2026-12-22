// Testes da bússola de apontamento (js/globo-bussola.js): eixos do aparelho pela matriz de rotação do W3C, posição
// do astro na mira e a medida do norte nos dois formatos de evento (iPhone e evento absoluto).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUSSOLA, eixosDoAparelho, naMira, giroParaONorte, fraseDaMira, diferencaDeRumo, vetorDoCeu } from '../js/globo-bussola.js';

const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b} ± ${tol}, veio ${a}`);
const pertoV = (a, b, msg) => a.forEach((x, i) => perto(x, b[i], 1e-9, msg));

test('diferença de rumo pelo caminho mais curto, inclusive passando pelo norte', () => {
  assert.equal(diferencaDeRumo(350, 10), 20);
  assert.equal(diferencaDeRumo(10, 350), -20);
});

test('aparelho deitado com a tela para cima: a traseira aponta para o chão e a borda de cima para o norte', () => {
  const e = eixosDoAparelho(0, 0, 0);
  pertoV(e.frente, [0, 0, -1]); pertoV(e.cima, [0, 1, 0]); pertoV(e.direita, [1, 0, 0]);
  perto(e.altura, -90, 1e-6);
});

test('aparelho em pé: a traseira aponta para o horizonte, no rumo dado pelo alfa (anti-horário)', () => {
  const norte = eixosDoAparelho(0, 90, 0);
  perto(norte.azimute, 0, 1e-6); perto(norte.altura, 0, 1e-6); pertoV(norte.cima, [0, 0, 1]); pertoV(norte.direita, [1, 0, 0]);
  perto(eixosDoAparelho(90, 90, 0).azimute, 270, 1e-6, 'alfa 90 = oeste');
  perto(eixosDoAparelho(270, 90, 0).azimute, 90, 1e-6, 'alfa 270 = leste');
});

test('aparelho erguido para o céu: a altura apontada é beta − 90', () => {
  const e = eixosDoAparelho(0, 128, 0);
  perto(e.altura, 38, 1e-6); perto(e.azimute, 0, 1e-6);
});

test('os eixos são sempre ortogonais e unitários, e o giro só muda o rumo', () => {
  for (const [a, b, g] of [[10, 20, 30], [200, 110, -40], [333, -70, 80], [45, 95, 5]]) {
    const e = eixosDoAparelho(a, b, g), f = eixosDoAparelho(a, b, g, 25);
    const p = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    perto(p(e.direita, e.cima), 0, 1e-9); perto(p(e.direita, e.frente), 0, 1e-9); perto(p(e.cima, e.frente), 0, 1e-9);
    perto(p(e.frente, e.frente), 1, 1e-9);
    perto(f.altura, e.altura, 1e-9); perto(diferencaDeRumo(e.azimute, f.azimute), 25, 1e-6);
  }
});

test('mira: astro no centro, acima, à direita e atrás', () => {
  const e = eixosDoAparelho(0, 128, 0); // aponta para o norte, 38° de altura
  const centro = naMira(e, { azimute: 0, altura: 38 });
  perto(centro.separacao, 0, 1e-4); assert.equal(centro.naMira, true);
  const acima = naMira(e, { azimute: 0, altura: 58 });
  perto(acima.separacao, 20, 1e-6); perto(acima.angulo, 90, 1e-6); assert.equal(acima.naMira, false);
  const direita = naMira(eixosDoAparelho(0, 90, 0), { azimute: 15, altura: 0 });
  perto(direita.separacao, 15, 1e-6); perto(direita.angulo, 0, 1e-6);
  perto(naMira(e, { azimute: 180, altura: 10 }).separacao, 132, 1e-6);
  assert.equal(fraseDaMira(centro, 'Lua'), 'Vendo Lua');
  assert.equal(fraseDaMira(acima, 'Lua'), 'Vire o aparelho para cima: faltam 20°.');
  assert.equal(fraseDaMira(direita, 'Lua'), 'Vire o aparelho para a direita: faltam 15°.');
  assert.ok(BUSSOLA.toleranciaGraus < BUSSOLA.campoGraus);
});

test('vetor do céu: norte no horizonte, leste e zênite', () => {
  pertoV(vetorDoCeu(0, 0), [0, 1, 0]); pertoV(vetorDoCeu(90, 0), [1, 0, 0]); pertoV(vetorDoCeu(123, 90), [0, 0, 1]);
});

test('norte: evento absoluto não precisa de giro; iPhone mede o giro só com o aparelho deitado e leitura válida', () => {
  assert.deepEqual(giroParaONorte({ alpha: 90, beta: 100, gamma: 0, absolute: true }), { giro: 0, incerteza: null });
  assert.equal(giroParaONorte({ alpha: 90, beta: 20, gamma: 0, absolute: false }), null);
  // alfa relativo 30 (borda de cima a 330° do zero do aparelho) e bússola em 10°: faltam 40° no rumo
  assert.deepEqual(giroParaONorte({ alpha: 30, beta: 20, gamma: 0, webkitCompassHeading: 10, webkitCompassAccuracy: 8 }), { giro: 40, incerteza: 8 });
  assert.equal(giroParaONorte({ alpha: 30, beta: 80, gamma: 0, webkitCompassHeading: 10, webkitCompassAccuracy: 8 }), null);
  assert.equal(giroParaONorte({ alpha: 30, beta: 20, gamma: 0, webkitCompassHeading: 10, webkitCompassAccuracy: -1 }), null);
});

test('iPhone: com o giro medido deitado, o rumo da traseira com o aparelho em pé bate com a bússola', () => {
  const g = giroParaONorte({ alpha: 30, beta: 20, gamma: 0, webkitCompassHeading: 10, webkitCompassAccuracy: 8 });
  // o aparelho é erguido sem girar: o alfa continua 30 e a traseira aponta para onde a borda de cima apontava
  perto(eixosDoAparelho(30, 90, 0, g.giro).azimute, 10, 1e-6);
});
