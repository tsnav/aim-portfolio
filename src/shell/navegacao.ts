/** Mapa do menu lateral (versão de portfólio): só as telas do tour; o Layout esconde o que o perfil não abre. */
import {
  BarChart3, CheckSquare, Home, Paperclip, ShieldCheck, Users, Wallet, type LucideIcon,
} from 'lucide-react'

export interface ItemMenu {
  rotulo: string
  para: string
  icone: LucideIcon
  sub?: { rotulo: string; para: string }[]
  contador?: 'pendencias'
}

export const MENU: ItemMenu[][] = [
  [
    { rotulo: 'Início', para: '/inicio', icone: Home },
    { rotulo: 'Pendências', para: '/pendencias', icone: CheckSquare, contador: 'pendencias' },
    { rotulo: 'Cliente 360', para: '/clientes', icone: Users },
  ],
  [
    {
      rotulo: 'Verbas', para: '/verbas', icone: Wallet,
      sub: [
        { rotulo: 'Carteira', para: '/verbas/carteira' },
        { rotulo: 'Campanhas', para: '/verbas/campanhas' },
        { rotulo: 'Ações', para: '/verbas/acoes' },
        { rotulo: 'ROI histórico', para: '/verbas/roi' },
        { rotulo: 'Por vendedor', para: '/verbas/vendedores' },
        { rotulo: 'Prebates e clawback', para: '/verbas/prebates' },
      ],
    },
  ],
  [
    { rotulo: 'Evidências', para: '/evidencias', icone: Paperclip },
    { rotulo: 'Gross-to-Net', para: '/gtn/cascata', icone: BarChart3 },
    { rotulo: 'Auditoria', para: '/auditoria/riscos', icone: ShieldCheck },
  ],
]

export const DESTINOS: { rotulo: string; para: string }[] = [
  { rotulo: 'Início', para: '/inicio' },
  { rotulo: 'Pendências', para: '/pendencias' },
  { rotulo: 'Cliente 360', para: '/clientes' },
  ...(MENU[1][0].sub ?? []).map((s) => ({ rotulo: `Verbas / ${s.rotulo}`, para: s.para })),
  { rotulo: 'Evidências', para: '/evidencias' },
  { rotulo: 'Gross-to-Net', para: '/gtn/cascata' },
  { rotulo: 'Auditoria / Riscos', para: '/auditoria/riscos' },
]
