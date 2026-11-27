# AIM · Allowance & Incentive Management

Portal de gestão de verbas comerciais para a **Veltra**, uma indústria de tintas fictícia que vende para revendas. Ele mostra quanto da verba volta de verdade, onde o dinheiro vaza e quem decide antes de ele sair.

Projeto de portfólio de [Thales Navarro](https://thalesnavarro.com), com desenho do produto, regras comerciais e modelagem de ROI. **Os dados são 100% sintéticos:** a Veltra, os clientes, os vendedores e as marcas são inventados.

- **Demonstração:** site estático com tour guiado de cerca de 7 minutos.
- **Estudo de caso:** [`public/estudo-de-caso/index.html`](public/estudo-de-caso/index.html), publicado em `/estudo-de-caso/`.

![Boas-vindas do AIM](docs/imagens/boas-vindas.png)

## A ideia em um número
De janeiro a outubro de 2026, a Veltra investiu R$ 48,2 mi em verbas (9,3% da receita bruta).

- **ROI ingênuo, +88%:** é o que costuma ir para a apresentação.
- **ROI líquido, +3%:** é o que sobra depois de descontar a compra antecipada (o cliente estoca e compra menos depois) e a canibalização (a venda sai de outro produto do mesmo cliente).

![ROI ingênuo contra ROI líquido](docs/imagens/roi-ingenuo-contra-liquido.png)

## O que o portal faz
- **ROI líquido por ação:**
  - o volume normal vem de meses limpos e sazonalizados;
  - desconta a antecipação e a canibalização;
  - usa grupo de controle pareado quando há clientes suficientes.
- **Cada tipo de verba com a sua medida:** ROI para promoções, custo por litro novo para rebates de meta, recuperação para compensações e valor de dados para a compra de sell-out.
- **Previsão antes da aprovação:**
  - modelo de efeitos mistos por componente, com 2.000 simulações;
  - mostra a faixa de 80% e a chance de prejuízo.
- **Controles:**
  - alçadas por valor;
  - comprovante conferido (foto repetida ou tirada longe da loja);
  - devolução de adiantamentos (prebates);
  - auditoria por score.
- **Quatro lentes do mesmo dado:** Diretoria, Finanças, Vendedor e o Parceiro no celular. Quem está fora da empresa não vê margem nem os sinais de auditoria.

![Cartão final do tour](docs/imagens/cartao-final.png)

## Como rodar
Requer Node 20 ou mais novo.

```bash
npm install
npm run build      # checa os tipos e gera o site estático em dist/
npm run preview    # serve em http://127.0.0.1:5183
```

O site não precisa de banco: ele lê respostas gravadas em `public/dados/` (mais detalhes abaixo). Esses cerca de 7 mil arquivos não fazem parte do repositório e vão só no site publicado. Sem eles, o build funciona, mas as telas avisam que o dado não foi gravado.

Para publicar num subcaminho, como `/aim/`, use `npm run build -- --base=/aim/`.

### Motor de cálculo e previsão (Python)
```bash
cd calculo
pip install -r requirements.txt
python -m pytest -q    # 88 testes, sem banco
```

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `src/` | Portal em React, TypeScript e Vite: telas, componentes, glossário e o tour guiado (`src/tour/`) |
| `src/lib/cliente.estatico.ts` | Cliente de dados do site estático, que devolve as respostas gravadas |
| `public/dados/` | Respostas gravadas de cada consulta, por persona, e os estados das decisões do tour (fora do repositório) |
| `public/estudo-de-caso/` | Página do estudo de caso |
| `calculo/` | Motor em Python (ROI, segmentação, campanhas, carteira, alçadas) e o modelo de previsão, com testes |
| `testes/` | Roteiros Playwright: rotas e links dos 4 perfis, o tour com os números e a camada de boas-vindas |
| `ferramentas/` | Robô de gravação dos dados, troca de nomes e varredura de termos proibidos |

## Como os dados estáticos foram feitos
A versão completa roda sobre um Supabase local (Postgres):

- as regras de cálculo ficam em views e funções SQL;
- a separação por papel é garantida por Row Level Security.

Para esta demonstração, um robô (`ferramentas/gravar.mjs`) entrou no portal ligado ao banco como cada uma das 4 personas e gravou a resposta exata de cada consulta que as telas fazem. A chave de cada resposta é a cadeia de chamadas (`from`, `select`, `eq`, `order`, `rpc` e argumentos).

Para as decisões do tour, o robô seguiu três passos:

1. gravou a decisão no banco;
2. percorreu as telas afetadas;
3. voltou o banco ao estado inicial.

Com isso, os números do site são os do banco, com a mesma visão por papel, sem reimplementar consultas no navegador.

O robô e o modo ao vivo dependem do banco e de arquivos que não fazem parte deste repositório. Aqui fica o código, como referência de como os dados foram produzidos.

## Stack
- **Portal:**
  - React 18, TypeScript e Vite;
  - Tailwind e Radix UI;
  - TanStack Query e TanStack Table;
  - ECharts e Recharts.
- **Banco, só na versão completa:** Supabase (Postgres, RLS e RPC).
- **Motor e dados:** Python (numpy, pandas, statsmodels), com a base sintética gerada com semente fixa.
- **Testes:** Playwright e pytest.

## Limites
- Os números e as regras de negócio foram desenhados para a demonstração.
- No site estático, só as decisões do tour são simuladas; as demais ações avisam que não alteram os dados.
- A versão completa tem módulos que ficaram de fora daqui: política comercial, máquinas tintométricas, planos conjuntos com clientes e calendário.

## Licença
Todos os direitos reservados. O código está público para leitura, como portfólio; veja [LICENSE](LICENSE).
