"""Cadeia de aprovação das verbas: o tipo define quem aprova; o valor acrescenta níveis.

Alçadas (valem para todas as ações e claims):
- até R$ 20 mil: só os aprovadores do tipo;
- acima de R$ 20 mil: entra o Gerente Sênior;
- acima de R$ 100 mil: entram também o Controller e a Diretoria.
A cadeia termina sempre na ordem hierárquica: aprovadores do tipo, Gerente Sênior,
Controller, Diretoria. Só o Rebate é automático até R$ 20 mil; Crescimento de volume passa
sempre pelo Gerente (a meta é definida pelo Back Office, nunca pelo vendedor).

Por caminho até a nota de crédito:
- A (Rebate, Crescimento de volume): a aprovação é a da campanha; a apuração cria a ação já liberada;
- B (Co-Op, Display): o vendedor usa o saldo do contrato sem aprovação de pagamento; a ação de
  Co-Op ou Display acima do saldo do contrato (verba de orçamento) é exceção e segue a cadeia;
- C (orçamento, Inauguração de loja, Prebate, Compra de dados de venda): cadeia do tipo mais as alçadas.
"""
from __future__ import annotations

from datetime import date, timedelta

from motor.numeros import Numero, dec
from motor.parametros import (
    ALCADA_CONTROLLER_DIRETORIA,
    ALCADA_GERENTE_SENIOR,
    LIMITE_APROVACAO_AUTOMATICA,
    SLA_DIRETORIA_DIAS,
    SLA_ETAPA_DIAS,
    APROVADORES_CAMPANHA,
    CAMINHO_POR_TIPO,
    TIPO_VERBA_POR_CODIGO,
)

AUTOMATICOS = {"REBATE"}
NIVEL_HIERARQUICO = {"gerente_senior": 1, "controller": 2, "diretoria": 3}


def cadeia_aprovacao(tipo: str, valor: Numero) -> list[str]:
    """Ex.: Co-Op de R$ 180 mil → trade, gerente, gerente_senior, controller, diretoria."""
    v = dec(valor)
    if tipo in AUTOMATICOS and v <= LIMITE_APROVACAO_AUTOMATICA:
        return ["automatica"]
    cadeia = list(TIPO_VERBA_POR_CODIGO[tipo].aprovadores)
    extras: list[str] = []
    if v > ALCADA_GERENTE_SENIOR:
        extras.append("gerente_senior")
    if v > ALCADA_CONTROLLER_DIRETORIA:
        extras += ["controller", "diretoria"]
    cadeia += [p for p in extras if p not in cadeia]
    # ordenação estável: aprovadores próprios do tipo primeiro, depois a hierarquia
    return sorted(cadeia, key=lambda p: NIVEL_HIERARQUICO.get(p, 0))


def prazo_etapa(inicio_etapa: date, papel: str = "") -> date:
    """Prazo de SLA da etapa em dias corridos [proposta: 2 dias; Diretoria 4 dias]."""
    dias = SLA_DIRETORIA_DIAS if papel == "diretoria" else SLA_ETAPA_DIAS
    return inicio_etapa + timedelta(days=dias)


def sla_estourado(prazo: date, hoje: date) -> bool:
    return hoje > prazo


def cadeia_acao(tipo: str, valor: Numero, origem_verba: str) -> list[str]:
    """Cadeia de uma ação pelo caminho até a nota de crédito.

    Caminho A com verba de campanha e caminho B com verba de contrato (origem 'campanha') não têm
    aprovação de pagamento (lista vazia). Fora disso vale a cadeia do tipo com as alçadas.
    Ex.: Co-Op de R$ 180 mil de orçamento (acima do saldo do contrato) → cadeia completa.
    """
    caminho = CAMINHO_POR_TIPO.get(tipo, "C")
    if caminho in ("A", "B") and origem_verba == "campanha":
        return []
    return cadeia_aprovacao(tipo, valor)


def situacao_campanha(decisoes: dict[str, str]) -> str:
    """Situação da campanha pelas decisões dos aprovadores em paralelo.

    Qualquer reprovação reprova; todos aprovados publica; senão segue em aprovação.
    """
    if any(decisoes.get(p) == "reprovado" for p in APROVADORES_CAMPANHA):
        return "reprovada"
    if all(decisoes.get(p) == "aprovado" for p in APROVADORES_CAMPANHA):
        return "publicada"
    return "em_aprovacao"
