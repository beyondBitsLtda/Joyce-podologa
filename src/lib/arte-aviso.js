/**
 * A arte dos avisos, desenhada em canvas.
 *
 * Tudo acontece no aparelho: nada de servidor gerando imagem, nada de
 * serviço externo. A arte sai do mesmo navegador em que a pessoa digita, e o
 * arquivo vai direto para a folha de compartilhamento do celular.
 *
 * A linguagem visual é a do manual da marca (docs/Podaris brand manual.pdf),
 * aplicada à comunicação da CLÍNICA — é ela quem assina o aviso, não o
 * sistema:
 *
 *   . verde floresta com brilho de luz orgânica, assimétrico;
 *   . a textura de vidro canelado — as listras verticais do manual;
 *   . Poppins SemiBold com espaçamento reduzido nos títulos;
 *   . marcas de corte enquadrando o conteúdo, como nas páginas de paleta;
 *   . cantos arredondados e cartões, como na interface.
 *
 * Vermelho fica de fora de propósito: no manual ele é exclusivo de alerta
 * clínico. Horário já reservado aparece riscado, não com um X vermelho.
 *
 * As cores vêm dos tokens (styles/tokens.css). Canvas não entende var(), por
 * isso os valores são lidos uma vez do CSS já aplicado.
 */

import {
  FORMATOS,
  ajustarTexto,
  infoDoDia,
  diaPorExtenso,
  normalizarDias,
  formatarWhatsapp,
} from '../domain/avisos.js';

const FAMILIA = "Poppins, system-ui, -apple-system, 'Segoe UI', sans-serif";
const fonte = (peso, tamanho) => `${peso} ${Math.round(tamanho)}px ${FAMILIA}`;

// -----------------------------------------------------------------------------
// Recursos: fontes, imagens, paleta
// -----------------------------------------------------------------------------

/**
 * Garante a Poppins antes de desenhar.
 *
 * Canvas não espera fonte: desenha com a que houver no momento, e a arte
 * sairia em Arial se o arquivo da Poppins ainda estivesse chegando. O teto de
 * 2,5 s é para o caso sem rede — aí a arte sai na fonte do sistema, que é
 * melhor que não sair.
 */
export async function prepararFontes() {
  if (!document.fonts?.load) return;

  const pesos = [400, 500, 600];
  await Promise.race([
    Promise.all(pesos.map((p) => document.fonts.load(`${p} 64px Poppins`, 'ÁÚçã09'))).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
}

const imagens = new Map();

/** Carrega (uma vez) uma imagem da própria origem. */
export function carregarImagem(src) {
  if (!imagens.has(src)) {
    const promessa = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => {
        imagens.delete(src);
        reject(new Error('Não foi possível carregar a imagem de fundo.'));
      };
      img.src = src;
    });
    imagens.set(src, promessa);
  }
  return imagens.get(src);
}

let paletaLida = null;

function paleta() {
  if (paletaLida) return paletaLida;

  const css = window.getComputedStyle(document.documentElement);
  // A reserva é o valor do manual da marca: vale se a folha de estilo ainda
  // não tiver sido aplicada.
  const cor = (nome, reserva) => css.getPropertyValue(nome).trim() || reserva;

  paletaLida = {
    verde: cor('--verde', '#3f7a57'),
    verdeEscuro: cor('--verde-escuro', '#2f5c42'),
    verdeVivo: cor('--verde-vivo', '#4a8a63'),
    verdeBrilho: cor('--verde-brilho', '#6fae84'),
    verdeLuz: cor('--verde-luz', '#7ebe96'),
    verdeProfundo: cor('--verde-profundo', '#1d3b2a'),
    verdeNoite: cor('--verde-noite', '#13291e'),
    verdeClaro: cor('--verde-claro', '#eaf1ec'),
    verdeBorda: cor('--verde-borda', '#c9d6cd'),
    papel: cor('--fundo-painel', '#f6f7f3'),
    fundoApp: cor('--fundo-app', '#ecede7'),
    superficie: cor('--superficie', '#ffffff'),
    textoMedio: cor('--texto-medio', '#4c574f'),
    textoSecundario: cor('--texto-secundario', '#6e7a72'),
    textoApagado: cor('--texto-apagado', '#8a948c'),
    borda: cor('--borda', '#e7e8e3'),
    bordaCampo: cor('--borda-campo', '#dde0da'),
  };
  return paletaLida;
}

/** '#3f7a57' + 0.4 → 'rgba(63, 122, 87, 0.4)' */
function alfa(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// -----------------------------------------------------------------------------
// Temas
// -----------------------------------------------------------------------------

/** Sobre o verde da marca e sobre as fotos. */
function temaEscuro(P) {
  return {
    escuro: true,
    texto: '#ffffff',
    textoSuave: 'rgba(255, 255, 255, 0.84)',
    textoApagado: 'rgba(255, 255, 255, 0.64)',
    destaque: P.verdeLuz,
    chamadaFundo: 'rgba(255, 255, 255, 0.1)',
    chamadaBorda: 'rgba(255, 255, 255, 0.24)',
    chamadaTexto: '#ffffff',
    cartaoFundo: 'rgba(255, 255, 255, 0.08)',
    cartaoBorda: 'rgba(255, 255, 255, 0.16)',
    cartaoSombra: null,
    divisoria: 'rgba(255, 255, 255, 0.14)',
    livreFundo: '#ffffff',
    livreTexto: P.verdeNoite,
    ocupadoBorda: 'rgba(255, 255, 255, 0.28)',
    ocupadoTexto: 'rgba(255, 255, 255, 0.52)',
    calendarioCorpo: '#ffffff',
    calendarioFaixa: P.verdeLuz,
    calendarioFaixaTexto: P.verdeNoite,
    calendarioNumero: P.verdeNoite,
    calendarioSemana: P.verde,
    calendarioSombra: 'rgba(0, 0, 0, 0.32)',
    rodapeFundo: 'rgba(255, 255, 255, 0.1)',
    rodapeBorda: 'rgba(255, 255, 255, 0.2)',
    rodapeIconeFundo: P.verdeLuz,
    rodapeIcone: P.verdeNoite,
    rodapeRotulo: 'rgba(255, 255, 255, 0.72)',
    rodapeNumero: '#ffffff',
    marcas: 'rgba(255, 255, 255, 0.4)',
  };
}

/** Sobre o papel da marca. */
function temaClaro(P) {
  return {
    escuro: false,
    texto: P.verdeNoite,
    textoSuave: P.textoMedio,
    textoApagado: P.textoSecundario,
    destaque: P.verde,
    chamadaFundo: P.verdeClaro,
    chamadaBorda: P.verdeBorda,
    chamadaTexto: P.verdeEscuro,
    cartaoFundo: P.superficie,
    cartaoBorda: P.borda,
    cartaoSombra: 'rgba(17, 28, 21, 0.07)',
    divisoria: P.borda,
    livreFundo: P.verde,
    livreTexto: '#ffffff',
    ocupadoBorda: P.bordaCampo,
    ocupadoTexto: P.textoApagado,
    calendarioCorpo: P.superficie,
    calendarioFaixa: P.verde,
    calendarioFaixaTexto: '#ffffff',
    calendarioNumero: P.verdeNoite,
    calendarioSemana: P.verde,
    calendarioSombra: 'rgba(17, 28, 21, 0.14)',
    // O rodapé no claro é o botão da marca: o mesmo gradiente do "Continuar".
    rodapeFundo: 'gradiente',
    rodapeBorda: null,
    rodapeIconeFundo: 'rgba(255, 255, 255, 0.16)',
    rodapeIcone: '#ffffff',
    rodapeRotulo: 'rgba(255, 255, 255, 0.82)',
    rodapeNumero: '#ffffff',
    marcas: alfa(P.verdeNoite, 0.38),
  };
}

// -----------------------------------------------------------------------------
// Primitivas
// -----------------------------------------------------------------------------

/** Retângulo arredondado. Próprio, e não ctx.roundRect, que falta em aparelho antigo. */
function arredondado(ctx, x, y, w, h, r) {
  const raio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + raio, y);
  ctx.arcTo(x + w, y, x + w, y + h, raio);
  ctx.arcTo(x + w, y + h, x, y + h, raio);
  ctx.arcTo(x, y + h, x, y, raio);
  ctx.arcTo(x, y, x + w, y, raio);
  ctx.closePath();
}

/**
 * Espaçamento entre letras. O Safari antigo não tem `letterSpacing` no
 * canvas; lá o texto sai com o espaçamento natural da fonte, e medida e
 * desenho continuam batendo, porque os dois ignoram a propriedade.
 */
function espacar(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

function texto(ctx, conteudo, x, y, { peso, tamanho, cor, espaco = 0, alinhar = 'left' }) {
  ctx.font = fonte(peso, tamanho);
  espacar(ctx, espaco);
  ctx.fillStyle = cor;
  ctx.textAlign = alinhar;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(conteudo, x, y);
  espacar(ctx, 0);
  ctx.textAlign = 'left';
}

function medirTexto(ctx, conteudo, { peso, tamanho, espaco = 0 }) {
  ctx.font = fonte(peso, tamanho);
  espacar(ctx, espaco);
  const largura = ctx.measureText(conteudo).width;
  espacar(ctx, 0);
  return largura;
}

/**
 * Brilho elíptico, alongado na vertical — o vidro canelado espicha a luz
 * nesse sentido, e é o que dá ao fundo do manual a cara de luz de verdade.
 */
function brilho(ctx, x, y, raio, cor, intensidade, alongamento = 1.5) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, alongamento);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, raio);
  g.addColorStop(0, alfa(cor, intensidade));
  g.addColorStop(0.55, alfa(cor, intensidade * 0.38));
  g.addColorStop(1, alfa(cor, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-raio, -raio, raio * 2, raio * 2);
  ctx.restore();
}

const padroes = new Map();

/**
 * O vidro canelado: cada canelura é um pequeno cilindro — luz um pouco à
 * esquerda do centro, sombra crescendo até a borda direita. Sulco duro
 * demais vira código de barras; o do manual é macio.
 */
function canelado(ctx, largura = 22, intensidade = 1) {
  const chave = `${largura}:${intensidade}`;
  if (!padroes.has(chave)) {
    const tile = document.createElement('canvas');
    tile.width = largura;
    tile.height = 4;
    const t = tile.getContext('2d');
    const g = t.createLinearGradient(0, 0, largura, 0);
    g.addColorStop(0, `rgba(0, 0, 0, ${0.16 * intensidade})`);
    g.addColorStop(0.2, `rgba(255, 255, 255, ${0.05 * intensidade})`);
    g.addColorStop(0.4, `rgba(255, 255, 255, ${0.11 * intensidade})`);
    g.addColorStop(0.62, `rgba(255, 255, 255, ${0.03 * intensidade})`);
    g.addColorStop(0.88, `rgba(0, 0, 0, ${0.1 * intensidade})`);
    g.addColorStop(1, `rgba(0, 0, 0, ${0.2 * intensidade})`);
    t.fillStyle = g;
    t.fillRect(0, 0, largura, 4);
    padroes.set(chave, tile);
  }
  return ctx.createPattern(padroes.get(chave), 'repeat');
}

/**
 * Desenha a imagem cobrindo a área, recortando em volta do ponto de foco.
 *
 * `alvo` é onde o foco deve cair DENTRO da área. Na arte com foto, a parte de
 * baixo da área se funde no verde; o foco no terço de cima fica longe da
 * fusão e o pé não some atrás do degradê.
 */
function cobrir(ctx, img, x, y, w, h, [fx, fy] = [0.5, 0.5], [ax, ay] = [0.5, 0.5]) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const escala = Math.max(w / iw, h / ih);
  const sw = w / escala;
  const sh = h / escala;
  const limitar = (v, max) => Math.max(0, Math.min(max, v));
  const sx = limitar(fx * iw - sw * ax, iw - sw);
  const sy = limitar(fy * ih - sh * ay, ih - sh);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// -----------------------------------------------------------------------------
// Fundos
// -----------------------------------------------------------------------------

/** O verde da marca: floresta, brilhos e vidro canelado. */
function fundoTextura(ctx, W, H, P) {
  const base = ctx.createLinearGradient(0, 0, W * 0.6, H);
  base.addColorStop(0, P.verdeProfundo);
  base.addColorStop(0.5, P.verdeNoite);
  base.addColorStop(1, P.verdeProfundo);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Proporcional à MENOR medida: no cartão inclinado do fundo claro, que é
  // estreito, o brilho continua do tamanho certo.
  const m = Math.min(W, H);
  brilho(ctx, W * 0.92, H * 0.2, m * 0.72, P.verdeBrilho, 0.8);
  brilho(ctx, W * 0.02, H * 0.78, m * 0.74, P.verdeVivo, 0.72);
  brilho(ctx, W * 0.8, H * 0.24, m * 0.17, '#ffffff', 0.34, 1.9);

  ctx.fillStyle = canelado(ctx, Math.max(14, Math.round(W / 50)));
  ctx.fillRect(0, 0, W, H);
}

/**
 * O papel da marca, com um cartão verde inclinado saindo do canto — o mesmo
 * gesto das páginas de aplicação do manual.
 *
 * O cartão é decoração e não pode encostar em texto. Ele fica no canto de
 * baixo, à direita da pílula de contato, e desce o quanto for preciso para
 * passar abaixo do conteúdo (`livre`): com lista longa, quase some — e tudo
 * bem, é enfeite.
 *
 * @param {{ x: number, y: number }} livre  canto a partir do qual não há texto
 */
function fundoPapel(ctx, W, H, P, livre) {
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, P.papel);
  base.addColorStop(1, P.fundoApp);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  brilho(ctx, W * 0.9, H * 0.1, W * 0.55, P.verdeBrilho, 0.2);
  brilho(ctx, W * 0.1, H * 0.95, W * 0.5, P.verdeBrilho, 0.12);

  const angulo = (-22 * Math.PI) / 180;
  const cw = W * 0.42;
  const ch = cw * 1.3;
  const x = Math.max(livre.x, W * 0.62);
  // A borda de cima sobe para a direita; o ponto mais alto DENTRO da arte é
  // onde ela cruza a margem direita, e é ele que precisa ficar abaixo do texto.
  const y = livre.y + (W - x) * Math.tan(-angulo);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angulo);

  ctx.shadowColor = 'rgba(17, 28, 21, 0.28)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 26;
  arredondado(ctx, 0, 0, cw, ch, 54);
  ctx.fillStyle = P.verdeNoite;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  arredondado(ctx, 0, 0, cw, ch, 54);
  ctx.clip();
  fundoTextura(ctx, cw, ch, P);
  ctx.restore();
}

/**
 * Foto em cima, fundindo no verde floresta embaixo, onde mora o texto.
 *
 * A foto ocupa só a parte de cima (`alturaFoto`), calculada a partir do
 * tamanho do conteúdo: assim o assunto da foto fica visível em vez de
 * escondido atrás do texto, e o texto fica sobre fundo escuro e uniforme —
 * legível com qualquer foto.
 */
function fundoFoto(ctx, W, H, img, foco, alturaFoto, P) {
  ctx.fillStyle = P.verdeNoite;
  ctx.fillRect(0, 0, W, H);
  cobrir(ctx, img, 0, 0, W, alturaFoto, foco, [0.5, 0.36]);

  // Sombra no alto: o nome da clínica e a barra do status ficam legíveis.
  const alto = ctx.createLinearGradient(0, 0, 0, H * 0.22);
  alto.addColorStop(0, alfa(P.verdeNoite, 0.66));
  alto.addColorStop(1, alfa(P.verdeNoite, 0));
  ctx.fillStyle = alto;
  ctx.fillRect(0, 0, W, H * 0.22);

  // Fusão da foto no verde: começa suave e termina em cor sólida.
  const inicio = alturaFoto - Math.min(alturaFoto * 0.6, 620);
  const fusao = ctx.createLinearGradient(0, inicio, 0, alturaFoto);
  fusao.addColorStop(0, alfa(P.verdeNoite, 0));
  fusao.addColorStop(0.45, alfa(P.verdeNoite, 0.55));
  fusao.addColorStop(0.8, alfa(P.verdeNoite, 0.92));
  fusao.addColorStop(1, P.verdeNoite);
  ctx.fillStyle = fusao;
  ctx.fillRect(0, inicio, W, H - inicio);

  brilho(ctx, W * 0.98, H * 0.96, W * 0.6, P.verdeVivo, 0.5);
  brilho(ctx, W * 0.02, alturaFoto + 60, W * 0.5, P.verdeBrilho, 0.22);

  // O vidro canelado entra aos poucos, só onde já não há foto.
  const camada = document.createElement('canvas');
  camada.width = W;
  camada.height = H;
  const c = camada.getContext('2d');
  c.fillStyle = canelado(c, Math.round(W / 46));
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'destination-in';
  const mascara = c.createLinearGradient(0, alturaFoto - 240, 0, alturaFoto + 260);
  mascara.addColorStop(0, 'rgba(0, 0, 0, 0)');
  mascara.addColorStop(1, 'rgba(0, 0, 0, 1)');
  c.fillStyle = mascara;
  c.fillRect(0, 0, W, H);
  ctx.drawImage(camada, 0, 0);
}

// -----------------------------------------------------------------------------
// Geometria
// -----------------------------------------------------------------------------

/**
 * Margens e área segura.
 *
 * No status, o WhatsApp cobre o alto (barra de progresso, foto e nome) e o
 * pé (campo "Responder"). Nada importante pode morar ali.
 */
function geometria(formato) {
  const { largura: W, altura: H } = FORMATOS[formato] ?? FORMATOS.status;
  return formato === 'post'
    ? { W, H, margem: 84, topo: 84, base: H - 84, escala: 0.84 }
    : { W, H, margem: 92, topo: 232, base: H - 262, escala: 1 };
}

// -----------------------------------------------------------------------------
// Peças
// -----------------------------------------------------------------------------
//
// Cada peça devolve { altura, desenhar(y) }: primeiro mede, depois desenha.
// É o que permite saber a altura do bloco inteiro antes de decidir onde ele
// começa — centralizado no fundo da marca, apoiado embaixo na foto.

const maiuscula = (s) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const caixaAlta = (s) => s.toLocaleUpperCase('pt-BR');

/** A etiqueta acima do título: ● AVISO */
function pecaChamada(ctx, g, conteudo, tema) {
  const rotulo = caixaAlta(String(conteudo ?? '').trim());
  if (!rotulo) return null;

  const s = g.escala;
  const estilo = { peso: 600, tamanho: 26 * s, espaco: 26 * s * 0.18 };
  const altura = 66 * s;
  const folga = 28 * s;
  const ponto = 9 * s;
  const largura = folga + ponto * 2 + 16 * s + medirTexto(ctx, rotulo, estilo) + folga - estilo.espaco;

  return {
    altura,
    desenhar(y) {
      const x = g.margem;
      arredondado(ctx, x, y, largura, altura, altura / 2);
      ctx.fillStyle = tema.chamadaFundo;
      ctx.fill();
      ctx.lineWidth = 2 * s;
      ctx.strokeStyle = tema.chamadaBorda;
      ctx.stroke();

      ctx.save();
      if (tema.escuro) {
        ctx.shadowColor = tema.destaque;
        ctx.shadowBlur = 18 * s;
      }
      ctx.beginPath();
      ctx.arc(x + folga + ponto, y + altura / 2, ponto, 0, Math.PI * 2);
      ctx.fillStyle = tema.destaque;
      ctx.fill();
      ctx.restore();

      texto(ctx, rotulo, x + folga + ponto * 2 + 16 * s, y + altura / 2 + estilo.tamanho * 0.36, {
        ...estilo,
        cor: tema.chamadaTexto,
      });
    },
  };
}

/** Bloco de texto que se ajusta: reduz a fonte até caber. */
function pecaTexto(ctx, g, conteudo, cor, { peso, tamanho, minimo, maxLinhas, entrelinha, espaco = 0 }) {
  const limpo = String(conteudo ?? '').trim();
  if (!limpo) return null;

  const s = g.escala;
  const largura = g.W - g.margem * 2;
  const medir = (trecho, t) => medirTexto(ctx, trecho, { peso, tamanho: t, espaco: espaco * t });
  const ajuste = ajustarTexto({
    texto: limpo,
    largura,
    maxLinhas,
    tamanho: tamanho * s,
    minimo: minimo * s,
    medir,
  });

  const t = ajuste.tamanho;
  const passo = t * entrelinha;
  // Acima da primeira linha, espaço para acento em maiúscula (Ú, Ã);
  // abaixo da última, para a perna do g e do p.
  const acima = t * 0.94;
  const abaixo = t * 0.24;

  return {
    altura: acima + passo * (ajuste.linhas.length - 1) + abaixo,
    desenhar(y) {
      ajuste.linhas.forEach((linha, i) => {
        texto(ctx, linha, g.margem, y + acima + passo * i, { peso, tamanho: t, cor, espaco: espaco * t });
      });
    },
  };
}

function pecaTitulo(ctx, g, conteudo, tema, { tamanho, minimo, maxLinhas }) {
  return pecaTexto(ctx, g, conteudo, tema.texto, {
    peso: 600,
    tamanho,
    minimo,
    maxLinhas,
    entrelinha: 1.05,
    // "Espaçamento reduzido", como pede o manual para o nome da marca.
    espaco: -0.03,
  });
}

function pecaComplemento(ctx, g, conteudo, tema) {
  return pecaTexto(ctx, g, conteudo, tema.textoSuave, {
    peso: 400,
    tamanho: 44,
    minimo: 32,
    maxLinhas: 3,
    entrelinha: 1.36,
  });
}

/** O traço curto de destaque entre o título e o complemento. */
function pecaTraco(g, ctx, tema) {
  const s = g.escala;
  return {
    altura: 10 * s,
    desenhar(y) {
      arredondado(ctx, g.margem, y, 112 * s, 10 * s, 5 * s);
      ctx.fillStyle = tema.destaque;
      ctx.fill();
    },
  };
}

/** Folha de calendário com o dia, e o dia por extenso ao lado. */
function pecaData(ctx, g, iso, tema) {
  const info = infoDoDia(iso);
  if (!info) return null;

  const s = g.escala;
  const w = 252 * s;
  const h = 288 * s;
  const faixa = 76 * s;
  const raio = 34 * s;

  return {
    altura: h,
    desenhar(y) {
      const x = g.margem;

      ctx.save();
      ctx.shadowColor = tema.calendarioSombra;
      ctx.shadowBlur = 48 * s;
      ctx.shadowOffsetY = 18 * s;
      arredondado(ctx, x, y, w, h, raio);
      ctx.fillStyle = tema.calendarioCorpo;
      ctx.fill();
      ctx.restore();

      ctx.save();
      arredondado(ctx, x, y, w, h, raio);
      ctx.clip();
      ctx.fillStyle = tema.calendarioFaixa;
      ctx.fillRect(x, y, w, faixa);
      ctx.restore();

      // As argolas da folha: o detalhe que faz o bloco ser lido como
      // calendário antes de qualquer número.
      for (const ax of [x + w * 0.3, x + w * 0.7]) {
        arredondado(ctx, ax - 7 * s, y - 16 * s, 14 * s, 40 * s, 7 * s);
        ctx.fillStyle = tema.escuro ? '#ffffff' : tema.texto;
        ctx.fill();
      }

      const centro = x + w / 2;
      texto(ctx, caixaAlta(info.mesCurto), centro, y + faixa / 2 + 30 * s * 0.36 + 4 * s, {
        peso: 600,
        tamanho: 30 * s,
        espaco: 30 * s * 0.2,
        cor: tema.calendarioFaixaTexto,
        alinhar: 'center',
      });
      texto(ctx, info.dia, centro, y + faixa + 140 * s, {
        peso: 600,
        tamanho: 128 * s,
        espaco: -128 * s * 0.04,
        cor: tema.calendarioNumero,
        alinhar: 'center',
      });
      texto(ctx, caixaAlta(info.semanaCurta), centro, y + h - 28 * s, {
        peso: 600,
        tamanho: 25 * s,
        espaco: 25 * s * 0.2,
        cor: tema.calendarioSemana,
        alinhar: 'center',
      });

      const tx = x + w + 50 * s;
      texto(ctx, maiuscula(info.semana), tx, y + h / 2 - 2 * s, {
        peso: 600,
        tamanho: 70 * s,
        espaco: -70 * s * 0.025,
        cor: tema.texto,
      });
      texto(ctx, diaPorExtenso(iso), tx, y + h / 2 + 58 * s, {
        peso: 400,
        tamanho: 42 * s,
        cor: tema.textoSuave,
      });
    },
  };
}

/**
 * A lista de horários: um cartão por dia, horários em pílulas.
 *
 * Horário reservado continua na lista, riscado: mostra que a agenda está
 * andando — o que faz quem está em dúvida decidir mais rápido.
 *
 * @param {number} fator  redução extra quando a lista é longa demais
 */
function pecaHorarios(ctx, g, dias, tema, fator) {
  const lista = normalizarDias(dias);
  if (lista.length === 0) return null;

  const s = g.escala * fator;
  const largura = g.W - g.margem * 2;
  const folga = 26 * s;
  const colunaData = 172 * s;
  const pilula = { altura: 70 * s, folga: 26 * s, espaco: 14 * s, fonte: 38 * s };
  const larguraPilulas = largura - folga * 2 - colunaData - 28 * s;
  const vao = 18 * s;
  const estilo = { peso: 600, tamanho: pilula.fonte, espaco: 0 };

  // Distribui as pílulas em linhas, quebrando quando a próxima não cabe.
  const cartoes = lista.map((dia) => {
    const itens = dia.horarios.length > 0 ? dia.horarios : [{ hora: 'Esgotado', preenchido: true }];
    const posicoes = [];
    let px = 0;
    let linha = 0;

    for (const item of itens) {
      const w = medirTexto(ctx, item.hora, estilo) + pilula.folga * 2;
      if (px > 0 && px + w > larguraPilulas) {
        px = 0;
        linha += 1;
      }
      posicoes.push({ ...item, x: px, linha, w });
      px += w + pilula.espaco;
    }

    const alturaPilulas = (linha + 1) * pilula.altura + linha * pilula.espaco;
    const alturaData = 106 * s;
    return {
      info: infoDoDia(dia.data),
      posicoes,
      alturaPilulas,
      altura: Math.max(alturaPilulas, alturaData) + folga * 2,
    };
  });

  const altura = cartoes.reduce((t, c) => t + c.altura, 0) + vao * (cartoes.length - 1);

  return {
    altura,
    desenhar(y) {
      let topo = y;
      const x = g.margem;

      for (const c of cartoes) {
        ctx.save();
        if (tema.cartaoSombra) {
          ctx.shadowColor = tema.cartaoSombra;
          ctx.shadowBlur = 30 * s;
          ctx.shadowOffsetY = 8 * s;
        }
        arredondado(ctx, x, topo, largura, c.altura, 30 * s);
        ctx.fillStyle = tema.cartaoFundo;
        ctx.fill();
        ctx.restore();
        arredondado(ctx, x, topo, largura, c.altura, 30 * s);
        ctx.lineWidth = 2 * s;
        ctx.strokeStyle = tema.cartaoBorda;
        ctx.stroke();

        // Coluna da data
        const meio = topo + c.altura / 2;
        texto(ctx, caixaAlta(c.info.semanaCurta), x + folga + 4 * s, meio - 18 * s, {
          peso: 600,
          tamanho: 24 * s,
          espaco: 24 * s * 0.18,
          cor: tema.destaque,
        });
        texto(ctx, c.info.ddmm, x + folga, meio + 38 * s, {
          peso: 600,
          tamanho: 52 * s,
          espaco: -52 * s * 0.02,
          cor: tema.texto,
        });

        ctx.fillStyle = tema.divisoria;
        ctx.fillRect(x + folga + colunaData, topo + folga, 2 * s, c.altura - folga * 2);

        // Pílulas
        const px0 = x + folga + colunaData + 28 * s;
        const py0 = meio - c.alturaPilulas / 2;
        for (const p of c.posicoes) {
          const px = px0 + p.x;
          const py = py0 + p.linha * (pilula.altura + pilula.espaco);
          const linhaDoTexto = py + pilula.altura / 2 + pilula.fonte * 0.36;

          arredondado(ctx, px, py, p.w, pilula.altura, pilula.altura / 2);
          if (p.preenchido) {
            ctx.lineWidth = 2.5 * s;
            ctx.strokeStyle = tema.ocupadoBorda;
            ctx.stroke();
            texto(ctx, p.hora, px + p.w / 2, linhaDoTexto, {
              ...estilo,
              cor: tema.ocupadoTexto,
              alinhar: 'center',
            });
            // O risco atravessa o texto, um pouco além dele.
            const larguraTexto = p.w - pilula.folga * 2;
            ctx.beginPath();
            ctx.moveTo(px + pilula.folga - 6 * s, py + pilula.altura / 2);
            ctx.lineTo(px + pilula.folga + larguraTexto + 6 * s, py + pilula.altura / 2);
            ctx.lineWidth = 4 * s;
            ctx.lineCap = 'round';
            ctx.strokeStyle = tema.ocupadoTexto;
            ctx.stroke();
          } else {
            ctx.fillStyle = tema.livreFundo;
            ctx.fill();
            texto(ctx, p.hora, px + p.w / 2, linhaDoTexto, {
              ...estilo,
              cor: tema.livreTexto,
              alinhar: 'center',
            });
          }
        }

        topo += c.altura + vao;
      }
    },
  };
}

/** "Horários riscados já foram reservados." — só se houver algum riscado. */
function pecaLegenda(ctx, g, dias, tema, fator) {
  const algumRiscado = normalizarDias(dias).some(
    (d) => d.horarios.length === 0 || d.horarios.some((h) => h.preenchido)
  );
  if (!algumRiscado) return null;

  const s = g.escala * fator;
  return {
    altura: 30 * s,
    desenhar(y) {
      texto(ctx, 'Horários riscados já foram reservados.', g.margem + 4 * s, y + 26 * s, {
        peso: 400,
        tamanho: 28 * s,
        cor: tema.textoApagado,
      });
    },
  };
}

// -----------------------------------------------------------------------------
// Cabeçalho e rodapé
// -----------------------------------------------------------------------------

/** O nome da clínica no alto: quem assina o aviso. Devolve onde termina. */
function cabecalho(ctx, g, clinica, tema) {
  const nome = caixaAlta(String(clinica ?? '').trim());
  if (!nome) return g.topo;

  const s = g.escala;
  arredondado(ctx, g.margem, g.topo + 12 * s, 46 * s, 6 * s, 3 * s);
  ctx.fillStyle = tema.destaque;
  ctx.fill();

  texto(ctx, nome, g.margem + 66 * s, g.topo + 24 * s, {
    peso: 600,
    tamanho: 25 * s,
    espaco: 25 * s * 0.2,
    cor: tema.textoSuave,
  });
  return g.topo + 36 * s;
}

// Ícone de balão de conversa, do conjunto Feather (licença MIT), em 24×24.
const BALAO =
  'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21' +
  'l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5' +
  'a8.48 8.48 0 0 1 8 8v.5z';

/**
 * Onde e de que tamanho fica a pílula de contato — ou null, sem número.
 *
 * Separado do desenho porque o meio da arte depende dela: o conteúdo para
 * antes da pílula, e o cartão do fundo claro desvia dela.
 */
function medidasDoRodape(ctx, g, whatsapp) {
  const numero = formatarWhatsapp(whatsapp);
  if (!numero) return null;

  const s = g.escala;
  const altura = 136 * s;
  const r = 44 * s;
  const rotulo = { peso: 500, tamanho: 27 * s };
  const numeroEstilo = { peso: 600, tamanho: 46 * s, espaco: 46 * s * -0.01 };

  // Do tamanho do conteúdo, e não da largura toda: alinhada à esquerda como
  // o texto, a pílula lê como uma assinatura — esticada, sobrava um vazio.
  const larguraTextos = Math.max(
    medirTexto(ctx, 'Agende pelo WhatsApp', rotulo),
    medirTexto(ctx, numero, numeroEstilo)
  );

  return {
    numero,
    rotulo,
    numeroEstilo,
    r,
    x: g.margem,
    y: g.base - altura,
    w: Math.min(g.W - g.margem * 2, 24 * s + r * 2 + 30 * s + larguraTextos + 52 * s),
    altura,
  };
}

/** O contato, no pé. */
function rodape(ctx, g, medidas, tema, P) {
  if (!medidas) return;

  const s = g.escala;
  const { numero, rotulo, numeroEstilo, r, x, y, w, altura } = medidas;

  ctx.save();
  if (tema.rodapeFundo === 'gradiente') {
    ctx.shadowColor = alfa(P.verde, 0.34);
    ctx.shadowBlur = 40 * s;
    ctx.shadowOffsetY = 14 * s;
    const grad = ctx.createLinearGradient(x, y, x + w, y + altura);
    grad.addColorStop(0, P.verdeVivo);
    grad.addColorStop(0.55, P.verde);
    grad.addColorStop(1, P.verdeEscuro);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = tema.rodapeFundo;
  }
  arredondado(ctx, x, y, w, altura, altura / 2);
  ctx.fill();
  ctx.restore();

  if (tema.rodapeBorda) {
    arredondado(ctx, x, y, w, altura, altura / 2);
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = tema.rodapeBorda;
    ctx.stroke();
  }

  const cx = x + 24 * s + r;
  const cy = y + altura / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = tema.rodapeIconeFundo;
  ctx.fill();

  ctx.save();
  const tamanhoIcone = 46 * s;
  ctx.translate(cx - tamanhoIcone / 2, cy - tamanhoIcone / 2);
  ctx.scale(tamanhoIcone / 24, tamanhoIcone / 24);
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = tema.rodapeIcone;
  ctx.stroke(new window.Path2D(BALAO));
  ctx.restore();

  const tx = cx + r + 30 * s;
  texto(ctx, 'Agende pelo WhatsApp', tx, cy - 10 * s, { ...rotulo, cor: tema.rodapeRotulo });
  texto(ctx, numero, tx, cy + 40 * s, { ...numeroEstilo, cor: tema.rodapeNumero });
}

/** Marcas de corte nos quatro cantos do conteúdo, como nas páginas do manual. */
function marcasDeCorte(ctx, x, y, w, h, tema, s) {
  const t = 40 * s;
  ctx.save();
  ctx.lineWidth = 3 * s;
  ctx.lineCap = 'square';
  ctx.strokeStyle = tema.marcas;
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ]) {
    ctx.moveTo(cx + dx * t, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * t);
  }
  ctx.stroke();
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Composição
// -----------------------------------------------------------------------------

/** Empilha as peças com os vãos entre elas. */
function empilhar(itens) {
  const validos = itens.filter(([peca]) => peca);
  const altura = validos.reduce((t, [peca, vao], i) => t + peca.altura + (i > 0 ? vao : 0), 0);

  return {
    altura,
    desenhar(y) {
      let topo = y;
      validos.forEach(([peca, vao], i) => {
        if (i > 0) topo += vao;
        peca.desenhar(topo);
        topo += peca.altura;
      });
    },
  };
}

function montarConteudo(ctx, g, aviso, tema, fator = 1) {
  const d = aviso.dados[aviso.modelo];
  const s = g.escala;
  const chamada = pecaChamada(ctx, g, d.chamada, tema);

  if (aviso.modelo === 'prazo') {
    return empilhar([
      [chamada, 0],
      [pecaTitulo(ctx, g, d.titulo, tema, { tamanho: 104, minimo: 64, maxLinhas: 2 }), 40 * s],
      [pecaData(ctx, g, d.data, tema), 64 * s],
      [pecaComplemento(ctx, g, d.texto, tema), 60 * s],
    ]);
  }

  if (aviso.modelo === 'horarios') {
    return empilhar([
      [chamada, 0],
      [pecaTitulo(ctx, g, d.titulo, tema, { tamanho: 108 * fator, minimo: 60, maxLinhas: 2 }), 40 * s],
      [pecaHorarios(ctx, g, d.dias, tema, fator), 48 * s * fator],
      [pecaLegenda(ctx, g, d.dias, tema, fator), 22 * s * fator],
      [pecaComplemento(ctx, g, d.texto, tema), 44 * s * fator],
    ]);
  }

  return empilhar([
    [chamada, 0],
    [pecaTitulo(ctx, g, d.titulo, tema, { tamanho: 136, minimo: 72, maxLinhas: 4 }), 44 * s],
    [pecaTraco(g, ctx, tema), 48 * s],
    [pecaComplemento(ctx, g, d.texto, tema), 44 * s],
  ]);
}

/**
 * Desenha o aviso inteiro no canvas.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} aviso
 * @param {'aviso'|'prazo'|'horarios'} aviso.modelo
 * @param {'status'|'post'} aviso.formato
 * @param {{ tipo: string, foco?: [number, number] }} aviso.fundo  item de data/avisos.fundos.js
 * @param {object} aviso.dados       campos de cada modelo
 * @param {string} aviso.whatsapp    só dígitos
 * @param {string} aviso.clinica     nome que assina o aviso
 * @param {object} [recursos]
 * @param {HTMLImageElement|null} [recursos.imagem]  a foto de fundo, já carregada
 */
export function desenharAviso(canvas, aviso, { imagem = null } = {}) {
  const g = geometria(aviso.formato);
  if (canvas.width !== g.W) canvas.width = g.W;
  if (canvas.height !== g.H) canvas.height = g.H;

  const ctx = canvas.getContext('2d');
  const P = paleta();
  ctx.save();
  ctx.clearRect(0, 0, g.W, g.H);

  // Foto escolhida mas ainda não carregada: o verde da marca segura o lugar.
  const comFoto = aviso.fundo?.tipo === 'foto' && imagem;
  const claro = aviso.fundo?.tipo === 'papel';
  const tema = claro ? temaClaro(P) : temaEscuro(P);
  const s = g.escala;

  // Medir o que vai no pé e no alto antes de desenhar qualquer coisa: o
  // espaço do meio depende dos dois, e o fundo (que vem primeiro) depende do
  // espaço do meio.
  const contato = medidasDoRodape(ctx, g, aviso.whatsapp);
  const rodapeTopo = contato ? contato.y : g.base;
  const cabecalhoBase = aviso.clinica ? g.topo + 36 * s : g.topo;

  const respiro = 76 * s;
  const areaTopo = cabecalhoBase + respiro;
  const areaBase = rodapeTopo - respiro;
  const disponivel = areaBase - areaTopo;

  // Lista de horários longa: encolhe até caber, em vez de vazar no rodapé.
  let fator = 1;
  let bloco = montarConteudo(ctx, g, aviso, tema, fator);
  for (let i = 0; i < 6 && bloco.altura > disponivel && fator > 0.6; i += 1) {
    fator = Math.max(0.6, fator * Math.sqrt(disponivel / bloco.altura));
    bloco = montarConteudo(ctx, g, aviso, tema, fator);
  }

  // Na foto, o texto se apoia embaixo e a foto fica com o alto. No fundo da
  // marca, o bloco fica um pouco acima do centro, onde o olho cai primeiro.
  const y = comFoto
    ? areaBase - bloco.altura
    : areaTopo + Math.max(0, (disponivel - bloco.altura) * 0.44);

  if (comFoto) {
    const alturaFoto = Math.min(g.H, Math.max(g.H * 0.42, y + 300 * s));
    fundoFoto(ctx, g.W, g.H, imagem, aviso.fundo.foco, alturaFoto, P);
  } else if (claro) {
    // As marcas de corte descem 1,3 recuo abaixo do bloco; o cartão passa
    // abaixo delas, e à direita da pílula de contato.
    fundoPapel(ctx, g.W, g.H, P, {
      x: (contato ? contato.x + contato.w : g.margem) + 44 * s,
      y: y + bloco.altura + 100 * s,
    });
  } else {
    fundoTextura(ctx, g.W, g.H, P);
  }

  cabecalho(ctx, g, aviso.clinica, tema);

  if (!comFoto) {
    const recuo = 40 * s;
    marcasDeCorte(
      ctx,
      g.margem - recuo,
      y - recuo * 1.3,
      g.W - (g.margem - recuo) * 2,
      bloco.altura + recuo * 2.6,
      tema,
      s
    );
  }

  bloco.desenhar(y);
  rodape(ctx, g, contato, tema, P);

  ctx.restore();
}

/** O canvas como arquivo. JPEG por padrão: o WhatsApp recomprime de todo jeito. */
export function paraArquivo(canvas, nome, tipo = 'image/jpeg', qualidade = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], nome, { type: tipo, lastModified: Date.now() }))
          : reject(new Error('Não foi possível gerar a imagem.')),
      tipo,
      qualidade
    );
  });
}
