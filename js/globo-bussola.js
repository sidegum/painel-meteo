// Bússola para achar um astro no céu. Parada, mostra em que rumo e a que altura ele está. No celular, vira uma
// mira: o aparelho é erguido para o céu, como quem vai tirar uma foto, e a tela mostra onde o astro está em relação
// ao ponto para onde a traseira do aparelho aponta.
//
// Como o aparelho é lido: o evento de orientação dá três ângulos (alfa, beta, gama) que montam a matriz de rotação
// do aparelho em relação ao chão (leste, norte, para cima). Dela saem a direção da traseira (a "frente" da mira) e
// os eixos da tela (direita e cima), e o astro é projetado nesses eixos. Vale para qualquer posição do aparelho, em
// pé ou deitado. No Android o alfa do evento absoluto já é contado do norte magnético. No iPhone o alfa parte de um
// zero qualquer, e o norte vem da bússola (`webkitCompassHeading`), que só é confiável com o aparelho mais deitado:
// a diferença entre os dois é medida nesses momentos e reaproveitada com o aparelho erguido, quando o giroscópio
// mantém o rumo. Em ambos soma-se a declinação magnética (WMM2025, em magnetismo.js) para chegar ao norte
// verdadeiro, que é a referência do azimute dos astros.
import { el } from './ui.js';
import { rumo } from './ceu.js';
import { declinacaoMagnetica, MODELO_MAGNETICO } from './magnetismo.js';

/** Limites e ajustes da bússola, num lugar só. */
export const BUSSOLA = {
  toleranciaGraus: 4,        // o astro a menos disso do centro da mira conta como "na mira"
  campoGraus: 35,            // raio do céu que cabe na mira; além disso, uma seta na borda diz para onde ir
  suavizacao: 0.35,          // peso de cada leitura nova da direção do aparelho (0 a 1): menor = mira mais calma
  suavizacaoNorte: 0.04,     // peso de cada leitura nova da bússola do iPhone depois das primeiras
  amostrasDoNorte: 12,       // leituras da bússola do iPhone antes de a mira aparecer
  betaMaxNorteGraus: 55,     // a bússola do iPhone só é lida com o aparelho mais deitado do que isso
  incertezaMaxGraus: 20,     // acima disso (informado pelo iPhone), pede para calibrar a bússola
  alvoACadaMs: 1000,         // de quanto em quanto tempo a posição do alvo é recalculada
};

const NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;
const no = (tag, at = {}, texto = null) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); if (texto !== null) n.textContent = texto; return n; };
const norm360 = (g) => ((g % 360) + 360) % 360;
/** Diferença entre dois rumos, de −180 a 180 (positiva: o segundo fica à direita do primeiro). */
export const diferencaDeRumo = (de, para) => norm360(para - de + 180) - 180;
const inteiro = (v) => String(Math.round(v));
const escalar = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Vetor unitário (leste, norte, para cima) de uma direção do céu. */
export function vetorDoCeu(azimute, altura) {
  const c = Math.cos(altura * RAD);
  return [c * Math.sin(azimute * RAD), c * Math.cos(azimute * RAD), Math.sin(altura * RAD)];
}

/**
 * Eixos do aparelho no referencial do chão (leste, norte, para cima), pela matriz de rotação da especificação
 * DeviceOrientation do W3C (rotações Z, X', Y'' por alfa, beta e gama), girada depois em torno da vertical.
 * @param {number} alpha graus, anti-horário visto de cima
 * @param {number} beta graus, inclinação frente-trás
 * @param {number} gamma graus, inclinação esquerda-direita
 * @param {number} [giro] graus a somar ao rumo (horário): correção do norte
 * @returns {{direita:number[], cima:number[], frente:number[], azimute:number, altura:number}} eixos da tela e a
 *   direção para onde a traseira aponta, com o rumo e a altura dessa direção
 */
export function eixosDoAparelho(alpha, beta, gamma, giro = 0) {
  const cA = Math.cos(alpha * RAD), sA = Math.sin(alpha * RAD), cB = Math.cos(beta * RAD), sB = Math.sin(beta * RAD), cG = Math.cos(gamma * RAD), sG = Math.sin(gamma * RAD);
  const cD = Math.cos(giro * RAD), sD = Math.sin(giro * RAD);
  const girar = ([e, n, u]) => [e * cD + n * sD, -e * sD + n * cD, u];
  const direita = girar([cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG]);
  const cima = girar([-cB * sA, cA * cB, sB]);
  const frente = girar([-(cG * sA * sB + cA * sG), -(sA * sG - cA * cG * sB), -cB * cG]); // oposto ao eixo que sai da tela
  return { direita, cima, frente, azimute: norm360(Math.atan2(frente[0], frente[1]) / RAD), altura: Math.asin(Math.max(-1, Math.min(1, frente[2]))) / RAD };
}

/**
 * Onde o astro aparece na mira.
 * @param {{direita:number[], cima:number[], frente:number[]}} eixos resultado de eixosDoAparelho
 * @param {{azimute:number, altura:number}} alvo posição do astro
 * @returns {{separacao:number, angulo:number, naMira:boolean}} distância angular ao centro da mira em graus,
 *   direção na tela em graus (0 = para a direita, 90 = para cima) e se está dentro da tolerância
 */
export function naMira(eixos, alvo) {
  const t = vetorDoCeu(alvo.azimute, alvo.altura);
  const separacao = Math.acos(Math.max(-1, Math.min(1, escalar(t, eixos.frente)))) / RAD;
  return { separacao, angulo: Math.atan2(escalar(t, eixos.cima), escalar(t, eixos.direita)) / RAD, naMira: separacao <= BUSSOLA.toleranciaGraus };
}

/**
 * Quanto somar ao rumo calculado com o alfa do evento para chegar ao norte magnético.
 * Android (evento absoluto): zero, o alfa já é contado do norte. iPhone: a bússola dá o rumo da borda de cima do
 * aparelho, e a diferença para o rumo da mesma borda calculado com o alfa é o giro; só com o aparelho mais deitado.
 * @param {{alpha:number|null, beta:number|null, absolute?:boolean, webkitCompassHeading?:number, webkitCompassAccuracy?:number}} e
 * @returns {{giro:number, incerteza:number|null}|null} null quando este evento não serve para medir o norte
 */
export function giroParaONorte(e) {
  if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta)) return null;
  if (Number.isFinite(e.webkitCompassHeading)) {
    if (e.webkitCompassAccuracy < 0 || Math.abs(e.beta) > BUSSOLA.betaMaxNorteGraus) return null;
    // rumo da borda de cima pelo alfa: horário, 360° − alfa (vale com o aparelho deitado, cos(beta) > 0)
    return { giro: norm360(e.webkitCompassHeading - (360 - e.alpha)), incerteza: Number.isFinite(e.webkitCompassAccuracy) ? e.webkitCompassAccuracy : null };
  }
  return e.absolute ? { giro: 0, incerteza: null } : null;
}

/** Frase do que fazer, em linguagem simples. */
export function fraseDaMira(m, nome) {
  if (m.naMira) return `É aí. ${nome} está bem na frente do aparelho.`;
  const a = norm360(m.angulo), lado = a < 22.5 || a >= 337.5 ? 'para a direita' : a < 67.5 ? 'para cima e para a direita' : a < 112.5 ? 'para cima' : a < 157.5 ? 'para cima e para a esquerda'
    : a < 202.5 ? 'para a esquerda' : a < 247.5 ? 'para baixo e para a esquerda' : a < 292.5 ? 'para baixo' : 'para baixo e para a direita';
  return `Vire o aparelho ${lado}: faltam ${inteiro(m.separacao)}°.`;
}

/**
 * Folha de estilos da bússola, carregada uma vez pelo próprio módulo (ver o comentário em globo-bussola.css).
 * @returns {Promise<void>} resolve quando as regras estão aplicadas, ou se a folha não pôde ser lida
 */
let estilo = null;
function carregarEstilo() {
  estilo ||= new Promise((ok) => {
    const link = el('link', { rel: 'stylesheet', href: new URL('../globo-bussola.css', import.meta.url).href });
    link.addEventListener('load', ok); link.addEventListener('error', ok);
    document.head.append(link);
  });
  return estilo;
}

const temSensores = () => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && (navigator.maxTouchPoints || 0) > 0;

/** Mostrador parado: rosa dos ventos com o norte em cima, marca do alvo no aro e escala de altura ao lado. */
function mostrador() {
  const svg = no('svg', { viewBox: '0 0 316 220', class: 'bussola-mostrador', role: 'img' });
  const C = { x: 110, y: 112, r: 86 };
  svg.append(no('circle', { cx: C.x, cy: C.y, r: C.r, class: 'bussola-aro' }));
  for (let g = 0; g < 360; g += 10) {
    const longo = g % 30 === 0, a = g * RAD, r1 = C.r - (longo ? 9 : 5);
    svg.append(no('line', { x1: C.x + Math.sin(a) * r1, y1: C.y - Math.cos(a) * r1, x2: C.x + Math.sin(a) * C.r, y2: C.y - Math.cos(a) * C.r, class: `bussola-traco${longo ? ' longo' : ''}` }));
  }
  for (const [g, t] of [[0, 'N'], [90, 'L'], [180, 'S'], [270, 'O']]) {
    const a = g * RAD;
    svg.append(no('text', { x: C.x + Math.sin(a) * (C.r - 22), y: C.y - Math.cos(a) * (C.r - 22), class: `bussola-letra${g === 0 ? ' norte' : ''}` }, t));
  }
  const alvo = no('g', { class: 'bussola-alvo' });
  alvo.append(no('line', { x1: C.x, y1: C.y, x2: C.x, y2: C.y - C.r + 4, class: 'bussola-raio' }), no('circle', { cx: C.x, cy: C.y - C.r, r: 7 }));
  // escala de altura, do horizonte (embaixo) ao zênite (em cima)
  const E = { x: 250, topo: 26, base: 198 }, yAlt = (alt) => E.base - Math.max(0, Math.min(90, alt)) / 90 * (E.base - E.topo);
  svg.append(alvo, no('circle', { cx: C.x, cy: C.y, r: 3, class: 'bussola-centro' }), no('line', { x1: E.x, x2: E.x, y1: E.topo, y2: E.base, class: 'bussola-aro' }));
  for (const alt of [0, 30, 60, 90]) {
    svg.append(no('line', { x1: E.x - 5, x2: E.x + 5, y1: yAlt(alt), y2: yAlt(alt), class: 'bussola-traco longo' }));
    svg.append(no('text', { x: E.x + 10, y: yAlt(alt) + 3.5, class: 'bussola-grau' }, alt === 0 ? 'horizonte' : alt === 90 ? 'zênite' : `${alt}°`));
  }
  const alturaAlvo = no('circle', { cx: E.x, cy: yAlt(0), r: 6, class: 'bussola-alvo-altura' });
  svg.append(alturaAlvo);
  return {
    svg,
    /** @param {{azimute:number, altura:number}} a posição do alvo */
    desenhar(a) { alvo.setAttribute('transform', `rotate(${a.azimute.toFixed(1)} ${C.x} ${C.y})`); alturaAlvo.setAttribute('cy', yAlt(a.altura)); },
  };
}

/**
 * Mira: o centro é para onde a traseira do aparelho aponta; os anéis marcam 10°, 20° e 30° de distância no céu.
 * O astro aparece como um ponto; fora do campo, vira uma seta na borda. A linha do horizonte e os pontos cardeais
 * que estiverem no campo dão a referência.
 */
function mira() {
  const L = 300, C = L / 2, R = 132, porGrau = R / BUSSOLA.campoGraus;
  const svg = no('svg', { viewBox: `0 0 ${L} ${L}`, class: 'bussola-mira', role: 'img' });
  svg.append(no('circle', { cx: C, cy: C, r: R, class: 'bussola-aro' }));
  for (const g of [10, 20, 30]) svg.append(no('circle', { cx: C, cy: C, r: g * porGrau, class: 'bussola-anel' }), no('text', { x: C + 3, y: C - g * porGrau - 3, class: 'bussola-grau' }, `${g}°`));
  const horizonte = no('polyline', { class: 'bussola-horizonte', points: '' });
  const cardeais = [[0, 'N'], [90, 'L'], [180, 'S'], [270, 'O']].map(([az, t]) => ({ az, n: no('text', { class: `bussola-letra${az === 0 ? ' norte' : ''}` }, t) }));
  const cruz = no('path', { d: `M${C - 14},${C} h9 M${C + 5},${C} h9 M${C},${C - 14} v9 M${C},${C + 5} v9`, class: 'bussola-cruz' });
  const ponto = no('circle', { r: 9, class: 'bussola-ponto' });
  const seta = no('g', { class: 'bussola-seta' });
  seta.append(no('path', { d: `M${C + R - 2},${C} l-20,-11 v22 z` }));
  const falta = no('text', { class: 'bussola-falta' });
  svg.append(horizonte, ...cardeais.map((c) => c.n), cruz, seta, falta, ponto);
  /** Posição na mira de uma direção do céu, ou null fora do campo. */
  const projetar = (eixos, az, alt) => {
    const m = naMira(eixos, { azimute: az, altura: alt });
    if (m.separacao > BUSSOLA.campoGraus) return null;
    return [C + Math.cos(m.angulo * RAD) * m.separacao * porGrau, C - Math.sin(m.angulo * RAD) * m.separacao * porGrau];
  };
  return {
    svg,
    /** @param {object} eixos resultado de eixosDoAparelho; @param {{azimute:number, altura:number}} a alvo; @param {object} m resultado de naMira */
    desenhar(eixos, a, m) {
      const dentro = m.separacao <= BUSSOLA.campoGraus;
      ponto.style.display = dentro ? '' : 'none'; seta.style.display = falta.style.display = dentro ? 'none' : '';
      if (dentro) { ponto.setAttribute('cx', C + Math.cos(m.angulo * RAD) * m.separacao * porGrau); ponto.setAttribute('cy', C - Math.sin(m.angulo * RAD) * m.separacao * porGrau); }
      else {
        seta.setAttribute('transform', `rotate(${(-m.angulo).toFixed(1)} ${C} ${C})`);
        falta.setAttribute('x', C + Math.cos(m.angulo * RAD) * (R - 46)); falta.setAttribute('y', C - Math.sin(m.angulo * RAD) * (R - 46));
        falta.textContent = `${inteiro(m.separacao)}°`;
      }
      // horizonte: os trechos que caem no campo, de 5 em 5 graus de rumo em volta de onde o aparelho aponta
      const pts = [];
      for (let d = -90; d <= 90; d += 5) { const p = projetar(eixos, eixos.azimute + d, 0); if (p) pts.push(`${p[0].toFixed(1)},${p[1].toFixed(1)}`); }
      horizonte.setAttribute('points', pts.join(' '));
      for (const c of cardeais) {
        const p = projetar(eixos, c.az, 0);
        c.n.style.display = p ? '' : 'none';
        if (p) { c.n.setAttribute('x', p[0]); c.n.setAttribute('y', p[1] - 12); }
      }
    },
  };
}

/**
 * Bloco da bússola para um alvo. Sem sensores (computador), mostra o rumo e a altura com o norte em cima; no
 * celular, o botão liga os sensores e o mostrador dá lugar à mira.
 * @param {object} cfg
 * @param {string} cfg.nome nome do alvo, com inicial maiúscula ("Lua", "Júpiter", "M 42")
 * @param {() => {azimute:number, altura:number}|null} cfg.alvo posição atual do alvo (chamada a cada segundo)
 * @param {{lat:number, lon:number}} cfg.local observador, para a declinação magnética
 * @param {string} [cfg.quando] rótulo do instante da posição ("agora", "às 21:11")
 * @returns {HTMLElement}
 */
export function blocoBussola({ nome, alvo, local, quando = 'agora' }) {
  const parado = mostrador(), visor = mira();
  const leitura = el('p', { class: 'bussola-leitura' }), frase = el('p', { class: 'bussola-frase', 'aria-live': 'polite' });
  const aponta = el('p', { class: 'bussola-aponta' }), nota = el('p', { class: 'nota bussola-nota' });
  const raiz = el('div', { class: 'bussola', hidden: '' }, parado.svg, leitura, frase);
  carregarEstilo().then(() => { raiz.hidden = false; }); // só aparece com o estilo aplicado
  const declinacao = declinacaoMagnetica(local.lat, local.lon, Date.now());
  let pos = alvo(), posEm = Date.now(), ligada = false, vibrou = false, semNorte = 0;
  let norte = null, amostras = 0, incerteza = null; // giro medido para o norte magnético (seno e cosseno, para a média no círculo)
  let suave = null;                                 // eixos do aparelho, suavizados

  function desenharParado() {
    if (!pos) { frase.textContent = 'Sem posição para este alvo agora.'; return; }
    parado.desenhar(pos);
    parado.svg.setAttribute('aria-label', `${nome}: rumo ${inteiro(pos.azimute)} graus, ${rumo(pos.azimute)}, a ${inteiro(pos.altura)} graus de altura`);
    leitura.replaceChildren(
      el('span', {}, el('small', { text: `Rumo ${quando}` }), el('b', { text: `${inteiro(pos.azimute)}°` }), el('i', { text: rumo(pos.azimute) })),
      el('span', {}, el('small', { text: 'Altura' }), el('b', { text: `${inteiro(pos.altura)}°` }), el('i', { text: pos.altura < 0 ? 'abaixo do horizonte' : 'acima do horizonte' })));
  }

  function aoGirar(e) {
    if (!raiz.isConnected) { desligar(); return; }
    if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    const g = giroParaONorte(e);
    if (g) {
      const k = amostras < BUSSOLA.amostrasDoNorte ? 1 / (amostras + 1) : BUSSOLA.suavizacaoNorte, s = Math.sin(g.giro * RAD), c = Math.cos(g.giro * RAD);
      norte = norte ? { s: norte.s + (s - norte.s) * k, c: norte.c + (c - norte.c) * k } : { s, c };
      amostras++; incerteza = g.incerteza;
    }
    if (amostras < BUSSOLA.amostrasDoNorte) { // ainda sem norte: no iPhone, falta deixar o aparelho deitado um instante
      if (++semNorte === 20) frase.textContent = 'Deixe o celular deitado por um instante, com a tela para cima, para a bússola achar o norte.';
      return;
    }
    if (parado.svg.isConnected) { parado.svg.replaceWith(visor.svg); frase.after(aponta); }
    const bruto = eixosDoAparelho(e.alpha, e.beta, e.gamma, Math.atan2(norte.s, norte.c) / RAD + declinacao);
    // média móvel de cada eixo, renormalizada: tira o tremor sem atrasar o giro
    const k = BUSSOLA.suavizacao, mistura = (a, b) => { const v = a.map((x, i) => x + (b[i] - x) * k), n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
    suave = suave ? { direita: mistura(suave.direita, bruto.direita), cima: mistura(suave.cima, bruto.cima), frente: mistura(suave.frente, bruto.frente) } : bruto;
    suave.azimute = norm360(Math.atan2(suave.frente[0], suave.frente[1]) / RAD); suave.altura = Math.asin(Math.max(-1, Math.min(1, suave.frente[2]))) / RAD;
    if (Date.now() - posEm > BUSSOLA.alvoACadaMs) { pos = alvo() || pos; posEm = Date.now(); desenharParado(); }
    if (!pos) return;
    const m = naMira(suave, pos);
    visor.desenhar(suave, pos, m);
    raiz.classList.toggle('no-alvo', m.naMira);
    frase.textContent = pos.altura < 0 ? `${nome} está abaixo do horizonte: a mira mostra só a direção.` : fraseDaMira(m, nome);
    aponta.textContent = `O aparelho aponta para ${inteiro(suave.azimute)}° (${rumo(suave.azimute)}), ${suave.altura < 0 ? `${inteiro(-suave.altura)}° abaixo do horizonte` : `${inteiro(suave.altura)}° de altura`}.`;
    const fraca = incerteza !== null && incerteza > BUSSOLA.incertezaMaxGraus;
    nota.textContent = `${fraca ? `Bússola imprecisa (±${inteiro(incerteza)}°): mova o celular desenhando um 8 no ar, longe de metal e ímãs. ` : incerteza !== null ? `Bússola do aparelho: ±${inteiro(incerteza)}°. ` : ''}Norte verdadeiro: corrigido pela declinação magnética daqui, ${Math.abs(declinacao).toFixed(1).replace('.', ',')}° para ${declinacao < 0 ? 'oeste' : 'leste'} (${MODELO_MAGNETICO}).`;
    if (m.naMira && !vibrou) navigator.vibrate?.(40);
    vibrou = m.naMira;
  }

  const EVENTO = typeof window !== 'undefined' && 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  function desligar() { if (ligada) { window.removeEventListener(EVENTO, aoGirar); ligada = false; } }

  async function ligar() {
    try {
      // no iPhone o acesso aos sensores é pedido ao usuário, e só dentro de um toque
      if (typeof DeviceOrientationEvent.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') {
        frase.textContent = 'Sem permissão para os sensores. Para liberar, feche e abra o app e toque de novo em "Apontar com o celular".'; return;
      }
    } catch { frase.textContent = 'Este aparelho não liberou os sensores de movimento.'; return; }
    window.addEventListener(EVENTO, aoGirar); ligada = true;
    botao.remove(); raiz.append(nota);
    frase.textContent = 'Erga o celular para o céu, como quem vai tirar uma foto, e siga a seta.';
  }

  const botao = el('button', { type: 'button', class: 'bussola-ligar', text: 'Apontar com o celular', onclick: ligar });
  if (temSensores()) raiz.append(botao);
  else frase.textContent = pos && pos.altura >= 0 ? `Olhe para o ${rumo(pos.azimute)} (${inteiro(pos.azimute)}° a partir do norte, no sentido do relógio), ${inteiro(pos.altura)}° acima do horizonte.` : '';
  desenharParado();
  // o alvo anda no céu: sem sensores a posição é refeita no mesmo passo, enquanto o bloco estiver na tela
  let jaEntrou = false;
  const relogio = setInterval(() => {
    if (!raiz.isConnected) { if (jaEntrou) { clearInterval(relogio); desligar(); } return; }
    jaEntrou = true;
    if (!ligada) { pos = alvo() || pos; desenharParado(); }
  }, BUSSOLA.alvoACadaMs);
  return raiz;
}
