"""Testes do motor de ROI: baseline limpo, antecipação, canibalização, controle e ROI ingênuo contra líquido."""
from __future__ import annotations

from decimal import Decimal

import pytest

from motor.roi import (
    Candidato,
    SemMedicao,
    ajuste_did,
    ajuste_por_controle,
    baseline_mensal,
    calcular_roi,
    janela_contaminada,
    meses_da_acao,
    meses_anteriores,
    meses_nao_limpos,
    pareados,
    payback_meses,
    roi_agregado,
    roi_por_series,
    serie_limpa,
)
from datetime import date


def test_roi_mega_cor_ingenuo_180_liquido_menos_20():
    r = calcular_roi(112000, 56000, 24000, Decimal("6.25"), 250000)
    # IL = 112.000 - 56.000 - 24.000 = 32.000
    assert r.il == Decimal(32000)
    # ingênuo: 112.000 x 6,25 = 700.000 -> (700 - 250) / 250 = +180%
    # líquido: 32.000 x 6,25 = 200.000 -> (200 - 250) / 250 = -20%
    assert (r.mi_ingenua, r.mi_liquida) == (Decimal("700000.00"), Decimal("200000.00"))
    assert (r.roi_ingenuo, r.roi_liquido) == (Decimal("1.8"), Decimal("-0.2"))


def test_roi_previsto_vertice():
    # 180 mil, MC 6,00: IB 58.800 -> 352.800 (+96%); IL 42.600 -> 255.600 (+42%)
    r = calcular_roi(58800, 10000, 6200, Decimal("6.00"), 180000)
    assert (r.roi_ingenuo, r.roi_liquido) == (Decimal("0.96"), Decimal("0.42"))


# ------------------------------------------------------------------ ROI mensal
def _mega_cor(controle: list[Candidato] | None = None):
    # Índices: mar 0,97; abr 0,95; mai 0,96; jun 0,92; jul 0,97; ago 1,02 (dez a fev não entram).
    # Nível: 76.630 ÷ 0,97 = 79.000; 73.150 ÷ 0,95 = 77.000; 74.880 ÷ 0,96 = 78.000 -> média 78.000.
    # B_jun = 78.000 × 0,92 = 71.760; real 183.760 -> IB 112.000.
    # B_jul = 75.660, real 35.660 -> 40.000; B_ago = 79.560, real 63.560 -> 16.000; PF 56.000.
    # Irmãs: Cobertta (nível 20.000, B_jun 18.400, real 2.400 -> 16.000) e Velatto (nível 10.000,
    # B_jun 9.200, real 1.200 -> 8.000); CN 24.000. IL 32.000.
    idx = [1.20, 0.90, 0.86, 0.97, 0.95, 0.96]       # dez a mai
    ant = [None, None, None, 76630.0, 73150.0, 74880.0]
    cob = ([None, None, None, 19400.0, 19000.0, 19200.0], [2400.0])
    vel = ([None, None, None, 9700.0, 9500.0, 9600.0], [1200.0])
    aj = ajuste_por_controle(controle, [71760.0]) if controle else 0
    return roi_por_series(ant, [183760.0], [35660.0, 63560.0], idx, [0.92], [0.97, 1.02], [cob, vel],
                          Decimal("6.25"), 250000, aj)


def test_mega_cor_mensal_ingenuo_180_liquido_menos_20():
    r = _mega_cor()
    assert (r.ib, r.pf, r.cn, r.il) == (Decimal(112000), Decimal(56000), Decimal(24000), Decimal(32000))
    # ingênuo (112.000 × 6,25 − 250.000) ÷ 250.000 = +180%; líquido (32.000 × 6,25 − 250.000) ÷ 250.000 = −20%
    assert (r.roi_ingenuo, r.roi_liquido) == (Decimal("1.8"), Decimal("-0.2"))


def test_mega_cor_com_controle_mais_2_pct():
    # 5 clientes pareados cresceram 2% sobre o baseline: ajuste 0,02 × 71.760 = 1.435,2 L;
    # IL 32.000 − 1.435,2 = 30.564,8; MI 191.030; ROI (191.030 − 250.000) ÷ 250.000 = −23,588%
    controle = [Candidato(k, "PLATINUM", "Retail", 1.0, True, 10200.0, 10000.0) for k in range(5)]
    r = _mega_cor(controle)
    assert r.ajuste_did == Decimal("1435.2") and r.il == Decimal("30564.8")
    assert r.mi_liquida == Decimal("191030.00")
    assert round(r.roi_liquido, 3) == Decimal("-0.236")


def test_controle_com_4_clientes_nao_ajusta():
    controle = [Candidato(k, "PLATINUM", "Retail", 1.0, True, 10200.0, 10000.0) for k in range(4)]
    assert ajuste_por_controle(controle, [71760.0]) == 0.0


def test_pareamento_segmento_canal_porte_e_janela_livre():
    cands = [
        Candidato(1, "GOLD", "Retail", 10000.0, True, 1, 1),       # entra
        Candidato(2, "GOLD", "Retail", 15000.0, True, 1, 1),       # 150%: entra
        Candidato(3, "GOLD", "Retail", 15001.0, True, 1, 1),       # acima de 150%: sai
        Candidato(4, "GOLD", "Retail", 4999.0, True, 1, 1),        # abaixo de 50%: sai
        Candidato(5, "SILVER", "Retail", 10000.0, True, 1, 1),     # outro segmento
        Candidato(6, "GOLD", "Home Center", 10000.0, True, 1, 1),  # outro canal
        Candidato(7, "GOLD", "Retail", 10000.0, False, 1, 1),      # ação na família na janela ou no PF
        Candidato(8, "GOLD", "Retail", 10000.0, True, 1, 0),       # família sem medição
    ]
    assert [c.cliente for c in pareados("GOLD", "Retail", 10000.0, cands)] == [1, 2]


def test_indice_constante_vira_media_simples():
    # s = 1 em todos os meses: nível = média dos 3 limpos mais recentes (100, 110, 120) = 110
    b = baseline_mensal([500.0, 400.0, 300.0, 100.0, 110.0, 120.0], [1.0] * 6, [1.0, 1.0])
    assert b == pytest.approx([110.0, 110.0])


def test_mes_contaminado_sai_e_entra_o_anterior():
    # mai contaminado (ação ou PF): os 3 limpos mais recentes são fev, mar e abr: (90 + 100 + 110) ÷ 3 = 100
    b = baseline_mensal([500.0, 400.0, 90.0, 100.0, 110.0, None], [1.0] * 6, [1.2])
    assert b == pytest.approx([120.0])


# ------------------------------------------------------------------ mês limpo
ACAO_JUL = (date(2026, 7, 1), date(2026, 7, 31))   # t = jul/2026; t−1 = jun ... t−6 = jan


def test_mes_da_irma_sai_do_baseline_conta_a_mao():
    """Teste 1 (s = 1). Família A: jan 1.000, fev 1.000, mar 1.000, abr 1.000, mai 820 (irmã com ação em
    mai, t−2), jun 1.000. Antes: (1.000 + 820 + 1.000) ÷ 3 = 940; IB 1.200 − 940 = 260; MI 260 × 8 = 2.080;
    ROI (2.080 − 1.000) ÷ 1.000 = +108%. Agora mai sai: (1.000 + 1.000 + 1.000) ÷ 3 = 1.000; IB 200;
    MI 1.600; ROI (1.600 − 1.000) ÷ 1.000 = +60%."""
    ant = meses_anteriores(ACAO_JUL[0])
    vendas = dict(zip(ant, [1000.0, 1000.0, 1000.0, 1000.0, 820.0, 1000.0]))
    antes = baseline_mensal(serie_limpa(vendas, ant, meses_nao_limpos([])), [1.0] * 6, [1.0])
    assert antes == pytest.approx([940.0])
    r_antes = calcular_roi(1200 - antes[0], 0, 0, 8, 1000)
    assert (r_antes.ib, round(r_antes.roi_ingenuo, 2)) == (Decimal("260.0"), Decimal("1.08"))
    nao_limpos = meses_nao_limpos([], [(date(2026, 5, 1), date(2026, 5, 31))])
    assert nao_limpos == {date(2026, 5, 1)}                     # sem o pull-forward da irmã
    agora = baseline_mensal(serie_limpa(vendas, ant, nao_limpos), [1.0] * 6, [1.0])
    assert agora == pytest.approx([1000.0])
    r = calcular_roi(1200 - agora[0], 0, 0, 8, 1000)
    assert (r.ib, r.mi_ingenua, r.roi_ingenuo) == (Decimal("200.0"), Decimal("1600.00"), Decimal("0.6"))


def test_acao_propria_e_irma_deixam_sem_medicao():
    """Teste 2. Ação em A em jan (t−6), com pull-forward em fev e mar (t−5, t−4); irmã com ação em abr e
    mai (t−3, t−2). Antes (só ação própria contava): abr, mai e jun limpos. Agora só jun: sem medição."""
    ant = meses_anteriores(ACAO_JUL[0])
    vendas = dict(zip(ant, [1000.0] * 6))
    propria = [(date(2026, 1, 1), date(2026, 1, 31))]
    irma = [(date(2026, 4, 1), date(2026, 5, 31))]
    antes = serie_limpa(vendas, ant, meses_nao_limpos(propria))
    assert [v is not None for v in antes] == [False, False, False, True, True, True]
    assert baseline_mensal(antes, [1.0] * 6, [1.0]) == pytest.approx([1000.0])
    agora = serie_limpa(vendas, ant, meses_nao_limpos(propria, irma))
    assert [v is not None for v in agora] == [False, False, False, False, False, True]
    with pytest.raises(SemMedicao):
        baseline_mensal(agora, [1.0] * 6, [1.0])


def test_mes_sem_venda_nao_e_limpo():
    ant = meses_anteriores(ACAO_JUL[0])
    vendas = {m: 100.0 for m in ant[2:]}                          # jan e fev sem venda registrada
    assert serie_limpa(vendas, ant, set())[:2] == [None, None]


def test_menos_de_3_meses_limpos_e_sem_medicao():
    with pytest.raises(SemMedicao):
        baseline_mensal([None, None, None, None, 100.0, 110.0], [1.0] * 6, [1.0])
    with pytest.raises(ValueError):
        baseline_mensal([100.0] * 5, [1.0] * 5, [1.0])            # a janela tem 6 meses
    with pytest.raises(ValueError):
        baseline_mensal([100.0] * 6, [1.0] * 5 + [0.0], [1.0])    # índice não positivo


def test_pull_forward_tem_piso_por_mes():
    # B = 100.000 em jul e ago: jul −10.000 e ago +10.000 -> PF 10.000 (o mês acima não compensa)
    ant = [None, None, None, 100000.0, 100000.0, 100000.0]
    r = roi_por_series(ant, [150000.0], [90000.0, 110000.0], [1.0] * 6, [1.0], [1.0, 1.0], [], 1, 10)
    assert (r.ib, r.pf) == (Decimal(50000), Decimal(10000))
    with pytest.raises(ValueError):   # janela diferente de 2 meses
        roi_por_series(ant, [150000.0], [90000.0], [1.0] * 6, [1.0], [1.0], [], 1, 10)


def test_real_igual_ao_baseline_da_menos_100():
    # IB 0, PF 0, CN 0: MI 0; ROI (0 − 50.000) ÷ 50.000 = −100%
    ant = [None, None, None, 20000.0, 20000.0, 20000.0]
    r = roi_por_series(ant, [20000.0, 20000.0], [20000.0, 20000.0], [1.0] * 6, [1.0, 1.0], [1.0, 1.0], [],
                       5, 50000)
    assert r.ib == 0 and (r.roi_ingenuo, r.roi_liquido) == (Decimal(-1), Decimal(-1))


def test_caso_menos_225():
    # B 100.000; real 110.000 -> IB 10.000; PF 20.000 (2 × 10.000); irmã cai 15.000 -> CN 15.000
    # IL 10.000 − 20.000 − 15.000 = −25.000; MI −125.000 (MC 5); ROI (−125.000 − 100.000) ÷ 100.000 = −225%
    ant = [None, None, None, 100000.0, 100000.0, 100000.0]
    irma = ([None, None, None, 30000.0, 30000.0, 30000.0], [15000.0])
    r = roi_por_series(ant, [110000.0], [90000.0, 90000.0], [1.0] * 6, [1.0], [1.0, 1.0], [irma], 5, 100000)
    assert (r.ib, r.pf, r.cn, r.il) == (Decimal(10000), Decimal(20000), Decimal(15000), Decimal(-25000))
    assert r.roi_liquido == Decimal("-2.25")


def test_meses_da_acao_e_janela():
    from datetime import date as d
    # ação legada de 16/11 a 13/12 é medida nos 2 meses que toca; a janela tira também jan e fev do baseline
    assert meses_da_acao(d(2026, 11, 16), d(2026, 12, 13)) == [d(2026, 11, 1), d(2026, 12, 1)]
    assert janela_contaminada(d(2026, 6, 1), d(2026, 6, 30)) == [d(2026, 6, 1), d(2026, 7, 1), d(2026, 8, 1)]
    assert janela_contaminada(d(2026, 11, 16), d(2026, 12, 13))[-1] == d(2027, 2, 1)


def test_roi_agregado_pondera_por_custo_e_ib_negativo():
    # A: custo 10.000, 4.000 x 5 = 20.000 -> +100%; B: custo 990.000, 99.000 x 5 = 495.000 -> -50%
    # média simples dos ROIs seria +25%; agregado = 515.000 / 1.000.000 - 1 = -48,5%
    a = calcular_roi(4000, 0, 0, 5, 10000)
    b = calcular_roi(99000, 0, 0, 5, 990000)
    assert roi_agregado([a, b])[1] == Decimal("-0.485")
    # IB -1.000: MI -5.000; ROI (-5.000 - 10.000) / 10.000 = -150%
    assert calcular_roi(-1000, 0, 0, 5, 10000).roi_ingenuo == Decimal("-1.5")


def test_did_controle_em_queda_aumenta_il():
    # controle caiu 5%: ajuste -0,05 x 40.000 = -2.000; IL = 12.000; ROI (60.000 - 20.000) / 20.000 = +200%
    r = calcular_roi(10000, 0, 0, 5, 20000, ajuste=ajuste_did([95.0], [100.0], [40000.0]))
    assert r.il == Decimal(12000) and r.roi_liquido == Decimal(2)


def test_ajuste_did():
    # controle cresceu 5% sobre o baseline; tratado com baseline 40.000 -> 2.000 L orgânicos
    assert ajuste_did([105.0], [100.0], [40000.0]) == pytest.approx(2000.0)
    assert ajuste_did([1.0], [0.0], [10.0]) == 0.0
    r = calcular_roi(10000, 0, 0, 5, 20000, ajuste=2000)
    assert r.il == Decimal(8000) and r.roi_liquido == Decimal(1)


def test_roi_agregado_e_payback():
    a = calcular_roi(112000, 56000, 24000, Decimal("6.25"), 250000)
    b = calcular_roi(40000, 0, 0, Decimal("5"), 100000)
    ing, liq = roi_agregado([a, b])
    # ingênuo: (700.000 + 200.000) / 350.000 - 1 = 157,1%; líquido: (200.000 + 200.000) / 350.000 - 1 = 14,3%
    assert round(ing, 3) == Decimal("1.571") and round(liq, 3) == Decimal("0.143")
    assert round(payback_meses(85000, 9500), 1) == Decimal("8.9")   # NSO Tons do Sul: cerca de 9 meses
    assert payback_meses(1, 0) is None
    with pytest.raises(ValueError):
        calcular_roi(1, 0, 0, 1, 0)

