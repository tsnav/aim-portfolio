/**
 * Caminho base do site, sem a barra final: '' na raiz do domínio ou, por exemplo, '/aim' quando o build
 * é feito com `npm run build -- --base=/aim/`. Usado nas rotas e nos links montados fora do React Router.
 */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')
