# Dados do Projeto

Esta pasta documenta a origem e o processo de obtenção dos dados utilizados nos notebooks e na página interativa.

## Fontes de dados

1. **Malha viária de Natal/RN (OpenStreetMap)**
   - **Obtenção:** baixada automaticamente pelo Notebook `notebooks/01_coleta_grafo_e_elevacao.ipynb` usando a biblioteca `osmnx` (API Overpass).
   - **Recorte:** maior componente fortemente conexa da rede viária de Natal/RN (10.766 nós e 26.439 arestas).
   - **Licença:** ODbL (OpenStreetMap Contributors).

2. **Elevação do terreno (SRTM 30 m)**
   - **Obtenção:** integrada aos nós do grafo no Notebook `01_coleta_grafo_e_elevacao.ipynb` a partir do modelo digital de elevação SRTM (resolução ~30 m, NASA/USGS).
   - **Tratamento:** cálculo de ganho/perda de elevação por aresta e declividade limitada a $[-25\%, +25\%]$ para evitar distorções em segmentos muito curtos.
   - **Licença:** Domínio Público.

3. **Pontos de Interesse (14 POIs de Natal/RN)**
   - Definidos diretamente no Notebook 1 e ancorados ao nó mais próximo do grafo viário.

## Por que os arquivos brutos não estão versionados aqui?

Arquivos geoespaciais brutos (como rasters `.tif` do SRTM ou grafos completos `.graphml`) são grandes para versionamento direto no GitHub e podem ser regenerados integralmente executando os dois notebooks em `notebooks/`.

## Dados prontos para a página web

Os 4 arquivos JSON leves consumidos pela página interativa (exportados pelo Notebook `02_experimentos_rotas_e_mst.ipynb`) ficam armazenados em `docs/data/`:

- `pois.json`: metadados, coordenadas e altitude SRTM dos 14 POIs.
- `routes_precomputed.json`: geometria, métricas e benchmark ($A^*$ vs. Dijkstra) dos 182 pares ordenados nos 5 perfis de custo.
- `mst_kruskal.json`: 13 arestas da Árvore Geradora Mínima sobre $K_{14}$ para cada perfil de custo.
- `experiments_summary.json`: metadados do grafo e estatísticas agregadas dos experimentos.