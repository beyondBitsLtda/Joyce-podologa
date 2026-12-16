/**
 * Fundos dos avisos: os dois da marca e as fotos do banco de imagens.
 *
 * As fotos saem da pasta "banco de imagem" (fora do repositório) e são
 * preparadas por `node scripts/preparar-fundos.cjs`, que lê ESTA lista:
 * recomprime, tira os metadados (EXIF pode trazer GPS e modelo do aparelho)
 * e gera a miniatura do seletor. Foto que não está aqui não é publicada,
 * mesmo que esteja na pasta — entrar no banco é decisão, não acidente.
 *
 * Para incluir uma foto nova:
 *   1. ponha o arquivo em "banco de imagem/";
 *   2. acrescente uma linha abaixo, com `origem` apontando para ele;
 *   3. rode `node scripts/preparar-fundos.cjs`.
 *
 * Antes do passo 2, confirme que a clínica tem direito de uso da foto. Imagem
 * com marca d'água de outro estúdio, ou baixada de rede social, não entra:
 * publicar foto alheia no status da clínica é violação de direito autoral, e
 * quem responde é a clínica.
 *
 * `foco` é o ponto que importa na foto, de 0 a 1 em cada eixo. O recorte
 * para 9:16 ou 4:5 corta as bordas, e corta em volta deste ponto — senão o pé
 * pode sair do quadro e sobrar só a cadeira.
 */

/** @typedef {{ id: string, tipo: 'textura'|'papel'|'foto', nome: string, arquivo?: string, origem?: string, foco?: [number, number] }} Fundo */

/** @type {Fundo[]} */
export const FUNDOS = [
  // Os dois fundos sem foto, desenhados pelo próprio sistema.
  { id: 'textura', tipo: 'textura', nome: 'Verde da marca' },
  { id: 'papel', tipo: 'papel', nome: 'Claro' },

  {
    id: 'unha-broca',
    tipo: 'foto',
    nome: 'Tratamento de unha com broca',
    arquivo: 'unha-broca.jpg',
    origem: '1.jpg',
    foco: [0.47, 0.42],
  },
  {
    id: 'calosidade',
    tipo: 'foto',
    nome: 'Remoção de calosidade',
    arquivo: 'calosidade.jpg',
    origem: '2.jpg',
    foco: [0.5, 0.42],
  },
  {
    id: 'avaliacao',
    tipo: 'foto',
    nome: 'Avaliação dos pés',
    arquivo: 'avaliacao.jpg',
    origem: '3.jpg',
    foco: [0.5, 0.6],
  },
  {
    id: 'alicate',
    tipo: 'foto',
    nome: 'Corte de unha com alicate',
    arquivo: 'alicate.jpg',
    origem: '4.jpg',
    foco: [0.6, 0.45],
  },
  {
    id: 'coracao',
    tipo: 'foto',
    nome: 'Cuidado com carinho',
    arquivo: 'coracao.jpg',
    origem: '5.jpg',
    foco: [0.42, 0.5],
  },
  // 6.jpg ficou de fora: tem a marca d'água de outro estúdio no canto.
  {
    id: 'massagem',
    tipo: 'foto',
    nome: 'Massagem nos pés',
    arquivo: 'massagem.jpg',
    origem: '7.jpg',
    foco: [0.57, 0.45],
  },
];

export const FUNDOS_POR_ID = Object.fromEntries(FUNDOS.map((f) => [f.id, f]));

/** Caminho servido da foto, em tamanho cheio. */
export const caminhoDaFoto = (fundo) => `/avisos/fundos/${fundo.arquivo}`;

/** Caminho da miniatura usada no seletor — 240 px, para não pesar no 4G. */
export const caminhoDaMiniatura = (fundo) => `/avisos/fundos/mini/${fundo.arquivo}`;
