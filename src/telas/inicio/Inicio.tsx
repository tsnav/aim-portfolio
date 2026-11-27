/** Início por perfil (versão de portfólio): Diretoria, Vendedor e Finanças (Controller). */
import { usePerfil } from '@/lib/sessao'
import InicioDiretoria from './InicioDiretoria'
import InicioVendedor from './InicioVendedor'
import InicioFinancas from './InicioFinancas'

export default function Inicio() {
  const { papel } = usePerfil()
  if (papel === 'vendedor') return <InicioVendedor />
  if (papel === 'controller') return <InicioFinancas />
  return <InicioDiretoria />
}
