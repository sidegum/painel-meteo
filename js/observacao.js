// Observatório: planejamento de observação com telescópio e de astrofotografia para o local do usuário.
// Módulo só de cálculo (sem DOM), usado por js/globo-observar.js; testado em test/observacao.test.mjs.
//
// Fontes dos cálculos:
// - Sol, Lua, planetas, tempo sideral, precessão, nutação, aberração e refração: Astronomy Engine 2.1.19 (Don Cross,
//   MIT), validado pelo autor contra o JPL Horizons e o NOVAS (erro menor que 1 minuto de arco).
// - Janela de um alvo fixo (estrela, nebulosa, galáxia): trigonometria esférica com o ângulo horário
//   (Meeus, Astronomical Algorithms, cap. 13 e 15), conferida nos testes contra a busca numérica do Astronomy Engine.
// - Massa de ar: Pickering (2002), válida até o horizonte.
// - Clarão da Lua no fundo do céu: Krisciunas e Schaefer (1991, PASP 103, 1033).
// - Tempo de exposição sem rastro: deriva sideral exata (15,041″/s × cos δ) e as regras práticas "500" e NPF
//   simplificada (Frédéric Michaud, Société Astronomique du Havre).
// - Rotação de campo em montagem altazimutal: taxa = 15,041°/h × cos(latitude) × cos(azimute) / cos(altura).
// - Luas de Júpiter: Astronomy Engine (teoria L1.2 de Lieske), com correção do tempo de luz.
//
// Todos os limites ficam em OBS, fáceis de ajustar. Nenhuma função inventa dado: sem resposta possível, devolve null.
import * as A from '../vendor/astronomy/astronomy.min.js';
import { CONSTELACOES, CORPOS } from './ceu.js';

export const OBS = {
  crepusculo: { civil: -6, nautico: -12, astronomico: -18 }, // altura do Sol (graus) no fim de cada crepúsculo
  solNoHorizonte: -0.833,   // graus: centro do Sol no nascer e no pôr (refração e raio do disco)
  alturaMinAlvo: 30,        // graus: abaixo disso a massa de ar passa de 2 e a imagem perde nitidez e contraste
  alturaMinPlaneta: 15,     // graus: planetas e Lua valem a pena mais baixos (são brilhantes)
  passoMin: 5,              // minutos: passo das curvas de altura e das janelas dos corpos do sistema solar
  taxaSideral: 15.04107,    // graus de ângulo horário por hora de relógio
  diaSideralMs: 86164090.5, // duração do dia sideral
  anoMs: 365.2422 * 86400000, // ano trópico: passo das doze datas da época do ano de um alvo
  mosaicoSobreposicao: 0.2, // fração do quadro repetida entre painéis vizinhos de um mosaico
  extincao: 0.25,           // magnitudes por massa de ar no visível, ao nível do mar (0,17 em montanha seca)
  seeingTipico: 2.5,        // segundos de arco: turbulência típica ao nível do mar; ajusta a amostragem ideal
  rastroPx: 1,              // pixels: rastro tolerado numa pose sem acompanhamento
  // Escala de Bortle (2001): magnitude limite a olho nu (meio da faixa de cada classe) e brilho típico do fundo do
  // céu no zênite, em mag/arcsec² (valores de referência; a classe do local é escolhida pelo usuário).
  bortle: {
    1: { olhoNu: 7.8, fundo: 21.9, nome: 'céu excelente, sem nenhuma luz' },
    2: { olhoNu: 7.3, fundo: 21.7, nome: 'céu realmente escuro' },
    3: { olhoNu: 6.8, fundo: 21.4, nome: 'céu rural' },
    4: { olhoNu: 6.3, fundo: 21.0, nome: 'transição entre rural e subúrbio' },
    5: { olhoNu: 5.8, fundo: 20.0, nome: 'subúrbio' },
    6: { olhoNu: 5.5, fundo: 19.0, nome: 'subúrbio claro' },
    7: { olhoNu: 5.0, fundo: 18.3, nome: 'transição entre subúrbio e cidade' },
    8: { olhoNu: 4.5, fundo: 17.8, nome: 'céu de cidade' },
    9: { olhoNu: 4.0, fundo: 17.3, nome: 'centro de cidade grande' },
  },
  pupila: 7,                // mm: pupila do olho adaptado ao escuro (referência do ganho de luz)
  // Nota de 0 a 100 de cada alvo (ver notaDoAlvo): pesos e limites da regra.
  nota: {
    minutosCheios: 90,      // tempo acima da altura mínima que já vale nota cheia
    minutosMin: 20,         // menos que isso não entra na lista
    folgaMag: 4,            // magnitudes de folga sobre o limite do instrumento que valem nota cheia
    brilhoCheio: 4,         // magnitude que já vale nota cheia de brilho (os alvos mais vistosos)
    brilhoFaixa: 12,        // magnitudes em que a nota de brilho cai até o piso
    brilhoPiso: 0.4,
    contrasteFolga: 2.5,    // mag/arcsec²: até aqui mais fraco que o fundo do céu não há perda
    contrasteFaixa: 3,      // mag/arcsec²: daí em diante a nota cai até o piso nesta faixa
    contrastePiso: 0.15,
    luaExtenso: 0.75,       // perda máxima por Lua cheia acima do horizonte em galáxias e nebulosas
    luaCompacto: 0.25,      // idem em aglomerados
    luaPertoGraus: 30,      // Lua a menos disso do alvo: perda extra
    luaPertoFator: 0.6,
    semFama: 0.6,           // objeto sem número de Messier nem nome próprio
    enquadramentoMin: 0.08, // astrofoto: alvo menor que esta fração do lado menor do quadro fica pequeno demais
    enquadramentoMax: 0.9,  // astrofoto: alvo maior que isto não cabe
  },
};

const RAD = Math.PI / 180;
const data = (ms) => new Date(ms);
const ms = (t) => (t ? t.date.getTime() : null);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const norm360 = (g) => ((g % 360) + 360) % 360;
const norm180 = (g) => norm360(g + 180) - 180;
const sen = (g) => Math.sin(g * RAD), cos = (g) => Math.cos(g * RAD);

/** Tipos de objeto de céu profundo que são superfícies fracas (sofrem com Lua e poluição luminosa). */
const EXTENSOS = new Set(['s', 'sd', 'e', 'i', 'l', 'gg', 'en', 'sfr', 'rn', 'bn', 'snr', 'pn']);
/** Grupos de tipos para o filtro da lista de alvos. */
export const GRUPOS = {
  galaxias: ['s', 'sd', 'e', 'i', 'l', 'gg'],
  nebulosas: ['en', 'sfr', 'rn', 'bn', 'snr', 'pn'],
  aglomerados: ['oc', 'gc', 'pos'],
};

// ------------------------------------------------------------------ 1. a noite

/** Tempo sideral local aparente, em graus (0 a 360). */
export function tempoSideralLocal(obs, t) { return norm360(A.SiderealTime(data(t)) * 15 + obs.longitude); }

/** Altura do centro do Sol com refração, em graus. */
function alturaDoSol(obs, t) {
  const eq = A.Equator('Sun', data(t), obs, true, true);
  return A.Horizon(data(t), obs, eq.ra, eq.dec, 'normal').altitude;
}

/** Instantes de nascer (+1) ou pôr (−1) de um corpo entre dois instantes, em ordem. */
function cruzamentos(corpo, obs, direcao, de, ate) {
  const out = [];
  let t = de;
  for (let k = 0; k < 4 && t < ate; k++) {
    const e = ms(A.SearchRiseSet(corpo, obs, direcao, data(t), (ate - t) / 86400000));
    if (e === null || e > ate) break;
    out.push(e); t = e + 60000;
  }
  return out;
}

/** Interseção de duas listas de intervalos {inicio, fim}. */
function intersecao(a, b) {
  const out = [];
  for (const x of a) for (const y of b) { const i = Math.max(x.inicio, y.inicio), f = Math.min(x.fim, y.fim); if (f > i) out.push({ inicio: i, fim: f }); }
  return out.sort((p, q) => p.inicio - q.inicio);
}
const minutos = (intervalos) => intervalos.reduce((s, i) => s + (i.fim - i.inicio) / 60000, 0);

/**
 * A noite de referência para um instante: a noite em curso (se o Sol já se pôs) ou a próxima. Traz o pôr e o nascer
 * do Sol, o fim e o início dos três crepúsculos (civil −6°, náutico −12°, astronômico −18°), a janela de céu escuro,
 * a Lua (fase, nascer e pôr dentro da noite) e os trechos de céu escuro com a Lua abaixo do horizonte.
 * Em latitudes altas pode não haver noite astronômica: a janela escura cai para a náutica e depois para a civil, e o
 * campo `escuro.tipo` diz qual foi usada. Sem pôr do Sol em 24 h (região polar) devolve null.
 * @param {object} obs observador do Astronomy Engine
 * @param {number} refMs instante de referência
 * @returns {{poeSol:number, nasceSol:number, civil:object, nautico:object, astronomico:object,
 *   escuro:{inicio:number, fim:number, tipo:string}|null, lua:object, semLua:{inicio:number, fim:number}[],
 *   minutosEscuros:number, minutosSemLua:number, meio:number}|null}
 */
export function noiteDe(obs, refMs) {
  const emCurso = alturaDoSol(obs, refMs) < OBS.solNoHorizonte;
  const poeSol = ms(A.SearchRiseSet('Sun', obs, -1, data(emCurso ? refMs - 86400000 : refMs), 1));
  if (poeSol === null) return null;
  const nasceSol = ms(A.SearchRiseSet('Sun', obs, +1, data(poeSol), 1));
  if (nasceSol === null) return null;
  const faixa = (altura) => {
    const fim = ms(A.SearchAltitude('Sun', obs, -1, data(poeSol), 1, altura));
    if (fim === null || fim >= nasceSol) return { fim: null, inicio: null };
    const inicio = ms(A.SearchAltitude('Sun', obs, +1, data(fim), 1, altura));
    return inicio !== null && inicio <= nasceSol ? { fim, inicio } : { fim: null, inicio: null };
  };
  const civil = faixa(OBS.crepusculo.civil), nautico = faixa(OBS.crepusculo.nautico), astronomico = faixa(OBS.crepusculo.astronomico);
  const escolhida = [['astronomico', astronomico], ['nautico', nautico], ['civil', civil]].find(([, f]) => f.fim !== null);
  const escuro = escolhida ? { inicio: escolhida[1].fim, fim: escolhida[1].inicio, tipo: escolhida[0] } : null;
  const meio = (poeSol + nasceSol) / 2;

  // Lua: estado no pôr do Sol e cada nascer e pôr até o Sol nascer
  const luaAcima = (t) => { const eq = A.Equator('Moon', data(t), obs, true, true); return A.Horizon(data(t), obs, eq.ra, eq.dec, 'normal').altitude > 0; };
  const eventos = [...cruzamentos('Moon', obs, +1, poeSol, nasceSol).map((t) => ({ ms: t, nasce: true })), ...cruzamentos('Moon', obs, -1, poeSol, nasceSol).map((t) => ({ ms: t, nasce: false }))].sort((a, b) => a.ms - b.ms);
  const semLuaNaNoite = [];
  let acima = luaAcima(poeSol), desde = poeSol;
  for (const e of eventos) { if (!acima) semLuaNaNoite.push({ inicio: desde, fim: e.ms }); acima = e.nasce; desde = e.ms; }
  if (!acima) semLuaNaNoite.push({ inicio: desde, fim: nasceSol });
  const semLua = escuro ? intersecao([escuro], semLuaNaNoite) : [];
  const il = A.Illumination('Moon', data(meio));
  const angulo = A.MoonPhase(data(meio));
  const lua = {
    fracao: il.phase_fraction, anguloFase: il.phase_angle, idadeGraus: angulo, crescente: angulo < 180,
    nasce: eventos.find((e) => e.nasce)?.ms ?? null, poe: eventos.find((e) => !e.nasce)?.ms ?? null,
    acimaNoPorDoSol: luaAcima(poeSol), semLuaNaNoite,
  };
  return {
    poeSol, nasceSol, civil, nautico, astronomico, escuro, lua, semLua, meio,
    minutosEscuros: escuro ? (escuro.fim - escuro.inicio) / 60000 : 0, minutosSemLua: minutos(semLua),
  };
}

/**
 * Resumo das próximas noites para planejar uma saída: horas de céu escuro, horas de céu escuro sem Lua, fração
 * iluminada da Lua e a cobertura de nuvens prevista (mediana das horas escuras), quando a previsão alcança a noite.
 * @param {(ms:number)=>number|null} nuvemEm cobertura de nuvens (%) prevista para um instante, ou null
 * @returns {{noite:object, nuvens:number|null, nivel:string}[]}
 */
export function proximasNoites(obs, refMs, quantas = 7, nuvemEm = () => null) {
  const out = [];
  let t = refMs;
  for (let k = 0; k < quantas; k++) {
    const noite = noiteDe(obs, t);
    if (!noite) break;
    let nuvens = null;
    if (noite.escuro) {
      const vs = [];
      for (let h = noite.escuro.inicio; h <= noite.escuro.fim; h += 3600000) { const v = nuvemEm(h); if (Number.isFinite(v)) vs.push(v); }
      if (vs.length) { vs.sort((a, b) => a - b); nuvens = vs.length % 2 ? vs[(vs.length - 1) / 2] : (vs[vs.length / 2 - 1] + vs[vs.length / 2]) / 2; }
    }
    out.push({ noite, nuvens, nivel: nivelDaNoite(noite, nuvens) });
    t = noite.nasceSol + 6 * 3600000; // de dia, depois desta noite: a próxima chamada cai na noite seguinte
  }
  return out;
}

/**
 * Qualidade de uma noite para céu profundo: 'otima', 'boa', 'regular', 'ruim' ou 'sem-previsao'.
 * Regra: nuvens acima de 75% = ruim; acima de 45% = regular; céu aberto com 3 h ou mais sem Lua = ótima;
 * com 1 h ou mais sem Lua (ou Lua com menos de 25% iluminada) = boa; o resto = regular (Lua forte a noite toda).
 */
export function nivelDaNoite(noite, nuvens) {
  if (nuvens === null) return 'sem-previsao';
  if (nuvens > 75) return 'ruim';
  if (nuvens > 45) return 'regular';
  if (noite.minutosSemLua >= 180) return 'otima';
  if (noite.minutosSemLua >= 60 || noite.lua.fracao < 0.25) return 'boa';
  return 'regular';
}

// ------------------------------------------------------------------ 2. geometria de um alvo fixo

/** Altura e azimute geométricos (sem refração) para latitude, declinação e ângulo horário, em graus. */
export function altAz(lat, dec, H) {
  const sa = sen(lat) * sen(dec) + cos(lat) * cos(dec) * cos(H);
  const altura = Math.asin(limitar(sa, -1, 1)) / RAD;
  const azimute = norm360(Math.atan2(-cos(dec) * sen(H), sen(dec) * cos(lat) - cos(dec) * sen(lat) * cos(H)) / RAD);
  return { altura, azimute };
}

/**
 * Semiarco: ângulo horário (graus) em que um alvo de declinação `dec` cruza a altura `alt`.
 * 0 = nunca chega a essa altura; 180 = fica sempre acima dela.
 */
export function semiArco(lat, dec, alt) {
  const c = (sen(alt) - sen(lat) * sen(dec)) / (cos(lat) * cos(dec));
  return c >= 1 ? 0 : c <= -1 ? 180 : Math.acos(c) / RAD;
}

/** Matriz de precessão e nutação de J2000 para o equador da data (uma por noite basta). */
export const rotacaoParaData = (t) => A.Rotation_EQJ_EQD(data(t));

/** Coordenadas J2000 (graus) levadas ao equador da data pela matriz de rotacaoParaData. */
export function paraData(ra, dec, rot) {
  const v = A.RotateVector(rot, new A.Vector(cos(dec) * cos(ra), cos(dec) * sen(ra), sen(dec), rot.t ?? A.MakeTime(new Date())));
  return { ra: norm360(Math.atan2(v.y, v.x) / RAD), dec: Math.asin(limitar(v.z, -1, 1)) / RAD };
}

/**
 * Janela de um alvo fixo (coordenadas da data) entre dois instantes: trechos acima de `altMin`, melhor instante
 * (o mais alto dentro do intervalo) e a passagem pelo meridiano mais próxima. Tudo pela trigonometria do ângulo
 * horário, sem busca numérica: serve para ordenar milhares de objetos de uma vez.
 * @returns {{intervalos:{inicio:number, fim:number}[], minutos:number, inicio:number|null, fim:number|null,
 *   melhor:{ms:number, altura:number, azimute:number}, transito:{ms:number, altura:number, noIntervalo:boolean}}}
 */
export function janelaFixa(ra, dec, obs, inicio, fim, altMin = OBS.alturaMinAlvo) {
  const lat = obs.latitude, msPorGrau = 3600000 / OBS.taxaSideral;
  const ha0 = norm180(tempoSideralLocal(obs, inicio) - ra);
  const h0 = semiArco(lat, dec, altMin);
  const transitos = [-1, 0, 1].map((k) => inicio - ha0 * msPorGrau + k * OBS.diaSideralMs);
  const intervalos = h0 === 0 ? [] : h0 === 180 ? [{ inicio, fim }]
    : intersecao([{ inicio, fim }], transitos.map((t) => ({ inicio: t - h0 * msPorGrau, fim: t + h0 * msPorGrau })));
  // o mais alto dentro do intervalo: a passagem pelo meridiano, se cair nele; senão, a ponta mais próxima dela
  let melhor = null;
  for (const tt of transitos) {
    const t = limitar(tt, inicio, fim);
    const p = altAz(lat, dec, norm180(ha0 + (t - inicio) / msPorGrau));
    if (!melhor || p.altura > melhor.altura) melhor = { ms: t, ...p };
  }
  const tr = transitos.reduce((a, b) => (Math.abs(b - (inicio + fim) / 2) < Math.abs(a - (inicio + fim) / 2) ? b : a));
  const maior = intervalos.reduce((a, b) => (!a || b.fim - b.inicio > a.fim - a.inicio ? b : a), null);
  return {
    intervalos, minutos: minutos(intervalos), inicio: maior?.inicio ?? null, fim: maior?.fim ?? null, melhor,
    transito: { ms: tr, altura: 90 - Math.abs(lat - dec), noIntervalo: tr >= inicio && tr <= fim },
  };
}

// ------------------------------------------------------------------ 3. apontamento (posição exata de um alvo)

/** Massa de ar pela altura aparente em graus (Pickering, 2002); null abaixo do horizonte. */
export function massaDeAr(altura) {
  if (!(altura > 0)) return null;
  return 1 / sen(altura + 244 / (165 + 47 * Math.pow(altura, 1.1)));
}

/** Define o alvo no Astronomy Engine e devolve o corpo a consultar ({corpo} do sistema solar ou {ra, dec} J2000 em graus). */
function corpoDe(alvo) {
  if (alvo.corpo) return alvo.corpo;
  A.DefineStar(A.Body.Star3, alvo.ra / 15, alvo.dec, 1000);
  return A.Body.Star3;
}

/**
 * Tudo o que se precisa para apontar um telescópio para o alvo no instante t: altura e azimute (com refração),
 * ascensão reta e declinação J2000 e da data (para círculos graduados e montagens GoTo), ângulo horário, tempo
 * sideral local, massa de ar, ângulo paralático (inclinação do campo numa montagem altazimutal) e constelação.
 * @param {{corpo:string}|{ra:number, dec:number}} alvo
 * @returns {{altura:number, azimute:number, alturaGeometrica:number, raJ2000:number, decJ2000:number, raData:number,
 *   decData:number, anguloHorario:number, tsl:number, massaDeAr:number|null, anguloParalatico:number,
 *   constelacao:string, lado:string, distUa:number|null}}
 */
export function apontamento(alvo, obs, t) {
  const d = data(t), corpo = corpoDe(alvo);
  const daData = A.Equator(corpo, d, obs, true, true);
  const j2000 = alvo.corpo ? A.Equator(corpo, d, obs, false, true) : { ra: alvo.ra / 15, dec: alvo.dec };
  const hor = A.Horizon(d, obs, daData.ra, daData.dec, 'normal');
  const geo = A.Horizon(d, obs, daData.ra, daData.dec, null);
  const tsl = tempoSideralLocal(obs, t);
  const H = norm180(tsl - daData.ra * 15);
  const q = Math.atan2(sen(H), Math.tan(obs.latitude * RAD) * cos(daData.dec) - sen(daData.dec) * cos(H)) / RAD;
  const c = A.Constellation(j2000.ra, j2000.dec);
  return {
    altura: hor.altitude, azimute: hor.azimuth, alturaGeometrica: geo.altitude,
    raJ2000: j2000.ra * 15, decJ2000: j2000.dec, raData: daData.ra * 15, decData: daData.dec,
    anguloHorario: H / 15, tsl: tsl / 15, massaDeAr: massaDeAr(hor.altitude), anguloParalatico: q,
    constelacao: CONSTELACOES[c.symbol] || c.name, sigla: c.symbol,
    lado: H < 0 ? 'leste' : 'oeste', // lado do meridiano: antes ou depois da passagem
    distUa: alvo.corpo ? daData.dist : null,
  };
}

/**
 * Curva de altura de um alvo e da Lua ao longo da noite (para o gráfico), a cada OBS.passoMin minutos.
 * @returns {{ms:number, altura:number, azimute:number, lua:number}[]}
 */
export function curvaDeAltura(alvo, obs, de, ate, passoMin = OBS.passoMin) {
  const corpo = corpoDe(alvo), out = [];
  for (let t = de; t <= ate; t += passoMin * 60000) {
    const d = data(t);
    const eq = A.Equator(corpo, d, obs, true, true), h = A.Horizon(d, obs, eq.ra, eq.dec, 'normal');
    const el = A.Equator('Moon', d, obs, true, true), hl = A.Horizon(d, obs, el.ra, el.dec, 'normal');
    out.push({ ms: t, altura: h.altitude, azimute: h.azimuth, lua: hl.altitude });
  }
  return out;
}

/** Trechos contínuos de uma curva amostrada em que `teste(ponto)` vale. */
function trechos(curva, teste) {
  const out = [];
  let atual = null;
  for (const p of curva) {
    if (teste(p)) { if (atual) atual.fim = p.ms; else { atual = { inicio: p.ms, fim: p.ms }; out.push(atual); } } else atual = null;
  }
  return out;
}

/**
 * Plano completo de um alvo numa noite: curva de altura, janela útil (acima da altura mínima com o céu escuro; para
 * planetas e Lua, com o Sol abaixo de −6°), janela útil sem Lua, melhor instante, passagem pelo meridiano (o momento
 * de virar uma montagem equatorial alemã), separação da Lua e clarão da Lua no fundo do céu no melhor instante.
 * @param {{corpo:string}|{ra:number, dec:number}} alvo
 * @param {object} noite resultado de noiteDe
 * @param {{altMin?:number, bortle?:number}} opcoes
 * @returns {object|null} null se a noite não tiver janela escura
 */
export function planoDoAlvo(alvo, obs, noite, { altMin, bortle = 6 } = {}) {
  const sistemaSolar = !!alvo.corpo;
  const faixa = sistemaSolar ? (noite.civil.fim !== null ? { inicio: noite.civil.fim, fim: noite.civil.inicio } : null) : noite.escuro;
  if (!faixa) return null;
  const minAlt = altMin ?? (sistemaSolar ? OBS.alturaMinPlaneta : OBS.alturaMinAlvo);
  const curva = curvaDeAltura(alvo, obs, noite.poeSol, noite.nasceSol);
  const naFaixa = (p) => p.ms >= faixa.inicio && p.ms <= faixa.fim;
  const uteis = trechos(curva, (p) => naFaixa(p) && p.altura >= minAlt);
  const uteisSemLua = alvo.corpo === 'Moon' ? uteis : trechos(curva, (p) => naFaixa(p) && p.altura >= minAlt && p.lua <= 0);
  const maior = (lista) => lista.reduce((a, b) => (!a || b.fim - b.inicio > a.fim - a.inicio ? b : a), null);
  let melhor = null;
  for (const p of curva) if (naFaixa(p) && (!melhor || p.altura > melhor.altura)) melhor = p;
  let transito = null;
  try {
    const c = A.SearchHourAngle(corpoDe(alvo), obs, 0, data(noite.poeSol - 3600000));
    transito = { ms: ms(c.time), altura: c.hor.altitude, naNoite: ms(c.time) >= noite.poeSol && ms(c.time) <= noite.nasceSol };
    if (!transito.naNoite) { // a passagem seguinte pode cair ainda nesta noite
      const c2 = A.SearchHourAngle(corpoDe(alvo), obs, 0, data(ms(c.time) + 3600000));
      if (ms(c2.time) <= noite.nasceSol) transito = { ms: ms(c2.time), altura: c2.hor.altitude, naNoite: true };
    }
  } catch { /* corpo sem passagem meridiana no intervalo */ }
  const lua = melhor && alvo.corpo !== 'Moon' ? luaSobreAlvo(alvo, obs, melhor.ms, bortle) : null;
  const total = (l) => l.reduce((s, i) => s + (i.fim - i.inicio) / 60000 + OBS.passoMin, 0);
  return {
    curva, faixa, altMin: minAlt, janela: maior(uteis), janelaSemLua: maior(uteisSemLua),
    minutos: total(uteis), minutosSemLua: total(uteisSemLua), melhor, transito, lua,
  };
}

/**
 * Tempo útil de um alvo fixo em cada uma das próximas noites, para planejar a integração de uma astrofoto em
 * várias sessões: minutos com céu escuro e o alvo acima de `altMin`, e quantos desses sem a Lua no céu.
 * @param {{ra:number, dec:number}} alvo coordenadas J2000 em graus
 * @returns {{noite:object, minutos:number, minutosSemLua:number}[]}
 */
export function noitesDoAlvo(alvo, obs, refMs, quantas = 10, altMin = OBS.alturaMinAlvo) {
  return proximasNoites(obs, refMs, quantas).map(({ noite }) => {
    if (!noite.escuro) return { noite, minutos: 0, minutosSemLua: 0 };
    const c = paraData(alvo.ra, alvo.dec, rotacaoParaData(noite.meio));
    const j = janelaFixa(c.ra, c.dec, obs, noite.escuro.inicio, noite.escuro.fim, altMin);
    return { noite, minutos: j.minutos, minutosSemLua: minutos(intersecao(j.intervalos, noite.semLua)) };
  });
}

/**
 * Época do ano de um alvo fixo: para doze datas a partir de `refMs`, uma a cada 1/12 de ano, os minutos de céu
 * escuro com o alvo acima de `altMin` (sem considerar a Lua, que muda de um ano para o outro).
 * @returns {{meses:{ms:number, minutos:number}[], melhor:{ms:number, minutos:number}}}
 */
export function epocaDoAlvo(alvo, obs, refMs, altMin = OBS.alturaMinAlvo) {
  const meses = [];
  for (let k = 0; k < 12; k++) {
    const t = refMs + k * OBS.anoMs / 12;
    const poe = ms(A.SearchRiseSet('Sun', obs, -1, data(t), 1));
    const fim = poe === null ? null : ms(A.SearchAltitude('Sun', obs, -1, data(poe), 1, OBS.crepusculo.astronomico));
    const inicio = fim === null ? null : ms(A.SearchAltitude('Sun', obs, +1, data(fim), 1, OBS.crepusculo.astronomico));
    if (inicio === null) { meses.push({ ms: t, minutos: 0 }); continue; }
    const c = paraData(alvo.ra, alvo.dec, rotacaoParaData(fim));
    meses.push({ ms: fim, minutos: janelaFixa(c.ra, c.dec, obs, fim, inicio, altMin).minutos });
  }
  return { meses, melhor: meses.reduce((a, b) => (b.minutos > a.minutos ? b : a)) };
}

/**
 * Painéis de um mosaico para cobrir um alvo que não cabe no quadro, com sobreposição entre painéis vizinhos.
 * Testa o quadro deitado e em pé ao longo do eixo maior do alvo e fica com o menor número de painéis.
 * @param {{maior:number, menor:number}} dim tamanho do alvo em minutos de arco
 * @param {{largura:number, altura:number}} campo quadro da câmera em graus
 * @param {number} sobreposicao fração do quadro repetida entre vizinhos (padrão OBS.mosaicoSobreposicao)
 * @returns {{colunas:number, linhas:number, paineis:number, emPe:boolean}} colunas ao longo do eixo maior do alvo
 */
export function mosaico(dim, campo, sobreposicao = OBS.mosaicoSobreposicao) {
  const n = (alvo, quadro) => Math.max(1, Math.ceil((alvo - quadro * sobreposicao) / (quadro * (1 - sobreposicao)) - 1e-9));
  const opcoes = [false, true].map((emPe) => {
    const [ao, atraves] = emPe ? [campo.altura, campo.largura] : [campo.largura, campo.altura];
    const colunas = n(dim.maior / 60, ao), linhas = n(dim.menor / 60, atraves);
    return { colunas, linhas, paineis: colunas * linhas, emPe };
  });
  return opcoes[1].paineis < opcoes[0].paineis ? opcoes[1] : opcoes[0];
}

// ------------------------------------------------------------------ 4. Lua: separação e clarão no fundo do céu

/**
 * Brilho do fundo do céu com a Lua (Krisciunas e Schaefer, 1991), em mag/arcsec² na banda V.
 * @param {{anguloFase:number, alturaLua:number, alturaAlvo:number, separacao:number, fundo:number, k?:number}} p
 *   anguloFase: 0 = cheia, 180 = nova; fundo: brilho do céu sem Lua no zênite (mag/arcsec²)
 * @returns {{comLua:number, semLua:number, delta:number}} delta = quantas magnitudes o fundo clareia (0 com a Lua abaixo do horizonte)
 */
export function claraoDaLua({ anguloFase, alturaLua, alturaAlvo, separacao, fundo, k = OBS.extincao }) {
  const X = (z) => 1 / Math.sqrt(1 - 0.96 * sen(z) * sen(z)); // massa de ar óptica da fórmula original
  const nL = (v) => 34.08 * Math.exp(20.7233 - 0.92104 * v);   // mag/arcsec² → nanolamberts
  const mag = (b) => (20.7233 - Math.log(b / 34.08)) / 0.92104;
  const zAlvo = 90 - limitar(alturaAlvo, 0, 90);
  const b0 = nL(fundo) * Math.pow(10, -0.4 * k * (X(zAlvo) - 1)) * X(zAlvo);
  if (!(alturaLua > 0)) return { comLua: mag(b0), semLua: mag(b0), delta: 0 };
  const a = Math.abs(anguloFase);
  const iLua = Math.pow(10, -0.4 * (3.84 + 0.026 * a + 4e-9 * Math.pow(a, 4)));
  const rho = limitar(separacao, 10, 180); // o termo de Mie do artigo vale a partir de 10° da Lua
  const f = Math.pow(10, 5.36) * (1.06 + cos(rho) * cos(rho)) + Math.pow(10, 6.15 - rho / 40);
  const bLua = f * iLua * Math.pow(10, -0.4 * k * X(90 - alturaLua)) * (1 - Math.pow(10, -0.4 * k * X(zAlvo)));
  return { comLua: mag(b0 + bLua), semLua: mag(b0), delta: mag(b0) - mag(b0 + bLua) };
}

/** Lua em relação a um alvo no instante t: altura da Lua, separação angular e clarão no fundo do céu. */
export function luaSobreAlvo(alvo, obs, t, bortle = 6) {
  const d = data(t);
  const lua = A.Equator('Moon', d, obs, true, true), al = A.Equator(corpoDe(alvo), d, obs, true, true);
  const hl = A.Horizon(d, obs, lua.ra, lua.dec, 'normal'), ha = A.Horizon(d, obs, al.ra, al.dec, 'normal');
  const il = A.Illumination('Moon', d);
  const separacao = A.AngleBetween(lua.vec, al.vec);
  const clarao = claraoDaLua({ anguloFase: il.phase_angle, alturaLua: hl.altitude, alturaAlvo: ha.altitude, separacao, fundo: OBS.bortle[bortle].fundo });
  return { altura: hl.altitude, azimute: hl.azimuth, separacao, fracao: il.phase_fraction, ...clarao };
}

// ------------------------------------------------------------------ 5. lista de alvos da noite

/** Maior e menor dimensão de um objeto (minutos de arco) pelo campo `dim` do catálogo ("90x40" ou "13"). */
export function dimensoes(ob) {
  const d = String(ob.dim || '').split('x').map(Number).filter((x) => Number.isFinite(x) && x > 0);
  return d.length ? { maior: Math.max(...d), menor: Math.min(...d) } : null;
}

/**
 * Brilho superficial médio em mag/arcsec²: a magnitude total espalhada pela elipse do objeto. Diz se um objeto
 * extenso se destaca do fundo do céu (uma galáxia de magnitude 8 pode ser invisível se for muito grande).
 */
export function brilhoSuperficial(ob) {
  const d = dimensoes(ob);
  if (!d || !Number.isFinite(ob.mag)) return null;
  return ob.mag + 2.5 * Math.log10(Math.PI / 4 * d.maior * d.menor * 3600);
}

/** Magnitude limite de um instrumento de abertura D (mm) sob um céu de classe Bortle: olho nu + ganho de luz da abertura. */
export function magnitudeLimite(aberturaMm, bortle) {
  return OBS.bortle[bortle].olhoNu + 5 * Math.log10(Math.max(OBS.pupila, aberturaMm) / OBS.pupila);
}

/**
 * Nota de 0 a 100 de um objeto de céu profundo numa noite, pelo produto de fatores entre 0 e 1:
 * altura (seno da altura no melhor instante), tempo acima da altura mínima, alcance do instrumento (folga de
 * magnitude sobre o limite), brilho (os alvos mais vistosos primeiro), contraste com o fundo do céu (objetos extensos), Lua (fração iluminada × parte da janela
 * com a Lua acima do horizonte, mais a proximidade) e fama (Messier ou nome próprio). No modo astrofoto o alcance e o
 * contraste dão lugar ao enquadramento (o alvo precisa caber e não ficar minúsculo no quadro).
 * @returns {{nota:number, fatores:object}} nota 0 = fora do alcance
 */
export function notaDoAlvo(ob, janela, ctx) {
  const N = OBS.nota, extenso = EXTENSOS.has(ob.tipo);
  const fAltura = sen(Math.max(0, janela.melhor.altura));
  const fTempo = limitar(janela.minutos / N.minutosCheios, 0.25, 1);
  const parteComLua = janela.minutos > 0 ? 1 - minutos(intersecao(janela.intervalos, ctx.semLua)) / janela.minutos : 0;
  let fLua = 1 - (extenso ? N.luaExtenso : N.luaCompacto) * ctx.luaFracao * parteComLua;
  if (parteComLua > 0 && ctx.sepLua(ob) < N.luaPertoGraus) fLua *= N.luaPertoFator;
  const fFama = ob.nome || /^M\d/.test(ob.id) ? 1 : N.semFama;
  let fAlcance = 1, fContraste = 1, fQuadro = 1;
  const d = dimensoes(ob);
  if (ctx.modo === 'foto') {
    if (ctx.campo && d) {
      const fr = d.maior / 60 / Math.min(ctx.campo.largura, ctx.campo.altura);
      fQuadro = fr > N.enquadramentoMax * 1.6 ? 0.2 : fr > N.enquadramentoMax ? 0.6 : fr >= N.enquadramentoMin ? 1 : Math.max(0.1, fr / N.enquadramentoMin);
    }
    fAlcance = Number.isFinite(ob.mag) ? limitar(1 - (ob.mag - 9) / 8, 0.3, 1) : 0.4;
  } else {
    if (!Number.isFinite(ob.mag)) return { nota: 0, fatores: {} };
    const folga = ctx.magLimite - ob.mag;
    if (folga <= 0) return { nota: 0, fatores: {} };
    fAlcance = Math.sqrt(limitar(folga / N.folgaMag, 0, 1)) * limitar(1 - (ob.mag - N.brilhoCheio) / N.brilhoFaixa, N.brilhoPiso, 1);
    const sb = extenso ? brilhoSuperficial(ob) : null;
    if (sb !== null) fContraste = limitar(1 - (sb - ctx.fundo - N.contrasteFolga) / N.contrasteFaixa, N.contrastePiso, 1);
  }
  const nota = 100 * fAltura * fTempo * fLua * fFama * fAlcance * fContraste * fQuadro;
  return { nota, fatores: { altura: fAltura, tempo: fTempo, lua: fLua, fama: fFama, alcance: fAlcance, contraste: fContraste, quadro: fQuadro } };
}

/**
 * Os melhores objetos de céu profundo da noite para o equipamento e o céu do usuário, do melhor para o pior.
 * @param {object[]} objetos catálogo (vendor/ceu/objetos.json)
 * @param {object} noite resultado de noiteDe
 * @param {{abertura:number, bortle:number, modo?:'visual'|'foto', campo?:{largura:number, altura:number}, grupo?:string,
 *   altMin?:number, maximo?:number}} opcoes abertura em mm (7 = olho nu); campo do sensor em graus
 * @returns {{ob:object, janela:object, nota:number, fatores:object, sepLua:number}[]}
 */
export function alvosDaNoite(objetos, obs, noite, { abertura, bortle, modo = 'visual', campo = null, grupo = null, altMin = OBS.alturaMinAlvo, maximo = 60 }) {
  if (!noite?.escuro) return [];
  const { inicio, fim } = noite.escuro;
  const rot = rotacaoParaData(noite.meio);
  const lua = A.Equator('Moon', data(noite.meio), obs, false, true);
  const luaRa = lua.ra * 15, luaDec = lua.dec;
  const sepLua = (ob) => Math.acos(limitar(sen(ob.dec) * sen(luaDec) + cos(ob.dec) * cos(luaDec) * cos(ob.ra - luaRa), -1, 1)) / RAD;
  const ctx = { modo, campo, semLua: noite.semLua, luaFracao: noite.lua.fracao, sepLua, magLimite: magnitudeLimite(abertura, bortle), fundo: OBS.bortle[bortle].fundo };
  const tipos = grupo && GRUPOS[grupo] ? new Set(GRUPOS[grupo]) : null;
  const lat = obs.latitude, out = [];
  for (const ob of objetos) {
    if (tipos && !tipos.has(ob.tipo)) continue;
    if (90 - Math.abs(lat - ob.dec) < altMin) continue; // nunca chega à altura mínima daqui
    const p = paraData(ob.ra, ob.dec, rot);
    const janela = janelaFixa(p.ra, p.dec, obs, inicio, fim, altMin);
    if (janela.minutos < OBS.nota.minutosMin) continue;
    const { nota, fatores } = notaDoAlvo(ob, janela, ctx);
    if (nota > 0) out.push({ ob, janela, nota, fatores, sepLua: sepLua(ob) });
  }
  return out.sort((a, b) => b.nota - a.nota).slice(0, maximo);
}

/**
 * Planetas e Lua na noite: janela com o Sol abaixo de −6° e o corpo acima de OBS.alturaMinPlaneta, melhor instante e
 * os dados que importam no telescópio (magnitude, diâmetro aparente em segundos de arco, fração iluminada e, em
 * Saturno, a abertura dos anéis).
 * @returns {object[]} só os corpos com janela nesta noite, em ordem de horário
 */
export function sistemaSolarDaNoite(obs, noite) {
  if (!noite || noite.civil.fim === null) return [];
  const out = [];
  for (const corpo of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
    const minAlt = corpo === 'Mercury' ? 5 : OBS.alturaMinPlaneta; // Mercúrio nunca sobe muito com o céu escuro
    let melhor = null;
    const intervalos = [];
    let atual = null;
    for (let t = noite.civil.fim; t <= noite.civil.inicio; t += OBS.passoMin * 60000) {
      const eq = A.Equator(corpo, data(t), obs, true, true), h = A.Horizon(data(t), obs, eq.ra, eq.dec, 'normal');
      if (h.altitude >= minAlt) {
        if (atual) atual.fim = t; else { atual = { inicio: t, fim: t }; intervalos.push(atual); }
        if (!melhor || h.altitude > melhor.altura) melhor = { ms: t, altura: h.altitude, azimute: h.azimuth };
      } else atual = null;
    }
    if (!melhor || minutos(intervalos) < 15) continue; // menos de 15 min não é janela
    const il = A.Illumination(corpo, data(melhor.ms));
    const dist = A.Equator(corpo, data(melhor.ms), obs, true, true).dist * A.KM_PER_AU;
    const maior = intervalos.reduce((a, b) => (!a || b.fim - b.inicio > a.fim - a.inicio ? b : a), null);
    out.push({
      corpo, nome: CORPOS[corpo].nome, janela: { intervalos, inicio: maior.inicio, fim: maior.fim, minutos: minutos(intervalos) + OBS.passoMin, melhor },
      mag: il.mag, fracao: il.phase_fraction, aneis: corpo === 'Saturn' ? il.ring_tilt : null,
      diametroSeg: 2 * Math.atan(CORPOS[corpo].diametroKm / 2 / dist) / RAD * 3600,
    });
  }
  return out.sort((a, b) => a.janela.inicio - b.janela.inicio);
}

// ------------------------------------------------------------------ 6. luas de Júpiter

const LUAS_JUPITER = [['io', 'Io'], ['europa', 'Europa'], ['ganymede', 'Ganimedes'], ['callisto', 'Calisto']];

/**
 * Posição aparente das quatro luas galileanas em relação ao centro de Júpiter, em raios equatoriais do planeta:
 * x positivo = leste no céu, y positivo = norte. `frente` diz se a lua está do lado de cá do planeta; com isso,
 * `situacao` vale 'transito' (na frente do disco), 'oculta' (atrás do disco) ou 'visivel'.
 * @returns {{nome:string, x:number, y:number, frente:boolean, situacao:string}[]}
 */
export function luasDeJupiter(t) {
  const d = data(t);
  const jup = A.GeoVector('Jupiter', d, true);
  const dist = Math.hypot(jup.x, jup.y, jup.z);
  const luas = A.JupiterMoons(A.MakeTime(d).AddDays(-dist / 173.1446326846693)); // onde estavam quando a luz saiu de lá
  const eqJ = A.EquatorFromVector(jup);
  const raioGraus = Math.atan(71492 / (dist * A.KM_PER_AU)) / RAD;
  return LUAS_JUPITER.map(([chave, nome]) => {
    const m = luas[chave];
    const v = new A.Vector(jup.x + m.x, jup.y + m.y, jup.z + m.z, jup.t);
    const eq = A.EquatorFromVector(v);
    const x = norm180((eq.ra - eqJ.ra) * 15) * cos(eqJ.dec) / raioGraus, y = (eq.dec - eqJ.dec) / raioGraus;
    const frente = Math.hypot(v.x, v.y, v.z) < dist;
    const sobreDisco = Math.hypot(x, y) < 1;
    return { nome, x, y, frente, situacao: sobreDisco ? (frente ? 'transito' : 'oculta') : 'visivel' };
  });
}

// ------------------------------------------------------------------ 7. óptica e astrofotografia

/** Campo de visão (graus) de um sensor de lado `ladoMm` atrás de uma distância focal `focalMm`. */
export const campoDoSensor = (focalMm, ladoMm) => 2 * Math.atan(ladoMm / 2 / focalMm) / RAD;

/** Escala da imagem em segundos de arco por pixel. */
export const escalaDaImagem = (pixelUm, focalMm) => 206.265 * pixelUm / focalMm;

/**
 * Números de um conjunto telescópio (ou lente) + câmera: razão focal, campo, escala, amostragem em relação ao
 * seeing típico e limites ópticos da abertura (Dawes e Rayleigh em 550 nm).
 * @param {{focal:number, abertura:number, sensorL:number, sensorA:number, pixel:number}} e milímetros; pixel em µm
 */
export function optica(e) {
  const escala = escalaDaImagem(e.pixel, e.focal);
  const ideal = [OBS.seeingTipico / 3, OBS.seeingTipico / 2]; // 2 a 3 pixels por disco de seeing (Nyquist)
  return {
    razaoFocal: e.focal / e.abertura,
    campo: { largura: campoDoSensor(e.focal, e.sensorL), altura: campoDoSensor(e.focal, e.sensorA) },
    escala, amostragem: escala < ideal[0] ? 'sobreamostrado' : escala > ideal[1] * 1.6 ? 'subamostrado' : 'adequado', escalaIdeal: ideal,
    dawes: 116 / e.abertura, rayleigh: 138 / e.abertura,
    aumentoMaximo: 2 * e.abertura, aumentoMinimo: e.abertura / OBS.pupila,
  };
}

/** Ocular num telescópio: aumento, campo real (graus) e pupila de saída (mm). */
export function ocular(focalTelescopio, abertura, focalOcular, campoAparente = 52) {
  const aumento = focalTelescopio / focalOcular;
  return { aumento, campoReal: campoAparente / aumento, pupilaDeSaida: abertura / aumento };
}

/**
 * Tempo máximo de pose (segundos) com a câmera parada num tripé, antes de as estrelas virarem traços:
 * - exato: tempo para a estrela andar OBS.rastroPx pixel no sensor (deriva sideral × cos δ);
 * - regra500: 500 ÷ (focal × fator de corte), a regra da época do filme, otimista em sensores modernos;
 * - npf: (35 × N + 30 × p) ÷ f, com N a razão focal e p o pixel em µm, dividida por cos δ.
 * @param {{focal:number, abertura:number, pixel:number, sensorL:number}} e
 * @param {number} dec declinação do alvo em graus
 */
export function poseSemRastro(e, dec) {
  const c = Math.max(0.02, Math.abs(cos(dec)));
  const fatorCorte = 36 / e.sensorL;
  return {
    exato: OBS.rastroPx * escalaDaImagem(e.pixel, e.focal) / (OBS.taxaSideral * c),
    regra500: 500 / (e.focal * fatorCorte),
    npf: (35 * (e.focal / e.abertura) + 30 * e.pixel) / e.focal / c,
  };
}

/**
 * Rotação de campo numa montagem altazimutal: taxa (graus por hora, positiva = anti-horária) e o tempo de pose
 * (segundos) até uma estrela no canto do quadro andar OBS.rastroPx pixel. No zênite a taxa tende ao infinito.
 * @param {number} lat latitude em graus
 * @param {{altura:number, azimute:number}} p posição do alvo
 * @param {{sensorL:number, sensorA:number, pixel:number}} e sensor em mm e pixel em µm
 */
export function rotacaoDeCampo(lat, p, e) {
  const taxa = OBS.taxaSideral * cos(lat) * cos(p.azimute) / Math.max(1e-3, cos(p.altura));
  const meiaDiagonalPx = Math.hypot(e.sensorL, e.sensorA) / 2 * 1000 / e.pixel;
  const anguloPorPx = OBS.rastroPx / meiaDiagonalPx / RAD; // graus de rotação que movem o canto em 1 px
  return { taxa, poseMaxima: Math.abs(taxa) < 1e-6 ? Infinity : anguloPorPx / Math.abs(taxa) * 3600 };
}

// ------------------------------------------------------------------ 8. alinhamento polar

/**
 * Polo celeste do hemisfério do observador: altura (igual à latitude, com refração), azimute verdadeiro (180° no
 * sul, 0° no norte) e a próxima passagem do Sol pelo meridiano (nesse instante a sombra de uma haste vertical
 * aponta exatamente a linha norte–sul verdadeira, sem depender de bússola).
 */
export function poloCeleste(obs, t) {
  const sul = obs.latitude < 0;
  const altura = Math.abs(obs.latitude);
  const c = A.SearchHourAngle('Sun', obs, 0, data(t));
  return { sul, altura: altura + A.Refraction('normal', altura), azimute: sul ? 180 : 0, meioDiaSolar: { ms: ms(c.time), altura: c.hor.altitude, azimute: c.hor.azimuth } };
}

// ------------------------------------------------------------------ 9. carta do céu

/**
 * Matriz que leva vetores equatoriais J2000 ao sistema do horizonte do observador (x = norte, y = oeste, z = zênite),
 * sem refração. Uma matriz por instante; as estrelas da carta são giradas com ela.
 */
export function rotacaoParaHorizonte(obs, t) { return A.Rotation_EQJ_HOR(data(t), obs).rot; }

/** Altura e azimute (graus, sem refração) de uma direção J2000 pela matriz de rotacaoParaHorizonte. */
export function horizontalDe(ra, dec, m) {
  const x = cos(dec) * cos(ra), y = cos(dec) * sen(ra), z = sen(dec);
  const n = m[0][0] * x + m[1][0] * y + m[2][0] * z, o = m[0][1] * x + m[1][1] * y + m[2][1] * z, zen = m[0][2] * x + m[1][2] * y + m[2][2] * z;
  return { altura: Math.asin(limitar(zen, -1, 1)) / RAD, azimute: norm360(Math.atan2(-o, n) / RAD) };
}

// ------------------------------------------------------------------ 10. condições do tempo para observar

/**
 * Leitura das condições previstas numa hora, para quem vai montar o telescópio: nuvens (total e por camada), risco de
 * orvalho na óptica (diferença entre a temperatura e o ponto de orvalho), vento (rajadas balançam o tubo) e
 * transparência (visibilidade horizontal). Cada campo sem previsão fica null.
 * Limites: orvalho com diferença até 2 °C = provável, até 4 °C = possível; rajada de 30 km/h ou mais = forte,
 * 20 ou mais = moderada; visibilidade abaixo de 10 km = névoa, de 20 km ou mais = boa.
 * @param {{nuvens:number|null, baixas:number|null, medias:number|null, altas:number|null, temperatura:number|null,
 *   orvalho:number|null, rajada:number|null, umidade:number|null, visibilidade:number|null}} v visibilidade em metros
 */
export function condicoes(v) {
  const n = (x) => (Number.isFinite(x) ? x : null);
  const folga = n(v.temperatura) !== null && n(v.orvalho) !== null ? v.temperatura - v.orvalho : null;
  return {
    nuvens: n(v.nuvens), baixas: n(v.baixas), medias: n(v.medias), altas: n(v.altas),
    ceu: n(v.nuvens) === null ? null : v.nuvens <= 20 ? 'limpo' : v.nuvens <= 45 ? 'poucas nuvens' : v.nuvens <= 75 ? 'parcialmente nublado' : 'nublado',
    folgaOrvalho: folga, orvalho: folga === null ? null : folga <= 2 ? 'provável' : folga <= 4 ? 'possível' : 'improvável',
    rajada: n(v.rajada), vento: n(v.rajada) === null ? null : v.rajada >= 30 ? 'forte' : v.rajada >= 20 ? 'moderado' : 'fraco',
    visibilidadeKm: n(v.visibilidade) === null ? null : v.visibilidade / 1000,
    transparencia: n(v.visibilidade) === null ? null : v.visibilidade < 10000 ? 'névoa' : v.visibilidade < 20000 ? 'média' : 'boa',
    umidade: n(v.umidade), temperatura: n(v.temperatura),
  };
}

// ------------------------------------------------------------------ 11. formatos de coordenadas

/** Ascensão reta em graus → "05h 35min 17s". */
export function formatoAR(graus) {
  const s = Math.round(norm360(graus) / 15 * 3600) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}min ${String(s % 60).padStart(2, '0')}s`;
}

/** Ângulo em graus → "−05° 23′ 28″" (com sinal). */
export function formatoGraus(graus, sinal = true) {
  const s = Math.round(Math.abs(graus) * 3600);
  return `${graus < 0 ? '−' : sinal ? '+' : ''}${String(Math.floor(s / 3600)).padStart(2, '0')}° ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}′ ${String(s % 60).padStart(2, '0')}″`;
}

/** Ângulo horário em horas → "2h 14min a leste do meridiano". */
export function formatoAnguloHorario(horas) {
  const m = Math.round(Math.abs(horas) * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min ${horas < 0 ? 'a leste (antes do meridiano)' : 'a oeste (depois do meridiano)'}`;
}
