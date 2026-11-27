# AIM · Allowance & Incentive Management

A trade spend management portal for **Veltra**, a fictional paint manufacturer that sells through retailers. It shows how much of the trade spend actually comes back, where the money leaks, and who decides before it goes out.

Portfolio project by [Thales Navarro](https://thalesnavarro.com), covering product design, commercial rules and ROI modeling. **All data is 100% synthetic:** Veltra, its customers, sales reps and brands are made up.

- **Live demo:** [aim.thalesnavarro.com](https://aim.thalesnavarro.com), a static site with a guided tour of about 7 minutes. English by default; Portuguese via the EN | PT switch or `?lang=pt`.
- **Case study:** [`/case-study/`](public/case-study/index.html) (English) and [`/estudo-de-caso/`](public/estudo-de-caso/index.html) (Portuguese).

![AIM welcome](docs/imagens/boas-vindas.png)

## The idea in one number
From January to October 2026, Veltra spent R$ 48.2M on trade spend (9.3% of gross revenue).

- **Naive ROI, +88%:** what usually makes it into the slide deck.
- **Net ROI, +3%:** what is left after removing pull-forward (the customer stocks up and buys less later) and cannibalization (the sale comes from another product of the same customer).

![Naive ROI versus net ROI](docs/imagens/roi-ingenuo-contra-liquido.png)

## What the portal does
- **Net ROI per action:**
  - the baseline comes from clean, seasonally adjusted months;
  - it removes pull-forward and cannibalization;
  - it uses a matched control group when there are enough customers.
- **Each allowance type measured its own way:** ROI for promotions, cost per incremental liter for volume rebates, recovery for compensation claims, and data value for sell-out data purchases.
- **Forecast before approval:**
  - a mixed-effects model per component, with 2,000 simulations;
  - it shows the 80% range and the chance of loss.
- **Controls:**
  - approval thresholds by amount;
  - verified proof of execution (duplicate photos, or photos taken far from the store);
  - recovery of advance payments (prebates);
  - audit scoring.
- **Four lenses on the same data:** Leadership, Finance, Sales rep and the Partner on mobile. People outside the company never see margins or audit signals.

![Final tour card](docs/imagens/cartao-final.png)

## How to run
Requires Node 20 or later.

```bash
npm install
npm run build      # type-checks and builds the static site into dist/
npm run preview    # serves it at http://127.0.0.1:5183
```

The site needs no database: it reads recorded responses from `public/dados/` (see below). Those roughly 7,000 files are not part of the repository; they ship only with the published site. Without them the build still works, but screens report that the data was not recorded.

To publish under a sub-path such as `/aim/`, run `npm run build -- --base=/aim/`.

### Calculation engine and forecast (Python)
```bash
cd calculo
pip install -r requirements.txt
python -m pytest -q    # 88 tests, no database needed
```

## Structure
| Folder | Contents |
|---|---|
| `src/` | React, TypeScript and Vite portal: screens, components, glossary and the guided tour (`src/tour/`) |
| `src/lib/idioma.ts` | Language selection; `tr(pt, en)` keeps both languages side by side in the code |
| `src/lib/cliente.estatico.ts` | Static-site data client that serves the recorded responses |
| `public/dados/` | Recorded response of each query, per persona, plus the states of the tour decisions (not in the repository) |
| `public/case-study/`, `public/estudo-de-caso/` | Case study in English and Portuguese |
| `calculo/` | Python engine (ROI, tiering, campaigns, allowance wallet, approval thresholds) and the forecast model, with tests |
| `testes/` | Playwright scripts: routes and links for the 4 profiles, the tour with its numbers, and the welcome layer, in both languages |
| `ferramentas/` | Data recording robot, renaming tool, forbidden-term scan and glossary alignment |

## How the static data was produced
The full version runs on a local Supabase (Postgres):

- calculation rules live in SQL views and functions;
- role separation is enforced by Row Level Security.

For this demo, a robot (`ferramentas/gravar.mjs`) signed in to the database-backed portal as each of the 4 personas and recorded the exact response of every query the screens make. Each response is keyed by its call chain (`from`, `select`, `eq`, `order`, `rpc` and arguments).

For the tour decisions, the robot followed three steps:

1. recorded the decision in the database;
2. went through the affected screens;
3. reset the database to its initial state.

As a result, the site shows the database's numbers with the same per-role view, without re-implementing queries in the browser. The data was recorded in Portuguese; in English, the sentences inside the data are translated on read (`src/lib/dadosEn.ts`), and no number changes.

The robot and the live mode depend on the database and on files that are not in this repository. The code is here as a reference for how the data was produced.

## Stack
- **Portal:**
  - React 18, TypeScript and Vite;
  - Tailwind and Radix UI;
  - TanStack Query and TanStack Table;
  - ECharts and Recharts.
- **Database, full version only:** Supabase (Postgres, RLS and RPC).
- **Engine and data:** Python (numpy, pandas, statsmodels), with the synthetic base generated from a fixed seed.
- **Tests:** Playwright and pytest.

## Limits
- The numbers and business rules were designed for the demo.
- On the static site, only the tour decisions are simulated; other actions say they do not change the data.
- The full version has modules left out here: commercial policy, tinting machines, joint business plans and calendar.

## License
All rights reserved. The code is public for reading, as a portfolio; see [LICENSE](LICENSE).

---

## Em português
O AIM é um portal de gestão de verbas comerciais para a Veltra, uma indústria de tintas fictícia. Ele mostra quanto da verba volta de verdade (ROI ingênuo de +88% contra ROI líquido de +3%), onde o dinheiro vaza e quem decide antes de ele sair. A demonstração está em [aim.thalesnavarro.com/?lang=pt](https://aim.thalesnavarro.com/?lang=pt), e o estudo de caso em português, em `/estudo-de-caso/`. Todos os dados são sintéticos. Projeto de portfólio de Thales Navarro; todos os direitos reservados.
