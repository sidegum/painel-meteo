// Bússola para achar um astro no céu: mostra em que rumo e a que altura ele está e, no celular, usa os sensores do
// aparelho para dizer para que lado virar e quanto levantar até apontar para ele.
//
// Como o aparelho é lido: ele é segurado deitado, como um controle remoto, e a borda de cima é o ponteiro. O rumo da
// borda de cima vem da bússola do aparelho, que mede o norte magnético; soma-se a declinação magnética (WMM2025, em
// magnetismo.js) para chegar ao norte verdadeiro, que é a referência do azimute dos astros. A altura apontada é a
// inclinação da borda de cima acima do horizonte (ângulo beta do evento de orientação).
import { el } from './ui.js';
import { rumo } from './ceu.js';
import { declinacaoMagnetica, MODELO_MAGNETICO } from './magnetismo.js';

/** Limites e ajustes da bússola, num lugar só. */
export const BUSSOLA = {
  toleranciaGraus: 4,        // dentro disso, no rumo e na altura, o aparelho "está apontando" para o alvo
  suavizacao: 0.2,           // peso de cada leitura nova do sensor (0 a 1): menor = ponteiro mais calmo
  incertezaMaxGraus: 20,     // acima disso (informado pelo iPhone), pede para calibrar a bússola
  alvoACadaMs: 1000,         // de quanto em quanto tempo a posição do alvo é recalculada
  inclinacaoMaxGraus: 80,    // perto da vertical o rumo da borda de cima deixa de ser confiável
};

const NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;
const no = (tag, at = {}, texto = null) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); if (texto !== null) n.textContent = texto; return n; };
const norm360 = (g) => ((g % 360) + 360) % 360;
/** Diferença entre dois rumos, de −180 a 180 (positiva: o segundo fica à direita do primeiro). */
export const diferencaDeRumo = (de, para) => norm360(para - de + 180) - 180;
const inteiro = (v) => String(Math.round(v));

/**
 * Rumo verdadeiro e altura para onde a borda de cima do aparelho aponta, a partir de um evento de orientação.
 * No iPhone o rumo vem pronto (`webkitCompassHeading`, em sentido horário a partir do norte magnético); nos demais,
 * do ângulo alfa do evento absoluto (anti-horário), que para a borda de cima dá rumo = 360° − alfa.
 * @param {{alpha:number|null, beta:number|null, absolute?:boolean, webkitCompassHeading?:number, webkitCompassAccuracy?:number}} e
 * @param {number} declinacao declinação magnética em graus (leste positivo)
 * @returns {{rumo:number, altura:number, incerteza:number|null}|null} null se o evento não traz rumo absoluto
 */
export function leituraDoAparelho(e, declinacao) {
  if (!Number.isFinite(e.beta)) return null;
  let magnetico = null, incerteza = null;
  if (Number.isFinite(e.webkitCompassHeading)) {
    if (e.webkitCompassAccuracy < 0) return null; // o iPhone avisa assim que a bússola não tem leitura válida
    magnetico = e.webkitCompassHeading;
    incerteza = Number.isFinite(e.webkitCompassAccuracy) ? e.webkitCompassAccuracy : null;
  } else if (e.absolute && Number.isFinite(e.alpha)) magnetico = 360 - e.alpha;
  if (magnetico === null) return null;
  return { rumo: norm360(magnetico + declinacao), altura: Math.max(-90, Math.min(90, e.beta)), incerteza };
}

/**
 * O que falta para apontar para o alvo.
 * @param {{rumo:number, altura:number}} aparelho para onde a borda de cima aponta
 * @param {{azimute:number, altura:number}} alvo posição do astro
 * @returns {{virar:number, levantar:number, noAlvo:boolean}} graus para a direita (negativo: esquerda) e para cima
 *   (negativo: baixar); `noAlvo` quando as duas diferenças cabem na tolerância
 */
export function correcao(aparelho, alvo) {
  const virar = diferencaDeRumo(aparelho.rumo, alvo.azimute), levantar = alvo.altura - aparelho.altura;
  // perto do zênite um grau de rumo é um arco pequeno no céu: a tolerância vale no céu, não no mostrador
  const arco = Math.abs(virar) * Math.cos(alvo.altura * RAD);
  return { virar, levantar, noAlvo: arco <= BUSSOLA.toleranciaGraus && Math.abs(levantar) <= BUSSOLA.toleranciaGraus };
}

/** Frase do que fazer, em linguagem simples. */
export function fraseDaCorrecao(c, nome) {
  if (c.noAlvo) return `É aí. ${nome} fica nessa direção.`;
  const partes = [];
  if (Math.abs(c.virar) > BUSSOLA.toleranciaGraus / 2) partes.push(`vire ${inteiro(Math.abs(c.virar))}° para a ${c.virar > 0 ? 'direita' : 'esquerda'}`);
  if (Math.abs(c.levantar) > BUSSOLA.toleranciaGraus / 2) partes.push(`${c.levantar > 0 ? 'levante' : 'baixe'} ${inteiro(Math.abs(c.levantar))}°`);
  const texto = partes.join(' e ');
  return texto ? `${texto[0].toUpperCase()}${texto.slice(1)}.` : 'Quase: ajuste devagar.';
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

/** Mostrador: rosa dos ventos que gira, marca do alvo no aro e escala de altura ao lado. */
function mostrador() {
  const svg = no('svg', { viewBox: '0 0 316 220', class: 'bussola-mostrador', role: 'img' });
  const C = { x: 110, y: 112, r: 86 };
  const rosa = no('g', {});
  rosa.append(no('circle', { cx: C.x, cy: C.y, r: C.r, class: 'bussola-aro' }));
  for (let g = 0; g < 360; g += 10) {
    const longo = g % 30 === 0, a = g * RAD, r1 = C.r - (longo ? 9 : 5);
    rosa.append(no('line', { x1: C.x + Math.sin(a) * r1, y1: C.y - Math.cos(a) * r1, x2: C.x + Math.sin(a) * C.r, y2: C.y - Math.cos(a) * C.r, class: `bussola-traco${longo ? ' longo' : ''}` }));
  }
  const letras = [];
  for (const [g, t] of [[0, 'N'], [90, 'L'], [180, 'S'], [270, 'O']]) {
    const a = g * RAD, letra = no('text', { x: C.x + Math.sin(a) * (C.r - 22), y: C.y - Math.cos(a) * (C.r - 22), class: `bussola-letra${g === 0 ? ' norte' : ''}` }, t);
    letras.push(letra); rosa.append(letra);
  }
  const alvo = no('g', { class: 'bussola-alvo' });
  alvo.append(no('line', { x1: C.x, y1: C.y, x2: C.x, y2: C.y - C.r + 4, class: 'bussola-raio' }), no('circle', { cx: C.x, cy: C.y - C.r, r: 7 }));
  rosa.append(alvo);
  const ponteiro = no('path', { d: `M${C.x},${C.y - C.r - 15} l7,13 h-14 z`, class: 'bussola-ponteiro' });
  const centro = no('circle', { cx: C.x, cy: C.y, r: 3, class: 'bussola-centro' });
  // escala de altura, do horizonte (embaixo) ao zênite (em cima)
  const E = { x: 250, topo: 26, base: 198 }, yAlt = (alt) => E.base - Math.max(0, Math.min(90, alt)) / 90 * (E.base - E.topo);
  const escala = no('g', {});
  escala.append(no('line', { x1: E.x, x2: E.x, y1: E.topo, y2: E.base, class: 'bussola-aro' }));
  for (const alt of [0, 30, 60, 90]) {
    escala.append(no('line', { x1: E.x - 5, x2: E.x + 5, y1: yAlt(alt), y2: yAlt(alt), class: 'bussola-traco longo' }));
    escala.append(no('text', { x: E.x + 10, y: yAlt(alt) + 3.5, class: 'bussola-grau' }, alt === 0 ? 'horizonte' : alt === 90 ? 'zênite' : `${alt}°`));
  }
  const alturaAlvo = no('circle', { cx: E.x, cy: yAlt(0), r: 6, class: 'bussola-alvo-altura' });
  const alturaAparelho = no('path', { d: `M${E.x - 9},0 l-10,-6 v12 z`, class: 'bussola-ponteiro' });
  escala.append(alturaAlvo, alturaAparelho);
  svg.append(rosa, ponteiro, centro, escala);
  return {
    svg,
    /** @param {{azimute:number, altura:number}} a alvo; @param {{rumo:number, altura:number}|null} ap aparelho (null: norte em cima) */
    desenhar(a, ap) {
      const giro = ap ? -ap.rumo : 0;
      rosa.setAttribute('transform', `rotate(${giro.toFixed(1)} ${C.x} ${C.y})`);
      alvo.setAttribute('transform', `rotate(${a.azimute.toFixed(1)} ${C.x} ${C.y})`);
      for (const l of letras) l.setAttribute('transform', `rotate(${(-giro).toFixed(1)} ${l.getAttribute('x')} ${l.getAttribute('y')})`); // letras sempre em pé
      alturaAlvo.setAttribute('cy', yAlt(a.altura));
      ponteiro.style.display = alturaAparelho.style.display = ap ? '' : 'none';
      if (ap) alturaAparelho.setAttribute('transform', `translate(0 ${yAlt(ap.altura).toFixed(1)})`);
    },
  };
}

/**
 * Bloco da bússola para um alvo. Sem sensores (computador), mostra o rumo e a altura com o norte em cima; no
 * celular, o botão liga os sensores e o mostrador passa a acompanhar o aparelho.
 * @param {object} cfg
 * @param {string} cfg.nome nome do alvo, com inicial maiúscula ("Lua", "Júpiter", "M 42")
 * @param {() => {azimute:number, altura:number}|null} cfg.alvo posição atual do alvo (chamada a cada segundo)
 * @param {{lat:number, lon:number}} cfg.local observador, para a declinação magnética
 * @param {string} [cfg.quando] rótulo do instante da posição ("agora", "às 21:11")
 * @returns {HTMLElement}
 */
export function blocoBussola({ nome, alvo, local, quando = 'agora' }) {
  const m = mostrador();
  const leitura = el('p', { class: 'bussola-leitura' }), frase = el('p', { class: 'bussola-frase', 'aria-live': 'polite' });
  const nota = el('p', { class: 'nota bussola-nota' });
  const raiz = el('div', { class: 'bussola', hidden: '' }, m.svg, leitura, frase);
  carregarEstilo().then(() => { raiz.hidden = false; }); // só aparece com o estilo aplicado
  const declinacao = declinacaoMagnetica(local.lat, local.lon, Date.now());
  let pos = alvo(), posEm = Date.now(), aparelho = null, suave = null, vibrou = false, ligada = false, semLeitura = 0;

  function desenhar() {
    if (!pos) { frase.textContent = 'Sem posição para este alvo agora.'; return; }
    m.desenhar(pos, aparelho);
    m.svg.setAttribute('aria-label', `${nome}: rumo ${inteiro(pos.azimute)} graus, ${rumo(pos.azimute)}, a ${inteiro(pos.altura)} graus de altura`);
    leitura.replaceChildren(
      el('span', {}, el('small', { text: `Rumo ${quando}` }), el('b', { text: `${inteiro(pos.azimute)}°` }), el('i', { text: rumo(pos.azimute) })),
      el('span', {}, el('small', { text: 'Altura' }), el('b', { text: `${inteiro(pos.altura)}°` }), el('i', { text: pos.altura < 0 ? 'abaixo do horizonte' : 'acima do horizonte' })));
    if (!aparelho) return;
    const c = correcao(aparelho, pos);
    raiz.classList.toggle('no-alvo', c.noAlvo);
    frase.textContent = pos.altura < 0 ? `${nome} está abaixo do horizonte: a bússola mostra só o rumo.`
      : aparelho.altura > BUSSOLA.inclinacaoMaxGraus ? 'Aparelho quase em pé: deite-o um pouco para a bússola funcionar.' : fraseDaCorrecao(c, nome);
    if (c.noAlvo && !vibrou) navigator.vibrate?.(40);
    vibrou = c.noAlvo;
  }

  function aoGirar(e) {
    if (!raiz.isConnected) { desligar(); return; }
    const l = leituraDoAparelho(e, declinacao);
    if (!l) { if (++semLeitura === 30) frase.textContent = 'A bússola do aparelho ainda não tem leitura. Mova o celular desenhando um 8 no ar.'; return; }
    semLeitura = 0;
    // média móvel no círculo (por seno e cosseno), para o ponteiro não pular na passagem por 0°/360°
    const k = BUSSOLA.suavizacao, s = Math.sin(l.rumo * RAD), c = Math.cos(l.rumo * RAD);
    suave = suave ? { s: suave.s + (s - suave.s) * k, c: suave.c + (c - suave.c) * k, altura: suave.altura + (l.altura - suave.altura) * k } : { s, c, altura: l.altura };
    aparelho = { rumo: norm360(Math.atan2(suave.s, suave.c) / RAD), altura: suave.altura };
    if (Date.now() - posEm > BUSSOLA.alvoACadaMs) { pos = alvo() || pos; posEm = Date.now(); }
    nota.textContent = `${l.incerteza !== null && l.incerteza > BUSSOLA.incertezaMaxGraus ? `Bússola imprecisa (±${inteiro(l.incerteza)}°): mova o celular desenhando um 8 no ar, longe de metal e ímãs. ` : ''}Norte verdadeiro: bússola do aparelho corrigida pela declinação magnética daqui, ${Math.abs(declinacao).toFixed(1).replace('.', ',')}° para ${declinacao < 0 ? 'oeste' : 'leste'} (${MODELO_MAGNETICO}).`;
    desenhar();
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
    frase.textContent = 'Segure o celular deitado, como um controle remoto, e aponte a borda de cima para o céu.';
  }

  const botao = el('button', { type: 'button', class: 'bussola-ligar', text: 'Apontar com o celular', onclick: ligar });
  if (temSensores()) raiz.append(botao);
  else frase.textContent = pos && pos.altura >= 0 ? `Olhe para o ${rumo(pos.azimute)} (${inteiro(pos.azimute)}° a partir do norte, no sentido do relógio), ${inteiro(pos.altura)}° acima do horizonte.` : '';
  desenhar();
  // sem sensores o alvo também anda no céu: a posição é refeita no mesmo passo, enquanto o bloco estiver na tela
  let jaEntrou = false;
  const relogio = setInterval(() => {
    if (!raiz.isConnected) { if (jaEntrou) { clearInterval(relogio); desligar(); } return; }
    jaEntrou = true;
    if (!ligada) { pos = alvo() || pos; desenhar(); }
  }, BUSSOLA.alvoACadaMs);
  return raiz;
}
