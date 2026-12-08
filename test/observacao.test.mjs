// Testes do Observatório (js/observacao.js): exemplos numéricos de Meeus (Astronomical Algorithms, 2ª ed.),
// comparação da janela analítica com a busca numérica do Astronomy Engine e limites físicos conhecidos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../vendor/astronomy/astronomy.min.js';
import * as O from '../js/observacao.js';

const CAMPO_BOM = new A.Observer(-29.68, -51.05, 0);
const NOITE_REF = Date.parse('2026-12-07T18:00:00Z'); // 15h locais: a noite de 7 para 8 de dezembro de 2026
const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b} ± ${tol}, veio ${a}`);
const objetos = JSON.parse(readFileSync(new URL('../vendor/ceu/objetos.json', import.meta.url))).objetos;
const M42 = objetos.find((o) => o.id === 'M42'), OMEGA = objetos.find((o) => o.id === 'ngc5139'), M31 = objetos.find((o) => o.id === 'M31');

test('altAz reproduz o exemplo 13.b de Meeus (Vênus visto de Washington)', () => {
  const p = O.altAz(38.921389, -6.719892, 64.352133);
  perto(p.altura, 15.1249, 0.0005);
  perto(p.azimute, 248.0337, 0.0005); // Meeus conta do sul para oeste: 68,0337° + 180°
});

test('tempo sideral bate com os exemplos 12.a e 13.b de Meeus', () => {
  const greenwich = new A.Observer(0, 0, 0);
  perto(O.tempoSideralLocal(greenwich, Date.parse('1987-04-10T00:00:00Z')) / 15, 13 + 10 / 60 + 46.1351 / 3600, 2e-5); // aparente
  perto(O.tempoSideralLocal(greenwich, Date.parse('1987-04-10T19:21:00Z')) / 15, 8 + 34 / 60 + 56.853 / 3600, 2e-5);
});

test('massa de ar: 1 no zênite, 2 a 30°, cerca de 38 no horizonte, nula abaixo dele', () => {
  perto(O.massaDeAr(90), 1, 1e-3);
  perto(O.massaDeAr(30), 1.995, 0.01);
  perto(O.massaDeAr(0.01), 38, 1.5);
  assert.equal(O.massaDeAr(-1), null);
});

test('semiarco: nunca, sempre e o caso do equador celeste', () => {
  assert.equal(O.semiArco(-29.68, 80, 0), 0);      // estrela polar norte nunca nasce em Campo Bom
  assert.equal(O.semiArco(-29.68, -80, 0), 180);   // circumpolar sul
  perto(O.semiArco(-29.68, 0, 0), 90, 1e-9);       // no equador celeste: 12 h acima do horizonte
});

test('noite de Campo Bom em 7/12/2026: ordem dos crepúsculos e duração plausível', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF);
  const ordem = [n.poeSol, n.civil.fim, n.nautico.fim, n.astronomico.fim, n.astronomico.inicio, n.nautico.inicio, n.civil.inicio, n.nasceSol];
  for (let k = 1; k < ordem.length; k++) assert.ok(ordem[k] > ordem[k - 1], `evento ${k} fora de ordem`);
  assert.equal(n.escuro.tipo, 'astronomico');
  // perto do solstício de verão a 29,7°S: pôr do Sol por volta das 19h20 locais (22h20 UTC) e ~6 h de noite astronômica
  perto(n.poeSol, Date.parse('2026-12-07T22:20:00Z'), 12 * 60000, 'pôr do Sol');
  perto(n.minutosEscuros / 60, 6.85, 0.25, 'horas de noite astronômica'); // Sol a −18° das ~20h56 às ~03h47
  // altura do Sol nos limites
  // os crepúsculos são definidos pela altura geométrica do centro do Sol (sem refração)
  const alt = (t) => { const e = A.Equator('Sun', new Date(t), CAMPO_BOM, true, true); return A.Horizon(new Date(t), CAMPO_BOM, e.ra, e.dec, null).altitude; };
  perto(alt(n.astronomico.fim), -18, 0.02); perto(alt(n.nautico.inicio), -12, 0.02); perto(alt(n.civil.fim), -6, 0.02);
  assert.ok(n.minutosSemLua <= n.minutosEscuros + 1e-6);
});

test('noite em curso: de madrugada a referência é a noite que começou na véspera', () => {
  const tarde = O.noiteDe(CAMPO_BOM, NOITE_REF), madrugada = O.noiteDe(CAMPO_BOM, Date.parse('2026-12-08T05:00:00Z'));
  perto(madrugada.poeSol, tarde.poeSol, 1000);
  perto(madrugada.nasceSol, tarde.nasceSol, 1000);
});

test('céu sem Lua: os trechos têm mesmo a Lua abaixo do horizonte e o Sol abaixo de −18°', () => {
  for (const dia of [0, 5, 10, 15, 20, 25]) {
    const n = O.noiteDe(CAMPO_BOM, NOITE_REF + dia * 86400000);
    for (const i of n.semLua) for (const t of [i.inicio + 60000, (i.inicio + i.fim) / 2, i.fim - 60000]) {
      const m = A.Equator('Moon', new Date(t), CAMPO_BOM, true, true);
      assert.ok(A.Horizon(new Date(t), CAMPO_BOM, m.ra, m.dec, 'normal').altitude < 0.3, `Lua acima do horizonte no dia +${dia}`);
      assert.ok(t >= n.escuro.inicio && t <= n.escuro.fim);
    }
  }
});

test('latitude alta no verão: sem noite astronômica, a janela cai para a náutica', () => {
  const n = O.noiteDe(new A.Observer(52, 0, 0), Date.parse('2026-06-21T12:00:00Z'));
  assert.equal(n.astronomico.fim, null);
  assert.equal(n.escuro.tipo, 'nautico');
});

test('janela analítica bate com a curva numérica do Astronomy Engine (M42, Ômega Centauri, M31)', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF), rot = O.rotacaoParaData(n.meio);
  for (const ob of [M42, OMEGA, M31]) {
    const p = O.paraData(ob.ra, ob.dec, rot);
    const j = O.janelaFixa(p.ra, p.dec, CAMPO_BOM, n.escuro.inicio, n.escuro.fim, 30);
    const curva = O.curvaDeAltura({ ra: ob.ra, dec: ob.dec }, CAMPO_BOM, n.escuro.inicio, n.escuro.fim, 1);
    const acima = curva.filter((c) => c.altura >= 30).length; // a curva tem refração (1,7′ a 30°): tolerância abaixo
    perto(j.minutos, acima, 4, `${ob.id}: minutos acima de 30°`);
    const max = curva.reduce((a, b) => (b.altura > a.altura ? b : a));
    perto(j.melhor.altura, max.altura, 0.1, `${ob.id}: altura máxima`);
    if (j.transito.noIntervalo) perto(j.melhor.ms, max.ms, 2 * 60000, `${ob.id}: instante do máximo`);
  }
});

test('M31 nunca passa de 19° em Campo Bom e Ômega Centauri passa de 70°', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF);
  perto(O.janelaFixa(M31.ra, M31.dec, CAMPO_BOM, n.escuro.inicio, n.escuro.fim).transito.altura, 19.0, 0.3);
  perto(O.janelaFixa(OMEGA.ra, OMEGA.dec, CAMPO_BOM, n.escuro.inicio, n.escuro.fim).transito.altura, 72.2, 0.3);
});

test('apontamento: J2000 do catálogo preservado, ângulo horário = TSL − AR da data, lado do meridiano', () => {
  const t = Date.parse('2026-12-08T03:00:00Z');
  const a = O.apontamento({ ra: M42.ra, dec: M42.dec }, CAMPO_BOM, t);
  perto(a.raJ2000, M42.ra, 1e-9); perto(a.decJ2000, M42.dec, 1e-9);
  perto(a.raData - a.raJ2000, 0.33, 0.08, 'precessão em AR de 2000 a 2026,9'); // ~46″/ano × cos... ≈ 0,33°
  perto((((a.tsl - a.raData / 15 + 12) % 24) + 24) % 24 - 12, a.anguloHorario, 1e-6);
  assert.equal(a.lado, a.anguloHorario < 0 ? 'leste' : 'oeste');
  assert.equal(a.sigla, 'Ori');
  assert.ok(a.altura > a.alturaGeometrica, 'a refração levanta o alvo');
  perto(a.massaDeAr, O.massaDeAr(a.altura), 1e-12);
});

test('plano do alvo: melhor instante dentro da janela escura e Lua coerente', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF);
  const p = O.planoDoAlvo({ ra: M42.ra, dec: M42.dec }, CAMPO_BOM, n, { bortle: 6 });
  assert.ok(p.melhor.ms >= n.escuro.inicio && p.melhor.ms <= n.escuro.fim);
  assert.ok(p.melhor.altura > 60, 'Órion passa alto em dezembro');
  assert.ok(p.minutosSemLua <= p.minutos);
  assert.ok(p.lua.separacao > 0 && p.lua.separacao < 180);
  assert.ok(p.transito.naNoite);
  const jup = O.planoDoAlvo({ corpo: 'Jupiter' }, CAMPO_BOM, n);
  assert.ok(jup.curva.length > 100 && jup.altMin === O.OBS.alturaMinPlaneta);
});

test('clarão da Lua (Krisciunas e Schaefer): nulo sem Lua, forte na cheia, cresce ao chegar perto', () => {
  const base = { alturaAlvo: 60, fundo: 21.7 };
  assert.equal(O.claraoDaLua({ ...base, anguloFase: 0, alturaLua: -5, separacao: 90 }).delta, 0);
  const cheia = O.claraoDaLua({ ...base, anguloFase: 0, alturaLua: 50, separacao: 60 });
  assert.ok(cheia.delta > 2.5 && cheia.delta < 4.5, `cheia a 60°: ${cheia.delta}`);
  const fina = O.claraoDaLua({ ...base, anguloFase: 150, alturaLua: 50, separacao: 60 });
  assert.ok(fina.delta < 0.3, `Lua fina: ${fina.delta}`);
  const perto20 = O.claraoDaLua({ ...base, anguloFase: 0, alturaLua: 50, separacao: 20 });
  assert.ok(perto20.delta > cheia.delta);
  // num céu de cidade a mesma Lua pesa menos (o fundo já é claro)
  assert.ok(O.claraoDaLua({ ...base, fundo: 18.3, anguloFase: 0, alturaLua: 50, separacao: 60 }).delta < cheia.delta);
});

test('brilho superficial e magnitude limite', () => {
  perto(O.brilhoSuperficial({ mag: 8.4, dim: '6x4' }), 8.4 + 2.5 * Math.log10(Math.PI / 4 * 24 * 3600), 1e-9);
  assert.equal(O.brilhoSuperficial({ mag: null, dim: '6x4' }), null);
  perto(O.magnitudeLimite(7, 3), 6.8, 1e-9);                       // olho nu
  perto(O.magnitudeLimite(200, 3) - O.magnitudeLimite(100, 3), 5 * Math.log10(2), 1e-9); // dobrar a abertura: +1,5 mag
});

test('alvos da noite: lista ordenada, só o que passa da altura mínima, coerente com o instrumento', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF);
  const tel = O.alvosDaNoite(objetos, CAMPO_BOM, n, { abertura: 200, bortle: 4 });
  assert.ok(tel.length > 20);
  for (let k = 1; k < tel.length; k++) assert.ok(tel[k].nota <= tel[k - 1].nota);
  for (const a of tel) { assert.ok(a.janela.melhor.altura >= 30 - 1e-6); assert.ok(a.janela.minutos >= O.OBS.nota.minutosMin); assert.ok(a.nota > 0 && a.nota <= 100); }
  assert.ok(tel.slice(0, 15).some((a) => a.ob.id === 'M42'), 'M42 entre os primeiros em dezembro');
  assert.ok(!tel.some((a) => a.ob.id === 'M31'), 'M31 não chega a 30° daqui');
  const olho = O.alvosDaNoite(objetos, CAMPO_BOM, n, { abertura: 7, bortle: 6 });
  for (const a of olho) assert.ok(a.ob.mag < O.magnitudeLimite(7, 6));
  assert.ok(olho.length < tel.length);
  const gal = O.alvosDaNoite(objetos, CAMPO_BOM, n, { abertura: 200, bortle: 4, grupo: 'galaxias' });
  for (const a of gal) assert.ok(O.GRUPOS.galaxias.includes(a.ob.tipo));
});

test('sistema solar da noite: janelas dentro do crepúsculo civil e dados de telescópio plausíveis', () => {
  const n = O.noiteDe(CAMPO_BOM, NOITE_REF);
  const ss = O.sistemaSolarDaNoite(CAMPO_BOM, n);
  assert.ok(ss.length >= 2);
  for (const c of ss) { assert.ok(c.janela.inicio >= n.civil.fim && c.janela.fim <= n.civil.inicio); assert.ok(c.diametroSeg > 0); }
  const jup = ss.find((c) => c.corpo === 'Jupiter');
  if (jup) assert.ok(jup.diametroSeg > 30 && jup.diametroSeg < 51);
  const sat = ss.find((c) => c.corpo === 'Saturn');
  if (sat) assert.ok(Math.abs(sat.aneis) < 27.1);
});

test('luas de Júpiter: dentro das elongações máximas conhecidas e perto do plano equatorial', () => {
  const maximo = { Io: 6.0, Europa: 9.5, Ganimedes: 15.1, Calisto: 26.6 }; // raios de Júpiter
  for (let k = 0; k < 40; k++) {
    for (const l of O.luasDeJupiter(NOITE_REF + k * 7 * 3600000)) {
      assert.ok(Math.hypot(l.x, l.y) <= maximo[l.nome], `${l.nome} a ${Math.hypot(l.x, l.y)} raios`);
      assert.ok(['visivel', 'transito', 'oculta'].includes(l.situacao));
    }
  }
  // em 40 amostras Io precisa aparecer dos dois lados do planeta
  const xs = Array.from({ length: 40 }, (_, k) => O.luasDeJupiter(NOITE_REF + k * 7 * 3600000)[0].x);
  assert.ok(Math.min(...xs) < -3 && Math.max(...xs) > 3);
});

test('óptica: campo, escala e limites de um refrator 80/480 com sensor APS-C de 3,76 µm', () => {
  const e = { focal: 480, abertura: 80, sensorL: 23.5, sensorA: 15.7, pixel: 3.76 };
  const o = O.optica(e);
  perto(o.razaoFocal, 6, 1e-9);
  perto(o.campo.largura, 2.80, 0.01); perto(o.campo.altura, 1.87, 0.01);
  perto(o.escala, 1.616, 0.002);
  perto(o.dawes, 1.45, 1e-9);
  const oc = O.ocular(1200, 200, 25, 52);
  perto(oc.aumento, 48, 1e-9); perto(oc.campoReal, 52 / 48, 1e-9); perto(oc.pupilaDeSaida, 200 / 48, 1e-9);
});

test('pose sem rastro: regra 500, NPF e deriva exata', () => {
  const e = { focal: 24, abertura: 24 / 2.8, sensorL: 36, sensorA: 24, pixel: 6 };
  const p = O.poseSemRastro(e, 0);
  perto(p.regra500, 500 / 24, 1e-9);
  perto(p.npf, (35 * 2.8 + 30 * 6) / 24, 1e-9);
  perto(p.exato, (206.265 * 6 / 24) / 15.04107, 1e-6);
  assert.ok(O.poseSemRastro(e, 60).exato > p.exato * 1.99, 'perto do polo as estrelas andam menos');
  assert.ok(p.exato < p.npf && p.npf < p.regra500, 'da regra mais rígida para a mais frouxa');
});

test('rotação de campo: nula a leste e a oeste, máxima no meridiano, sentido troca do norte para o sul', () => {
  const e = { sensorL: 23.5, sensorA: 15.7, pixel: 3.76 };
  perto(O.rotacaoDeCampo(-29.68, { altura: 45, azimute: 90 }, e).taxa, 0, 1e-9);
  const norte = O.rotacaoDeCampo(-29.68, { altura: 45, azimute: 0 }, e), sul = O.rotacaoDeCampo(-29.68, { altura: 45, azimute: 180 }, e);
  perto(norte.taxa, 15.04107 * Math.cos(29.68 * Math.PI / 180) / Math.cos(Math.PI / 4), 1e-6);
  perto(sul.taxa, -norte.taxa, 1e-9);
  assert.ok(norte.poseMaxima > 0 && Number.isFinite(norte.poseMaxima));
  assert.ok(O.rotacaoDeCampo(-29.68, { altura: 80, azimute: 0 }, e).poseMaxima < norte.poseMaxima, 'perto do zênite a rotação dispara');
});

test('polo celeste sul em Campo Bom: altura igual à latitude e Sol no meridiano ao meio-dia solar', () => {
  const p = O.poloCeleste(CAMPO_BOM, NOITE_REF);
  assert.equal(p.sul, true); assert.equal(p.azimute, 180);
  perto(p.altura, 29.68, 0.05);
  const az = p.meioDiaSolar.azimute;
  assert.ok(Math.min(az, 360 - az) < 0.05 || Math.abs(az - 180) < 0.05, `Sol no meridiano: azimute ${az}`);
});

test('carta do céu: a rotação para o horizonte bate com Equator + Horizon sem refração', () => {
  const t = Date.parse('2026-12-08T03:00:00Z'), m = O.rotacaoParaHorizonte(CAMPO_BOM, t);
  for (const ob of [M42, OMEGA, M31]) {
    const h = O.horizontalDe(ob.ra, ob.dec, m);
    A.DefineStar(A.Body.Star1, ob.ra / 15, ob.dec, 1000);
    const eq = A.Equator(A.Body.Star1, new Date(t), CAMPO_BOM, true, false), ref = A.Horizon(new Date(t), CAMPO_BOM, eq.ra, eq.dec, null);
    perto(h.altura, ref.altitude, 0.01); perto(h.azimute, ref.azimuth, 0.02);
  }
});

test('próximas noites: sete noites seguidas, uma por dia, com nível coerente com as nuvens', () => {
  const ns = O.proximasNoites(CAMPO_BOM, NOITE_REF, 7, () => 10);
  assert.equal(ns.length, 7);
  for (let k = 1; k < 7; k++) perto(ns[k].noite.poeSol - ns[k - 1].noite.poeSol, 86400000, 5 * 60000);
  for (const n of ns) { assert.equal(n.nuvens, 10); assert.ok(['otima', 'boa', 'regular'].includes(n.nivel)); }
  assert.equal(O.proximasNoites(CAMPO_BOM, NOITE_REF, 1, () => 90)[0].nivel, 'ruim');
  assert.equal(O.proximasNoites(CAMPO_BOM, NOITE_REF, 1)[0].nivel, 'sem-previsao');
});

test('condições: orvalho, vento e transparência pelos limites, e ausência sem inventar', () => {
  const c = O.condicoes({ nuvens: 10, baixas: 0, medias: 5, altas: 10, temperatura: 18, orvalho: 16.5, rajada: 32, umidade: 91, visibilidade: 24000 });
  assert.equal(c.ceu, 'limpo'); assert.equal(c.orvalho, 'provável'); assert.equal(c.vento, 'forte'); assert.equal(c.transparencia, 'boa');
  const v = O.condicoes({});
  assert.equal(v.ceu, null); assert.equal(v.orvalho, null); assert.equal(v.vento, null); assert.equal(v.transparencia, null);
});

test('formatos de coordenadas', () => {
  assert.equal(O.formatoAR(83.8221), '05h 35min 17s');
  assert.equal(O.formatoGraus(-5.3911), '−05° 23′ 28″');
  assert.equal(O.formatoGraus(22.0167), '+22° 01′ 00″');
  assert.match(O.formatoAnguloHorario(-2.25), /^2h 15min a leste/);
});

test('noitesDoAlvo: M 42 em dezembro tem horas úteis e nunca mais tempo sem Lua do que no total', () => {
  const obs = new A.Observer(-29.68, -51.05, 0), m42 = { ra: 83.82, dec: -5.39 };
  const noites = O.noitesDoAlvo(m42, obs, Date.UTC(2026, 11, 8, 15), 10);
  assert.equal(noites.length, 10);
  for (const n of noites) { assert.ok(n.minutos > 240 && n.minutos < 480, `minutos ${n.minutos}`); assert.ok(n.minutosSemLua <= n.minutos + 1e-6 && n.minutosSemLua >= 0); }
  // Lua nova em 9/12/2026: perto dela a noite inteira fica sem Lua; a soma varia ao longo de dez noites
  assert.ok(Math.max(...noites.map((n) => n.minutosSemLua)) > 240);
});

test('epocaDoAlvo: M 42 rende mais no verão do sul e Antares (dec −26°) no inverno', () => {
  const obs = new A.Observer(-29.68, -51.05, 0), ref = Date.UTC(2026, 0, 1, 15);
  const mes = (alvo) => new Date(O.epocaDoAlvo(alvo, obs, ref).melhor.ms).getUTCMonth();
  assert.ok([10, 11, 0, 1].includes(mes({ ra: 83.82, dec: -5.39 })));
  assert.ok([4, 5, 6, 7].includes(mes({ ra: 247.35, dec: -26.43 })));
  // um alvo que nunca chega a 30° (dec +55° visto de −29,7°: culmina a 5°) não tem época
  assert.equal(O.epocaDoAlvo({ ra: 100, dec: 55 }, obs, ref).melhor.minutos, 0);
});

test('mosaico: painéis com 20% de sobreposição, escolhendo o quadro em pé quando rende menos painéis', () => {
  assert.deepEqual(O.mosaico({ maior: 30, menor: 20 }, { largura: 1, altura: 0.7 }), { colunas: 1, linhas: 1, paineis: 1, emPe: false });
  // alvo de 180' x 60' com quadro de 1,0° x 0,7°: deitado 4 x 2 = 8; em pé 6 x 1 = 6
  assert.deepEqual(O.mosaico({ maior: 180, menor: 60 }, { largura: 1, altura: 0.7 }), { colunas: 6, linhas: 1, paineis: 6, emPe: true });
  assert.equal(O.mosaico({ maior: 120, menor: 120 }, { largura: 1, altura: 1 }, 0).paineis, 4);
});
