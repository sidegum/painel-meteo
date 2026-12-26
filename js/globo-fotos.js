// Fotografias reais dos objetos de céu profundo (vendor/ceu-fotos, do Wikimedia Commons), para a ficha do
// Observatório e o cartão de detalhes do Globo. O índice (fotos.json) traz, por id do catálogo, o arquivo de
// origem, a página no Commons, o autor e a licença, que acompanham a foto sempre que ela aparece.
// As fotos são baixadas por scripts/globo/baixar-fotos-ceu.py (workflow fotos-ceu.yml).
import { el, linkExterno } from './ui.js';

const PASTA = new URL('../vendor/ceu-fotos/', import.meta.url);
let indice = null;

/** Índice das fotografias (uma leitura por sessão). Sem o arquivo, devolve um índice vazio. */
export function carregarFotos() {
  indice ||= fetch(new URL('fotos.json', PASTA)).then((r) => (r.ok ? r.json() : { fotos: {} })).then((j) => j.fotos || {}).catch(() => ({}));
  return indice;
}

/**
 * Bloco com a fotografia de um objeto, o autor e a licença. A miniatura (480 px) aparece primeiro e a imagem
 * de 1280 px a substitui quando termina de baixar; tocar na foto abre a página de origem no Commons.
 * @param {string} id id do objeto em vendor/ceu/objetos.json
 * @param {string} nome nome mostrado, para o texto alternativo
 * @returns {Promise<HTMLElement|null>} null quando não há fotografia deste objeto
 */
export async function blocoFoto(id, nome) {
  const f = (await carregarFotos())[id];
  if (!f) return null;
  const img = el('img', { class: 'foto-ceu-img', alt: `Fotografia de ${nome}`, width: String(f.largura), height: String(f.altura), decoding: 'async',
    src: new URL(`${id}-480.jpg`, PASTA).href });
  const cheia = new Image();
  cheia.onload = () => { img.src = cheia.src; };
  cheia.src = new URL(`${id}.jpg`, PASTA).href;
  const autor = (f.autor || f.credito || 'autor não informado').replace(/\s+/g, ' ').replace(/^(image\s+)?credit:\s*|^image:\s*/i, '');
  const curto = autor.length > 110 ? `${autor.slice(0, 110).replace(/\s+\S*$/, '')}…` : autor;
  return el('figure', { class: 'foto-ceu' }, img,
    el('figcaption', {}, 'Foto: ', curto, ' · ', f.licenca, ' · ', linkExterno(f.pagina, 'Wikimedia Commons')));
}

/**
 * Reserva o lugar da fotografia e a coloca quando o índice responder (a ficha não espera por ela).
 * @returns {HTMLElement} contêiner, vazio enquanto não houver foto
 */
export function lugarDaFoto(id, nome) {
  const lugar = el('div', { class: 'foto-ceu-lugar' });
  if (id) blocoFoto(id, nome).then((b) => { if (b) lugar.append(b); });
  return lugar;
}
