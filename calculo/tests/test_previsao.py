"""Testes da previsão de ROI: composição do ROI a partir dos componentes, pesos do cliente,
ajuste conformal da faixa e nível de confiança. As contas à mão estão nos comentários."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from previsao.modelo import Componente, ajuste_conformal, compor_roi, confianca


def _roi(u: float, p: float, c: float) -> tuple[float, float]:
    ing, liq = compor_roi(np.array([u]), np.array([p]), np.array([c]), 10_000, 6.25, 20_000)
    return float(ing[0]), float(liq[0])


def test_cadeia_cliente_com_historico():
    # IB 5.000; PF 1.500; CN 600; IL 2.900; MI 18.125; ROI (18.125 − 20.000) ÷ 20.000 = −9,375%
    ing, liq = _roi(0.50, 0.30, 0.12)
    assert liq == pytest.approx(-0.09375)
    assert ing == pytest.approx(0.5625)       # 5.000 × 6,25 = 31.250


def test_cadeia_cliente_novo():
    # IB 4.000; PF 1.200; CN 480; IL 2.320; MI 14.500; ROI −27,5%
    assert _roi(0.40, 0.30, 0.12)[1] == pytest.approx(-0.275)


def test_valor_maior_com_mesmo_incremental_derruba_o_roi():
    _, liq1 = compor_roi(np.array([0.5]), np.array([0.3]), np.array([0.12]), 10_000, 6.25, 20_000)
    _, liq2 = compor_roi(np.array([0.5]), np.array([0.3]), np.array([0.12]), 10_000, 6.25, 40_000)
    assert (liq2[0] + 1) == pytest.approx((liq1[0] + 1) / 2)


def test_peso_do_cliente_e_variancia_do_efeito():
    comp = Componente("y_u", pd.Series(dtype=float), tau2=1.0, sigma2=4.0, efeito_cliente={}, n_cliente={})
    assert comp.peso_cliente(4) == pytest.approx(0.5)          # w = 4 ÷ (4 + 4)
    assert comp.peso_cliente(0) == 0
    assert comp.variancia_efeito(0) == pytest.approx(1.0)      # cliente novo: τ²
    assert comp.variancia_efeito(4) == pytest.approx(0.5)      # 1 ÷ (4/4 + 1/1)


def test_ajuste_conformal_alarga_ate_cobrir():
    y = np.arange(10, dtype=float)
    q = ajuste_conformal(np.full(10, 2.0), np.full(10, 6.0), y, 0.80)
    cobertos = ((y >= 2 - q) & (y <= 6 + q)).mean()
    assert cobertos >= 0.80
    assert q == pytest.approx(3.0)


def test_confianca():
    assert confianca(2, 0.2, False) == "baixa"
    assert confianca(10, 0.2, True) == "baixa"
    assert confianca(10, 0.5, False) == "alta"
    assert confianca(10, 0.7, False) == "media"
    assert confianca(5, 0.3, False) == "media"
