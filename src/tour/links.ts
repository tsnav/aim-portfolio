/** Links públicos e autoria do projeto. Um link nulo some da tela. */
import { tr } from '@/lib/idioma'

/** Estudo de caso no idioma ativo: `case-study/` em inglês, `estudo-de-caso/` em português. */
export const LINK_ESTUDO_DE_CASO: string | null = `${import.meta.env.BASE_URL}${tr('estudo-de-caso/', 'case-study/')}`
export const LINK_REPOSITORIO: string | null = 'https://github.com/tsnav/aim-portfolio'
/** Quem fez o projeto, mostrado nas boas-vindas e no cartão final. */
export const AUTORIA: string | null = tr(
  'Projeto de portfólio de Thales Navarro, com desenho do produto, regras comerciais e modelagem de ROI.',
  'Portfolio project by Thales Navarro, covering product design, commercial rules and ROI modeling.',
)
export const LINK_SITE_AUTOR: string | null = 'https://thalesnavarro.com'
