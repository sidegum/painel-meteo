# Resultado da calibração (gerado automaticamente)

Gerado em 2026-12-22 17:43 UTC por `scripts/calibrar.mjs`. Método em [CALIBRACAO.md](CALIBRACAO.md).

Estação: INMET A884 Campo Bom. Medições de 2021-03-01 a 2026-12-21 (2111 dias válidos).

Todos os números de "depois" são **fora da amostra**: cada mês foi corrigido com uma calibração que não viu aquele mês.

## Cobertura das previsões passadas

| Modelo | No painel | De | Até | Dias |
|---|---|---|---|---|
| ECMWF IFS | sim | 2022-01-01 | 2026-12-21 | 1816 |
| ECMWF AIFS | sim | 2025-02-18 | 2026-12-21 | 672 |
| UKMO 10 km | sim | 2022-03-01 | 2026-12-21 | 1757 |
| ECMWF IFS 0,25° | referência | 2024-02-04 | 2026-12-21 | 1052 |
| GFS | referência | 2021-03-24 | 2026-12-21 | 2099 |
| ICON | referência | 2022-11-17 | 2026-12-21 | 1496 |

## Temperatura exibida (ECMWF IFS): erro médio em °C

| Antecedência | Máx. antes | Máx. depois | Mín. antes | Mín. depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 1,9 | 1,3 | 0,9 | 0,9 | 403 |
| 2 dia(s) | 2,0 | 1,4 | 1,0 | 1,0 | 406 |
| 3 dia(s) | 2,2 | 1,6 | 1,0 | 1,0 | 401 |
| 4 dia(s) | 2,4 | 1,7 | 1,1 | 1,1 | 420 |
| 5 dia(s) | 2,5 | 1,9 | 1,4 | 1,4 | 399 |

## Temperatura hora a hora (ECMWF IFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-01-01 (1680 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1680 | 1,2 / – / 1,1 | 1,6 / – / 1,4 | 1,6 / – / 1,2 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 403 | 1,4 / 1,4 / 1,2 | 1,8 / 1,6 / 1,5 | 1,6 / 1,3 / 1,3 | 1,0 / 1,0 / 0,9 | sim |
| 2 dia(s) | 402 | 1,5 / 1,4 / 1,3 | 1,9 / 1,7 / 1,6 | 1,7 / 1,4 / 1,4 | 1,1 / 1,1 / 1,0 | sim |
| 3 dia(s) | 401 | 1,6 / 1,5 / 1,4 | 2,0 / 1,8 / 1,8 | 1,9 / 1,6 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 418 | 1,7 / 1,6 / 1,5 | 2,3 / 2,0 / 1,9 | 2,1 / 1,7 / 1,8 | 1,2 / 1,2 / 1,1 | sim |
| 5 dia(s) | 399 | 1,9 / 1,8 / 1,7 | 2,5 / 2,2 / 2,1 | 2,2 / 1,9 / 2,0 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,7 → 0,3; véspera -0,8 → 0,0.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -0,8 | -0,6 | -0,3 | 0,1 | -0,3 | -1,0 | -1,7 | -1,8 | -1,9 | -1,0 |
| outono | -0,5 | -0,6 | -0,5 | 0,3 | -0,3 | -0,8 | -1,1 | -1,4 | -1,1 | -0,4 |
| inverno | -0,4 | -0,2 | -0,5 | -0,2 | -0,1 | -0,1 | -0,2 | -0,1 | -0,3 | -0,2 |
| primavera | -0,8 | -0,6 | -0,5 | -0,2 | 0,1 | -0,5 | -0,8 | -1,1 | -1,5 | -0,9 |

## Temperatura hora a hora (ECMWF AIFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2025-02-17 (537 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 537 | 1,2 / – / 1,0 | 1,4 / – / 1,2 | 1,6 / – / 0,9 | 0,9 / – / 0,9 | não |
| 1 dia(s) | 536 | 1,4 / 1,4 / 1,2 | 1,8 / 1,5 / 1,4 | 2,0 / 1,1 / 1,0 | 1,0 / 0,9 / 1,1 | não |
| 2 dia(s) | 535 | 1,5 / 1,4 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,2 / 1,1 | 1,0 / 1,0 / 1,1 | não |
| 3 dia(s) | 534 | 1,5 / 1,5 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,2 / 1,2 | 1,1 / 1,1 / 1,1 | não |
| 4 dia(s) | 519 | 1,6 / 1,6 / 1,4 | 1,9 / 1,8 / 1,7 | 2,0 / 1,4 / 1,4 | 1,2 / 1,1 / 1,2 | sim |
| 5 dia(s) | 518 | 1,7 / 1,7 / 1,5 | 2,1 / 1,9 / 1,8 | 2,3 / 1,6 / 1,6 | 1,2 / 1,2 / 1,3 | não |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,6; véspera -1,2 → 0,6.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -1,0 | -0,3 | 2,2 | -0,1 | -1,3 | -1,3 | -1,3 | -1,6 | -1,6 | -0,8 |
| outono | -0,7 | -0,3 | 1,0 | -0,7 | -1,9 | -1,2 | -0,9 | -0,8 | 0,2 | -0,3 |
| inverno | -0,6 | -0,2 | 0,3 | -0,4 | -1,7 | -1,0 | -1,0 | -0,6 | 0,3 | -0,3 |
| primavera | -0,9 | -0,5 | 1,5 | -0,5 | -1,4 | -1,2 | -1,2 | -1,4 | -1,3 | -0,8 |

## Temperatura hora a hora (UKMO 10 km): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-03-01 (1621 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1621 | 1,2 / – / 1,1 | 1,6 / – / 1,3 | 1,6 / – / 1,1 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 549 | 1,4 / 1,3 / 1,3 | 1,8 / 1,6 / 1,6 | 1,8 / 1,4 / 1,4 | 1,1 / 1,0 / 1,0 | sim |
| 2 dia(s) | 621 | 1,6 / 1,5 / 1,4 | 2,0 / 1,7 / 1,7 | 2,0 / 1,5 / 1,4 | 1,1 / 1,1 / 1,1 | sim |
| 3 dia(s) | 596 | 1,6 / 1,6 / 1,5 | 2,1 / 1,9 / 1,8 | 2,1 / 1,6 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 566 | 1,7 / 1,7 / 1,6 | 2,2 / 2,1 / 2,0 | 2,3 / 1,9 / 1,9 | 1,2 / 1,2 / 1,2 | sim |
| 5 dia(s) | 605 | 1,9 / 1,9 / 1,9 | 2,5 / 2,4 / 2,3 | 2,5 / 2,1 / 2,1 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,2; véspera -0,9 → 0,2.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -0,2 | -0,4 | -0,1 | -1,1 | -1,1 | -1,1 | -1,1 | -0,9 | -0,5 | -0,2 |
| outono | -0,2 | -0,6 | -0,6 | -1,0 | -1,4 | -1,4 | -1,3 | -1,1 | -0,3 | 0,1 |
| inverno | -0,1 | 0,0 | -0,2 | -0,4 | -1,2 | -1,0 | -0,9 | -0,5 | -0,4 | 0,1 |
| primavera | -0,4 | -0,5 | -0,4 | -1,2 | -0,9 | -0,9 | -0,9 | -0,9 | -0,7 | -0,4 |

## Sensação térmica na véspera: erro médio em °C

Fórmula, igual na previsão e na medição: NWS: índice de calor (Rothfusz/WPC) e vento frio (≤ 10 °C, transição até 15 °C) (e = pressão de vapor pelo ponto de orvalho, hPa; v = vento médio, m/s). Medida = calculada com temperatura, orvalho e vento do INMET A884 na mesma hora. "Corrigida" = como o painel mostra (temperatura, orvalho e vento corrigidos, fora da amostra; o fator do vento é o anual da estação do ano).

| Modelo | Dias | Por hora: bruta → corrigida | Tarde | Sensação máxima do dia | Sensação mínima do dia | Viés da máxima (corrigida) |
|---|---|---|---|---|---|---|
| ECMWF IFS | 390 | 1,7 → 1,4 | 2,4 → 1,9 | 2,6 → 1,9 | 1,1 → 1,0 | -0,2 |
| ECMWF AIFS | 534 | 1,7 → 1,5 | 2,2 → 1,9 | 2,6 → 1,5 | 1,0 → 1,0 | 0,3 |
| UKMO 10 km | 416 | 1,7 → 1,5 | 2,5 → 2,0 | 2,8 → 1,9 | 1,1 → 1,0 | -0,4 |

Ponto de orvalho (umidade do ar), véspera, por hora:

| Modelo | Dias | Erro antes | Erro depois | Viés antes | Em uso |
|---|---|---|---|---|---|
| ECMWF IFS | 418 | 1,4 | 1,0 | -1,0 | sim |
| ECMWF AIFS | 536 | 1,0 | 0,9 | -0,3 | sim |
| UKMO 10 km | 472 | 1,5 | 1,3 | -0,8 | sim |

## Rajada exibida (mediana dos modelos): erro médio em km/h

| Antecedência | Antes | Depois | Viés antes | Viés depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 22,7 | 15,6 | 20,6 | 10,6 | 557 |
| 2 dia(s) | 10,8 | 6,4 | 8,2 | 0,6 | 564 |
| 3 dia(s) | 23,8 | 17,5 | 20,9 | 11,1 | 549 |
| 4 dia(s) | 10,6 | 6,6 | 7,6 | 0,1 | 544 |
| 5 dia(s) | 22,2 | 16,4 | 18,8 | 9,4 | 496 |

## Placar de acerto da véspera

Chuva: consenso dos modelos do painel já corrigidos (1 mm ou mais). Máxima e mínima: ECMWF IFS corrigido, acerto = até ±2 °C. Rajada: mediana corrigida, acerto = até ±10 km/h.

| Período | Chuva | Máxima | Mínima | Rajada |
|---|---|---|---|---|
| últimos 30 dias (2026-11-09 a 2026-12-21) | 83% | 70% | 93% | 80% |
| todo o período (2025-10-16 a 2026-12-21, 357 dias) | 85% | 81% | 94% | 80% |

## Rajada de curto prazo (Historical Forecast) e coerência entre antecedências

Fator medido ÷ previsto. "Varia entre antecedências" = maior ÷ menor fator anual de 1 a 5 dias na Previous Runs.

| Modelo | Fator curto prazo | Erro antes | Erro depois | Dias | Fator 1 a 5 dias | Varia entre antecedências | Em uso no painel |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 0,75 | 9,2 | 4,8 | 1678 | – | – | curto prazo |
| ECMWF AIFS | – | – | – | – | – | – | não |
| UKMO 10 km | 0,76 | 10,0 | 5,5 | 1619 | 0,53 / 0,73 / 0,52 / 0,75 / 0,55 | 1,43× | curto prazo |
| ECMWF IFS 0,25° | 0,74 | 9,6 | 5,1 | 633 | – | – | curto prazo |
| GFS | 0,90 | 7,1 | 6,2 | 1678 | 0,85 / 0,85 / 0,85 / 0,83 / 0,87 | 1,05× | por antecedência |
| ICON | 0,71 | 10,8 | 5,0 | 1359 | 0,69 / 0,69 / 0,68 / 0,70 / 0,71 | 1,04× | por antecedência |

## Viés de cada modelo por estação do ano (antecedência de 1 dia)

Temperatura: previsto − medido, em °C (positivo = o modelo esquenta demais). Rajada: fator medido ÷ previsto.

| Modelo | Medida | Verão | Outono | Inverno | Primavera | Usado |
|---|---|---|---|---|---|---|
| ECMWF IFS | máxima | -1,8 | -1,6 | -0,6 | -1,2 | sim |
| ECMWF IFS | mínima | -0,3 | -0,2 | -0,2 | -0,4 | não |
| ECMWF IFS | rajada | 0,75 | 0,75 | 0,76 | 0,76 | sim |
| ECMWF IFS | vento | 0,60 | 0,59 | 0,62 | 0,57 | sim |
| ECMWF AIFS | máxima | -2,7 | -2,4 | -1,9 | -2,5 | sim |
| ECMWF AIFS | mínima | 0,5 | 0,6 | 0,4 | 0,3 | sim |
| ECMWF AIFS | vento | 0,78 | 0,74 | 0,77 | 0,72 | sim |
| UKMO 10 km | máxima | -1,8 | -2,1 | -1,5 | -1,6 | sim |
| UKMO 10 km | mínima | -0,2 | -0,3 | 0,1 | -0,4 | sim |
| UKMO 10 km | rajada | 0,71 | 0,77 | 0,83 | 0,73 | sim |
| UKMO 10 km | vento | 0,57 | 0,59 | 0,67 | 0,59 | sim |
| ECMWF IFS 0,25° | máxima | -2,6 | -1,7 | -0,9 | -1,8 | sim |
| ECMWF IFS 0,25° | mínima | -0,2 | -0,0 | 0,1 | -0,2 | não |
| ECMWF IFS 0,25° | rajada | 0,74 | 0,73 | 0,76 | 0,74 | sim |
| ECMWF IFS 0,25° | vento | 0,59 | 0,59 | 0,61 | 0,57 | sim |
| GFS | máxima | 0,4 | -0,4 | -0,7 | -0,9 | sim |
| GFS | mínima | -0,6 | -0,1 | 0,7 | -0,2 | sim |
| GFS | rajada | 0,84 | 0,83 | 0,89 | 0,86 | sim |
| GFS | vento | 0,63 | 0,71 | 0,86 | 0,72 | sim |
| ICON | máxima | -0,9 | -0,9 | -0,6 | -0,9 | sim |
| ICON | mínima | 0,6 | 0,9 | 1,5 | 0,9 | sim |
| ICON | rajada | 0,69 | 0,69 | 0,69 | 0,69 | sim |
| ICON | vento | 0,66 | 0,73 | 0,80 | 0,68 | sim |

## Correção da chuva (mapeamento de quantis), fora da amostra

Antecedências de 1 a 5 dias somadas. Usada quando o acerto sim/não sobe pelo menos 1 ponto e o erro em mm não piora mais que 2%.

| Modelo | Pares | Acerto sim/não | Alarme falso | Detecta | Frequência prevista ÷ real | Volume previsto ÷ medido | Erro médio (mm) | Em uso |
|---|---|---|---|---|---|---|---|---|
| ECMWF IFS | 1802 | 73% → 80% | 48% → 36% | 85% → 64% | 1,64 → 1,00 | 1,25 → 1,04 | 4,4 → 4,2 | sim |
| ECMWF AIFS | 2411 | 69% → 85% | 54% → 28% | 96% → 73% | 2,07 → 1,02 | 1,17 → 1,04 | 3,3 → 3,0 | sim |
| UKMO 10 km | 2561 | 76% → 79% | 45% → 36% | 80% → 64% | 1,45 → 1,00 | 1,19 → 1,02 | 4,8 → 4,4 | sim |
| ECMWF IFS 0,25° | 4314 | 78% → 82% | 40% → 30% | 85% → 68% | 1,43 → 0,98 | 1,07 → 0,99 | 4,5 → 4,5 | sim |
| GFS | 4395 | 82% → 83% | 34% → 28% | 82% → 71% | 1,25 → 0,99 | 0,85 → 1,00 | 4,5 → 4,9 | não |
| ICON | 4385 | 81% → 82% | 36% → 30% | 82% → 70% | 1,28 → 0,99 | 1,05 → 0,98 | 4,9 → 4,9 | sim |

## Chuva diária por modelo, sem correção (dia com chuva = 1 mm ou mais)

| Modelo | Antecedência | Acerto sim/não | Detecta | Alarme falso | Frequência prevista ÷ real | Volume previsto ÷ medido | Erro médio (mm) |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 76% | 90% | 44% | 1,61 | 1,17 | 3,7 |
| ECMWF IFS | 3 | 71% | 85% | 51% | 1,71 | 1,28 | 4,5 |
| ECMWF IFS | 5 | 72% | 82% | 49% | 1,62 | 1,26 | 5,0 |
| ECMWF AIFS | 1 | 70% | 98% | 53% | 2,06 | 1,19 | 3,1 |
| ECMWF AIFS | 3 | 71% | 98% | 52% | 2,04 | 1,13 | 3,2 |
| ECMWF AIFS | 5 | 65% | 95% | 57% | 2,18 | 1,25 | 3,8 |
| UKMO 10 km | 1 | 80% | 86% | 41% | 1,44 | 1,13 | 4,1 |
| UKMO 10 km | 3 | 77% | 83% | 44% | 1,49 | 1,21 | 5,1 |
| UKMO 10 km | 5 | 72% | 75% | 48% | 1,45 | 1,24 | 5,6 |
| ECMWF IFS 0,25° | 1 | 81% | 90% | 38% | 1,44 | 1,08 | 4,0 |
| ECMWF IFS 0,25° | 3 | 77% | 85% | 42% | 1,46 | 1,10 | 4,5 |
| ECMWF IFS 0,25° | 5 | 76% | 81% | 43% | 1,41 | 1,03 | 5,4 |
| GFS | 1 | 84% | 85% | 31% | 1,22 | 0,97 | 4,2 |
| GFS | 3 | 82% | 87% | 35% | 1,33 | 0,91 | 4,5 |
| GFS | 5 | 79% | 69% | 37% | 1,09 | 0,54 | 4,6 |
| ICON | 1 | 84% | 87% | 32% | 1,27 | 1,10 | 4,3 |
| ICON | 3 | 81% | 82% | 36% | 1,27 | 0,99 | 4,7 |
| ICON | 5 | 77% | 77% | 41% | 1,32 | 1,10 | 5,5 |

## Porto Alegre Jardim Botânico (A801), sem correção: 2111 dias de 2021-03-01 a 2026-12-21

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 78% | 3,4 | 1,6 | – | 422 |
| ECMWF IFS | 3 | 73% | 3,9 | 1,9 | – | 409 |
| ECMWF IFS | 5 | 71% | 4,5 | 2,1 | – | 418 |
| ECMWF AIFS | 1 | 77% | 2,9 | 1,9 | – | 647 |
| ECMWF AIFS | 3 | 75% | 3,0 | 1,8 | – | 645 |
| ECMWF AIFS | 5 | 71% | 3,6 | 2,0 | – | 631 |
| UKMO 10 km | 1 | 82% | 3,5 | 1,4 | 23,6 | 686 |
| UKMO 10 km | 3 | 78% | 4,3 | 1,7 | 26,8 | 686 |
| UKMO 10 km | 5 | 74% | 4,9 | 2,1 | 23,0 | 681 |

## Canoas (SBCO), sem correção: 2122 dias de 2021-03-01 a 2026-12-21

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,3 | – | 387 |
| ECMWF IFS | 3 | – | – | 1,5 | – | 383 |
| ECMWF IFS | 5 | – | – | 1,8 | – | 379 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 627 |
| ECMWF AIFS | 3 | – | – | 1,4 | – | 625 |
| ECMWF AIFS | 5 | – | – | 1,7 | – | 609 |
| UKMO 10 km | 1 | – | – | 1,3 | 22,2 | 627 |
| UKMO 10 km | 3 | – | – | 1,5 | 25,3 | 663 |
| UKMO 10 km | 5 | – | – | 1,9 | 21,9 | 657 |

## Porto Alegre aeroporto (SBPA), sem correção: 1965 dias de 2021-03-01 a 2026-12-21

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,2 | – | 388 |
| ECMWF IFS | 3 | – | – | 1,5 | – | 384 |
| ECMWF IFS | 5 | – | – | 1,7 | – | 380 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 628 |
| ECMWF AIFS | 3 | – | – | 1,3 | – | 626 |
| ECMWF AIFS | 5 | – | – | 1,6 | – | 610 |
| UKMO 10 km | 1 | – | – | 1,2 | 12,9 | 577 |
| UKMO 10 km | 3 | – | – | 1,4 | 12,9 | 579 |
| UKMO 10 km | 5 | – | – | 1,8 | 13,1 | 574 |

## Pesos dos modelos do painel (661 dias comuns)

| Modelo | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Peso relativo |
|---|---|---|---|---|
| ECMWF IFS | 4,4 | 2,2 | – | 1,00 |
| ECMWF AIFS | 3,3 | 2,4 | – | 1,10 |
| UKMO 10 km | 4,7 | 2,4 | 10,6 | 0,93 |
