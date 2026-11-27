"""Utilitários numéricos do motor: Decimal com arredondamento comercial (meio para cima)."""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

Numero = Decimal | int | float | str

CENTAVO = Decimal("0.01")
DECIMO = Decimal("0.1")


def dec(valor: Numero) -> Decimal:
    """Converte para Decimal sem herdar o erro binário do float."""
    if isinstance(valor, Decimal):
        return valor
    return Decimal(str(valor))


def reais(valor: Numero) -> Decimal:
    """Arredonda para centavos."""
    return dec(valor).quantize(CENTAVO, rounding=ROUND_HALF_UP)


def arred(valor: Numero, casas: int) -> Decimal:
    """Arredonda para o número de casas decimais pedido."""
    return dec(valor).quantize(Decimal(1).scaleb(-casas), rounding=ROUND_HALF_UP)


def razao(numerador: Numero, denominador: Numero) -> Decimal:
    """Divisão segura: denominador zero devolve zero."""
    d = dec(denominador)
    if d == 0:
        return Decimal(0)
    return dec(numerador) / d
