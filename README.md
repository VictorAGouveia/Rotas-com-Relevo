# Rotas com Menos Ladeiras em Natal/RN

> **Projeto final da disciplina DCA3702 — Algoritmos e Estrutura de Dados II (UFRN).**
> Modelagem da malha viária real de Natal/RN com dados altimétricos SRTM para cálculo e comparação de rotas que minimizam ladeiras utilizando **Dijkstra**, **$A^*$** e **Kruskal**.

**Página interativa** → `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`
**Vídeo de apresentação (até 15 min)** → `https://youtu.be/LINK-DO-VIDEO`

![Mapa interativo com rotas comparando distância pura e aversão a ladeiras em Natal/RN](docs/img/previa.png)

## Equipe

| Nome completo | Matrícula | Participação no trabalho |
| --- | --- | --- |
| Victor de Alcantara Gouveia | 20220017835 | Desenvolvimento do Projeto |
## O problema

Deslocar-se por Natal/RN — especialmente a pé, de bicicleta ou em veículos com restrição de aclive — envolve lidar com dunas, falésias e ladeiras acentuadas (como a região de Mãe Luiza, Ladeira do Sol e Petrópolis). Aplicativos convencionais priorizam apenas a menor distância ou o menor tempo estimado, ignorando o esforço altimétrico.

Este projeto modela a malha viária real de Natal como um grafo direcionado ponderado com elevação e responde a três perguntas:

1. **Trade-off de relevo:** quanto a distância de uma rota aumenta quando penalizamos subidas acumuladas (peso linear $\alpha$) ou trechos muito íngremes (penalidade quadrática), e quanta subida e extensão em ladeiras conseguimos evitar?
2. **Eficiência de busca:** quanto trabalho (nós expandidos) o algoritmo $A^*$ com heurística Haversine economiza em relação ao Dijkstra para encontrar exatamente o mesmo caminho ótimo nos diferentes perfis de custo?
3. **Conectividade mínima com relevo:** como a Árvore Geradora Mínima (Kruskal) que conecta 14 pontos de interesse (POIs) de Natal se modifica quando o relevo entra no peso das ligações?

## O que a página permite

A página publicada em `docs/` roda inteiramente no navegador (sem backend), consumindo as rotas e árvores pré-calculadas em JSON.

| Recurso | O que o visitante faz | Conteúdo da disciplina |
| --- | --- | --- |
| Seleção de trajeto | Escolhe origem e destino entre 14 POIs (182 pares ordenados), inverte o sentido (`⇅`) ou clica direto no mapa | Modelagem em grafo direcionado |
| Perfis de custo | Sobrepõe e compara até 5 perfis (`α=0`, `α=10`, `α=25`, `α=50` e `Quadrática`), vendo distância, subida acumulada e ladeiras $\ge 6\%$ e $\ge 10\%$ | Efeito da função de custo nas arestas |
| Benchmark $A^*$ vs. Dijkstra | Consulta, para cada rota e perfil, o número de nós expandidos por $A^*$ e Dijkstra com garantia de mesmo custo ótimo | Caminhos mínimos (Dijkstra e $A^*$) e admissibilidade |
| Árvore Geradora Mínima (MST) | Alterna para a aba **MST (Kruskal)**, inspeciona as 13 ligações sobre $K_{14}$ e destaca em vermelho tracejado as arestas alteradas pelo relevo | Dijkstra/$A^*$ e Kruskal encadeados |

## Resultados

Os números abaixo foram obtidos nos notebooks do repositório (910 instâncias: 182 pares ordenados × 5 perfis de custo) e podem ser conferidos interativamente na página.

| Medida | Valor |
| --- | --- |
| Nós e arestas do grafo viário (componente fortemente conexa) | 10.766 nós e 26.439 arestas |
| Pontos de interesse (POIs) e pares avaliados | 14 POIs · 182 pares ordenados |
| Violações de admissibilidade da heurística Haversine | 0 (em todos os 5 perfis) |
| Diferença máxima de custo entre Dijkstra e $A^*$ (910 instâncias) | `0.00e+00` (otimalidade exata) |
| Redução média de nós expandidos pelo $A^*$ vs. Dijkstra | **79,25%** ($\alpha=0$), **56,03%** ($\alpha=50$) e **68,85%** (Quadrática) |
| Trade-off médio em $\alpha=50$ vs. $\alpha=0$ | **+2,60%** (+158,1 m) de distância para **-14,83%** (-13,6 m) de subida |
| Redução de ladeiras na Penalidade Quadrática vs. $\alpha=0$ | **-45,6%** em trechos $\ge 6\%$ (284 m → 155 m) e **-54,3%** em $\ge 10\%$ (121 m → 56 m) |
| MST (Kruskal sobre $K_{14}$) com relevo vs. $\alpha=0$ | **-17,9%** de subida total (453,3 m → 372,1 m) com **+1,7%** (+520 m) de extensão (Jaccard = 0,857) |

Como a distância em linha reta (Haversine) é sempre menor ou igual ao comprimento real da aresta — e os termos de penalidade altimétrica são não negativos —, a heurística permanece admissível em todos os cinco perfis. À medida que o peso do relevo cresce, a diferença relativa entre a heurística puramente geométrica e o custo real aumenta, explicando a redução gradual (mas ainda expressiva) da poda do $A^*$.

![Comparação de rotas entre distância pura e aversão a ladeiras](docs/img/rota.png)

Na Árvore Geradora Mínima sobre os 14 POIs, todos os perfis com penalidade de relevo substituem a ligação íngreme *Ladeira do Sol ↔ Escadaria de Mãe Luiza* por *Ladeira do Sol ↔ Praia de Mãe Luiza* (12 de 13 arestas em comum), evitando o aclive mais severo da malha.

![Árvore Geradora Mínima de Kruskal destacando a ligação alterada pelo relevo](docs/img/mst.png)

### Como a MST com relevo é calculada

1. Para cada perfil de custo, calculam-se os caminhos mínimos (ida e volta) entre todos os 14 POIs na malha viária real.
2. Monta-se um grafo completo não direcionado $K_{14}$ cujo peso de cada aresta $\{u, v\}$ é o custo simétrico médio entre os trajetos $u \to v$ e $v \to u$.
3. O algoritmo de Kruskal ordena as $\binom{14}{2} = 91$ ligações pelo menor custo e seleciona 13 arestas sem formar ciclos.
4. Cada ligação aceita é projetada de volta sobre as ruas reais de Natal para visualização no mapa.

## Estrutura do repositório

```text
.
├── README.md                              # Este arquivo
├── requirements.txt                       # Dependências Python dos notebooks
├── data/                                  # Documentação da origem e obtenção dos dados
│   └── README.md
├── notebooks/                             # Coleta, modelagem, experimentos e exportação JSON
│   ├── 01_coleta_grafo_e_elevacao.ipynb
│   └── 02_experimentos_rotas_e_mst.ipynb
└── docs/                                  # Página estática publicada pelo GitHub Pages
    ├── index.html
    ├── css/
    │   └── styles.css
    ├── js/
    │   └── app.js
    ├── data/                              # JSONs pré-calculados pelo Notebook 2
    │   ├── pois.json
    │   ├── routes_precomputed.json
    │   ├── mst_kruskal.json
    │   └── experiments_summary.json
    └── img/                               # Capturas de tela usadas neste README
        ├── previa.png
        ├── rota.png
        └── mst.png
```

## Como reproduzir

```bash
# 1. Instalar as dependências Python (ou abrir os notebooks diretamente no Google Colab)
pip install -r requirements.txt

# 2. Executar os notebooks em ordem:
#    - notebooks/01_extracao_dados.ipynb  (baixa malha OSMnx + elevação SRTM e monta os custos)
#    - notebooks/02_experimentos_comparativos_rotas.ipynb (roda auditoria, Dijkstra, A*, Kruskal e exporta os JSONs)
#    Copiar os 4 JSONs gerados para docs/data/

# 3. Abrir a página localmente (é necessário servidor HTTP por causa do fetch() dos JSONs)
python -m http.server 8000 --directory docs
# depois acesse http://localhost:8000
```

## Como publicar a página

1. Envie o repositório para o GitHub.
2. Abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, o ramo `main` e a pasta `/docs`.
4. Aguarde cerca de um minuto e acesse o endereço gerado pelo GitHub Pages.
5. Atualize o link da página no topo deste README.

## Dados e licenças

| Item | Origem | Licença |
| --- | --- | --- |
| Malha viária de Natal/RN | [OpenStreetMap](https://www.openstreetmap.org/copyright), via biblioteca [OSMnx](https://github.com/gboeing/osmnx) | ODbL |
| Modelo digital de elevação (SRTM 30 m) | NASA / USGS Shuttle Radar Topography Mission | Domínio Público |
| Leaflet | [Leaflet](https://leafletjs.com/), versão 1.9.4 | BSD-2-Clause |
| Mapas base (tiles) | OpenStreetMap / Esri | ODbL / Esri Terms of Use |
| Código deste repositório | Autores | MIT |

## Limitações

- **Resolução altimétrica:** os dados SRTM têm resolução espacial de ~30 m; para filtrar ruídos em segmentos viários muito curtos, as declividades foram limitadas (*clamping*) ao intervalo $[-25\%, +25\%]$.
- **Ancoragem dos POIs:** cada ponto de interesse é associado ao nó viário mais próximo no grafo, e não necessariamente à entrada exata do local.
- **Tempo de viagem:** o tempo estimado utiliza as velocidades padrão inferidas pelo OSMnx, sem considerar semáforos ou congestionamento em tempo real.
- **MST simétrica:** como a malha viária possui mãos únicas e subidas/descidas assimétricas, a MST sobre $K_{14}$ utiliza o custo médio entre ida e volta para cada par de POIs.
- **Limitação aos POIs:** As rotas analisadas e os pontos de interesse foram escolhidos previamente, para facilitar a análise e exibição, a admissão de seleção de localização pelo usuário precisa de um backend mais robusto (como, por exemplo, cálculo em tempo real das rotas entre dois pontos).

## Declaração de uso de IA

O uso de ferramentas de IA neste projeto é declarado abaixo, conforme as diretrizes da disciplina:

| Modelo | Etapa | Como foi usado | Como o resultado foi revisado |
| --- | --- | --- | --- |
| Gemini 4 Neon | Notebooks e auditoria | Solicitação da estruturação dos Notebooks com coleta de dados e experimentos (Dijkstra, $A^*$ e Kruskal), com auxílio na checagem de qualidade dos dados | Notebooks executados no Google Colab; resultados validados pela auditoria manual e correspondência com ferramenta de IA |
| Gemini 4 Neon | Página web interativa | Geração da estrutura inicial em HTML, CSS e JavaScript com Leaflet para leitura dos JSONs pré-calculados | Testado localmente com `http.server`, ajustado o provedor de tiles do mapa base e conferência visual das rotas e métricas |
| Gemini 4 Neon | Documentação (`README.md`) | Redação da estrutura inicial seguindo o modelo da disciplina | Revisado e ajustado com correções, adições, dados, links e imagens |

## Lista de conferência da entrega

- [ ] README com nome completo dos integrantes e a divisão do trabalho
- [X] Link da página web funcionando
- [ ] Link do vídeo de até 15 minutos, com todos os integrantes e a câmera aberta
- [X] Declaração de uso de IA preenchida
- [X] Instruções para reproduzir os resultados
- [ ] Submissão feita com o link deste repositório
