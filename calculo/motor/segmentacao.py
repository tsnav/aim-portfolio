"""Segmentação da política comercial: MM3 em litros líquidos de devolução, com histerese.

Regras [proposta]:
- Nível pela MM3 dos 3 meses fechados anteriores ao mês de vigência.
- Sobe no fechamento em que a MM3 passa o limite do nível (pode pular níveis).
- Rebaixa só se a MM3 ficar abaixo de 90% do limite do nível atual por 3 fechamentos
  seguidos (1 trimestre, status "Em risco"), um nível por vez.
- Título vencido há mais de 30 dias trava a subida.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from motor.numeros import Numero, arred, dec, razao
from motor.parametros import (
    DISTANCIA_PERTO_DE_SUBIR,
    HISTERESE_REBAIXAMENTO,
    MESES_PARA_REBAIXAR,
    SEGMENTO_POR_CODIGO,
    SEGMENTO_POR_ORDEM,
    SEGMENTOS,
    Segmento,
)


def mm3(volumes: list[Numero]) -> Decimal:
    """Média móvel de 3 meses (exige exatamente 3 volumes)."""
    if len(volumes) != 3:
        raise ValueError("MM3 exige exatamente 3 meses")
    return sum((dec(v) for v in volumes), Decimal(0)) / 3


def segmento_por_mm3(valor_mm3: Numero) -> Segmento:
    """Nível mais alto cujo limite a MM3 ultrapassa (Silver: MM3 > 4.000)."""
    v = dec(valor_mm3)
    escolhido = SEGMENTOS[0]
    for seg in SEGMENTOS:
        if v > seg.mm3_acima_de:
            escolhido = seg
    return escolhido


def proximo_segmento(seg: Segmento) -> Segmento | None:
    """Nível imediatamente acima (None para Platinum)."""
    return SEGMENTO_POR_ORDEM.get(seg.ordem + 1)


def litros_para_subir_no_mes(m2: Numero, m3: Numero, alvo: Segmento) -> int:
    """Litros inteiros mínimos no próximo mês para a nova MM3 passar o limite do alvo.

    Ex.: Gold (MM3 > 10.000) com 8.100 e 9.800 nos 2 últimos meses:
    8.100 + 9.800 + X > 30.000 → X ≥ 12.101.
    """
    falta = 3 * dec(alvo.mm3_acima_de) - dec(m2) - dec(m3)
    return max(0, math.floor(falta) + 1)


def distancia_para_subir(valor_mm3: Numero, atual: Segmento) -> Decimal | None:
    """Distância relativa ao primeiro litro inteiro do próximo nível.

    Ex.: Silver com MM3 8.700 → (10.001 − 8.700) ÷ 10.001 = 13%.
    """
    prox = proximo_segmento(atual)
    if prox is None:
        return None
    piso = dec(prox.mm3_acima_de + 1)
    return max(Decimal(0), razao(piso - dec(valor_mm3), piso))


def perto_de_subir(valor_mm3: Numero, atual: Segmento) -> bool:
    """Cliente a menos de 15% de subir de nível."""
    d = distancia_para_subir(valor_mm3, atual)
    return d is not None and d < DISTANCIA_PERTO_DE_SUBIR


@dataclass(frozen=True)
class Fechamento:
    """Resultado do fechamento mensal de segmento de um cliente."""

    mes: date
    mm3: Decimal
    segmento: str
    status: str            # Estável, Em risco, Subiu, Rebaixou, Travado por adimplência
    meses_em_risco: int


def limite_rebaixamento(seg: Segmento) -> Decimal:
    """MM3 abaixo deste valor conta como mês em risco (90% do limite do nível)."""
    return dec(seg.mm3_acima_de) * (1 - HISTERESE_REBAIXAMENTO)


def fechar_mes(
    mes: date,
    valor_mm3: Numero,
    anterior: Fechamento | None,
    travado_adimplencia: bool = False,
) -> Fechamento:
    """Aplica a régua com histerese a um fechamento mensal."""
    v = arred(valor_mm3, 1)
    pela_mm3 = segmento_por_mm3(v)
    if anterior is None:
        return Fechamento(mes, v, pela_mm3.codigo, "Estável", 0)

    atual = SEGMENTO_POR_CODIGO[anterior.segmento]
    if pela_mm3.ordem > atual.ordem:
        if travado_adimplencia:
            return Fechamento(mes, v, atual.codigo, "Travado por adimplência", 0)
        return Fechamento(mes, v, pela_mm3.codigo, "Subiu", 0)

    if atual.ordem > 1 and v < limite_rebaixamento(atual):
        meses = anterior.meses_em_risco + 1
        if meses >= MESES_PARA_REBAIXAR:
            novo = SEGMENTO_POR_ORDEM[atual.ordem - 1]
            return Fechamento(mes, v, novo.codigo, "Rebaixou", 0)
        return Fechamento(mes, v, atual.codigo, "Em risco", meses)

    return Fechamento(mes, v, atual.codigo, "Estável", 0)


def historico_segmentos(
    volumes_mensais: list[tuple[date, Numero]],
    travas: set[date] | None = None,
) -> list[Fechamento]:
    """Fechamentos a partir do 4º mês da série (MM3 dos 3 meses anteriores).

    `volumes_mensais` em ordem cronológica, litros líquidos de devolução.
    `travas` contém os meses de vigência em que o cliente estava inadimplente > 30 dias.
    """
    travas = travas or set()
    resultado: list[Fechamento] = []
    anterior: Fechamento | None = None
    for i in range(3, len(volumes_mensais)):
        mes_vigencia = volumes_mensais[i][0]
        valor = mm3([v for _, v in volumes_mensais[i - 3:i]])
        anterior = fechar_mes(mes_vigencia, valor, anterior, mes_vigencia in travas)
        resultado.append(anterior)
    return resultado


def proximo_fechamento(
    volumes_mensais: list[tuple[date, Numero]],
    mes_vigencia: date,
    anterior: Fechamento | None,
    travado: bool = False,
) -> Fechamento:
    """Fechamento do mês de vigência usando os 3 últimos meses da série."""
    valor = mm3([v for _, v in volumes_mensais[-3:]])
    return fechar_mes(mes_vigencia, valor, anterior, travado)
