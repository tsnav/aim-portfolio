"""Modelo de previsão: efeitos mistos por componente, simulação do ROI e faixa calibrada.

Para cada componente (y_u uplift em log, y_p fração de pull-forward, y_c fração de canibalização):
    y = Xβ + b_cliente + ε,  b_cliente ~ N(0, τ²),  ε ~ N(0, σ²)    (statsmodels MixedLM)
X tem tipo, segmento no início, canal, trimestre (categorias com nível de referência), log da
intensidade, meses civis de duração e log da recência. O efeito do cliente previsto é o BLUP, que é o
encolhimento empírico-Bayes: peso do histórico do cliente w = n ÷ (n + σ²/τ²). Cliente sem histórico
fica com efeito zero e a variância τ² entra na simulação (faixa mais larga).

Faixa calibrada por grau de confiança (conformal por grupo).
Simulação: reamostra vetores inteiros de resíduos (u, p, c) da mesma ação de treino, para manter a
correlação entre componentes, soma a incerteza do efeito do cliente e monta o ROI com a mesma
fórmula do realizado. A faixa P10 a P90 é depois alargada ou estreitada pelo ajuste conformal q.
"""
from __future__ import annotations

import logging
import warnings
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
import statsmodels.api as sm

log = logging.getLogger(__name__)

COMPONENTES = ("y_u", "y_p", "y_c")
NIVEIS = ("alta", "media", "baixa")
CATEGORICAS = ("tipo", "segmento", "canal", "trimestre")
CONTINUAS = ("log_intensidade", "meses", "recencia")
N_SIMULACOES = 2000
SEMENTE = 20261108
MINIMO_GRUPO_CONFORMAL = 30  # previsões mínimas para um grupo ter q próprio [proposta]
OTIMIZADORES = ("bfgs", "powell", "nm")
MINIMO_POR_NIVEL = 8        # nível de categoria com menos ações no treino não ganha coeficiente [proposta]


@dataclass(frozen=True)
class Componente:
    """Ajuste de um componente: coeficientes fixos, variâncias e efeito de cada cliente."""

    nome: str
    beta: pd.Series
    tau2: float
    sigma2: float
    efeito_cliente: dict[int, float]
    n_cliente: dict[int, int]

    def peso_cliente(self, n: int) -> float:
        """w = n ÷ (n + σ²/τ²): quanto o histórico do próprio cliente pesa na previsão."""
        if self.tau2 <= 0:
            return 0.0
        return n / (n + self.sigma2 / self.tau2)

    def variancia_efeito(self, n: int) -> float:
        """Variância condicional do efeito do cliente: 1 ÷ (n/σ² + 1/τ²); τ² sem histórico."""
        if self.tau2 <= 0:
            return 0.0
        return 1.0 / (n / self.sigma2 + 1.0 / self.tau2)


@dataclass(frozen=True)
class Modelo:
    """Modelo ajustado: níveis das categorias, componentes, resíduos conjuntos e ajuste conformal."""

    niveis: dict[str, list[str]]
    componentes: dict[str, Componente]
    residuos: np.ndarray            # n × 3 (u, p, c) da mesma ação
    q_por_nivel: dict[str, float] = field(default_factory=lambda: {n: 0.0 for n in NIVEIS})
    lo_intensidade: float = -np.inf  # faixa de log da intensidade vista no treino (P2 a P98)
    hi_intensidade: float = np.inf
    n_treino: int = 0


# ------------------------------------------------------------------ desenho
def niveis_de(df: pd.DataFrame) -> dict[str, list[str]]:
    """Níveis de cada categoria, o mais frequente primeiro (vira a referência)."""
    return {c: list(df[c].value_counts().index.astype(str)) for c in CATEGORICAS}


def desenho(df: pd.DataFrame, niveis: dict[str, list[str]]) -> pd.DataFrame:
    """Matriz X: constante, indicadoras (nível não visto no treino cai na referência) e contínuas."""
    colunas: dict[str, np.ndarray] = {"const": np.ones(len(df))}
    for c in CATEGORICAS:
        valores = df[c].astype(str).to_numpy()
        for nivel in niveis[c][1:]:
            colunas[f"{c}={nivel}"] = (valores == nivel).astype(float)
    for c in CONTINUAS:
        colunas[c] = df[c].astype(float).to_numpy()
    return pd.DataFrame(colunas, index=df.index)


# ------------------------------------------------------------------ ajuste
def ajustar(treino: pd.DataFrame) -> Modelo:
    """Ajusta os três componentes sobre as ações de treino."""
    niveis = niveis_de(treino)
    comps = {nome: _ajustar_componente(treino, nome, niveis) for nome in COMPONENTES}
    completos = treino.dropna(subset=list(COMPONENTES))
    residuos = np.column_stack([_residuo(completos, comps[n], niveis) for n in COMPONENTES])
    lo, hi = np.percentile(treino["log_intensidade"], [2, 98])
    return Modelo(niveis, comps, residuos, lo_intensidade=float(lo), hi_intensidade=float(hi), n_treino=len(treino))


def _ajustar_componente(treino: pd.DataFrame, nome: str, niveis: dict[str, list[str]]) -> Componente:
    dados = treino.dropna(subset=[nome])
    x = desenho(dados, niveis)
    raras = [c for c in x.columns if "=" in c and x[c].sum() < MINIMO_POR_NIVEL]
    x = _sem_colinearidade(x.drop(columns=raras))   # nível raro cai na referência
    ajuste = _ajustar_mixedlm(dados[nome].to_numpy(), x, dados["cliente_id"].to_numpy())
    efeitos = {int(g): float(v.iloc[0]) for g, v in ajuste.random_effects.items()}
    n = dados.groupby("cliente_id").size().astype(int).to_dict()
    beta = pd.Series(ajuste.fe_params, index=x.columns)
    return Componente(nome, beta, float(ajuste.cov_re.iloc[0, 0]), float(ajuste.scale), efeitos,
                      {int(k): v for k, v in n.items()})


def _ajustar_mixedlm(y: np.ndarray, x: pd.DataFrame, grupos: np.ndarray):
    """REML com otimizadores alternativos: o primeiro que terminar sem erro numérico vale."""
    ultimo: Exception | None = None
    for metodo in OTIMIZADORES:
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")      # a qualidade do ajuste é conferida pelo backtest
                return sm.MixedLM(y, x, groups=grupos).fit(reml=True, method=metodo)
        except (np.linalg.LinAlgError, ValueError) as erro:
            log.warning("MixedLM falhou com %s: %s", metodo, erro)
            ultimo = erro
    raise RuntimeError("MixedLM não convergiu com nenhum otimizador") from ultimo


def _sem_colinearidade(x: pd.DataFrame) -> pd.DataFrame:
    """Mantém só colunas que acrescentam posto (indicadora vazia ou redundante no recorte sai)."""
    mantidas: list[str] = []
    for col in x.columns:
        teste = x[mantidas + [col]].to_numpy()
        if np.linalg.matrix_rank(teste) == len(mantidas) + 1:
            mantidas.append(col)
    return x[mantidas]


def _fixo(df: pd.DataFrame, comp: Componente, niveis: dict[str, list[str]]) -> np.ndarray:
    x = desenho(df, niveis).reindex(columns=comp.beta.index, fill_value=0.0)
    return x.to_numpy() @ comp.beta.to_numpy()


def _residuo(df: pd.DataFrame, comp: Componente, niveis: dict[str, list[str]]) -> np.ndarray:
    efeito = df["cliente_id"].map(comp.efeito_cliente).fillna(0.0).to_numpy()
    return df[comp.nome].to_numpy() - _fixo(df, comp, niveis) - efeito


# ------------------------------------------------------------------ previsão
def compor_roi(u: np.ndarray, p: np.ndarray, c: np.ndarray, baseline: float, mc: float,
               valor: float) -> tuple[np.ndarray, np.ndarray]:
    """Mesma cadeia do realizado: IB = u × B; PF = p × IB; CN = c × IB; IL = IB − PF − CN;
    MI = IL × margem; ROI = (MI − valor) ÷ valor. Devolve (ROI ingênuo, ROI líquido)."""
    ib = u * baseline
    il = ib - np.clip(p, 0, 1) * ib - np.clip(c, 0, 1) * ib
    return (ib * mc - valor) / valor, (il * mc - valor) / valor


def sorteios(modelo: Modelo, n_sim: int = N_SIMULACOES,
             rng: np.random.Generator | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Tabela de simulação: resíduos conjuntos reamostrados (n × 3) e normais padrão (n × 3).
    É a mesma tabela que vai para o banco, para o SQL reproduzir a conta do Python."""
    rng = rng or np.random.default_rng(SEMENTE)
    idx = rng.integers(0, len(modelo.residuos), n_sim)
    return modelo.residuos[idx], rng.standard_normal((n_sim, len(COMPONENTES)))


def simular(modelo: Modelo, linha: pd.DataFrame, baseline: float, mc: float, valor: float,
            n_sim: int = N_SIMULACOES, rng: np.random.Generator | None = None,
            tabela: tuple[np.ndarray, np.ndarray] | None = None) -> dict[str, float]:
    """Distribuição do ROI de uma ação (linha com as variáveis explicativas e cliente_id)."""
    residuos, normais = tabela if tabela is not None else sorteios(modelo, n_sim, rng)
    cliente = int(linha["cliente_id"].iloc[0])
    sims = []
    for k, nome in enumerate(COMPONENTES):
        comp = modelo.componentes[nome]
        n = comp.n_cliente.get(cliente, 0)
        centro = float(_fixo(linha, comp, modelo.niveis)[0]) + comp.efeito_cliente.get(cliente, 0.0)
        sims.append(centro + np.sqrt(comp.variancia_efeito(n)) * normais[:, k] + residuos[:, k])
    u = np.maximum(np.expm1(sims[0]), 0.0)     # incremental bruto nunca negativo no cenário
    ing, liq = compor_roi(u, sims[1], sims[2], baseline, mc, valor)
    n_cli = modelo.componentes["y_u"].n_cliente.get(cliente, 0)
    p10, p50, p90 = np.percentile(liq, [10, 50, 90], method="inverted_cdf")
    li = float(linha["log_intensidade"].iloc[0])
    extrapola = not (modelo.lo_intensidade <= li <= modelo.hi_intensidade)
    nivel = confianca(n_cli, float(p90 - p10), extrapola)
    q = modelo.q_por_nivel.get(nivel, 0.0)
    return {
        "p10": float(p10 - q), "p50": float(p50), "p90": float(p90 + q),
        "p10_bruto": float(p10), "p90_bruto": float(p90), "confianca": nivel, "extrapola": extrapola,
        "ingenuo_p50": float(_mediana(ing)), "prob_negativo": float(np.mean(liq < 0)),
        "n_cliente": n_cli, "peso_cliente": modelo.componentes["y_u"].peso_cliente(n_cli),
        "uplift_p50": float(_mediana(u)), "pf_p50": float(_mediana(np.clip(sims[1], 0, 1))),
        "cn_p50": float(_mediana(np.clip(sims[2], 0, 1))),
    }


def _mediana(x: np.ndarray) -> float:
    """Mediana pela inversa da distribuição empírica (igual ao percentile_disc do Postgres)."""
    return float(np.percentile(x, 50, method="inverted_cdf"))


def confianca(n_cliente: int, largura: float, extrapola: bool) -> str:
    """Alta: 8+ ações do cliente e faixa bruta < 60 pontos; baixa: < 3 ações ou intensidade fora da
    faixa vista no treino. A largura é a bruta (antes do ajuste conformal, que depende do nível)."""
    if n_cliente < 3 or extrapola:
        return "baixa"
    if n_cliente >= 8 and largura < 0.60:
        return "alta"
    return "media"


def ajuste_por_nivel(prev: pd.DataFrame, alvo: float = 0.80) -> dict[str, float]:
    """Conformal por grupo (Mondrian): um q por grau de confiança, a partir de previsões passadas com
    p10_bruto, p90_bruto, real e confianca. Grupo sem dados fica com o q de todas as previsões."""
    geral = ajuste_conformal(prev["p10_bruto"].to_numpy(), prev["p90_bruto"].to_numpy(), prev["real"].to_numpy(), alvo)         if len(prev) else 0.0
    saida = {}
    for nivel in NIVEIS:
        g = prev[prev["confianca"] == nivel] if len(prev) else prev
        saida[nivel] = ajuste_conformal(g["p10_bruto"].to_numpy(), g["p90_bruto"].to_numpy(), g["real"].to_numpy(), alvo)             if len(g) >= MINIMO_GRUPO_CONFORMAL else geral
    return saida


def ajuste_conformal(p10: np.ndarray, p90: np.ndarray, y: np.ndarray, alvo: float = 0.80) -> float:
    """q do conformal dividido (CQR): escore max(P10 − y, y − P90), quantil ⌈(n+1)·alvo⌉/n."""
    escores = np.maximum(p10 - y, y - p90)
    n = len(escores)
    if n == 0:
        return 0.0
    nivel = min(1.0, np.ceil((n + 1) * alvo) / n)
    return float(np.quantile(escores, nivel, method="higher"))
