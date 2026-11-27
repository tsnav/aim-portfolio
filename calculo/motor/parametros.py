"""Parâmetros de negócio do AIM (fonte única para motor, gerador e tabelas de referência).

Os marcados [proposta] são regras de negócio desenhadas para a demonstração, sem fonte de
mercado, e são calibráveis. Percentuais como fração (0.05 = 5%).
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

HOJE = date(2026, 11, 8)
"""Data de referência fixa do mockup (4º tri de 2026 em andamento)."""

INICIO_DADOS = date(2024, 1, 1)
INICIO_PORTAL = date(2025, 1, 1)

# Feriados nacionais na conta de dias úteis (a mesma lista do banco): Lei 662/1949, Lei 6.802/1980 (12/10), Lei 14.759/2023 (20/11) e
# Sexta-feira da Paixão. Carnaval e Corpus Christi são ponto facultativo e não entram.
_FERIADOS_FIXOS = ((1, 1), (4, 21), (5, 1), (9, 7), (10, 12), (11, 2), (11, 15), (11, 20), (12, 25))
_SEXTAS_DA_PAIXAO = (date(2024, 3, 29), date(2025, 4, 18), date(2026, 4, 3), date(2027, 3, 26))
FERIADOS: frozenset[date] = frozenset(
    [date(ano, mes, dia) for ano in range(2024, 2028) for mes, dia in _FERIADOS_FIXOS] + list(_SEXTAS_DA_PAIXAO))


@dataclass(frozen=True)
class Segmento:
    """Nível da política comercial [proposta]."""

    codigo: str
    nome: str
    ordem: int                    # 1 = Copper ... 5 = Platinum
    mm3_acima_de: int             # entra no nível quando MM3 > este valor
    desconto_base: Decimal
    multiplicador_rebate: Decimal
    coop_pct: Decimal
    prazo_dias: int


SEGMENTOS: tuple[Segmento, ...] = (
    Segmento("COPPER", "Copper", 1, 0, Decimal("0.000"), Decimal("0.6"), Decimal("0.000"), 28),
    Segmento("BRONZE", "Bronze", 2, 1_000, Decimal("0.020"), Decimal("0.8"), Decimal("0.005"), 35),
    Segmento("SILVER", "Silver", 3, 4_000, Decimal("0.035"), Decimal("1.0"), Decimal("0.010"), 42),
    Segmento("GOLD", "Gold", 4, 10_000, Decimal("0.050"), Decimal("1.2"), Decimal("0.015"), 56),
    Segmento("PLATINUM", "Platinum", 5, 30_000, Decimal("0.060"), Decimal("1.4"), Decimal("0.020"), 63),
)
SEGMENTO_POR_CODIGO: dict[str, Segmento] = {s.codigo: s for s in SEGMENTOS}
SEGMENTO_POR_ORDEM: dict[int, Segmento] = {s.ordem: s for s in SEGMENTOS}


@dataclass(frozen=True)
class IndicadorExtra:
    """Indicador extra da política [proposta]. Os extras somam 3,0% e o desconto total tem teto de 9%."""

    codigo: str
    ordem: int
    nome: str
    formula: str
    meta: str
    desconto: Decimal


INDICADORES: tuple[IndicadorExtra, ...] = (
    IndicadorExtra("MIX", 1, "Mix", "litros das linhas foco ÷ litros totais", "≥ 35%", Decimal("0.010")),
    IndicadorExtra("CRESCIMENTO", 2, "Crescimento", "litros do trimestre ÷ mesmo trimestre do ano anterior − 1", "≥ +8%", Decimal("0.010")),
    IndicadorExtra("PONTUALIDADE", 3, "Pontualidade", "títulos pagos em até 3 dias do vencimento ÷ títulos vencidos (base do financeiro)", "100%", Decimal("0.005")),
    IndicadorExtra("SELLOUT_TINTO", 4, "Sell-out e tintométrico", "sell-out até dia 5 e máquina ativa (sem máquina: só sell-out)", "3 de 3 meses", Decimal("0.005")),
)
INDICADOR_POR_CODIGO: dict[str, IndicadorExtra] = {i.codigo: i for i in INDICADORES}

META_MIX = Decimal("0.35")
META_CRESCIMENTO = Decimal("0.08")
TOLERANCIA_PONTUALIDADE_DIAS = 3
MESES_SELLOUT_EXIGIDOS = 3

TETO_DESCONTO_POLITICA = Decimal("0.09")
PISO_MARGEM_SKU = Decimal("0.25")            # [proposta] checado sobre o gross-to-net completo
HISTERESE_REBAIXAMENTO = Decimal("0.10")     # rebaixa se MM3 < 90% do piso do nível...
MESES_PARA_REBAIXAR = 3                      # ...por 1 trimestre (3 fechamentos seguidos)
DIAS_ATRASO_TRAVA = 30                       # título vencido > 30 dias não sobe de nível
DISTANCIA_PERTO_DE_SUBIR = Decimal("0.15")   # "clientes a menos de 15% de subir"
CUSTO_CAPITAL_MENSAL = Decimal("0.0057")     # [proposta] custo financeiro do prazo; 63 dias ≈ 1,2%

# Verbas: alçadas (valem para todas as ações e claims)
ALCADA_GERENTE_SENIOR = Decimal("20000")       # acima: entra o Gerente Sênior
ALCADA_CONTROLLER_DIRETORIA = Decimal("100000")  # acima: entram Controller e Diretoria
LIMITE_APROVACAO_AUTOMATICA = Decimal("20000")   # só o Rebate é automático até aqui
SLA_ETAPA_DIAS = 2                           # [proposta]
SLA_DIRETORIA_DIAS = 4                       # [proposta]

# ROI mensal: unidade cliente × família × mês civil.
MESES_BASELINE = 6                           # janela onde se procuram os meses limpos
MESES_LIMPOS_BASELINE = 3                    # meses limpos mais recentes que formam o nível
MESES_JANELA_PULL_FORWARD = 2                # meses seguintes ao fim da ação
MESES_ACAO_MAXIMO = 2                        # ação nova com ROI medido ocupa 1 ou 2 meses civis cheios
CONTROLE_MINIMO = 5                          # clientes pareados para o ajuste de diferença-em-diferenças
PORTE_CONTROLE = Decimal("0.50")             # porte do controle entre 50% e 150% do tratado
INDICE_SAZONAL: tuple[float, ...] = (0.90, 0.86, 0.97, 0.95, 0.96, 0.92, 0.97, 1.02, 1.04, 1.09, 1.12, 1.20)
"""Índice sazonal mensal da carteira (jan a dez), média 1,00: tabela única lida pelo motor, pelo gerador
e pelo banco (public.indice_sazonal). É o índice de 2024 da carteira usado no exemplo da Rede Cor Plena
(mar 0,97; abr 0,95; mai 0,96; jun 0,92; jul 0,97; ago 1,02)."""



@dataclass(frozen=True)
class TipoVerba:
    """Tipo de verba."""

    codigo: str
    nome: str
    grupo: str          # acordos, promocao ou compensacoes
    logica: str         # L1 a L5
    origem: str         # carteira ou claim
    aprovadores: tuple[str, ...]    # aprovadores próprios do tipo (Rebate: automático até R$ 20 mil)
    formas_pagamento: tuple[str, ...]
    evidencias: tuple[tuple[str, str], ...]   # (item, quem: C/V/S)


TIPOS_VERBA: tuple[TipoVerba, ...] = (
    TipoVerba("REBATE", "Rebate", "acordos", "L2", "carteira", (), ("NC",),
              (("Apuração de volume", "S"),)),
    TipoVerba("PREBATE", "Prebate", "acordos", "L2", "carteira", ("diretoria", "controller"), ("NC",),
              (("Contrato com cláusula de devolução", "V"),)),
    TipoVerba("LISTING", "Entrada de produto", "acordos", "L1", "carteira", ("gerente", "diretoria"), ("NC",),
              (("Planograma ou foto do SKU", "C"),)),
    TipoVerba("NSO", "Inauguração de loja", "acordos", "L1", "carteira", ("gerente", "diretoria"), ("NC",),
              (("Alvará e fotos", "C"), ("Pedido inicial", "S"))),
    TipoVerba("VOLUME_GROWTH", "Crescimento de volume", "acordos", "L2", "carteira", ("gerente",), ("NC",),
              (("Apuração", "S"),)),
    TipoVerba("COOP", "Co-Op de marketing", "promocao", "L1", "carteira", ("trade", "gerente"), ("NC",),
              (("Peça da campanha", "C"), ("Nota da mídia", "C"), ("Pré-aprovação da peça", "V"))),
    TipoVerba("DATA_SUBSCRIPTION", "Compra de dados de venda", "promocao", "L5", "carteira", ("rgm",), ("NC",),
              (("Arquivo de sell-out entregue", "C"),)),
    TipoVerba("MARKDOWN", "Remarcação de preço", "promocao", "L1", "carteira", ("gerente", "rgm"), ("NC",),
              (("Preço e estoque antes e depois", "C"), ("Sell-out", "C"))),
    TipoVerba("PROMO_ALLOWANCE", "Verba de promoção", "promocao", "L1", "carteira", ("gerente", "rgm"), ("NC",),
              (("Encarte", "C"), ("Sell-out", "C"))),
    TipoVerba("DISPLAY", "Ponto extra e exposição", "promocao", "L1", "carteira", ("gerente",), ("NC",),
              (("Foto da exposição com data", "C"),)),
    # Claims: só OTIF e Proteção de preço, com prova enviada pelo cliente. A cadeia do claim é a do fluxo rigoroso (CLAIM_ETAPAS), não a do tipo.
    TipoVerba("PRICE_PROTECTION", "Proteção de preço", "compensacoes", "L4", "claim", ("pricing", "controller"), ("NC",),
              (("Inventário na data da mudança de preço", "C"),)),
    TipoVerba("OTIF", "Compensação por entrega (OTIF)", "compensacoes", "L4", "claim", ("supply", "controller"), ("NC",),
              (("Comprovante de entrega fora do prazo ou incompleta", "C"),)),
)
TIPO_VERBA_POR_CODIGO: dict[str, TipoVerba] = {t.codigo: t for t in TIPOS_VERBA}

# ------------------------------------------------------------------ caminho até a nota de crédito
SAIDA_UNICA = "NC"
"""A saída do portal é sempre a nota de crédito; o pagamento dela é financeiro e fica fora do portal."""

CAMINHO_POR_TIPO: dict[str, str] = {
    "REBATE": "A", "VOLUME_GROWTH": "A",                 # campanha "bateu, levou": nasce liberada
    "COOP": "B", "DISPLAY": "B",                         # contrato com saldo de marketing e imagem
    "LISTING": "C", "MARKDOWN": "C", "PROMO_ALLOWANCE": "C", "NSO": "C", "PREBATE": "C",
    "DATA_SUBSCRIPTION": "C",                            # aprovação por ação e provisão depois
}
"""Caminho de cada tipo até a nota de crédito ."""

TIPOS_CLAIM = ("OTIF", "PRICE_PROTECTION")
ANALISTA_CLAIM = {"OTIF": "supply", "PRICE_PROTECTION": "pricing"}
CLAIM_PRAZO_TRIAGEM_DIAS_UTEIS = 2
CLAIM_PRAZO_PROVA_DIAS = 30                  # OTIF: 30 dias da entrega; PP: 30 dias da mudança de preço
CLAIM_CONTESTACAO_DIAS_UTEIS = 10            # uma única contestação do cliente
CLAIM_PP_MESES_ESTOQUE = 2                   # trava do PP: estoque declarado ≤ faturado dos 2 meses anteriores

APROVADORES_CAMPANHA = ("trade", "rgm_pricing", "controller", "diretoria")
"""Aprovadores da campanha, em paralelo; RGM ou Pricing decidem a mesma etapa. Operações recebe para ciência."""
CRIADORES_CAMPANHA = ("trade", "rgm")
"""Quem cria campanha: Trade Marketing e RGM; Operações fica em ciência."""
ETAPA_DO_CRIADOR = {"trade": "trade", "rgm": "rgm_pricing"}
"""Etapa da área de quem cria, que conta como aprovada no envio ("aprovou ao criar")."""
CRIADOR_POR_TIPO = {"REBATE": "rgm", "VOLUME_GROWTH": "rgm", "COOP": "trade", "DISPLAY": "trade"}
"""Criador das campanhas do seed, coerente com o tipo: Rebate e Volume com o RGM; Co-Op e Display com Trade."""

PCT_CONTRATO_MARKETING = Decimal("0.03")     # 3% do faturado do trimestre
MESES_VALIDADE_CONTRATO = 3                  # prazo para inserir a ação e comprovar após o fim do trimestre

GEOTAG_DISTANCIA_KM = Decimal("5")           # foto a mais de 5 km da loja vira sinal de auditoria
DIAS_BASE_FINANCEIRO = 35                    # trava usa o último corte de até 35 dias
