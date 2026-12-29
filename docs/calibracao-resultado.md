# Resultado da calibração (gerado automaticamente)

Gerado em 2026-12-29 18:21 UTC por `scripts/calibrar.mjs`. Método em [CALIBRACAO.md](CALIBRACAO.md).

Estação: INMET A884 Campo Bom. Medições de 2021-03-01 a 2026-12-28 (2118 dias válidos).

Todos os números de "depois" são **fora da amostra**: cada mês foi corrigido com uma calibração que não viu aquele mês.

## Cobertura das previsões passadas

| Modelo | No painel | De | Até | Dias |
|---|---|---|---|---|
| ECMWF IFS | sim | 2022-01-01 | 2026-12-28 | 1823 |
| ECMWF AIFS | sim | 2025-02-18 | 2026-12-28 | 679 |
| UKMO 10 km | sim | 2022-03-01 | 2026-12-28 | 1764 |
| ECMWF IFS 0,25° | referência | 2024-02-04 | 2026-12-28 | 1059 |
| GFS | referência | 2021-03-24 | 2026-12-28 | 2106 |
| ICON | referência | 2022-11-17 | 2026-12-28 | 1503 |

## Temperatura exibida (ECMWF IFS): erro médio em °C

| Antecedência | Máx. antes | Máx. depois | Mín. antes | Mín. depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 2,0 | 1,4 | 0,9 | 0,9 | 410 |
| 2 dia(s) | 2,1 | 1,4 | 1,0 | 1,0 | 413 |
| 3 dia(s) | 2,2 | 1,6 | 1,0 | 1,0 | 408 |
| 4 dia(s) | 2,4 | 1,8 | 1,1 | 1,1 | 427 |
| 5 dia(s) | 2,5 | 2,0 | 1,4 | 1,4 | 406 |

## Temperatura hora a hora (ECMWF IFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-01-01 (1687 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1687 | 1,2 / – / 1,1 | 1,6 / – / 1,4 | 1,6 / – / 1,2 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 410 | 1,4 / 1,4 / 1,3 | 1,8 / 1,6 / 1,6 | 1,7 / 1,4 / 1,4 | 1,0 / 1,0 / 1,0 | sim |
| 2 dia(s) | 409 | 1,5 / 1,5 / 1,4 | 1,9 / 1,8 / 1,7 | 1,8 / 1,4 / 1,5 | 1,1 / 1,1 / 1,1 | sim |
| 3 dia(s) | 408 | 1,6 / 1,6 / 1,5 | 2,1 / 1,9 / 1,8 | 1,9 / 1,6 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 425 | 1,7 / 1,6 / 1,5 | 2,3 / 2,0 / 1,9 | 2,1 / 1,8 / 1,8 | 1,1 / 1,1 / 1,1 | sim |
| 5 dia(s) | 406 | 1,9 / 1,8 / 1,7 | 2,5 / 2,3 / 2,2 | 2,3 / 2,0 / 2,0 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,7 → 0,3; véspera -0,7 → 0,1.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -0,7 | -0,5 | -0,2 | 0,1 | -0,2 | -0,7 | -1,4 | -1,6 | -1,6 | -0,9 |
| outono | -0,5 | -0,6 | -0,5 | 0,3 | -0,3 | -0,8 | -1,1 | -1,4 | -1,1 | -0,4 |
| inverno | -0,4 | -0,2 | -0,5 | -0,2 | -0,1 | -0,1 | -0,2 | -0,1 | -0,3 | -0,2 |
| primavera | -0,8 | -0,6 | -0,5 | -0,2 | 0,1 | -0,5 | -0,8 | -1,1 | -1,5 | -0,9 |

## Temperatura hora a hora (ECMWF AIFS): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2025-02-17 (544 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 544 | 1,2 / – / 1,0 | 1,4 / – / 1,2 | 1,6 / – / 0,9 | 0,8 / – / 0,9 | não |
| 1 dia(s) | 543 | 1,4 / 1,4 / 1,2 | 1,8 / 1,5 / 1,4 | 2,0 / 1,1 / 1,0 | 1,0 / 0,9 / 1,0 | não |
| 2 dia(s) | 542 | 1,5 / 1,4 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,2 / 1,1 | 1,0 / 1,0 / 1,1 | não |
| 3 dia(s) | 541 | 1,5 / 1,5 / 1,3 | 1,8 / 1,6 / 1,5 | 2,0 / 1,3 / 1,2 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 526 | 1,6 / 1,6 / 1,4 | 1,9 / 1,8 / 1,7 | 2,0 / 1,4 / 1,4 | 1,1 / 1,1 / 1,2 | sim |
| 5 dia(s) | 525 | 1,7 / 1,7 / 1,6 | 2,1 / 1,9 / 1,9 | 2,3 / 1,7 / 1,6 | 1,2 / 1,2 / 1,3 | não |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,6; véspera -1,2 → 0,6.

Viés por hora na véspera (previsto − medido, °C; negativo = o modelo prevê frio demais):

| Estação | 0 h | 3 h | 6 h | 9 h | 12 h | 14 h | 15 h | 16 h | 18 h | 21 h |
|---|---|---|---|---|---|---|---|---|---|---|
| verao | -1,0 | -0,3 | 2,2 | -0,1 | -1,3 | -1,1 | -1,2 | -1,5 | -1,6 | -0,8 |
| outono | -0,7 | -0,3 | 1,0 | -0,7 | -1,9 | -1,2 | -0,9 | -0,8 | 0,2 | -0,3 |
| inverno | -0,6 | -0,2 | 0,3 | -0,4 | -1,7 | -1,0 | -1,0 | -0,6 | 0,3 | -0,3 |
| primavera | -0,9 | -0,5 | 1,5 | -0,5 | -1,4 | -1,2 | -1,2 | -1,4 | -1,3 | -0,8 |

## Temperatura hora a hora (UKMO 10 km): erro médio em °C

Fora da amostra. "Bruta": como o modelo previu. "Diária": correção só da máxima e da mínima (método anterior). "Horária": viés de cada hora do dia por estação do ano, com base no curto prazo desde 2022-03-01 (1628 dias), mais o ajuste da máxima e da mínima. Tarde: 12 h a 18 h. Máxima e mínima: maior e menor leitura horária do dia. "Hoje" é o curto prazo, a tabela que o app aplica ao dia de hoje.

| Antecedência | Dias | Por hora: bruta / diária / horária | Tarde: bruta / diária / horária | Máxima: bruta / diária / horária | Mínima: bruta / diária / horária | Em uso |
|---|---|---|---|---|---|---|
| hoje | 1628 | 1,2 / – / 1,1 | 1,6 / – / 1,4 | 1,6 / – / 1,2 | 0,9 / – / 0,8 | sim |
| 1 dia(s) | 556 | 1,4 / 1,4 / 1,3 | 1,9 / 1,6 / 1,6 | 1,9 / 1,4 / 1,4 | 1,1 / 1,0 / 1,0 | sim |
| 2 dia(s) | 628 | 1,6 / 1,5 / 1,5 | 2,0 / 1,8 / 1,7 | 2,0 / 1,5 / 1,5 | 1,1 / 1,1 / 1,1 | sim |
| 3 dia(s) | 603 | 1,6 / 1,6 / 1,5 | 2,1 / 1,9 / 1,9 | 2,2 / 1,7 / 1,6 | 1,1 / 1,1 / 1,1 | sim |
| 4 dia(s) | 573 | 1,7 / 1,7 / 1,6 | 2,3 / 2,1 / 2,1 | 2,3 / 1,9 / 1,9 | 1,2 / 1,2 / 1,2 | sim |
| 5 dia(s) | 612 | 1,9 / 2,0 / 1,9 | 2,5 / 2,4 / 2,3 | 2,5 / 2,2 / 2,2 | 1,4 / 1,4 / 1,4 | sim |

Viés médio da tarde (previsto − medido, bruta → horária): hoje -0,8 → 0,2; véspera -0,9 → 0,2.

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
| ECMWF IFS | 397 | 1,8 → 1,5 | 2,5 → 2,1 | 2,6 → 2,0 | 1,1 → 1,0 | -0,2 |
| ECMWF AIFS | 541 | 1,7 → 1,6 | 2,3 → 1,9 | 2,6 → 1,6 | 1,0 → 1,0 | 0,3 |
| UKMO 10 km | 423 | 1,8 → 1,6 | 2,6 → 2,1 | 2,8 → 2,0 | 1,1 → 1,0 | -0,4 |

Ponto de orvalho (umidade do ar), véspera, por hora:

| Modelo | Dias | Erro antes | Erro depois | Viés antes | Em uso |
|---|---|---|---|---|---|
| ECMWF IFS | 425 | 1,4 | 1,1 | -1,0 | sim |
| ECMWF AIFS | 543 | 1,0 | 0,9 | -0,3 | sim |
| UKMO 10 km | 479 | 1,5 | 1,3 | -0,8 | sim |

## Rajada exibida (mediana dos modelos): erro médio em km/h

| Antecedência | Antes | Depois | Viés antes | Viés depois | Dias |
|---|---|---|---|---|---|
| 1 dia(s) | 22,5 | 15,6 | 20,3 | 10,4 | 564 |
| 2 dia(s) | 10,7 | 6,5 | 8,1 | 0,5 | 571 |
| 3 dia(s) | 23,6 | 17,5 | 20,7 | 10,9 | 556 |
| 4 dia(s) | 10,6 | 6,7 | 7,5 | -0,0 | 551 |
| 5 dia(s) | 22,0 | 16,4 | 18,5 | 9,1 | 503 |

## Placar de acerto da véspera

Chuva: consenso dos modelos do painel já corrigidos (1 mm ou mais). Máxima e mínima: ECMWF IFS corrigido, acerto = até ±2 °C. Rajada: mediana corrigida, acerto = até ±10 km/h.

| Período | Chuva | Máxima | Mínima | Rajada |
|---|---|---|---|---|
| últimos 30 dias (2026-11-16 a 2026-12-28) | 83% | 63% | 90% | 70% |
| todo o período (2025-10-16 a 2026-12-28, 364 dias) | 85% | 79% | 94% | 79% |

## Rajada de curto prazo (Historical Forecast) e coerência entre antecedências

Fator medido ÷ previsto. "Varia entre antecedências" = maior ÷ menor fator anual de 1 a 5 dias na Previous Runs.

| Modelo | Fator curto prazo | Erro antes | Erro depois | Dias | Fator 1 a 5 dias | Varia entre antecedências | Em uso no painel |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 0,75 | 9,2 | 4,8 | 1685 | – | – | curto prazo |
| ECMWF AIFS | – | – | – | – | – | – | não |
| UKMO 10 km | 0,76 | 10,0 | 5,5 | 1626 | 0,54 / 0,74 / 0,53 / 0,75 / 0,56 | 1,42× | curto prazo |
| ECMWF IFS 0,25° | 0,75 | 9,7 | 5,2 | 640 | – | – | curto prazo |
| GFS | 0,90 | 7,1 | 6,2 | 1685 | 0,85 / 0,85 / 0,85 / 0,84 / 0,88 | 1,05× | por antecedência |
| ICON | 0,71 | 10,8 | 5,1 | 1366 | 0,69 / 0,69 / 0,68 / 0,70 / 0,71 | 1,04× | por antecedência |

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
| ECMWF AIFS | vento | 0,78 | 0,74 | 0,77 | 0,73 | sim |
| UKMO 10 km | máxima | -1,6 | -2,1 | -1,5 | -1,6 | sim |
| UKMO 10 km | mínima | -0,2 | -0,3 | 0,1 | -0,4 | sim |
| UKMO 10 km | rajada | 0,72 | 0,77 | 0,83 | 0,73 | sim |
| UKMO 10 km | vento | 0,57 | 0,59 | 0,67 | 0,59 | sim |
| ECMWF IFS 0,25° | máxima | -2,5 | -1,7 | -0,9 | -1,8 | sim |
| ECMWF IFS 0,25° | mínima | -0,2 | -0,0 | 0,1 | -0,2 | não |
| ECMWF IFS 0,25° | rajada | 0,75 | 0,73 | 0,76 | 0,75 | sim |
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
| ECMWF IFS | 1837 | 73% → 80% | 47% → 34% | 86% → 66% | 1,62 → 1,01 | 1,25 → 1,04 | 4,4 → 4,2 | sim |
| ECMWF AIFS | 2446 | 69% → 85% | 53% → 28% | 96% → 74% | 2,04 → 1,02 | 1,17 → 1,04 | 3,3 → 3,0 | sim |
| UKMO 10 km | 2596 | 76% → 79% | 44% → 36% | 79% → 64% | 1,42 → 1,01 | 1,18 → 1,02 | 4,8 → 4,5 | sim |
| ECMWF IFS 0,25° | 4349 | 78% → 81% | 40% → 30% | 86% → 69% | 1,42 → 0,98 | 1,07 → 0,99 | 4,5 → 4,6 | sim |
| GFS | 4430 | 82% → 83% | 34% → 28% | 82% → 71% | 1,25 → 0,99 | 0,86 → 1,00 | 4,5 → 4,9 | não |
| ICON | 4420 | 81% → 82% | 36% → 29% | 82% → 70% | 1,27 → 0,98 | 1,05 → 0,98 | 4,9 → 4,9 | sim |

## Chuva diária por modelo, sem correção (dia com chuva = 1 mm ou mais)

| Modelo | Antecedência | Acerto sim/não | Detecta | Alarme falso | Frequência prevista ÷ real | Volume previsto ÷ medido | Erro médio (mm) |
|---|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 76% | 89% | 44% | 1,59 | 1,18 | 3,7 |
| ECMWF IFS | 3 | 71% | 85% | 49% | 1,69 | 1,27 | 4,5 |
| ECMWF IFS | 5 | 72% | 83% | 48% | 1,60 | 1,27 | 5,1 |
| ECMWF AIFS | 1 | 70% | 98% | 52% | 2,03 | 1,19 | 3,1 |
| ECMWF AIFS | 3 | 71% | 98% | 51% | 2,01 | 1,12 | 3,2 |
| ECMWF AIFS | 5 | 65% | 95% | 56% | 2,15 | 1,25 | 3,8 |
| UKMO 10 km | 1 | 80% | 85% | 40% | 1,42 | 1,12 | 4,1 |
| UKMO 10 km | 3 | 76% | 82% | 44% | 1,47 | 1,20 | 5,0 |
| UKMO 10 km | 5 | 72% | 74% | 48% | 1,42 | 1,24 | 5,7 |
| ECMWF IFS 0,25° | 1 | 81% | 90% | 37% | 1,44 | 1,08 | 4,0 |
| ECMWF IFS 0,25° | 3 | 77% | 86% | 41% | 1,46 | 1,09 | 4,5 |
| ECMWF IFS 0,25° | 5 | 76% | 81% | 43% | 1,41 | 1,03 | 5,4 |
| GFS | 1 | 84% | 85% | 31% | 1,22 | 0,97 | 4,2 |
| GFS | 3 | 82% | 87% | 35% | 1,33 | 0,92 | 4,6 |
| GFS | 5 | 79% | 69% | 36% | 1,09 | 0,57 | 4,7 |
| ICON | 1 | 84% | 86% | 32% | 1,26 | 1,09 | 4,3 |
| ICON | 3 | 81% | 81% | 36% | 1,26 | 0,99 | 4,7 |
| ICON | 5 | 77% | 77% | 41% | 1,31 | 1,10 | 5,5 |

## Porto Alegre Jardim Botânico (A801), sem correção: 2118 dias de 2021-03-01 a 2026-12-28

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | 78% | 3,5 | 1,6 | – | 429 |
| ECMWF IFS | 3 | 74% | 4,0 | 1,9 | – | 416 |
| ECMWF IFS | 5 | 71% | 4,6 | 2,1 | – | 425 |
| ECMWF AIFS | 1 | 77% | 3,0 | 1,9 | – | 654 |
| ECMWF AIFS | 3 | 75% | 3,1 | 1,8 | – | 652 |
| ECMWF AIFS | 5 | 71% | 3,7 | 2,0 | – | 638 |
| UKMO 10 km | 1 | 82% | 3,5 | 1,5 | 23,5 | 693 |
| UKMO 10 km | 3 | 77% | 4,4 | 1,7 | 26,5 | 693 |
| UKMO 10 km | 5 | 73% | 5,0 | 2,1 | 22,9 | 688 |

## Canoas (SBCO), sem correção: 2129 dias de 2021-03-01 a 2026-12-28

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,3 | – | 394 |
| ECMWF IFS | 3 | – | – | 1,5 | – | 390 |
| ECMWF IFS | 5 | – | – | 1,9 | – | 386 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 634 |
| ECMWF AIFS | 3 | – | – | 1,4 | – | 632 |
| ECMWF AIFS | 5 | – | – | 1,7 | – | 616 |
| UKMO 10 km | 1 | – | – | 1,3 | 22,1 | 634 |
| UKMO 10 km | 3 | – | – | 1,5 | 25,2 | 670 |
| UKMO 10 km | 5 | – | – | 1,9 | 21,8 | 664 |

## Porto Alegre aeroporto (SBPA), sem correção: 1972 dias de 2021-03-01 a 2026-12-28

| Modelo | Antecedência | Acerto sim/não | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Dias |
|---|---|---|---|---|---|---|
| ECMWF IFS | 1 | – | – | 1,2 | – | 395 |
| ECMWF IFS | 3 | – | – | 1,5 | – | 391 |
| ECMWF IFS | 5 | – | – | 1,7 | – | 387 |
| ECMWF AIFS | 1 | – | – | 1,3 | – | 635 |
| ECMWF AIFS | 3 | – | – | 1,4 | – | 633 |
| ECMWF AIFS | 5 | – | – | 1,6 | – | 617 |
| UKMO 10 km | 1 | – | – | 1,2 | 13,0 | 584 |
| UKMO 10 km | 3 | – | – | 1,5 | 12,9 | 586 |
| UKMO 10 km | 5 | – | – | 1,9 | 13,2 | 581 |

## Pesos dos modelos do painel (668 dias comuns)

| Modelo | Erro chuva (mm) | Erro máxima (°C) | Erro rajada (km/h) | Peso relativo |
|---|---|---|---|---|
| ECMWF IFS | 4,4 | 2,2 | – | 1,00 |
| ECMWF AIFS | 3,3 | 2,5 | – | 1,10 |
| UKMO 10 km | 4,7 | 2,4 | 10,6 | 0,93 |
