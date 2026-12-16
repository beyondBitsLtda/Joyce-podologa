/**
 * Avisos para o WhatsApp: monta a arte e manda para o status ou para um
 * contato.
 *
 * O fluxo é o do celular, que é onde a clínica publica: escolher o tipo de
 * aviso, ajustar o texto, escolher o fundo e tocar em Compartilhar. A folha
 * de compartilhamento do próprio aparelho abre, a pessoa escolhe o WhatsApp
 * e, lá, "Meu status" ou uma conversa. O sistema não fala com o WhatsApp:
 * entrega a imagem pronta a quem fala.
 *
 * Nada aqui é dado de paciente. O formulário fica guardado no aparelho
 * (localStorage) para a pessoa poder voltar mais tarde, riscar o horário que
 * acabou de ser reservado e publicar de novo — que é exatamente o que a
 * clínica fazia à mão, com um X vermelho por cima da imagem.
 */

import { h, montar, debounce } from '../lib/dom.js';
import { config } from '../config.js';
import { mascaraTelefone, soDigitos } from '../lib/format.js';
import {
  FORMATOS,
  MODELOS,
  LIMITES,
  estadoInicial,
  mesclarComPadrao,
  hojeISO,
  jaPassou,
  normalizarHora,
  proximoDiaDeAtendimento,
  nomeDoArquivo,
  descreverAviso,
  infoDoDia,
} from '../domain/avisos.js';
import { FUNDOS, FUNDOS_POR_ID, caminhoDaFoto, caminhoDaMiniatura } from '../data/avisos.fundos.js';
import { desenharAviso, prepararFontes, carregarImagem, paraArquivo } from '../lib/arte-aviso.js';
import {
  iconeAvisos,
  iconeAgenda,
  iconeRelogio,
  iconeCompartilhar,
  iconeBaixar,
  iconeCopiar,
} from '../components/icons.js';

/** Chave no localStorage. Versionada para poder invalidar. */
const CHAVE = 'avisos.v1';

const ICONE_DO_MODELO = { aviso: iconeAvisos, prazo: iconeAgenda, horarios: iconeRelogio };

function carregarEstado(hoje) {
  const padrao = estadoInicial(hoje);
  padrao.whatsapp = soDigitos(config.clinica.whatsapp).slice(0, 11);

  let salvo = null;
  try {
    salvo = JSON.parse(localStorage.getItem(CHAVE));
  } catch {
    // JSON quebrado: começa do padrão.
  }

  const estado = mesclarComPadrao(salvo, padrao);
  if (!FUNDOS_POR_ID[estado.fundo]) estado.fundo = padrao.fundo;
  return estado;
}

/**
 * O que o aparelho sabe fazer com a imagem.
 *
 * `canShare` com arquivo é o teste que importa: há navegador com
 * `navigator.share` que só compartilha link e texto, e lá o botão abriria a
 * folha sem a imagem.
 */
function capacidades() {
  const nav = window.navigator;
  let compartilhar = false;
  try {
    const teste = new File([''], 'teste.jpg', { type: 'image/jpeg' });
    compartilhar = Boolean(nav.canShare?.({ files: [teste] }));
  } catch {
    compartilhar = false;
  }

  return {
    compartilhar,
    copiar: Boolean(window.ClipboardItem && nav.clipboard?.write),
  };
}

export function viewAvisos({ mostrarToast }) {
  const hoje = hojeISO();
  const estado = carregarEstado(hoje);
  const pode = capacidades();

  const salvar = debounce(() => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(estado));
    } catch {
      // Armazenamento cheio ou bloqueado: a tela funciona, só não lembra.
    }
  }, 400);

  const fundoAtual = () => FUNDOS_POR_ID[estado.fundo] ?? FUNDOS[0];
  const dados = () => estado.dados[estado.modelo];

  // ---------------------------------------------------------------------------
  // Prévia
  // ---------------------------------------------------------------------------

  const canvas = h('canvas', { class: 'avisos__tela', role: 'img', width: 1080, height: 1920 });
  const moldura = h('div', { class: 'avisos__moldura' }, canvas);
  const alertasEl = h('div', { class: 'avisos__alertas', 'aria-live': 'polite' });

  let foto = { id: null, img: null };
  let buscando = null;
  let versao = 0;
  let pronto = null;
  let quadro = 0;
  let ocupado = false;

  function montarAviso() {
    return {
      modelo: estado.modelo,
      formato: estado.formato,
      fundo: fundoAtual(),
      dados: estado.dados,
      whatsapp: estado.whatsapp,
      clinica: config.clinica.nome,
    };
  }

  /** Um desenho por quadro, por mais que a pessoa digite rápido. */
  function agendarArte() {
    if (quadro) return;
    quadro = requestAnimationFrame(() => {
      quadro = 0;
      desenharArte();
    });
  }

  function fotoPendente() {
    const fundo = fundoAtual();
    return fundo.tipo === 'foto' && foto.id !== fundo.id;
  }

  function desenharArte() {
    const fundo = fundoAtual();
    if (fotoPendente()) buscarFoto(fundo);

    const imagem = fundo.tipo === 'foto' && foto.id === fundo.id ? foto.img : null;
    desenharAviso(canvas, montarAviso(), { imagem });

    moldura.dataset.formato = estado.formato;
    canvas.setAttribute('aria-label', `Prévia do aviso. ${descreverAviso(montarAviso())}`);

    versao += 1;
    pronto = null;
    prepararArquivo();
    desenharAlertas();
  }

  function buscarFoto(fundo) {
    if (buscando === fundo.id) return;
    buscando = fundo.id;

    carregarImagem(caminhoDaFoto(fundo))
      .then((img) => {
        foto = { id: fundo.id, img };
        if (estado.fundo === fundo.id) agendarArte();
      })
      .catch((erro) => mostrarToast(erro.message, 'erro'))
      .finally(() => {
        if (buscando === fundo.id) buscando = null;
      });
  }

  /**
   * Gera o arquivo logo depois de cada desenho, sem esperar o toque.
   *
   * O navegador só abre a folha de compartilhamento logo após um toque — o
   * Safari é o mais rígido. Com o arquivo já pronto, o toque em Compartilhar
   * chama `share` na hora, em vez de esperar a compressão.
   */
  const prepararArquivo = debounce(async () => {
    const v = versao;
    try {
      const arquivo = await paraArquivo(canvas, nomeDoArquivo(estado.modelo, hoje));
      if (v === versao) pronto = { versao: v, arquivo };
    } catch {
      // Gera de novo na hora do toque.
    }
  }, 300);

  function arquivoAtual() {
    if (pronto?.versao === versao) return Promise.resolve(pronto.arquivo);
    return paraArquivo(canvas, nomeDoArquivo(estado.modelo, hoje));
  }

  /** Avisos que evitam publicar errado: data vencida e contato faltando. */
  function desenharAlertas() {
    const d = dados();
    const itens = [];

    if (estado.modelo === 'prazo' && jaPassou(d.data, hoje)) {
      itens.push('A data deste aviso já passou.');
    }
    if (estado.modelo === 'horarios' && d.dias.some((dia) => jaPassou(dia.data, hoje))) {
      itens.push('Há dia na lista que já passou. Confira antes de enviar.');
    }
    if (!soDigitos(estado.whatsapp) || soDigitos(estado.whatsapp).length < 10) {
      itens.push('Sem o WhatsApp completo, a arte sai sem o contato no rodapé.');
    }

    montar(
      alertasEl,
      ...itens.map((t) => h('p', { class: 'faixa faixa--aviso avisos__alerta' }, t))
    );
  }

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  async function compartilhar() {
    if (ocupado) return;
    if (fotoPendente()) {
      mostrarToast('A foto de fundo ainda está carregando. Tente de novo em um instante.');
      return;
    }

    ocupado = true;
    try {
      const arquivo = await arquivoAtual();
      await window.navigator.share({ files: [arquivo] });
    } catch (erro) {
      // Fechar a folha sem escolher nada não é erro.
      if (erro?.name === 'AbortError') return;
      // O toque "expirou" enquanto a imagem era gerada. Agora ela está
      // pronta, e o próximo toque abre na hora.
      if (erro?.name === 'NotAllowedError') {
        mostrarToast('Toque em Compartilhar de novo — a imagem já está pronta.');
        return;
      }
      mostrarToast('Não foi possível abrir o compartilhamento. Use "Baixar imagem".', 'erro');
    } finally {
      ocupado = false;
    }
  }

  async function baixar() {
    if (ocupado) return;
    if (fotoPendente()) {
      mostrarToast('A foto de fundo ainda está carregando. Tente de novo em um instante.');
      return;
    }

    ocupado = true;
    try {
      const arquivo = await arquivoAtual();
      const url = URL.createObjectURL(arquivo);
      const link = h('a', { href: url, download: arquivo.name, style: { display: 'none' } });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      mostrarToast('Imagem salva. No WhatsApp, envie pela galeria ou pelo clipe de anexo.');
    } catch {
      mostrarToast('Não foi possível gerar a imagem.', 'erro');
    } finally {
      ocupado = false;
    }
  }

  async function copiar() {
    if (fotoPendente()) {
      mostrarToast('A foto de fundo ainda está carregando. Tente de novo em um instante.');
      return;
    }

    try {
      // A área de transferência só aceita PNG. A promessa vai direto para o
      // ClipboardItem: o Safari recusa a escrita se ela vier depois de um await.
      const png = paraArquivo(canvas, nomeDoArquivo(estado.modelo, hoje, 'png'), 'image/png');
      await window.navigator.clipboard.write([new window.ClipboardItem({ 'image/png': png })]);
      mostrarToast('Imagem copiada. Cole numa conversa do WhatsApp Web com Ctrl+V.');
    } catch {
      mostrarToast('Não foi possível copiar. Use "Baixar imagem".', 'erro');
    }
  }

  function botoesDeAcao({ compacto = false } = {}) {
    const principal = pode.compartilhar
      ? h(
          'button',
          { type: 'button', class: 'btn btn--primario btn--grande avisos__principal', onclick: compartilhar },
          iconeCompartilhar(),
          'Compartilhar'
        )
      : h(
          'button',
          { type: 'button', class: 'btn btn--primario btn--grande avisos__principal', onclick: baixar },
          iconeBaixar(),
          'Baixar imagem'
        );

    const secundarios = [];
    if (pode.compartilhar) {
      secundarios.push(
        h(
          'button',
          {
            type: 'button',
            class: ['btn btn--secundario', compacto && 'btn--redondo avisos__icone'],
            onclick: baixar,
            'aria-label': 'Baixar imagem',
            title: 'Baixar imagem',
          },
          iconeBaixar(),
          compacto ? null : 'Baixar'
        )
      );
    }
    if (pode.copiar && !compacto) {
      secundarios.push(
        h(
          'button',
          { type: 'button', class: 'btn btn--secundario', onclick: copiar },
          iconeCopiar(),
          'Copiar'
        )
      );
    }

    return [principal, ...secundarios];
  }

  // ---------------------------------------------------------------------------
  // Formulário
  // ---------------------------------------------------------------------------

  /** Mudou só o conteúdo: redesenha a arte, não o formulário (o foco fica). */
  function aoDigitar() {
    salvar();
    agendarArte();
  }

  function secao(numero, titulo, extra, ...filhos) {
    const id = `avisos-secao-${numero}`;
    return h(
      'section',
      { class: 'cartao avisos__secao', 'aria-labelledby': id },
      h(
        'div',
        { class: 'avisos__secao-topo' },
        h('h2', { id, class: 'avisos__secao-titulo' }, h('span', { class: 'avisos__passo' }, numero), titulo),
        extra
      ),
      ...filhos
    );
  }

  function campoTexto({ id, rotulo, valor, max, area = false, dica, aoMudar }) {
    const idCampo = `aviso-${id}`;
    const props = {
      id: idCampo,
      class: ['entrada', area && 'entrada--area avisos__area'],
      value: valor ?? '',
      maxlength: max,
      autocomplete: 'off',
      oninput: (e) => {
        aoMudar(e.target.value);
        aoDigitar();
      },
    };

    return h(
      'div',
      { class: 'campo' },
      h('label', { class: 'campo__rotulo', for: idCampo }, rotulo),
      area ? h('textarea', { ...props, rows: 2 }) : h('input', { ...props, type: 'text' }),
      dica ? h('span', { class: 'campo__dica' }, dica) : null
    );
  }

  // --- 1. Tipo ---------------------------------------------------------------

  const modelosEl = h('div', { class: 'avisos-modelos', role: 'radiogroup', 'aria-label': 'Tipo de aviso' });

  function desenharModelos() {
    montar(
      modelosEl,
      ...MODELOS.map((m) =>
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            class: 'avisos-modelo',
            'aria-checked': String(m.id === estado.modelo),
            onclick: () => {
              if (m.id === estado.modelo) return;
              estado.modelo = m.id;
              desenharModelos();
              desenharTexto();
              aoDigitar();
            },
          },
          h('span', { class: 'avisos-modelo__icone' }, ICONE_DO_MODELO[m.id]({ tamanho: 20 })),
          h('span', { class: 'avisos-modelo__nome' }, m.nome),
          h('span', { class: 'avisos-modelo__detalhe' }, m.detalhe)
        )
      )
    );
  }

  // --- 2. Texto --------------------------------------------------------------

  const textoEl = h('div', { class: 'avisos__campos' });

  function desenharTexto() {
    const d = dados();
    const campos = [
      campoTexto({
        id: 'chamada',
        rotulo: 'Chamada',
        valor: d.chamada,
        max: LIMITES.chamada,
        dica: 'A etiqueta pequena acima do título. Pode deixar vazia.',
        aoMudar: (v) => (d.chamada = v),
      }),
      campoTexto({
        id: 'titulo',
        rotulo: 'Título',
        valor: d.titulo,
        max: LIMITES.titulo,
        area: true,
        dica: 'Use Enter para quebrar a linha onde quiser.',
        aoMudar: (v) => (d.titulo = v),
      }),
    ];

    if (estado.modelo === 'prazo') campos.push(campoData(d));
    if (estado.modelo === 'horarios') campos.push(editorDeDias(d));

    campos.push(
      campoTexto({
        id: 'texto',
        rotulo: 'Texto de apoio',
        valor: d.texto,
        max: LIMITES.texto,
        area: true,
        aoMudar: (v) => (d.texto = v),
      })
    );

    montar(textoEl, ...campos);
  }

  function campoData(d) {
    return h(
      'div',
      { class: 'campo' },
      h('label', { class: 'campo__rotulo', for: 'aviso-data' }, 'Último dia de atendimento'),
      h('input', {
        id: 'aviso-data',
        type: 'date',
        class: 'entrada',
        value: d.data ?? '',
        onchange: (e) => {
          if (!infoDoDia(e.target.value)) return;
          d.data = e.target.value;
          aoDigitar();
        },
      })
    );
  }

  // --- Horários --------------------------------------------------------------

  const diasEl = h('div', { class: 'dias' });

  function editorDeDias(d) {
    desenharDias(d);
    return h(
      'div',
      { class: 'campo' },
      h('span', { class: 'campo__rotulo' }, 'Dias e horários'),
      h(
        'span',
        { class: 'campo__dica' },
        'Toque num horário para marcar como reservado — ele sai riscado na arte.'
      ),
      diasEl
    );
  }

  /**
   * Redesenha a lista de dias e devolve o foco ao controle equivalente.
   * Sem isso, quem navega pelo teclado perde o lugar a cada toque.
   */
  function mudarDias(d, focar) {
    desenharDias(d);
    aoDigitar();
    if (focar) diasEl.querySelector(focar)?.focus();
  }

  function desenharDias(d) {
    const itens = d.dias.map((dia, i) => {
      const info = infoDoDia(dia.data);
      const passou = jaPassou(dia.data, hoje);
      const cheio = dia.horarios.length >= LIMITES.horariosPorDia;

      const novaHora = h('input', {
        type: 'time',
        class: 'entrada dia__hora',
        step: 900,
        value: horaSeguinte(dia.horarios),
        'aria-label': `Novo horário ${info ? `para ${info.ddmm}` : ''}`,
        disabled: cheio,
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            adicionarHora(d, i, novaHora.value);
          }
        },
      });

      return h(
        'div',
        { class: ['dia', passou && 'dia--passou'], dataset: { dia: String(i) } },
        h(
          'div',
          { class: 'dia__topo' },
          h('input', {
            type: 'date',
            class: 'entrada dia__data',
            value: dia.data,
            'aria-label': `Data do ${i + 1}º dia`,
            onchange: (e) => {
              if (!infoDoDia(e.target.value)) return;
              dia.data = e.target.value;
              mudarDias(d, `[data-dia="${i}"] .dia__data`);
            },
          }),
          h('span', { class: 'dia__semana' }, info ? info.semana : ''),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn--texto dia__remover',
              disabled: d.dias.length <= 1,
              onclick: () => {
                d.dias.splice(i, 1);
                mudarDias(d, '.dias__adicionar');
              },
            },
            'Remover dia'
          )
        ),
        passou ? h('span', { class: 'dia__aviso' }, 'Este dia já passou.') : null,
        h(
          'div',
          { class: 'dia__horarios' },
          ...dia.horarios.map((item, j) =>
            h(
              'span',
              { class: ['horario', item.preenchido && 'horario--preenchido'] },
              h(
                'button',
                {
                  type: 'button',
                  class: 'horario__alternar',
                  'aria-pressed': String(item.preenchido),
                  'aria-label': `${item.hora}, ${item.preenchido ? 'reservado' : 'livre'}`,
                  dataset: { hora: item.hora },
                  onclick: () => {
                    item.preenchido = !item.preenchido;
                    mudarDias(d, `[data-dia="${i}"] [data-hora="${item.hora}"]`);
                  },
                },
                item.hora
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'horario__remover',
                  'aria-label': `Remover ${item.hora}`,
                  onclick: () => {
                    dia.horarios.splice(j, 1);
                    mudarDias(d, `[data-dia="${i}"] .dia__hora`);
                  },
                },
                '×'
              )
            )
          ),
          h(
            'span',
            { class: 'dia__novo' },
            novaHora,
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn--secundario dia__incluir',
                disabled: cheio,
                onclick: () => adicionarHora(d, i, novaHora.value),
              },
              '+ Horário'
            )
          )
        )
      );
    });

    montar(
      diasEl,
      ...itens,
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn--secundario dias__adicionar',
          disabled: d.dias.length >= LIMITES.dias,
          onclick: () => {
            const ultimo = d.dias[d.dias.length - 1]?.data;
            const base = ultimo && !jaPassou(ultimo, hoje) ? ultimo : hoje;
            d.dias.push({ data: proximoDiaDeAtendimento(base), horarios: [] });
            mudarDias(d, `[data-dia="${d.dias.length - 1}"] .dia__hora`);
          },
        },
        '+ Adicionar dia'
      )
    );
  }

  function adicionarHora(d, i, valor) {
    const hora = normalizarHora(valor);
    if (!hora) {
      mostrarToast('Escolha um horário válido.', 'erro');
      return;
    }

    const dia = d.dias[i];
    if (dia.horarios.some((x) => x.hora === hora)) {
      mostrarToast(`${hora} já está na lista deste dia.`);
      return;
    }

    dia.horarios.push({ hora, preenchido: false });
    dia.horarios.sort((a, b) => a.hora.localeCompare(b.hora));
    mudarDias(d, `[data-dia="${i}"] .dia__hora`);
  }

  /** Sugere a hora cheia seguinte ao último horário do dia. */
  function horaSeguinte(horarios) {
    const ultimo = horarios[horarios.length - 1]?.hora;
    if (!ultimo) return '09:00';
    const proxima = Math.min(Number(ultimo.slice(0, 2)) + 1, 23);
    return `${String(proxima).padStart(2, '0')}:00`;
  }

  // --- 3. Fundo --------------------------------------------------------------

  const fundosEl = h(
    'div',
    { class: 'avisos-fundos', role: 'radiogroup', 'aria-label': 'Fundo' },
    ...FUNDOS.map((f) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: ['avisos-fundo', `avisos-fundo--${f.tipo}`],
          'aria-checked': String(f.id === estado.fundo),
          'aria-label': f.nome,
          title: f.nome,
          dataset: { fundo: f.id },
          onclick: () => {
            estado.fundo = f.id;
            for (const b of fundosEl.children) {
              b.setAttribute('aria-checked', String(b.dataset.fundo === f.id));
            }
            aoDigitar();
          },
        },
        f.tipo === 'foto'
          ? h('img', {
              src: caminhoDaMiniatura(f),
              alt: '',
              width: 240,
              height: 320,
              loading: 'lazy',
              decoding: 'async',
            })
          : h('span', { class: 'avisos-fundo__rotulo' }, f.nome)
      )
    )
  );

  // --- 4. Formato ------------------------------------------------------------

  const formatosEl = h(
    'div',
    { class: 'abas avisos-formatos', role: 'radiogroup', 'aria-label': 'Formato' },
    ...Object.values(FORMATOS).map((f) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: 'aba avisos-formato',
          'aria-checked': String(f.id === estado.formato),
          dataset: { formato: f.id },
          onclick: () => {
            estado.formato = f.id;
            for (const b of formatosEl.children) {
              b.setAttribute('aria-checked', String(b.dataset.formato === f.id));
            }
            aoDigitar();
          },
        },
        h('span', { class: 'avisos-formato__nome' }, f.rotulo),
        h('span', { class: 'avisos-formato__detalhe' }, f.detalhe)
      )
    )
  );

  // --- 5. Contato ------------------------------------------------------------

  const contatoEl = h(
    'div',
    { class: 'campo' },
    h('label', { class: 'campo__rotulo', for: 'aviso-whatsapp' }, 'WhatsApp para agendamento'),
    h('input', {
      id: 'aviso-whatsapp',
      type: 'tel',
      inputmode: 'tel',
      class: 'entrada',
      autocomplete: 'off',
      placeholder: '(31) 90000-0000',
      value: mascaraTelefone(estado.whatsapp),
      oninput: (e) => {
        e.target.value = mascaraTelefone(e.target.value);
        estado.whatsapp = soDigitos(e.target.value);
        aoDigitar();
      },
    }),
    h('span', { class: 'campo__dica' }, 'Vai no rodapé da arte. Fica guardado neste aparelho.')
  );

  // ---------------------------------------------------------------------------
  // Montagem
  // ---------------------------------------------------------------------------

  desenharModelos();
  desenharTexto();

  const restaurar = h(
    'button',
    {
      type: 'button',
      class: 'btn btn--link',
      onclick: () => {
        estado.dados[estado.modelo] = estadoInicial(hoje).dados[estado.modelo];
        desenharTexto();
        aoDigitar();
      },
    },
    'Restaurar exemplo'
  );

  const formulario = h(
    'div',
    { class: 'avisos__form' },
    secao('1', 'Tipo de aviso', null, modelosEl),
    secao('2', 'Texto', restaurar, textoEl),
    secao('3', 'Fundo', null, fundosEl),
    secao('4', 'Formato', null, formatosEl),
    secao('5', 'Contato', null, contatoEl)
  );

  const previa = h(
    'div',
    { class: 'avisos__previa' },
    moldura,
    alertasEl,
    h('div', { class: 'avisos__acoes so-desktop' }, ...botoesDeAcao()),
    h(
      'p',
      { class: 'avisos__dica' },
      pode.compartilhar
        ? 'Toque em Compartilhar, escolha o WhatsApp e depois "Meu status" ou a conversa.'
        : 'Baixe a imagem e envie pelo WhatsApp. No computador, também dá para copiar e colar (Ctrl+V) no WhatsApp Web.'
    )
  );

  // Desenha já com o que houver e de novo quando a Poppins chegar — a
  // prévia não fica em branco esperando a fonte.
  agendarArte();
  prepararFontes().then(agendarArte);

  return h(
    'div',
    { class: 'rolagem area-rolavel' },
    h(
      'div',
      { class: 'conteudo' },
      h(
        'div',
        { class: 'cabecalho-pagina' },
        h(
          'div',
          { class: 'saudacao' },
          h('span', { class: 'saudacao__linha' }, 'Divulgação'),
          h('h1', null, 'Avisos para o WhatsApp'),
          h(
            'span',
            { class: 'avisos__subtitulo' },
            'Monte a arte com a identidade da clínica e envie para o status ou para um contato.'
          )
        )
      ),
      h('div', { class: 'avisos' }, formulario, previa),
      // No celular, o botão acompanha a rolagem: o formulário é longo, e
      // voltar ao topo para compartilhar é o tipo de atrito que faz desistir.
      h('div', { class: 'avisos__barra so-mobile' }, ...botoesDeAcao({ compacto: true }))
    )
  );
}
