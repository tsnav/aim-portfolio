"""Motor de ROI das ações medidas por ROI incremental (regra mensal).

Unidade: cliente × família × mês civil, a partir da venda mensal (litros já líquidos de devolução).
A ação ocupa os meses civis que toca (a nova, 1 ou 2 meses cheios; a legada que começa no meio do
mês é medida em todos os meses que toca), sem pró-rata.

Fórmulas:
  Mês limpo      = mês m do cliente c na família f com (i) venda registrada; (ii) fora dos meses e dos 2 de
                   pull-forward de ação L1 de c em f; (iii) fora dos meses de ação L1 de c em família irmã
                   da mesma categoria (o pull-forward da irmã não contamina). O item (iii) tira do
                   baseline o mês canibalizado pela irmã, que puxaria o baseline para baixo.
  Baseline B_m   = média de (Real_k ÷ s_k) nos 3 meses limpos mais recentes dentro dos 6 anteriores × s_m
                   (sem 3 meses limpos: "sem medição"); s = índice sazonal mensal da carteira
  IB             = Σ (Real_m − B_m) nos meses da ação
  PF             = Σ max(0, B_m − Real_m) nos 2 meses seguintes (piso por mês)
  CN             = Σ por família irmã da mesma categoria de max(0, Σ (B_m − Real_m)) nos meses da ação
  Ajuste DiD     = Δ% do controle (≥ 5 clientes do mesmo segmento e canal, porte de 50% a 150%, sem
                   ação na família na janela e no PF) × Σ B_m do tratado; sem controle suficiente, zero
  IL             = IB − PF − CN − Ajuste DiD
  MI             = IL × margem de contribuição por litro
  ROI líquido    = (MI − custo) ÷ custo ; ROI ingênuo usa IB no lugar de IL.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Sequence

from motor.numeros import Numero, arred, dec, razao, reais
from motor.parametros import (CONTROLE_MINIMO, MESES_BASELINE, MESES_JANELA_PULL_FORWARD,
                              MESES_LIMPOS_BASELINE, PORTE_CONTROLE)


class SemMedicao(ValueError):
    """A família não tem 3 meses limpos nos 6 anteriores: a ação fica "sem medição"."""


# ------------------------------------------------------------------ calendário mensal
def mes_de(d: date) -> date:
    return d.replace(day=1)


def somar_meses(m: date, k: int) -> date:
    total = m.year * 12 + m.month - 1 + k
    return date(total // 12, total % 12 + 1, 1)


def meses_da_acao(inicio: date, fim: date) -> list[date]:
    """Meses civis que a ação toca (1º dia de cada mês), do mês do início ao mês do fim."""
    if fim < inicio:
        raise ValueError("fim antes do início")
    m, ultimo, saida = mes_de(inicio), mes_de(fim), []
    while m <= ultimo:
        saida.append(m)
        m = somar_meses(m, 1)
    return saida


def meses_anteriores(inicio: date) -> list[date]:
    """Os 6 meses antes do 1º mês da ação, do mais antigo para o mais recente."""
    m0 = mes_de(inicio)
    return [somar_meses(m0, -k) for k in range(MESES_BASELINE, 0, -1)]


def meses_seguintes(fim: date) -> list[date]:
    """Os 2 meses depois do último mês da ação (janela de pull-forward)."""
    return [somar_meses(mes_de(fim), k) for k in range(1, MESES_JANELA_PULL_FORWARD + 1)]


def janela_contaminada(inicio: date, fim: date) -> list[date]:
    """Meses que a ação tira do baseline da família: os da ação e os 2 da janela de pull-forward."""
    return meses_da_acao(inicio, fim) + meses_seguintes(fim)


def meses_nao_limpos(acoes_familia: Sequence[tuple[date, date]],
                     acoes_irmas: Sequence[tuple[date, date]] = ()) -> set[date]:
    """Meses que não são limpos para uma família: (ii) meses e pull-forward das ações L1 dela;
    (iii) meses das ações L1 das famílias irmãs da mesma categoria (sem o pull-forward delas)."""
    saida: set[date] = set()
    for ini, fim in acoes_familia:
        saida.update(janela_contaminada(ini, fim))
    for ini, fim in acoes_irmas:
        saida.update(meses_da_acao(ini, fim))
    return saida


def serie_limpa(vendas: dict[date, float], meses: Sequence[date], nao_limpos: set[date]) -> list[float | None]:
    """Valores dos `meses` com None no mês sem venda registrada (i) ou contaminado ((ii) e (iii))."""
    return [None if m in nao_limpos or m not in vendas else float(vendas[m]) for m in meses]


# ------------------------------------------------------------------ componentes
def baseline_mensal(
    anteriores: Sequence[float | None],
    indices_anteriores: Sequence[float],
    indices_periodo: Sequence[float],
) -> list[float]:
    """Baseline de cada mês do período a partir dos 6 meses anteriores (mais antigo primeiro).

    Mês None não é limpo (sem venda registrada, ação ou pull-forward na família, ou ação em família
    irmã: ver `meses_nao_limpos`) e não entra. O nível é a média de Real ÷ s nos 3 meses limpos mais recentes. Sem 3 limpos: SemMedicao.
    """
    if len(anteriores) != MESES_BASELINE or len(indices_anteriores) != MESES_BASELINE:
        raise ValueError(f"baseline exige os {MESES_BASELINE} meses anteriores")
    if any(s <= 0 for s in list(indices_anteriores) + list(indices_periodo)):
        raise ValueError("índice sazonal deve ser positivo")
    limpos = [(r, s) for r, s in zip(anteriores, indices_anteriores) if r is not None]
    if len(limpos) < MESES_LIMPOS_BASELINE:
        raise SemMedicao(f"sem medição: {len(limpos)} meses limpos nos {MESES_BASELINE} anteriores "
                         f"(mínimo {MESES_LIMPOS_BASELINE})")
    recentes = limpos[-MESES_LIMPOS_BASELINE:]
    nivel = sum(r / s for r, s in recentes) / MESES_LIMPOS_BASELINE
    return [nivel * s for s in indices_periodo]


def incremental_bruto(real: Sequence[float], base: Sequence[float]) -> float:
    return sum(r - b for r, b in zip(real, base))


def pull_forward(real_depois: Sequence[float], base_depois: Sequence[float]) -> float:
    """Piso por mês: mês acima do baseline não compensa mês abaixo."""
    return sum(max(0.0, b - r) for r, b in zip(real_depois, base_depois))


def canibalizacao(irmaos: Sequence[tuple[Sequence[float], Sequence[float]]]) -> float:
    """`irmaos`: lista de (real, baseline) por família irmã nos meses da ação; piso por família."""
    return sum(max(0.0, sum(b - r for r, b in zip(real, base))) for real, base in irmaos)


def ajuste_did(controle_real: Sequence[float], controle_base: Sequence[float], base_tratado: Sequence[float]) -> float:
    """Variação orgânica do controle (Δ% sobre o baseline dele) aplicada ao baseline do tratado."""
    soma_base = sum(controle_base)
    if soma_base == 0:
        return 0.0
    delta = (sum(controle_real) - soma_base) / soma_base
    return delta * sum(base_tratado)


@dataclass(frozen=True)
class Candidato:
    """Cliente candidato a controle de uma ação (todos os campos medidos na janela da ação)."""

    cliente: int
    segmento: str
    canal: str
    porte: float            # litros do cliente (todas as famílias) nos 6 meses anteriores à ação
    livre: bool             # sem ação nem janela de pull-forward na família nos meses da ação e do PF
    real: float = 0.0       # Σ litros da família nos meses da ação
    base: float = 0.0       # Σ baseline da família nos meses da ação (0 se a família não tem medição)


def pareados(segmento: str, canal: str, porte: float, candidatos: Sequence[Candidato]) -> list[Candidato]:
    """Controle: mesmo segmento e canal, porte de 50% a 150% do tratado, livre e com baseline positivo."""
    lo, hi = float(1 - PORTE_CONTROLE) * porte, float(1 + PORTE_CONTROLE) * porte
    return [c for c in candidatos if c.segmento == segmento and c.canal == canal and c.livre
            and lo <= c.porte <= hi and c.base > 0]


def ajuste_por_controle(controle: Sequence[Candidato], base_tratado: Sequence[float]) -> float:
    """Ajuste DiD com o grupo pareado; menos de 5 clientes: sem ajuste (zero)."""
    if len(controle) < CONTROLE_MINIMO:
        return 0.0
    return ajuste_did([c.real for c in controle], [c.base for c in controle], base_tratado)


@dataclass(frozen=True)
class ResultadoRoi:
    """ROI de uma ação, ingênuo e líquido."""

    ib: Decimal
    pf: Decimal
    cn: Decimal
    ajuste_did: Decimal
    il: Decimal
    mc_litro: Decimal
    custo: Decimal
    mi_ingenua: Decimal
    mi_liquida: Decimal
    roi_ingenuo: Decimal
    roi_liquido: Decimal


def calcular_roi(
    ib: Numero,
    pf: Numero,
    cn: Numero,
    mc_litro: Numero,
    custo: Numero,
    ajuste: Numero = 0,
) -> ResultadoRoi:
    """Ex. (Rede Cor Plena, jun/2026): IB 112.000, PF 56.000, CN 24.000, MC 6,25, custo 250 mil →
    ingênuo +180%, líquido −20%."""
    ib_d = arred(ib, 1)
    pf_d = arred(pf, 1)
    cn_d = arred(cn, 1)
    aj_d = arred(ajuste, 1)
    il = ib_d - pf_d - cn_d - aj_d
    mc = dec(mc_litro)
    c = dec(custo)
    if c <= 0:
        raise ValueError("custo da verba deve ser positivo")
    mi_i = reais(ib_d * mc)
    mi_l = reais(il * mc)
    return ResultadoRoi(ib_d, pf_d, cn_d, aj_d, il, mc, c, mi_i, mi_l, (mi_i - c) / c, (mi_l - c) / c)


def roi_por_series(
    alvo_anteriores: Sequence[float | None],
    alvo_durante: Sequence[float],
    alvo_depois: Sequence[float],
    idx_anteriores: Sequence[float],
    idx_durante: Sequence[float],
    idx_depois: Sequence[float],
    irmaos: Sequence[tuple[Sequence[float | None], Sequence[float]]],
    mc_litro: Numero,
    custo: Numero,
    ajuste: Numero = 0,
) -> ResultadoRoi:
    """ROI completo a partir das séries mensais.

    `alvo_anteriores` e cada irmã: os 6 meses anteriores com None nos meses que não são limpos.
    `irmaos`: lista de (6 meses anteriores, meses durante) por família irmã da mesma categoria.
    `ajuste`: ajuste DiD já calculado (ajuste_por_controle) em litros.
    """
    if len(alvo_depois) != MESES_JANELA_PULL_FORWARD or len(idx_depois) != MESES_JANELA_PULL_FORWARD:
        raise ValueError(f"pull-forward exige os {MESES_JANELA_PULL_FORWARD} meses seguintes")
    if len(alvo_durante) != len(idx_durante) or not alvo_durante:
        raise ValueError("meses da ação e índices não batem")
    base_durante = baseline_mensal(alvo_anteriores, idx_anteriores, idx_durante)
    base_depois = baseline_mensal(alvo_anteriores, idx_anteriores, idx_depois)
    ib = incremental_bruto(alvo_durante, base_durante)
    pf = pull_forward(alvo_depois, base_depois)
    pares = [(dur, baseline_mensal(ant, idx_anteriores, idx_durante)) for ant, dur in irmaos]
    cn = canibalizacao(pares)
    return calcular_roi(ib, pf, cn, mc_litro, custo, ajuste)


def roi_agregado(resultados: Sequence[ResultadoRoi]) -> tuple[Decimal, Decimal]:
    """ROI ingênuo e líquido de uma carteira de ações: Σ MI ÷ Σ custo − 1."""
    custo = sum((r.custo for r in resultados), Decimal(0))
    mi_i = sum((r.mi_ingenua for r in resultados), Decimal(0))
    mi_l = sum((r.mi_liquida for r in resultados), Decimal(0))
    return razao(mi_i - custo, custo), razao(mi_l - custo, custo)


def payback_meses(custo: Numero, mi_mensal: Numero) -> Decimal | None:
    """Meses para a margem incremental mensal pagar o custo."""
    m = dec(mi_mensal)
    if m <= 0:
        return None
    return dec(custo) / m
