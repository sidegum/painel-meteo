#!/usr/bin/env python3
"""Baixa do Wikimedia Commons a fotografia de cada objeto de céu profundo de scripts/globo/fotos-ceu.json.

Uso: baixar-fotos-ceu.py <manifesto.json> <pasta de saída>

Para cada objeto:
1. Descobre a imagem principal do artigo da Wikipédia em inglês (API pageimages, só imagens de licença livre), ou
   usa os nomes de arquivo dados em "arquivos".
2. Lê no Commons autor, crédito e licença. Só entram licenças livres (domínio público, CC0, CC BY, CC BY-SA) e
   fotografias (desenhos em SVG e imagens com menos de 500 px ficam de fora).
3. Grava <id>.jpg (até 1280 px) e <id>-480.jpg (miniatura), sem alterar a fotografia além do tamanho.
Saída: fotos.json (por id: arquivo, página, licença, autor, crédito e tamanho) e contato.jpg, a folha de conferência.
Rodadas seguintes só baixam o que falta; para trocar uma foto, apague a entrada dela em fotos.json.
"""
import io
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
AGENTE = {'User-Agent': 'globo-ceu-bot/1.2 (GitHub Actions; uso educacional; uma rodada sob demanda)'}
LIVRES = ('public domain', 'pd', 'cc0', 'cc by', 'cc-by', 'cc by-sa', 'cc-by-sa')
LARGURA, MINIATURA, MINIMO = 1280, 480, 500


def buscar(url, tentativas=4):
    """Baixa um endereço. Em "429 Too Many Requests" espera um minuto ou mais antes de tentar de novo."""
    for i in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=120) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001 (rede: tenta de novo e registra)
            print('  falhou', url[:110], e)
            time.sleep(60 * (i + 1) if '429' in str(e) else 5 * (i + 1))
    return None


def texto_puro(html):
    import html as entidades
    return re.sub(r'\s+', ' ', entidades.unescape(re.sub(r'<[^>]+>', '', html or ''))).strip()


def artigo_padrao(ident):
    """Título do artigo pelo id do catálogo: M42 -> "Messier 42", ngc3532 -> "NGC 3532", ic2602 -> "IC 2602"."""
    m = re.fullmatch(r'(M|ngc|ic)(\d+)', ident)
    return f"{ {'M': 'Messier', 'ngc': 'NGC', 'ic': 'IC'}[m.group(1)] } {m.group(2)}".replace('  ', ' ').strip() if m else None


def imagens_dos_artigos(titulos):
    """Imagem principal (nome do arquivo) de cada artigo da Wikipédia em inglês, seguindo redirecionamentos."""
    achadas = {}
    for i in range(0, len(titulos), 40):
        lote = titulos[i:i + 40]
        url = ('https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&pilicense=free&pilimit=50'
               '&titles=' + urllib.parse.quote('|'.join(lote)))
        bruto = buscar(url)
        if not bruto:
            continue
        consulta = json.loads(bruto).get('query', {})
        destino = {t: t for t in lote}
        for chave in ('normalized', 'redirects'):
            troca = {n['from']: n['to'] for n in consulta.get(chave, [])}
            destino = {t: troca.get(d, d) for t, d in destino.items()}
        por_pagina = {p['title']: p.get('pageimage') for p in consulta.get('pages', {}).values()}
        for t, d in destino.items():
            if por_pagina.get(d):
                achadas[t] = por_pagina[d].replace('_', ' ')
        time.sleep(3)
    return achadas


def no_commons(titulos):
    """Metadados de vários arquivos do Commons (até 40 por pedido), por título."""
    achados = {}
    for i in range(0, len(titulos), 40):
        lote = titulos[i:i + 40]
        url = ('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|mime|extmetadata'
               f'&iiurlwidth={LARGURA}&titles=' + urllib.parse.quote('|'.join('File:' + t for t in lote)))
        bruto = buscar(url)
        if not bruto:
            continue
        consulta = json.loads(bruto)['query']
        normal = {n['to']: n['from'] for n in consulta.get('normalized', [])}
        for pag in consulta['pages'].values():
            if 'imageinfo' not in pag:
                continue
            titulo = normal.get(pag['title'], pag['title'])[len('File:'):]
            ii = pag['imageinfo'][0]
            m = ii.get('extmetadata', {})
            v = lambda k: texto_puro(m.get(k, {}).get('value', ''))  # noqa: E731, B023
            achados[titulo] = {'arquivo': titulo, 'url': ii.get('thumburl') or ii['url'], 'pagina': ii.get('descriptionurl'), 'mime': ii.get('mime', ''),
                               'larguraOriginal': ii.get('width'), 'licenca': v('LicenseShortName'), 'autor': v('Artist')[:160], 'credito': v('Credit')[:200]}
        time.sleep(5)
    return achados


def serve(info):
    """A imagem é uma fotografia de licença livre com tamanho útil?"""
    return bool(info and any(l in info['licenca'].lower() for l in LIVRES) and info['mime'] in ('image/jpeg', 'image/png', 'image/tiff')
                and (info['larguraOriginal'] or 0) >= MINIMO)


def main():
    manifesto, saida = Path(sys.argv[1]), Path(sys.argv[2])
    saida.mkdir(parents=True, exist_ok=True)
    m = json.loads(manifesto.read_text())
    lista = [{'id': f'M{n}'} for n in range(1, m.get('messier', 0) + 1)] + m['objetos']
    indice = saida / 'fotos.json'
    feitas = json.loads(indice.read_text())['fotos'] if indice.exists() else {}
    feitas = {k: v for k, v in feitas.items() if (saida / f'{k}.jpg').exists()}
    falta = [o for o in lista if o['id'] not in feitas]
    for o in falta:
        o.setdefault('artigo', artigo_padrao(o['id']))
    principais = imagens_dos_artigos([o['artigo'] for o in falta if o['artigo'] and not o.get('arquivos')])
    for o in falta:
        o['candidatos'] = o.get('arquivos') or ([principais[o['artigo']]] if principais.get(o['artigo']) else [])
    commons = no_commons(sorted({t for o in falta for t in o['candidatos']}))
    for o in falta:
        info = next((commons.get(t) for t in o['candidatos'] if serve(commons.get(t))), None)
        if not info:
            print(o['id'], 'SEM IMAGEM:', o['artigo'], o['candidatos'], [commons.get(t, {}).get('licenca') for t in o['candidatos']])
            continue
        time.sleep(4)
        bruto = buscar(info['url'])
        if not bruto:
            continue
        try:
            img = Image.open(io.BytesIO(bruto)).convert('RGB')
        except Exception as e:  # noqa: BLE001
            print(o['id'], 'imagem inválida', e)
            continue
        img.thumbnail((LARGURA, LARGURA), Image.LANCZOS)
        img.save(saida / f"{o['id']}.jpg", quality=84, optimize=True, progressive=True)
        mini = img.copy()
        mini.thumbnail((MINIATURA, MINIATURA), Image.LANCZOS)
        mini.save(saida / f"{o['id']}-480.jpg", quality=80, optimize=True)
        feitas[o['id']] = {**{k: info[k] for k in ('arquivo', 'pagina', 'licenca', 'autor', 'credito')}, 'largura': img.width, 'altura': img.height}
        print(o['id'], 'ok', info['arquivo'], '|', info['licenca'], '|', info['autor'][:60])
        # grava o índice a cada foto: uma rodada interrompida não perde o que já baixou
        indice.write_text(json.dumps({'fonte': 'Wikimedia Commons; autor e licença de cada fotografia em cada entrada', 'fotos': feitas}, ensure_ascii=False, indent=1))
    ordem = [o['id'] for o in lista if o['id'] in feitas]
    indice.write_text(json.dumps({'fonte': 'Wikimedia Commons; autor e licença de cada fotografia em cada entrada', 'fotos': {k: feitas[k] for k in ordem}}, ensure_ascii=False, indent=1))
    if ordem:
        col, lado = 12, 160
        folha = Image.new('RGB', (col * lado, math.ceil(len(ordem) / col) * lado))
        for i, k in enumerate(ordem):
            mini = Image.open(saida / f'{k}-480.jpg')
            mini.thumbnail((lado, lado))
            folha.paste(mini, ((i % col) * lado + (lado - mini.width) // 2, (i // col) * lado + (lado - mini.height) // 2))
        folha.save(saida / 'contato.jpg', quality=78)
    print(len(ordem), 'de', len(lista), 'objetos com fotografia')


if __name__ == '__main__':
    main()
