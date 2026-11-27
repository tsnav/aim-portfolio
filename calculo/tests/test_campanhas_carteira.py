"""Testes de campanhas (apuração, L2, acompanhamento, prebate, contrato), carteira e aprovação."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from motor.aprovacao import cadeia_acao, cadeia_aprovacao, prazo_etapa, situacao_campanha
from motor.campanhas import (
    acompanhar,
    antifraude_crescimento,
    apurar,
    custo_por_litro_incremental,
    deadweight,
    queda_apos_trimestre,
    risco_devolucao,
    saldo_contrato,
    ritmo_mensal,
    semanas_restantes,
    situacao_prebate,
    taxa_efetiva,
)
from motor.carteira import Movimento, Saldo, SaldoInsuficiente, aplicar, compensar, saldo_de, vence_em

HOJE = date(2026, 11, 8)


@pytest.mark.parametrize("seg, taxa", [
    ("COPPER", "0.018"), ("BRONZE", "0.024"), ("SILVER", "0.030"), ("GOLD", "0.036"), ("PLATINUM", "0.042"),
])
def test_taxa_por_segmento_base_3(seg, taxa):
    assert taxa_efetiva(Decimal("0.03"), seg) == Decimal(taxa)


def test_deadweight_atacado_pampa():
    # 151.800 x 16,80 = 2.550.240; 3% x 1,2 = 3,6% -> 91.808,64
    a = apurar(150000, 151800, Decimal("2550240"), Decimal("0.03"), "GOLD", litros_ano_anterior=150000)
    assert a.atingiu and a.valor_verba == Decimal("91808.64")
    assert a.litros_incrementais == Decimal(1800)
    # 91.808,64 / 1.800 = 51,0048 -> R$ 51,00; 150.000 / 151.800 = 98,81%
    assert custo_por_litro_incremental(a.valor_verba, a.litros_incrementais) == Decimal("51.00")
    assert round(deadweight(a.litros_realizados, 150000), 3) == Decimal("0.988")


def test_corrida_fim_de_trimestre_bandeirante_vira_queda_no_mes_seguinte():
    # Sem base de devolução. Apura sobre o faturado líquido: 80.000 x 16,80 = 1.344.000 x 3,6% = 48.384
    pago = apurar(60000, 80000, Decimal("1344000"), Decimal("0.03"), "GOLD")
    assert pago.atingiu and pago.valor_verba == Decimal("48384.00")
    # outubro de 2026 com 6.000 L contra 17.000 L em outubro de 2025: −64,7%, retém o Crescimento
    assert round(queda_apos_trimestre(6000, 17000), 3) == Decimal("-0.647")
    assert antifraude_crescimento(6000, 17000)
    assert not antifraude_crescimento(15400, 17000)          # −9,4%: dentro da tolerância de 10%
    assert queda_apos_trimestre(100, 0) is None and not antifraude_crescimento(100, 0)


def test_contrato_coop_display_3_por_cento_com_validade():
    # bateu a meta do trimestre: 3% de R$ 1.200.000 = R$ 36.000, válido até 3 meses depois do fim do trimestre
    s = saldo_contrato(Decimal("1200000"), Decimal("0.03"), True, date(2026, 9, 30))
    assert s.saldo == Decimal("36000.00") and s.validade == date(2026, 12, 31)
    assert saldo_contrato(1200000, Decimal("0.03"), False, date(2026, 9, 30)).saldo == 0
    assert saldo_contrato(1000, Decimal("0.03"), True, date(2025, 12, 31)).validade == date(2026, 3, 31)
    assert saldo_contrato(1000, Decimal("0.03"), True, date(2026, 3, 31)).validade == date(2026, 6, 30)


def test_nao_atingiu_verba_zero_e_custo_sem_incremental():
    a = apurar(10000, 9999, 160000, Decimal("0.03"), "GOLD", litros_ano_anterior=12000)
    assert not a.atingiu and a.valor_verba == 0 and a.litros_incrementais == 0
    assert custo_por_litro_incremental(1000, 0) is None


def test_realizado_negativo_e_rejeitado():
    with pytest.raises(ValueError):
        apurar(1000, -1, 0, Decimal("0.03"), "SILVER")


def test_custo_por_litro_quando_cai_vs_ano_anterior():
    # bateu a meta (105.000 >= 100.000) mas caiu vs 110.000: verba 1.764.000 x 3,6% = 63.504, sem litro novo
    a = apurar(100000, 105000, 1764000, Decimal("0.03"), "GOLD", litros_ano_anterior=110000)
    assert a.valor_verba == Decimal("63504.00") and a.litros_incrementais == 0
    assert custo_por_litro_incremental(a.valor_verba, a.litros_incrementais) is None
    assert deadweight(a.litros_realizados, 110000) == 1


def test_acompanhamento_fora_do_periodo():
    antes = acompanhar(100, 0, date(2026, 12, 1), date(2026, 12, 31), HOJE)
    depois = acompanhar(100, 80, date(2026, 7, 1), date(2026, 9, 30), HOJE)
    assert antes.projecao_litros == 0 and depois.projecao_litros == 80


def test_campanha_q4_casa_das_cores():
    # Silver congelado em 01/10: 3,0%; meta 7.500, realizado 5.100 = 68%; faltam 2.400
    ac = acompanhar(7500, 5100, date(2026, 10, 1), date(2026, 12, 31), HOJE)
    assert round(ac.atingimento, 2) == Decimal("0.68") and ac.faltam_litros == Decimal(2400)
    assert not ac.ja_na_meta
    # projeção: 5.100 / 39 dias x 92 dias = 12.030,8 L -> projeta bater
    assert ac.projecao_litros == Decimal("12030.8") and ac.projeta_bater
    # rebate estimado: 7.500 x 16,83 x 3% = 3.786,75
    assert (Decimal(7500) * Decimal("16.83") * taxa_efetiva(Decimal("0.03"), "SILVER")) == Decimal("3786.75")


def test_semanas_restantes_e_ritmo():
    assert semanas_restantes(date(2026, 12, 31), HOJE) == 7          # 53 dias
    assert ritmo_mensal(3100, 8, 30) == Decimal("11625")              # 3.100 / 8 x 30
    # faltam acima do ritmo: 12.101 - 11.625 = 476
    assert 12101 - ritmo_mensal(3100, 8, 30) == 476


def test_prebate_litoral_norte_e_atlantica():
    ln = situacao_prebate(280000, Decimal("0.60"))
    assert (ln.ganho, ln.saldo_devolver) == (Decimal("168000.00"), Decimal("112000.00"))
    at = situacao_prebate(420000, Decimal("0.84"))
    assert (at.ganho, at.saldo_devolver) == (Decimal("352800.00"), Decimal("67200.00"))
    assert risco_devolucao(Decimal("0.84"), 53)
    assert not risco_devolucao(Decimal("1.02"), 53)
    sobra = situacao_prebate(100000, Decimal("1.10"))
    assert sobra.saldo_devolver == 0 and sobra.excedente == Decimal("10000.00")


def test_ledger_da_carteira():
    movs = [
        Movimento(date(2026, 10, 5), "credito", Decimal("10000")),
        Movimento(date(2026, 10, 6), "reserva", Decimal("6000")),
        Movimento(date(2026, 10, 20), "nc_emitida", Decimal("4000")),
        Movimento(date(2026, 10, 21), "estorno_reserva", Decimal("2000")),
        Movimento(date(2026, 10, 31), "expiracao", Decimal("1000")),
    ]
    s = saldo_de(movs)
    # disponível: 10.000 - 6.000 + 2.000 - 1.000 = 5.000; comprometido: 6.000 - 4.000 - 2.000 = 0
    assert (s.disponivel, s.comprometido, s.nc_emitida, s.expirado) == (5000, 0, 4000, 1000)
    assert s.em_aberto == 5000
    assert saldo_de(movs, ate=date(2026, 10, 10)).comprometido == 6000


def test_ledger_bloqueia_saldo_negativo_e_e_imutavel():
    s0 = aplicar(Saldo(), "credito", 100)
    with pytest.raises(SaldoInsuficiente):
        aplicar(s0, "reserva", 101)
    with pytest.raises(SaldoInsuficiente):
        aplicar(s0, "nc_emitida", 1)
    with pytest.raises(ValueError):
        aplicar(s0, "pagamento", 1)          # o tipo não existe no ledger
    aplicar(s0, "reserva", 50)
    assert s0.disponivel == 100     # original intacto


def test_ajuste_maior_que_disponivel_vira_a_compensar():
    # verba de 10.000 com 8.000 em NC emitida; correção gera ajuste de 5.000: consome os 2.000 disponíveis
    s = aplicar(aplicar(aplicar(Saldo(), "credito", 10000), "reserva", 8000), "nc_emitida", 8000)
    s = aplicar(s, "ajuste", 5000)
    assert (s.disponivel, s.ajustado, s.a_compensar) == (0, 2000, 3000)
    # a próxima verba (4.000) abate os 3.000 a compensar e fica com 1.000
    nova = aplicar(Saldo(), "credito", 4000)
    divida, nova, abatido = compensar(s, nova)
    assert (abatido, divida.a_compensar, nova.disponivel, nova.ajustado) == (3000, 0, 1000, 3000)


def test_vencimento_30_dias():
    assert vence_em(date(2026, 12, 8), HOJE, 30)
    assert not vence_em(date(2026, 12, 9), HOJE, 30)
    assert not vence_em(date(2026, 11, 7), HOJE, 30)


@pytest.mark.parametrize("tipo, valor, cadeia", [
    # alçada geral: > 20 mil Gerente Sênior; > 100 mil Controller e Diretoria (nesta ordem)
    ("COOP", 180000, ["trade", "gerente", "gerente_senior", "controller", "diretoria"]),
    ("COOP", 15000, ["trade", "gerente"]),
    ("COOP", 20000.01, ["trade", "gerente", "gerente_senior"]),
    ("PREBATE", 350000, ["gerente_senior", "controller", "diretoria"]),
    ("PREBATE", 15000, ["controller", "diretoria"]),        # o tipo já pede os dois
    ("NSO", 85000, ["gerente", "gerente_senior", "diretoria"]),
    ("REBATE", 20000, ["automatica"]),
    ("REBATE", 20000.01, ["gerente_senior"]),
    ("REBATE", 150000, ["gerente_senior", "controller", "diretoria"]),
    ("VOLUME_GROWTH", 20000, ["gerente"]),                   # Gerente aprova sempre
    ("VOLUME_GROWTH", 50000, ["gerente", "gerente_senior"]),
    ("VOLUME_GROWTH", 150000, ["gerente", "gerente_senior", "controller", "diretoria"]),
    ("PRICE_PROTECTION", 46000, ["pricing", "gerente_senior", "controller"]),
    ("OTIF", 120000, ["supply", "gerente_senior", "controller", "diretoria"]),
])
def test_cadeia_de_aprovacao(tipo, valor, cadeia):
    assert cadeia_aprovacao(tipo, valor) == cadeia


def test_sla_da_diretoria_e_4_dias():
    assert prazo_etapa(date(2026, 11, 6), "diretoria") == date(2026, 11, 10)
    assert prazo_etapa(date(2026, 11, 6), "controller") == date(2026, 11, 8)


@pytest.mark.parametrize("tipo, valor, origem, cadeia", [
    # caminho A: a apuração cria a ação liberada (a aprovação foi a da campanha)
    ("REBATE", 150000, "campanha", []),
    ("VOLUME_GROWTH", 50000, "campanha", []),
    # caminho B: Co-Op e Display dentro do saldo do contrato, sem aprovação de pagamento
    ("COOP", 32000, "campanha", []),
    ("DISPLAY", 6000, "campanha", []),
    # exceção: Co-Op acima do saldo do contrato (verba de orçamento) segue a cadeia (Vértice, AC-02095)
    ("COOP", 180000, "orcamento", ["trade", "gerente", "gerente_senior", "controller", "diretoria"]),
    # caminho C: aprovação por ação com as alçadas
    ("NSO", 85000, "orcamento", ["gerente", "gerente_senior", "diretoria"]),
    ("LISTING", 120000, "jbp", ["gerente", "gerente_senior", "controller", "diretoria"]),
])
def test_cadeia_por_caminho(tipo, valor, origem, cadeia):
    assert cadeia_acao(tipo, valor, origem) == cadeia


def test_aprovacao_da_campanha_em_paralelo():
    todos = {"trade": "aprovado", "rgm_pricing": "aprovado", "controller": "aprovado", "diretoria": "aprovado"}
    assert situacao_campanha(todos) == "publicada"
    assert situacao_campanha(todos | {"diretoria": "pendente"}) == "em_aprovacao"
    assert situacao_campanha(todos | {"controller": "reprovado", "diretoria": "pendente"}) == "reprovada"
    assert situacao_campanha({}) == "em_aprovacao"
