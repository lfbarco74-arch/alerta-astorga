# Metodologia — Alerta Tempo Astorga v0.1

## 1. O problema que o sistema resolve (e o que ele não resolve)

**Resolve:** dizer, com 6 a 48 horas de antecedência, se haverá **ambiente** para tempestades severas em Astorga (vendaval, granizo, chuva intensa), em linguagem simples e sem alarmismo.

**Não resolve:** rastrear cada tempestade minuto a minuto. Downbursts têm 1 a 4 km e duram minutos; os modelos globais trabalham com blocos de 9 a 28 km. Para o "está chegando agora", o painel mostra o radar e remete à Defesa Civil.

## 2. Por que não usar "rajada prevista ≥ 60 km/h"

A primeira proposta (Gemini) usava a rajada prevista pelo modelo como gatilho. Nos dois eventos de referência, ela falharia:

| Evento | Rajada máxima no modelo | O que aconteceu |
|---|---|---|
| 02/11/2026, ~03h | 35 km/h, chuva zero no ponto às 3h | Vendaval: 169 casas danificadas em Astorga, emergência decretada. Mesmo sistema do tornado F2 de Maringá (rajada medida de 96,8 km/h no INMET) |
| 07/11/2026, tarde | 58 km/h | Frente fria com vendavais em todo o Paraná (Simepar) |

O modelo não "vê" o vento da tempestade. Ele vê os **ingredientes** que a tornam possível.

## 3. O índice: ambiente local + gatilho regional

### 3.1 Ambiente (em Astorga)
**WMAXSHEAR = √(2·CAPE) × cisalhamento 0–6 km** (m²/s²)
- **CAPE**: energia disponível para correntes ascendentes (J/kg).
- **Cisalhamento**: diferença vetorial entre o vento a 500 hPa (~5,5 km) e a 10 m (m/s). É ele que organiza tempestades em linhas e supercélulas, as que produzem vendaval e granizo. Estudos com dados brasileiros mostram que o cisalhamento pesa mais que a instabilidade nos ambientes severos do país.

Calculado nas quatro localidades (sede, Santa Zélia, Içara, Tupinambá), considerando o pior valor.

### 3.2 Gatilho (em Astorga ou a montante)
Algum modelo simula trovoada (código WMO ≥ 95) ou chuva ≥ 5 mm/h **em Astorga ou nos pontos a 60 km na direção de onde sopra o vento em 700 hPa** (±60°).

O ajuste veio do evento de 02/11: os modelos não simularam a tempestade sobre Astorga, mas simularam convecção na região e um ambiente local muito favorável. Tempestades noturnas nascem a oeste ou noroeste e se deslocam com o vento; o ambiente de Astorga decide se chegam severas.

A direção é **calculada a cada rodada**: no dia 02/11 o vento em 700 hPa vinha de **noroeste** (~300°); no dia 07/11, de **oeste/sudoeste** (~260°). Um corredor fixo a oeste/sudoeste teria errado o primeiro caso.

### 3.3 Níveis por modelo
| Nível | Regra |
|---|---|
| 3 · Severo | WMAXSHEAR ≥ 1200 **e** gatilho |
| 2 · Alerta | WMAXSHEAR ≥ 800 **e** gatilho |
| 1 · Atenção | WMAXSHEAR ≥ 500 com gatilho, **ou** ≥ 1000 sem gatilho (ambiente carregado esperando disparo) |
| 0 · Normal | demais casos |

### 3.4 Combinação
1. **Consenso**: vale o nível alcançado por **pelo menos 2 dos 4 modelos** (ECMWF IFS, GFS, ICON, GEM). Um modelo isolado não dispara alerta.
2. **Ensemble (ECMWF, 51 cenários)**: se ≥ 50% dos cenários têm ambiente de alerta, sobe um nível (de 1 para 2; de 2 para 3 com 50% em ambiente severo). Em vez de um número, uma distribuição: a mesma lógica de olhar o risco de um investimento pela dispersão dos cenários, e não só pelo valor esperado.
3. **Piso oficial**: aviso do INMET que lista Astorga (código IBGE 4102109 no CAP) define um nível mínimo: amarelo → 1, laranja → 2, vermelho → 3. O sistema nunca rebaixa um aviso oficial. Se o feed do INMET não responder, valem os avisos da última leitura boa (até 12 h), ainda filtrados pela vigência de cada aviso (desde 01/01/2027).

### 3.5 Perigos indicados (com grau)
Cada perigo vem como **provável** (ingrediente com folga) ou **possível** (no limite). Rajadas: provável com WMAXSHEAR ≥ 1200 ou cisalhamento ≥ 18 m/s. Granizo: provável com CAPE ≥ 2500 e cisalhamento ≥ 18 m/s. Chuva intensa: provável se algum modelo simula ≥ 15 mm/h. Raios: provável se 2 ou mais modelos simulam tempestade no próprio ponto.

Regras de entrada:
- **Rajadas/vendaval**: WMAXSHEAR ≥ 800 e cisalhamento ≥ 12,5 m/s, com gatilho.
- **Granizo**: CAPE ≥ 1500 e cisalhamento ≥ 12,5 m/s, com gatilho; "maior porte" se a isoterma de 0 °C estiver abaixo de 4000 m.
- **Chuva intensa**: algum modelo com ≥ 15 mm/h, ou nível ≥ 2 com gatilho.

### 3.6 Direção de chegada: linha x células (desde 21/11/2026)
O vento em 700 hPa (~3 km) conduz cada célula, mas linhas de instabilidade avançam também pela borda do ar frio que despejam, e chegam por outro lado. A seta passou a usar o **vetor de Corfidi** (Corfidi, 2003): vento médio 850-300 hPa (Vcl) e jato de baixos níveis (V850); deslocamento da linha = 2·Vcl − V850, calculado nas 5 horas em torno do pico previsto. O vento em 700 hPa continua guiando o gatilho regional (pontos a montante) e aparece como "direção das células".

| Caso | Observado | 700 hPa (4 modelos) | Corfidi (média na janela) | Corfidi na hora (ECMWF) |
|---|---|---|---|---|
| 20/11, 19h | sudoeste (relato) | 273-299° (oeste/noroeste) | 241-254° | 227° (sudoeste) |
| 02/11 e 07/11 | não registrado | 298-311° / 264-271° | 263-270° / 262-266° | — |

Evidência ainda fraca: um único caso com direção observada. Os relatos de campo com "de onde veio" vão decidir se o vetor de Corfidi fica.

### 3.7 Queda brusca de temperatura
Aviso quando ≥ 2 modelos preveem queda ≥ 2,5 °C em 1 hora (tolerância de 1 h entre modelos): assinatura de frente de rajada ou frente fria. O resfriamento normal do fim de tarde fica perto de 1 °C/h; critérios de 3 °C em 2-3 h dispararam em quase todos os fins de tarde de novembro e foram descartados. Backtest 01-21/11/2026: disparou em 01/11 16h, 07/11 14-15h (frente fria), 14/11 16-17h (a confirmar) e 20/11 18-19h (observado às 19h). Não altera o nível de alerta.

## 4. Evidência da calibração (Open-Meteo Historical Forecast, Astorga)

| Janela | CAPE máx. | Cisalhamento | WMAXSHEAR | Gatilho | Nível |
|---|---|---|---|---|---|
| 01/11 12h → 02/11 09h | 2290 J/kg | ~15 m/s | ~1030–1220 | trovoada às 14–15h e 08h | **Alerta/Severo** |
| 02/11 20h → 06h, só o ponto | 1820 | ~14 | ~860 | nenhum | Normal → **erraria** |
| 02/11 20h → 06h, com região | idem | idem | idem | convecção a montante | **Alerta** |
| 07/11 06h → 23h | 4160 J/kg | ~13–16 m/s | ~1170 | trovoada às 13h e 17h | **Alerta**, granizo |

**Ponto de atenção (honestidade sobre falsos alarmes):** de 20/10 a 19/11/2026, um período excepcionalmente ativo no norte do Paraná, o ambiente passou de 1000 em cerca de 12 dos 31 dias, e com gatilho em cerca de 7. Parte desses dias teve tempestades reais (24/10, 05/11, com aviso de perigo do INMET), mas não todos em Astorga. Por isso o Telegram só fala quando o nível **muda**, e a calibração será revista.

## 4.1 Primeiro caso registrado (20/11/2026, 19h, relato de campo)
Painel em **Alerta** desde as 15h20 (pico previsto 18–19h, chegada pelo oeste); aviso laranja do INMET ativo. Às 19h, frente de rajada em Astorga: vento forte com direção variável, queda brusca de temperatura, energia piscou. Pouca chuva, sem granizo, sem danos; núcleo passou ao lado. **Acerto parcial**: ambiente, horário e rajada corretos; chuva intensa e granizo listados não ocorreram no ponto. Consequência: os perigos passaram a ter grau ("provável" ou "possível").

## 4.2 Segundo caso: madrugada de 21/11/2026 (Severo sem evento severo)
Das 23h14 à 1h04 o painel marcou **Severo** para as horas seguintes (pico previsto entre 1h e 3h). A composição desse nível:
- modelos determinísticos: só 2 de 4 em nível 1 (ECMWF e ICON); GFS e GEM em 0. WMAXSHEAR de consenso entre 732 e 824, abaixo do limiar de Alerta (800) na maior parte das rodadas;
- ensemble ECMWF: 100% dos 51 membros em ambiente de alerta e 51-55% em ambiente severo;
- INMET: aviso amarelo (Perigo Potencial), piso nível 1.

Observado: relato de campo às 2h08 com "chuva forte" de intensidade **fraca**; nenhum registro de vendaval, granizo ou danos em Astorga e vizinhos na imprensa e na Defesa Civil até a manhã de 21/11 (busca às 8h40). **Falso alarme de severidade**: choveu, mas o nível ficou dois degraus acima do que aconteceu.

Causa identificada: na regra do ensemble, as duas elevações (p_alerta ≥ 0,5 leva 1→2; p_severo ≥ 0,5 leva 2→3) rodam em sequência na mesma avaliação. O nível 1 dos modelos virou 3, contrariando a regra documentada ("eleva um nível"). O ensemble mede só o ambiente, sem gatilho, então não deveria subir dois degraus sozinho. Com a regra como documentada, o nível teria sido **Alerta**; sem o ensemble, **Atenção**, o mais próximo do observado.

Efeito colateral visto na mesma noite: a rodada das 0h15 perdeu o ECMWF (limite de consultas) e o nível caiu de 3 para 1 por 5 minutos. Um modelo faltando muda o consenso "2 de 4".

Ajustes propostos (aguardando aval, não aplicados): (1) ensemble eleva no máximo um nível por avaliação; (2) modelo que falhar entra com a última rodada válida dele (até 6 h) em vez de sumir do consenso.

## 5. Como vamos medir se funciona
Cada rodada grava uma linha em `data/historico.csv`. Depois de cada evento (ou de cada mês), comparar com o que aconteceu:
- **POD** (acerto): eventos reais em que o sistema estava em Alerta ou Severo com antecedência.
- **FAR** (falso alarme): dias em Alerta/Severo sem tempestade forte em Astorga nem nos vizinhos.
- **Antecedência média** do primeiro Alerta.

A meta para a v0.2 é ter 2 a 3 meses de histórico e ajustar os limiares por esses números, não por impressão.

### 5.1 Relatos de campo (escala desde 22/11/2026)
Cada fenômeno tem a própria escala, para não misturar intensidade com tipo de evento (o formulário antigo permitia "vendaval fraco"):

| Fenômeno | Escala | Referência para quem relata |
|---|---|---|
| Vento | calmo · fraco · moderado · forte · vendaval | folhas paradas · folhas mexem (até ~20 km/h) · galhos finos (~20-40) · galhos grossos, guarda-chuva difícil (~40-60) · quebra galhos, telhas (> ~60) |
| Chuva | sem · garoa · fraca · moderada · forte · muito forte | sem poças · poças e barulho no telhado · enxurrada · rua vira rio |
| Granizo | não · pequeno · médio · grande | ervilha · bola de gude · noz ou maior |
| Trovoada | não · trovões ao longe · raios perto | trovão a menos de 5 s do clarão = perto |
| Céu | limpo · poucas nuvens · nublado · neblina | — |

Mais consequências (esfriou de repente, alagamento, galhos/árvores caídos, estrago, falta de energia) e, opcional, **de onde o temporal chegou** (8 direções), que valida a seta da linha (seção 3.6). Para a calibração, conta como **evento severo** um relato com vento forte ou vendaval, chuva forte ou muito forte, qualquer granizo, ou galhos/árvores caídos e estragos. Relatos da versão anterior são convertidos (vento forte → forte; vendaval → vendaval; chuva forte com intensidade fraca/moderada/forte → moderada/forte/muito forte).

### 5.2 Portal de relatos e concordância (desde 22/11/2026)
O painel passou a se apresentar como **portal de relatos com potencial de tempestade previsto**, não como alerta. Os níveis aparecem como potencial baixo, moderado, alto e muito alto (a lógica do cálculo não mudou; alertas oficiais seguem com Defesa Civil e INMET).

- **Localização:** só a do aparelho, com precisão informada de até 2 km. Arredondada a ~1 km antes do envio. Locais marcados à mão ficaram de fora (relatos antigos marcados no mapa aparecem como "não verificados" e não entram nas métricas). Limite honesto: o servidor não tem como provar que a coordenada veio do GPS; a exigência eleva a barreira, e a concordância entre aparelhos diferentes é que dá peso ao relato.
- **Aparelhos diferentes, sem login:** cada aparelho gera um código aleatório local. O código não é publicado; a listagem pública mostra um resumo que muda a cada dia (conta aparelhos no mesmo dia, sem permitir seguir alguém ao longo do tempo). Um aparelho vale um voto por célula (o relato mais recente).
- **Célula:** raio de 5 km a partir de cada relato, 1 hora antes ou depois. No cartão do local em foco: raio de 5 km nas últimas 3 horas.
- **Concordância por fenômeno:** resposta típica (mediana) e parcela dos aparelhos a até um grau dela. Exige no mínimo 3 aparelhos; abaixo disso, "poucos para medir".
- **Próximo passo (quando houver volume):** relatório por município cruzando relatos com os avisos do INMET, com uma métrica de especificidade do aviso (quanto da área e do tempo avisados teve evento relatado), para oferecer como evidência local à prefeitura e à Defesa Civil municipal.

### 5.3 Portal relatodotempo.com.br: regras de entrada, grade PR/MS e duração da chuva (desde 02/12/2026)
A página inicial virou o **portal de relatos** (mapa, potencial previsto nas próximas 24 h e botão "Relatar agora"); a análise por modelos foi para `painel.html` ("análise detalhada"). Área: **Paraná e Mato Grosso do Sul**. A faixa fixa no topo diz que não é alerta oficial e indica o SMS 40199 da Defesa Civil.

**Regras de entrada (aplicadas no servidor, com o código do aparelho, que nunca sai):**

| Situação | No mapa | No cálculo |
|---|---|---|
| Sem localização do aparelho ou precisão pior que 2 km | Recusado no envio | — |
| Fora do PR e do MS | Recusado no envio | — |
| 2 relatos do mesmo aparelho em menos de 5 min | Só o último (correção) | Só o último |
| Mais de 6 relatos do mesmo aparelho no dia | Aparece | Só os 6 primeiros |
| Mesmo aparelho em dois lugares distantes demais para o tempo decorrido (> 150 km/h) | Apagado | Fora |
| Combinação incoerente (céu limpo com chuva moderada ou mais, granizo ou raios perto) | Apagado | Fora |
| Fenômeno severo (granizo, vendaval, estrago, alagamento) sem outros 2 aparelhos a até 5 km / ±1 h | "Não confirmado" | Não confirma evento |
| 3 ou mais aparelhos a até 5 km / ±1 h | "Confirmado por N" | Confirma evento |
| Relato a 2 ou mais graus da resposta típica (mediana) dos vizinhos, com 3+ aparelhos | "Destoa da região" | Entra (o desvio é a própria medida) |
| Mais de 24 h | Some do mapa | Fica no arquivo |

Continua o limite de 4 envios por minuto por IP. O status de cada relato é recalculado a cada consulta (um relato "não confirmado" vira "confirmado" quando os vizinhos chegam); o arquivo do motor guarda o retrato do momento em que copiou, então a análise posterior deve recalcular as regras sobre os relatos brutos.

**Duração da chuva:** quando a pessoa marca chuva, o formulário pergunta há quanto tempo chove sem parar (menos de 30 min, cerca de 1 h, de 1 a 2 h, mais de 2 h). O servidor estima uma **faixa** de acumulado = intensidade × duração, com as faixas usuais de taxa de chuva (garoa até 1 mm/h; fraca 1–2,5; moderada 2,5–10; forte 10–50; muito forte 50–100). Exemplo: forte há 1–2 h → 10 a 100 mm. A faixa é larga de propósito, porque a percepção de intensidade varia muito; o valor vem do consenso entre vizinhos, não de um relato. **Uso interno:** a estimativa não aparece como "risco de alagamento" na página, para não competir com a Defesa Civil; o plano é cruzá-la com o relevo (HAND/INPE) e com os pontos de alagamento relatados para aprender onde alaga.

**Grade de potencial (mapa da página inicial):** nós de uma grade de 0,5° (~55 km) que ficam a até 40 km de alguma sede de município do PR ou do MS (176 pontos). Um modelo só (ECMWF IFS 0,25°), gatilho só no próprio ponto (precipitação ≥ 5 mm/h ou código de trovoada), mesmos limiares do WMAXSHEAR da seção 3.3, em 4 blocos de 6 h. Refeita a cada ~3 h (~1.400 consultas/dia ao Open-Meteo, dentro do limite gratuito somado ao motor de Astorga). É deliberadamente mais simples que a análise de Astorga: sem consenso de modelos, sem ensemble e sem anel regional, portanto mais sujeita a falso alarme; serve para orientar onde olhar e onde os relatos importam. Horários exibidos no fuso do aparelho (o MS está uma hora atrás de Brasília).

**Ambiente favorável sem disparo (cinza, desde 02/12/2026):** quadrado em nível 0 cujo WMAXSHEAR do bloco chega a 800 (limiar de Alerta) sem gatilho no ponto. Não cria nível novo nem muda limiar; só mostra o ambiente que o nível 0 escondia (WMAXSHEAR ≥ 1000 sem gatilho já é nível 1). Com corte em 500, 102 dos 155 quadrados em nível 0 ficaram cinza na grade de 02/12 15h (ruído); com 800, 25.

**Setas:** cada quadrado com potencial mostra o vetor de Corfidi em torno do pico do bloco; a cidade buscada recebe a seta calculada com os 4 modelos (consulta feita pelo navegador), tracejada quando o potencial da região é baixo.

**Vento (desde 05/12/2026):** o quadro da cidade mostra o vento agora (mediana dos 4 modelos, direção pela média vetorial) e a rajada máxima prevista em 24 h, sempre com a ressalva de que rajadas de temporal não entram no número (no vendaval de 02/11 o modelo previa 35 km/h). No mapa, camada opcional, desligada por padrão: por quadrado, a rajada máxima prevista no período e a direção do vento nessa hora (ECMWF, mesma grade). Traço fino sem preenchimento, para não ser confundido com a seta da linha de tempestades.

**Avisos do INMET:** passaram a incluir o MS. Como as áreas costumam cobrir vários estados (em 02/12, a maioria ia do Sul à Amazônia), ficam listados sob o mapa, com link para o aviso oficial; as áreas só aparecem no mapa a pedido. A cidade buscada mostra se está dentro de algum aviso em vigor. Quando o aviso oficial e o potencial do mapa divergem, vale o aviso oficial.

**Endereço:** https://relatodotempo.com.br (no ar desde 02/12/2026, ~17h40; DNS no Registro.br apontando para o Netlify). O endereço antigo alerta-tempo-astorga.netlify.app continua respondendo.


### 5.4 Envios barrados no aparelho (desde 05/12/2026)
Um relato pode não sair sem chegar ao servidor: localização negada, imprecisa (acima de 2 km), indisponível, fora da área, nada marcado, sem conexão. Em 05/12 houve tentativa no Safari do iPhone que não gerou envio, e o registro do servidor não mostrava nada. Desde então:
- o formulário mostra o motivo em destaque, com a instrução do aparelho (no iPhone: "Localização Precisa" em Sites do Safari, ou a permissão em aA › Ajustes do Site);
- se a pessoa toca em Enviar antes de a localização chegar, o relato sai sozinho quando ela chega;
- cada motivo é contado uma vez por visita em `/api/barrado`, com o tipo de aparelho (iPhone, Android, computador, outro) e o dia; sem posição, sem código do aparelho, sem IP. Totais em `/api/barrados?dias=7`.

Uso: medir a perda de relatos por motivo e por plataforma. Se "impreciso" no iPhone for alto, isso pesa na decisão sobre o limite de 2 km, que continua o mesmo; mudar esse limite exige aprovação, porque afeta a regra de concordância de 5 km.

### 5.5 Métricas de uso (desde 14/12/2026)
Antes de divulgar, o portal passou a medir o próprio uso, sem identificar ninguém:
- **Funil do relato** (`/api/evento`, totais em `/api/eventos?dias=N`): visita → abriu o formulário → localização ok → enviou → aceito, mais "compartilhou". Cada etapa guarda só a etapa, o tipo de aparelho, o canal de chegada e se é primeira visita ou retorno (uma data no próprio aparelho; só "nova"/"retorno" sai dele). Sem posição, sem código do aparelho, sem IP. O mesmo endpoint soma, por dia, os relatos gravados, os que passaram nas regras, os confirmados (3+ aparelhos) e os severos, recalculando as regras sobre os relatos brutos.
- **Canal de chegada:** links curtos `/ig`, `/zap`, `/radio` e `/fb` (redirecionam com a marca de origem; a página guarda o canal na visita e limpa o endereço, para quem copiar o link não herdar o canal). Sem marca, o canal sai do site de origem (busca, Facebook etc.) ou fica "direto".
- **Painel interno:** `/metricas` (fora dos buscadores), com o funil, canais, aparelhos, dias, envios barrados e a saúde do motor.
- **Saúde:** `/api/saude` responde 503 quando o motor de Astorga passa de 75 min sem rodar, quando a grade PR/MS passa de 4 h 30 ou quando o armazenamento dos relatos não responde. Serve para um monitor externo avisar por e-mail.
- **Visitas e origem geográfica:** Umami (sem cookie), ligado ao preencher o ID nas páginas.
- **Compartilhamento:** imagem de prévia (`img/capa.png`, gerada por `ferramentas/gerar_imagens.py`), cartão do X, ícones e manifesto para "Adicionar à tela inicial" (o app instalado abre com `?origem=app`, contado como canal "app"), `sitemap.xml` e `robots.txt`. O endereço antigo `alerta-tempo-astorga.netlify.app` redireciona para o domínio novo.

### 5.6 Previsão de 10 dias (desde 14/12/2026)
Bloco abaixo do mapa, para a cidade em foco: Open-Meteo (modelos combinados, consulta feita pelo navegador de quem visita, sem gastar consultas do motor), com ícone, máxima e mínima, chance de chuva (parte das simulações com chuva no dia) e chuva prevista. **Dias 1 a 5** com números; **dias 6 a 10 como tendência**: esmaecidos, chance em faixas (baixa < 30%, média 30-60%, alta ≥ 60%), sem milímetros, e trovoada mostrada como chuva, porque o acerto cai depois de 5 a 7 dias. Ao lado, a **previsão oficial do INMET** (até 5 dias) por código IBGE do município, via `/api/inmet` (enxuga a resposta do INMET de ~270 kB para data, resumo, máxima e mínima; cache de 1 h por cidade). Se o INMET estiver fora, o bloco oficial some sem erro. No computador, 10 colunas; no celular, lista com um dia por linha.

### 5.5 Retrospectiva de 7 dias (aprovada em 14/12/2026)
Tela pública que mostra, por quadrado da grade PR/MS e em blocos fixos de 6 h (0-6h, 6-12h, 12-18h, 18-24h de Brasília), o potencial previsto ao lado do que foi relatado, na mesma paleta (verde, amarelo, laranja, vermelho), sem rótulo de acerto ou erro, com o número de aparelhos visível e "sem relatos" separado de "relataram tempo tranquilo". A previsão comparada é a da última rodada gravada antes do início do bloco. O INMET aparece só como contexto. Especificação completa no projeto (`spec-retrospectiva-7-dias-v0.1`).

**Arquivo (pré-requisito, ativo desde 14/12/2026):**
- `data/arquivo/grade/AAAA-MM-DD.jsonl` (branch `dados`): uma linha por rodada da grade, com nível, WMAXSHEAR de pico e gatilho de cada nó em cada bloco fixo de Brasília que cabe na consulta (a consulta passou de 25 para 31 horas para cobrir esses blocos; mesma quantidade de chamadas).
- `data/arquivo/inmet/AAAA-MM.jsonl`: cada aviso do INMET do PR/MS uma vez, com severidade, vigência e áreas, porque o feed apaga o aviso quando ele vence.
- Relatos: já arquivados em `data/relatos/` e nos blobs; a retrospectiva recalcula as regras da seção 5.3 sobre os relatos brutos.

## 6. Limites conhecidos
- Sem observações em tempo real (estações, raios, radar quantitativo) no motor. O radar aparece só no painel.
- A rede aberta de radares do Simepar não tem API pública. O radar de banda S previsto para Jandaia do Sul (~30 km) muda o jogo se os dados forem abertos.
- O GitHub Actions pode atrasar rodadas agendadas em horários de pico.
- Grade PR/MS de um modelo só: os limiares foram calibrados no norte do Paraná; no MS (Pantanal e Chaco, ar mais quente e úmido) o mesmo WMAXSHEAR pode significar outra coisa. Tratar o MS como observação até haver relatos para comparar.
- Cidade e distritos ficam a 6–13 km entre si, menos que um bloco de modelo: a diferença urbano/rural está no **tipo de impacto**, não no dado.

## 7. Próximos passos (v0.2)
1. Revisão dos limiares com o histórico (POD/FAR).
2. Observações: estações automáticas do INMET (Maringá) como confirmação de rajada medida.
3. Raios em tempo real, se houver fonte aberta com licença compatível.
4. Variável de energia de descida (DCAPE), o melhor discriminador de downburst, assim que houver fonte aberta para o Brasil.

## Fontes
- Corfidi, S. F. (2003). Cold pools and MCS propagation: forecasting the motion of downwind-developing MCSs. *Weather and Forecasting*, 18(6), 997-1017.
- Open-Meteo: Forecast, Ensemble e Historical Forecast APIs (CC-BY 4.0).
- INMET: feed RSS `apiprevmet3.inmet.gov.br/avisos/rss` e CAP de cada aviso.
- Simepar e imprensa regional: registros dos eventos de 02/11 e 07/11/2026.
- Taszarek et al. (2020), *Severe Convective Storms across Europe and the United States, Part II* — WMAXSHEAR como composto de instabilidade e cisalhamento.
- Estudo de discriminantes CAPE × cisalhamento para tempestades severas no Brasil (NSF PAR 10510960).

## Registro de manutenção
- 01/12/2026 — Revisão mensal. Motor saudável: última rodada às 19h07 (Brasília), 48 rodadas/dia desde 23/11 (470 rodadas desde o início em 20/11; lacunas só nos dois primeiros dias, antes da segunda grade de agendamento). Falhas: INMET fora do ar por ~11 h em 28/11 (23 rodadas com timeout; voltou sozinho); Open-Meteo com 21 rodadas com falha (429/503/timeout esporádicos), das quais 7 sem nenhum modelo — tratadas pela regra de manter o último dado bom. Nenhuma mudança de API, formato ou licença. 19 testes OK. Actions atualizadas: checkout v4→v7, setup-python v5→v7, upload-artifact v4→v7. Limiares sem alteração (só 8 relatos no período, poucos para calibrar).
- 01/01/2027 — Revisão mensal. Motor saudável: última rodada às 19h07 (Brasília); 1.430 rodadas nos últimos 30 dias (~1.440 esperadas, 99,3%); uma lacuna de 4h30 em 22/12 (11h37-16h07, uma rodada no meio). Falhas em 85 rodadas: INMET 68 (timeout do RSS, concentradas em 15-27/12) e Open-Meteo 19 (9 sem nenhum modelo, tratadas pela regra de manter o último dado bom; 7 só ECMWF, 2 GFS, 1 GEM; 429 e timeouts). Nenhuma mudança de API, formato ou licença. **Correção:** na falha do RSS o piso do INMET sumia e o nível caía por meia hora (63 de 68 rodadas, inclusive 2→0 com aviso laranja vigente em 15-16/12); agora valem os avisos da última leitura boa. 29 testes OK (4 novos). Actions já na versão principal mais recente (v7). Limiares sem alteração. Dezembro (pico da janela 0-6 h por dia): 1 dia em nível 0, 13 em Atenção, 17 em Alerta, 0 em Severo; 86% das rodadas em Alerta vieram do piso do INMET (aviso laranja), não dos modelos.
