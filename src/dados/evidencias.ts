/**
 * Central de Evidências e Portal (F5, revista na P1): leituras das views v_f5_* e portal.*, decisões e solicitações.
 * P1: a saída é a nota de crédito (sem forma de pagamento); claims só OTIF e Proteção de preço; a geotag da foto
 * (lida do EXIF no upload) vira sinal de auditoria visível só para os perfis de controle.
 */
import { supabase, portal, exigir } from '@/lib/supabase'
import type { Tom } from '@/componentes/base'
import { todasAsLinhas, useConsulta, useMutacaoInvalida } from './consulta'
import { tr } from '@/lib/idioma'

/* ------------------------------------------------------------ interno */

/**
 * Componentes da nota. `local` só chega para os perfis de controle; para os demais a view troca por
 * `outras` (mesmo peso), para não revelar a checagem de local da foto.
 */
export interface NotaComponentes {
  imagem: number; local?: number; outras?: number; data: number; checklist: number
  itens_checklist?: { produto?: number; material?: number; loja?: number }
}

export interface EvidenciaLinha {
  id: number; acao_id: number; acao_codigo: string; acao_status: string; tipo_verba: string; tipo_nome: string
  grupo: string; valor: number; id_operacoes: string | null; inicio: string; fim: string; objetivo: string; criada_por: string
  cliente_id: number; cliente_codigo: string; cliente: string; cidade_loja: string; uf: string; regiao_id: number
  vendedor_id: number; vendedor: string; item: string; enviado_por: 'C' | 'V' | 'S'; status: string
  arquivo_path: string | null; hash_imagem: string | null; latitude: number | null; longitude: number | null
  /** Geotag: preenchida só para os perfis de controle (a view devolve nulo para os demais). */
  cidade_foto: string | null; data_foto: string | null; distancia_km: number | null; nota_conformidade: number | null; nota_componentes: NotaComponentes | null
  valor_retido: number; enviada_em: string | null; decidida_em: string | null; decidida_por: string | null
  motivo: string | null; voltas_ajuste: number; risco: 'conforme' | 'revisao' | 'risco' | null
  prazo_analise: string | null; dias_uteis_em_analise: number | null; prazo_parceiro: string | null
  gemea_id: number | null; decisores: string[]; pode_decidir: boolean
}

export interface ResumoEvidencias {
  em_analise: number; enviadas: number; suspeitas: number; em_ajuste: number; fora_prazo: number; retido: number
  aceitas_1o_envio: number; decididas_ano: number; recusadas_ano: number
}

/** Situações da fila. "Aceitas" e "Recusadas" trazem só as decididas nos últimos 30 dias. */
export type Situacao = 'analise' | 'ajuste' | 'aceitas' | 'recusadas'
export const DESDE_30_DIAS = '2026-10-09'

export function useFilaEvidencias(situacao: Situacao) {
  return useConsulta(['f5-evidencias', situacao], () => todasAsLinhas<EvidenciaLinha>((de, ate) => {
    let q = supabase.from('v_f5_evidencia').select('*')
    if (situacao === 'analise') q = q.in('status', ['enviada', 'suspeita'])
    if (situacao === 'ajuste') q = q.eq('status', 'ajuste')
    if (situacao === 'aceitas') q = q.eq('status', 'validada').gte('decidida_em', DESDE_30_DIAS)
    if (situacao === 'recusadas') q = q.eq('status', 'recusada').gte('decidida_em', DESDE_30_DIAS)
    return q.order('id').range(de, ate)
  }))
}

export function useResumoEvidencias() {
  return useConsulta(['f5-evidencias-resumo'], async () =>
    exigir<ResumoEvidencias | null>(await supabase.from('v_f5_evidencia_resumo').select('*').maybeSingle()))
}

/** Suspeitas de duplicidade: cada suspeita com a gêmea (mesma imagem em outra ação). */
export function useSuspeitas() {
  return useConsulta(['f5-evidencias-suspeitas'], async () => {
    const sus = exigir<EvidenciaLinha[]>(await supabase.from('v_f5_evidencia').select('*').eq('status', 'suspeita').order('id'))
    const ids = sus.map((s) => s.gemea_id).filter((x): x is number => x !== null)
    const gem = ids.length ? exigir<EvidenciaLinha[]>(await supabase.from('v_f5_evidencia').select('*').in('id', ids)) : []
    return sus.map((s) => ({ suspeita: s, gemea: gem.find((g) => g.id === s.gemea_id) ?? null }))
  })
}

export interface EtapaAprovacao { ordem: number; papel: string; aprovador: string | null; status: string; decidido_em: string | null }

export interface DetalheEvidencia {
  ev: EvidenciaLinha
  gemea: EvidenciaLinha | null
  irmas: EvidenciaLinha[]
  etapas: EtapaAprovacao[]
}

export async function buscarDetalheEvidencia(id: number): Promise<DetalheEvidencia | null> {
  const ev = exigir<EvidenciaLinha | null>(await supabase.from('v_f5_evidencia').select('*').eq('id', id).maybeSingle())
  if (!ev) return null
  const [gemea, irmas, etapas] = await Promise.all([
    ev.gemea_id ? supabase.from('v_f5_evidencia').select('*').eq('id', ev.gemea_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from('v_f5_evidencia').select('*').eq('acao_id', ev.acao_id).neq('id', id).order('id'),
    supabase.from('aprovacao').select('ordem, papel, aprovador, status, decidido_em').eq('acao_id', ev.acao_id).order('ordem'),
  ])
  return {
    ev,
    gemea: exigir<EvidenciaLinha | null>(gemea),
    irmas: exigir<EvidenciaLinha[]>(irmas),
    etapas: exigir<EtapaAprovacao[]>(etapas),
  }
}

export function useDetalheEvidencia(id: number | null) {
  return useConsulta(['f5-evidencia', id], () => buscarDetalheEvidencia(id as number), id !== null && Number.isFinite(id))
}

export type DecisaoEvidencia = 'aceitar' | 'ajuste' | 'recusar'
export type CategoriaRecusa = 'nao_executou' | 'invalida'

export function useDecidirEvidencia() {
  return useMutacaoInvalida(async (a: { id: number; decisao: DecisaoEvidencia; motivo?: string; categoria?: CategoriaRecusa }) => {
    const { data, error } = await supabase.rpc('fn_f5_decidir_evidencia', {
      p_id: a.id, p_decisao: a.decisao, p_motivo: a.motivo ?? null, p_categoria: a.categoria ?? null,
    })
    if (error) throw new Error(error.message)
    return data as string
  })
}

/** Validade da URL assinada do bucket privado (segundos) e quanto tempo ela vale no cache (menos que a validade). */
const VALIDADE_URL_S = 600
const URL_FRESCA_MS = 8 * 60 * 1000

/**
 * Arquivo do bucket privado: URL assinada por 10 minutos, ou null se o arquivo não existe
 * (evidências de demonstração sem arquivo). Falha de leitura vira erro da consulta, não null.
 */
export function useUrlArquivo(caminho: string | null) {
  return useConsulta(['f5-arquivo', caminho], async () => {
    if (!caminho) return null
    // confere se o arquivo existe antes de assinar (assinar arquivo ausente responde 400 no console)
    const pasta = caminho.slice(0, caminho.lastIndexOf('/'))
    const nome = caminho.slice(caminho.lastIndexOf('/') + 1)
    const lista = await supabase.storage.from('evidencias').list(pasta, { search: nome, limit: 1 })
    if (lista.error) throw new Error(lista.error.message)
    if (!lista.data?.some((o) => o.name === nome)) return null
    const { data, error } = await supabase.storage.from('evidencias').createSignedUrl(caminho, VALIDADE_URL_S)
    if (error || !data) throw new Error(error?.message ?? tr('URL assinada não gerada', 'Signed URL not generated'))
    return data.signedUrl
  }, Boolean(caminho), { staleTime: URL_FRESCA_MS, gcTime: URL_FRESCA_MS, retry: 1 })
}

export const STATUS_EV: Record<string, { rotulo: string; tom: Tom }> = {
  pendente: { rotulo: tr('Pendente de envio', 'Pending submission'), tom: 'neutro' },
  enviada: { rotulo: tr('Em análise', 'Under review'), tom: 'info' },
  suspeita: { rotulo: tr('Suspeita', 'Suspicious'), tom: 'critico' },
  ajuste: { rotulo: tr('Ajuste pedido', 'Revision requested'), tom: 'atencao' },
  validada: { rotulo: tr('Aceita', 'Accepted'), tom: 'ok' },
  recusada: { rotulo: tr('Recusada', 'Rejected'), tom: 'critico' },
}

export const RISCO: Record<string, { rotulo: string; tom: Tom }> = {
  conforme: { rotulo: tr('Conforme', 'Compliant'), tom: 'ok' },
  revisao: { rotulo: tr('Revisar', 'Review'), tom: 'atencao' },
  risco: { rotulo: tr('Risco', 'Risk'), tom: 'critico' },
}

export const QUEM_ENVIA: Record<string, string> = { C: tr('Cliente', 'Customer'), V: tr('Vendedor', 'Sales rep'), S: tr('Automático', 'Automatic') }

/** Cortes e pesos da nota de conformidade [proposta], iguais aos de public.parametro e da ficha 6.25. */
export const NOTA = {
  conforme: 80, revisao: 50,
  pesos: { imagem: 30, local: 25, data: 20, checklist: 25 },
  checklist: { produto: 11, material: 8, loja: 6 },
}

/** Meta de aceite no 1º envio [proposta]: 95% dos itens enviados por pessoas. */
export const META_ACEITE_1O_ENVIO = 0.95

/** Perfis de controle que veem a geotag e o sinal de auditoria (mesma regra de app.ve_geotag()). */
const PAPEIS_CONTROLE = ['controller', 'diretoria', 'gerente_senior', 'financas']
export function veGeotagEvidencia(papel: string): boolean {
  return PAPEIS_CONTROLE.includes(papel)
}

/** Raio aceito entre a foto e a loja, em km (app.p1_param('geotag_distancia_km')). */
export const RAIO_GEOTAG_KM = 5

/**
 * Suspeita que vem da geotag (sem foto gêmea). Para Vendedor e Parceiro ela aparece como "Em análise":
 * o sinal de geotag fica oculto (nem texto, nem ícone, nem contagem).
 */
export function suspeitaSoGeotag(e: Pick<EvidenciaLinha, 'status' | 'gemea_id'>): boolean {
  return e.status === 'suspeita' && e.gemea_id === null
}

/** Status mostrado para o perfil: sem controle, a suspeita de geotag vira "Em análise". */
export function statusVisivel(e: Pick<EvidenciaLinha, 'status' | 'gemea_id'>, controle: boolean): string {
  return !controle && suspeitaSoGeotag(e) ? 'enviada' : e.status
}

/** Geotag da evidência com a posição da loja (v_p1_geotag_sinal). Só controle: a view volta vazia para os demais. */
export interface GeotagEvidencia {
  evidencia_id: number; cliente: string; cidade_loja: string; cidade_foto: string | null; data_foto: string | null
  latitude: number | null; longitude: number | null; loja_latitude: number | null; loja_longitude: number | null
  distancia_km: number | null; inicio: string; fim: string; valor_retido: number; longe: boolean; fora_janela: boolean
  sinal: boolean; motivo: string | null; anomalia_codigo: string | null
}

export function useGeotagEvidencia(id: number | null, ativo: boolean) {
  return useConsulta(['f5-geotag', id], async () => exigir<GeotagEvidencia | null>(await supabase.from('v_p1_geotag_sinal')
    .select('evidencia_id, cliente, cidade_loja, cidade_foto, data_foto, latitude, longitude, loja_latitude, loja_longitude, distancia_km, inicio, fim, valor_retido, longe, fora_janela, sinal, motivo, anomalia_codigo')
    .eq('evidencia_id', id as number).maybeSingle()), ativo && id !== null)
}

/* ------------------------------------------------------------ geotag no upload (EXIF) */

export interface GeotagFoto { latitude: number | null; longitude: number | null; data_foto: string | null }

function dataLocal(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

/**
 * Lê latitude, longitude e data da foto do EXIF, no navegador (biblioteca exifr, carregada só no upload).
 * Arquivo que não é imagem, ou imagem sem EXIF, volta tudo nulo: é o sinal fraco "sem geotag".
 */
export async function lerGeotag(arquivo: File): Promise<GeotagFoto> {
  const vazio: GeotagFoto = { latitude: null, longitude: null, data_foto: null }
  if (!arquivo.type.startsWith('image/')) return vazio
  try {
    const exifr = (await import('exifr')).default
    const [gps, tags] = await Promise.all([
      exifr.gps(arquivo).catch(() => undefined),
      exifr.parse(arquivo, ['DateTimeOriginal', 'CreateDate']).catch(() => undefined),
    ])
    const quando: unknown = tags?.DateTimeOriginal ?? tags?.CreateDate
    const lat = gps && Number.isFinite(gps.latitude) ? Math.round(gps.latitude * 1e6) / 1e6 : null
    const lon = gps && Number.isFinite(gps.longitude) ? Math.round(gps.longitude * 1e6) / 1e6 : null
    return { latitude: lat, longitude: lon, data_foto: quando instanceof Date && !Number.isNaN(quando.getTime()) ? dataLocal(quando) : null }
  } catch {
    // EXIF ilegível conta como "sem geotag" (sinal fraco); o envio da evidência segue normalmente
    return vazio
  }
}

/** Texto do sinal fraco quando a foto chega sem geotag (só para os perfis de controle). */
export const SEM_GEOTAG = tr('Foto sem geotag: sem latitude e longitude no arquivo (sinal fraco).', 'Photo without geotag: no latitude or longitude in the file (weak signal).')

/**
 * Envio da evidência pelo Parceiro com a leitura do EXIF: lê a geotag, sobe o arquivo e registra o envio
 * pela RPC fn_p1_enviar_evidencia (o cliente não lê a tabela evidencia; a UPDATE direta gravava 0 linhas).
 * A RPC leva latitude, longitude e data da foto para evidencia_geotag (só controle lê) e, sem EXIF,
 * registra "sem geotag". Nada da geotag é mostrado a quem envia.
 */
export async function enviarEvidenciaComGeotag(a: { evidenciaId: number; clienteId: number; acaoCodigo: string; arquivo: File }): Promise<void> {
  const caminho = `${a.clienteId}/${a.acaoCodigo}/${Date.now()}-${nomeSeguro(a.arquivo.name)}`
  const geo = await lerGeotag(a.arquivo)
  const up = await supabase.storage.from('evidencias').upload(caminho, a.arquivo, { contentType: a.arquivo.type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  const { error } = await supabase.rpc('fn_p1_enviar_evidencia', {
    p_id: a.evidenciaId, p_caminho: caminho, p_latitude: geo.latitude, p_longitude: geo.longitude, p_data_foto: geo.data_foto,
  })
  if (error) {
    // sem o registro do envio, o arquivo ficaria órfão no bucket: tenta remover antes de devolver o erro
    const rem = await supabase.storage.from('evidencias').remove([caminho])
    if (rem.error) console.warn('Arquivo órfão não removido', caminho, rem.error.message)
    throw new Error(error.message)
  }
}

/* ------------------------------------------------------------ portal */

export interface MeuNivelPreco {
  mes: string; mm3: number; segmento: string; segmento_nome: string; status: string; status_parceiro: string
  piso_atual: number; desconto_base: number; prazo_dias: number; multiplicador_rebate: number; coop_pct: number
  proximo_segmento: string | null; proximo_nome: string | null; limite_proximo: number | null
  desconto_base_proximo: number | null; prazo_proximo: number | null; multiplicador_proximo: number | null; coop_proximo: number | null
  desconto_extras: number; desconto_total: number; desconto_total_proximo: number | null; teto_desconto: number
  bonus_taxa_base: number | null; bonus_segmento_congelado: string | null; bonus_atual: number | null; bonus_proximo: number | null
  preco_exemplo_litro: number
}
export interface IndicadorParcial {
  trimestre: string; codigo: string; ordem: number; nome: string; meta: string; desconto: number
  valor_parcial: number; meta_valor: number; no_ritmo: boolean; apurado_ate: string
  /** Pontualidade sem os 3 meses do trimestre na base do financeiro: aguarda a base (não é "abaixo da meta"). */
  pendente: boolean; base_lote: string | null; base_data_corte: string | null
}
export interface SegmentoLinha { codigo: string; nome: string; ordem: number; mm3_acima_de: number }

export function useMeuNivel() {
  return useConsulta(['portal-nivel'], async () => {
    const [nivel, ind, niveis] = await Promise.all([
      portal.from('meu_nivel_preco').select('*').maybeSingle(),
      portal.from('meus_indicadores_parciais').select('*').order('ordem'),
      portal.from('niveis').select('*').order('ordem'),
    ])
    return { nivel: exigir<MeuNivelPreco | null>(nivel), indicadores: exigir<IndicadorParcial[]>(ind), niveis: exigir<SegmentoLinha[]>(niveis) }
  })
}

export interface HistoricoEvidencia {
  id: number; acao_id: number; acao_codigo: string; tipo_verba: string; objetivo: string; inicio: string; fim: string
  acao_status: string; item: string; enviado_por: 'C' | 'V' | 'S'; enviada_em: string | null; status: string
  decidida_em: string | null; motivo: string | null; prazo_reenvio: string | null; ano: number
}

export function useHistoricoEvidencias() {
  return useConsulta(['portal-historico-evidencias'], async () =>
    exigir<HistoricoEvidencia[]>(await portal.from('meu_historico_evidencias').select('*').order('fim', { ascending: false }).order('id')))
}

/** Mapa de status do histórico para o parceiro (a suspeita já chega como "enviada"). */
export const STATUS_PARCEIRO_EV: Record<string, { rotulo: string; tom: Tom }> = {
  pendente: { rotulo: tr('Falta enviar', 'Not sent yet'), tom: 'atencao' },
  enviada: { rotulo: tr('Em análise', 'Under review'), tom: 'info' },
  validada: { rotulo: tr('Aceita', 'Accepted'), tom: 'ok' },
  ajuste: { rotulo: tr('Refazer', 'Redo'), tom: 'atencao' },
  recusada: { rotulo: tr('Não aceita', 'Not accepted'), tom: 'critico' },
}

export const QUEM_PARCEIRO: Record<string, string> = { C: tr('Você', 'You'), V: tr('Seu vendedor', 'Your sales rep'), S: tr('Automático', 'Automatic') }

export interface Solicitacao {
  id: number; codigo: string; tipo_verba: string; nf: string; valor_solicitado: number; valor_aceito: number; status: string
  aberto_em: string; fechado_em: string | null; motivo_parceiro: string | null; prazo_resposta: string | null
  validado_em: string | null; descricao_parceiro: string | null; data_nf: string | null
  contestacao_ate: string | null; contestado_em: string | null; nc_numero: string | null; nc_emissao: string | null; nc_valor: number | null
}
export interface AnexoSolicitacao { id: number; claim_id: number; codigo: string; item: string; arquivo_path: string | null; enviado_em: string | null; status: string }

export function useSolicitacoes() {
  return useConsulta(['portal-solicitacoes'], async () => {
    const [s, a] = await Promise.all([
      portal.from('minhas_solicitacoes').select('*').order('aberto_em', { ascending: false }),
      portal.from('meus_anexos_solicitacao').select('*').order('id'),
    ])
    return { solicitacoes: exigir<Solicitacao[]>(s), anexos: exigir<AnexoSolicitacao[]>(a) }
  })
}

/** Tamanho máximo de arquivo enviado pelo portal (constante única para todas as telas). */
export const LIMITE_ARQUIVO_MB = 10
export const LIMITE_ARQUIVO_BYTES = LIMITE_ARQUIVO_MB * 1024 * 1024
/** Formatos aceitos nos envios do portal. */
export const TIPOS_ARQUIVO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const
export const TEXTO_FORMATOS = tr(`JPG, PNG, WEBP ou PDF até ${LIMITE_ARQUIVO_MB} MB`, `JPG, PNG, WEBP, or PDF up to ${LIMITE_ARQUIVO_MB} MB`)

export function nomeSeguro(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60)
}

export interface NovaSolicitacao { tipo: string; nf: string; dataNf: string; valor: number; descricao: string }

export async function abrirSolicitacao(n: NovaSolicitacao): Promise<{ codigo: string; cliente_id: number; itens: string[] }> {
  const { data, error } = await supabase.rpc('fn_f5_abrir_solicitacao', {
    p_tipo: n.tipo, p_nf: n.nf, p_data_nf: n.dataNf, p_valor: n.valor, p_descricao: n.descricao,
  })
  if (error) throw new Error(error.message)
  return data as { codigo: string; cliente_id: number; itens: string[] }
}

export async function anexarArquivo(clienteId: number, codigo: string, item: string, arquivo: File): Promise<string> {
  const caminho = `${clienteId}/${codigo}/${Date.now()}-${nomeSeguro(arquivo.name)}`
  const up = await supabase.storage.from('evidencias').upload(caminho, arquivo, { contentType: arquivo.type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  const { data, error } = await supabase.rpc('fn_f5_anexar_solicitacao', { p_codigo: codigo, p_item: item, p_caminho: caminho })
  if (error) {
    // sem o registro do anexo, o arquivo enviado ficaria órfão no bucket: remove antes de devolver o erro
    const rem = await supabase.storage.from('evidencias').remove([caminho])
    if (rem.error) console.warn('Arquivo órfão não removido', caminho, rem.error.message)
    throw new Error(error.message)
  }
  return data as string
}

