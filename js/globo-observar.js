// Observatório: a tela de planejamento para quem observa com telescópio ou fotografa o céu, aberta pelo botão
// "Observatório" do bloco "Céu de hoje". Três partes: a Noite (crepúsculos, Lua, tempo e próximas noites), os Alvos
// (o que vale apontar hoje, para o equipamento e o céu do usuário) e o Palco (carta do céu inteiro ou a ficha de um
// alvo: para onde apontar agora, curva de altura, carta de busca, enquadramento e tempo de pose).
// Todo número vem de observacao.js e ceu.js (Astronomy Engine); este módulo só monta a tela e desenha.
// Aqui o texto pode ser técnico: é a parte do app feita para explorar em profundidade.
import { el, fmt, prefs, mostrarInfo } from './ui.js';
import * as C from './ceu.js';
import * as O from './observacao.js';
import { TIPOS_OBJETO } from './globo-estrelas.js';
import { lugarDaFoto } from './globo-fotos.js';
import { blocoBussola } from './globo-bussola.js';

// ------------------------------------------------------------------ 1. equipamento e preferências

/** Sensores comuns (largura e altura em mm, pixel em µm), pelas folhas de dados dos fabricantes. */
export const SENSORES = {
  'ff-24': ['Quadro cheio 24 MP (36 × 24 mm)', 36, 24, 6.0],
  'imx455': ['Sony IMX455, quadro cheio 61 MP', 36, 24, 3.76],
  'apsc-24': ['APS-C 24 MP (23,5 × 15,7 mm)', 23.5, 15.7, 3.92],
  'apsc-canon': ['APS-C Canon 24 MP (22,3 × 14,9 mm)', 22.3, 14.9, 3.72],
  'imx571': ['Sony IMX571, APS-C 26 MP', 23.5, 15.7, 3.76],
  'm43-20': ['Micro 4/3 20 MP (17,3 × 13 mm)', 17.3, 13, 3.34],
  'imx294': ['Sony IMX294, 4/3 11,7 MP', 19.2, 13.1, 4.63],
  'imx183': ['Sony IMX183, 1" 20 MP', 13.2, 8.8, 2.4],
  'imx533': ['Sony IMX533, 1" quadrado 9 MP', 11.31, 11.31, 3.76],
  'imx585': ['Sony IMX585, 1/1,2" 8,3 MP', 11.14, 6.26, 2.9],
  'imx462': ['Sony IMX462, 1/2,8" 2,1 MP', 5.61, 3.18, 2.9],
};

/** Telescópios de exemplo (abertura e distância focal em mm), medidas típicas de catálogo de cada classe. */
const EXEMPLOS = {
  'apo-61': ['Refrator apocromático 61 mm f/5,9', 61, 360],
  'apo-80': ['Refrator apocromático 80 mm f/6', 80, 480],
  'apo-102': ['Refrator apocromático 102 mm f/7', 102, 714],
  'apo-127': ['Refrator apocromático 127 mm f/7,5', 127, 952],
  'newton-150': ['Newtoniano 150 mm f/5', 150, 750],
  'newton-200': ['Newtoniano 200 mm f/5', 200, 1000],
  'sct-203': ['Schmidt-Cassegrain 203 mm f/10', 203, 2032],
  'rc-203': ['Ritchey-Chrétien 203 mm f/8', 203, 1624],
};
const FILTROS = { nenhum: 'Sem filtro ou banda larga (cor)', estreita: 'Banda estreita (H-alfa, OIII, SII)' };
/** Tipos de objeto que emitem em linhas (H-alfa, OIII, SII): os que rendem com filtro de banda estreita. */
const EMISSAO = ['en', 'sfr', 'pn', 'snr', 'bn'];
const INSTRUMENTOS = { olho: 'Olho nu', binoculo: 'Binóculo', telescopio: 'Telescópio', lente: 'Câmera com lente' };
const MONTAGENS = { fixa: 'Tripé fixo (sem acompanhamento)', altaz: 'Altazimutal com acompanhamento', equatorial: 'Equatorial com acompanhamento' };
const EQUIPAMENTO_PADRAO = { instrumento: 'telescopio', abertura: 150, focal: 750, ocular: 25, campoOcular: 52, sensor: 'imx571', sensorL: 23.5, sensorA: 15.7, pixel: 3.76, fator: 1, filtro: 'nenhum', montagem: 'equatorial', bortle: 6 };

/**
 * Equipamento salvo no aparelho, completado com o padrão; o sensor escolhido da lista preenche as medidas.
 * `focal` sai já multiplicada pelo redutor ou Barlow (`fator`); `focalTubo` guarda a distância focal do instrumento.
 */
function lerEquipamento() {
  const e = { ...EQUIPAMENTO_PADRAO, ...prefs.ler('obs:equipamento', {}) };
  const s = SENSORES[e.sensor];
  if (s) [e.sensorL, e.sensorA, e.pixel] = s.slice(1);
  if (e.instrumento === 'olho') e.abertura = O.OBS.pupila;
  e.focalTubo = e.focal;
  e.focal = e.focalTubo * (e.fator > 0 ? e.fator : 1);
  return e;
}

// ------------------------------------------------------------------ 2. estado e utilidades

const S = { dlg: null, estadoApp: null, local: null, obs: null, off: 0, refMs: 0, noite: null, equip: lerEquipamento(), modo: prefs.ler('obs:modo', 'visual'), grupo: 'tudo',
  busca: '', aba: 'noite', alvo: null, tCarta: null, campoBusca: 20, cat: null, relogio: 0, previsao: () => () => null, dom: {} };

const num = (v, casas = 0) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) : null);
const hm = (ms) => (ms === null || ms === undefined ? '–' : fmt.horaMin(ms, S.off));
const duracao = (min) => { const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
const linha = (k, v) => (v === null || v === undefined || v === '' ? null : el('tr', {}, el('th', { text: k }), el('td', {}, v)));
const tabela = (...linhas) => el('table', { class: 'tabela-detalhe obs-tabela' }, el('tbody', {}, ...linhas));
const NS = 'http://www.w3.org/2000/svg';
const no = (tag, at = {}, texto) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); if (texto !== undefined) n.textContent = texto; return n; };
const RAD = Math.PI / 180;

/** Estrelas e objetos de céu profundo (os mesmos arquivos do Globo, já no cache do navegador). */
function carregarCatalogos() {
  if (S.cat) return S.cat;
  const baixar = (arq) => fetch(new URL(`../vendor/ceu/${arq}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  S.cat = Promise.all([baixar('estrelas.json'), baixar('objetos.json')]).then(([e, o]) => {
    const n = e.estrelas.length, ra = new Float32Array(n), dec = new Float32Array(n), mag = new Float32Array(n);
    e.estrelas.forEach((s, i) => { ra[i] = s[0]; dec[i] = s[1]; mag[i] = s[2]; });
    const linhas = [], nomes = [];
    for (const [sigla, c] of Object.entries(e.constelacoes)) {
      for (const l of c.linhas) linhas.push(l);
      const pts = c.linhas.flat();
      if (!pts.length) continue;
      // centro pelo vetor médio (a média de ascensões retas falha na virada de 360° para 0°)
      let x = 0, y = 0, z = 0;
      for (const [a, d] of pts) { x += Math.cos(d * RAD) * Math.cos(a * RAD); y += Math.cos(d * RAD) * Math.sin(a * RAD); z += Math.sin(d * RAD); }
      nomes.push({ nome: C.CONSTELACOES[sigla] || sigla, ra: Math.atan2(y, x) / RAD, dec: Math.atan2(z, Math.hypot(x, y)) / RAD });
    }
    const nomeadas = e.estrelas.map((s, i) => ({ nome: e.textos[i][0], ra: s[0], dec: s[1], mag: s[2] })).filter((s) => s.nome && s.mag <= 2.6);
    const sigma = e.estrelas.find((s, i) => e.textos[i][1] === 'Sig' && e.textos[i][3] === 'Oct');
    return { n, ra, dec, mag, linhas, nomes, nomeadas, objetos: o.objetos, sigmaOct: sigma ? { ra: sigma[0], dec: sigma[1], mag: sigma[2] } : null };
  });
  S.cat.catch(() => { S.cat = null; });
  return S.cat;
}

const tituloObjeto = (ob) => ob.nome || (/^M\d/.test(ob.id) ? ob.id.replace(/^M(\d)/, 'M $1') : ob.designacao);
const tipoObjeto = (ob) => TIPOS_OBJETO[ob.tipo]?.[0] || 'Objeto de céu profundo';
const COM_INSTRUMENTO = { olho: 'a olho nu', binoculo: 'no binóculo', telescopio: 'no telescópio', lente: 'na câmera' };

/** Alvo unificado: {chave, nome, tipo, corpo?, ob?, ra?, dec?} a partir de um corpo do sistema solar ou de um objeto do catálogo. */
const alvoDoCorpo = (corpo) => ({ chave: corpo, nome: C.CORPOS[corpo].nome, tipo: corpo === 'Moon' ? 'Satélite natural da Terra' : 'Planeta', corpo });
const alvoDoObjeto = (ob) => ({ chave: ob.id, nome: tituloObjeto(ob), tipo: tipoObjeto(ob), ob, ra: ob.ra, dec: ob.dec });
const alvoEstrela = (nome, s) => ({ chave: `estrela:${nome}`, nome, tipo: 'Estrela', ra: s.ra, dec: s.dec, mag: s.mag });
const coord = (alvo) => (alvo.corpo ? { corpo: alvo.corpo } : { ra: alvo.ra, dec: alvo.dec });

// ------------------------------------------------------------------ 3. abrir, fechar e montar

/**
 * Abre o Observatório para o local do app.
 * @param {object} estadoApp estado do app (local e previsão)
 * @param {{local:object, off:number, previsao:(variavel:string)=>(ms:number)=>number|null}} ctx local do observador,
 *   fuso em segundos e leitor da previsão (mediana dos modelos, a mesma do painel)
 */
export function abrirObservatorio(estadoApp, ctx) {
  S.estadoApp = estadoApp; S.local = ctx.local; S.off = ctx.off; S.previsao = ctx.previsao;
  S.obs = C.observador(S.local.lat, S.local.lon, S.local.altitudeM || 0);
  if (!S.dlg) montar();
  S.refMs = Date.now(); S.alvo = null; S.tCarta = null;
  S.dom.titulo.textContent = `Observatório · ${S.local.nome}`;
  S.dlg.showModal();
  recalcular();
  clearInterval(S.relogio);
  S.relogio = setInterval(aCadaSegundo, 1000);
}

function fechar() { clearInterval(S.relogio); S.relogio = 0; S.dlg.close(); }

function montar() {
  const D = S.dom;
  D.titulo = el('h2', { class: 'obs-titulo', id: 'obs-titulo' });
  D.noites = el('select', { class: 'obs-select', 'aria-label': 'Noite', onchange: () => { S.refMs = Number(D.noites.value); S.tCarta = null; recalcular(); } });
  D.equip = el('button', { type: 'button', class: 'obs-botao', text: 'Equipamento', onclick: abrirEquipamento });
  D.vermelho = el('button', { type: 'button', class: 'obs-botao obs-botao-vermelho', 'aria-pressed': String(prefs.ler('obs:vermelho', false)), 'aria-label': 'Luz vermelha', title: 'Luz vermelha: tom avermelhado e mais escuro, para não ofuscar a visão acostumada ao escuro',
    onclick: () => { const v = D.vermelho.getAttribute('aria-pressed') !== 'true'; D.vermelho.setAttribute('aria-pressed', String(v)); prefs.gravar('obs:vermelho', v); S.dlg.classList.toggle('vermelho', v); } });
  const sair = el('button', { type: 'button', class: 'obs-fechar', 'aria-label': 'Fechar o Observatório', text: '×', onclick: fechar });
  D.abas = el('div', { class: 'obs-abas', role: 'tablist' }, ...[['noite', 'Noite'], ['alvos', 'Alvos'], ['palco', 'Carta']].map(([k, nome]) =>
    el('button', { type: 'button', role: 'tab', 'data-aba': k, text: nome, onclick: () => irParaAba(k) })));
  D.noite = el('section', { class: 'obs-col obs-noite', 'data-aba': 'noite', 'aria-label': 'A noite' });
  D.alvos = el('section', { class: 'obs-col obs-alvos', 'data-aba': 'alvos', 'aria-label': 'Alvos da noite' });
  D.palco = el('section', { class: 'obs-col obs-palco', 'data-aba': 'palco', 'aria-label': 'Carta do céu e alvo escolhido' });
  S.dlg = el('dialog', { class: 'obs', 'aria-labelledby': 'obs-titulo' },
    el('div', { class: 'obs-topo' }, D.titulo, el('div', { class: 'obs-acoes' }, D.noites, D.equip, D.vermelho), sair),
    D.abas, el('div', { class: 'obs-corpo' }, D.noite, D.alvos, D.palco), el('div', { class: 'obs-filtro-vermelho', 'aria-hidden': 'true' }));
  S.dlg.classList.toggle('vermelho', prefs.ler('obs:vermelho', false));
  S.dlg.addEventListener('close', () => { clearInterval(S.relogio); S.relogio = 0; });
  document.body.append(S.dlg);
  window.addEventListener('resize', () => { if (S.dlg.open) desenharPalco(); });
  irParaAba('noite');
}

function irParaAba(k) {
  S.aba = k;
  S.dlg.dataset.aba = k;
  for (const b of S.dom.abas.children) b.setAttribute('aria-selected', String(b.dataset.aba === k));
  if (k === 'palco') desenharPalco();
}

/** Opções do seletor de noite: hoje e as 13 noites seguintes (o meio-dia local de cada dia cai antes da noite dele). */
function opcoesDeNoite() {
  const agora = Date.now(), meiaNoite = agora - ((agora + S.off * 1000) % 86400000);
  const emCurso = C.alturaSol(S.obs, agora) < O.OBS.solNoHorizonte;
  const ops = [[agora, emCurso ? 'Esta noite' : 'Hoje à noite']];
  for (let k = 1; k < 14; k++) { const t = meiaNoite + k * 86400000 + 12 * 3600000; ops.push([t, k === 1 && !emCurso ? 'Amanhã' : `${fmt.diaSemana(t, S.off)} ${fmt.dataCurta(t, S.off)}`]); }
  return ops;
}

/** Recalcula a noite escolhida e redesenha as três partes. */
function recalcular() {
  const D = S.dom;
  const ops = opcoesDeNoite();
  const atual = ops.reduce((a, b) => (Math.abs(b[0] - S.refMs) < Math.abs(a[0] - S.refMs) ? b : a))[0];
  D.noites.replaceChildren(...ops.map(([t, nome]) => el('option', { value: String(t), selected: t === atual }, nome)));
  S.refMs = atual;
  S.noite = O.noiteDe(S.obs, S.refMs);
  S.proximas = null;
  desenharNoite();
  desenharAlvos();
  if (S.alvo) abrirAlvo(S.alvo, false); else desenharPalco();
  carregarCatalogos().then(() => { desenharAlvos(); if (!S.alvo) desenharPalco(); }).catch(() => desenharAlvos());
}

/** Instante padrão das cartas: agora, se a noite escolhida estiver em curso; senão, o começo do céu escuro. */
function instantePadrao() {
  const n = S.noite, agora = Date.now();
  if (!n) return agora;
  if (agora >= n.civil.fim && agora <= (n.civil.inicio ?? n.nasceSol)) return agora;
  return n.escuro?.inicio ?? n.poeSol;
}

// ------------------------------------------------------------------ 4. a noite

const NIVEIS = { otima: 'ótima', boa: 'boa', regular: 'regular', ruim: 'ruim', 'sem-previsao': 'sem previsão' };

function fraseDaNoite(n) {
  if (!n) return 'Neste local o Sol não se põe nas próximas 24 h: não há noite para planejar.';
  if (!n.escuro) return 'Nesta noite o Sol não desce 6° abaixo do horizonte: o céu não escurece.';
  const tipo = { astronomico: 'Noite astronômica', nautico: 'Só há crepúsculo náutico (o céu não escurece por completo)', civil: 'Só há crepúsculo civil (céu claro a noite toda)' }[n.escuro.tipo];
  const lua = n.minutosSemLua >= n.minutosEscuros - 1 ? 'toda sem Lua' : n.minutosSemLua < 1 ? 'com a Lua no céu o tempo todo'
    : `sem Lua ${n.semLua.map((i) => `das ${hm(i.inicio)} às ${hm(i.fim)}`).join(' e ')} (${duracao(n.minutosSemLua)})`;
  return `${tipo} das ${hm(n.escuro.inicio)} às ${hm(n.escuro.fim)} (${duracao(n.minutosEscuros)}), ${lua}.`;
}

/** Faixa da noite: do pôr ao nascer do Sol, com os crepúsculos, a Lua acima do horizonte, as nuvens previstas e o agora. */
function faixaDaNoite(n) {
  const L = 600, t0 = n.poeSol - 20 * 60000, t1 = n.nasceSol + 20 * 60000;
  const x = (t) => (t - t0) / (t1 - t0) * L;
  const svg = no('svg', { viewBox: `0 0 ${L} 92`, class: 'obs-faixa', role: 'img', 'aria-label': fraseDaNoite(n) });
  const bloco = (a, b, y, h, cor) => { if (a !== null && b !== null && b > a) svg.append(no('rect', { x: x(a).toFixed(1), y, width: (x(b) - x(a)).toFixed(1), height: h, fill: cor })); };
  bloco(t0, t1, 0, 30, '#4a6fa5');
  bloco(n.poeSol, n.nasceSol, 0, 30, '#34507e');
  bloco(n.civil.fim, n.civil.inicio, 0, 30, '#1f3157');
  bloco(n.nautico.fim, n.nautico.inicio, 0, 30, '#111c36');
  bloco(n.astronomico.fim, n.astronomico.inicio, 0, 30, '#03050c');
  // Lua acima do horizonte
  svg.append(no('rect', { x: 0, y: 34, width: L, height: 8, fill: 'rgba(255,255,255,.05)' }));
  const comLua = complemento(n.lua.semLuaNaNoite, n.poeSol, n.nasceSol);
  for (const i of comLua) bloco(i.inicio, i.fim, 34, 8, `rgba(255,236,170,${(0.25 + 0.75 * n.lua.fracao).toFixed(2)})`);
  // nuvens por hora
  const nuvem = S.previsao('cloud_cover');
  let temNuvem = false;
  for (let t = Math.floor(t0 / 3600000) * 3600000; t < t1; t += 3600000) {
    const v = nuvem(t);
    if (!Number.isFinite(v)) continue;
    temNuvem = true;
    bloco(Math.max(t, t0), Math.min(t + 3600000, t1), 46, 8, `rgba(200,210,222,${(v / 100 * 0.9 + 0.04).toFixed(2)})`);
  }
  if (!temNuvem) svg.append(no('rect', { x: 0, y: 46, width: L, height: 8, fill: 'rgba(255,255,255,.05)' }));
  for (let t = Math.ceil(t0 / 3600000) * 3600000; t < t1; t += 3600000) {
    svg.append(no('line', { x1: x(t), x2: x(t), y1: 58, y2: 62, stroke: 'rgba(255,255,255,.4)' }));
    const h = new Date(t + S.off * 1000).getUTCHours();
    if (h % 2 === 0) svg.append(no('text', { x: x(t), y: 74, 'text-anchor': 'middle', class: 'obs-faixa-hora' }, `${String(h).padStart(2, '0')}h`));
  }
  const agora = Date.now();
  if (agora > t0 && agora < t1) svg.append(no('line', { x1: x(agora), x2: x(agora), y1: 0, y2: 58, stroke: '#ffd166', 'stroke-width': 1.5 }));
  svg.append(no('text', { x: 0, y: 89, class: 'obs-faixa-legenda' }, `Céu (claro → noite astronômica) · Lua acima do horizonte · Nuvens${temNuvem ? '' : ' (sem previsão)'}`));
  return svg;
}

/** Complemento de uma lista de intervalos dentro de [de, ate]. */
function complemento(intervalos, de, ate) {
  const out = [];
  let t = de;
  for (const i of intervalos) { if (i.inicio > t) out.push({ inicio: t, fim: i.inicio }); t = Math.max(t, i.fim); }
  if (t < ate) out.push({ inicio: t, fim: ate });
  return out;
}

/** Tabela hora a hora das condições previstas durante a noite (mediana dos modelos do painel). */
function tabelaCondicoes(n) {
  const ler = Object.fromEntries(['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'temperature_2m', 'dew_point_2m', 'wind_gusts_10m', 'relative_humidity_2m', 'visibility'].map((v) => [v, S.previsao(v)]));
  const linhas = [];
  for (let t = Math.ceil(n.poeSol / 3600000) * 3600000; t <= n.nasceSol; t += 3600000) {
    const c = O.condicoes({ nuvens: ler.cloud_cover(t), baixas: ler.cloud_cover_low(t), medias: ler.cloud_cover_mid(t), altas: ler.cloud_cover_high(t), temperatura: ler.temperature_2m(t),
      orvalho: ler.dew_point_2m(t), rajada: ler.wind_gusts_10m(t), umidade: ler.relative_humidity_2m(t), visibilidade: ler.visibility(t) });
    if (c.nuvens === null && c.rajada === null && c.temperatura === null) continue;
    const pc = (v) => (v === null ? '–' : `${num(v)}%`);
    linhas.push(el('tr', { class: c.nuvens !== null && c.nuvens > 75 ? 'ruim' : c.nuvens !== null && c.nuvens <= 20 ? 'bom' : null },
      el('th', { text: hm(t) }), el('td', { text: pc(c.nuvens) }), el('td', { text: `${pc(c.baixas)} · ${pc(c.medias)} · ${pc(c.altas)}` }),
      el('td', { class: c.orvalho === 'provável' ? 'obs-alerta' : null, text: c.folgaOrvalho === null ? '–' : `${c.orvalho} (${num(c.folgaOrvalho, 1)} °C)` }),
      el('td', { class: c.vento === 'forte' ? 'obs-alerta' : null, text: c.rajada === null ? '–' : `${num(c.rajada)} km/h` }),
      el('td', { text: c.visibilidadeKm === null ? '–' : `${num(Math.min(c.visibilidadeKm, 99))} km` })));
  }
  if (!linhas.length) return el('p', { class: 'obs-nota', text: 'A previsão do tempo ainda não alcança esta noite.' });
  return el('div', { class: 'obs-rolagem' }, el('table', { class: 'obs-grade' },
    el('thead', {}, el('tr', {}, ...['Hora', 'Nuvens', 'Baixas · médias · altas', 'Orvalho (folga)', 'Rajada', 'Visibilidade'].map((t) => el('th', { text: t })))),
    el('tbody', {}, ...linhas)));
}

function desenharNoite() {
  const n = S.noite, D = S.dom;
  if (!n) { D.noite.replaceChildren(el('p', { class: 'obs-frase', text: fraseDaNoite(n) })); return; }
  const f = C.faseLua(n.meio);
  const luaTexto = `Lua ${f.nome}, ${num(n.lua.fracao * 100)}% iluminada${n.lua.nasce ? `; nasce às ${hm(n.lua.nasce)}` : ''}${n.lua.poe ? `; se põe às ${hm(n.lua.poe)}` : ''}${!n.lua.nasce && !n.lua.poe ? (n.lua.acimaNoPorDoSol ? '; fica no céu a noite toda' : '; fica abaixo do horizonte a noite toda') : ''}.`;
  const par = (a, b) => (a === null ? 'não acontece nesta noite' : `${hm(a)} · ${hm(b)}`);
  const eventos = tabela(
    linha('Pôr e nascer do Sol', `${hm(n.poeSol)} · ${hm(n.nasceSol)}`),
    linha('Crepúsculo civil (Sol a −6°): fim · início', par(n.civil.fim, n.civil.inicio)),
    linha('Crepúsculo náutico (−12°): fim · início', par(n.nautico.fim, n.nautico.inicio)),
    linha('Crepúsculo astronômico (−18°): fim · início', par(n.astronomico.fim, n.astronomico.inicio)),
    linha('Céu escuro sem Lua', n.minutosSemLua < 1 ? 'nenhum nesta noite' : `${n.semLua.map((i) => `${hm(i.inicio)} às ${hm(i.fim)}`).join(' e ')} (${duracao(n.minutosSemLua)})`));
  if (!S.proximas) S.proximas = O.proximasNoites(S.obs, Date.now(), 10, S.previsao('cloud_cover'));
  const proximas = el('div', { class: 'obs-noites', role: 'list' }, ...S.proximas.map((p) => {
    const t = p.noite.poeSol;
    const atual = Math.abs(p.noite.poeSol - n.poeSol) < 3600000;
    return el('button', { type: 'button', role: 'listitem', class: `obs-noite-item nivel-${p.nivel}${atual ? ' atual' : ''}`, onclick: () => { S.refMs = p.noite.poeSol - 6 * 3600000 > Date.now() ? p.noite.poeSol - 6 * 3600000 : Date.now(); S.tCarta = null; recalcular(); } },
      el('b', { text: `${fmt.diaSemana(t, S.off)} ${fmt.dataCurta(t, S.off)}` }),
      el('span', { text: `${duracao(p.noite.minutosSemLua)} sem Lua · Lua ${num(p.noite.lua.fracao * 100)}%${p.nuvens === null ? '' : ` · nuvens ${num(p.nuvens)}%`}` }),
      el('i', { text: NIVEIS[p.nivel] }));
  }));
  D.noite.replaceChildren(
    el('p', { class: 'obs-frase', text: fraseDaNoite(n) }), el('p', { class: 'obs-sub', text: luaTexto }),
    faixaDaNoite(n), eventos,
    el('h3', { class: 'obs-h', text: 'Tempo previsto durante a noite' }), tabelaCondicoes(n),
    el('h3', { class: 'obs-h', text: 'Próximas noites' }), proximas,
    el('p', { class: 'obs-nota', text: 'Ótima: céu aberto com 3 h ou mais de céu escuro sem Lua. Boa: 1 h ou mais (ou Lua com menos de 25%). Ruim: nuvens acima de 75%.' }),
    blocoPolar(),
    el('p', { class: 'obs-nota', text: `Sol e Lua: Astronomy Engine 2.1.19, para ${S.local.nome} (${num(Math.abs(S.local.lat), 2)}°${S.local.lat < 0 ? 'S' : 'N'}, ${num(Math.abs(S.local.lon), 2)}°${S.local.lon < 0 ? 'O' : 'L'}). Os crepúsculos usam a altura geométrica do centro do Sol. Tempo: mediana dos modelos do painel (Open-Meteo), a mesma da aba Hoje. Orvalho pela folga entre a temperatura e o ponto de orvalho (até 2 °C, provável). Turbulência do ar (seeing) não é prevista aqui.` }));
}

/** Alinhamento polar: onde fica o polo celeste e como achar o sul verdadeiro sem bússola. */
function blocoPolar() {
  const p = O.poloCeleste(S.obs, Date.now());
  const itens = [
    linha(`Polo celeste ${p.sul ? 'sul' : 'norte'}`, `${num(p.altura, 1)}° de altura, no ${p.sul ? 'sul' : 'norte'} verdadeiro (azimute ${p.azimute}°)`),
    linha('Linha norte–sul verdadeira', `às ${hm(p.meioDiaSolar.ms)} (meio-dia solar) a sombra de uma haste a prumo aponta o ${p.meioDiaSolar.azimute > 90 && p.meioDiaSolar.azimute < 270 ? 'norte' : 'sul'} exato`),
  ];
  const corpo = el('div', {}, tabela(...itens));
  if (p.sul) {
    corpo.append(el('p', { class: 'obs-nota', text: 'No hemisfério sul não há estrela brilhante no polo. A referência é Sigma Octantis (magnitude 5,4), a 1° do polo, no trapézio do Oitante. A bússola aponta o norte magnético, que no Sul do Brasil fica vários graus a oeste do verdadeiro: prefira a sombra do meio-dia solar.' }),
      el('button', { type: 'button', class: 'obs-botao', text: 'Carta do polo sul celeste', onclick: () => carregarCatalogos().then((cat) => { if (cat.sigmaOct) abrirAlvo({ chave: 'polo', nome: 'Polo sul celeste', tipo: 'Ponto de alinhamento polar (a carta mostra Sigma Octantis)', ra: cat.sigmaOct.ra, dec: cat.sigmaOct.dec, mag: cat.sigmaOct.mag }); }) }));
  }
  return el('details', { class: 'obs-detalhes' }, el('summary', { text: 'Alinhamento polar' }), corpo);
}

// ------------------------------------------------------------------ 5. alvos

const GRUPOS_UI = [['tudo', 'Tudo'], ['sistema', 'Sistema solar'], ['galaxias', 'Galáxias'], ['nebulosas', 'Nebulosas'], ['aglomerados', 'Aglomerados']];

function resumoEquipamento() {
  const e = S.equip;
  const inst = e.instrumento === 'olho' ? 'Olho nu' : `${INSTRUMENTOS[e.instrumento]} de ${num(e.abertura)} mm`;
  return `${inst} · céu classe ${e.bortle} (${O.OBS.bortle[e.bortle].nome})`;
}

function campoFoto() { return O.optica(S.equip).campo; }

function desenharAlvos() {
  const D = S.dom, n = S.noite;
  const modo = el('select', { class: 'obs-select', 'aria-label': 'Modo', onchange: () => { S.modo = modo.value; prefs.gravar('obs:modo', S.modo); desenharAlvos(); if (S.alvo) abrirAlvo(S.alvo, false); } },
    el('option', { value: 'visual', selected: S.modo === 'visual' }, 'Observação visual'), el('option', { value: 'foto', selected: S.modo === 'foto' }, 'Astrofotografia'));
  const grupo = el('select', { class: 'obs-select', 'aria-label': 'Tipo de alvo', onchange: () => { S.grupo = grupo.value; desenharAlvos(); } },
    ...GRUPOS_UI.map(([k, nome]) => el('option', { value: k, selected: S.grupo === k }, nome)));
  const busca = el('input', { type: 'search', class: 'obs-busca', placeholder: 'Buscar: M 42, NGC 253, Órion…', value: S.busca, 'aria-label': 'Buscar um alvo pelo nome ou número de catálogo',
    oninput: () => { S.busca = busca.value; preencher(); } });
  const lista = el('div', { class: 'obs-lista', role: 'list' });
  const equip = el('button', { type: 'button', class: 'obs-equip-linha', text: resumoEquipamento(), onclick: abrirEquipamento });
  const regra = el('button', { type: 'button', class: 'obs-link', text: 'Como a lista é ordenada', onclick: explicarNota });
  D.alvos.replaceChildren(el('div', { class: 'obs-filtros' }, modo, grupo), busca, equip, lista, regra);

  const preencher = async () => {
    if (!n) { lista.replaceChildren(el('p', { class: 'obs-nota', text: 'Sem noite para planejar neste local.' })); return; }
    const itens = [];
    const termo = normalizar(S.busca);
    if (termo.length >= 2) {
      let cat;
      try { cat = await carregarCatalogos(); } catch { lista.replaceChildren(el('p', { class: 'obs-nota', text: 'Não foi possível carregar o catálogo agora.' })); return; }
      if (normalizar(busca.value) !== termo) return;
      for (const corpo of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) if (normalizar(C.CORPOS[corpo].nome).includes(termo)) itens.push(itemCorpo(corpo));
      const achados = cat.objetos.filter((ob) => normalizar(`${ob.id} ${ob.designacao || ''} ${ob.nome || ''} ${ob.apelidos || ''} ${/^M\d/.test(ob.id) ? `m${ob.id.slice(1)} messier${ob.id.slice(1)}` : ''}`).includes(termo))
        .sort((a, b) => (/^M\d/.test(b.id) || b.nome ? 1 : 0) - (/^M\d/.test(a.id) || a.nome ? 1 : 0) || (a.mag ?? 99) - (b.mag ?? 99)).slice(0, 40);
      for (const ob of achados) itens.push(itemObjeto(ob, null));
      for (const s of cat.nomeadas) if (normalizar(s.nome).includes(termo)) itens.push(itemSimples(alvoEstrela(s.nome, s), `Estrela · magnitude ${num(s.mag, 1)}`));
      lista.replaceChildren(...(itens.length ? itens : [el('p', { class: 'obs-nota', text: 'Nada encontrado com esse nome.' })]));
      return;
    }
    if (S.grupo === 'tudo' || S.grupo === 'sistema') {
      const ss = O.sistemaSolarDaNoite(S.obs, n);
      for (const c of ss) itens.push(itemCorpo(c.corpo, c));
      if (S.grupo === 'sistema' && !ss.length) itens.push(el('p', { class: 'obs-nota', text: 'Nenhum planeta nem a Lua ficam bem posicionados nesta noite.' }));
    }
    if (S.grupo !== 'sistema') {
      if (!n.escuro) itens.push(el('p', { class: 'obs-nota', text: 'O céu não escurece nesta noite: sem janela para céu profundo.' }));
      else {
        let cat = null;
        try { cat = await carregarCatalogos(); } catch { itens.push(el('p', { class: 'obs-nota', text: 'Não foi possível carregar o catálogo de céu profundo agora.' })); }
        if (cat) {
          const e = S.equip;
          const alvos = O.alvosDaNoite(cat.objetos, S.obs, n, { abertura: e.abertura, bortle: e.bortle, modo: S.modo, campo: S.modo === 'foto' ? campoFoto() : null, grupo: S.grupo === 'tudo' ? null : S.grupo, maximo: 50 });
          S.melhores = alvos;
          if (!alvos.length) itens.push(el('p', { class: 'obs-nota', text: `Nenhum objeto deste tipo fica ao alcance ${COM_INSTRUMENTO[e.instrumento]} nesta noite, acima de ${O.OBS.alturaMinAlvo}° com o céu escuro.` }));
          for (const a of alvos) itens.push(itemObjeto(a.ob, a));
        }
      }
    }
    lista.replaceChildren(...itens);
  };
  preencher();
}

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '');

function itemSimples(alvo, sub, nota = null) {
  return el('button', { type: 'button', role: 'listitem', class: `obs-alvo${S.alvo?.chave === alvo.chave ? ' atual' : ''}`, onclick: () => abrirAlvo(alvo) },
    el('span', { class: 'obs-alvo-nome' }, el('b', { text: alvo.nome }), el('small', { text: alvo.tipo })),
    el('span', { class: 'obs-alvo-dados', text: sub }),
    nota === null ? null : el('span', { class: 'obs-alvo-nota', title: `Nota ${Math.round(nota)} de 100`, style: { '--nota': `${Math.round(nota)}%` } }));
}

function itemCorpo(corpo, c = null) {
  const alvo = alvoDoCorpo(corpo);
  if (!c) return itemSimples(alvo, 'toque para ver a posição e a janela');
  const extra = corpo === 'Moon' ? `${num(c.fracao * 100)}% iluminada` : `mag ${num(c.mag, 1)} · ${num(c.diametroSeg, 1)}″`;
  return itemSimples(alvo, `${hm(c.janela.inicio)}–${hm(c.janela.fim)} · mais alto ${hm(c.janela.melhor.ms)} a ${num(c.janela.melhor.altura)}° · ${extra}`);
}

function itemObjeto(ob, a) {
  const alvo = alvoDoObjeto(ob);
  const d = O.dimensoes(ob);
  const fixos = [Number.isFinite(ob.mag) ? `mag ${num(ob.mag, 1)}` : null, d ? `${num(d.maior, d.maior < 10 ? 1 : 0)}′` : null].filter(Boolean).join(' · ');
  if (!a) return itemSimples(alvo, fixos || 'toque para ver a posição e a janela');
  return itemSimples(alvo, `melhor ${hm(a.janela.melhor.ms)} a ${num(a.janela.melhor.altura)}° · ${duracao(a.janela.minutos)} · ${fixos}`, a.nota);
}

function explicarNota() {
  const N = O.OBS.nota;
  mostrarInfo('Como a lista é ordenada',
    el('p', { text: `Cada objeto de céu profundo recebe uma nota de 0 a 100 para a noite escolhida, o seu equipamento e o seu céu. A nota é o produto de fatores entre 0 e 1:` }),
    el('ul', { class: 'ceu-lista' },
      el('li', { text: `Altura: seno da altura no melhor instante dentro do céu escuro. Só entram objetos que passam de ${O.OBS.alturaMinAlvo}° (massa de ar até 2) por pelo menos ${N.minutosMin} min.` }),
      el('li', { text: `Tempo: minutos acima dessa altura; ${N.minutosCheios} min ou mais valem nota cheia.` }),
      el('li', { text: `Alcance (visual): magnitude limite = limite a olho nu da classe de Bortle + 5 × log10(abertura ÷ ${O.OBS.pupila} mm). Objeto mais fraco que o limite não entra; ${N.folgaMag} magnitudes de folga valem nota cheia, e os mais brilhantes vêm primeiro.` }),
      el('li', { text: `Contraste (visual, galáxias e nebulosas): brilho superficial médio contra o fundo do céu da classe de Bortle. Até ${num(N.contrasteFolga, 1)} mag/arcsec² mais fraco que o fundo não há perda.` }),
      el('li', { text: `Lua: fração iluminada × parte da janela com a Lua acima do horizonte (perda de até ${num(N.luaExtenso * 100)}% em galáxias e nebulosas e ${num(N.luaCompacto * 100)}% em aglomerados), mais uma perda se a Lua estiver a menos de ${N.luaPertoGraus}°.` }),
      el('li', { text: `Enquadramento (astrofoto): o alvo deve ocupar entre ${num(N.enquadramentoMin * 100)}% e ${num(N.enquadramentoMax * 100)}% do lado menor do quadro.` }),
      el('li', { text: `Fama: objetos de Messier e com nome próprio vêm antes dos demais.` })),
    el('p', { class: 'nota', text: 'A nota é uma regra de ordenação, não uma medida: serve para escolher por onde começar. As magnitudes limite e o brilho do céu por classe de Bortle são valores típicos; a classe do seu céu é escolhida em Equipamento. Catálogo: Messier, objetos austrais famosos e OpenNGC.' }));
}

// ------------------------------------------------------------------ 6. palco: carta do céu inteiro

function desenharPalco() {
  if (!S.dlg?.open) return;
  if (S.alvo) { desenharCartaDeBusca(); return; }
  const D = S.dom, n = S.noite;
  if (!n) { D.palco.replaceChildren(el('p', { class: 'obs-nota', text: 'Sem noite para mostrar neste local.' })); return; }
  if (S.tCarta === null) S.tCarta = instantePadrao();
  if (!D.cartaCeu) {
    D.cartaCeu = el('canvas', { class: 'obs-carta', 'aria-label': 'Carta do céu inteiro: norte em cima, leste à esquerda, zênite no centro' });
    D.cartaCeu.addEventListener('click', (e) => {
      const r = D.cartaCeu.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      let melhor = null;
      for (const m of D.cartaCeu.marcas || []) { const d = Math.hypot(m.x - px, m.y - py); if (d < 26 && (!melhor || d < melhor.d)) melhor = { ...m, d }; }
      if (melhor) abrirAlvo(melhor.alvo);
    });
    D.horaCarta = el('output', { class: 'obs-hora' });
    D.faixaCarta = el('input', { type: 'range', class: 'obs-tempo', 'aria-label': 'Horário da carta', step: '60000', oninput: () => { S.tCarta = Number(D.faixaCarta.value); atualizarCartaCeu(); } });
    D.agoraCarta = el('button', { type: 'button', class: 'obs-botao', text: 'Agora', onclick: () => { S.tCarta = instantePadrao(); atualizarCartaCeu(); } });
    D.cartaBloco = el('div', { class: 'obs-carta-bloco' }, D.cartaCeu, el('div', { class: 'obs-tempo-linha' }, D.horaCarta, D.faixaCarta, D.agoraCarta),
      el('p', { class: 'obs-nota', text: 'Céu inteiro como visto deitado, com a cabeça para o norte: zênite no centro, horizonte na borda, leste à esquerda. Os círculos marcam os melhores alvos da noite; toque num deles para apontar.' }));
  }
  if (D.palco.firstChild !== D.cartaBloco) D.palco.replaceChildren(D.cartaBloco);
  D.faixaCarta.min = String(n.poeSol); D.faixaCarta.max = String(n.nasceSol);
  atualizarCartaCeu();
}

function atualizarCartaCeu() {
  const D = S.dom;
  D.faixaCarta.value = String(S.tCarta);
  D.horaCarta.textContent = hm(S.tCarta);
  if (!S.cat) return;
  S.cat.then((cat) => { if (!S.alvo && S.dlg.open) desenharCarta(D.cartaCeu, cat, { modo: 'ceu', t: S.tCarta }); }).catch(() => {});
}

// ------------------------------------------------------------------ 7. desenho das cartas (canvas)

/**
 * Desenha uma carta do céu no canvas.
 * - modo 'ceu': céu inteiro, projeção zenital equidistante (zênite no centro, norte em cima, leste à esquerda);
 * - modo 'busca': recorte estereográfico centrado no alvo, com o zênite para cima (como se vê olhando para lá),
 *   círculos de mira de 0,5°, 2° e 4° (padrão Telrad) e, na astrofoto, o retângulo do quadro da câmera.
 * As estrelas vão de J2000 ao horizonte por uma única matriz (precessão, nutação e rotação da Terra), sem refração.
 * @param {HTMLCanvasElement} canvas
 * @param {object} cat catálogos de carregarCatalogos
 * @param {{modo:'ceu'|'busca', t:number, centro?:{altura:number, azimute:number}, campo?:number, alvo?:object, quadro?:object}} cfg
 */
function desenharCarta(canvas, cat, cfg) {
  const lado = Math.max(240, Math.min(canvas.parentElement.clientWidth, cfg.modo === 'ceu' ? (window.innerHeight - 250) : (window.innerWidth >= 1100 ? 720 : 560)));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.style.width = `${lado}px`; canvas.style.height = `${lado}px`;
  canvas.width = Math.round(lado * dpr); canvas.height = Math.round(lado * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = lado / 2, cy = lado / 2, R = lado / 2 - (cfg.modo === 'ceu' ? 16 : 2);
  const m = O.rotacaoParaHorizonte(S.obs, cfg.t);
  const ceu = cfg.modo === 'ceu';
  const c0 = cfg.centro, campo = cfg.campo || 180;
  const escala = ceu ? 0 : R / (2 * Math.tan(campo / 4 * RAD));
  /** Projeção de (altura, azimute) → ponto do canvas, ou null fora da carta. */
  const projetar = (alt, az) => {
    if (ceu) {
      if (alt < 0) return null;
      const r = (90 - alt) / 90 * R;
      return { x: cx - r * Math.sin(az * RAD), y: cy - r * Math.cos(az * RAD) };
    }
    const d = (az - c0.azimute) * RAD, a = alt * RAD, a0 = c0.altura * RAD;
    const cosc = Math.sin(a0) * Math.sin(a) + Math.cos(a0) * Math.cos(a) * Math.cos(d);
    if (cosc < -0.2) return null;
    const k = 2 / (1 + cosc);
    const x = cx + escala * k * Math.cos(a) * Math.sin(d), y = cy - escala * k * (Math.cos(a0) * Math.sin(a) - Math.sin(a0) * Math.cos(a) * Math.cos(d));
    return Math.hypot(x - cx, y - cy) > R * 1.8 ? null : { x, y };
  };
  const deJ2000 = (ra, dec) => { const h = O.horizontalDe(ra, dec, m); return projetar(h.altura, h.azimute); };

  // fundo: a cor do céu pela altura do Sol (noite fechada = quase preto)
  const sol = C.alturaSol(S.obs, cfg.t);
  g.fillStyle = '#05070c'; g.fillRect(0, 0, lado, lado);
  g.save();
  g.beginPath(); if (ceu) g.arc(cx, cy, R, 0, 2 * Math.PI); else g.rect(0, 0, lado, lado); g.clip();
  g.fillStyle = sol > -6 ? '#1c2d52' : sol > -12 ? '#111c38' : sol > -18 ? '#0a1124' : '#04060d';
  g.fillRect(0, 0, lado, lado);

  // chão na carta de busca
  if (!ceu) {
    g.beginPath();
    let aberto = false;
    for (let az = c0.azimute - 120; az <= c0.azimute + 120; az += 2) { const p = projetar(0, az); if (!p) continue; if (aberto) g.lineTo(p.x, p.y); else { g.moveTo(p.x, p.y); aberto = true; } }
    if (aberto) { g.lineTo(lado * 2, lado * 2); g.lineTo(-lado, lado * 2); g.closePath(); g.fillStyle = '#15171b'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.stroke(); }
  }

  // linhas das constelações
  g.strokeStyle = 'rgba(120,150,200,.38)'; g.lineWidth = 1;
  g.beginPath();
  for (const l of cat.linhas) {
    let ant = null;
    for (const [ra, dec] of l) {
      const p = deJ2000(ra, dec);
      if (p && ant && Math.hypot(p.x - ant.x, p.y - ant.y) < R) { g.moveTo(ant.x, ant.y); g.lineTo(p.x, p.y); }
      ant = p;
    }
  }
  g.stroke();

  // estrelas: limite de magnitude e tamanho pelo campo da carta
  const limite = ceu ? (lado < 500 ? 5.0 : 5.6) : campo > 40 ? 5.8 : 6.5;
  const base = ceu ? (lado < 500 ? 0.62 : 0.8) : campo > 40 ? 0.8 : 1.05;
  g.fillStyle = '#eef2ff';
  for (let i = 0; i < cat.n; i++) {
    if (cat.mag[i] > limite) continue;
    const p = deJ2000(cat.ra[i], cat.dec[i]);
    if (!p) continue;
    const r = Math.max(0.5, base * (limite - cat.mag[i]) * 0.62 + 0.3);
    g.globalAlpha = Math.min(1, 0.45 + (limite - cat.mag[i]) * 0.18);
    g.beginPath(); g.arc(p.x, p.y, r, 0, 2 * Math.PI); g.fill();
  }
  g.globalAlpha = 1;

  // rótulos: escritos por ordem de importância; um rótulo que cairia em cima de outro já escrito é omitido
  const ocupados = [];
  const texto = (t, x, y, cor, tam = 11, peso = 500, alinhar = 'left', obrigatorio = false) => {
    g.font = `${peso} ${tam}px Archivo, system-ui, sans-serif`;
    const w = g.measureText(t).width, x0 = alinhar === 'center' ? x - w / 2 : alinhar === 'right' ? x - w : x;
    const caixa = [x0 - 2, y - tam, x0 + w + 2, y + 3];
    if (!obrigatorio && ocupados.some((o) => caixa[0] < o[2] && caixa[2] > o[0] && caixa[1] < o[3] && caixa[3] > o[1])) return;
    ocupados.push(caixa);
    g.textAlign = alinhar; g.fillStyle = 'rgba(4,6,12,.75)'; g.fillText(t, x + 1, y + 1); g.fillStyle = cor; g.fillText(t, x, y);
  };
  const rotulos = []; // [prioridade, função que escreve]

  // nomes das constelações e das estrelas mais brilhantes
  if (ceu || campo > 25) for (const c of cat.nomes) { const p = deJ2000(c.ra, c.dec); if (p && (ceu ? Math.hypot(p.x - cx, p.y - cy) < R - 8 : Math.abs(p.x - cx) < R && Math.abs(p.y - cy) < R)) rotulos.push([4, () => texto(c.nome.toUpperCase(), p.x, p.y, 'rgba(140,165,210,.6)', ceu && lado < 500 ? 8 : 9.5, 600, 'center')]); }
  for (const s of cat.nomeadas) { if (ceu && s.mag > (lado < 500 ? 1.0 : 1.7)) continue; const p = deJ2000(s.ra, s.dec); if (p && (ceu ? Math.hypot(p.x - cx, p.y - cy) < R - 4 : Math.abs(p.x - cx) < R && Math.abs(p.y - cy) < R)) rotulos.push([3 + s.mag / 10, () => texto(s.nome, p.x + 6, p.y + 3, 'rgba(215,225,245,.8)', 10)]); }

  const marcas = [];
  // objetos de céu profundo: no céu inteiro, os melhores da noite; na carta de busca, os do campo
  const simbolo = (p, ob, forte) => {
    const galaxia = O.GRUPOS.galaxias.includes(ob.tipo), nebulosa = O.GRUPOS.nebulosas.includes(ob.tipo);
    g.strokeStyle = forte ? '#ff9db0' : 'rgba(255,157,176,.75)'; g.lineWidth = 1.2;
    g.beginPath();
    if (galaxia) g.ellipse(p.x, p.y, 6, 3.2, -0.5, 0, 2 * Math.PI); else if (nebulosa) g.rect(p.x - 4.5, p.y - 4.5, 9, 9); else g.arc(p.x, p.y, 4.5, 0, 2 * Math.PI);
    g.stroke();
  };
  if (ceu) {
    for (const a of (S.melhores || []).slice(0, lado < 500 ? 10 : 18)) {
      const p = deJ2000(a.ob.ra, a.ob.dec); if (!p) continue;
      simbolo(p, a.ob, true); rotulos.push([2, () => texto(tituloObjeto(a.ob), p.x + 8, p.y + 3.5, '#ffc4d2', 10, 600)]);
      marcas.push({ x: p.x, y: p.y, alvo: alvoDoObjeto(a.ob) });
    }
  } else {
    const magMax = campo > 40 ? 7 : campo > 12 ? 9.5 : 12;
    let n = 0;
    for (const ob of cat.objetos) {
      if (ob.id === cfg.alvo?.chave || !(ob.mag <= magMax || (ob.nome && campo <= 40))) continue;
      const p = deJ2000(ob.ra, ob.dec); if (!p || Math.abs(p.x - cx) > R || Math.abs(p.y - cy) > R) continue;
      simbolo(p, ob, false); if (n++ < 40) rotulos.push([2 + (ob.mag ?? 20) / 100, () => texto(tituloObjeto(ob), p.x + 8, p.y + 3.5, 'rgba(255,196,210,.8)', 9.5)]);
    }
  }

  // Lua e planetas
  for (const corpo of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
    const pos = C.posicaoNoCeu(corpo, S.obs, cfg.t);
    const p = projetar(pos.altura, pos.azimute); if (!p) continue;
    if (!ceu && (Math.abs(p.x - cx) > R || Math.abs(p.y - cy) > R)) continue;
    if (ceu && (corpo === 'Uranus' || corpo === 'Neptune')) continue;
    const lua = corpo === 'Moon';
    g.fillStyle = lua ? '#fff3c4' : '#ffd166';
    g.beginPath(); g.arc(p.x, p.y, lua ? 6 : 3.4, 0, 2 * Math.PI); g.fill();
    rotulos.push([1, () => texto(C.CORPOS[corpo].nome, p.x + (lua ? 9 : 7), p.y + 4, '#ffe1a0', 11, 700, 'left', true)]);
    marcas.push({ x: p.x, y: p.y, alvo: alvoDoCorpo(corpo) });
  }
  for (const [, escrever] of rotulos.sort((a, b) => a[0] - b[0])) escrever();
  g.restore();

  if (ceu) {
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.1)'; for (const alt of [30, 60]) { g.beginPath(); g.arc(cx, cy, (90 - alt) / 90 * R, 0, 2 * Math.PI); g.stroke(); }
    for (const [t, az] of [['N', 0], ['L', 90], ['S', 180], ['O', 270]]) texto(t, cx - (R + 7) * Math.sin(az * RAD), cy - (R + 7) * Math.cos(az * RAD) + 4, '#fff', 12, 800, 'center', true);
  } else {
    // mira (padrão Telrad) e quadro da câmera, centrados no alvo
    const pxPorGrau = escala * RAD;
    g.strokeStyle = 'rgba(255,209,102,.85)'; g.lineWidth = 1.2;
    for (const d of [0.5, 2, 4]) { const r = d / 2 * pxPorGrau; if (r > 5 && r < R) { g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI); g.stroke(); } }
    if (0.25 * pxPorGrau <= 5) { g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx - 3, cy); g.moveTo(cx + 3, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy - 3); g.moveTo(cx, cy + 3); g.lineTo(cx, cy + 9); g.stroke(); }
    if (cfg.quadro) {
      const w = cfg.quadro.largura * pxPorGrau, h = cfg.quadro.altura * pxPorGrau;
      if (w > 8 && w < R * 4) {
        g.save(); g.translate(cx, cy); g.rotate(-(cfg.quadro.rotacao || 0) * RAD);
        g.strokeStyle = 'rgba(140,220,255,.9)'; g.setLineDash([5, 4]); g.strokeRect(-w / 2, -h / 2, w, h); g.restore();
      }
    }
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, lado - 1, lado - 1);
    texto(`campo de ${num(campo)}° · zênite para cima`, 8, lado - 8, 'rgba(255,255,255,.6)', 10.5, 500, 'left', true);
  }
  canvas.marcas = marcas;
}

// ------------------------------------------------------------------ 8. palco: ficha de um alvo

/** Abre a ficha de um alvo no palco (e leva o celular para a aba do palco). */
function abrirAlvo(alvo, trocarAba = true) {
  S.alvo = alvo;
  const D = S.dom, n = S.noite;
  for (const b of S.dom.abas.children) if (b.dataset.aba === 'palco') b.textContent = 'Alvo';
  for (const i of D.alvos.querySelectorAll('.obs-alvo.atual')) i.classList.remove('atual');
  const voltar = el('button', { type: 'button', class: 'obs-voltar', text: '‹ Carta do céu', onclick: fecharAlvo });
  const cab = el('div', { class: 'obs-alvo-topo' }, voltar, el('div', {}, el('h3', { class: 'obs-alvo-titulo', text: alvo.nome }), el('p', { class: 'obs-sub', text: alvo.tipo })));
  if (!n) { D.palco.replaceChildren(cab, el('p', { class: 'obs-nota', text: 'Sem noite para planejar neste local.' })); if (trocarAba) irParaAba('palco'); return; }
  const plano = O.planoDoAlvo(coord(alvo), S.obs, n, { bortle: S.equip.bortle });
  S.plano = plano;
  const agora = Date.now();
  const naNoite = agora >= n.poeSol && agora <= n.nasceSol;
  S.tAlvo = plano?.melhor ? (naNoite && plano.janela && agora >= plano.janela.inicio && agora <= plano.janela.fim ? agora : plano.melhor.ms) : instantePadrao();

  D.agora = el('div', { class: 'obs-agora', 'aria-live': 'off' });
  D.curva = el('div', { class: 'obs-curva' });
  D.horaAlvo = el('output', { class: 'obs-hora' });
  D.faixaAlvo = el('input', { type: 'range', class: 'obs-tempo', min: String(n.poeSol), max: String(n.nasceSol), step: '60000', value: String(S.tAlvo), 'aria-label': 'Horário da carta de busca e dos números abaixo',
    oninput: () => { S.tAlvo = Number(D.faixaAlvo.value); atualizarInstanteDoAlvo(); } });
  D.cartaBusca = el('canvas', { class: 'obs-carta busca', 'aria-label': `Carta de busca de ${alvo.nome}` });
  D.campos = el('div', { class: 'obs-campos', role: 'radiogroup', 'aria-label': 'Campo da carta de busca' }, ...[60, 20, 6, 2].map((c) =>
    el('button', { type: 'button', role: 'radio', 'aria-checked': String(S.campoBusca === c), text: `${c}°`, onclick: () => { S.campoBusca = c; for (const b of D.campos.children) b.setAttribute('aria-checked', String(b.textContent === `${c}°`)); desenharCartaDeBusca(); } })));
  D.instante = el('div', { class: 'obs-instante' });
  D.extra = el('div', {});
  // duas colunas em telas muito largas (.obs-ficha): à esquerda o que identifica e aponta, à direita o planejamento
  D.palco.replaceChildren(cab, el('div', { class: 'obs-ficha' },
    el('div', {}, lugarDaFoto(alvo.ob?.id, alvo.nome),
      el('h4', { class: 'obs-h', text: 'Para onde apontar agora' }), D.agora,
      blocoBussola({ nome: alvo.nome, local: { lat: S.obs.latitude, lon: S.obs.longitude }, alvo: () => { const a = O.apontamento(coord(alvo), S.obs, Date.now()); return { azimute: a.azimute, altura: a.altura }; } }),
      el('h4', { class: 'obs-h', text: 'Carta de busca' }), el('div', { class: 'obs-tempo-linha' }, D.horaAlvo, D.faixaAlvo, D.campos), D.cartaBusca, D.instante),
    el('div', {}, el('h4', { class: 'obs-h', text: 'Altura ao longo da noite' }), D.curva, blocoPlano(alvo, plano),
      blocoVariasNoites(alvo), D.extra, blocoCatalogo(alvo))),
    el('p', { class: 'obs-nota', text: 'Posições: Astronomy Engine 2.1.19, com precessão, nutação, aberração e refração padrão (1010 hPa, 10 °C). Coordenadas da data para círculos graduados; J2000 para montagens GoTo e programas de carta. Clarão da Lua: Krisciunas e Schaefer (1991), com extinção de 0,25 mag por massa de ar. Tempo de pose: deriva sideral exata, regra 500 e regra NPF simplificada.' }));
  D.palco.scrollTop = 0;
  atualizarAgora();
  atualizarInstanteDoAlvo();
  if (trocarAba) irParaAba('palco');
}

function fecharAlvo() {
  const eraCelular = getComputedStyle(S.dom.abas).display !== 'none';
  S.alvo = null; S.plano = null;
  for (const b of S.dom.abas.children) if (b.dataset.aba === 'palco') b.textContent = 'Carta';
  for (const i of S.dom.alvos.querySelectorAll('.obs-alvo.atual')) i.classList.remove('atual');
  desenharPalco();
  if (eraCelular) irParaAba('alvos');
}

/** Bloco "agora", atualizado a cada segundo: as coordenadas para apontar neste instante. */
function atualizarAgora() {
  const D = S.dom;
  if (!S.alvo || !D.agora?.isConnected) return;
  const t = Date.now(), a = O.apontamento(coord(S.alvo), S.obs, t);
  const acima = a.altura > 0;
  D.agora.replaceChildren(
    el('div', { class: `obs-agora-grande${acima ? '' : ' abaixo'}` },
      el('span', {}, el('small', { text: 'Altura' }), el('b', { text: `${num(a.altura, 1)}°` })),
      el('span', {}, el('small', { text: 'Azimute' }), el('b', { text: `${num(a.azimute, 1)}°` }), el('i', { text: C.rumo(a.azimute) }))),
    acima ? null : el('p', { class: 'obs-sub', text: 'Abaixo do horizonte neste momento.' }),
    tabela(
      linha('Ascensão reta · declinação (data)', `${O.formatoAR(a.raData)} · ${O.formatoGraus(a.decData)}`),
      linha('Ascensão reta · declinação (J2000)', el('span', {}, `${O.formatoAR(a.raJ2000)} · ${O.formatoGraus(a.decJ2000)} `, botaoCopiar(`${O.formatoAR(a.raJ2000)} ${O.formatoGraus(a.decJ2000)}`))),
      linha('Ângulo horário', O.formatoAnguloHorario(a.anguloHorario)),
      linha('Tempo sideral local', O.formatoAR(a.tsl * 15).replace(/\s/g, ' ')),
      linha('Massa de ar', a.massaDeAr === null ? null : `${num(a.massaDeAr, 2)}${a.massaDeAr > 2 ? ' (alta: imagem piora)' : ''}`),
      linha('Constelação', a.constelacao)));
}

function aCadaSegundo() {
  if (!S.dlg?.open) return;
  if (S.alvo) atualizarAgora();
}

/** Gráfico da altura do alvo (linha cheia) e da Lua (tracejada) do pôr ao nascer do Sol, com os crepúsculos ao fundo. */
function graficoDeAltura(plano, n) {
  const L = 600, H = 210, m = { e: 30, d: 8, t: 8, b: 22 };
  const x = (t) => m.e + (t - n.poeSol) / (n.nasceSol - n.poeSol) * (L - m.e - m.d), y = (alt) => m.t + (90 - Math.max(0, alt)) / 90 * (H - m.t - m.b);
  const svg = no('svg', { viewBox: `0 0 ${L} ${H}`, class: 'obs-grafico', role: 'img', 'aria-label': 'Altura do alvo e da Lua ao longo da noite' });
  const faixa = (a, b, cor) => { if (a !== null && b !== null) svg.append(no('rect', { x: x(a), y: m.t, width: x(b) - x(a), height: H - m.t - m.b, fill: cor })); };
  faixa(n.poeSol, n.nasceSol, '#2a416b'); faixa(n.civil.fim, n.civil.inicio, '#1a2a4c'); faixa(n.nautico.fim, n.nautico.inicio, '#0f1930'); faixa(n.astronomico.fim, n.astronomico.inicio, '#04060d');
  for (const alt of [0, 30, 60, 90]) {
    svg.append(no('line', { x1: m.e, x2: L - m.d, y1: y(alt), y2: y(alt), stroke: 'rgba(255,255,255,.14)' }));
    svg.append(no('text', { x: m.e - 5, y: y(alt) + 3.5, 'text-anchor': 'end', class: 'obs-eixo' }, `${alt}°`));
  }
  svg.append(no('line', { x1: m.e, x2: L - m.d, y1: y(plano.altMin), y2: y(plano.altMin), stroke: 'rgba(255,209,102,.5)', 'stroke-dasharray': '3 4' }));
  for (let t = Math.ceil(n.poeSol / 3600000) * 3600000; t < n.nasceSol; t += 3600000) {
    const h = new Date(t + S.off * 1000).getUTCHours();
    svg.append(no('line', { x1: x(t), x2: x(t), y1: H - m.b, y2: H - m.b + 4, stroke: 'rgba(255,255,255,.4)' }));
    if (h % 2 === 0) svg.append(no('text', { x: x(t), y: H - 6, 'text-anchor': 'middle', class: 'obs-eixo' }, `${String(h).padStart(2, '0')}h`));
  }
  const caminho = (campo) => { let d = '', aberto = false; for (const p of plano.curva) { if (p[campo] < 0) { aberto = false; continue; } d += `${aberto ? 'L' : 'M'}${x(p.ms).toFixed(1)},${y(p[campo]).toFixed(1)}`; aberto = true; } return d; };
  if (S.alvo.corpo !== 'Moon') svg.append(no('path', { d: caminho('lua'), fill: 'none', stroke: 'rgba(255,243,196,.55)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
  svg.append(no('path', { d: caminho('altura'), fill: 'none', stroke: '#ffd166', 'stroke-width': 2.2 }));
  if (plano.janela) svg.append(no('rect', { x: x(plano.janela.inicio), y: H - m.b - 3, width: Math.max(1, x(plano.janela.fim) - x(plano.janela.inicio)), height: 3, fill: '#ffd166' }));
  if (plano.melhor) svg.append(no('circle', { cx: x(plano.melhor.ms), cy: y(plano.melhor.altura), r: 4, fill: '#fff' }));
  const agora = Date.now();
  if (agora > n.poeSol && agora < n.nasceSol) svg.append(no('line', { x1: x(agora), x2: x(agora), y1: m.t, y2: H - m.b, stroke: 'rgba(255,255,255,.7)', 'stroke-width': 1 }));
  S.dom.marcaAlvo = no('line', { x1: 0, x2: 0, y1: m.t, y2: H - m.b, stroke: '#8cdcff', 'stroke-width': 1.2 });
  S.dom.marcaAlvo.posicionar = (t) => { S.dom.marcaAlvo.setAttribute('x1', x(t)); S.dom.marcaAlvo.setAttribute('x2', x(t)); };
  svg.append(S.dom.marcaAlvo);
  return svg;
}

/**
 * Quanto da janela útil fica de cada lado do meridiano, para quem fotografa em montagem equatorial planejar a virada
 * (ou escolher um lado só). Vazio fora da astrofoto com montagem equatorial ou quando o meridiano cai fora da janela.
 * @param {object} plano resultado de planoDoAlvo
 * @returns {string} trecho para juntar à linha "Passagem pelo meridiano"
 */
function ladosDoMeridiano(plano) {
  const j = plano.janela, t = plano.transito?.ms;
  if (S.modo !== 'foto' || S.equip.montagem !== 'equatorial' || !j || !(t > j.inicio && t < j.fim)) return '';
  return `; na janela útil, ${duracao((t - j.inicio) / 60000)} antes e ${duracao((j.fim - t) / 60000)} depois`;
}

/** Tabela do plano da noite para o alvo: janela útil, melhor instante, meridiano e Lua. */
function blocoPlano(alvo, plano) {
  const D = S.dom, n = S.noite;
  if (!plano) { D.curva.replaceChildren(); return el('p', { class: 'obs-nota', text: 'O céu não escurece o bastante nesta noite para planejar este alvo.' }); }
  D.curva.replaceChildren(graficoDeAltura(plano, n),
    el('p', { class: 'obs-legenda', text: `Linha cheia: ${alvo.nome}. Tracejada: Lua. Traço pontilhado: ${plano.altMin}° (altura mínima útil). Ponto branco: melhor instante. Linha azul: horário da carta de busca.` }));
  const l = plano.lua;
  const semJanela = !plano.janela;
  return tabela(
    linha('Melhor instante', plano.melhor ? `${hm(plano.melhor.ms)}, a ${num(plano.melhor.altura, 1)}° de altura, para o ${C.rumo(plano.melhor.azimute)} (azimute ${num(plano.melhor.azimute)}°); massa de ar ${num(O.massaDeAr(plano.melhor.altura) ?? NaN, 2) ?? '–'}` : null),
    linha(`Janela útil (acima de ${plano.altMin}°, ${alvo.corpo ? 'Sol abaixo de −6°' : 'céu escuro'})`, semJanela ? `não chega a ${plano.altMin}° com o céu escuro nesta noite` : `${hm(plano.janela.inicio)} às ${hm(plano.janela.fim)} (${duracao(plano.minutos)})`),
    alvo.corpo === 'Moon' || semJanela ? null : linha('Janela útil sem Lua', plano.janelaSemLua ? `${hm(plano.janelaSemLua.inicio)} às ${hm(plano.janelaSemLua.fim)} (${duracao(plano.minutosSemLua)})` : 'nenhuma: a Lua fica no céu durante toda a janela'),
    linha('Passagem pelo meridiano', plano.transito ? `${hm(plano.transito.ms)}, a ${num(plano.transito.altura, 1)}°${plano.transito.naNoite ? (S.equip.montagem === 'equatorial' ? ' (hora de virar a montagem equatorial alemã)' : '') : ' (fora desta noite)'}${ladosDoMeridiano(plano)}` : null),
    l ? linha('Lua no melhor instante', l.altura <= 0 ? 'abaixo do horizonte: não atrapalha' : `a ${num(l.separacao)}° do alvo, ${num(l.fracao * 100)}% iluminada, a ${num(l.altura)}° de altura; clareia o fundo do céu em ${num(l.delta, 1)} mag/arcsec² (de ${num(l.semLua, 1)} para ${num(l.comLua, 1)})`) : null);
}

/** Números que dependem do horário escolhido na faixa: posição, carta de busca, enquadramento, pose e luas de Júpiter. */
function atualizarInstanteDoAlvo() {
  const D = S.dom, alvo = S.alvo, t = S.tAlvo, e = S.equip;
  if (!alvo) return;
  D.horaAlvo.textContent = hm(t);
  D.marcaAlvo?.posicionar(t);
  const a = O.apontamento(coord(alvo), S.obs, t);
  S.posAlvo = a;
  const linhas = [linha(`Posição às ${hm(t)}`, a.altura > 0 ? `${num(a.altura, 1)}° de altura, azimute ${num(a.azimute, 1)}° (${C.rumo(a.azimute)}); massa de ar ${num(a.massaDeAr, 2)}` : 'abaixo do horizonte')];
  const dim = alvo.ob ? O.dimensoes(alvo.ob) : null;
  const dec = a.decData;
  if (S.modo === 'foto' && e.instrumento !== 'olho' && e.instrumento !== 'binoculo') {
    const o = O.optica(e);
    linhas.push(linha('Quadro da câmera', `${num(o.campo.largura, 2)}° × ${num(o.campo.altura, 2)}° (${num(o.campo.largura * 60)}′ × ${num(o.campo.altura * 60)}′), f/${num(o.razaoFocal, 1)}`));
    linhas.push(linha('Escala da imagem', `${num(o.escala, 2)}″ por pixel: ${o.amostragem} para um seeing de ${num(O.OBS.seeingTipico, 1)}″ (ideal entre ${num(o.escalaIdeal[0], 1)}″ e ${num(o.escalaIdeal[1], 1)}″)`));
    if (dim) { const fr = dim.maior / 60 / Math.min(o.campo.largura, o.campo.altura); linhas.push(linha('Enquadramento', fr > 1 ? `não cabe: o alvo tem ${num(dim.maior)}′ e o lado menor do quadro, ${num(Math.min(o.campo.largura, o.campo.altura) * 60)}′; ${textoMosaico(dim, o.campo)})` : `o alvo ocupa ${num(fr * 100)}% do lado menor do quadro${fr < O.OBS.nota.enquadramentoMin ? ' (pequeno: pede focal maior)' : ''}`)); }
    if (e.montagem === 'fixa') {
      const p = O.poseSemRastro(e, dec);
      linhas.push(linha('Pose máxima no tripé fixo', `${num(p.exato, 1)} s para rastro de ${O.OBS.rastroPx} pixel (deriva sideral nesta declinação); regra NPF: ${num(p.npf, 1)} s; regra 500: ${num(p.regra500, 1)} s`));
    } else if (e.montagem === 'altaz' && a.altura > 0) {
      const r = O.rotacaoDeCampo(S.obs.latitude, a, e);
      linhas.push(linha('Rotação de campo (altazimutal)', `${num(Math.abs(r.taxa), 1)}° por hora, sentido ${r.taxa >= 0 ? 'anti-horário' : 'horário'}; pose de até ${Number.isFinite(r.poseMaxima) ? `${num(r.poseMaxima)} s` : 'qualquer duração'} para o canto do quadro andar ${O.OBS.rastroPx} pixel`));
    } else linhas.push(linha('Acompanhamento equatorial', `sem rotação de campo; a duração da pose depende da montagem e da guiagem. Nesta escala, 1″ de erro de acompanhamento desloca a estrela ${num(1 / o.escala, 1)} pixel`));
  } else if (e.instrumento === 'telescopio') {
    const oc = O.ocular(e.focal, e.abertura, e.ocular, e.campoOcular), o = O.optica(e);
    linhas.push(linha(`Ocular de ${num(e.ocular)} mm`, `${num(oc.aumento)}×, campo real de ${num(oc.campoReal, 2)}° (${num(oc.campoReal * 60)}′), pupila de saída de ${num(oc.pupilaDeSaida, 1)} mm`));
    if (dim) { const fr = dim.maior / 60 / oc.campoReal; linhas.push(linha('No campo da ocular', fr > 1 ? `o alvo (${num(dim.maior)}′) é maior que o campo: use menos aumento` : `o alvo ocupa ${num(fr * 100)}% do campo`)); }
    linhas.push(linha('Limites da abertura', `resolução de ${num(o.dawes, 2)}″ (Dawes); aumento útil até cerca de ${num(o.aumentoMaximo)}×; magnitude limite estelar ~${num(O.magnitudeLimite(e.abertura, e.bortle), 1)} neste céu`));
  }
  if (alvo.corpo === 'Jupiter') linhas.push(linha(`Luas às ${hm(t)}`, desenhoLuas(O.luasDeJupiter(t))));
  D.instante.replaceChildren(tabela(...linhas));
  desenharCartaDeBusca();
}

/** Carta de busca do alvo escolhido, para o horário da faixa. */
function desenharCartaDeBusca() {
  const D = S.dom;
  if (!S.alvo || !D.cartaBusca?.isConnected || !S.posAlvo) return;
  carregarCatalogos().then((cat) => {
    if (!S.alvo || !D.cartaBusca.isConnected) return;
    const a = S.posAlvo;
    // o quadro da câmera numa montagem equatorial fica alinhado ao equador: gira pelo ângulo paralático
    const quadro = S.modo === 'foto' && S.equip.instrumento !== 'olho' ? { ...campoFoto(), rotacao: S.equip.montagem === 'equatorial' ? a.anguloParalatico : 0 } : null;
    desenharCarta(D.cartaBusca, cat, { modo: 'busca', t: S.tAlvo, centro: { altura: a.alturaGeometrica, azimute: a.azimute }, campo: S.campoBusca, alvo: S.alvo, quadro });
  }).catch(() => {});
}

/** Júpiter e as quatro luas galileanas como no céu: norte celeste em cima, leste à esquerda. */
function desenhoLuas(luas) {
  const L = 320, H = 132, c = L / 2, cy = 60, e = (L / 2 - 14) / 27;
  const svg = no('svg', { viewBox: `0 0 ${L} ${H}`, class: 'obs-luas', role: 'img', 'aria-label': `Luas de Júpiter: ${luas.map((l) => `${l.nome} ${l.situacao === 'visivel' ? `a ${num(Math.abs(l.x), 1)} raios a ${l.x > 0 ? 'leste' : 'oeste'}` : l.situacao === 'transito' ? 'em trânsito na frente do planeta' : 'oculta atrás do planeta'}`).join('; ')}` });
  svg.append(no('rect', { x: 0, y: 0, width: L, height: H, rx: 8, fill: '#04060d', stroke: 'rgba(255,255,255,.12)' }));
  svg.append(no('ellipse', { cx: c, cy, rx: e, ry: e * 0.935, fill: '#e3c9a0' }));
  for (const l of luas) {
    if (l.situacao === 'oculta') continue;
    const px = c - l.x * e, py = cy - l.y * e; // leste à esquerda
    svg.append(no('circle', { cx: px, cy: py, r: 2.2, fill: l.situacao === 'transito' ? '#7a5a2c' : '#fff' }));
    svg.append(no('text', { x: px, y: py + 13, 'text-anchor': 'middle', class: 'obs-eixo' }, l.nome[0]));
  }
  svg.append(no('text', { x: 8, y: H - 8, class: 'obs-eixo' }, 'L'));
  svg.append(no('text', { x: L - 8, y: H - 8, 'text-anchor': 'end', class: 'obs-eixo' }, 'O'));
  svg.append(no('text', { x: c, y: 13, 'text-anchor': 'middle', class: 'obs-eixo' }, 'N'));
  const ocultas = luas.filter((l) => l.situacao !== 'visivel').map((l) => `${l.nome} ${l.situacao === 'transito' ? 'em trânsito' : 'oculta'}`).join('; ');
  return el('div', {}, svg, el('small', { class: 'obs-legenda', text: `I Io · E Europa · G Ganimedes · C Calisto. Norte celeste em cima, leste à esquerda; o telescópio pode inverter ou espelhar.${ocultas ? ` ${ocultas}.` : ''}` }));
}

/** Botão pequeno que copia um texto (coordenadas para o programa da montagem ou de captura). */
function botaoCopiar(texto) {
  const b = el('button', { type: 'button', class: 'obs-copiar', text: 'Copiar', onclick: () => {
    navigator.clipboard?.writeText(texto).then(() => { b.textContent = 'Copiado'; setTimeout(() => { b.textContent = 'Copiar'; }, 1500); }, () => { b.textContent = 'Não copiou'; });
  } });
  return b;
}

/** Quantos painéis um mosaico pede para cobrir o alvo com o quadro atual. */
function textoMosaico(dim, campo) {
  const m = O.mosaico(dim, campo);
  return `mosaico de ${m.colunas} × ${m.linhas} (${m.paineis} painéis com ${num(O.OBS.mosaicoSobreposicao * 100)}% de sobreposição, quadro ${m.emPe ? 'em pé' : 'deitado'} ao longo do eixo maior) ou focal menor`;
}

/**
 * Planejamento em várias sessões de um alvo fixo: tempo útil em cada uma das próximas noites (com e sem Lua) e a
 * época do ano em que ele rende mais. Planetas e Lua ficam de fora (mudam de posição).
 */
function blocoVariasNoites(alvo) {
  if (alvo.corpo || !Number.isFinite(alvo.ra)) return null;
  const noites = O.noitesDoAlvo(alvo, S.obs, Date.now(), 10), epoca = O.epocaDoAlvo(alvo, S.obs, Date.now());
  const maximo = Math.max(1, ...noites.map((n) => n.minutos));
  const somaSemLua = noites.reduce((s, n) => s + n.minutosSemLua, 0);
  const fotoEstreita = S.modo === 'foto' && S.equip.filtro === 'estreita' && !!alvo.ob;
  const estreita = fotoEstreita && EMISSAO.includes(alvo.ob.tipo), semEmissao = fotoEstreita && !estreita;
  const lista = el('div', { class: 'obs-sessoes', role: 'list' }, ...noites.map((n) => el('div', { class: 'obs-sessao', role: 'listitem' },
    el('span', { text: `${fmt.diaSemana(n.noite.poeSol, S.off)} ${fmt.dataCurta(n.noite.poeSol, S.off)}` }),
    el('span', { class: 'obs-sessao-barra', 'aria-hidden': 'true' }, el('i', { style: { width: `${(n.minutos / maximo * 100).toFixed(1)}%` } }), el('b', { style: { width: `${(n.minutosSemLua / maximo * 100).toFixed(1)}%` } })),
    el('span', { text: n.minutos < 1 ? 'sem janela' : `${duracao(n.minutosSemLua)} sem Lua de ${duracao(n.minutos)}` }),
    el('small', { text: `Lua ${num(n.noite.lua.fracao * 100)}%` }))));
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mesDe = (t) => MESES[new Date(t + S.off * 1000).getUTCMonth()];
  const pico = Math.max(1, epoca.melhor.minutos);
  const ano = el('div', { class: 'obs-epoca', role: 'img', 'aria-label': 'Tempo útil por noite ao longo do ano' }, ...epoca.meses.map((m) =>
    el('span', { class: m === epoca.melhor ? 'pico' : '' }, el('i', { style: { height: `${(m.minutos / pico * 100).toFixed(1)}%` } }), el('small', { text: mesDe(m.ms) }))));
  const bons = epoca.meses.filter((m) => m.minutos >= 0.6 * epoca.melhor.minutos && m.minutos >= 60);
  const frase = epoca.melhor.minutos < 30 ? `Daqui este alvo não passa de ${O.OBS.alturaMinAlvo}° com o céu escuro em nenhuma época do ano.`
    : `Rende mais em ${mesDe(epoca.melhor.ms)}: ${duracao(epoca.melhor.minutos)} por noite acima de ${O.OBS.alturaMinAlvo}° com céu escuro. Boa época: ${bons.map((m) => mesDe(m.ms)).join(', ')}.`;
  return el('div', {},
    el('h4', { class: 'obs-h', text: 'Próximas 10 noites para este alvo' }), lista,
    el('p', { class: 'obs-legenda', text: `Barra clara: tempo acima de ${O.OBS.alturaMinAlvo}° com céu escuro. Barra dourada: a parte sem Lua. Soma nas 10 noites: ${duracao(somaSemLua)} sem Lua de ${duracao(noites.reduce((s, n) => s + n.minutos, 0))}. Não considera nuvens.${estreita ? ' Com filtro de banda estreita, este alvo de emissão aguenta a Lua no céu e a poluição luminosa da cidade: vale o tempo total, mantendo distância da Lua.' : semEmissao ? ' Este alvo brilha em luz contínua: filtro de banda estreita não ajuda, e as noites sem Lua contam mais.' : ''}` }),
    el('h4', { class: 'obs-h', text: 'Época do ano' }), ano, el('p', { class: 'obs-legenda', text: `${frase} Sem considerar a Lua.` }));
}

/** Dados fixos do alvo: catálogo (céu profundo) ou números de telescópio (planetas e Lua). */
function blocoCatalogo(alvo) {
  const t = S.tAlvo ?? Date.now();
  if (alvo.corpo) {
    const i = C.infoAstro(alvo.corpo, S.obs, t);
    const aneis = alvo.corpo === 'Saturn' ? O.sistemaSolarDaNoite(S.obs, S.noite).find((c) => c.corpo === 'Saturn')?.aneis : null;
    return el('div', {}, el('h4', { class: 'obs-h', text: 'No telescópio' }), tabela(
      linha('Magnitude', num(i.mag, 1)),
      linha('Diâmetro aparente', alvo.corpo === 'Moon' ? `${num(i.diametroAparente, 1)}′` : `${num(i.diametroAparente * 60, 1)}″`),
      linha('Fração iluminada', `${num(i.fracao * 100, alvo.corpo === 'Moon' ? 1 : 0)}%${alvo.corpo === 'Moon' ? ` (${i.fase.nome})` : ''}`),
      aneis === null || aneis === undefined ? null : linha('Abertura dos anéis', `${num(Math.abs(aneis), 1)}° (face ${aneis >= 0 ? 'norte' : 'sul'} voltada para a Terra)`),
      linha('Distância', `${num(i.distUa, alvo.corpo === 'Moon' ? 5 : 3)} UA (${num(i.distKm)} km)`),
      linha('Afastamento do Sol', `${num(i.afastamentoSol, 1)}°`)));
  }
  if (!alvo.ob) return alvo.mag !== undefined ? el('div', {}, el('h4', { class: 'obs-h', text: 'Catálogo' }), tabela(linha('Magnitude', num(alvo.mag, 2)))) : null;
  const ob = alvo.ob, d = O.dimensoes(ob), sb = O.brilhoSuperficial(ob);
  const fundo = O.OBS.bortle[S.equip.bortle].fundo;
  return el('div', {}, el('h4', { class: 'obs-h', text: 'Catálogo' }), tabela(
    linha('Designação', [/^M\d/.test(ob.id) ? ob.id.replace(/^M/, 'Messier ') : null, ob.designacao].filter(Boolean).join(' · ')),
    linha('Magnitude', Number.isFinite(ob.mag) ? num(ob.mag, 1) : 'sem dado no catálogo'),
    linha('Tamanho', d ? `${num(d.maior, d.maior < 10 ? 1 : 0)}′${d.menor !== d.maior ? ` × ${num(d.menor, d.menor < 10 ? 1 : 0)}′` : ''}` : 'sem dado no catálogo'),
    linha('Brilho superficial médio', sb === null || O.GRUPOS.aglomerados.includes(ob.tipo) ? null : `${num(sb, 1)} mag/arcsec² (fundo do seu céu: ~${num(fundo, 1)})`),
    linha('Distância', ob.distAnosLuz ? `cerca de ${num(ob.distAnosLuz)} anos-luz` : null)));
}

// ------------------------------------------------------------------ 9. equipamento

function abrirEquipamento() {
  const e = { ...S.equip, focal: S.equip.focalTubo };
  delete e.focalTubo;
  const campoNum = (rotulo, chave, unidade, min, max, passo = 1) => {
    const i = el('input', { type: 'number', inputmode: 'decimal', min: String(min), max: String(max), step: String(passo), value: String(e[chave]), onchange: () => { const v = Number(i.value); if (Number.isFinite(v) && v >= min && v <= max) e[chave] = v; else i.value = String(e[chave]); } });
    return el('label', { class: 'obs-campo', 'data-campo': chave }, el('span', { text: `${rotulo} (${unidade})` }), i);
  };
  const escolha = (rotulo, chave, opcoes, aoMudar) => {
    const s = el('select', { class: 'obs-select', onchange: () => { e[chave] = /^\d+$/.test(s.value) ? Number(s.value) : s.value; aoMudar?.(); } }, ...opcoes.map(([v, nome]) => el('option', { value: String(v), selected: String(e[chave]) === String(v) }, nome)));
    return el('label', { class: 'obs-campo', 'data-campo': chave }, el('span', { text: rotulo }), s);
  };
  const form = el('div', { class: 'obs-form' });
  const montarForm = () => {
    const optico = e.instrumento === 'telescopio' || e.instrumento === 'lente';
    form.replaceChildren(
      escolha('Instrumento', 'instrumento', Object.entries(INSTRUMENTOS), () => { if (e.instrumento === 'binoculo') e.abertura = 50; if (e.instrumento === 'olho') e.abertura = O.OBS.pupila; if (e.instrumento === 'lente') { e.focal = 135; e.abertura = 48; } if (e.instrumento === 'telescopio' && e.abertura < 60) { e.abertura = 150; e.focal = 750; } montarForm(); }),
      e.instrumento === 'telescopio' ? escolha('Telescópio de exemplo', 'exemplo', [['', 'Medidas próprias'], ...Object.entries(EXEMPLOS).map(([k, v]) => [k, v[0]])], () => { const x = EXEMPLOS[e.exemplo]; if (x) { [e.abertura, e.focal] = x.slice(1); montarForm(); } }) : null,
      e.instrumento === 'olho' ? null : campoNum('Abertura', 'abertura', 'mm', 10, 2000),
      optico ? campoNum('Distância focal', 'focal', 'mm', 8, 20000) : null,
      e.instrumento === 'telescopio' ? campoNum('Redutor ou Barlow (1 = nenhum)', 'fator', '×', 0.3, 5, 0.01) : null,
      e.instrumento === 'telescopio' ? campoNum('Ocular', 'ocular', 'mm', 2, 60, 0.1) : null,
      e.instrumento === 'telescopio' ? campoNum('Campo aparente da ocular', 'campoOcular', 'graus', 30, 120) : null,
      optico ? escolha('Câmera', 'sensor', [...Object.entries(SENSORES).map(([k, v]) => [k, v[0]]), ['outro', 'Outra (informar as medidas)']], () => { const s = SENSORES[e.sensor]; if (s) [e.sensorL, e.sensorA, e.pixel] = s.slice(1); montarForm(); }) : null,
      optico && e.sensor === 'outro' ? campoNum('Largura do sensor', 'sensorL', 'mm', 1, 60, 0.01) : null,
      optico && e.sensor === 'outro' ? campoNum('Altura do sensor', 'sensorA', 'mm', 1, 60, 0.01) : null,
      optico && e.sensor === 'outro' ? campoNum('Tamanho do pixel', 'pixel', 'µm', 0.5, 30, 0.01) : null,
      optico ? escolha('Filtro na astrofoto', 'filtro', Object.entries(FILTROS)) : null,
      optico ? escolha('Montagem', 'montagem', Object.entries(MONTAGENS)) : null,
      escolha('Céu do local (escala de Bortle)', 'bortle', Object.entries(O.OBS.bortle).map(([k, v]) => [k, `${k}: ${v.nome}`])));
  };
  montarForm();
  const dlg = el('dialog', { class: 'obs-equip', 'aria-label': 'Equipamento' },
    el('div', { class: 'dlg' }, el('h2', { text: 'Equipamento e céu' }), form,
      el('p', { class: 'nota', text: 'Fica salvo só neste aparelho. A classe de Bortle descreve o quanto a iluminação da cidade clareia o céu: 1 é o deserto mais escuro, 9 o centro de uma metrópole. Em Campo Bom e na região metropolitana, o céu costuma ficar entre 6 e 8; na Serra e no interior, entre 3 e 4.' }),
      el('button', { type: 'button', class: 'largo', text: 'Salvar', onclick: () => { for (const i of form.querySelectorAll('input')) i.dispatchEvent(new Event('change')); prefs.gravar('obs:equipamento', e); S.equip = lerEquipamento(); dlg.close(); desenharAlvos(); if (S.alvo) abrirAlvo(S.alvo, false); } }),
      el('button', { type: 'button', class: 'largo secundario', text: 'Cancelar', onclick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove());
  S.dlg.append(dlg);
  dlg.showModal();
}
