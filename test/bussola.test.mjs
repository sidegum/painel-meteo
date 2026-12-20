// Testes da bússola de apontamento (js/globo-bussola.js): leitura dos sensores nos dois formatos (iPhone e evento
// absoluto), correção para o norte verdadeiro e o que falta para chegar ao alvo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUSSOLA, leituraDoAparelho, correcao, diferencaDeRumo, fraseDaCorrecao } from '../js/globo-bussola.js';

test('diferença de rumo pelo caminho mais curto, inclusive passando pelo norte', () => {
  assert.equal(diferencaDeRumo(350, 10), 20);
  assert.equal(diferencaDeRumo(10, 350), -20);
  assert.equal(diferencaDeRumo(90, 270), -180);
});

test('iPhone: rumo magnético em sentido horário, somado à declinação; leitura inválida é recusada', () => {
  const l = leituraDoAparelho({ alpha: 123, beta: 35, webkitCompassHeading: 10, webkitCompassAccuracy: 5 }, -18);
  assert.deepEqual(l, { rumo: 352, altura: 35, incerteza: 5 });
  assert.equal(leituraDoAparelho({ alpha: 0, beta: 0, webkitCompassHeading: 10, webkitCompassAccuracy: -1 }, -18), null);
});

test('evento absoluto: alfa é anti-horário, então rumo = 360 − alfa; sem referência absoluta não há rumo', () => {
  assert.equal(leituraDoAparelho({ alpha: 90, beta: 20, absolute: true }, 0).rumo, 270);
  assert.equal(leituraDoAparelho({ alpha: 350, beta: 20, absolute: true }, -18).rumo, 352);
  assert.equal(leituraDoAparelho({ alpha: 90, beta: 20, absolute: false }, 0), null);
  assert.equal(leituraDoAparelho({ alpha: null, beta: null, absolute: true }, 0), null);
});

test('correção: lado e quantidade, e acerto dentro da tolerância', () => {
  const c = correcao({ rumo: 350, altura: 10 }, { azimute: 20, altura: 38 });
  assert.equal(c.virar, 30); assert.equal(c.levantar, 28); assert.equal(c.noAlvo, false);
  assert.equal(fraseDaCorrecao(c, 'Lua'), 'Vire 30° para a direita e levante 28°.');
  assert.equal(correcao({ rumo: 21, altura: 36 }, { azimute: 20, altura: 38 }).noAlvo, true);
  assert.equal(fraseDaCorrecao(correcao({ rumo: 40, altura: 60 }, { azimute: 20, altura: 38 }), 'Lua'), 'Vire 20° para a esquerda e baixe 22°.');
});

test('perto do zênite, a tolerância de rumo vale como arco no céu', () => {
  const c = correcao({ rumo: 0, altura: 85 }, { azimute: 30, altura: 85 });
  assert.ok(30 * Math.cos(85 * Math.PI / 180) < BUSSOLA.toleranciaGraus);
  assert.equal(c.noAlvo, true);
});
