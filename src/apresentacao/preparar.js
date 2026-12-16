/**
 * O gatilho da apresentação.
 *
 * Este arquivo é o ÚNICO da apresentação que entra no pacote principal, e por
 * isso é mínimo: fora da aba da apresentação ele só lê um parâmetro da URL e
 * sai do caminho. O resto (simulador, roteiro, motor e dados fictícios) vem
 * por import dinâmico, num pedaço separado que ninguém baixa sem pedir.
 *
 * ORDEM DE CARGA — é a regra que decide tudo. Precisa rodar ANTES de
 * lib/supabase.js existir, por duas razões:
 *
 *   1. a sessão falsa tem que estar no localStorage antes de o cliente
 *      Supabase ler o armazenamento, senão a apresentação abre no login;
 *   2. o `fetch` tem que estar trocado antes da primeira consulta, senão a
 *      primeira tela aparece com dados de produção.
 *
 * Por isso o import dele é a PRIMEIRA linha de main.js. Módulo importado
 * depois avaliaria depois, e as duas garantias acima cairiam.
 */

// sessionStorage, e com chave própria: a apresentação não pode encostar na
// sessão real, que mora em localStorage e vale para todas as abas.
const CHAVE_SESSAO = 'joyce-podologa.apresentacao';
const PERFIL_ID = '11111111-1111-1111-1111-111111111111';

const CAMINHOS_SUPABASE = ['/rest/v1/', '/auth/v1/', '/storage/v1/', '/functions/v1/'];

/** Pediram a apresentação guiada pela URL? */
export const comRoteiro = (() => {
  try {
    return new URLSearchParams(window.location.search).has('apresentacao');
  } catch {
    return false;
  }
})();

// -----------------------------------------------------------------------------
// Modo de teste — SÓ em `npm run dev`
// -----------------------------------------------------------------------------
//
// O `.env` de desenvolvimento aponta para o Supabase de PRODUÇÃO, com
// prontuário de verdade. Testar o sistema na máquina de quem desenvolve não
// pode exigir uma conta lá. O login abaixo liga o mesmo servidor simulado da
// apresentação, sem o roteiro: dados fictícios, nada sai do navegador.
//
// `import.meta.env.DEV` vira `false` no build, e tudo que depende dele some do
// pacote publicado — inclusive o e-mail e a senha. Na produção este login não
// existe.

export const LOGIN_DE_TESTE = import.meta.env.DEV
  ? { email: 'teste@podaris.local', senha: 'podaris123' }
  : null;

const CHAVE_TESTE = 'joyce-podologa.modo-teste';

/**
 * Esta aba está no modo de teste? Mora no sessionStorage: vale só para a aba
 * e acaba quando ela fecha (ou ao sair da conta, ver app.js).
 */
export const emTeste =
  import.meta.env.DEV &&
  !comRoteiro &&
  (() => {
    try {
      return window.sessionStorage.getItem(CHAVE_TESTE) === '1';
    } catch {
      return false;
    }
  })();

/** Liga o modo de teste e recarrega: o fetch precisa ser trocado antes do boot. */
export function entrarEmModoTeste() {
  if (!import.meta.env.DEV) return;
  window.sessionStorage.setItem(CHAVE_TESTE, '1');
  window.location.assign('/inicio');
}

/** Desliga o modo de teste. A próxima carga já fala com o servidor de verdade. */
export function encerrarModoTeste() {
  window.sessionStorage.removeItem(CHAVE_TESTE);
  window.sessionStorage.removeItem(CHAVE_SESSAO);
}

/** Esta aba fala com o servidor simulado (apresentação ou modo de teste)? */
export const apresentando = comRoteiro || emTeste;

/** Promessa do módulo pesado. O motor espera por ela antes de desenhar. */
export let carregado = null;

if (apresentando) {
  semearSessao();
  carregado = import('./simulador.js');
  trocarFetch();
}

if (emTeste) marcarModoTeste();

/** Selo fixo na tela: ninguém confunde os dados fictícios com os da clínica. */
function marcarModoTeste() {
  const selo = document.createElement('div');
  selo.textContent = 'Modo de teste · dados fictícios';
  selo.setAttribute('role', 'status');
  Object.assign(selo.style, {
    position: 'fixed',
    top: '8px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '9999',
    pointerEvents: 'none',
    padding: '4px 12px',
    borderRadius: '999px',
    background: '#13291E',
    color: '#FFFFFF',
    font: '500 12px/1.4 Poppins, system-ui, sans-serif',
    boxShadow: '0 2px 8px rgba(0,0,0,.2)',
  });
  document.body.append(selo);
}

/**
 * Põe uma sessão no armazenamento para o app abrir já autenticado.
 *
 * Não é um login de verdade e não vale nada no servidor: o token é a palavra
 * "apresentacao". Quem valida isso é o simulador, que responde a tudo sem
 * olhar o token — e no Supabase de verdade este token seria recusado na hora.
 */
function semearSessao() {
  try {
    window.sessionStorage.setItem(
      CHAVE_SESSAO,
      JSON.stringify({
        access_token: 'apresentacao',
        token_type: 'bearer',
        expires_in: 86400,
        expires_at: Math.floor(Date.now() / 1000) + 86400,
        refresh_token: 'apresentacao',
        user: {
          id: PERFIL_ID,
          aud: 'authenticated',
          role: 'authenticated',
          email: 'joyce@exemplo.com',
          app_metadata: {},
          user_metadata: { full_name: 'Joyce Freitas' },
          created_at: new Date().toISOString(),
        },
      })
    );
  } catch {
    // Armazenamento bloqueado (janela anônima com cookies desligados): a
    // apresentação abre no login em vez de quebrar.
  }
}

/**
 * Corta a rede para o Supabase.
 *
 * A troca é síncrona, mas o atendimento é assíncrono: o wrapper espera o
 * módulo do simulador chegar. Dá certo porque `fetch` já devolve promessa —
 * ninguém percebe a diferença, e nenhuma chamada escapa pela janela entre o
 * primeiro paint e o import resolver.
 *
 * O que não for Supabase (fontes, ViaCEP) continua indo para a rede.
 */
function trocarFetch() {
  const real = window.fetch.bind(window);

  window.fetch = async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : (entrada?.url ?? String(entrada));

    let caminho = '';
    try {
      caminho = new URL(url, window.location.origin).pathname;
    } catch {
      return real(entrada, init);
    }

    if (!CAMINHOS_SUPABASE.some((c) => caminho.includes(c))) return real(entrada, init);

    const { responder } = await carregado;

    // Request já construído (o SDK às vezes manda um): o corpo e o método
    // moram nele, não em `init`.
    const pedido =
      entrada instanceof Request
        ? { method: entrada.method, headers: entrada.headers, body: await entrada.clone().text() }
        : init;

    const resposta = await responder(url, pedido);
    return resposta ?? real(entrada, init);
  };
}
