/**
 * Avisos para o WhatsApp — as regras, sem desenho.
 *
 * A clínica avisa as pacientes pelo status do WhatsApp: "última semana de
 * atendimento", "atendimento só até sexta", "horários livres amanhã". Antes
 * isso saía de aplicativos de texto sobre cor chapada, cada um de um jeito.
 * Aqui a profissional escolhe o tipo de aviso, escreve o recado e o sistema
 * monta a arte na identidade visual da clínica.
 *
 * Este módulo não sabe que o canvas existe: datas, quebra de linha, limites
 * e o estado do formulário. É o que dá para testar no Node, e é onde mora a
 * parte que costuma dar errado — dia da semana trocado, horário duplicado,
 * texto que não cabe.
 */

import { mascaraTelefone, soDigitos } from '../lib/format.js';

// -----------------------------------------------------------------------------
// Catálogo
// -----------------------------------------------------------------------------

/**
 * Tamanhos de saída, em pixels.
 *
 * Status é 9:16 — o formato do status do WhatsApp e do story. Post é 4:5:
 * numa conversa aparece inteiro sem corte, e serve também ao feed.
 */
export const FORMATOS = {
  status: { id: 'status', rotulo: 'Status', detalhe: 'vertical, tela cheia', largura: 1080, altura: 1920 },
  post: { id: 'post', rotulo: 'Post', detalhe: 'para conversa e feed', largura: 1080, altura: 1350 },
};

/** Os três tipos de aviso que a clínica publica. */
export const MODELOS = [
  { id: 'aviso', nome: 'Aviso', detalhe: 'Recado em destaque' },
  { id: 'prazo', nome: 'Atendimento até', detalhe: 'Último dia antes da pausa' },
  { id: 'horarios', nome: 'Horários livres', detalhe: 'Vagas dos próximos dias' },
];

export const MODELOS_POR_ID = Object.fromEntries(MODELOS.map((m) => [m.id, m]));

/**
 * Tamanho máximo de cada campo.
 *
 * O desenho reduz a fonte até o texto caber, mas há um ponto em que reduzir
 * deixa de ser legível num status visto de relance. O limite está aqui, e não
 * só no `maxlength` do campo, para valer também ao que vem do armazenamento.
 */
export const LIMITES = {
  chamada: 26,
  titulo: 64,
  texto: 110,
  dias: 6,
  horariosPorDia: 8,
};

// -----------------------------------------------------------------------------
// Datas
// -----------------------------------------------------------------------------

const SEMANA = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];
const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * '2026-12-18' → Date em UTC, ou null.
 *
 * UTC de propósito: a data do aviso é um dia do calendário, não um instante.
 * Interpretada no fuso do aparelho, 18/12 à meia-noite vira 17/12 às 21h em
 * qualquer conta que passe por `toISOString`.
 */
function paraDia(iso) {
  const m = ISO.exec(String(iso ?? ''));
  if (!m) return null;

  const [, ano, mes, dia] = m.map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  const existe =
    d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  return existe ? d : null;
}

const paraISO = (d) => d.toISOString().slice(0, 10);

/** Hoje no fuso da clínica, como 'AAAA-MM-DD'. */
export function hojeISO(agora = new Date()) {
  // en-CA formata como AAAA-MM-DD.
  return agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

/** Soma (ou subtrai) dias a uma data ISO. */
export function somarDias(iso, n) {
  const d = paraDia(iso);
  if (!d) return null;
  d.setUTCDate(d.getUTCDate() + n);
  return paraISO(d);
}

/**
 * Tudo o que a arte escreve sobre um dia.
 *
 *   infoDoDia('2026-12-18') → { semana: 'sexta-feira', semanaCurta: 'sex',
 *     dia: '18', mes: 'dezembro', mesCurto: 'dez', ddmm: '18/12' }
 */
export function infoDoDia(iso) {
  const d = paraDia(iso);
  if (!d) return null;

  const dia = String(d.getUTCDate()).padStart(2, '0');
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');

  return {
    semana: SEMANA[d.getUTCDay()],
    semanaCurta: SEMANA_CURTA[d.getUTCDay()],
    dia,
    mes: MESES[d.getUTCMonth()],
    mesCurto: MESES[d.getUTCMonth()].slice(0, 3),
    ddmm: `${dia}/${mes}`,
  };
}

/** '18 de dezembro' */
export function diaPorExtenso(iso) {
  const info = infoDoDia(iso);
  return info ? `${Number(info.dia)} de ${info.mes}` : '';
}

/**
 * Próximo dia de atendimento depois de `iso`. Pula o domingo; sábado conta,
 * porque é dia de agenda cheia em podologia.
 */
export function proximoDiaDeAtendimento(iso) {
  let proximo = somarDias(iso, 1);
  if (proximo && paraDia(proximo).getUTCDay() === 0) proximo = somarDias(proximo, 1);
  return proximo;
}

/** A sexta-feira desta semana — ou a da próxima, se hoje já é fim de semana. */
export function sextaDaSemana(iso) {
  const d = paraDia(iso);
  if (!d) return null;
  const faltam = (5 - d.getUTCDay() + 7) % 7;
  return somarDias(iso, faltam);
}

/** A data já passou? Aviso com dia vencido é o erro mais fácil de publicar. */
export function jaPassou(iso, hoje) {
  return Boolean(paraDia(iso)) && String(iso) < String(hoje);
}

// -----------------------------------------------------------------------------
// Horários
// -----------------------------------------------------------------------------

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** '9:00' → '09:00'; '9h' → '09:00'; inválido → null. */
export function normalizarHora(valor) {
  const txt = String(valor ?? '').trim().toLowerCase().replace('h', ':');
  const m = /^(\d{1,2}):?(\d{2})?$/.exec(txt);
  if (!m) return null;
  const hora = `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
  return HORA.test(hora) ? hora : null;
}

/**
 * Arruma a lista de dias antes de desenhar.
 *
 * Ordena dias e horários, junta o mesmo dia escrito duas vezes e descarta o
 * que não é data nem hora. Um horário digitado duas vezes vira um só — e se
 * uma das cópias estava marcada como reservada, a marca vence: mostrar como
 * livre um horário já ocupado é o erro que gera a conversa constrangedora.
 *
 * @param {Array<{data: string, horarios: Array<{hora: string, preenchido?: boolean}>}>} dias
 */
export function normalizarDias(dias) {
  const porData = new Map();

  for (const dia of Array.isArray(dias) ? dias : []) {
    if (!paraDia(dia?.data)) continue;

    const horarios = porData.get(dia.data) ?? new Map();
    for (const item of Array.isArray(dia.horarios) ? dia.horarios : []) {
      const hora = normalizarHora(item?.hora);
      if (!hora) continue;
      horarios.set(hora, Boolean(horarios.get(hora)) || Boolean(item.preenchido));
    }
    porData.set(dia.data, horarios);
  }

  return [...porData.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, LIMITES.dias)
    .map(([data, horarios]) => ({
      data,
      horarios: [...horarios.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(0, LIMITES.horariosPorDia)
        .map(([hora, preenchido]) => ({ hora, preenchido })),
    }));
}

// -----------------------------------------------------------------------------
// Texto
// -----------------------------------------------------------------------------

/**
 * Quebra um texto em linhas que caibam na largura.
 *
 * Gulosa, palavra a palavra — é o que se espera de um título. Quebra de
 * linha digitada é respeitada: é como a pessoa diz "quero o destaque aqui".
 * Palavra que sozinha não cabe fica numa linha própria; quem resolve é
 * `ajustarTexto`, reduzindo a fonte.
 *
 * @param {string} texto
 * @param {number} largura
 * @param {(trecho: string) => number} medir  largura do trecho, em px
 * @returns {string[]}
 */
export function quebrarLinhas(texto, largura, medir) {
  const linhas = [];

  for (const paragrafo of String(texto ?? '').split('\n')) {
    const palavras = paragrafo.trim().split(/\s+/).filter(Boolean);
    let atual = '';

    for (const palavra of palavras) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (atual && medir(tentativa) > largura) {
        linhas.push(atual);
        atual = palavra;
      } else {
        atual = tentativa;
      }
    }
    if (atual) linhas.push(atual);
  }

  return linhas;
}

/**
 * Quebra com linhas de comprimento parecido — o `text-wrap: balance` do CSS.
 *
 * A quebra gulosa enche a primeira linha e larga o resto na última:
 * "Atendimento apenas / até". Aqui se procura a MENOR largura que ainda dá o
 * mesmo número de linhas, e o texto se reparte por igual:
 * "Atendimento / apenas até".
 */
export function equilibrarLinhas(texto, largura, medir) {
  const linhas = quebrarLinhas(texto, largura, medir);
  if (linhas.length < 2) return linhas;

  let menor = 0;
  let maior = largura;
  // Doze passos de busca binária chegam a 1/4000 da largura — abaixo de um
  // pixel em qualquer arte deste tamanho.
  for (let i = 0; i < 12; i += 1) {
    const meio = (menor + maior) / 2;
    if (quebrarLinhas(texto, meio, medir).length > linhas.length) menor = meio;
    else maior = meio;
  }

  return quebrarLinhas(texto, maior, medir);
}

/**
 * Maior fonte em que o texto cabe na largura e no número de linhas.
 *
 * Desce de `passo` em `passo` a partir de `tamanho`. No mínimo, devolve o que
 * houver — melhor um título apertado que um título sumido. As linhas saem
 * equilibradas.
 *
 * @param {object} args
 * @param {string} args.texto
 * @param {number} args.largura
 * @param {number} args.maxLinhas
 * @param {number} args.tamanho   ponto de partida, em px
 * @param {number} args.minimo
 * @param {(trecho: string, tamanho: number) => number} args.medir
 * @param {number} [args.passo=2]
 * @returns {{ tamanho: number, linhas: string[] }}
 */
export function ajustarTexto({ texto, largura, maxLinhas, tamanho, minimo, medir, passo = 2 }) {
  for (let t = tamanho; t >= minimo; t -= passo) {
    const linhas = quebrarLinhas(texto, largura, (s) => medir(s, t));
    const cabe = linhas.length <= maxLinhas && linhas.every((l) => medir(l, t) <= largura);
    if (cabe) return { tamanho: t, linhas: equilibrarLinhas(texto, largura, (s) => medir(s, t)) };
  }

  return { tamanho: minimo, linhas: quebrarLinhas(texto, largura, (s) => medir(s, minimo)) };
}

/** Corta no limite sem deixar espaço sobrando no fim. */
export function limitar(texto, maximo) {
  return String(texto ?? '').slice(0, maximo);
}

// -----------------------------------------------------------------------------
// Contato
// -----------------------------------------------------------------------------

/** '31988208738' → '(31) 98820-8738'. Vazio continua vazio. */
export function formatarWhatsapp(valor) {
  const digitos = soDigitos(valor);
  return digitos.length >= 10 ? mascaraTelefone(digitos) : '';
}

// -----------------------------------------------------------------------------
// Estado do formulário
// -----------------------------------------------------------------------------

/**
 * O formulário na primeira vez que a tela abre.
 *
 * Os textos de exemplo são os avisos que a clínica de fato publica — quem
 * abre a tela vê de imediato para que ela serve, e muitas vezes só troca a
 * data. As datas partem de hoje, senão o exemplo nasceria vencido.
 */
export function estadoInicial(hoje) {
  const amanha = proximoDiaDeAtendimento(hoje);
  const depois = proximoDiaDeAtendimento(amanha);

  return {
    modelo: 'aviso',
    fundo: 'textura',
    formato: 'status',
    whatsapp: '',
    dados: {
      aviso: {
        chamada: 'Aviso',
        titulo: 'Última semana de atendimento',
        texto: 'Garanta seu horário antes da pausa de fim de ano.',
      },
      prazo: {
        chamada: 'Atenção',
        titulo: 'Atendimento apenas até',
        data: sextaDaSemana(hoje),
        texto: 'Depois, voltamos a atender em janeiro.',
      },
      horarios: {
        chamada: 'Últimas vagas',
        titulo: 'Horários disponíveis',
        dias: [
          { data: amanha, horarios: [{ hora: '09:00', preenchido: true }, { hora: '14:00', preenchido: false }] },
          { data: depois, horarios: [{ hora: '09:00', preenchido: false }, { hora: '10:00', preenchido: false }] },
        ],
        texto: 'Reserve o seu pelo WhatsApp.',
      },
    },
  };
}

/**
 * Junta o que estava guardado no aparelho com o estado padrão.
 *
 * O armazenamento local é editável por qualquer um e sobrevive a versões
 * antigas do sistema: campo a mais é ignorado, campo do tipo errado volta ao
 * padrão. Sem isto, um JSON velho derrubaria a tela inteira.
 */
export function mesclarComPadrao(salvo, padrao) {
  const s = salvo && typeof salvo === 'object' ? salvo : {};
  const texto = (v, p, max) => (typeof v === 'string' ? limitar(v, max) : p);
  const umDe = (v, opcoes, p) => (opcoes.includes(v) ? v : p);

  const dados = s.dados && typeof s.dados === 'object' ? s.dados : {};
  const da = (id) => (dados[id] && typeof dados[id] === 'object' ? dados[id] : {});

  const camposComuns = (id) => ({
    chamada: texto(da(id).chamada, padrao.dados[id].chamada, LIMITES.chamada),
    titulo: texto(da(id).titulo, padrao.dados[id].titulo, LIMITES.titulo),
    texto: texto(da(id).texto, padrao.dados[id].texto, LIMITES.texto),
  });

  const diasSalvos = normalizarDias(da('horarios').dias);

  return {
    modelo: umDe(s.modelo, MODELOS.map((m) => m.id), padrao.modelo),
    // O fundo é validado contra o catálogo pela tela, que é quem o conhece.
    fundo: typeof s.fundo === 'string' ? s.fundo : padrao.fundo,
    formato: umDe(s.formato, Object.keys(FORMATOS), padrao.formato),
    whatsapp: soDigitos(s.whatsapp).slice(0, 11) || padrao.whatsapp,
    dados: {
      aviso: camposComuns('aviso'),
      prazo: {
        ...camposComuns('prazo'),
        data: paraDia(da('prazo').data) ? da('prazo').data : padrao.dados.prazo.data,
      },
      horarios: {
        ...camposComuns('horarios'),
        dias: diasSalvos.length > 0 ? diasSalvos : padrao.dados.horarios.dias,
      },
    },
  };
}

// -----------------------------------------------------------------------------
// Saída
// -----------------------------------------------------------------------------

/** 'aviso-horarios-2026-12-16.jpg' */
export function nomeDoArquivo(modelo, hoje, extensao = 'jpg') {
  return `aviso-${modelo}-${hoje}.${extensao}`;
}

/**
 * O aviso em texto corrido.
 *
 * Vira a descrição da prévia para leitor de tela — a arte é uma imagem, e
 * quem não a enxerga precisa saber o que ela diz.
 */
export function descreverAviso({ modelo, dados, whatsapp }) {
  const d = dados[modelo];
  const partes = [d.chamada, d.titulo];

  if (modelo === 'prazo') {
    const info = infoDoDia(d.data);
    if (info) partes.push(`${info.semana}, ${diaPorExtenso(d.data)}`);
  }

  if (modelo === 'horarios') {
    for (const dia of normalizarDias(d.dias)) {
      const info = infoDoDia(dia.data);
      const livres = dia.horarios.filter((h) => !h.preenchido).map((h) => h.hora);
      partes.push(
        `${info.semana}, ${info.ddmm}: ${livres.length > 0 ? livres.join(', ') : 'sem vagas'}`
      );
    }
  }

  partes.push(d.texto);
  const contato = formatarWhatsapp(whatsapp);
  if (contato) partes.push(`Agende pelo WhatsApp ${contato}`);

  return partes
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join('. ');
}
