# Resultado da calibração (gerado automaticamente)

Gerado em 2026-12-30 18:02 UTC por `scripts/calibrar.mjs`. Método em [CALIBRACAO.md](CALIBRACAO.md).

Estação: INMET A884 Campo Bom. Medições de 2021-03-01 a 2026-12-29 (2119 dias válidos).

Todos os números de "depois" são **fora da amostra**: cada mês foi corrigido com uma calibração que não viu aquele mês.

## Cobertura das previsões passadas

| Modelo | No painel | De | Até | Dias |
|---|---|---|---|---|
| ECMWF IFS | sim | 2022-01-01 | 2026-12-29 | 1824 |
| ECMWF AIFS | sim | 2025-02-18 | 2026-12-29 | 680 |
| UKMO 10 km | sim | 2022-03-01 | 2026-12-29 | 1765 |
| ECMWF IFS 0,25° | referência | 2024-02-04 | 2026-12-29 | 1060 |
| GFS | referência | 2021-03-24 | 2026-12-29 | 2107 |
| ICON | referência | 2022-11-17 | 2026-12-29 | 1504 |

## Temperatura exibida (ECMWF IFS): erro médio em °C

| Antecedência | Máx. antes | Máx. depois | Mín. antes | Mín. depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 2,0 | 1,4 | 0,9 | 0,9 | 411 |
| 2 dia(s) | 2,1 | 1,4 | 1,0 | 1,0 | 414 |
| 3 dia(s) | 2,2 | 1,7 | 1,0 | 1,0 | 409 |
| 4 dia(s) | 2,4 | 1,8 | 1,1 | 1,1 | 428 |
| 5 dia(s) | 2,5 | 2,0 | 1,4 | 1,4 | 407 |

## Temperatura hora a hora (ECMWF IFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-01-01 (1688 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1688 | 1,2 / – / 1,1 | 1,6 / – / 1,4 | 1,6 / – / 1,2 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 411 | 1,4 / 1,4 / 1,3 | 1,8 / 1,6 / 1,6 | 1,7 / 1,4 / 1,4 | 1,0 / 1,0 / 1,0 | sim |
| 2 dia(s) | 410 | 1,5 / 1,5 / 1,4 | 1,9 / 1,8 / 1,7 | 1,8 / 1,4 / 1,5 | 1,1 / 1,1 / 1,1 | sim |
| 3 dia(s) | 409 | 1,6 / 1,6 / 1,5 | 2,1 / 1,9 / 1,8 | 1,9 / 1,6 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 426 | 1,7 / 1,6 / 1,5 | 2,3 / 2,0 / 2,0 | 2,1 / 1,8 / 1,8 | 1,2 / 1,2 / 1,1 | sim |
| 5 dia(s) | 407 | 1,9 / 1,8 / 1,7 | 2,5 / 2,3 / 2,2 | 2,3 / 2,0 / 2,0 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,7 → 0,3; véspera -0,7 → 0,1.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -0,7 | -0,5 | -0,2 | 0,1 | -0,2 | -0,7 | -1,4 | -1,5 | -1,6 | -0,8 |
| outono | -0,5 | -0,6 | -0,5 | 0,3 | -0,3 | -0,8 | -1,1 | -1,4 | -1,1 | -0,4 |
| inverno | -0,4 | -0,2 | -0,5 | -0,2 | -0,1 | -0,1 | -0,2 | -0,1 | -0,3 | -0,2 |
| primavera | -0,8 | -0,6 | -0,5 | -0,2 | 0,1 | -0,5 | -0,8 | -1,1 | -1,5 | -0,9 |

## Temperatura hora a hora (ECMWF AIFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2025-02-17 (545 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 545 | 1,2 / – / 1,0 | 1,4 / – / 1,2 | 1,6 / – / 0,9 | 0,8 / – / 0,9 | não |
| 1 dia(s) | 544 | 1,4 / 1,4 / 1,2 | 1,8 / 1,5 / 1,4 | 2,0 / 1,1 / 1,0 | 1,0 / 0,9 / 1,0 | não |
| 2 dia(s) | 543 | 1,5 / 1,4 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,2 / 1,1 | 1,0 / 1,0 / 1,1 | não |
| 3 dia(s) | 542 | 1,5 / 1,5 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,3 / 1,2 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 527 | 1,6 / 1,6 / 1,4 | 1,9 / 1,8 / 1,7 | 2,0 / 1,4 / 1,4 | 1,1 / 1,1 / 1,2 | sim |
| 5 dia(s) | 526 | 1,7 / 1,7 / 1,6 | 2,1 / 1,9 / 1,9 | 2,3 / 1,7 / 1,6 | 1,2 / 1,2 / 1,3 | não |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,6; véspera -1,1 → 0,6.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -1,0 | -0,3 | 2,1 | -0,1 | -1,3 | -1,1 | -1,2 | -1,5 | -1,5 | -0,8 |
| outono | -0,7 | -0,3 | 1,0 | -0,7 | -1,9 | -1,2 | -0,9 | -0,8 | 0,2 | -0,3 |
| inverno | -0,6 | -0,2 | 0,3 | -0,4 | -1,7 | -1,0 | -1,0 | -0,6 | 0,3 | -0,3 |
| primavera | -0,9 | -0,5 | 1,5 | -0,5 | -1,4 | -1,2 | -1,2 | -1,4 | -1,3 | -0,8 |

## Temperatura hora a hora (UKMO 10 km): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-03-01 (1629 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1629 | 1,2 / – / 1,1 | 1,6 / – / 1,4 | 1,6 / – / 1,2 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 557 | 1,4 / 1,4 / 1,3 | 1,9 / 1,6 / 1,6 | 1,9 / 1,4 / 1,4 | 1,1 / 1,0 / 1,0 | sim |
| 2 dia(s) | 629 | 1,6 / 1,5 / 1,5 | 2,0 / 1,8 / 1,7 | 2,0 / 1,5 / 1,5 | 1,1 / 1,1 / 1,1 | sim |
| 3 dia(s) | 604 | 1,6 / 1,6 / 1,5 | 2,1 / 1,9 / 1,9 | 2,2 / 1,7 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 574 | 1,7 / 1,7 / 1,6 | 2,3 / 2,1 / 2,1 | 2,3 / 1,9 / 1,9 | 1,2 / 1,2 / 1,2 | sim |
| 5 dia(s) | 613 | 1,9 / 2,0 / 1,9 | 2,5 / 2,4 / 2,3 | 2,5 / 2,2 / 2,2 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,2; véspera -0,8 → 0,2.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -0,1 | -0,3 | -0,0 | -1,1 | -0,8 | -0,8 | -0,8 | -0,8 | -0,3 | -0,1 |
| outono | -0,2 | -0,6 | -0,6 | -1,0 | -1,4 | -1,4 | -1,3 | -1,1 | -0,3 | 0,1 |
| inverno | -0,1 | 0,0 | -0,2 | -0,4 | -1,2 | -1,0 | -0,9 | -0,5 | -0,4 | 0,1 |
| primavera | -0,4 | -0,5 | -0,4 | -1,2 | -0,9 | -0,9 | -0,9 | -0,9 | -0,7 | -0,4 |

## Sensação térmica na véspera: erro médio em °C

Fórmula, igual na previsão e na medição: NWS: índice de calor (Rothfusz/WPC) e vento frio (≤ 10 °C, transição até 15 °C) (e = pressão de vapor pelo ponto de orvalho, hPa; v = vento médio, m/s). Medida = calculada com temperatura, orvalho e vento do INMET A884 na mesma hora. "Corrigida" = como o painel mostra (temperatura, orvalho e vento corrigidos, fora da amostra; o fator do vento é o anual da estação do ano).

| Modelo | Dias | Por hora: bruta → corrigida | Tarde | Sensação máxima do dia | Sensação mínima do dia | Viés da máxima (corrigida) |
|---|---|---|---|---|---|---|
| ECMWF IFS | 398 | 1,8 → 1,5 | 2,5 → 2,2 | 2,6 → 2,0 | 1,1 → 1,0 | -0,2 |
| ECMWF AIFS | 542 | 1,7 → 1,6 | 2,3 → 1,9 | 2,6 → 1,6 | 1,0 → 1,0 | 0,3 |
| UKMO 10 km | 424 | 1,8 → 1,6 | 2,6 → 2,2 | 2,8 → 2,0 | 1,1 → 1,0 | -0,4 |

Ponto de orvalho (umidade do ar), véspera, por hora:

| Modelo | Dias | Erro antes | Erro depois | Viés antes | Em uso |
|---|---|---|---|---|---|
| ECMWF IFS | 426 | 1,4 | 1,1 | -1,0 | sim |
| ECMWF AIFS | 544 | 1,0 | 0,9 | -0,3 | sim |
| UKMO 10 km | 480 | 1,5 | 1,3 | -0,8 | sim |

## Rajada exibida (mediana dos modelos): erro médio em km/h

| Antecedência | Antes | Depois | Viés antes | Viés depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 22,5 | 15,6 | 20,3 | 10,4 | 565 |
| 2 dia(s) | 10,7 | 6,5 | 8,1 | 0,5 | 572 |
| 3 dia(s) | 23,6 | 17,5 | 20,6 | 10,8 | 557 |
| 4 dia(s) | 10,6 | 6,7 | 7,5 | -0,0 | 552 |
| 5 dia(s) | 22,0 | 16,4 | 18,5 | 9,1 | 504 |

## Placar de acerto da véspera

Chuva: consenso dos modelos do painel já corrigidos (1 mm ou mais). Máxima e mínima: ECMWF IFS corrigido, acerto = até ±2 °C. Rajada: mediana corrigida, acerto = até ±10 km/h.

| Período | Chuva | Máxima | Mínima | Rajada |
|---|---|---|---|---|
| últimos 30 dias (2026-11-17 a 2026-12-29) | 83% | 63% | 90% | 67% |
| todo o período (2025-10-16 a 2026-12-29, 365 dias) | 85% | 79% | 94% | 78% |

## Rajada de curto prazo (Historical Forecast) e coerência entre antecedências

Fator medido ÷ previsto. "Varia entre antecedências" = maior ÷ menor fator anual de 1 a 5 dias na Previous Runs.

| Modelo | Fator curto prazo | Erro antes | Erro depois | Dias | Fator 1 a 5 dias | Varia entre antecedências | Em uso no painel |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 0,75 | 9,2 | 4,8 | 1686 | – | – | curto prazo |
| ECMWF AIFS | – | – | – | – | – | – | não |
| UKMO 10 km | 0,76 | 10,0 | 5,5 | 1627 | 0,54 / 0,74 / 0,53 / 0,76 / 0,56 | 1,43× | curto prazo |
| ECMWF IFS 0,25° | 0,75 | 9,7 | 5,2 | 641 | – | – | curto prazo |
| GFS | 0,90 | 7,1 | 6,2 | 1686 | 0,85 / 0,85 / 0,85 / 0,84 / 0,88 | 1,05× | por antecedência |
| ICON | 0,71 | 10,8 | 5,1 | 1367 | 0,70 / 0,69 / 0,68 / 0,70 / 0,71 | 1,04× | por antecedência |

## Viés de cada modelo por estação do ano (antecedência de 1 dia)

Temperatura: previsto − medido, em °C (positivo = o modelo esquenta demais). Rajada: fator medido ÷ previsto.

| Modelo | Medida | Verão | Outono | Inverno | Primavera | Usado |
|---|---|---|---|---|---|---|
| ECMWF IFS | máxima | -1,6 | -1,6 | -0,5 | -1,2 | sim |
| ECMWF IFS | mínima | -0,2 | -0,2 | -0,2 | -0,4 | não |
| ECMWF IFS | rajada | 0,75 | 0,75 | 0,76 | 0,76 | sim |
| ECMWF IFS | vento | 0,59 | 0,59 | 0,62 | 0,57 | sim |
| ECMWF AIFS | máxima | -2,7 | -2,4 | -1,9 | -2,5 | sim |
| ECMWF AIFS | mínima | 0,5 | 0,6 | 0,4 | 0,3 | sim |
| ECMWF AIFS | vento | 0,79 | 0,74 | 0,77 | 0,73 | sim |
| UKMO 10 km | máxima | -1,6 | -2,1 | -1,5 | -1,6 | sim |
| UKMO 10 km | mínima | -0,2 | -0,3 | 0,1 | -0,4 | sim |
| UKMO 10 km | rajada | 0,72 | 0,77 | 0,83 | 0,73 | sim |
| UKMO 10 km | vento | 0,57 | 0,59 | 0,67 | 0,59 | sim |
| ECMWF IFS 0,25° | máxima | -2,5 | -1,7 | -0,9 | -1,8 | sim |
| ECMWF IFS 0,25° | mínima | -0,2 | -0,0 | 0,1 | -0,2 | não |
| ECMWF IFS 0,25° | rajada | 0,76 | 0,73 | 0,76 | 0,75 | sim |
| ECMWF IFS 0,25° | vento | 0,59 | 0,59 | 0,61 | 0,57 | sim |
| GFS | máxima | 0,4 | -0,4 | -0,7 | -0,9 | sim |
| GFS | mínima | -0,6 | -0,1 | 0,7 | -0,2 | sim |
| GFS | rajada | 0,85 | 0,83 | 0,89 | 0,86 | sim |
| GFS | vento | 0,63 | 0,71 | 0,86 | 0,72 | sim |
| ICON | máxima | -0,9 | -0,9 | -0,6 | -0,9 | sim |
| ICON | mínima | 0,6 | 0,9 | 1,5 | 0,9 | sim |
| ICON | rajada | 0,70 | 0,69 | 0,69 | 0,69 | sim |
| ICON | vento | 0,66 | 0,73 | 0,80 | 0,68 | sim |

## Correção da chuva (mapeamento de quantis), fora da amostra

Antecedências de 1 a 5 dias somadas. Usada quando o acerto sim/não sobe pelo menos 1 ponto e o erro em mm não piora mais que 2%.

| Modelo | Pares | Acerto sim/não | Alarme falso | Detecta | Frequência prevista ÷ real | Volume previsto ÷ medido | Erro médio (mm) | Em uso |
|---|---|---|---|---|---|---|---|---|
| ECMWF IFS | 1842 | 73% → 80% | 47% → 34% | 86% → 67% | 1,61 → 1,01 | 1,25 → 1,04 | 4,4 → 4,2 | sim |
| ECMWF AIFS | 2451 | 69% → 85% | 53% → 28% | 96% → 74% | 2,04 → 1,03 | 1,18 → 1,04 | 3,3 → 3,1 | sim |
| UKMO 10 km | 2601 | 76% → 79% | 44% → 36% | 79% → 65% | 1,42 → 1,01 | 1,19 → 1,02 | 4,8 → 4,4 | sim |
| ECMWF IFS 0,25° | 4354 | 78% → 81% | 40% → 30% | 86% → 69% | 1,42 → 0,98 | 1,07 → 0,99 | 4,5 → 4,6 | sim |
| GFS | 4435 | 82% → 83% | 34% → 28% | 82% → 71% | 1,25 → 0,99 | 0,86 → 1,00 | 4,5 → 4,9 | não |
| ICON | 4425 | 81% → 82% | 36% → 29% | 82% → 70% | 1,27 → 0,99 | 1,05 → 0,98 | 4,9 → 4,9 | sim |

## Chuva diária por modelo, sem correção (dia com chuva = 1 mm ou mais)

| Modelo | Antecedência | Acerto sim/não | Detecta | Alarme falso | Frequência prevista ÷ real | Volume previsto ÷ medido | Erro médio (mm) |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 76% | 89% | 44% | 1,58 | 1,19 | 3,8 |
| ECMWF IFS | 3 | 71% | 85% | 49% | 1,68 | 1,28 | 4,5 |
| ECMWF IFS | 5 | 72% | 83% | 48% | 1,60 | 1,27 | 5,1 |
| ECMWF AIFS | 1 | 71% | 98% | 52% | 2,02 | 1,20 | 3,1 |
| ECMWF AIFS | 3 | 71% | 98% | 51% | 2,00 | 1,12 | 3,2 |
| ECMWF AIFS | 5 | 65% | 95% | 56% | 2,15 | 1,25 | 3,8 |
| UKMO 10 km | 1 | 80% | 85% | 40% | 1,41 | 1,14 | 4,2 |
| UKMO 10 km | 3 | 76% | 82% | 44% | 1,47 | 1,22 | 5,1 |
| UKMO 10 km | 5 | 72% | 74% | 48% | 1,41 | 1,24 | 5,7 |
| ECMWF IFS 0,25° | 1 | 81% | 90% | 37% | 1,44 | 1,09 | 4,0 |
| ECMWF IFS 0,25° | 3 | 77% | 86% | 41% | 1,45 | 1,09 | 4,5 |
| ECMWF IFS 0,25° | 5 | 76% | 81% | 43% | 1,41 | 1,03 | 5,4 |
| GFS | 1 | 84% | 85% | 30% | 1,22 | 0,98 | 4,2 |
| GFS | 3 | 82% | 87% | 34% | 1,32 | 0,91 | 4,6 |
| GFS | 5 | 79% | 69% | 36% | 1,09 | 0,57 | 4,7 |
| ICON | 1 | 84% | 86% | 31% | 1,26 | 1,09 | 4,3 |
| ICON | 3 | 81% | 81% | 36% | 1,26 | 0,99 | 4,7 |
| ICON | 5 | 77% | 77% | 41% | 1,31 | 1,10 | 5,5 |

## Porto Alegre Jardim Botânico (A801), sem correção: 2119 dias de 2021-03-01 a 2026-12-29

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 78% | 3,6 | 1,6 | – | 430 |
| ECMWF IFS | 3 | 74% | 4,0 | 1,9 | – | 417 |
| ECMWF IFS | 5 | 71% | 4,6 | 2,1 | – | 426 |
| ECMWF AIFS | 1 | 77% | 3,0 | 1,9 | – | 655 |
| ECMWF AIFS | 3 | 75% | 3,1 | 1,8 | – | 653 |
| ECMWF AIFS | 5 | 71% | 3,7 | 2,0 | – | 639 |
| UKMO 10 km | 1 | 82% | 3,5 | 1,5 | 23,5 | 694 |
| UKMO 10 km | 3 | 77% | 4,4 | 1,7 | 26,5 | 694 |
| UKMO 10 km | 5 | 73% | 5,0 | 2,1 | 22,8 | 689 |

## Canoas (SBCO), sem correção: 2130 dias de 2021-03-01 a 2026-12-29

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,3 | – | 395 |
| ECMWF IFS | 3 | – | – | 1,6 | – | 391 |
| ECMWF IFS | 5 | – | – | 1,9 | – | 387 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 635 |
| ECMWF AIFS | 3 | – | – | 1,4 | – | 633 |
| ECMWF AIFS | 5 | – | – | 1,7 | – | 617 |
| UKMO 10 km | 1 | – | – | 1,3 | 22,1 | 635 |
| UKMO 10 km | 3 | – | – | 1,5 | 25,2 | 671 |
| UKMO 10 km | 5 | – | – | 1,9 | 21,8 | 665 |

## Porto Alegre aeroporto (SBPA), sem correção: 1973 dias de 2021-03-01 a 2026-12-29

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,2 | – | 396 |
| ECMWF IFS | 3 | – | – | 1,5 | – | 392 |
| ECMWF IFS | 5 | – | – | 1,8 | – | 388 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 636 |
| ECMWF AIFS | 3 | – | – | 1,4 | – | 634 |
| ECMWF AIFS | 5 | – | – | 1,6 | – | 618 |
| UKMO 10 km | 1 | – | – | 1,2 | 13,0 | 585 |
| UKMO 10 km | 3 | – | – | 1,5 | 12,9 | 587 |
| UKMO 10 km | 5 | – | – | 1,9 | 13,2 | 582 |

## Pesos dos modelos do painel (669 dias comuns)

| Modelo | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Peso relativo |
|---|---|---|---|---|
| ECMWF IFS | 4,5 | 2,2 | – | 1,00 |
| ECMWF AIFS | 3,3 | 2,5 | – | 1,11 |
| UKMO 10 km | 4,8 | 2,4 | 10,6 | 0,93 |
