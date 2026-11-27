"""Carteira de verbas como ledger: saldo por envelope a partir dos movimentos.

Movimentos (valor sempre positivo, o tipo dá o sentido):
- credito: entra no disponível (apuração publicada ou orçamento);
- reserva: disponível → comprometido (no envio da ação);
- estorno_reserva: comprometido → disponível (reprovada, cancelada, evidência vencida);
- nc_emitida: comprometido → NC emitida (a saída do portal é a nota de crédito);
- expiracao: disponível → expirado (reverte a provisão);
- ajuste: reduz o disponível (correção após a publicação); o que passar do disponível vira
  saldo "a compensar" do cliente;
- compensacao: abate na próxima verba creditada o saldo a compensar de outra verba.
Passivo em aberto = disponível + comprometido.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import Decimal

from motor.numeros import Numero, dec


class SaldoInsuficiente(ValueError):
    """Movimento que deixaria o disponível ou o comprometido negativo."""


@dataclass(frozen=True)
class Saldo:
    """Situação de um envelope de verba."""

    credito: Decimal = Decimal(0)
    disponivel: Decimal = Decimal(0)
    comprometido: Decimal = Decimal(0)
    nc_emitida: Decimal = Decimal(0)
    expirado: Decimal = Decimal(0)
    ajustado: Decimal = Decimal(0)
    a_compensar: Decimal = Decimal(0)

    @property
    def em_aberto(self) -> Decimal:
        return self.disponivel + self.comprometido


@dataclass(frozen=True)
class Movimento:
    data: date
    tipo: str
    valor: Decimal


def aplicar(saldo: Saldo, tipo: str, valor: Numero) -> Saldo:
    """Devolve um novo saldo com o movimento aplicado (não altera o original)."""
    v = dec(valor)
    if v <= 0:
        raise ValueError("valor do movimento deve ser positivo")
    if tipo == "credito":
        return replace(saldo, credito=saldo.credito + v, disponivel=saldo.disponivel + v)
    if tipo == "ajuste":
        consome = min(v, saldo.disponivel)
        return replace(saldo, disponivel=saldo.disponivel - consome, ajustado=saldo.ajustado + consome,
                       a_compensar=saldo.a_compensar + (v - consome))
    if tipo == "compensacao":
        if v > saldo.disponivel:
            raise SaldoInsuficiente(f"compensação de {v} maior que o disponível {saldo.disponivel}")
        return replace(saldo, disponivel=saldo.disponivel - v, ajustado=saldo.ajustado + v)
    if tipo in ("reserva", "expiracao"):
        if v > saldo.disponivel:
            raise SaldoInsuficiente(f"{tipo} de {v} maior que o disponível {saldo.disponivel}")
        novo = replace(saldo, disponivel=saldo.disponivel - v)
        if tipo == "reserva":
            return replace(novo, comprometido=saldo.comprometido + v)
        return replace(novo, expirado=saldo.expirado + v)
    if tipo in ("estorno_reserva", "nc_emitida"):
        if v > saldo.comprometido:
            raise SaldoInsuficiente(f"{tipo} de {v} maior que o comprometido {saldo.comprometido}")
        novo = replace(saldo, comprometido=saldo.comprometido - v)
        if tipo == "nc_emitida":
            return replace(novo, nc_emitida=saldo.nc_emitida + v)
        return replace(novo, disponivel=saldo.disponivel + v)
    raise ValueError(f"tipo de movimento desconhecido: {tipo}")


def saldo_de(movimentos: list[Movimento], ate: date | None = None) -> Saldo:
    """Saldo após aplicar os movimentos em ordem de data (opcionalmente até uma data)."""
    saldo = Saldo()
    for m in sorted(movimentos, key=lambda x: x.data):
        if ate is not None and m.data > ate:
            continue
        saldo = aplicar(saldo, m.tipo, m.valor)
    return saldo


def compensar(divida: Saldo, nova_verba: Saldo) -> tuple[Saldo, Saldo, Decimal]:
    """Abate o saldo a compensar de uma verba no disponível de outra (devolve cópias)."""
    valor = min(divida.a_compensar, nova_verba.disponivel)
    if valor <= 0:
        return divida, nova_verba, Decimal(0)
    return (replace(divida, a_compensar=divida.a_compensar - valor),
            aplicar(nova_verba, "compensacao", valor), valor)


def vence_em(validade: date, hoje: date, dias: int) -> bool:
    """Verba ainda válida que vence nos próximos `dias` dias (inclusive)."""
    return hoje <= validade <= hoje + timedelta(days=dias)
