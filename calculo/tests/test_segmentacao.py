"""Testes da segmentação por MM3 com histerese (contas feitas à mão nos comentários)."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from motor.parametros import SEGMENTO_POR_CODIGO
from motor.segmentacao import (
    distancia_para_subir,
    fechar_mes,
    historico_segmentos,
    litros_para_subir_no_mes,
    mm3,
    perto_de_subir,
    segmento_por_mm3,
)

SILVER = SEGMENTO_POR_CODIGO["SILVER"]
GOLD = SEGMENTO_POR_CODIGO["GOLD"]


def test_mm3_casa_das_cores():
    # (8.200 + 8.100 + 9.800) / 3 = 26.100 / 3 = 8.700
    assert mm3([8200, 8100, 9800]) == Decimal(8700)


@pytest.mark.parametrize("valor, esperado", [
    (0, "COPPER"), (1000, "COPPER"), (1000.1, "BRONZE"), (4000, "BRONZE"), (4001, "SILVER"),
    (8700, "SILVER"), (10000, "SILVER"), (10001, "GOLD"), (30000, "GOLD"), (30001, "PLATINUM"),
])
def test_faixas_da_regua(valor, esperado):
    assert segmento_por_mm3(valor).codigo == esperado


def test_litros_para_virar_gold_12101():
    # 8.100 + 9.800 + X > 30.000 -> X > 12.100 -> X >= 12.101
    assert litros_para_subir_no_mes(8100, 9800, GOLD) == 12101
    # conferência: com 12.101 a MM3 é 10.000,33 (Gold); com 12.100 é 10.000 (Silver)
    assert segmento_por_mm3(mm3([8100, 9800, 12101])).codigo == "GOLD"
    assert segmento_por_mm3(mm3([8100, 9800, 12100])).codigo == "SILVER"


def test_distancia_ao_gold_13_por_cento():
    # (10.001 - 8.700) / 10.001 = 1.301 / 10.001 = 0,1301
    d = distancia_para_subir(8700, SILVER)
    assert round(d, 4) == Decimal("0.1301")
    assert perto_de_subir(8700, SILVER)
    assert not perto_de_subir(8000, SILVER)   # (10.001 - 8.000) / 10.001 = 20%


def test_platinum_nao_tem_proximo():
    assert distancia_para_subir(50000, SEGMENTO_POR_CODIGO["PLATINUM"]) is None


def test_sobe_no_fechamento_que_passa_o_piso():
    ant = fechar_mes(date(2026, 10, 1), 8700, None)
    novo = fechar_mes(date(2026, 11, 1), 10000.4, ant)
    assert (novo.segmento, novo.status) == ("GOLD", "Subiu")


def test_pode_pular_niveis_na_subida():
    ant = fechar_mes(date(2026, 1, 1), 900, None)
    assert fechar_mes(date(2026, 2, 1), 12000, ant).segmento == "GOLD"


def test_trava_de_adimplencia_impede_subida():
    ant = fechar_mes(date(2026, 1, 1), 8700, None)
    novo = fechar_mes(date(2026, 2, 1), 12000, ant, travado_adimplencia=True)
    assert (novo.segmento, novo.status) == ("SILVER", "Travado por adimplência")


def test_histerese_silver_correcao_2():
    # Silver: limite 4.000; rebaixamento só abaixo de 90% = 3.600.
    ant = fechar_mes(date(2026, 1, 1), 5000, None)
    # 3.700 está abaixo do piso mas dentro da histerese: continua Silver, estável
    m1 = fechar_mes(date(2026, 2, 1), 3700, ant)
    assert (m1.segmento, m1.status, m1.meses_em_risco) == ("SILVER", "Estável", 0)
    # 3.500 < 3.600: em risco por 2 fechamentos, rebaixa no 3º, um nível só
    r1 = fechar_mes(date(2026, 3, 1), 3500, m1)
    r2 = fechar_mes(date(2026, 4, 1), 3500, r1)
    r3 = fechar_mes(date(2026, 5, 1), 500, r2)
    assert (r1.status, r1.meses_em_risco) == ("Em risco", 1)
    assert (r2.status, r2.meses_em_risco) == ("Em risco", 2)
    assert (r3.segmento, r3.status) == ("BRONZE", "Rebaixou")   # MM3 500 seria Copper, mas cai 1 nível


def test_recuperacao_zera_contador_de_risco():
    ant = fechar_mes(date(2026, 1, 1), 5000, None)
    r1 = fechar_mes(date(2026, 2, 1), 3500, ant)
    ok = fechar_mes(date(2026, 3, 1), 3900, r1)
    r2 = fechar_mes(date(2026, 4, 1), 3500, ok)
    assert ok.meses_em_risco == 0 and r2.meses_em_risco == 1 and r2.segmento == "SILVER"


def test_historico_usa_os_3_meses_anteriores_ao_mes_de_vigencia():
    serie = [(date(2026, m, 1), v) for m, v in [(7, 7000), (8, 8200), (9, 8100), (10, 9800), (11, 3100)]]
    fech = historico_segmentos(serie)
    # out/26 vigente: MM3(jul, ago, set) = (7.000 + 8.200 + 8.100) / 3 = 7.766,7
    # nov/26 vigente: MM3(ago, set, out) = 8.700
    assert [(f.mes, f.mm3) for f in fech] == [
        (date(2026, 10, 1), Decimal("7766.7")), (date(2026, 11, 1), Decimal("8700.0"))]
    assert {f.segmento for f in fech} == {"SILVER"}
