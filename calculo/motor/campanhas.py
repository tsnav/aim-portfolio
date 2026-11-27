"""Campanhas de rebate e volume: taxa por segmento, apuração, acompanhamento e prebate.

Regras:
- Taxa efetiva = taxa base da campanha × multiplicador do segmento congelado no 1º dia.
- Apuração sobre o faturado, que já vem líquido de devolução (não há base de devolução);
  não atingiu a meta, verba zero.
- Contrato de Co-Op e Display: bateu a meta do trimestre, o percentual do contrato sobre o
  faturado vira saldo de marketing e imagem, válido por 3 meses depois do fim do trimestre.
- Antifraude do Crescimento: retém quando os litros dos meses seguintes ao trimestre ficam
  mais de 10% abaixo dos mesmos meses do ano anterior.
- Métricas das campanhas de meta: custo por litro incremental (vs mesmo período do ano anterior) e deadweight.
- Prebate: ganho = adiantado × min(atingimento, 100%); saldo a devolver = adiantado − ganho.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from motor.numeros import Numero, arred, dec, razao, reais
from motor.parametros import SEGMENTO_POR_CODIGO


def taxa_efetiva(taxa_base: Numero, segmento: str) -> Decimal:
    """Ex.: base 3% → Gold 3,6%, Silver 3,0%, Copper 1,8%."""
    return dec(taxa_base) * SEGMENTO_POR_CODIGO[segmento].multiplicador_rebate


@dataclass(frozen=True)
class Apuracao:
    """Resultado da apuração de um cliente numa campanha."""

    litros_realizados: Decimal
    faturamento_base: Decimal       # faturado do período (já líquido de devolução)
    atingimento: Decimal
    atingiu: bool
    taxa: Decimal
    valor_verba: Decimal
    litros_incrementais: Decimal


def apurar(
    meta_litros: Numero,
    litros_realizados: Numero,
    faturamento: Numero,
    taxa_base: Numero,
    segmento_congelado: str,
    litros_ano_anterior: Numero = 0,
) -> Apuracao:
    """Apura um cliente sobre o faturado líquido.

    Ex. (Atacado Pampa Tintas, Gold): 151.800 L, R$ 2.550.240, base 3% →
    3,6% × 2.550.240 = R$ 91.808,64.
    """
    realizados = dec(litros_realizados)
    if realizados < 0:
        raise ValueError("litros não podem ser negativos")
    ating = razao(realizados, meta_litros)
    atingiu = realizados >= dec(meta_litros)
    taxa = taxa_efetiva(taxa_base, segmento_congelado)
    valor = reais(dec(faturamento) * taxa) if atingiu else Decimal("0.00")
    incrementais = max(Decimal(0), realizados - dec(litros_ano_anterior))
    return Apuracao(realizados, reais(dec(faturamento)), ating, atingiu, taxa, valor, incrementais)


def custo_por_litro_incremental(valor_verba: Numero, litros_incrementais: Numero) -> Decimal | None:
    """Ex.: 91.808,64 ÷ 1.800 L = R$ 51,00. None quando não há incremental."""
    inc = dec(litros_incrementais)
    if inc <= 0:
        return None
    return reais(dec(valor_verba) / inc)


def deadweight(litros_liquidos: Numero, litros_ano_anterior: Numero) -> Decimal:
    """Parcela do volume premiado que viria sem a campanha. Ex.: 150.000 ÷ 151.800 = 98,8%."""
    liq = dec(litros_liquidos)
    if liq <= 0:
        return Decimal(0)
    return min(Decimal(1), dec(litros_ano_anterior) / liq)


def queda_apos_trimestre(litros_seguintes: Numero, litros_mesmos_meses_ano_anterior: Numero) -> Decimal | None:
    """Variação dos litros dos meses seguintes ao trimestre contra os mesmos meses do ano anterior.

    Ex. (Tintas Bandeirante): 6.000 L em outubro de 2026 contra 17.000 L em outubro de 2025 → −64,7%.
    None quando não há base no ano anterior.
    """
    base = dec(litros_mesmos_meses_ano_anterior)
    if base <= 0:
        return None
    return dec(litros_seguintes) / base - 1


def antifraude_crescimento(litros_seguintes: Numero, litros_mesmos_meses_ano_anterior: Numero,
                           limite: Numero = Decimal("0.10")) -> bool:
    """Retém o Crescimento quando os meses seguintes caem mais de 10% contra o ano anterior."""
    v = queda_apos_trimestre(litros_seguintes, litros_mesmos_meses_ano_anterior)
    return v is not None and v < -dec(limite)


@dataclass(frozen=True)
class SaldoContrato:
    """Saldo de marketing e imagem de um trimestre do contrato de Co-Op e Display."""

    faturado: Decimal
    pct: Decimal
    atingiu: bool
    saldo: Decimal
    validade: date


def saldo_contrato(faturado: Numero, pct: Numero, atingiu: bool, fim_trimestre: date, meses_validade: int = 3
                   ) -> SaldoContrato:
    """Ex.: faturado de R$ 1.200.000 a 3% → R$ 36.000, válido até 3 meses depois do fim do trimestre."""
    fat = dec(faturado)
    p = dec(pct)
    saldo = reais(fat * p) if atingiu else Decimal("0.00")
    return SaldoContrato(fat, p, atingiu, saldo, fim_de_mes_depois(fim_trimestre, meses_validade))


def fim_de_mes_depois(d: date, meses: int) -> date:
    """Último dia do mês que fica `meses` meses depois do mês de d. Ex.: 30/09/2026 + 3 → 31/12/2026."""
    ano, mes = d.year + (d.month - 1 + meses) // 12, (d.month - 1 + meses) % 12 + 1
    prox = date(ano + (mes == 12), mes % 12 + 1, 1)
    return date.fromordinal(prox.toordinal() - 1)


@dataclass(frozen=True)
class Acompanhamento:
    """Situação de um cliente numa campanha ativa."""

    realizado: Decimal
    meta: Decimal
    atingimento: Decimal
    ja_na_meta: bool
    projecao_litros: Decimal
    projecao_atingimento: Decimal
    projeta_bater: bool
    faltam_litros: Decimal


def acompanhar(meta: Numero, realizado: Numero, inicio: date, fim: date, hoje: date) -> Acompanhamento:
    """Projeção linear pelo ritmo de dias corridos (inclui o dia de hoje)."""
    totais = (fim - inicio).days + 1
    decorridos = min(max((hoje - inicio).days + 1, 0), totais)
    real = dec(realizado)
    m = dec(meta)
    proj = real if decorridos in (0, totais) else real / decorridos * totais
    return Acompanhamento(
        real, m, razao(real, m), real >= m,
        arred(proj, 1), razao(proj, m), proj >= m, max(Decimal(0), m - real),
    )


def semanas_restantes(fim: date, hoje: date) -> int:
    """Semanas inteiras até o fim. Ex.: 08/11 a 31/12/2026 = 53 dias → 7 semanas."""
    return max(0, (fim - hoje).days // 7)


def ritmo_mensal(litros_no_mes: Numero, dias_decorridos: int, dias_no_mes: int) -> Decimal:
    """Ex.: 3.100 L em 8 dias, mês de 30 → 11.625 L."""
    return dec(litros_no_mes) / dias_decorridos * dias_no_mes


@dataclass(frozen=True)
class SituacaoPrebate:
    """Adiantado vs ganho de um prebate."""

    adiantado: Decimal
    atingimento: Decimal
    ganho: Decimal
    saldo_devolver: Decimal
    excedente: Decimal


def situacao_prebate(adiantado: Numero, atingimento: Numero) -> SituacaoPrebate:
    """Ex.: R$ 280 mil a 60% → ganho R$ 168 mil, devolver R$ 112 mil."""
    adi = dec(adiantado)
    at = dec(atingimento)
    ganho = reais(adi * min(at, Decimal(1)))
    excedente = reais(adi * max(Decimal(0), at - 1))
    return SituacaoPrebate(adi, at, ganho, reais(adi - ganho), excedente)


def risco_devolucao(projecao_atingimento: Numero, dias_ate_fim: int) -> bool:
    """Alerta quando a projeção não cobre o adiantado e faltam menos de 2 meses [proposta].

    A arquitetura (5.e) sugeria corte em 80%, mas o alerta da Atlântica (projeção 84%,
    devolução de R$ 67,2 mil) exige alertar qualquer devolução projetada.
    """
    return dec(projecao_atingimento) < 1 and dias_ate_fim < 61
