# Documentação técnica

Referência técnica do Painel Meteorológico: arquitetura, fluxo de dados, módulos, funções, algoritmos e infraestrutura.
Este documento acompanha o código. Toda alteração no código deve atualizar a seção correspondente aqui.

Versão do app documentada: **1.2.14**. Versão do Worker: **1.1.0**.

Documentos complementares:

- `docs/DESIGN.md`: decisões visuais.
- `docs/SEGURANCA.md`: modelo de ameaças.
- `docs/ENTREGA.md`: implantação.
- `docs/VENDOR.md`: bibliotecas fixadas.

---

## 1. Visão geral da arquitetura

```
┌──────────────────────────── Navegador (PWA, Cloudflare Pages) ────────────────────────┐
│ index.html + app.css                                                                  │
│ js/app.js ── orquestração, estado, renderização das abas                              │
│   ├─ js/analise.js  funções puras (estatística, confiança, aprendizado)  ← testado    │
│   ├─ js/dados.js    rede, normalização, cache de dados                                │
│   ├─ js/graficos.js gráficos de linha (uPlot 1.6.32)                                  │
│   ├─ js/faixa.js    "Faixa do Céu" (canvas 2D)                                        │
│   ├─ js/mapa.js     mapa (Leaflet 1.9.4), carregado sob demanda                       │
│   ├─ js/ui.js       criação de DOM segura, formatação, preferências                   │
│   └─ js/config.js   configuração pública (sem segredos)                               │
│ sw.js ── service worker: cache dos arquivos do app (rede primeiro)                    │
└───────────────┬───────────────────────────────────────────────┬───────────────────────┘
                │ HTTPS direto (CORS aberto)                     │ HTTPS, CORS restrito à origem do app
                ▼                                                ▼
   api.open-meteo.com (previsão, grade)            Cloudflare Worker (worker/src/index.js)
   ensemble-api.open-meteo.com (cenários)            /v1/observacoes  INMET + METAR
   geocoding-api.open-meteo.com (cidades)            /v1/alertas      avisos INMET
   api.rainviewer.com + tilecache (radar)            /v1/enso         NOAA CPC + IRI
   tile.openstreetmap.org (mapa base)                /v1/acerto       verificação dos modelos
                                                     /v1/serie        série guardada (calibração)
   dados/enso.json (mesmo domínio)                   /v1/saude
                                                     KV: séries, acerto, previsões, ENSO
                                                     Cron: séries (1 h), ENSO (6 h), acerto (diário)
```

O app é estático: módulos ES nativos, sem build e sem framework. O código de terceiros fica em `vendor/`, com a versão fixada.
O Worker existe por três motivos:

1. Algumas fontes não liberam CORS: INMET, aviationweather.gov, NOAA CPC e IRI.
2. O token do INMET precisa ficar em segredo.
3. A verificação diária dos modelos precisa rodar no servidor.

### 1.1 Princípios de projeto

- **Só dado real.** Uma variável ausente aparece como "sem dado" ou hachurada e nunca é estimada sem aviso. As séries totalmente nulas de um modelo são tratadas como ausentes.
- **Funções puras separadas.** Toda regra numérica fica em `analise.js`, sem DOM e sem rede, e é testada no Node (`test/analise.test.mjs`).
- **Limites centralizados.** Todos os limiares ficam no objeto `REGRAS`.
- **Entrada externa não é confiável.** Os dados recebidos são copiados campo a campo, com validação de tipo e de faixa. O DOM é criado só por `el()` e `svg()` (`textContent`, nunca `innerHTML`). A página não usa `eval`.
- **Privacidade.**
  - Só coordenadas arredondadas para 2 casas (cerca de 1 km) saem do aparelho.
  - A posição exata do GPS fica só em memória (`estado.localExato`).
  - O Worker não grava IP nem localização.

---

## 2. Fluxo de dados no app

### 2.1 Inicialização (`iniciar`)

1. `aplicarTema`, `configurarNavegacao`, `configurarLocal`, `configurarRodape` e `configurarPuxar` registram tema e eventos.
2. **Primeira pintura com o cache.** `lerCache('previsao' | 'ensemble' | 'observacoes')` lê o Cache Storage. Se houver dados e um local salvo, `renderTudo()` desenha na hora e `estado.cacheAntigo = true` gera o aviso "Mostrando dados salvos".
3. **Localização.**
   - Se uma cidade foi escolhida nesta sessão (`sessionStorage.localEscolhido`), o app usa essa cidade.
   - Senão, `atualizar()` começa com o último local salvo, em paralelo com `localizarSozinho()`.
   - `localizarSozinho()` só chama o GPS se a permissão já estiver concedida (`permissaoGps() === 'granted'`) ou se não houver nenhum local salvo. Assim o pedido de permissão não reaparece a cada abertura (iPhone com o app na tela inicial, ou "Permitir desta vez" no Chrome); a posição atual é pedida pelo botão "Usar minha localização atual".
   - Se a coordenada arredondada mudar depois do GPS, o app busca de novo com `local: true`.
4. `agendar()` registra os gatilhos de atualização (seção 2.3).
5. O service worker é registrado com `updateViaCache: 'none'`. No `controllerchange`, a página recarrega uma vez para assumir a versão nova.

### 2.2 Atualização (`atualizar` e `atualizarTudo`)

`atualizar({ forcar, local, agora })` dispara todas as fontes em paralelo. Cada fonte tem validade própria em `CONFIG.intervalos`, em minutos. `forcar` e `local` ignoram a validade. `local` também descarta cenários, medições e alertas do local anterior.

| Tarefa | Função | Gravado em `estado` | Cache local |
|---|---|---|---|
| Previsão determinística | `buscarPrevisao` | `prev`, `prevEm` | `previsao` |
| Cenários (ensemble) | `buscarEnsemble` | `ens`, `ensEm`, `ensErros` | `ensemble` |
| Medições | `buscarObservacoes` (Worker), com fallback para `buscarObservacoesDireto` | `obs`, `obsEm` | `observacoes` |
| Alertas | `buscarAlertas` (Worker), com fallback para `buscarAlertasDireto` | `alertas`, `alertasEm` | não |
| Chuva sobre o ponto (radar) | `buscarChuvaRadar` | `radarAgora` | não |
| El Niño | `buscarEnso` | `enso`, `ensoEm` | `enso` |
| Acerto dos modelos | `buscarAcerto` × 3 estações | `acerto[id]`, `acertoEm` | não |

Controle de concorrência:

- `atualizando` impede duas buscas automáticas simultâneas. O botão (`forcar`) sempre dispara.
- Uma trava de 40 s libera o estado se o app foi suspenso no meio de uma busca.
- `principal` é a promessa da previsão e `resto` é `Promise.all(tarefas)` com teto de 30 s. A função retorna em `Promise.race([principal, resto])`, então o botão para de girar quando a previsão chega.
- As demais fontes redesenham a tela quando terminam (`renderTudo` no `.then` de `resto`).

`atualizarTudo()` é a atualização completa (botão, puxar para baixo, voltar ao app):

- Roda `localizarSozinho()` e `atualizar({ forcar: true })` em paralelo. Se a posição mudou, busca de novo.
- Controle por `rodada`: uma rodada com mais de 45 s é abandonada. O `vigia` de 50 s chama `pararGiro()` em qualquer caso.
- No fim, pede `registration.update()` ao service worker.

### 2.3 Quando os dados são buscados

Em quatro momentos, todos por `atualizarTudo()`:

1. Ao abrir o app.
2. Ao voltar para ele, pelos eventos `visibilitychange` (página visível) e `pageshow` com `persisted`.
3. No botão Atualizar ou no gesto de puxar para baixo.
4. Com a tela aberta e visível, quando passam `CONFIG.atualizarTelaAbertaMin` (10) minutos desde o início da última rodada (`ultimaRodada`). Qualquer rodada, inclusive a do botão, reinicia essa contagem.

O `setInterval` de 60 s reescreve o cabeçalho ("Atualizado às HH:MM", com ", desatualizado" depois de 45 min) e confere o item 4. Ele não busca nada com a página escondida (`document.hidden`) nem sem conexão (`navigator.onLine === false`).

### 2.4 Renderização

`renderTudo()`:

1. Destrói faixas e gráficos anteriores (`limparGraficos`) para não vazar memória nem observadores.
2. Desenha a primeira tela de Hoje e de Amanhã com `renderPrimeira`, que é o caminho crítico.
3. Pré-desenha os detalhes de todas as abas numa fila (`filaRender`), uma aba por `requestIdleCallback` (prazo de 1,5 s): primeiro a aba aberta, depois Hoje, Amanhã, Semana, Modelos e El Niño. Assim nenhuma tarefa longa trava o toque. Se o usuário abrir uma aba antes da vez dela, `irPara` a desenha na hora (`renderPendente`). Uma atualização nova invalida a fila anterior (`geracao`). Ao esvaziar a fila, `preCarregarGlobo` insere um `<link rel=modulepreload>` do `globo.js`, que baixa e prepara o código sem executá-lo, exceto com economia de dados ligada. Quando a aba desenhada é a aberta, `scrollY` é restaurado para a tela não pular.

### 2.5 Objeto `estado`

| Campo | Conteúdo |
|---|---|
| `local` | `{ id?, nome, regiao, lat, lon, origem: 'gps' \| 'cidade' \| 'padrao' }`. Em `localStorage` fica a versão arredondada. `id` é o do GeoNames, quando a cidade veio da busca. |
| `trocando` | `true` entre a troca para um local sem dados salvos e a chegada da previsão dele (seção 5.1). |
| `localExato` | Coordenada exata do GPS, só em memória. É usada para distâncias calculadas no aparelho. |
| `prevBruta` | Saída de `normalizarPrevisao` (seção 4.2), como veio da Open-Meteo. É o que vai para o cache local. |
| `prev` | `prevBruta` calibrada por `recalibrar` (seção 3.7). Todas as telas leem daqui. |
| `ensBruto` | Cenários como vieram da Ensemble API. |
| `calib` | Conteúdo de `dados/calibracao.json` (seção 3.7 e CALIBRACAO.md). |
| `ens` | `ensBruto` com o fator de rajada aplicado. Formato: `{ [modeloEnsemble]: { horas[], membros: { precipitation: [[...]], wind_gusts_10m: [[...]] } } }` |
| `obs` | Resposta de `/v1/observacoes`: `{ fontes: [{ id, tipo, nome, lat, lon, serie[], acumulados }], status }` |
| `alertas` | `{ avisos: [...], semArea?, indisponivel? }` |
| `acerto` | `{ [estacao]: resposta de /v1/acerto }` |
| `erros` | Mensagem por fonte que falhou. É lida pelo cabeçalho e por `estadoFontes`. |
| `*Em` | Instante (ms) da última busca bem-sucedida de cada fonte. |

---

## 3. `js/analise.js`: regras e cálculos (funções puras)

### 3.1 `REGRAS`

| Chave | Valor | Uso |
|---|---|---|
| `chuvaMinimaMm` | 1 | Dia com chuva quando o total passa de 1 mm. |
| `chuvaHoraMm` | 0,2 | Hora com chuva (gráfico horário e janela provável). |
| `ocorrencia` | 0,7 / 0,4 / 0,15 | Probabilidade → "provável" / "possível" / "pouco provável". Abaixo disso, "improvável". |
| `volumeIncertoRazao` | 0,8 | (máx − mín) / mediana dos modelos acima disso marca o volume como incerto. |
| `volumeMinimoRazaoMm` | 2 | Piso da mediana nessa razão. |
| `rajadaIncertaRazao` | 0,35 | Dispersão relativa das rajadas entre modelos. Para cenários, usa o dobro. |
| `rajadaClasses` | 40 / 60 / 80 km/h | Moderadas / fortes / muito fortes. |
| `difSistemas` | 0,3 / 0,5 | Diferença de probabilidade entre sistemas de cenários: −1 / −2 níveis de confiança. |
| `horizonteLongoDias` | 4 | A partir do 5º dia, −1 nível. A partir do 8º, −2. |
| `pesoInicial` | IFS 1,3; AIFS 1,15; UKMO 1,15 | Peso de cada modelo antes do aprendizado. |
| `aprendizado` | ver 3.7 | Meias-vidas e limites das correções. |
| `acerto` | 30 dias; peso entre 0,7 e 1,3; taxa 0,6; 50 km | Uso da verificação local. |
| `divergencia` | 5 mm; 0,6; 25 km/h | Horizonte em que os modelos divergem (blocos de 6 h). |
| `limitesSemana` | chuva 1/10/30 mm; rajada 40/60/80 km/h | Probabilidades de passar limites na aba Semana. |
| `ceu` | 20 / 45 / 75 % | Cobertura média → limpo / poucas nuvens / parcial / nublado. |

`MODELOS` lista os três modelos determinísticos usados na previsão (ECMWF IFS, ECMWF AIFS e UKMO 10 km), com nome, nome curto e cor CSS.

### 3.2 Utilidades numéricas

- `valido(v)`: `true` só para um número finito. É o filtro universal de dados ausentes.
- `mediana(arr, pesos?)`: **mediana ponderada**.
  1. Ordena os pares (valor, peso) válidos.
  2. Acumula os pesos e devolve o primeiro valor em que o acumulado passa da metade do peso total.
  3. Se o acumulado for exatamente a metade, devolve a média dos dois valores vizinhos.
  4. Sem pesos, é a mediana comum. Com um peso maior, o valor desse modelo "puxa" o resultado sem que um modelo discrepante o arraste, como aconteceria numa média.
- `quantil(arr, q)`: quantil com interpolação linear entre as posições `(n−1)·q`.
- `minimo` e `maximo`: ignoram valores inválidos e devolvem `null` se não sobrar nenhum.
- `distanciaKm`: fórmula de haversine com R = 6371 km.
- `arredondaCoord`: arredonda para 2 casas decimais. Toda coordenada enviada para fora passa por aqui.
- `direcaoTexto`: graus → 8 pontos cardeais em português (N, NE, L, SE, S, SO, O, NO).

### 3.3 Tempo

- `isoLocalParaMs(iso, offsetSeg)`: converte o horário local da Open-Meteo (`"2026-11-03T16:00"`) para epoch ms, usando `utc_offset_seconds`. Não depende do fuso do aparelho.
- `partesLocais(ms, offsetSeg)`: decompõe um instante em ano, mês, dia, hora, minuto, dia da semana e data ISO no fuso do local.
- `periodoDoDia(hora)`: devolve madrugada (<6), manhã (<12), tarde (<18) ou noite.

### 3.4 Validação de leituras e escolha de estação

- `leituraValida(variavel, valor)`: rejeita valores sentinela (9999, −9999, 999,9 e outros) e valores fora de `FAIXAS`. Por exemplo, a temperatura precisa estar entre −30 e 50 °C e a pressão entre 870 e 1085 hPa.
- `escolherFonte(fontes, variavel, lat, lon, agoraMs, idadeMaxMin)`:
  1. Para cada estação, calcula a distância no aparelho, a idade da leitura e se ela é válida. Uma leitura com mais de 15 min "no futuro" é recusada.
  2. Ordena as estações por distância.
  3. Devolve `{ escolhida, outras }`, com o motivo de descarte de cada outra estação ("leitura inválida" ou "leitura antiga").

### 3.5 Recortes por dia

- `indicesDoDia(horas, data, offsetSeg, aPartirMs)`: índices horários de uma data local. Com `aPartirMs`, descarta as horas já terminadas. Hoje usa só as horas restantes.
- `soma(serie, idx)` (interna): soma com regra de completude. Se faltar mais de 25% das horas, devolve `null`, para não subestimar o total.
- `resumoModeloDia(prev, modelo, idx)`: por modelo, calcula o total de chuva, a probabilidade máxima, a rajada máxima com hora e direção, o vento máximo, a mínima e a máxima.
- `membrosDia(ens, data, offsetSeg, aPartirMs)`: total diário de chuva e rajada máxima de **cada membro** de cada sistema de cenários. Os totais ficam também agrupados por sistema em `porModelo`, usado para comparar sistemas.

### 3.6 Avaliação do dia e confiança (`avaliarDia`)

Entradas: os resumos por modelo, os membros dos cenários e `ctx = { diaIndice, acerto, pesos, medicaoAgora, calibracao }`.

**1. Probabilidade de chuva (≥ 1 mm no dia)**, em ordem de preferência:

1. Com dois ou mais sistemas de cenários, cada um com 10 ou mais membros: a média das frações de membros com chuva **por sistema**. O UKMO (18 membros) pesa igual ao ECMWF (51), para nenhum sistema dominar só pelo número de membros.
2. Com um sistema só: a fração de membros com chuva.
3. Sem cenários: a fração de modelos determinísticos com chuva.

Em seguida, aplica `calibrarProb` se houver calibração local (seção 3.7). `probBruta` guarda o valor antes da calibração.

**2. Volume se chover.** Com cenários: quantis 10%, 50% e 90% dos membros molhados. Sem cenários: mediana ponderada, mínimo e máximo dos modelos.

**3. Confiança da chuva.** Começa com 3 pontos (alta) e perde pontos por motivos objetivos. Cada motivo vai para `motivos`, que é exibido ao usuário.

- Os sistemas de cenários diferem mais que 0,3 (−1) ou mais que 0,5 (−2).
- Com um sistema só: os modelos determinísticos contradizem os cenários (diferença de fração > 0,5): −1.
- Sem cenários: discordância entre os modelos (−1, ou −2 se a concordância for ≤ 60%).
- Horizonte: −1 a partir do 5º dia, −2 a partir do 8º.
- Acerto local de chuva abaixo de 60%, com 30 ou mais dias e estação a até 50 km: −1.
- Hoje, uma estação ou o radar medem chuva enquanto a previsão dava menos de 20%: −1.

**4. Confiança da rajada.** Dispersão entre os quantis 10% e 90% dos cenários, ou entre os modelos. Só rebaixa quando a rajada é relevante (classe moderada ou mais forte).

Pontos → nível: 0 ou 1 = baixa, 2 = média, 3 = alta. A confiança **geral** é a da chuva, salvo quando a rajada é relevante e tem confiança menor.

A confiança mede o quanto sistemas independentes concordam sobre a estimativa. Ela não mede se a chuva é certa: "30% com confiança alta" significa que todos os sistemas dizem cerca de 30%.

### 3.7 Aprendizado local e calibração com histórico

O painel aprende em duas camadas, que se somam (método completo e números em [CALIBRACAO.md](CALIBRACAO.md)):

1. **Histórico (ponto de partida).** `dados/calibracao.json`, gerado todo mês pelo GitHub Actions (`scripts/historico.mjs` + `scripts/calibrar.mjs`), compara anos de previsões passadas de cada modelo (Open-Meteo Previous Runs) com as medições da estação do INMET A884 Campo Bom. Traz o viés de máxima e mínima e o fator de rajada e vento por modelo, antecedência (1 a 5 dias) e estação do ano, mais os pesos relativos dos modelos. Cada correção só é marcada para uso (`usar: true`) se reduziu o erro fora da amostra.
2. **Aprendizado recente (refino).** O Worker guarda, todo dia, a previsão de cada modelo (de 1 a 5 dias antes) e a medição das estações.

A confiança de cada estimativa cresce com o número de dias:

```
c = n / (n + meia)        n = dias (ou casos) verificados; c = 0,5 quando n = meia
```

1. **Pesos dos modelos (`pesosModelos`).** Ponto de partida: `pesoInicial × (1 + c_h·(r_h − 1))`, em que `r_h` é o peso relativo do histórico (`pesosHistoricos`, erro de chuva, máxima e rajada) e `c_h = diasComuns / (diasComuns + 30)`. Depois, para cada modelo com 7 ou mais dias recentes, o erro relativo recente `r = média dos erros / erro do modelo` na chuva (piso de 0,5 mm) e na máxima (piso de 0,3 °C) ajusta esse ponto de partida: `base × (1 + c·(r − 1))`, com `meiaPesos = 30`. Tudo limitado entre 0,7 e 1,3.
2. **Viés de temperatura (`correcaoTemperatura`).** Média ponderada entre o viés recente (n dias) e o histórico (`viesHistorico`, peso `REGRAS.calibracao.forcaHistorico = 20`): `(n·recente + 20·histórico) / (n + 20)`. Sem histórico, o histórico vale 0 com peso `meiaVies = 10` (comportamento original). Antes de 7 dias recentes, vale só o histórico. Limitado a ±3 °C e **subtraído** da previsão.
   - Exemplo: histórico −1,5 °C (o modelo esfria demais) e 20 dias recentes com +0,5 °C: (20·0,5 + 20·(−1,5)) / 40 = −0,5 °C, ou seja, a previsão sobe 0,5 °C.
3. **Calibração da chance (`calibrarProb`).** Para cada faixa de 10% de chance prevista, o Worker calcula com que frequência choveu de fato. A chance é deslocada em direção a essa frequência, `p + c·(freq − p)`, com `c` por faixa (`meiaCalib = 10` casos). Só vale com 30 ou mais pares no total. (A Previous Runs não guarda cenários, então essa parte só existe no aprendizado recente.)

**Onde é aplicado: uma fonte única.** `recalibrar()` (app.js) recalcula `estado.prev` e `estado.ens` a partir das séries brutas (`estado.prevBruta`, `estado.ensBruto`) sempre que chega previsão, cenários, calibração ou aprendizado. Ela chama:

- `calibrarPrevisao(prev, { calib, aprendizado, refMs })`: por dia local de cada modelo, `correcaoTemperaturaDia` escolhe a correção de temperatura (hora a hora quando `calib.temperaturaHoraria` aprovou o modelo e a antecedência: viés de cada hora do dia + ajuste de máxima e mínima; senão, só máxima e mínima) e `prepararCorrecaoDia` a aplica a `temperature_2m` e à temperatura `current`; a máxima do gráfico é exatamente a máxima corrigida do dia. Desde a 1.22.0: o dia de hoje usa a tabela horária da antecedência 0 (`temperaturaHoraria(..., hoje)`; sem ela no arquivo, a da véspera); com tabela horária aprovada o aprendizado recente do Worker não entra na temperatura; e a máxima e a mínima do histórico são a maior e a menor leitura horária do dia (motivos e números em CALIBRACAO.md, 4.6). Multiplica `wind_gusts_10m` e `wind_speed_10m` pelo fator histórico. Passa o total de chuva de cada dia por `mapearChuva` (tabela de quantis `calib.modelos[m].chuvaQuantis`) e escala as horas na mesma proporção (`calibrarChuvaSerie`). A antecedência de cada dia é a distância até o dia da busca, mínimo 1, máximo 5.
- Ainda em `calibrarPrevisao`, `umidadeESensacao` corrige `dew_point_2m` (viés horário `calib.orvalhoHorario`, quando aprovado) e refaz `relative_humidity_2m` e `apparent_temperature` com temperatura, orvalho e vento corrigidos, pela fórmula `sensacaoTermica` (Steadman/BoM, à sombra), a mesma da sensação medida. Vale também sem calibração (fora dos 50 km), para a sensação ter sempre a mesma fórmula.
- `calibrarEnsemble(ens, calib, refMs, offset)`: aplica a tabela de chuva e o fator de rajada aos membros dos cenários, usando o modelo determinístico de mesma origem (`CALIBRACAO_ENSEMBLE`). A chance de chuva dos cenários já sai da série corrigida.
- Depois, `ancorarTemperatura` ajusta as próximas horas pela medição de agora (seção sobre ancoragem).
- `extremosComMedicao(temperaturas, horas, idxDia, leituras)` (1.22.0): máxima e mínima de um dia em que cada hora entra com a leitura da estação a até 30 min dela, quando existe e é válida (`leituraValida`), e com a previsão nas demais (horas futuras, já ancoradas, ou falha da estação). Devolve também quantas horas vieram de leitura. Usada só para hoje.

Todas as telas (primeira tela, gráficos, Semana, comparação, pressão) leem `estado.prev` e `estado.ens`, então herdam a mesma correção e nunca se contradizem. `analisarDia` não aplica nenhuma correção própria.

As duas camadas só valem a até 50 km da estação onde foram medidas (`calibracaoAplicavel` e `aprendizadoLocal`).

### 3.8 Temperatura no padrão europeu (ECMWF)

Implementado em `app.js` (`MODELO_TEMP = 'ecmwf_ifs'`):

- **Mínima e máxima do dia** (`analisarDia`): a do ECMWF IFS, lida da série já corrigida (3.7). Se o IFS não tiver dado, entra a mediana ponderada dos demais modelos. `tminFaixa` e `tmaxFaixa` guardam o intervalo entre os modelos, como informação de dispersão.
- **Temperatura por hora** (`tempHora` e `serieTemp`): o valor horário do IFS, já corrigido. Se faltar, a mediana ponderada dos modelos.
- **Temperatura "agora"** (`renderAgora`), em ordem de preferência:
  1. A medição da estação mais próxima, a até 25 km e com até 2 h, levada até o minuto atual (`temperaturaAgora`, desde a 1.5.1). O INMET publica com 40 a 70 min de atraso; o valor é a previsão sem ancoragem (`estado.prevSemAncora`) interpolada entre as horas para este minuto, mais a diferença entre medição e previsão no horário da leitura, que cai linearmente a zero em `REGRAS.ancoragem.horas` (a mesma regra de `ancorarTemperatura`). No instante da leitura o valor é a própria medição. Atualizado a cada minuto pelo relógio de `agendar`. A sensação de agora usa essa temperatura com o vapor e o vento da leitura. No bloco "Medições agora", temperatura e sensação continuam sendo as da leitura, com a nota "agora cerca de X°" quando a diferença passa de 0,5 °C. Sem ancoragem válida, fica a leitura pura.
  2. O campo `current` do IFS, em resolução de 15 min, corrigido.
  3. A mediana ponderada dos `current` dos modelos.
  4. A hora cheia mais recente.

Chuva continua usando a combinação ponderada dos três modelos, sem correção de volume (motivo em CALIBRACAO.md). Rajada e vento usam a mesma combinação, sobre as séries já corrigidas.

### 3.9 Demais funções

- `palavraOcorrencia(p)` e `respostaChuva(p)`: convertem a probabilidade em texto ("provável" → "Vai chover", e assim por diante).
- `classeRajada(kmh)`: aplica as classes de `rajadaClasses`.
- `probLimites(resumos, membros)`: fração de membros (ou de modelos) acima de cada limite de `limitesSemana`.
- `horasProvaveisDeChuva(prev, idx, modelos)`:
  1. Calcula a probabilidade por hora (mediana de `precipitation_probability`, ou a fração de modelos com 0,2 mm ou mais).
  2. Com pico de 0,3 ou mais, procura o **maior bloco contínuo** acima de `max(0,4; 0,8 × pico)`, pela soma das probabilidades.
  3. Esse bloco é a janela "mais provável" mostrada ao usuário.
- `fraseDoDia(av, janela, offsetSeg)` e `periodosTexto`: montam a frase principal ("Chuva possível à tarde, com rajadas moderadas").
- `horizonteDivergencia(prev, modelos)`: o primeiro bloco futuro de 6 h em que os modelos divergem na chuva (> max(5 mm; 0,6 × mediana)) ou na rajada (> 25 km/h).
- `consensoHorario(prev, variavel, modelos)`: séries de mediana, mínimo e máximo por hora entre os modelos.
- `condicaoCeu(cobertura, dia, probChuva)`:
  1. Calcula a cobertura média das horas de dia (ou de todas as horas, se não houver horas de dia).
  2. Classifica pelos limites de `REGRAS.ceu`.
  3. Combina com a probabilidade de chuva ("Nublado com chuva", "pode chover") e ajusta o texto para a noite.

### 3.10 Pressão atmosférica

Funções puras em `analise.js`, com limites em `REGRAS.pressao`:

- `variacaoSerie(serie, horas, toleranciaMin)`: diferença entre a leitura mais recente e a leitura mais próxima de `horas` antes dela. Se nenhuma leitura estiver a até `toleranciaMin` do instante alvo (40 min para 3 h e 90 min para 24 h), devolve `null` e nada é estimado.
- `classeTendenciaPressao(delta3h)`: termos de tendência de 3 h do Met Office e da OMM. Estável abaixo de 0,1 hPa; devagar de 0,1 a 1,5; sem adjetivo de 1,6 a 3,5; rápido de 3,6 a 6,0; muito rápido acima de 6,0.
- `avaliarPressao({ atual, d3, d24, prev })`: soma pontos de sinal de chuva.

  | Critério | Pontos |
  |---|---|
  | Queda acima de 3,5 hPa em 3 h | +2 |
  | Queda de 1,6 a 3,5 hPa em 3 h | +1 |
  | Subida de 1,6 hPa ou mais em 3 h | −1 |
  | Queda de 6 hPa ou mais em 24 h | +1 |
  | Variação prevista em 12 h ≤ −4 hPa / ≥ +4 hPa | +1 / −1 |
  | Pressão abaixo de 1008 hPa / acima de 1020 hPa | +1 / −1 |

  Os pontos viram o sinal: 3 ou mais = forte; 2 = moderado; 1 = fraco; 0 = nenhum; negativo = firme.
- `leituraPressao(avPressao, prob)`: o texto final. **Regra de não conflito:** a referência é sempre a chance de chuva principal do dia (`analisarDia(...).av.prob`, a mesma da primeira tela, já calibrada). A pressão só confirma ou explica essa previsão.

  | Pressão | Previsão principal | Leitura mostrada |
  |---|---|---|
  | Indica piora | Chuva possível ou provável (≥ 40%) | "Confirma a chuva prevista" |
  | Indica piora | Sem chuva (< 40%) | "Mudança no tempo, sem chuva prevista" (mais nuvens ou vento) |
  | Estável ou subindo | Chuva possível ou provável | "Pressão sem sinal de mudança": a chuva prevista não depende de queda de pressão (por exemplo, pancadas de calor) |
  | Subindo ou alta | Sem chuva | "Tempo firme" |

  O teste `pressão nunca contradiz a chance de chuva principal` percorre combinações de pressão e de chance e garante que a pressão nunca anuncia chuva quando a previsão não tem chuva, nem tempo firme quando a previsão tem chuva.

Em `app.js`, `painelPressao(pr)` monta o destaque no topo do bloco "Medições agora":

1. **Medição.** Usa a série da estação escolhida por `escolherFonte` para `pressao`. O INMET reduz a pressão da estação ao nível do mar pela fórmula barométrica (seção 9.2); o METAR informa a pressão ao nível do mar.
2. **Previsão.** Usa `pressure_msl` do ECMWF IFS, ou a mediana dos modelos quando ele falta. A variável é a pressão reduzida ao nível do mar, em hPa, conforme a documentação da Open-Meteo. Se a leitura medida tiver até 2 h, a série prevista é **ancorada**: deslocada pela diferença entre a medição e o valor previsto para agora. Assim, a menor pressão prevista e o gráfico ficam na mesma referência da estação. As variações não mudam com isso.
3. **Tendências.** As de 3 h e 24 h vêm da série medida. Sem série medida, vêm da previsão, e a tela avisa.
4. **Exibição.** Mostra o valor e a tendência, a variação nas últimas 3 h e 24 h, a variação prevista nas próximas 12 h e a menor pressão nas próximas 24 h, com horário. Depois vem a leitura coerente com a previsão e os motivos. Por fim, um gráfico com as últimas 24 h medidas (linha cheia com pontos) e as próximas 24 h previstas (tracejada), e a explicação em "Como é calculado".

---

## 4. `js/dados.js`: rede e normalização

### 4.1 Camada de rede

- `buscarJson(fonte, url, opcoes)` faz uma nova tentativa após 1,5 s, só em falha de rede ou tempo esgotado.
- `buscarJsonUmaVez(...)`:
  - Verifica a espera por fonte (`emEspera`) e se o aparelho está online.
  - Faz `fetch` com `AbortController` (timeout padrão de 15 s), `credentials: 'omit'`, `referrerPolicy: 'no-referrer'` e `cache: 'no-store'`.
  - Em resposta 429 ou 5xx, aplica **backoff exponencial por fonte** (`aplicarEspera`): 2, 4, 8… até 60 min, persistido em `localStorage` (`espera:<fonte>`).
  - Limita o tamanho da resposta (`maxBytes`), valida o JSON e trata `{ error: true }` da Open-Meteo.
- `ErroFonte(fonte, tipo, detalhe)` é o erro tipado. Os tipos são `rede`, `tempo`, `limite`, `servidor`, `http`, `tamanho`, `formato`, `api` e `offline`.
- `salvarCache` e `lerCache` gravam `{ salvoEm, dados }` no Cache Storage `painel-dados-v1`, na chave sintética `/__dados/<chave>`. A gravação não acontece depois de "Apagar dados".

### 4.2 Previsão determinística

- `urlPrevisao(lat, lon)`: uma única chamada com os três modelos mais o GFS (só para o índice UV diário). Pede as variáveis horárias de `VARS_HORA`, as diárias de `VARS_DIA`, `current=temperature_2m`, `past_days=1` e `forecast_days=16`.
- `normalizarPrevisao(j)` devolve:
  ```
  { lat, lon, elevacao, fuso, offset, horas: [ms],
    modelos: { [m]: { vars: { [variavel]: [valor|null] }, ausentes: [], ate: ms } },
    diario: { datas, nascer, por, uvMax },
    atual: { ms, temp: { [m]: valor }, geral } }
  ```
  Com vários modelos, a Open-Meteo devolve as chaves com sufixo (`temperature_2m_ecmwf_ifs`). Uma série totalmente nula conta como variável ausente.

### 4.3 Cenários (ensemble)

- `MODELOS_ENSEMBLE`: ECMWF ENS (51 membros), ECMWF AIFS ENS (51) e UKMO MOGREPS-G (18).
- `urlEnsemble` faz uma chamada por sistema, para as chaves virem sem sufixo de modelo. `normalizarEnsemble` reconhece `precipitation_memberNN` e `wind_gusts_10m_memberNN` por expressão regular.
- `buscarEnsemble` roda os três em paralelo e devolve `{ ens, erros }`. A falha de um sistema não derruba os outros.

### 4.4 Outras fontes

- `buscarCidades(nome, { signal })`: geocodificação da Open-Meteo (`/v1/search` com `name`, `count=20`, `language=pt`, `format=json`), com a consulta limitada a 60 caracteres. Com 2 letras a API só casa nomes exatos; a partir de 3 faz busca aproximada. A resposta passa por `normalizarResultados` (seção 5.9). O `signal` cancela a chamada quando a pessoa continua digitando: `buscarJsonUmaVez` aceita um `AbortSignal` externo e lança `ErroFonte` do tipo `cancelada`, que não é repetida.
- `apagarCache(chave)`: remove uma entrada do cache de dados (usada pelos instantâneos por local).
- `worker(rota, params)`: chamada às rotas fixas do Worker. `workerConfigurado()` valida a URL do Worker em `config.js`.
- `buscarAlertasDireto` e `buscarObservacoesDireto`: alternativas sem Worker (INMET direto, quando o CORS permite).
- `buscarEnso`: tenta o Worker. Se falhar, lê `dados/enso.json`, publicado no próprio Pages.
- `buscarCalibracao`: lê `dados/calibracao.json` do próprio Pages (sem Worker) e confere `versao` e os campos básicos. É buscada com o mesmo intervalo do acerto (1 vez por dia) e guardada no cache local.
- `buscarRadar`: lê `weather-maps.json` da RainViewer. Valida o host (`*.rainviewer.com`) e o formato dos caminhos dos quadros antes de usá-los.
- `pixelDoPonto(lat, lon, z)`: projeção Web Mercator → tile (x, y) e pixel dentro do tile de 256 px.
- `buscarChuvaRadar(lat, lon)`:
  1. Baixa o tile do quadro mais recente no zoom 7 (cerca de 1,2 km/pixel) e o desenha em `OffscreenCanvas`.
  2. Conta os pixels com alfa > 40 num quadrado de 5 × 5 em volta do ponto.
  3. Com 3 ou mais pixels com eco, conclui que está chovendo.

### 4.5 Grade do mapa

- `GRADE = { n: 11, passo: 0.4 }`: 121 pontos espaçados de 0,4° (cerca de 40 km), centrados na coordenada arredondada. `pontosGrade` devolve os pontos com a linha 0 ao norte e a coluna 0 a oeste.
- `buscarGradeMapa` faz **uma** chamada multiponto à Open-Meteo e devolve campos alinhados com os pontos:
  - `temp`, `nuvens`, `vento`, `rajada` e `direcao`: valores atuais.
  - `chuva24`: soma das próximas 24 h, exigindo pelo menos 20 horas válidas.
  - `tmax5` e `tmin5`: extremos dos próximos 5 dias.

  Cada valor passa por um filtro de faixa (`num`).

---

## 5. `js/app.js`: orquestração e telas

### 5.1 Localização

- `localizarGps(silencioso, recente)`:
  - Chama `getCurrentPosition` com `timeout` de 9 s.
  - Uma **trava de 12 s** encerra a espera mesmo se o navegador não chamar nenhum retorno (caso observado no iOS com o app na tela inicial). A flag `feito` garante uma única resolução.
  - Sem GPS, usa o último local salvo. Se não houver nenhum, usa o centro de Campo Bom.
- `permissaoGps()` lê o estado da permissão pela Permissions API sem abrir o pedido (teto de 1 s; `null` sem a API).
- `localizarSozinho()` é o GPS automático (abertura, volta ao app, rodada de 10 min): só roda com permissão concedida ou sem local salvo.
- `definirLocal(l)` grava em `localStorage` só a coordenada arredondada (e o `id` do GeoNames, quando houver) e devolve se o local mudou. Com origem `gps`, `lembrarGps` guarda o último ponto em `pref:ultimoGps` e apaga os dados salvos do ponto anterior.
- `configurarLocal()` cria as abas de cidade e a janela "Escolher local" (`criarLocais`, seção 5.9) e liga os retornos:
  - `escolherCidade(c)` marca a escolha da sessão e chama `trocarLocal`.
  - `usarLocalizacaoAtual()` (aba "Aqui"): mostra na hora o último ponto do GPS com os dados salvos dele, confirma a posição e, se a coordenada arredondada mudou, troca os dados de novo. Pela aba (`pedir: false`) a confirmação passa por `localizarSozinho`, então sem permissão guardada o ponto já obtido é reaproveitado e o pedido do sistema não reaparece a cada troca de aba; pela linha "Sua localização atual" da janela de locais (`pedir: true`) chama `localizarGps` sempre.
- `trocarLocal(l)`: `definirLocal`, `carregarInstantaneo` e `atualizar({ forcar: true })`.

#### Dados salvos por local (instantâneos)

- Chave: `previsao@<lat>,<lon>` e `ensemble@<lat>,<lon>` no Cache Storage, com a coordenada arredondada (`chaveLocal`).
- Só a posição do GPS e as favoritas guardam instantâneo (`guardaInstantaneo`). Tirar uma favorita apaga o dela.
- `carregarInstantaneo()` descarta medições, radar, cenários e ancoragem do local anterior. Se houver instantâneo com menos de `CONFIG.locais.idadeMaxSalvoH` (12 h), ele vai para a tela com o aviso "Mostrando dados salvos enquanto atualiza". Sem ele, `estado.trocando = true`: a tela fica esmaecida (`main[aria-busy]`), a temperatura do topo é apagada e `renderTudo` só desenha quando a previsão nova chega. Se ela falhar, as outras abas são esvaziadas, para nada do local anterior ficar na tela.
- `atualizar` guarda a chave do local no início e descarta as respostas (previsão, cenários, medições, radar) que chegam depois de uma troca (`aqui()`). Assim, duas trocas rápidas nunca misturam locais.
- `preCarregarLocais()`: depois da primeira tela e de cada `atualizarTudo`, em tempo ocioso, renova uma favorita por vez quando a previsão salva passa de `CONFIG.locais.preCarregarPrevisaoMin` (30 min) ou os cenários de `preCarregarCenariosMin` (120 min). Só com a página visível e com internet. Com isso, trocar de aba de cidade é instantâneo (medido: 35 a 75 ms no teste com Playwright, sem esmaecer).

### 5.2 Análise por dia

- `pesosAtuais()` monta, a partir de `aprendizadoLocal()`, o mapa `{ dias, maeChuva, maeTmax }` com antecedência de 1 dia e chama `pesosModelos`.
- `acertoCtx(diaIndice)` calcula a taxa de acerto de chuva (mediana entre os modelos) na antecedência correspondente, o número de amostras e a distância até a estação.
- `analisarDia(data, diaIndice, desdeAgora)` junta tudo:
  - os resumos, os membros e `avaliarDia`;
  - a janela provável de chuva;
  - o pico da rajada (mediana horária, com direção pela **média vetorial**, `direcaoMedia`);
  - a mínima e a máxima no padrão ECMWF (3.8); hoje, com o que a estação já mediu no dia (`leiturasDeHoje` + `extremosComMedicao`, 1.22.0), em cada modelo, então a faixa entre modelos segue a mesma regra, e a sensação máxima não fica abaixo de uma máxima medida a partir de 15 °C;
  - os limites da Semana.

  O resultado é memorizado em `cacheDias`, com chave pela data e pelos instantes de cada fonte, até 60 entradas.
- `medicaoChuvaAgora()`: há chuva agora se uma estação a até 25 km mediu 0,2 mm ou mais (leitura de até 90 min) **ou** se o radar tem eco num quadro de até 20 min.

### 5.3 Primeira tela (`renderPrimeira`)

Mostra a data, a temperatura agora, o ícone do céu (`iconeCeu`, em SVG), a mínima, a máxima, a chance e a rajada (`blocoRajada`, desde a 1.11.0 dentro do resumo: valor do consenso, direção e hora do pico), a resposta "Vai chover", o volume e a janela. Abaixo do resumo, o cartão de risco de temporal (`cartaoTemporal`), só com risco moderado ou alto. O **radar de tempestade** (seção 5.3.1) fica nos detalhes de Hoje, logo acima do mapa. Por fim, o gráfico horário com três modos. O modo inicial vem de `graficoInicial` (`analise.js`): Chuva quando a chance de chuva do dia é de 15% ou mais (`REGRAS.ocorrencia.poucoProvavel`, o mesmo limite que tira o resumo do "Não deve chover") ou quando chove agora ou há chuva chegando; Temperatura abaixo disso, para a tela não abrir num gráfico vazio. A escolha feita à mão vale até fechar o app e só para aquele dia e aquele local (`estado.modoGrafico`, chave `local|data`, desde a 1.13.1): ao trocar de cidade ou virar o dia, o gráfico volta ao padrão da regra. A sensação máxima só aparece quando difere da máxima em 2 °C ou mais. No computador (1100 px ou mais), a primeira tela vira duas colunas: resumo e cartão de risco à esquerda, gráfico à direita.

- **Chuva** (`graficoChance`):
  - A chance por hora vem de `chanceHoraria(ms)`: a fração de **todos** os membros de cenários com 0,2 mm ou mais na hora, se houver 10 ou mais. Sem isso, a mediana de `precipitation_probability` dos modelos.
  - `tetoDoDia`: a chance de uma hora nunca passa a chance principal do dia (calibrada, 1 mm ou mais no total). Vale para o gráfico, a tabela de horas e os períodos de amanhã, que assim nunca mostram mais chance do que o cartão do dia. Chuva medida ou vista no radar entra depois do teto (e o dia já sobe junto nesses casos).
  - Se está chovendo agora (medido), a barra da hora atual vira 100%, em cor de medição.
  - O eixo vertical vai de 0 a `TETO_CHANCE` = 115%, com marcas a cada 20%. A folga evita que as barras cheias encostem no topo.
- **Temperatura** (`graficoTemperatura`): a série do ECMWF. O eixo vai de pouco abaixo da mínima a pouco acima da máxima, em passos de 2, 3 ou 5 °C conforme a amplitude, com pelo menos dois passos.
- **Céu**: a Faixa do Céu (`faixa.js`).

`barrasComEixo({...})` é o componente genérico de barras:

- Cada hora é um `<button>` com `aria-label` descritivo.
- Linhas-guia nas marcas do eixo e uma linha tracejada (`.gb-agora`) na altura do valor da hora atual.
- O valor exato só aparece na linha `.chance-info` (com `aria-live`) ao tocar num horário.
- A barra da hora atual recebe `gb-atual` (um ponto embaixo).

`chuvaRestante()` calcula quanto ainda deve chover no episódio atual:

1. Soma a mediana ponderada horária desde agora, contando só a fração restante da hora atual.
2. Para na primeira hora com menos de 0,1 mm, com janela máxima de 12 h.
3. Abaixo de 0,2 mm no total, devolve `{ fraca: true }`.

### 5.3.1 Radar de tempestade (`secaoTempestade`, 1.11.0; nos detalhes de Hoje desde a 1.13.0)

Pedido do Gustavo: um bloco fixo logo abaixo do resumo de hoje que sempre mostre possíveis temporais se aproximando. Ele junta o que é **medido** (radar) e o que é **previsto** (modelos e INMET), sem contradizer o resto da tela.

**Leitura do radar (`js/dados.js`).**
- `dbzDoPixel(r, g, b, a)`: converte a cor de um pixel da paleta 2 da RainViewer ("Universal Blue") na refletividade exata em dBZ, pela tabela oficial de cores (`rainviewer_api_colors_table.csv`, conferida em 2026-11-25). Os tiles são pedidos sem suavização (`0_0`), então as cores são as da tabela: de -10 a 14 dBZ, bege com um alfa por valor (`DBZ_ALFA`); de 15 a 64 dBZ, uma cor opaca por valor (`DBZ_OPACO`); 65 ou mais, branco.
- `gradeRadar` passou a devolver também `dbz`: a refletividade máxima em células de 2 x 2 pixels (256 x 256 células, cerca de 4 km no RS) do mesmo mosaico 2 x 2 de zoom 6 já usado pela chuva chegando. Nenhuma requisição a mais.
- `buscarChegadaChuva` devolve, além da chegada da chuva: `tempestades` (`celulasTempestade`), `movimento` (velocidade e rumo dos ecos, o mesmo vetor da chuva chegando, só quando as medidas de 30 e 60 min concordam) e `mapa` (a grade de dBZ, para o desenho). Se um núcleo forte chega antes do que a regra da chuva chegando encontrou, a chegada da chuva passa a ser a dele: a tela nunca diz "tempestade chegando" e "não deve chover" ao mesmo tempo.

**Núcleos (`celulasTempestade`, `classeNucleo`, em `js/analise.js`).** Limites em `REGRAS.tempestade`:
- células com 40 dBZ ou mais viram núcleos por vizinhança de 8; classe pela refletividade máxima: 40 dBZ chuva forte, 45 dBZ tempestade (convecção, em geral com raios), 55 dBZ tempestade forte (granizo possível);
- descarta núcleos menores que 30 km² (salvo acima de 50 dBZ) e além de 250 km;
- distância = célula do núcleo mais perto do local; direção = centro do núcleo ponderado pela refletividade linear (Z);
- chegada: cada célula segue o movimento medido; a chegada é o primeiro instante em que alguma passa a até 10 km do local, dentro de 3 h. Tendência: sobre o local, chegando, passando ao lado ou se afastando (cosseno entre o movimento e a direção ao local). Sem movimento medido, só a posição.

**Risco.** `riscoTemporal` ganhou `nucleoRadar`: um núcleo de tempestade sobre o local ou chegando em até 2 h leva o risco de hoje a pelo menos moderado (forte: alto). O aviso do INMET continua prevalecendo; o radar só pode subir o nível. Com isso o fundo do resumo, o cartão e o bloco ficam coerentes.

**Posição e tela (1.13.0).** Pedido do Gustavo em 25/11/2026: o radar fica colado logo acima do mapa, mais para baixo na tela (antes ficava abaixo do resumo), maior, e deve dizer quando a tempestade tende a vir para o local. Hoje é uma seção dos detalhes de Hoje (`secaoTempestade`, chamada em `renderHojeDetalhes` logo antes da seção do mapa). No alto da tela, Hoje voltou a mostrar o cartão de risco de temporal (`cartaoTemporal`) só com risco moderado ou alto, como nos outros dias; o radar continua entrando nesse risco (`nucleoRadarHoje`). A seção mostra, de cima para baixo:

1. o veredito (`fraseNucleo` do núcleo principal de `tempestadeAgora`): "Tempestade vindo para cá: chega por volta das 19:32", "Tempestade se aproximando", "Tempestade a 110 km a sul" ou "Nenhuma tempestade até 250 km";
2. o radar desenhado (`desenharRadarTempestade`): 250 km em volta, norte para cima, anéis de 50, 100 e 200 km com a distância escrita, pontos cardeais, cada núcleo com o número da lista e a seta do caminho previsto para a próxima hora (cheia quando vem para o local ou se aproxima; tracejada quando passa ao largo ou se afasta). Até 340 px de largura no celular e 400 px ao lado da lista a partir de 760 px; redesenhado por `ResizeObserver` quando muda de tamanho;
3. a lista numerada dos núcleos (até `MAX_NUCLEOS_LISTA` = 4; o resto fica no detalhe): classe e posição, o que faz em relação ao local e a evolução;
4. o movimento geral da chuva e o risco previsto para hoje e amanhã (`riscoPrevisto`, o mesmo `avaliarRisco` dos cartões);
5. a legenda das cores (as classes `.rt-c-*` repetem `COR_DBZ`), o botão "Detalhes e como funciona" (`detalheTempestade`) e a nota "RainViewer · horário do quadro".

**Tendência e evolução de cada núcleo (1.13.0, `celulasTempestade`).**
- `chegando` ("vindo para cá"): o caminho de alguma célula passa a até `localKm` (10 km) do local em até `horizonteMin` (3 h); `chegaMin` dá a hora.
- `aproximando` ("se aproximando"): não atinge o local, mas passa a até `pertoKm` (40 km) e mais perto do que está agora; `passaKm` e `passaMin` dão a menor distância e a hora ("passa a 30 km por volta das 20:39").
- `passando` ("passando ao largo") e `afastando`: o resto, pelo cosseno entre o movimento e a direção ao local.
- `evolucao`: compara a refletividade máxima do núcleo com a máxima em volta de onde ele estava no quadro de 30 minutos antes (posição recuada pelo movimento medido, com folga de `evolucaoBuscaKm`): `nova` ("formou-se há pouco", não havia 40 dBZ ali), `intensificando` ou `enfraquecendo` (diferença de `evolucaoDbz`, 5 dBZ, ou mais) ou `estavel`. O quadro de 30 minutos já era baixado para medir o movimento: nenhuma requisição a mais.
- `leste` e `sul`: centro do núcleo em km a partir do local, para o marcador no desenho.

**O que é medido e o que é estimativa.** Medido: a refletividade de cada quadro (composição de radares da RainViewer, quadros de 10 minutos, lida pela tabela oficial de cores) e o deslocamento dos ecos nos últimos 30 e 60 minutos. Estimativa: a hora de chegada e o caminho, que supõem que o núcleo mantém a direção e a velocidade da última hora (todos os núcleos usam o mesmo movimento médio dos ecos), e a classe "tempestade", que é uma leitura da refletividade. O radar não vê raios nem confirma granizo. Não há fonte aberta e gratuita de descargas elétricas em tempo real com cobertura do RS que o app possa ler direto; o GLM do GOES-19 (NOAA) é público, mas vem em arquivos NetCDF que precisam de processamento num servidor.

### 5.3.2 Pré-carregamento e navegação instantânea (1.12.1)

Pedido do Gustavo: tudo o que é pesado deve ser pré-carregado, para a navegação ficar extremamente rápida. O que já existia: a fila ociosa de `renderTudo` desenha todas as abas depois da primeira tela, `preCarregarLocais` renova as cidades favoritas e `preCarregarGlobo` baixa o código do Globo. O que a 1.12.1 acrescenta, com a medição feita antes e depois (Chromium, celular de 390 px com a CPU 4 vezes mais lenta, tempo do toque até a tela pintada):

- **Abas escondidas com a largura real** (`app.css`, `.aba[hidden]:not(.aba-globo)`): em vez de `display: none`, altura zero, invisíveis e fora da leitura de tela. Antes, os gráficos nasciam com largura zero e eram todos redesenhados pelo `ResizeObserver` quando a aba abria (uma tarefa de 60 a 80 ms depois do toque). Agora nascem no tamanho certo na fila ociosa. Abrir Amanhã foi de 101 para 28 ms; Modelos, de 80 para 21 ms; sem tarefa longa depois.
- **Mapa montado antes de aparecer** (`js/mapa.js`): o `IntersectionObserver` de `secaoMapa` observa a seção com margem enorme, então o mapa (Leaflet, mapa base e o quadro mais recente do radar) é montado num momento ocioso assim que a aba Hoje está aberta, e não quando a pessoa rola até ele. `preCarregarMapa(lat, lon)` baixa o Leaflet e a grade das camadas (temperatura, vento, nuvens; guardada por 10 min), para trocar de camada sem esperar a rede. Com a economia de dados do aparelho ligada (`navigator.connection.saveData`), vale o comportamento antigo.
- **Dia da Semana em duas etapas** (`abrirDia`): o resumo do dia e a troca de aba acontecem no quadro do toque; gráficos e tabelas (`renderDiaDetalhes`) entram logo depois da pintura. O código no toque caiu de cerca de 62 para 30 ms no celular lento.
- **Módulos pedidos de uma vez** (`index.html`, `<link rel="modulepreload">`): o navegador não descobre mais os módulos em cascata na abertura.

`test/e2e/telas.mjs` confere que o mapa está montado sem rolagem e que uma aba escondida tem largura. Não medido em aparelho real: os números são do Chromium com CPU limitada, não de um iPhone.

### 5.3.3 Nada travando: fila em etapas e abertura pelo cache (1.12.3)

Pedido do Gustavo: nada pode travar, no computador e no iPhone, e tudo o que as telas precisam deve ser carregado ao entrar. O app já pedia todas as fontes em paralelo na abertura (`atualizar`) e desenhava todas as abas na fila ociosa. A medição (Chromium, 390 px, CPU 4 vezes mais lenta) mostrou onde ainda travava e o que mudou:

- **Fila em etapas** (`filaRender`, `rodarEtapa`, `depois`, em `js/app.js`): antes, cada aba era uma tarefa só (Hoje 107 ms, Modelos 124 ms, El Niño 80 ms no celular lento), e a tela era redesenhada duas vezes na abertura. Agora cada aba é uma lista de etapas curtas: a primeira monta a estrutura e registra as partes pesadas com `depois(fn)` (gráficos, tabela de acerto, meteograma, previsto x medido, mapa). A fila roda uma etapa por momento ocioso; a maior etapa medida ficou em 41 ms. Se a pessoa abre a aba antes da vez dela, `renderPendente` roda de uma vez tudo o que falta dessa aba. Fora da fila, `depois` roda na hora.
- **Espera o gesto terminar** (`ocioso`): durante toque, rolagem, roda do mouse ou tecla, a fila espera 200 ms sem gesto (no máximo 800 ms, para não deixar parte da tela em branco). O Safari do iPhone não tem `requestIdleCallback`; lá, cada etapa roda depois de um quadro pintado (antes, as abas rodavam em sequência com 30 ms de intervalo).
- **Leque dos cenários** (`renderModelos`): os três quantis por hora saem de uma ordenação só (eram três), e cada gráfico é uma etapa.
- **Mapa reaproveitado** (`estado.mapa`): se o local, o tema e as estações não mudaram e o mapa tem menos de 5 minutos, redesenhar a tela não refaz o Leaflet nem pede os quadros de novo. Depois de 5 minutos ele é refeito, para o radar não ficar velho.
- **Faixa do céu** (`js/faixa.js`): o `ResizeObserver` só redesenha quando a largura muda (cada faixa era desenhada duas vezes).
- **Abertura pelo cache** (`sw.js`): os arquivos guardados na instalação (`ARQUIVOS`) são servidos do cache sem esperar a rede. Antes era rede primeiro, com até 4 s de espera por arquivo em conexão ruim. No teste com 3 s de atraso por arquivo, reabrir o app foi de 7,1 s para 0,06 s. A versão nova continua chegando sozinha: cada versão muda `VERSAO`, o navegador instala o `sw.js` novo, que guarda todos os arquivos num cache novo, e o app recarrega uma vez (`controllerchange`). Por isso **toda mudança em arquivo do app precisa mudar `VERSAO` no `sw.js`**; sem isso, quem já tem o app instalado não recebe a mudança. O resto do mesmo domínio (código e dados do Globo) continua rede primeiro.

Rolagem: nenhuma aba teve quadro acima de 34 ms no teste, antes ou depois. Dados por abertura: pela amostra gravada, as fontes de uma abertura completa (previsão, cenários, Worker, radar) somam cerca de 0,65 MB sem compressão, perto de 0,2 MB como trafegam (comprimidas), mais os quadros do mapa. Não medido em iPhone real.

### 5.4 Hoje: detalhes (`renderHojeDetalhes`)

A ordem é:

1. Próximas horas.
2. Medições agora (`instrumentos`), com a pressão atmosférica em destaque no topo (`painelPressao`, seção 3.10).
3. **Previsto x medido.**
4. Mapa.
5. Hora a hora (meteograma, um gráfico por vez).
6. Fontes de dados.

- `previstoMedido(s)` mostra três gráficos sincronizados: temperatura (prevista pelo ECMWF), chuva acumulada e rajadas. A linha tracejada é a previsão e a linha cheia com pontos é a medição. A medição de cada hora é a leitura a até ±30 min. Na chuva acumulada, uma hora sem leitura interrompe a linha medida, para não somar lacunas como zero. Sem histórico de medições, a seção não aparece.
- `meteograma(...)`: gráficos de várias variáveis com zoom por pinça, usando `PAINEIS`.
- `estadoFontes()`: lista curta de onde vem cada dado e como é calculado, mais uma linha de situação ("Sem resposta agora: …" ou "Todas as fontes responderam").

### 5.5 Outras abas

- **Amanhã** (`renderAmanhaDetalhes`): a mesma primeira tela, com `desdeAgora = false`, mais a tabela por modelo (`tabelaModelosDia`) e o índice UV (`textoUv`).
- **Semana** (`renderSemana`): um dia por linha com resumo, números e confiança, sem fontes nem tabela de modelos, e só dois gráficos de tendência (temperatura e rajada). Desde a 1.11.0 o gráfico de chuva diária (mediana sem condição, que mostrava 0 mm ao lado de "4 mm" na lista), a faixa provável e a tabela de limites saíram da Semana; as duas tabelas foram para a aba Modelos.
- **Tabela de limites coerente** (`limitesCoerentes`, 1.11.0): a chance de passar de 1 mm é a própria chance do dia (calibrada); 10 e 30 mm mantêm a proporção dos cenários em relação a 1 mm. Antes, a tabela mostrava a fração bruta dos cenários (ex.: 43%) ao lado da chance calibrada do dia (26%).
- **Dia** (aba `dia`, fora da barra; desde a 1.8.3). Tocar num dia da Semana chama `abrirDia(data)`: o dia de hoje vai para a aba Hoje e o de amanhã para a aba Amanhã. Os outros abrem o mesmo painel da Amanhã para aquele dia: `renderPrimeira` com `diaIndice` e `renderDiaDetalhes(alvo, data, diaIndice, id)`, a mesma função que a Amanhã usa.
  - A tela abre mesmo nos dias distantes; a imprecisão aparece na confiança, calculada com o `diaIndice` real.
  - O botão "Semana" (`[data-voltar-semana]`) volta, e a barra mantém Semana marcada.
  - Deslizar passa para o dia seguinte ou anterior (do 3º dia anterior volta para Amanhã).
  - O dia aberto fica em `estado.diaAberto` e é redesenhado na fila de `renderTudo`. Se a data sair da previsão, a tela volta para a Semana.
- **Subdescrições**: um bloco autoexplicativo não leva texto abaixo do título. Ficam só a nota de fonte ("Fonte · Horário") onde ela existe e avisos que mudam a leitura do dado, como `notaConcordancia` (sem ensemble, a fração de modelos é concordância, não probabilidade).
- **Modelos** (`renderModelos`, `resumoAprendizado`, `tabelaAcerto`): os pesos atuais, o que já foi aprendido, faixa provável e chance por limite (vindas da Semana) e o acerto por modelo e antecedência. Desde a 1.11.0 o acerto mostra aberta só a estação mais próxima e só a previsão feita na véspera; 2, 3 e 5 dias antes e as outras estações ficam num toque. A data de divergência traz o dia e a data (`quandoCurto`), porque "qua" sozinho é ambíguo quando cai na semana seguinte.
- **El Niño** (`renderElNino`; reformulada na 1.15.0): a aba responde a uma pergunta, "devo me preocupar?", e separa três coisas que antes se misturavam: o fenômeno no Pacífico, a tendência da estação no RS e o tempo dos próximos dias no local.
  - **Por que mudou.** Até a 1.14.0 a tela dizia "Até o fim de novembro, chance de El Niño: 100%" dentro do bloco do local, ao lado de "sem chuva forte prevista até 11/12". O 100% está certo na fonte (tabela oficial da NOAA CPC emitida em novembro de 2026: 100% para out–dez, nov–jan, dez–fev e jan–mar; a própria NOAA avisa que 0% e 100% são aproximados), mas é a chance de o mar continuar aquecido naquele trimestre, não chance de chuva. Lido ao lado da previsão local, parecia contradição. Agora a tela aberta não mostra porcentagem nenhuma do El Niño; as tabelas da NOAA ficam em "Dados técnicos", com a explicação.
  - **Uma leitura só** (`situacaoEnso`, em `analise.js`): fase (El Niño, La Niña ou normal), força, desvio em °C, evolução mês a mês e os marcos "começa a enfraquecer" e "acaba". Todos os blocos usam esse resultado; nenhum classifica por conta. A força de agora é a média das últimas `REGRAS.enso.semanasAgora` (4) semanas do Niño 3.4 relativo da NOAA; se a última semana tiver mais de `semanaMaxDias` (21) dias, vale a média de 3 meses (RONI), que é o critério formal mas chega com dois meses de atraso. Faixas (`forcaEnso`): limiar de 0,5 °C; fraco até 1, moderado até 1,5, forte até 2, muito forte daí em diante. A evolução usa, para cada mês, a fase mais provável do trimestre centrado nele (`probCpc`) e a força mais provável (`forcaCpc`); para na primeira quebra da sequência mensal, sem adivinhar.
  - **Resposta no alto** (`vereditoEnso`, `nivelPreocupacaoEnso`): três níveis. "Sem motivo para preocupação agora" quando não há dia de risco nem aviso na janela; "Fique atento nos próximos dias" com dia de risco "possível"; "Atenção" com dia de risco "provável" ou aviso do INMET de chuva para o local (o aviso oficial prevalece). A frase junta o Pacífico e o local numa leitura só. A cor aparece só numa borda fina.
  - **Três cartões** (`painelResumo`): "No Pacífico" (`cartaoPacifico`: força com régua de 4 níveis, desvio em °C, quando enfraquece e quando acaba), "No Rio Grande do Sul" (`cartaoRs`: tendência da estação, dita como tendência; fontes em "De onde vem isso") e o do local (`cartaoLocal`). No computador ficam lado a lado.
  - **Janela dos avisos** (`REGRAS.enso.janelaAvisoDias`, 7 dias; pedido do Gustavo em 26/11/2026: aviso só quando a data for próxima). Vale para tudo o que tem data na aba e para o cartão do El Niño na aba Avisos:
    - dias de risco (`alertaEnsoLocal`): só os próximos 7 dias da previsão, com chance "possível" ou maior (`REGRAS.ocorrencia`) de passar `chuvaForteMm` (30 mm) ou `rajadaForteKmh` (60 km/h), pelas mesmas chances e a mesma confiança da Semana (`analisarDia`). Tocar no dia abre o painel dele. Sete dias porque é o alcance em que a previsão de chuva forte ainda serve de aviso; antes a lista ia até o 16º dia;
    - avisos do INMET (`avisoProximoDeChuva`): só os de chuva, vento ou temporal, válidos para o local, ainda em vigor e que começam em até 7 dias. Com aviso, ele abre o cartão e o cartão nunca diz "sem chuva forte". Se os avisos não puderam ser consultados, a tela diz isso em vez de dizer que não há aviso;
    - época de mais chuva no RS (`epocaChuvaRs`, `REGRAS.enso.epocasRs`: outubro e novembro do ano de início; abril a junho do seguinte): a tela diz "Estamos nessa época" ou, faltando até `epocaAntecedenciaDias` (30), quando a próxima começa. Datas distantes, como "abril de 2027", não aparecem mais.
  - **Como deve evoluir** (`evolucaoEnso`): uma coluna por mês (até 7), com a altura pela força mais provável. Mês sem barra é Pacífico de volta ao normal. Nota "NOAA · data da discussão".
  - **A um toque** (`.enso-recolhido`): "Outros El Niños fortes e o que houve no RS" (`comparacaoHistorica`; o episódio em curso mostra o mesmo valor de agora do alto da tela) e "Dados técnicos" (`dadosTecnicos`, `painelEnso`, `graficosEnso`, `barrasProb`: índices, gráficos, probabilidades, IRI e status oficial, com "Como ler").
  - Os mesmos dias de risco aparecem na aba Avisos como cartão "Previsão do painel, não é aviso oficial" e acendem o ponto de "Ver mais" (ids `enso|data|tipo` em `avisosVistos`). No `renderTudo` a aba Avisos é desenhada sem esse cálculo (`semAlertaEnso`), para não pesar a primeira tela; ele entra quando a aba El Niño é montada na fila.
  - `renderTudo` apaga todos os gráficos; por isso limpa `desenhadoEm` do El Niño, que é redesenhado na fila. A chave de redesenho inclui o horário dos avisos do INMET.
  - **Testado:** `test/analise.test.mjs` (situação com os números reais de 26/11/2026, janela dos avisos, níveis da resposta, épocas) e `test/e2e/telas.mjs` (três cartões, nenhuma porcentagem na tela aberta, resposta coerente com a lista de dias, aviso do INMET de amanhã aparece e o de fora da janela não). **Suposição:** classificar a força pela média de 4 semanas é escolha do painel; a NOAA classifica formalmente pela média de 3 meses.
  - **Acentos das notícias (Worker 1.2.2):** em 26/11/2026 o Worker entregava os títulos com os acentos trocados ("El NiÃ±o"), visto na amostra gravada do `/v1/enso`. A leitura de texto (`decodificarTexto`) relia a resposta inteira como latin1 sempre que encontrava um "�". Agora UTF-8 válido fica como está, e só é latin1 quando não há nenhum acento UTF-8 válido. Testado em `worker/test`. O arquivo `dados/enso.json` do robô não tinha o defeito naquele momento.
  - **Nas notícias do RS** (`noticiasRs`): até 4 notícias dos últimos 45 dias, com título, veículo, data e link, marcadas como conteúdo de terceiros. Vêm da parte `noticias` de `atualizarEnso` (Worker 1.2.0 e GitHub Actions). A busca RSS do Google Notícias (`URL_NOTICIAS_ENSO`) exige "El Niño", o RS e um termo de tempo severo, nos últimos 30 dias. `parseNoticias` tira o veículo do título, aceita só links `https://news.google.com/`, descarta repetidas e devolve as 8 mais recentes.
  - **Outros El Niños fortes e o que houve no RS** (`comparacaoHistorica` com `eventosEnso`, recolhido): os episódios fortes pelo pico do índice, mais os de `ENSO_RS_EPISODIOS` (1982, 1997, 2015 e 2023), com o que foi registrado no RS. Um ano pertence ao episódio mais forte que passa por ele. Esses textos são fixos e verificados; revisá-los a cada novo episódio forte.

### 5.6 Alertas

- `alertasDoLocal()`:
  - Para Campo Bom, usa a lista oficial de municípios por código IBGE (`municipioPadrao`).
  - Para outros locais, testa se o ponto está dentro do polígono do aviso. `dentroPoligono` usa *ray casting* e roda no aparelho, sem enviar a posição.
  - Sem área (RSS), aceita avisos que citam o RS e os marca como `incerto`.
- `avisosOrdenados()`: do mais grave ao menos grave; na mesma gravidade, o que começa antes.
- Aba **Avisos** (`renderAvisos`, chamada no início de `renderTudo`, sem depender da previsão): um cartão por aviso do local (`cartaoAviso`: título, gravidade e período visíveis; riscos e orientações em `details`), a nota "INMET · HH:MM" da consulta, os outros avisos do RS recolhidos e os links oficiais. Desde a 1.5.0 os avisos não aparecem mais na primeira tela de Hoje e Amanhã; ficam só o cartão de risco de temporal e o ponto vermelho no botão "Ver mais" (`data-avisos`), só para aviso do local ainda não visto: ao abrir a aba Avisos, os identificadores dos avisos ativos vão para `prefs 'avisosVistos'` (`marcarAvisosVistos`) e o ponto some até chegar um aviso novo (`marcarBotaoAvisos`).
- As listas `riscos` e `instrucoes` chegam do INMET como array JSON; `listaPython` (app e Worker) aceita também o formato antigo em texto `"['a', 'b']"`.

### 5.7 Navegação e gestos

- Barra com Hoje, Amanhã, Semana e **Ver mais** (`#btn-mais`), que abre o diálogo `#dlg-mais` com Avisos, Globo, El Niño e Modelos (`ABAS_MAIS`). Nessas abas o botão Ver mais fica marcado.
- Avisos, El Niño e Modelos têm o botão "Ver mais" (`[data-voltar-mais]`) acima do título, que reabre o menu: é o caminho de volta das telas do menu.
- **Barra de cima recolhível** (`configurarCabecalho`, desde a 1.8.2). A `.cabeca` é `position: fixed`, e o `body` reserva a altura dela em `--alt-cab`, medida por `ResizeObserver`; por isso recolher não move o conteúdo.
  - Recolhe quando a página rola mais de 6 px para baixo depois da altura da barra. No Globo, recolhe também depois de 4 s sem toque na barra (`OCIOSO_GLOBO_MS`).
  - Volta ao rolar para cima, ao chegar ao topo ou ao trocar de aba (`cabecalho.aoMudarAba`).
  - A alça `#alca-cabeca`, centrada na borda de baixo da barra, mostra e oculta a qualquer momento. Mostrada pela alça, a barra não se recolhe sozinha no Globo até a próxima troca de aba.
  - No Globo (desde a 1.8.6), a página não rola: `body[data-aba=globo]` fica fixo do tamanho da janela, sem rodapé nem faixa de estado. Lá a barra só muda pela alça ou pelo tempo sem uso; o ouvinte de rolagem ignora essa aba.
  - Fora da tela, a barra perde a altura (`data-recolhida`). No Globo, o `body` deixa de reservar o espaço (`body[data-aba=globo][data-cab=oculta]`) e um evento `resize` avisa o globo para ocupar a tela.
- Filtros com muitas opções usam `seletor()` (`js/ui.js`): um único botão com a opção atual, que abre a lista nativa do sistema. Hoje isso vale para a camada do mapa e para o gráfico "Hora a hora", que mostra um gráfico por vez (`prefs 'paineis-v2'` guarda o escolhido).
- Ordem de Hoje: Próximas horas (com legenda chance, chuva, vento e rajada), Mapa, Medições agora, Previsto x medido, Hora a hora e Fontes de dados. Os títulos das telas são os mesmos das abas (Semana, não "Próximos 7 dias"). Na Amanhã, o bloco "Confiança" não tem mais a tabela de modelos, que fica na aba Modelos.
- `irPara(aba, rolarTopo, direcao)`: troca a aba visível, atualiza `aria-current` (barra e itens do menu) e aplica a animação de entrada (`entra`, `entra-dir`, `entra-esq`). A animação usa só `transform` e `opacity`, que são compostas na GPU.
- `configurarNavegacao()`: deslizar entre Hoje, Amanhã e Semana. O gesto só vale com:
  - um dedo;
  - duração de até 450 ms;
  - deslocamento horizontal de 80 px ou mais, e 3 vezes maior que o vertical;
  - página que não rolou durante o gesto;
  - início fora das bordas de 24 px (o gesto "voltar" do sistema);
  - início fora de elementos com rolagem horizontal (`rolaHorizontal`).

  Isso elimina trocas de aba acidentais.
- `configurarPuxar()`: puxar para atualizar. O indicador flutua (`transform`) sem empurrar o conteúdo. Dispara com mais de 110 px a partir do topo e é cancelado com movimento lateral acima de 40 px.
- `html { overscroll-behavior-y: none }` desliga o "puxar" nativo do navegador. Os botões usam `touch-action: manipulation`, sem atraso de duplo toque.

#- **Granizo (1.9.6):** `sinaisGranizo` (analise.js, regras em `REGRAS.granizo`, testado) entra no cartão de temporal como "Risco … de temporal e granizo possível". O motivo aparece ao tocar. As fontes, da mais forte para a mais fraca:
  1. Um aviso do INMET válido no dia cujo texto cita granizo. Os avisos de Tempestade dizem "queda de granizo".
  2. Código de tempo 96 ou 99 do UKMO. Pela documentação da Open-Meteo, os códigos 96 e 99 só vêm de modelos com previsão explícita de granizo (ICON, UKMO). Os ECMWF só informam 95 e 97.
  3. Ambiente favorável, só com risco de temporal moderado ou alto: CAPE ≥ 2000 J/kg e nível de congelamento ≤ 4200 m nas horas de CAPE alto.

  Para isso, `VARS_HORA` ganhou `weather_code` e `freezing_level_height`. **Correção 1.11.0:** ECMWF IFS, AIFS e UKMO não publicam `freezing_level_height` na Open-Meteo (conferido em 2026-11-25), então o sinal 3 nunca disparava. O nível de congelamento agora vem do GFS auxiliar (`prev.auxiliar.congelamento`, já pedido para o UV) quando os modelos da previsão não o têm. Com granizo, o cartão aparece no mínimo como risco moderado. O cartão também passou a listar só os avisos válidos no dia dele (`avisosDia`).
- **Estilo nativo (1.9.5):** bloco de regras no fim do `app.css`.
  - Seções `.secao` viram cartões agrupados (fundo `--sup`, cantos de 16 px), com título pequeno em maiúsculas.
  - Os seletores Chuva/Temperatura/Céu e Restantes/Dia todo viram controles segmentados (`.troca-modo` e `.troca-horas`).
  - Faixa de aviso e linha de temporal perdem a barra colorida lateral. Botões `.chip` e `.mais-item` perdem o contorno.
  - A lista de dias da Semana vira um cartão.
  - Os textos "Toque num horário…" saíram; a linha só ganha texto ao tocar.
- **Céu do bloco principal (1.9.4):** o `.resumo` de Hoje, Amanhã e do dia tem um canvas `.ceu-fundo` desenhado por `desenharCeu` (`js/fundo-ceu.js`).
  - O desenho combina o degradê do céu pela fase (`faseDoCeu`: dia; sol baixo, de 1 h antes do pôr até 15 min depois e de 15 min antes do nascer até 1 h depois; noite), as nuvens procedurais na cobertura real (`ceu.cobertura`), o brilho do sol, estrelas e a chuva, e o tom de temporal ou de vento (`fundoDoResumo`, mesma prioridade da 1.9.3).
  - É calculado uma vez por tamanho, em cerca de 5 ms. Não tem animação. Um `ResizeObserver` redesenha quando o bloco aparece ou muda de tamanho.
  - O céu é igual nos dois temas. Por isso o bloco redefine `--texto`, `--fraco`, `--linha` e as cores de mínima, máxima e chuva para tons claros.
- **Céu de agora com METAR (1.9.4):** o METAR só informa nuvens baixas e médias (CAVOK e NSC não dizem nada acima de 1.500 m). Por isso `ceuAgora` usa a maior cobertura entre o METAR e as nuvens médias e altas dos modelos. Antes, um céu de nuvens altas com CAVOK aparecia como "Ensolarado".
- **Valores ausentes nunca viram texto (1.9.2):** `ui.js` envolve `append`, `prepend`, `replaceChildren`, `before`, `after` e `replaceWith` para ignorar `null`, `undefined` e `false`, que o DOM converteria no texto "null". Envolve também o `textContent` e os textos de `el()` (incluindo `title` e `aria-*`): as palavras soltas null, undefined e NaN viram "–", com um aviso "Valor ausente" no console. O caso que motivou a regra foi a sensação ao lado de "agora (prevista)". `sensacaoAgora` usava `agora` sem declarar; no navegador, isso pegava o elemento `#agora` (acesso por id em `window`), a busca da hora falhava e o `null` ia para `replaceChildren`. O workflow Testes roda o ESLint com `no-undef` (`scripts/eslint-indefinidas.json`) em `js/` e `sw.js`.
- **Telas largas (1.8.12):** até 1099 px tudo fica como no celular (coluna de 720 px). A partir de 1100 px:
  - a coluna cresce até 1240 px, ou até 1440 px a partir de 1600 px;
  - os blocos de Hoje, Amanhã, dia, Semana, Modelos e El Niño ficam em duas colunas (grid);
  - mapa, faixa de horas, gráficos largos, tabelas, títulos e notas (`.largura-total` ou filhos que não são `.secao`) ocupam a linha inteira;
  - o mapa fica mais alto e a barra de abas continua com 720 px;
  - no El Niño, os três cartões (Pacífico, RS e local) ficam lado a lado;
  - com o Globo aberto, `main` perde o limite de largura e o Globo ocupa a janela inteira.

## 5.8 Tema e dados locais

- **Cores (1.14.1)**: todas as cores do painel ficam num bloco só, no começo do `app.css`: `:root` (tema escuro, o padrão) e `:root[data-tema="claro"]`. A regra é a cor indicar a informação e ser discreta: saturação de até 50% e texto colorido com contraste de pelo menos 4,5:1 sobre `--fundo`, `--sup` e `--sup2`. `test/cores.test.mjs` confere as duas coisas e que os dois temas definem as mesmas variáveis.
  - Grupos de variáveis: superfícies e texto (`--fundo`, `--sup`, `--sup2`, `--linha`, `--texto`, `--fraco`); informação (`--chuva`, `--rajada`, `--fria`, `--quente`, cada uma com a versão `-txt` quando o texto precisa de outro tom); gráficos (`--cenarios`, `--nuvens-altas`, `--m-*` por modelo); radar de tempestade (`--radar-fraca` a `--radar-severa`); avisos do INMET no mapa (`--aviso-*`); pontos do mapa (`--mapa-*`).
  - Nenhum arquivo do painel escreve cor fora desse bloco. O JavaScript lê as variáveis com `cor(nome)` e `corRgb(nome)` (`js/ui.js`); por isso elas ficam em `#RRGGBB`. As séries dos gráficos indicam a variável em `corCss`. Exceções: o céu desenhado do bloco principal (`CEUS`, em `js/fundo-ceu.js`, uma imagem do céu, igual nos dois temas e em tons contidos) e as escalas dos campos do mapa (`ESCALA_*`, em `js/mapa.js`).
  - No mapa, o radar da RainViewer e os campos previstos chegam com cores fortes (imagens prontas ou escalas próprias). A classe `mapa-dado` e a barra da legenda recebem `filter: saturate(var(--mapa-saturacao))`, que mantém a ordem das cores e reduz a força. O mapa de ruas usa `mapa-claro` ou `mapa-escuro`.
  - O Globo tem cores próprias e não usa esse bloco.
- **Tema**: `js/tema.js` é um script clássico carregado no `<head>` antes do `app.css` valer. Ele lê a preferência (`pref:tema` no `localStorage`: `auto`, `claro` ou `escuro`), resolve `auto` pelo tema do aparelho (`prefers-color-scheme`) e grava `data-tema="claro|escuro"` no `<html>` antes da primeira pintura, para a tela não piscar. Expõe `window.temaDoApp` (`preferencia`, `aplicar`, `aoMudarNoAparelho`).
  - `aplicarTema()` (`js/app.js`) chama `temaDoApp.aplicar()`, atualiza `theme-color` e marca a opção em uso. `configurarTema()` liga o seletor "Tema" de "Ver mais" (Automático, Claro, Escuro) e a mudança de tema do aparelho; a troca redesenha tudo (`renderTudo`), porque gráficos, radar e mapa leem as cores ao desenhar.
  - Antes da 1.14.1 o tema claro já existia, mas só aparecia com o aparelho em modo claro ou por um botão no fim do rodapé.
- `configurarRodape()`: o botão "Apagar dados" remove os service workers, o Cache Storage, o `localStorage` e o `sessionStorage`.

### 5.9 Busca de cidades, favoritas e abas (`js/cidades.js` e `js/locais.js`)

**`js/cidades.js`** (funções puras, testadas em `test/cidades.test.mjs`):

- `LIMITES`: 8 favoritas, 5 recentes, 10 resultados, 60 caracteres por consulta.
- `normalizarResultados(results)`: mantém só lugares habitados (`feature_code` PPL\*, do GeoNames; aeroportos e bairros saem, a não ser que não haja outro resultado), remove repetidos por `id`, põe o Brasil primeiro mantendo a ordem de relevância da API em cada grupo e monta `regiao` com `regiaoDe`.
- `regiaoDe(c, repetida)`: "Estado, País". Quando duas cidades com o mesmo nome caem no mesmo estado (comparação sem acento), entra "município de X" (`admin2`).
- `trechosDestaque(nome, consulta)`: trechos para destacar o que foi digitado, no início do nome ou de uma palavra, sem diferenciar acento nem maiúscula. Um mapa de índices liga o texto dobrado ao original.
- `mesmoLocal(a, b)`: mesmo `id` do GeoNames quando os dois têm; senão, mesma `chaveLocal` (coordenada com 2 casas). O padrão do app (Campo Bom, sem `id`) casa com o Campo Bom da busca.
- `alternarFavorita`, `moverFavorita`, `adicionarRecente`, `listaValida` e `paraGuardar`: listas imutáveis. O que vai para o aparelho é `{ id, nome, regiao, lat, lon }` com a coordenada arredondada.

**`js/locais.js`** (`criarLocais({ atual, escolherCidade, usarGps, aoMudarFavoritas })`):

- Favoritas e recentes ficam em `pref:favoritas` e `pref:recentes` (`localStorage`).
- **Abas de cidade** (`#cidades`, abaixo do nome do local): "Aqui" (GPS), as favoritas na ordem escolhida e, se a cidade em uso não for favorita, uma aba para ela com a estrela de favoritar. Por último, a lupa abre a busca. Sem favoritas e no GPS, a faixa some. A faixa rola na horizontal e mantém a aba em uso visível. `renderAbas` só redesenha quando o local ou as favoritas mudam (é chamada por `atualizarCabecalho`).
- **Janela "Escolher local"** (`#dlg-local`): folha de baixo no celular, cartão centralizado a partir de 760 px.
  - Sem texto: "Sua localização atual", Campo Bom (padrão, se não estiver salvo), Favoritas (com "Ordenar": setas sobem e descem) e Recentes (com "Limpar").
  - Com texto: as salvas que casam aparecem na hora (`casaConsulta`) e os resultados da API entram abaixo, sem repetir. A busca sai 220 ms depois da última tecla; a anterior é cancelada; as respostas ficam em memória (40 consultas). Os resultados anteriores ficam na tela até os novos chegarem, com "Buscando…".
  - Estados: menos de 2 letras, nenhum resultado, sem internet (as salvas continuam), limite de uso e falha com "Tentar de novo".
  - Teclado: setas percorrem as cidades, Enter na busca escolhe a primeira, Esc com texto limpa a busca antes de fechar. Tocar fora da janela fecha.
  - No celular, o teclado só abre sozinho se não houver cidade salva; no computador, o cursor já fica na busca.
- A cidade escolhida continua valendo só até fechar o app (`sessionStorage.localEscolhido`); ao abrir de novo, volta para a posição atual. As favoritas ficam.


---

## 6. `js/mapa.js`

- **Carregamento sob demanda.** Um `IntersectionObserver` com margem de 200 px injeta o Leaflet (`carregarLeaflet`) só quando a seção se aproxima da tela.
- **Camadas** (`CAMADAS`), uma de cada vez:
  - Chuva agora: radar RainViewer.
  - Grade Open-Meteo: chuva em 24 h, nuvens, temperatura, calor (`tmax5`), frio (`tmin5`) e vento (rajada).
  - Avisos do INMET: todos, ou só os de calor (`EH_CALOR`) ou de frio (`EH_FRIO`) nas camadas correspondentes.

  A escolha fica gravada em `prefs` (`mapaCamada`).
- **Escalas de cor**: listas de paradas `[valor, r, g, b, alfa]`. `corNa(escala, v)` faz a interpolação linear entre as paradas.
- **`imagemGrade(g, valores, escala)`**: converte a grade 11 × 11 numa imagem de 192 × 192 px por **interpolação bilinear**.
  - Cada pixel combina os 4 pontos vizinhos com pesos `(1−ti)(1−tj)`, `(1−ti)tj`, `ti(1−tj)` e `ti·tj`.
  - Os pontos sem dado saem da conta e os pesos restantes são renormalizados. Abaixo de 0,05 de peso, o pixel fica transparente.

  A imagem vira um `L.imageOverlay` sobre a área da grade.
- `grade(lat, lon)`: cache da grade por 10 min, por ponto. Uma falha limpa o cache.
- **Toque na grade**: mostra o valor do ponto mais próximo, se ele estiver a menos de 0,75 passo.
- **Radar**:
  - O quadro mais recente aparece primeiro. Os anteriores são carregados um a cada 2 s, para respeitar o limite da RainViewer de 100 requisições por minuto.
  - A animação de 700 ms por quadro só começa com todos os quadros carregados.
  - O radar pausa com `prefers-reduced-motion` e quando a página fica oculta.
- **Avisos**: polígonos coloridos pela severidade. `perto()` filtra os avisos com algum vértice a até 4° do local. A camada Avisos ajusta o zoom para 6.
- **Gestos** (`gestosDoisDedos`), em telas de toque (`pointer: coarse`):
  - O Leaflet fica com `dragging` e `touchZoom` desligados. Um dedo rola a página (`touch-action: pan-y`) e mostra a dica "Use dois dedos".
  - Com dois dedos, o zoom é `zoomInicial + log2(distância / distânciaInicial)`. Depois, `panBy` mantém sob os dedos o mesmo ponto geográfico do início do gesto (âncora `ini.ll`).
  - Ao soltar, o zoom assenta no meio nível mais próximo, para os tiles ficarem nítidos.
  - No computador, valem o arraste e a roda do mouse do próprio Leaflet.
- **Mapa base**: OpenStreetMap com `referrerPolicy: 'origin'`, exigido pela política de uso dos tiles. No tema escuro, a classe `mapa-escuro` aplica um filtro CSS.

---

## 7. `js/graficos.js`, `js/faixa.js` e `js/ui.js`

- `criarGrafico(container, cfg)`: um gráfico uPlot com legenda viva, faixas de noite (`noitesDe`, a partir do pôr e do nascer do sol), linha de agora e cursor sincronizado (`bus.on('hora')`). O contêiner rola na horizontal e tem zoom por pinça (`horasVisiveis`, mínimo de 6 h). Um `ResizeObserver` ajusta a largura. O `destroy` também remove os ouvintes e o observador.
- `dataNoFuso(seg, fuso)`: memoriza `uPlot.tzDate` (que é lento, porque usa `toLocaleString`), com no máximo 5000 entradas.
- `limparGraficos(raiz?)`: destrói os gráficos registrados, todos ou só os de uma subárvore.
- `criarFaixa(...)` (Faixa do Céu): um canvas com nuvens altas, médias e baixas, chuva, pressão, vento e rajada por hora, todos pela mediana entre os modelos. A direção do vento é a média vetorial, a noite tem fundo escuro e as horas sem dado aparecem hachuradas. O toque mostra os valores e sincroniza os gráficos.
- `ui.js`:
  - `el()` e `svg()` criam o DOM. O texto entra por `textContent` ou por nós de texto, nunca por HTML. `on*` registra eventos com `addEventListener`, `style` usa `setProperty` e os demais atributos passam por `setAttribute`.
  - `linkExterno()` só aceita endereços `https` e sempre aplica `rel="noopener noreferrer"`.
  - `fmt` formata números, temperaturas, horas e idades no fuso do local.
  - `prefs` lê e grava o `localStorage` com `try/catch`.
  - `bus` é um barramento de eventos mínimo.
  - `secao` e `mostrarInfo` criam a seção padrão e o diálogo.

---

## 8. Service worker (`sw.js`)

- No `install`, guarda os arquivos do app em `painel-app-<versão>`. No `activate`, remove as versões antigas e assume as abas abertas (`clients.claim`).
- No `fetch`, atende só `GET` do mesmo domínio. As APIs externas não passam pelo service worker.
- A estratégia é **rede primeiro**, com `cache: 'no-cache'`, para ignorar o cache HTTP do servidor. O cache local entra sem internet ou quando a rede demora mais de 4 s.
- Todos os caminhos são relativos à pasta do `sw.js`, então o app funciona em qualquer endereço base.
- O Cloudflare Pages redireciona `/index.html` para `/` e `/privacidade.html` para `/privacidade`. Uma resposta que passou por redirecionamento não pode ser entregue a uma navegação, então `semRedirecionamento` copia a resposta sem essa marca antes de guardá-la. A política de privacidade é reconhecida com e sem `.html`.
- **A cada release, `VERSAO` sobe em `sw.js` e em `js/app.js`.** Isso troca o cache e mostra a versão no rodapé.

---

## 9. Cloudflare Worker (`worker/src/index.js`)

### 9.1 Segurança

- **Rotas fixas** (`permitidos`), cada uma com uma lista fechada de parâmetros. A rota recusa parâmetros repetidos ou desconhecidos e query string com mais de 200 caracteres.
- **Sem SSRF.** `buscarExterno` só aceita `https:` para hosts de `DESTINOS` e recusa redirecionamentos (`redirect: 'manual'`). Tem timeout (`AbortSignal.timeout`) e limite de bytes por streaming (`lerLimitado`). Tenta decodificar em UTF-8 e cai para latin1 se houver caracteres inválidos.
- **Token do INMET.** Só aparece na URL de `dadosInmet`. A chave de cache usa a URL pública (`x-chave`). Os erros devolvem só "falha interna".
- **CORS** só para as origens de `ALLOWED_ORIGIN`. Os métodos aceitos são `GET` e `OPTIONS`.
- **Limite por cliente** (`limiteExcedido`, padrão de 30 por minuto). O identificador é o SHA-256 de `sal diário + IP`, truncado e guardado só em memória (`janelas`). O sal é aleatório, troca a cada dia e nunca é persistido.
- **XML** (`xmlSeguro`, `itensRss`): recusa DTD e ENTITY e extrai só os campos simples, com `textoPuro`.
- A observabilidade fica desligada no `wrangler.toml`, sem logs persistentes.

### 9.2 Rotas

| Rota | Parâmetros | Função |
|---|---|---|
| `/v1/observacoes` | `lat`, `lon` (validados por `lerCoord` e arredondados) | Estações METAR numa caixa de ±1,2° (`normalizarMetar`: nós → km/h, umidade pela fórmula de Magnus) e até 4 estações do INMET a até 120 km. Com token: série de 7 dias. Sem token: última leitura (`ultimaInmet`) somada à série horária gravada no KV. `acumulados` calcula a chuva em 1 h, 24 h, 72 h e 7 dias: `valor` só com 90% das horas; `soma` (total das horas que existem) sempre, usada pelo app como mínimo garantido ("≥ X mm") quando há pelo menos metade das horas. `normalizarInmet` converte m/s → km/h e a pressão da estação para o nível do mar (fórmula barométrica). |
| `/v1/alertas` | — | Avisos ativos do INMET (`normalizarAvisos`, `poligonosGeojson` simplificado para até 400 pontos por anel, `listaPython`). Se falhar, usa o RSS do INMET (sem área). Se o RSS também falhar, responde 502 `indisponivel`. |
| `/v1/enso` | — | Lê `enso:ultimo` do KV. Se tiver mais de 7 h, chama `atualizarEnso`. |
| `/v1/acerto` | `estacao` | O histórico `acerto:<id>` resumido por `resumirAcerto` (taxa de acerto de chuva, MAE e viés por modelo e antecedência de 1 a 5 dias), mais `calibracao` (pares, índice de Brier e 10 faixas). |
| `/v1/serie` | `estacao` (só as do INMET em `ESTACOES_VERIFICACAO`) | A série horária guardada no KV `serie:<id>` (até 8 dias, `registrarSeries`), com a máxima e a mínima dentro da hora (`tmaxHora`, `tminHora`) nas leituras gravadas a partir do Worker 1.3.0. Lida uma vez por dia por `scripts/historico.mjs`, para a calibração ter as medições dos dias que o arquivo anual do INMET ainda não publicou. |
| `/v1/saude` | — | Versão, token configurado (sim ou não) e KV presente. |

### 9.3 Tarefas agendadas (cron)

| Cron | Tarefa |
|---|---|
| `5,25,45 * * * *` | `registrarSeries`: guarda a última leitura das estações INMET de verificação em `serie:<id>`, com janela de 8 dias. Três buscas por hora porque o INMET publica com 40 a 70 min de atraso e a API só dá a leitura mais recente; leitura repetida não é regravada. |
| `0 */6 * * *` | `atualizarEnso`: baixa os índices semanais e mensais, o ONI, o RONI, a discussão, as probabilidades e as intensidades do CPC e o IRI. Se uma parte falhar, mantém a versão anterior marcada como `desatualizado`. |
| `15 9 * * *` | `registrarAcerto`: para o dia anterior, junta as medições (`obsDoDia`, que exige 12 ou mais leituras de temperatura e 22 ou mais de chuva) e as previsões de 1 a 5 dias antes (Previous Runs API, `prevDoDia`) em `acerto:<id>`, com até 120 dias. `registrarPrevisaoPainel`: guarda a chance diária de 1 mm ou mais dos três sistemas de cenários (`probDiariaCenarios`) para os próximos 5 dias em `painel:<id>`, com até 600 registros. |

### 9.4 Esquema do KV

| Chave | Conteúdo |
|---|---|
| `serie:<id>` | `[{ ms, temperatura, umidade, orvalho, pressao, vento, rajada, direcao, chuva, sensacao }]` |
| `inmet:estacoes` | `{ em, lista }` com as estações operantes e o geocode IBGE, renovada a cada 7 dias. |
| `enso:ultimo` | `{ verificadoEm, partes: { [parte]: { ok, dados, em, desatualizado? } } }` |
| `acerto:<id>` | `[{ data, obs: { tmax, tmin, rajada, chuva }, prev: { [modelo]: { [lead]: { chuva, tmax, tmin, rajada } } } }]` |
| `painel:<id>` | `[{ emitido, data, lead, prob, sistemas }]` |

Nenhuma chave contém a localização ou o IP do usuário.

---

## 10. Automação, scripts e testes

- `.github/workflows/testes.yml`: roda `npm test`, `npm audit` e a busca por segredos em cada PR e em cada push na `main`.
- `.github/workflows/globo.yml`: a cada 3 h gera os dados da aba Globo (`scripts/globo/atualizar.py`) e publica no branch `globo-dados` (ver seção 12).
- `.github/workflows/worker.yml`: publica o Worker quando `worker/**` muda na `main`.
- `.github/workflows/enso.yml`: a cada 6 h, roda `scripts/atualizar-enso.mjs`.
  - O script reaproveita `atualizarEnso` do Worker com um "KV" de arquivo.
  - Também estima o Niño 3.4 diário: a média da temperatura do mar em 18 pontos entre 5°N e 5°S, 170°W e 120°W (Open-Meteo Marine), menos a climatologia mensal de 1991 a 2020 derivada do `sstoi.indices` do CPC e interpolada entre os meios dos meses.
  - O resultado é gravado em `dados/enso.json`.
- `.github/workflows/calibracao.yml`: todo dia às 07:40 de Brasília (e quando os scripts da calibração mudam), roda:
  - `scripts/historico.mjs`: baixa os ZIPs anuais do INMET (BDMEP), extrai a A884 (`scripts/lib/inmet.mjs`: leitor de ZIP próprio, CSV em Latin-1, controle de qualidade, dia local) e as previsões passadas da Previous Runs API (6 modelos, 1 a 5 dias antes, blocos de 60 dias). Grava `dados/historico/A884-diario.json` (uma linha por dia, incremental: por modelo, só os 10 dias mais recentes e os que faltam a partir do primeiro dia com dado; blocos que não têm dia faltando não são pedidos).
  - `scripts/calibrar.mjs`: calcula `dados/calibracao.json` e `docs/calibracao-resultado.md` (`scripts/lib/calibracao.mjs`). Detalhes em CALIBRACAO.md.
- `.github/workflows/pages.yml`: publica o site no Cloudflare Pages (Direct Upload, sem compilação) a cada push na `main`, depois da calibração e do workflow do Worker, e à mão. O `globo.yml` (a cada 3 h) e o `enso.yml` (quando o El Niño muda) publicam no próprio job, porque commits feitos com o `GITHUB_TOKEN` não disparam outros workflows. Passo a passo em CLOUDFLARE-PAGES.md.
  - `scripts/montar-site.sh`: copia só o que o navegador usa (`index.html`, `privacidade.html`, `manifest.json`, `sw.js`, `app.css`, `js/`, `vendor/`, `icones/`, `dados/*.json`, `cloudflare/_headers` e `cloudflare/404.html`) e os campos do Globo em `globo-dados/`. Confere que todo arquivo da lista do service worker existe. O `testes.yml` roda essa montagem em cada PR e push na `main`.
  - `scripts/publicar-pages.sh`: busca o branch `globo-dados` (se não vier pronto), monta o site, cria o projeto na primeira vez e publica com `wrangler pages deploy`.
  - `CONFIG.globoDados` é `globo-dados/`, relativo ao próprio site, onde a publicação copia o branch `globo-dados`.
  - O `404.html` desliga o modo de aplicação de página única do Pages: um arquivo que falta responde 404, e não o `index.html` com status 200.
  - O Worker aceita como origem o que está em `ALLOWED_ORIGIN` no `wrangler.toml` mais `https://<PAGES_PROJETO>.pages.dev` e `https://<PAINEL_DOMINIO>`, variáveis do repositório lidas pelo `worker.yml` e passadas com `wrangler deploy --var`.
- `scripts/configurar.mjs`: grava a URL do Worker em `js/config.js`.
- `test/analise.test.mjs`: 21 testes das funções puras.
- `test/ceu.test.mjs`: cálculos do céu conferidos com fatos publicados (equinócio, solstício, Gemínidas, eclipses de 2026, estrelas circumpolares).
- `worker/test/worker.test.mjs`: 24 testes dos parsers e das regras do Worker, com fixtures reais.
- `test/calibracao.test.mjs`: leitor de ZIP e CSV do INMET, agregação diária, viés, fator, validação fora da amostra e aplicação no app (séries, cenários, pesos).
- `test/tempestade.test.mjs`: tabela de cores do radar, classes, núcleos (chegando, se afastando, passando, sobre o local, ruído), risco com radar e tabela de limites coerente.
- `test/e2e/telas.mjs` (1.11.0): teste de tela. Abre o app no Chromium sem rede externa, com respostas reais gravadas (`test/e2e/amostra.json.gz`, gerado por `scripts/gravar-amostra.mjs` no workflow `amostra.yml`), percorre todas as abas no celular (390 px) e no computador (2560 px) e falha com "null", "undefined", "NaN", erro de console ou rolagem horizontal. Também injeta um cenário de tempestade. Com uma pasta como argumento, salva capturas (temas escuro e claro). Roda no `testes.yml`.
- `test/cidades.test.mjs`: normalização da busca de cidades (com respostas reais da geocodificação), desambiguação, destaque, favoritas e recentes.
- O comando `npm test` roda todos.

---

## 11. Procedimento de alteração

1. Mudar o código. Toda regra numérica nova entra em `analise.js`, com limite em `REGRAS` e teste.
2. Subir `VERSAO` em `js/app.js` e em `sw.js`.
3. Rodar `npm test` e conferir no navegador, no celular (390 px) e no computador.
4. Atualizar este documento na seção afetada.
5. Abrir um PR para a `main`. O Pages publica em cerca de 1 min, e o Worker é publicado pelo workflow quando `worker/**` muda.

---

## 12. Aba Globo (`js/globo*.js` e `js/ceu.js`)

Módulos, todos ES modules carregados só quando a aba abre:

| Módulo | Papel |
|---|---|
| `globo.js` | cena Three.js, shaders da Terra (dia, noite com luzes das cidades, luar, nuvens, atmosfera), camadas, gestos, painel de toque, laço e qualidade adaptativa |
| `globo-dados.js` | leitura dos arquivos do branch `globo-dados` (manifest, campos GFS, satélite, elementos orbitais, sondas) com validação |
| `globo-regiao.js`, `globo-cidades.js` | mapa detalhado sob a câmera e cidades escolhidas à mão (RS e vizinhança) |
| `globo-contornos.js` | litoral, lagos, fronteiras e divisas em vetor (Natural Earth 10 m) por cima de tudo, com profundidade puxada para a câmera |
| `globo-grade.js` | grade de coordenadas: passo pelo zoom, rótulos nas bordas, obliquidade do dia para trópicos e círculos polares |
| `ceu.js` | cálculo puro do céu (sem DOM, testado): Sol, Lua, planetas e estrelas pelo Astronomy Engine; satélites pelo SGP4; passagens visíveis, chuvas de meteoros (IMO, por longitude solar), eclipses, fases, estações, o resumo "Céu de hoje" e `ondeOlhar` (direção, altura em graus e em punhos, caminho no céu e a referência mais útil por perto: Lua, planeta brilhante ou uma das 24 estrelas e figuras de `REFERENCIAS`) |
| `globo-ceu.js` | textos: bloco "Céu de hoje" e cartões de Sol, Lua, planetas, estrelas, satélites e sondas |
| `globo-astro.js` | pontos subsolar e sublunar e posições para o sistema solar |
| `globo-estrelas.js` | céu: 802.474 estrelas (HYG v4.1: 8.920 até magnitude 6,5 e 110.705 mais fracas; Gaia DR3: 682.849 até G 10,5 fora do Hipparcos, com distância de Bailer-Jones; as fracas carregadas depois em partes), Via Láctea, 12.162 galáxias, nebulosas e aglomerados (Messier, austrais famosos e OpenNGC) e linhas das 88 constelações; precessão e nutação para a data, giro pelo tempo sideral, tamanho e brilho pela magnitude e cor pelo B−V em shader próprio; no sistema solar, estrelas em 3D na distância real |
| `globo-corpos.js` | cálculo puro (testado em `test/corpos.test.mjs`): luas, corpos menores, propagação kepleriana, polos e rotação da IAU (WGCCRE 2015), raios e planetas anões oficiais |
| `globo-escalas.js` | régua de escalas (1.12.0): onde a câmera está, da Terra ao universo observável, e o atalho para cada escala |
| `globo-camadas.js` | painel único de camadas (1.12.0): desenha as seções que cada módulo descreve e devolve as escolhas |
| `globo-carga.js` | tela de carregamento com barra de progresso real (1.12.0) |
| `globo-naves.js` | modelos 3D de sondas, telescópios e satélites (1.14.0): peças em metros, uma malha por nave, material único |
| `globo-planetas.js` | material dos planetas, das luas e dos anéis de Saturno (1.14.0): achatamento, terminador, sombras e borda suavizada |
| `globo-estrela-perto.js` | estrelas vistas de perto (1.16.0): esfera com fotosfera, cor e raio medidos ou estimados |
| `observacao.js` | Observatório (1.17.0): cálculo puro de noite, alvos, apontamento, Lua, óptica e astrofoto; testado em `test/observacao.test.mjs` |
| `globo-observar.js` | Observatório (1.17.0): tela (noite, alvos, carta do céu, ficha do alvo, equipamento) |
| `globo-fotos.js` | Fotografias reais dos objetos de céu profundo (1.18.0): índice, bloco da foto com autor e licença |
| `globo-pos.js` | pós-processamento da cena do universo: alvo de alta faixa dinâmica, halo de luz e curva de tom (1.12.3) |
| `cosmologia.js` | cálculo puro (testado em `test/cosmologia.test.mjs`): ΛCDM plano do Planck 2018, distância comóvel, tempo da luz, idade e horizonte |
| `globo-universo.js` | escala do universo (1.12.0): Volume Local, teia cósmica, aglomerados, superaglomerados, vazios, quasares, radiação cósmica de fundo |
| `globo-catalogos.js` | catálogos da Via Láctea (1.12.0): aglomerados estelares, pulsares e estrelas com planetas |
| `globo-espaco.js` | Espaço: satélites, planetas e estrelas tocáveis em volta da Terra, filtros e o sistema solar navegável (planetas, luas, corpos menores, cinturões reais e sondas) |
| `globo-sondas.js` | fichas das missões e interpolação de Hermite dos vetores do JPL Horizons |
| `globo-texturas.js` | texturas procedurais dos astros |
| `globo-galaxia.js` | escala de galáxias (1.9.0): cena própria em kpc, Via Láctea vista de fora, estrelas reais em volta do Sol, galáxias do NGC/IC e aglomerados de galáxias, cartões e "Salvar imagem" |

Escala de galáxias (1.9.0, `globo-galaxia.js`): botão "Via Láctea" no Sistema solar. Cena e câmera próprias em kpc,
galactocêntricas (X = Yg, Y = Zg para o polo norte galáctico, Z = Xg; Sol em (0; 0,0208; −8,15)); direções J2000 viram
galácticas pela matriz do Hipparcos. `globo.js` só repassa: `posicionarCamera`, `definirDist` (de 0,002 a 1,2 milhão
de kpc), toques e o render do laço vão para o módulo enquanto `G.galaxia` existe; a órbita usa o mesmo `G.cam`.
- Via Láctea: modelo de `scripts/globo/montar-via-lactea.py` (determinístico, semente fixa): braços de Reid et al. 2019
  (tabela 2, espirais logarítmicas com dobra; trechos fora da faixa medida extrapolados e ditos assim no cartão), barra
  de Wegg et al. 2015, disco de Bland-Hawthorn & Gerhard 2016, poeira no lado côncavo dos braços. Saídas: imagem de frente
  (`via-lactea-4096.jpg` no computador e ao salvar; `via-lactea-2048.jpg` no celular) e 200 mil partículas 3D com
  espessura do disco (`via-lactea.bin`, formato em `via-lactea.json`) mais 30 mil de poeira. A imagem some quando a
  Galáxia fica de lado (`face`) e as partículas tomam o lugar.
- Perto do Sol (até ~3 kpc) entram as estrelas do céu (HYG e Gaia DR3) na distância medida, e o modelo se apaga.
- Galáxias do OpenNGC com distância (diâmetro real pelo tamanho aparente), aglomerados de Virgem e Fornax (distâncias
  medidas) e de Centauro, Hidra, Norma, Perseu e Coma (desvio para o vermelho, H0 = 70).
- `vendor/ceu/galaxia.json` (`scripts/globo/montar-galaxia.py`, a partir de `scripts/globo/fontes/`): 190 masers de
  Reid et al. 2019 (só paralaxe/erro ≥ 3, distância = 1/paralaxe), 165 aglomerados globulares de Baumgardt & Vasiliev
  2021 e 101 galáxias do Grupo Local de McConnachie 2012. Andrômeda, Triângulo e as Nuvens de Magalhães são discos com
  inclinação e ângulo de posição medidos (fontes no script); as demais são pontos com o raio de meia luz.
- Universo observável (1.9.1): esfera de raio comóvel 14,25 Gpc (46,5 bilhões de anos-luz, Planck 2018) centrada no
  Sol, com borda acesa; aparece a partir de 2 milhões de kpc e pode ser vista "de fora" (até 4,5 × 10⁷ kpc), como ilustração.
- Zoom sem fim (1.9.1, `seguirAfastando` em `globo.js`): insistir em afastar no limite passa à escala seguinte (Terra →
  sistema solar → Via Láctea), somando o que se pediu além do limite (ln 0,35); aproximar zera a soma.
- Nomes: os marcos da Galáxia aparecem por faixa de zoom; os objetos pontuais, quando estão na região vista (até 1,5×
  o zoom do foco ou 2,5× da câmera), por prioridade e sem sobrepor nomes nem botões.
- `salvarImagem`: renderiza a vista com o lado maior em até 4.096 px (ou o limite da GPU) e entrega PNG
  (folha de compartilhar no celular, download no computador). Desde a 1.20.0 a imagem é só a cena, sem nomes, barra de
  escala, créditos ou controles, e sai igual à tela também na ponte (`desenharEscalas` em `globo.js`).

Sistema solar com mais dados (1.9.8):
- Tabela "Dados" (`montarTabela` em `globo-espaco.js`, cálculo em `efemeridesPlanetas` de `ceu.js`, testado): para
  cada planeta e Plutão, distância ao Sol e à Terra, tempo da luz até a Terra, velocidade orbital, magnitude, constelação
  e elongação, na data mostrada (acompanha o tempo acelerado). Painel lateral a partir de 900 px; no celular abre numa
  janela. Tocar numa linha leva até o planeta. Os nomes da cena não ficam por baixo dela.
- Escala na cena (filtro "Escala de distâncias"): anéis de 1 a 1.000 UA no plano da eclíptica com a distância e o
  tempo da luz, choque de terminação (~90 UA; Voyager 1 a 94 UA, Voyager 2 a 84 UA) e início estimado da Nuvem de Oort
  (~2.000 UA), todos tocáveis.

Detalhes da Terra (1.9.7):
- Contornos (`globo-contornos.js`, `vendor/terra/contornos.bin`): Int16 lon·32767/180, lat·32767/90 (passo de ~600 m),
  fim de linha (−32768, −32768); 370 mil pontos em `LineSegments` de 1 pixel, a 130 m de altura, com a profundidade
  puxada 0,05% em direção à câmera ao longo do raio de visão (a posição na tela não muda): nunca brigam com a malha
  e o lado de trás continua escondido. Divisas de estados a partir de 2,4 raios; tudo some quando o mapa do OSM assume.
- Grade (`globo-grade.js` e shader da Terra): passo escolhido para uma linha a cada ~160 px (de 3 a 8 linhas) (30° a 0,005°), linhas de
  1 pixel por `fwidth`; equador e Greenwich mais fortes; trópicos e círculos polares tracejados na obliquidade do dia
  (IAU 2006). Rótulos onde cada linha entra na tela (48 amostras por linha), recolhidos com os controles.
- Cidades: as escolhidas à mão mais as 7.342 localidades do Natural Earth (sem repetir num raio de 0,12°), ordenadas
  pelo zoom mínimo, capital e população. O zoom equivalente ao dos mapas da web sai da meia largura vista
  (`meiaVisao`), +1,5 e a largura da tela; a lista é percorrida até o primeiro zoom que não cabe, com até 180 rótulos
  reaproveitados (70 no celular) sem sobreposição. Temperatura do GFS em todas.
- Leitura sob o cursor (só com mouse): coordenadas com 4 casas, distância até você, hora solar verdadeira (pelo ponto
  subsolar), altura do Sol e período (crepúsculos civil, náutico e astronômico), temperatura, pressão, vento com
  direção e rajadas, chuva e nuvens baixas, médias e altas do GFS da hora mostrada.
- Dados de tempo robustos: cada leitura repete até 3 vezes em falha de rede, tempo ou 5xx; nuvens, camada e
  temperaturas carregam independentes (`Promise.allSettled`); sem manifest, novas tentativas em 30 s, 1, 2 e até 5 min,
  na volta da conexão e ao reabrir a aba; tocar na nota mostra o motivo e "Tentar agora".

Mapa detalhado (1.9.1, `globo-regiao.js`): nível dos quadros do OSM e quantidade (até 16 × 16) calculados pelo tamanho do
canvas em pixels de desenho, para ~0,85 pixel do mapa por pixel da tela, até o nível 17; zoom mínimo de ~3 km de altura.
À noite o mapa fica visível em tons escuros e a imagem de luzes da NASA (10 km por pixel) vira só um brilho sobre ele.

Tempo na Terra (1.9.0): um botão com o instante ("Agora · 19:03" ou "sex 00h · previsão"); ao tocar, abre a linha do
tempo (faixa com os dias e botão de animar). Fora de agora, "Agora" volta ao tempo real.

Iluminação da Terra (1.8.1): sempre a real, sem camada própria. Terminador entre o Sol 3° acima e 3° abaixo do
horizonte, faixa quente estreita no nascer e no pôr, luzes das cidades acesas até o fim do crepúsculo civil (−6°) e
apagadas pelas nuvens, noite quase preta com luar pela fase, nuvens noturnas só como sombra escura e reflexo do Sol
no mar discreto.

Dia e noite desligável (1.9.9): botão de meia-lua (`alternarDiaNoite`). Desde a 1.12.3 o Globo sempre abre com o dia e a noite desligados e sem nuvens (camada "Terra"); nada disso é guardado entre visitas, quem liga é o usuário.
Desligado, `iluminarDeFrente()` põe o uniforme `sol` atrás e um pouco acima de quem olha a cada quadro, então o lado
visível fica todo de dia; o Sol, a Lua e as estrelas continuam nas posições reais.

Nomes de cidades por zoom (1.9.9): além do nível de zoom, `posicionarCidades` limita a quantidade pelo tamanho do disco
da Terra na tela (`(raioPx/110)²·3`), então a Terra pequena no modo Espaço fica sem nomes e a Terra inteira com poucos.

Zoom contínuo Terra ↔ sistema solar (1.9.10): afastar além de `DIST.max` chama `entrarNoSistemaPelaTerra()`, que leva
a direção da câmera do referencial da Terra para o da eclíptica (desfaz o tempo sideral e aplica a obliquidade J2000),
foca a Terra do sistema solar na distância em que ela tem o mesmo tamanho na tela (`DIST.max × raio`) e mantém o norte
da Terra para cima de perto; o céu de fundo não se mexe na troca. Ao afastar, o foco passa aos poucos para o Sol
(`moverFoco`, entre 1,2 e 7 unidades) e o "para cima" para o norte da eclíptica. Aproximar de volta abaixo desse tamanho
chama `voltarParaTerraPeloZoom()`, o caminho inverso. A passagem para a Via Láctea continua pedindo insistência no limite.

Saída das escalas (1.9.11): o botão `.globo-voltar` ("‹ Terra" no sistema solar, "‹ Sistema solar" na Via Láctea) fica
sempre à vista, fora do grupo que se recolhe na tela limpa; `mudouEscala()` o atualiza a cada troca e conta as trocas
(`G.trocasDeEscala`), para a pinça em curso recomeçar da distância nova (`ancorar`). Na pinça, o quanto se passou do
limite vale pelo tamanho do gesto (`definirDist(d, true)`), não pela soma dos eventos, que no celular abria a Via Láctea
logo depois de entrar no sistema solar.

Referencial da cena: fixo na Terra, raio 1 = 6.371 km, `latLonVec(lat, lon) = (cos·cos, sen, −cos·sen)`. Sol, Lua e
planetas entram pelo ponto sob o astro (ascensão reta menos o tempo sideral, do Astronomy Engine), as estrelas pelo
grupo girado de −GST. No sistema solar, coordenadas heliocêntricas da eclíptica J2000 com distância comprimida
(`1,25·UA^0,45`) e direção real.

Sistema solar (1.7.0):
- Planetas pelo Astronomy Engine (VSOP87); a órbita desenhada é uma volta pela própria efeméride, centrada em agora.
  Cada malha é orientada a cada quadro pelo polo e pelo meridiano principal da IAU (`orientacao`): eixo inclinado
  correto (Urano deitado, rotação retrógrada de Vênus) e, na Terra, Greenwich no lugar do tempo sideral.
- Luas: Lua (ELP/MPP02) e galileanas (L1.2) pelo Astronomy Engine; as outras 16 por elementos osculantes do JPL
  Horizons no dia (`corpos.json`). Em volta do planeta, distância `r·(1 + ln(d/R))` (r raio na tela, R raio real) e
  direção real. Anéis de Saturno nos raios reais (C, B, Cassini, A, Encke) na mesma escala. As luas aparecem quando a
  câmera chega a 40 raios do planeta; a Lua, sempre.
- Corpos menores: 28 do JPL SBDB (planetas anões e candidatos, asteroides visitados por sondas, cometas periódicos),
  órbita kepleriana em volta do Sol; a órbita dos anões fica à mostra, a dos outros ao tocar.
- Cinturões: 6.000 asteroides do cinturão principal, 1.500 troianos de Júpiter e os transnetunianos numerados, com a
  equação de Kepler resolvida no vertex shader (`VERTEX_POP`): atributos P·a, Q·b e (e, M, n); a CPU só passa os
  dias. Sem `corpos.json`, anéis ilustrativos avisados no cartão.
- Navegação: câmera em volta de um foco (`G.foco`); "Ir até" no cartão ou dois toques levam a câmera ao corpo e o
  seguem; planetas com luas enquadram o sistema de luas (16 raios). "Visão geral" volta ao Sol. Zoom multiplicativo.
- Filtros (`prefs` `globo:filtrosEspaco`): estrelas por magnitude, Via Láctea, objetos de céu profundo, nomes, linhas e nomes das constelações, planetas no céu, trilhas, órbitas, luas, corpos menores,
  cinturões, sondas, rotas e nomes.
- Montagem em partes (`pausa` entre planetas, populações e sondas): nenhuma tarefa longa enquanto o Globo abre.

Céu profundo e navegação livre (1.8.0):
- Estrelas em 3D: no sistema solar o grupo das estrelas gira −ε (eclíptica) e cada estrela com paralaxe vai para
  `direção·1,25·(d_pc·206.264,8)^0,45`, a mesma compressão dos planetas. O brilho visto é recalculado no shader a
  partir da distância real até a câmera (`camReal`, descomprimida na CPU): `m = M + 5·log10(d) − 5`. O Sol entra como
  vértice especial (M = 4,83), aceso a partir de 12 unidades da origem; além de 60 (uns 5.000 UA) a maquete do sistema
  solar some e só o rótulo do Sol fica. Estrelas sem distância ficam ao fundo, a 4.000 unidades da câmera.
- `noFundo` (`z = 0,99999·w`): estrelas, Via Láctea e objetos nunca são cortados pelo plano distante. `projetar`
  (`globo-espaco.js`) ignora o plano distante, para tocar e rotular estrelas além dele.
- Céu de fundo real (1.9.9, cubo em 1.9.10), NASA SVS Deep Star Maps 2020. No computador, o mapa "starmap" de 16k
  (1,7 bilhão de estrelas do Gaia DR2 com a Via Láctea) em cubo de seis faces nos eixos do equador J2000
  (`vendor/ceu/cubo`, 2.048 px por face primeiro e 4.096 px onde `maxCubemapSize` e a memória comportam): o fragmento
  `FRAGMENT_CUBO` leva a direção da cena para J2000 (`paraJ2000`) e amostra o cubo, sem costura nem polos esticados. As
  faces são decodificadas por `ImageBitmapLoader`, fora da linha principal. No celular, o mapa "milkyway" (só a luz
  difusa) equirretangular de 4.096 px (`FRAGMENT_FUNDO`, AR e declinação por pixel, `textureGrad` com derivada contínua
  em AR 0h), com as estrelas do app por cima. A orientação dos arquivos originais (0h no centro, AR para a esquerda) é
  detectada em `montar-ceu-fundo.py` pelo brilho de quatro regiões; as estrelas brilhantes do cubo foram conferidas
  com as posições de catálogo (Sirius, Canopus, Vega, Arcturus, Rigel).
- Texturas reais (1.9.9): `texturaReal(nome)` e `anelReal()` em `globo-texturas.js` carregam
  `vendor/texturas/planetas/<corpo>-<2048|4096>.jpg` (4096 no computador; Urano e Netuno só 2048) por cima da textura
  procedural, que fica como reserva enquanto a imagem não chega. Usadas no Sol, nos planetas, no anel de Saturno e na
  Lua (sistema solar e Lua da Terra).
- Objetos de céu profundo: pontos dimensionados pelo tamanho angular real (`pxPorGrau = altura/fov`), cor por tipo
  (`TIPOS_OBJETO`), ficha em `cartaoObjeto` (`globo-ceu.js`).
- Filtro por magnitude no shader (`uniforms.limite`): 21 (todas), 6,5, 4,5, 2,5 ou nenhuma.
- Navegação livre (botão no canto inferior direito do sistema solar): câmera solta (`G.livre`: posição, guinada e
  arfagem, Euler YXZ). Arrastar olha em volta; pinça, roda ou W/S avançam com passo proporcional à distância da
  superfície mais próxima (`distanciaProxima`: Sol, planetas, luas, corpos menores, sondas e estrelas); dois toques
  voam até o objeto tocado (parando a 6 raios) ou ao longo do raio tocado; "Ir até" na ficha de uma estrela leva até
  ela. Planos próximo e distante se ajustam à escala. Limite de 7.000 unidades (~1 kpc), porque o catálogo é centrado
  no Sol e fica rarefeito além disso. Um toque no mesmo botão, ou "Visão geral", volta ao modo de órbita.
- `scripts/globo/montar-ceu-profundo.py` gera os quatro arquivos de `vendor/ceu` a partir do CSV do HYG e dos
  `messier.json` e `mw.json` do d3-celestial.
- Gaia DR3 (1.8.7): `scripts/globo/montar-ceu-gaia.py`, rodado pelo workflow `ceu-gaia.yml` (o Gaia Archive não é
  acessível do ambiente de desenvolvimento), consulta o TAP com `MAXREC` (sem ele o serviço corta em 50 mil linhas sem
  avisar) e grava `estrelas-gaia.bin` no próprio branch. O app junta HYG e Gaia num só conjunto de colunas
  (`profundas.nHyg` marca onde o Gaia começa). Em aparelho lento, a qualidade adaptativa desenha só a metade mais
  brilhante do Gaia (nível 2) ou só o HYG (nível 3), por `setDrawRange`, sem tirar nada das fichas.
- Objetos NGC/IC do OpenNGC (`montar-ceu-profundo.py` com `NGC.csv` e `addendum.csv`): sem nome nem anel, só mancha fraca;
  os de Messier, os austrais famosos e os que têm nome em português ganham anel e rótulo.
- Rótulos do espaço não ficam sob os controles visíveis (`zonasDosControles`); com os controles recolhidos, usam a tela toda.

Regras de visibilidade (constantes `VIS` em `ceu.js`): céu escuro com Sol a −6° ou menos (planetas muito brilhantes a
partir de −1° a −4°, pela magnitude); pelo menos 10° de altura; satélite visível só iluminado pelo Sol (sombra
cilíndrica da Terra) com o céu do observador escuro; elementos orbitais com mais de 3 dias são descartados. As nuvens
de cada item usam a mesma mediana dos modelos e os mesmos limites (45% e 75%) da aba Hoje.

Dados gerados pelo `globo.yml` (`scripts/globo/atualizar.py`): GFS 0,5° (NOMADS), mosaico infravermelho (NASA GIBS),
ciclones (GDACS e NHC), elementos orbitais (CelesTrak) e, uma vez por dia, os vetores das 16 sondas pelo JPL Horizons
(`sondas.json`: rota desde o lançamento até 2 anos à frente, trecho recente de 200 dias para cada lado com passo de 1
dia, ou 12 h para a Parker, e trecho fino de 6 h em volta de agora; para o James Webb, também os vetores em relação à
Terra no último ano). Uma vez por dia, também `corpos.json`: elementos das luas (Horizons, centro no planeta), dos 28
corpos menores (`sbdb.api` com `full-prec`) e das populações dos cinturões (`sbdb_query.api`, classes MBA, TJN e
TNO). `workflow_dispatch` com `so=sondas` ou `so=corpos` força a regeração.

Pré-carregamento: assim que a Terra aparece, `prepararEspaco` monta em tempo ocioso os satélites, os planetas no céu e
o sistema solar com as sondas, tudo escondido; abrir Espaço ou Sistema solar só torna visível.

### 12.x Escalas, camadas, carregamento e universo (1.12.0)

**Divisão da tela.** O Globo deixou de ter os botões "Espaço", "Sistema solar", "Filtros" e as fichas de grupos de
satélites. No lugar há dois controles, iguais em toda escala:

- **Escalas** (`globo-escalas.js`): Terra, Órbita da Terra, Sistema solar, Vizinhança do Sol, Via Láctea, Grupo Local,
  Volume Local, Laniakea, Teia cósmica, Universo profundo e Universo observável. No computador (`min-width: 1100px` e
  `pointer: fine`) é uma régua vertical à esquerda, sempre à vista, com a escala atual acesa. No celular, fora da Terra,
  ficam no alto o botão "‹ Terra" (saída sempre visível, fora do grupo que se recolhe) e o nome da escala, que abre a
  lista; na Terra, a lista abre pelo botão de escalas da coluna da direita. O zoom continua contínuo: a régua só dá nome
  ao lugar (`idAtual`, lido algumas vezes por segundo no laço) e leva direto a ele (`irParaEscala` em `globo.js`, que
  monta o que faltar no caminho e ignora pedidos antigos pelo contador `G.pedidoEscala`). A raiz ganha
  `data-escala`, que o CSS usa para tirar de cena os controles do tempo fora da Terra.
- **Camadas** (`globo-camadas.js`): um painel escuro (à direita no computador, de baixo para cima no celular, no máximo
  70% da altura) com as seções da escala atual. Cada módulo descreve as próprias seções (`secoesCamadas` em `globo.js`,
  `globo-espaco.js` e `globo-galaxia.js`) como itens `caixa` (liga/desliga) ou `opcoes` (uma entre várias); o efeito
  aparece na hora. As escolhas ficam em `prefs`: `globo:satelites`, `globo:camadasUniverso`, `globoGrade`,
  `globoSemCidades`.

**Carregamento** (`globo-carga.js`). Ao abrir a aba, uma tela cobre o globo com uma barra de progresso até tudo estar
baixado e montado: Terra, tempo, contornos e cidades, satélites e sondas, sistema solar, Via Láctea, universo, imagens
e nomes (inclui as 800 mil estrelas com distância). Cada etapa tem um peso proporcional ao tempo medido e avança
quando o trabalho dela termina (`G.carga.etapa(id, fracao)`), chamada por `carregarTudo` e `prepararEscalas` em
`globo.js`, por `prepararEspaco` e por `prepararGalaxia`. Etapa que falha conta como encerrada, para a tela nunca ficar
presa; depois de 9 s aparece "Entrar agora", que abre o Globo com o resto carregando ao fundo. Depois da barra, a troca
de escala é imediata. Na segunda visita os arquivos vêm do cache do navegador.

**Cosmologia** (`cosmologia.js`). ΛCDM plano com os parâmetros do Planck 2018 (H0 = 67,66 km/s/Mpc, Ωm = 0,3111, Ωr
pela temperatura de 2,7255 K e Neff = 3,046). Distância comóvel, tempo da luz e idade vêm de uma tabela em ln(1+z)
integrada por Simpson e lida com interpolação de Hermite (erro abaixo de 1e-4 contra a integração direta, conferido no
teste). Resultados: idade de 13,79 bilhões de anos, horizonte de partículas a 46,2 bilhões de anos-luz, última
dispersão (z = 1089,8) a 45,3 bilhões. Todo objeto que só tem desvio para o vermelho usa essa conta (antes a galáxia
usava H0 = 70 e a lei de Hubble linear); o desvio é levado ao referencial da radiação cósmica de fundo pelo dipolo do
Planck (369,82 km/s para l = 264,021°, b = 48,253°).

**Universo** (`globo-universo.js`, mesma cena da Via Láctea, em kpc). Tudo é catálogo medido, montado por
`scripts/globo/montar-universo.py` a partir dos arquivos de `scripts/globo/fontes/universo/`, que o workflow
`universo-fontes.yml` baixa do VizieR (espelho do CfA), do NASA Exoplanet Archive, do SDSS e do IRSA, porque o ambiente
de desenvolvimento não alcança esses servidores:

| Camada | Fonte | Quantos |
|---|---|---|
| Galáxias próximas com distância direta | Karachentsev et al. 2013 | 869 |
| Teia cósmica | 2MASS Redshift Survey, Huchra et al. 2012 | 43.418 |
| Levantamentos profundos | 6dFGS DR3, SDSS DR10 (1 em 3), BOSS DR12 (1 em 8) | 458.278 |
| Aglomerados em raios X | MCXC, Piffaretti et al. 2011 | 1.743 |
| Superaglomerados | MSCC, Chow-Martínez et al. 2014 | 601 |
| Vazios | VoidFinder no SDSS DR7, Douglass et al. 2023 | 1.163 |
| Quasares | SDSS DR16Q, Lyke et al. 2020 (1 em 8) | 93.797 |
| Radiação cósmica de fundo | Planck SMICA (release 2), por `montar-cmb.py` | mapa de 4096 px (2048 no celular) |

Além deles, a lista `NOTAVEIS` traz objetos com coordenadas e desvio publicados (quasares históricos, as galáxias
mais distantes confirmadas, campos profundos, muralhas e o Grande Atrator), e os anéis do tempo da luz marcam de onde
a luz saiu há 1, 2, 4, 6, 8, 10, 12 e 13 bilhões de anos. O brilho de cada nuvem de pontos cai com o zoom, porque de
longe milhares de pontos se somam no mesmo pixel. As fatias e os cones são a área do céu de cada levantamento, o que a
Ajuda diz. Nomes na tela: só Abell e nomes populares; as siglas de levantamento ficam no cartão.

**Via Láctea** (`globo-catalogos.js`, `vendor/ceu/catalogos.json`): 4.084 aglomerados estelares (Hunt & Reffert 2023,
só a amostra confiável do artigo: CST > 5 e classe do diagrama cor-magnitude > 0,5), 2.480 pulsares com distância
(catálogo ATNF na edição do VizieR, que é mais antiga que a do site do ATNF) e 6.445 exoplanetas agrupados em 4.837
estrelas (NASA Exoplanet Archive). Cada um é um ponto tocável com cartão; a distância dos pulsares é estimada pela
dispersão do sinal quando não há paralaxe, e o cartão diz isso.

**Fotografias de galáxias (1.12.2)** (`montarFotos` em `globo-galaxia.js`, `vendor/galaxias`). 35 galáxias próximas
e famosas aparecem com a fotografia real no lugar do disco desenhado: Andrômeda, Triângulo, as Nuvens de Magalhães,
M51, M81, M82, M101, Sombrero, M87, Centaurus A, M83, as Antenas e outras. A lista fica em
`scripts/globo/imagens-galaxias.json`; o workflow `galaxias-imagens.yml` roda `baixar-imagens-galaxias.py`, que busca
cada imagem no Wikimedia Commons (só licenças livres), recorta, apaga o fundo, mede o centro e o eixo maior da galáxia
na própria imagem e grava duas versões (até 2048 px no computador, 1024 px no celular) e `galaxias.json`, com autor,
licença e página de cada uma. Na cena, cada fotografia é um plano virado para o Sol, na posição do catálogo, com o
tamanho físico pelo diâmetro D25 do HyperLEDA e o eixo maior girado para o ângulo de posição do mesmo catálogo: é a
galáxia como a vemos da Terra, e por isso `irAte` chega nela pelo lado do Sol. De outros ângulos o plano é visto de
viés, o que é um limite do método (não existe fotografia de outro ponto de vista). A fotografia só acende quando ocupa
mais de 18 px na tela; o cartão do objeto mostra autor e licença. A imagem da Grande Nuvem de Magalhães é em
infravermelho (Spitzer e Herschel) e a de M110 é do 2MASS, também em infravermelho; a de Centaurus A soma o visível
às ondas submilimétricas e aos raios X. A régua de escalas passou a contar a distância do foco ao Sol: perto de outra
galáxia o lugar mostrado é o Volume Local, e não mais "Via Láctea".

**Testado e não testado.** Testado no Chromium (renderização por software) em 1600×900 e no perfil do iPhone 13: a
barra de carregamento até o fim, todas as escalas pela régua e pela lista, o painel de camadas, a pinça por CDP para
fora e a volta pelo "‹ Terra". Não testado em iPhone real nem com placa de vídeo real: o tempo de carregamento e a
fluidez com 458 mil galáxias no celular (onde metade delas é desenhada) são estimativas.

### 12.y Fluidez e imagem do universo (1.12.3)

**O que foi medido.** Perfil de CPU pelo protocolo do Chromium em cada escala: o JavaScript do laço ocupa menos de 1% do
tempo; o custo está na placa de vídeo. Antes desta versão, a Terra desenhava 815 mil pontos por quadro (as 683 mil
estrelas do Gaia, invisíveis atrás do globo) e a teia cósmica 1,6 milhão, dos quais 800 mil eram as estrelas reais da
vizinhança do Sol com brilho zero. As texturas (imagem da Via Láctea, mapa do Planck, fotografias de galáxias) eram
decodificadas e enviadas à placa de vídeo no primeiro quadro em que apareciam, o que engasgava a primeira visita a
cada escala.

**O que mudou.**

- *Só se desenha o que aparece.* As estrelas reais da cena da galáxia somem quando a câmera se afasta do Sol
  (`atualizarGalaxia`). Olhando a Terra, o catálogo profundo fica só com o HYG (`nivelEstrelas` em `globo.js`); no
  celular o Gaia só entra, pela metade, na viagem entre as estrelas.
- *Nada chega atrasado à placa de vídeo.* `aquecerCena` (Terra e sistema solar) e `aquecerTexturas` (universo) enviam
  todas as texturas e compilam os shaders durante a barra de carregamento. As fotografias de galáxias são decodificadas
  fora da linha principal (`createImageBitmap`, em `texturaDeBlob`); fica na memória uma prévia de 512 px de cada uma e
  a imagem inteira (já baixada) só vira textura quando a galáxia passa de 300 px na tela, no máximo 4 ao mesmo tempo
  (2 no celular). Antes eram 35 texturas de 2048 px permanentes, cerca de 750 MB de memória de vídeo.
- *Cena parada não é redesenhada.* No universo, `precisaDesenhar` compara câmera, tamanho e revisão do conteúdo
  (`GX.revisao`, que sobe quando uma camada muda ou uma textura chega); sem mudança, o quadro anterior continua na
  tela (um quadro a cada 400 ms por segurança). Na Terra, parada, vai um quadro a cada três (o pulso do marcador).
- *Qualidade adaptativa nos dois sentidos* (`medirQualidade`, `aplicarQualidade`): mediana do tempo por quadro em
  janelas de 50 quadros desenhados; abaixo de ~43 quadros por segundo desce um nível (resolução 100%, 85%, 72%, 60%,
  50% da inicial, com piso de 1 no celular e 0,6 no computador; fração dos pontos dos levantamentos 100%, 80%, 60%,
  45%, 35%, em ordem embaralhada e com o brilho compensado); com folga por ~7 s sobe um nível, e trava a subida se
  precisar descer de novo.
- *Sem desfoque de fundo sobre o canvas.* `backdrop-filter` em botões por cima de um WebGL que muda a cada quadro custa
  caro no iPhone; os controles do Globo têm fundo liso. Os nomes que acompanham a câmera têm camada própria
  (`will-change: transform`).

**Imagem do universo** (`globo-pos.js`). A cena do universo é desenhada num alvo meio-flutuante: milhares de galáxias
somadas no mesmo pixel guardam o brilho real em vez de estourar no branco. Depois vêm o halo (pirâmide de reduções de
13 amostras e ampliações em tenda, de 3 a 6 níveis conforme o lado menor da imagem), com força que cresce da Via Láctea
(0,16) para a teia cósmica (até 0,71), e a curva de tom, que deixa intacto tudo até 0,55 (fotografias) e comprime o
resto pelo canal mais forte, sem mudar a cor. Os materiais prontos do three.js da cena são adaptados (`adaptar`) para
escrever na mesma convenção de cor. Sem alvo meio-flutuante, o desenho é direto, sem efeitos.

- *Galáxias dos levantamentos*: núcleo nítido e halo fraco; as que estão mais perto da câmera que o foco ficam maiores
  e mais claras (profundidade ao atravessar a teia). A cor vem da densidade local, medida no próprio catálogo
  (`densidadeLocal`: vizinhos numa grade, em posto percentual): azul nos vazios e filamentos finos, dourado nos nós. É
  uma medida derivada, não um dado do levantamento, e a nota de fontes diz isso.
- *Radiação cósmica de fundo*: vista de fora, a metade da casca virada para a câmera fica transparente, só com o
  contorno aceso, e a parede do fundo aparece cheia na borda e se apaga para o centro, onde ficam as galáxias.

**Testado e não testado.** Testado no Chromium com renderização por software (1600×900 e perfil de iPhone 13): todas
as escalas, a pinça por CDP, a volta à Terra, a contagem de quadros desenhados com a cena parada e as 35 fotografias.
A renderização por software não mede fluidez: a taxa de quadros no iPhone e numa placa de vídeo real não foi medida
aqui, só os fatores que a determinam (pontos por quadro, texturas enviadas antes, redesenhos).

### 12.z Naves em 3D e novo desenho dos planetas (1.14.0)

Pedido do Gustavo em 26/11/2026: satélites e sondas modelados de verdade, filtro para ver só eles, e planetas em alta
qualidade (o Saturno aparecia com a sombra em cunha, a borda serrilhada e os anéis sem divisões).

**Naves** (`globo-naves.js`). Cada nave é montada peça por peça (`montador`: caixa, cilindro, prato, painel, haste,
placa, asa), em metros, a partir das dimensões públicas, e vira uma malha só, com cor e acabamento por vértice (liso,
painel solar com células, manta térmica, espelho). São maquetes feitas à mão, não os arquivos de engenharia das
agências: 14 modelos de sondas e telescópios (James Webb, Voyager, Pioneer, New Horizons, Parker, Juno, Europa Clipper,
JUICE, Psyche, Lucy, BepiColombo, Solar Orbiter, OSIRIS-APEX e Hera), três de naves da Terra com modelo próprio (ISS,
Tiangong e Hubble) e cinco de tipo (GPS, meteorológico geoestacionário, meteorológico polar, estágio de foguete e
satélite comum; `modeloDoSatelite` escolhe pelo nome do catálogo e pela órbita). O cartão diz quando o desenho é do
tipo e não daquela nave.

- *Tamanho.* A nave real não apareceria ao lado de um planeta: o shader garante um raio mínimo em pixels (`pxMin`, ou
  o atributo `px` por instância). De longe é uma miniatura; em "Ir até", a câmera chega e a nave ocupa a tela.
- *Sistema solar.* Cada sonda é uma malha no lugar do antigo ponto, com +Z voltado para o Sol (`lookAt`). Perto de um
  planeta, a posição passa para a escala logarítmica das luas em volta dele sempre que ela afasta a nave mais do
  centro do que a escala do sistema (as duas se emendam sem salto); sem isso o James Webb, a Juno e as naves em
  sobrevoo ficariam dentro do planeta, que é desenhado ampliado.
- *Órbita da Terra.* Uma malha instanciada por tipo (`montarNaves`), no lugar dos pontos: +Z para a Terra, +Y na
  direção do movimento. Estações com 20 px de raio, o satélite tocado com 58 px, os demais com 7 px. Quem está
  acoplado a uma estação faz parte do modelo dela. Na sombra da Terra a nave escurece. Como o modelo ampliado pode ser
  maior que a altura da órbita, a profundidade dele é achatada em volta do centro (`achatar`), e a Terra não o corta.
- *Filtro.* "Só a Terra e os satélites" (órbita) e "Só sondas e telescópios" (sistema solar): `derivarFiltros` aplica
  o modo por cima das escolhas gravadas, sem apagá-las.
- *Rota.* A rota inteira da sonda tocada continua à mostra depois de fechar o cartão, até outra sonda ser tocada
  (`destacarRota`). Os nomes não aparecem mais por baixo do cartão aberto nem dos botões de escala.

**Planetas, luas e anéis** (`globo-planetas.js`). Material próprio no lugar do `MeshStandardMaterial`: achatamento
polar da IAU (Saturno 9,8%, Júpiter 6,5%), terminador suave, escurecimento de borda nos gigantes gasosos, brilho da
atmosfera no limbo, luzes das cidades na noite da Terra e borda suavizada no próprio shader (não depende da resolução).
Os anéis de Saturno recebem a sombra do planeta e projetam a deles sobre ele (raio pelo plano do equador, na mesma
escala logarítmica do desenho); vistos pelo lado sem Sol mostram só a luz que atravessa, e um ruído radial acrescenta
a estrutura fina dentro das faixas da textura. "Ir até" chega sempre pelo lado iluminado (40° da direção do Sol; em Saturno, 30° acima do plano dos anéis).
No celular, a resolução no sistema solar não desce de 1,5.

**Testado e não testado.** Testado no Chromium (renderização por software), em 1600×900 e no perfil do iPhone 13: os
14 modelos de sondas em "Ir até", ISS e Tiangong tocadas, o filtro de satélites, Saturno de vários ângulos. Não
testado em iPhone real: a fluidez com os modelos e com a resolução mínima de 1,5.

### 12.w Zoom contínuo, mapas reais das luas e estrelas de perto (1.16.0)

**Zoom contínuo do sistema solar até fora da Via Láctea.** Não há mais troca de cena à vista nem viagem automática.
A cena do sistema solar (distâncias comprimidas, `DIST_ESCALA · UA^DIST_EXP`) vai agora até 60 parsecs do Sol
(`DIST_MAX_SISTEMA = cenaDoKpc(PONTE.inicio)`): depois dos planetas a câmera passa entre as estrelas vizinhas, que
estão na distância medida do catálogo. Dali em diante a cena é a da galáxia, em kpc reais. A passagem é a **ponte**
(`PONTE` em `globo-escalas.js`: `inicio` 0,06 kpc, `fim` 1,2 kpc):

- ao passar de `inicio`, `abrirGalaxia({ voar: false })` troca a cena sem mexer em latitude e longitude da câmera; a
  distância vira kpc (`kpcDaCena` / `cenaDoKpc` em `globo.js` convertem entre as duas cenas);
- entre `inicio` e `fim` as duas cenas são desenhadas no mesmo quadro: a do sistema solar direto na tela e a da
  galáxia por cima, com peso `1 − G.ponte` (`pos.desenhar(cena, camera, peso)` mistura o resultado em vez de
  substituir). `pesoDaPonte` (globo-galaxia.js) dá o peso pela distância ao Sol, em escala logarítmica;
- a câmera da galáxia começa no referencial do sistema solar (eclíptica) e gira aos poucos para o da Galáxia
  (`GX.giro`, de `fim` até 8 kpc; `giroDaEcliptica` calcula a rotação entre as duas cenas), então a direção do olhar
  e o "para cima" não saltam;
- o foco acompanha o zoom (`focoDoZoom`): Sol até 2 kpc, deslizando até o centro da Galáxia em 40 kpc. Assim, ao
  afastar, a Via Láctea aparece inteira e centrada só com o gesto do usuário; aproximar faz o caminho de volta e,
  abaixo de `inicio`, devolve à cena do sistema solar na mesma direção. Ir até um objeto desliga esse foco
  automático (`GX.focoAuto`), que volta quando uma viagem termina no Sol ou no centro.

Pela régua de escalas a viagem automática continua existindo, partindo da vista atual (sem o salto para perto do
Sol). Entre as estrelas e as galáxias o mesmo gesto rende mais (`forcaDoZoom`: 1,5 além dos planetas, 1,8 na galáxia).
De 1 parsec em diante o lugar se chama "Vizinhança do Sol" na régua. A mais de 40 unidades, o foco num planeta
desliza para o Sol.

**Mapas reais das luas e de Plutão.** `scripts/globo/baixar-mapas-corpos.py` (workflow `mapas-corpos.yml`, sob
demanda) procura no Wikimedia Commons o mapa cilíndrico de cada corpo de `scripts/globo/mapas-corpos.json`, aceita
só proporção 2:1 e licença livre, e grava `vendor/texturas/corpos/<id>-2048|1024.jpg`, `mapas.json` (arquivo,
autor, licença) e `contato.jpg` (folha para revisão humana). Os arquivos aprovados ficam fixados em `arquivos`; a
busca só vale para quem ainda não tem. No app, `texturaCorpoReal` (globo-texturas.js) carrega 2.048 px no computador
e 1.024 no celular. Mapas parciais (a Voyager 2 só viu o sul das luas de Urano; a New Horizons não viu o sul de
Plutão) têm a área nunca fotografada preenchida com a cor média do corpo, escurecida (`preencherSemImagem`), e o
cartão diz isso. As luas passam a ter rotação síncrona (`orientarLua`): o meridiano 0° olha para o planeta. O centro
de cada mapa (0° ou 180°) foi conferido por uma formação conhecida: Herschel em Mimas, o lado escuro de Jápeto,
Xanadu em Titã e Sputnik em Plutão (180°); Pele em Io, Pwyll em Europa, Valhalla em Calisto e Stickney em Fobos
(0°, `MAPA_CENTRO_ZERO`). Não conferido, por falta de referência segura: luas de Urano, Tritão e Caronte. Corpo sem mapa aprovado continua com a textura desenhada e o cartão avisa.
Todos os mapas reais entram na barra de carregamento (`texturasReaisProntas`).

**Estrelas de perto** (`globo-estrela-perto.js`). No modo 3D, as até quatro estrelas com maior tamanho na tela
ganham uma esfera: cor pela temperatura, células de convecção (poucas e grandes nas gigantes), escurecimento de
borda, manchas nas frias e um halo. O raio vem de medidas de interferometria para 28 estrelas conhecidas (`MEDIDAS`,
por número Hipparcos) e, para as outras, da estimativa `fisicaEstelar`: temperatura por B−V (Ballesteros 2012),
correção bolométrica (Reed 1998) e lei de Stefan-Boltzmann. Conferência da estimativa contra as medidas (raios
solares, estimado/medido): Sirius 1,85/1,71; Vega 2,70/2,5; Procyon 1,99/2,05; Altair 1,79/1,8; Arcturus 29,8/25,4;
Pollux 10,3/9,06; Aldebaran 60/45; Rigel 83/79; Betelgeuse 510/764; Antares 832/680; Deneb 99/203; Spica 12,1/7,5.
Erro típico de 10 a 30% nas anãs e gigantes; maior nas supergigantes (distância incerta) e nas estrelas muito
quentes. O desenho da superfície é ilustração: nenhuma estrela além do Sol tem mapa. O raio na cena passa pela
mesma compressão das distâncias (o Sol tem 0,11 unidade). "Ir até" e a navegação livre param fora do disco.

**Conferência com fontes oficiais.** Raios médios e polos de rotação de `PLANETA_FISICO` e raios de `LUAS`
(globo-corpos.js) conferidos com o relatório IAU WGCCRE 2015 e as fichas da NASA (NSSDC Planetary Fact Sheets):
iguais na precisão mostrada. Achatamentos de `globo-planetas.js` iguais aos das fichas da NASA.

**Testado e não testado.** Testado no Chromium (renderização por software), 1600×900 e perfil do iPhone 13: zoom
pela roda e por pinça do sistema solar ao Grupo Local e de volta; luas com mapa (Mimas, Encélado, Dione, Jápeto,
Titânia, Caronte) e Plutão; Sirius, Betelgeuse, Arcturus e Rigel de perto. Não testado em aparelho real: a fluidez
da ponte (duas cenas no mesmo quadro) e o custo das esferas no iPhone.


### 12.v Observatório: planejamento para telescópio e astrofotografia (1.17.0)

Botão **Observatório** no bloco "Céu de hoje" (`criarBlocoCeu` em `globo-ceu.js`). Abre um `<dialog class="obs">` em
tela inteira, sempre escuro nos dois temas, com saída sempre visível (`×`). É a parte técnica do app: os textos usam
a terminologia de quem observa (ascensão reta, ângulo horário, massa de ar). No celular há três abas (Noite, Alvos,
Carta/Alvo); a partir de 1100 px as três partes ficam lado a lado.

**Separação.** `js/observacao.js` só calcula (sem DOM) e `js/globo-observar.js` só monta a tela. A previsão do tempo
entra por `previsaoMediana(estadoApp, variavel)` (`globo-ceu.js`), a mesma mediana dos modelos da aba Hoje;
`nuvensPrevistas` passou a ser um caso dela. Nenhuma chamada nova de rede: os catálogos são os do Globo
(`vendor/ceu/estrelas.json` e `objetos.json`).

**Constantes.** Tudo em `OBS` (`observacao.js`): alturas do Sol nos crepúsculos (−6°, −12°, −18°), altura mínima do
alvo (30° para céu profundo, 15° para planetas e Lua), extinção (0,25 mag por massa de ar), seeing típico (2,5″),
tabela de Bortle (limite a olho nu e brilho do fundo do céu por classe, valores típicos) e os pesos da nota (`OBS.nota`).

| Função | O que faz |
|---|---|
| `noiteDe(obs, refMs)` | Noite em curso ou a próxima: pôr e nascer do Sol, fim e início dos três crepúsculos (altura geométrica do centro do Sol, `SearchAltitude`), janela escura (`escuro.tipo` cai de astronômica para náutica e civil em latitude alta), nascer e pôr da Lua dentro da noite e os trechos de céu escuro sem Lua (`semLua`). |
| `proximasNoites`, `nivelDaNoite` | Dez noites seguintes com horas sem Lua, fração da Lua e mediana das nuvens nas horas escuras; nível ótima, boa, regular, ruim (limites no JSDoc e na tela). |
| `janelaFixa(ra, dec, obs, inicio, fim, altMin)` | Janela de um alvo fixo pela trigonometria do ângulo horário (`semiArco`, `altAz`): O(1) por objeto, ordena os 12 mil objetos em ~50 ms. Conferida nos testes contra a curva numérica do Astronomy Engine (diferença de até 4 min, pela refração). |
| `apontamento(alvo, obs, t)` | Altura e azimute com refração, AR e Dec J2000 e da data, ângulo horário, tempo sideral local, massa de ar (Pickering 2002), ângulo paralático, constelação. |
| `planoDoAlvo` | Curva de altura do alvo e da Lua a cada 5 min, janela útil, janela útil sem Lua, melhor instante, passagem pelo meridiano, Lua no melhor instante. |
| `claraoDaLua`, `luaSobreAlvo` | Modelo de Krisciunas e Schaefer (1991): quanto a Lua clareia o fundo do céu (mag/arcsec²) pela fase, alturas e separação (separação mínima de 10°, limite de validade do termo de Mie). |
| `alvosDaNoite`, `notaDoAlvo` | Nota de 0 a 100 = altura × tempo × alcance × contraste × Lua × fama (visual) ou enquadramento (astrofoto). A regra aparece na tela em "Como a lista é ordenada". |
| `sistemaSolarDaNoite` | Lua e planetas com janela (Sol abaixo de −6°), magnitude, diâmetro aparente, fração iluminada e abertura dos anéis de Saturno. |
| `luasDeJupiter(t)` | Deslocamento aparente das luas galileanas em raios de Júpiter (leste e norte), com tempo de luz; trânsito e ocultação pelo disco. |
| `optica`, `ocular`, `poseSemRastro`, `rotacaoDeCampo` | Campo, escala (206,265 × pixel ÷ focal), amostragem, Dawes e Rayleigh; aumento e pupila de saída; pose máxima no tripé (deriva sideral exata, regra 500, NPF simplificada); rotação de campo altazimutal. |
| `poloCeleste` | Altura do polo e instante do meio-dia solar (linha norte–sul verdadeira pela sombra). |
| `rotacaoParaHorizonte`, `horizontalDe` | Uma matriz J2000 → horizonte por instante (`Rotation_EQJ_HOR`) para girar as 8.920 estrelas da carta. |
| `condicoes` | Nuvens por camada, risco de orvalho (folga T − Td), vento e transparência pelos limites do JSDoc. |

**Tela (`globo-observar.js`).** Estado único `S`. `recalcular()` refaz a noite escolhida e chama `desenharNoite`,
`desenharAlvos` e `desenharPalco`. O palco mostra a carta do céu inteiro (`desenharCarta` modo `ceu`: zenital
equidistante, norte em cima, leste à esquerda) ou a ficha de um alvo (`abrirAlvo`): bloco "agora" refeito a cada
segundo (`atualizarAgora`), gráfico de altura (SVG), carta de busca (`desenharCarta` modo `busca`: estereográfica
centrada no alvo, zênite para cima, círculos de 0,5°, 2° e 4° e o quadro da câmera girado pelo ângulo paralático em
montagem equatorial) e os números do equipamento. Os rótulos das cartas passam por um teste de colisão, por ordem de
importância. Equipamento (`obs:equipamento`) e modo (`obs:modo`) ficam em `prefs`. A luz vermelha (`obs:vermelho`) é uma camada `mix-blend-mode: multiply` em tom salmão com 80% de opacidade: escurece e avermelha sem apagar as outras cores (na 1.17.0 era vermelho puro; o usuário pediu mais sutil).

**Testado e não testado.** Testes (`test/observacao.test.mjs`, 25): exemplos 12.a e 13.b de Meeus (tempo sideral,
altura e azimute), ordem e alturas dos crepúsculos, trechos sem Lua, janela analítica contra a numérica, limites do
modelo da Lua, óptica, pose e rotação de campo. Teste de tela (`test/e2e/telas.mjs`): abre, lista, abre um alvo, fecha,
sem "null" nem rolagem horizontal, no celular e em 2560×1440. Não conferido contra efemérides externas nesta
versão (USNO e JPL Horizons são bloqueados no ambiente de desenvolvimento): horários do Sol e da Lua e posição das
luas de Júpiter dependem do Astronomy Engine, que o autor valida contra o Horizons. A turbulência (seeing) não é
prevista. Não testado em iPhone real.

### 12.u Fotografias reais do céu profundo (1.18.0)

**O que é.** A ficha de um alvo no Observatório e o cartão de detalhes de um objeto de céu profundo no Globo abrem
com a fotografia real do objeto, quando existe: os 110 objetos de Messier e cerca de cem outros (nebulosas,
aglomerados e galáxias, com peso no céu austral), listados em `scripts/globo/fotos-ceu.json`.

**De onde vêm.** `scripts/globo/baixar-fotos-ceu.py` (workflow `fotos-ceu.yml`, só sob demanda, porque o ambiente
de desenvolvimento não alcança a Wikimedia) pergunta à Wikipédia em inglês qual é a imagem principal de licença
livre do artigo do objeto ("Messier N", "NGC N", "IC N" ou o título dado em `artigo`), lê no Wikimedia Commons o
autor e a licença e só aceita domínio público, CC0, CC BY e CC BY-SA. Grava `vendor/ceu-fotos/<id>.jpg` (até
1280 px), `<id>-480.jpg` e o índice `fotos.json`. A fotografia não é alterada além do tamanho. `contato.jpg` é a
folha de conferência visual. Para trocar uma foto: pôr o nome do arquivo do Commons em `arquivos` no manifesto,
apagar a entrada em `fotos.json` e rodar o workflow.

**No app (`js/globo-fotos.js`).** `lugarDaFoto(id, nome)` devolve um contêiner que recebe a foto quando o índice
responde; a ficha não espera por ela. A miniatura aparece primeiro e a imagem de 1280 px a substitui. Autor,
licença e a página de origem acompanham a foto sempre. As fotos não entram na lista de instalação do service
worker (são cerca de 200 arquivos): ficam no cache conforme são vistas.

**Limites.** A fotografia mostra o que uma pose longa revela, não o que se vê na ocular, e não está na escala nem
na orientação da carta de busca. Objetos sem imagem livre no artigo ficam sem foto.

### 12.t Observatório para astrofotografia em várias noites (1.19.0)

Pedido de 08/12/2026: deixar o Observatório à altura de quem fotografa céu profundo com refrator apocromático,
câmera dedicada e filtros de banda estreita, da cidade.

- **Próximas 10 noites do alvo** (`noitesDoAlvo`): minutos de céu escuro com o alvo acima de 30° e a parte sem Lua,
  por noite, pela janela analítica (`janelaFixa`) cruzada com `noite.semLua`. Não considera nuvens.
- **Época do ano** (`epocaDoAlvo`): doze datas, uma a cada 1/12 de ano trópico, com os minutos de noite astronômica
  em que o alvo fica acima de 30°. Sem a Lua.
- **Mosaico** (`mosaico`): painéis para cobrir o alvo com 20% de sobreposição (`OBS.mosaicoSobreposicao`), testando
  o quadro deitado e em pé ao longo do eixo maior. Usa só as dimensões do catálogo (não o ângulo de posição).
- **Equipamento**: telescópios de exemplo (`EXEMPLOS`, medidas típicas de catálogo), redutor ou Barlow (`fator`;
  `lerEquipamento` devolve `focal` já multiplicada e guarda a do tubo em `focalTubo`) e filtro (`filtro`). Com banda
  estreita, a ficha de um alvo de emissão (`EMISSAO`) diz que vale o tempo total das noites; nos demais, que o
  filtro não ajuda. É orientação qualitativa: o app não calcula relação sinal-ruído.
- **Copiar** as coordenadas J2000 (texto "HHh MMmin SSs ±DD° MM′ SS″"), para colar no programa da montagem.
- **Tela larga** (≥ 1900 px): a ficha do alvo (`.obs-ficha`) fica em duas colunas.

Testes novos em `test/observacao.test.mjs` (28 no total). Não testado em iPhone real nem com uma montagem de verdade.

### 12.s Navegação que não trava em uso prolongado (1.19.1)

Relato de 08/12/2026 (iPhone): depois de muito zoom e giro, a cena parou e nada mais respondia. Não foi possível
reproduzir fora do aparelho; a revisão do código achou quatro pontos frágeis, todos corrigidos em `js/globo.js`:

- **Toque esquecido.** O iOS pode encerrar um toque sem `pointerup` nem `pointercancel`. O toque ficava na lista
  `ponteiros` e todo gesto seguinte era lido como pinça, sem toque simples. Agora o toque primário começa de uma
  lista vazia, toques parados há mais de 4 s são descartados, `lostpointercapture` solta o toque e a lista é limpa
  quando a página perde o foco.
- **Trocas de escala repetidas.** Durante a pinça, `seguirAfastando` chamava `abrirGalaxia` de novo a cada 250 ms
  enquanto a primeira chamada ainda preparava a cena; a segunda gravava `camAntesGalaxia` já em quiloparsecs e a
  volta ao sistema solar caía numa distância errada. `abrirGalaxia` e a entrada no sistema solar pela Terra agora
  aceitam um pedido por vez (`G.abrindoGalaxia`, `G.entrandoNoSistema`) e desistem se o usuário mudou de escala.
- **Laço protegido.** `laco` agenda o próximo quadro e roda `quadro` dentro de `try`. Câmera ou foco com número
  inválido, ou erro repetido, chamam `recuperarNavegacao` em degraus (`ERROS_DO_LACO`): repõe a última câmera
  válida (`G.camBoa`), depois sai da navegação livre e das galáxias, por fim volta para a Terra. `definirDist`
  ignora distância inválida e a longitude é normalizada depois de muitas voltas.
- **3D descartado pelo aparelho.** Se o contexto WebGL perdido não volta em 6 s (`CONTEXTO_PERDIDO_MS`), a página
  recarrega e reabre o Universo (`globo:reabrir` em `sessionStorage`), uma vez por sessão.

Testado com falhas provocadas (câmera com NaN, erro em todo quadro, toque fantasma, giro de 123 mil graus) e com
navegação contínua por roda e por pinça sintética. Não confirmado no iPhone: a causa exata do travamento relatado
continua uma hipótese.

### 12.r Céu contínuo na saída do sistema solar, imagem limpa e acabamento do Observatório (1.20.0)

- **Céu estrelado contínuo.** Até a 1.19.1 o céu visto do Sol (estrelas do catálogo e a Via Láctea de fundo) sumia
  junto com a cena do sistema solar, entre 0,06 e 1,2 kpc: a 0,2 kpc a tela já tinha uma fração das estrelas de
  antes. Agora o céu tem peso próprio, `G.ceuPonte = max(G.ponte, pesoDoCeu(dist))` (`pesoDoCeu` em
  `globo-galaxia.js`): fica inteiro até `PONTE.ceuInicio` (0,8 kpc) e some em `PONTE.ceuFim` (5 kpc), quando o
  disco do modelo já enche a tela (medido: com o fim em 2,2 kpc sobrava um trecho escuro entre 1 e 3 kpc). O disco
  acende no mesmo trecho. É uma escolha de continuidade visual: a mais de 1 kpc o panorama visto do Sol já não é
  exato, mas é fundo no infinito e some antes de a câmera sair do disco. A cena da galáxia continua entrando pelo peso `1 − G.ponte`. Para os dois pesos
  serem independentes, o passo final de `globo-pos.js` mistura com fator constante:
  `resultado = galáxia × peso + céu × fundo` (`CustomBlending`, `SrcAlphaFactor` e `ConstantAlphaFactor`, com
  `blendAlpha = fundo`); `desenhar(cena, camera, peso, fundo = 1 − peso)` mantém o comportamento antigo por padrão.
  Fora da Galáxia não há estrelas de primeiro plano: o que se vê são galáxias, e isso é o correto.
- **Imagem salva limpa.** `salvarImagem` não desenha mais nomes, barra de escala nem créditos: o PNG é só a cena.
  O desenho passou a ser o mesmo da tela (`desenharEscalas` em `globo.js`), então a foto também sai certa na ponte.
- **Observatório.** Na ficha do alvo, em astrofoto com montagem equatorial, a linha do meridiano diz quanto da
  janela útil fica antes e depois da passagem (`ladosDoMeridiano`), e a linha do acompanhamento diz quantos pixels
  vale 1″ de erro na escala da imagem (1 / escala). A ficha em duas colunas (≥ 1900 px) agora usa a largura toda:
  a regra de 980 px do computador vinha depois e vencia a de duas colunas.

### 12.q Bússola para achar o astro (1.21.0, refeita como mira na 1.22.1)

- **Onde aparece.** No bloco "Onde olhar" de cada item do "Céu de hoje" (`bussolaDoItem` em `globo-ceu.js`) e na
  ficha do alvo do Observatório, abaixo de "Para onde apontar agora". No computador, sem sensores, mostra o rumo e a
  altura com o norte em cima. No celular, o botão "Apontar com o celular" liga os sensores (no iPhone o acesso é
  pedido dentro do toque, por `DeviceOrientationEvent.requestPermission`) e o mostrador dá lugar à **mira**.
- **Mira** (`mira` em `globo-bussola.js`). O aparelho é erguido para o céu, como quem vai tirar uma foto. O centro é
  para onde a traseira aponta; os anéis marcam 10°, 20° e 30°; o astro é um ponto e, fora do campo
  (`BUSSOLA.campoGraus`), uma seta na borda com os graus que faltam. A linha tracejada é o horizonte e as letras são
  os pontos cardeais que estiverem no campo. Uma linha de texto diz para onde o aparelho aponta (rumo e altura),
  para comparar com outra bússola.
- **Por que mudou.** A 1.21.0 usava só dois ângulos, com o aparelho deitado e a borda de cima como ponteiro. O
  Gustavo testou no iPhone e achou impreciso: ao erguer o aparelho o ângulo beta chega perto de 90°, onde o rumo da
  borda de cima deixa de existir. Agora a orientação é completa.
- **Como o aparelho é lido** (`eixosDoAparelho`). Alfa, beta e gama montam a matriz de rotação da especificação
  DeviceOrientation do W3C (Z, X', Y''), no referencial leste, norte, para cima. A segunda coluna é a borda de cima,
  a primeira a direita da tela e o oposto da terceira é a traseira. `naMira` projeta o astro nesses eixos:
  separação angular e direção na tela. Os eixos passam por média móvel renormalizada (`BUSSOLA.suavizacao`).
- **Norte no Android e no iPhone** (`giroParaONorte`). No evento `deviceorientationabsolute` o alfa já é contado do
  norte. No iPhone o alfa parte de um zero qualquer e o norte vem de `webkitCompassHeading`, o rumo da borda de
  cima, confiável só com o aparelho mais deitado (beta até `BUSSOLA.betaMaxNorteGraus`). A diferença entre esse rumo
  e 360° − alfa é o giro; ele é medido nesses momentos (média no círculo, 12 leituras antes de a mira aparecer e
  depois ajuste lento) e reaproveitado com o aparelho erguido, quando o giroscópio mantém o rumo. Se o aparelho
  começa em pé, a tela pede para deitá-lo um instante.
- **Norte verdadeiro.** O azimute dos astros é contado do norte verdadeiro e a bússola mede o magnético. A diferença
  é a declinação magnética, calculada em `js/magnetismo.js` pelo World Magnetic Model 2025 (coeficientes em
  `vendor/wmm/wmm-2025.js`, válidos até novembro de 2029). Em Campo Bom ela é de 18,0° para oeste em dezembro de
  2026. `test/magnetismo.test.mjs` confere a declinação com 20 valores de teste oficiais do WMM2025 (diferença
  máxima aceita de 0,011°).
- **Acerto.** O astro a menos de `BUSSOLA.toleranciaGraus` (4°) do centro conta como na mira: a frase passa a ser
  só "Vendo X" (1.22.2, pedido do Gustavo), muda a cor e vibra
  onde o navegador permite (o Safari do iPhone não vibra).
- **Alvo.** Lua e planetas já acima do horizonte são acompanhados ao vivo (posição recalculada a cada segundo); nos
  outros casos a bússola aponta para a posição do horário da instrução.
- **Estilo próprio (1.22.1).** As regras da bússola ficam em `globo-bussola.css`, que o módulo carrega sozinho
  (`carregarEstilo`), e não no `app.css`. Motivo: o `app.css` é servido do cache do service worker até a versão nova
  terminar de instalar, e o código do Universo vem sempre da rede; na 1.21.0 o iPhone mostrou a bússola nova com o
  `app.css` antigo, e o SVG sem regras saiu todo preto. O bloco só aparece depois que a folha carrega. Vale como
  regra para o Universo: módulo novo que precise de CSS novo leva a própria folha (e arquivo novo na raiz entra em
  `scripts/montar-site.sh`).
- **Limites.** Suposições a confirmar no aparelho: que `webkitCompassHeading` e o alfa absoluto são magnéticos (o
  padrão do W3C não fixa a referência do segundo; a fonte do WebKit não pôde ser lida daqui) e que o alfa do iPhone
  não deriva enquanto o aparelho fica erguido. A bússola de um celular erra alguns graus e piora perto de metal e
  ímãs; a tela mostra a incerteza que o iPhone informa e pede para calibrar acima de `BUSSOLA.incertezaMaxGraus`.
  Sem imagem da câmera, mirar pela traseira do aparelho tem a precisão do gesto, de poucos graus. O app é travado
  em retrato (manifest); em paisagem os eixos da tela não são corrigidos.
