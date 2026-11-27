/**
 * Alertas por perfil, calculados a partir do banco (até 3, por gravidade).
 * Regras: prebate com projeção abaixo de 100% faltando menos de 2 meses (decisão de produto);
 * máquinas sem tingir há 3 dias úteis ou mais; e, na P1, notas de crédito aguardando Operações,
 * base do financeiro não recebida, campanhas aguardando aprovação e o sinal de geotag da Auditoria
 * (este só para os perfis de controle; a view já volta vazia para os demais).
 */
import { supabase, exigir } from '@/lib/supabase'
import { usePerfil } from '@/lib/sessao'
import { NOME_PAPEL, criaCampanha, podeAcessar, type Papel } from '@/lib/perfis'
import { HOJE, diasEntre, diasUteisEntre } from '@/lib/datas'
import { brl, dataCurta, pct, plural } from '@/lib/formato'
import { useConsulta, rpc } from './consulta'

export type NivelAlerta = 'critico' | 'atencao' | 'info'

export interface Alerta {
  chave: string
  nivel: NivelAlerta
  texto: string
  destaque?: string
  para?: string
  rotuloLink?: string
}

/** Retorno de fn_alertas_diretoria depois da P1 (sem deduções). */
export interface AlertasP1 {
  maquinas_sem_tingir: number; nc_aguardando: number; nc_aguardando_valor: number; nc_aguardando_30d: number
  aguardando_provisao: number; campanhas_em_aprovacao: number; base_financeiro_lote: string | null
  base_financeiro_corte: string | null; base_financeiro_situacao: string | null
}

/** Situação da última base externa do financeiro (v_p1_base_financeiro_status). */
export interface BaseFinanceiro {
  lote: string; data_corte: string; recebido_em: string; clientes: number; idade_corte_dias: number
  situacao: 'em_dia' | 'atrasada'; alerta: string | null
}

/** Campanha em aprovação ou aguardando agreements (v_p1_campanha, só as colunas usadas aqui). */
export interface CampanhaPendente {
  codigo: string; nome: string; status: string; status_rotulo: string; pendentes: string[] | null
  prazo_pendente: string | null; pode_decidir: boolean; pode_informar_id: boolean; criada_por: string | null
}

/** Sinal de geotag aberto (v_p1_geotag_sinal). A view volta vazia para Vendedor e Parceiro. */
export interface SinalGeotag {
  evidencia_id: number; acao_codigo: string; cliente: string; cidade_loja: string; cidade_foto: string | null
  distancia_km: number | null; valor_retido: number; motivo: string | null; anomalia_codigo: string | null
}

/** Perfis de controle que veem o sinal de geotag (mesma regra de app.ve_geotag()). */
export const PAPEIS_GEOTAG: readonly Papel[] = ['controller', 'diretoria', 'gerente_senior', 'financas']
export function veGeotag(papel: Papel): boolean {
  return PAPEIS_GEOTAG.includes(papel)
}

interface PrebateRisco { codigo: string; cliente: string; adiantado: number; atingimento: number; projecao: number | null; fim: string }
interface MaquinaParada { codigo: string; cliente: string; ultimo_tingimento: string | null; dias: number }

async function prebatesEmRisco(): Promise<PrebateRisco[]> {
  const linhas = exigir<PrebateRisco[]>(await supabase.from('v_f4_prebate')
    .select('codigo, cliente, adiantado, atingimento, projecao, fim').eq('status', 'ativo'))
  return linhas
    .filter((p) => (p.projecao ?? 1) < 1 && diasEntre(HOJE, p.fim) < 61)
    .sort((a, b) => b.adiantado - a.adiantado)
}

async function maquinasParadas(): Promise<MaquinaParada[]> {
  const linhas = exigir<{ codigo: string; ultimo_tingimento: string | null; status: string; cliente: { nome_fantasia: string } | null }[]>(
    await supabase.from('maquina').select('codigo, ultimo_tingimento, status, cliente:cliente_id(nome_fantasia)')
      .not('status', 'in', '(quitada,rescindida)'))
  return linhas
    .map((m) => ({ codigo: m.codigo, cliente: m.cliente?.nome_fantasia ?? '', ultimo_tingimento: m.ultimo_tingimento,
      dias: m.ultimo_tingimento ? diasUteisEntre(m.ultimo_tingimento, HOJE) : 99 }))
    .filter((m) => m.dias >= 3)
    .sort((a, b) => b.dias - a.dias)
}

/** Sinais de geotag ainda sem decisão (evidência enviada ou suspeita). */
export async function sinaisGeotagAbertos(): Promise<SinalGeotag[]> {
  return exigir<SinalGeotag[]>(await supabase.from('v_p1_geotag_sinal')
    .select('evidencia_id, acao_codigo, cliente, cidade_loja, cidade_foto, distancia_km, valor_retido, motivo, anomalia_codigo')
    .eq('sinal', true).in('evidencia_status', ['enviada', 'suspeita']).order('valor_retido', { ascending: false }))
}

export async function campanhasPendentes(): Promise<CampanhaPendente[]> {
  return exigir<CampanhaPendente[]>(await supabase.from('v_p1_campanha')
    .select('codigo, nome, status, status_rotulo, pendentes, prazo_pendente, pode_decidir, pode_informar_id, criada_por')
    .in('status', ['em_aprovacao', 'publicada']).order('prazo_pendente', { nullsFirst: false }))
}

export async function baseFinanceiro(): Promise<BaseFinanceiro | null> {
  return exigir<BaseFinanceiro | null>(await supabase.from('v_p1_base_financeiro_status').select('*').maybeSingle())
}

function alertaPrebate(p: PrebateRisco | undefined): Alerta | null {
  if (!p) return null
  const semanas = Math.floor(diasEntre(HOJE, p.fim) / 7)
  return {
    chave: `prebate-${p.codigo}`, nivel: 'critico', destaque: brl(p.adiantado),
    texto: `Prebate de ${brl(p.adiantado)} da ${p.cliente} está em ${pct(p.atingimento)} da meta faltando ${semanas} semanas. Risco de devolução (clawback).`,
    para: `/verbas/prebates?painel=${p.codigo}`, rotuloLink: 'Ver prebate',
  }
}

function alertaGeotag(sinais: SinalGeotag[]): Alerta | null {
  if (sinais.length === 0) return null
  const retido = sinais.reduce((s, x) => s + Number(x.valor_retido), 0)
  const caso = sinais.find((x) => x.anomalia_codigo)?.anomalia_codigo
  const maior = sinais[0]
  return {
    chave: 'geotag', nivel: 'critico', destaque: brl(retido),
    texto: sinais.length === 1
      ? `Foto de evidência da ${maior.cliente} tirada em ${maior.cidade_foto ?? 'outra cidade'}, a ${String(maior.distancia_km).replace('.', ',')} km da loja; ${brl(retido)} retidos até a decisão do Controller.`
      : `${sinais.length} fotos de evidência tiradas longe da loja: ${sinais.map((x) => `${x.cliente}, ${String(x.distancia_km).replace('.', ',')} km, ${brl(x.valor_retido)}`).join('; ')}. Soma de ${brl(retido)} retidos até a decisão do Controller.`,
    para: caso ? `/auditoria/anomalias/${caso}` : '/auditoria/riscos', rotuloLink: caso ? `Ver caso ${caso}` : 'Ver riscos',
  }
}

function alertaCampanha(c: CampanhaPendente[], papel: Papel, nome?: string): Alerta | null {
  const minha = c.find((x) => x.status === 'em_aprovacao' && x.pode_decidir)
  if (minha) {
    const vencida = minha.prazo_pendente !== null && minha.prazo_pendente < HOJE
    return {
      chave: `campanha-${minha.codigo}`, nivel: 'atencao',
      texto: `Campanha ${minha.nome} aguarda sua aprovação${minha.prazo_pendente ? `; prazo ${vencida ? 'vencido em' : 'até'} ${dataCurta(minha.prazo_pendente)}` : ''}.`,
      para: `/verbas/campanhas/${minha.codigo}`, rotuloLink: 'Ver campanha',
    }
  }
  const agreements = c.filter((x) => x.status === 'publicada' && x.pode_informar_id)
  if (papel === 'operacoes' && agreements.length > 0) {
    return {
      chave: 'campanha-agreements', nivel: 'atencao',
      texto: `${plural(agreements.length, 'campanha publicada aguarda', 'campanhas publicadas aguardam')} o ID do agreement no ERP para ficar ativa.`,
      para: `/verbas/campanhas/${agreements[0].codigo}`, rotuloLink: 'Informar o ID',
    }
  }
  // quem criou a campanha (Trade ou RGM) acompanha a aprovação das outras áreas
  const emAprovacao = c.find((x) => x.status === 'em_aprovacao' && x.criada_por === nome)
  if (criaCampanha(papel) && emAprovacao) {
    const faltam = emAprovacao.pendentes ?? []
    const vencida = emAprovacao.prazo_pendente !== null && emAprovacao.prazo_pendente < HOJE
    return {
      chave: `campanha-aprovacao-${emAprovacao.codigo}`, nivel: vencida ? 'atencao' : 'info',
      texto: `Campanha ${emAprovacao.nome} aguarda ${plural(faltam.length, 'aprovação', 'aprovações')} (${faltam.map((p) => NOME_PAPEL[p as Papel] ?? p).join(' e ')})${vencida && emAprovacao.prazo_pendente ? `; prazo vencido em ${dataCurta(emAprovacao.prazo_pendente)}` : ''}.`,
      para: `/verbas/campanhas/${emAprovacao.codigo}`, rotuloLink: 'Ver campanha',
    }
  }
  return null
}

function alertaNc(al: AlertasP1): Alerta | null {
  if (al.nc_aguardando === 0) return null
  return {
    chave: 'nc-aguardando', nivel: al.nc_aguardando_30d > 0 ? 'critico' : 'info', destaque: brl(al.nc_aguardando_valor),
    texto: `${plural(al.nc_aguardando, 'item extraído aguarda', 'itens extraídos aguardam')} a nota de crédito (${brl(al.nc_aguardando_valor)})${al.nc_aguardando_30d > 0 ? `; ${al.nc_aguardando_30d} há mais de 30 dias` : ''}.`,
    para: '/verbas/saida-nc?aba=aguardando_nc', rotuloLink: 'Ver saída para NC',
  }
}

function alertaBase(b: BaseFinanceiro | null): Alerta | null {
  if (b && b.situacao === 'em_dia') return null
  return {
    chave: 'base-financeiro', nivel: 'critico',
    texto: b?.alerta ?? 'Base do financeiro não recebida: a subida de nível fica aguardando o financeiro e a Pontualidade fica pendente.',
    para: '/politica/segmentos', rotuloLink: 'Ver política',
  }
}

/** Remove o link quando o perfil não abre a tela de destino (regra podeAcessar). */
function semLinkProibido(a: Alerta, papel: Papel): Alerta {
  if (!a.para || podeAcessar(papel, a.para.split('?')[0])) return a
  return { ...a, para: undefined, rotuloLink: undefined }
}

const ORDEM: Record<NivelAlerta, number> = { critico: 0, atencao: 1, info: 2 }

export function useAlertas() {
  const perfil = usePerfil()
  return useConsulta(['alertas-perfil', perfil.papel], async (): Promise<Alerta[]> => {
    const papel = perfil.papel
    const lista: (Alerta | null)[] = []
    if (papel === 'diretoria' || papel === 'gerente_senior' || papel === 'controller' || papel === 'financas') {
      const [risco, a, geo, camp, base] = await Promise.all([
        prebatesEmRisco(), rpc<AlertasP1>('fn_alertas_diretoria'), sinaisGeotagAbertos(), campanhasPendentes(), baseFinanceiro(),
      ])
      const al = a[0]
      lista.push(alertaPrebate(risco[0]))
      const maquinas: Alerta | null = al && al.maquinas_sem_tingir > 0
        ? { chave: 'maquinas', nivel: 'atencao', texto: `${al.maquinas_sem_tingir} máquinas tintométricas sem tingir há 3 dias ou mais.`, para: '/maquinas/alertas', rotuloLink: 'Ver máquinas paradas' }
        : null
      if (papel === 'diretoria') {
        // o terceiro alerta (era deduções): campanha aguardando a Diretoria; sem ela, o sinal de auditoria
        lista.push(alertaCampanha(camp, papel) ?? alertaGeotag(geo), maquinas)
      } else if (papel === 'gerente_senior') {
        lista.push(alertaGeotag(geo), maquinas)
      } else if (papel === 'controller') {
        lista.push(alertaGeotag(geo), alertaCampanha(camp, papel), al ? alertaNc(al) : null, alertaBase(base))
      } else {
        lista.push(alertaBase(base), al ? alertaNc(al) : null, alertaGeotag(geo))
      }
    } else if (papel === 'vendedor' || papel === 'gerente') {
      const [maq, risco] = await Promise.all([maquinasParadas(), prebatesEmRisco()])
      lista.push(alertaPrebate(risco[0]))
      maq.slice(0, 2).forEach((m) => lista.push({
        chave: `maq-${m.codigo}`, nivel: 'atencao',
        texto: `Máquina tintométrica sem tingir há ${m.dias} dias úteis: ${m.cliente}.`, para: `/maquinas/${m.codigo}`, rotuloLink: 'Ver máquina',
      }))
    } else if (papel === 'operacoes') {
      const [a, camp] = await Promise.all([rpc<AlertasP1>('fn_alertas_diretoria'), campanhasPendentes()])
      const al = a[0]
      if (al && al.aguardando_provisao > 0) {
        lista.push({ chave: 'provisao', nivel: 'atencao',
          texto: `${plural(al.aguardando_provisao, 'item aprovado aguarda', 'itens aprovados aguardam')} o ID do agreement para seguir para a extração.`,
          para: '/verbas/saida-nc?aba=aguardando_provisao', rotuloLink: 'Informar IDs' })
      }
      if (al) lista.push(alertaNc(al))
      lista.push(alertaCampanha(camp, papel))
    } else {
      const [claims, camp] = await Promise.all([
        supabase.from('v_p1_claim').select('codigo, status, prazo_triagem, aberto_em').eq('responsavel', papel)
          .not('status', 'in', '(nc_emitida,recusado,extraido,liberado)'),
        campanhasPendentes(),
      ])
      const meus = exigir<{ codigo: string; status: string; prazo_triagem: string | null; aberto_em: string }[]>(claims)
      const atrasados = meus.filter((c) => diasEntre(c.aberto_em, HOJE) > 15).length
      if (meus.length > 0) {
        lista.push({ chave: 'claims', nivel: atrasados > 0 ? 'critico' : 'atencao',
          texto: `${plural(meus.length, 'claim aguarda você', 'claims aguardam você')}${atrasados ? `; ${atrasados} ${atrasados === 1 ? 'passou' : 'passaram'} de 15 dias` : ''}.`,
          para: '/verbas/claims?minha=1', rotuloLink: 'Ver claims' })
      }
      lista.push(alertaCampanha(camp, papel, perfil.nome))
    }
    return lista.filter((a): a is Alerta => a !== null).map((a) => semLinkProibido(a, papel))
      .sort((a, b) => ORDEM[a.nivel] - ORDEM[b.nivel]).slice(0, 3)
  })
}
