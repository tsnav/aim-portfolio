/** Mapa do menu lateral (versão de portfólio): só as telas do tour; o Layout esconde o que o perfil não abre. */
import {
  BarChart3, CheckSquare, Home, Paperclip, ShieldCheck, Users, Wallet, type LucideIcon,
} from 'lucide-react'
import { tr } from '@/lib/idioma'

export interface ItemMenu {
  rotulo: string
  para: string
  icone: LucideIcon
  sub?: { rotulo: string; para: string }[]
  contador?: 'pendencias'
}

export const MENU: ItemMenu[][] = [
  [
    { rotulo: tr('Início', 'Home'), para: '/inicio', icone: Home },
    { rotulo: tr('Pendências', 'Inbox'), para: '/pendencias', icone: CheckSquare, contador: 'pendencias' },
    { rotulo: tr('Cliente 360', 'Customer 360'), para: '/clientes', icone: Users },
  ],
  [
    {
      rotulo: tr('Verbas', 'Trade spend'), para: '/verbas', icone: Wallet,
      sub: [
        { rotulo: tr('Carteira', 'Allowance wallet'), para: '/verbas/carteira' },
        { rotulo: tr('Campanhas', 'Campaigns'), para: '/verbas/campanhas' },
        { rotulo: tr('Ações', 'Actions'), para: '/verbas/acoes' },
        { rotulo: tr('ROI histórico', 'ROI history'), para: '/verbas/roi' },
        { rotulo: tr('Por vendedor', 'By sales rep'), para: '/verbas/vendedores' },
        { rotulo: tr('Prebates e clawback', 'Prebates & clawback'), para: '/verbas/prebates' },
      ],
    },
  ],
  [
    { rotulo: tr('Evidências', 'Evidence'), para: '/evidencias', icone: Paperclip },
    { rotulo: 'Gross-to-Net', para: '/gtn/cascata', icone: BarChart3 },
    { rotulo: tr('Auditoria', 'Audit'), para: '/auditoria/riscos', icone: ShieldCheck },
  ],
]

export const DESTINOS: { rotulo: string; para: string }[] = [
  { rotulo: tr('Início', 'Home'), para: '/inicio' },
  { rotulo: tr('Pendências', 'Inbox'), para: '/pendencias' },
  { rotulo: tr('Cliente 360', 'Customer 360'), para: '/clientes' },
  ...(MENU[1][0].sub ?? []).map((s) => ({ rotulo: tr(`Verbas / ${s.rotulo}`, `Trade spend / ${s.rotulo}`), para: s.para })),
  { rotulo: tr('Evidências', 'Evidence'), para: '/evidencias' },
  { rotulo: 'Gross-to-Net', para: '/gtn/cascata' },
  { rotulo: tr('Auditoria / Riscos', 'Audit / Risks & anomalies'), para: '/auditoria/riscos' },
]
