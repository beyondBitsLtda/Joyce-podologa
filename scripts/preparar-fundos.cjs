/**
 * Prepara as fotos do banco de imagens para os avisos do WhatsApp.
 *
 * Lê a lista em src/data/avisos.fundos.js — só o que está lá é publicado —
 * e, para cada foto, a partir da pasta "banco de imagem/":
 *
 *   public/avisos/fundos/<arquivo>        a foto, recomprimida, sem metadados
 *   public/avisos/fundos/mini/<arquivo>   miniatura 3:4 para o seletor
 *
 * Sem metadados porque EXIF de foto de celular traz GPS e modelo do aparelho,
 * e o arquivo vai ficar público no site.
 *
 * A foto não é reduzida: a arte sai com 1080 px de largura, e as do banco já
 * estão perto disso. Reduzir agora e ampliar depois no canvas só borraria.
 *
 *   node scripts/preparar-fundos.cjs
 *
 * Usa o sharp, que já vem instalado com o wrangler (não é dependência direta
 * do projeto). Roda à mão, quando o banco de imagens mudar.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const sharp = require('sharp');

const RAIZ = path.join(__dirname, '..');
const ORIGEM = path.join(RAIZ, 'banco de imagem');
const SAIDA = path.join(RAIZ, 'public', 'avisos', 'fundos');
const MINI = path.join(SAIDA, 'mini');

const LADO_MAXIMO = 1920;
const QUALIDADE = 84;
const MINIATURA = { largura: 240, altura: 320 };

/** Recorte 3:4 em volta do ponto de foco, sem sair da imagem. */
function recorteEmVolta(largura, altura, [fx, fy]) {
  const proporcao = MINIATURA.largura / MINIATURA.altura;
  let w = largura;
  let h = Math.round(w / proporcao);
  if (h > altura) {
    h = altura;
    w = Math.round(h * proporcao);
  }

  const limitar = (v, max) => Math.max(0, Math.min(max, v));
  return {
    left: limitar(Math.round(fx * largura - w / 2), largura - w),
    top: limitar(Math.round(fy * altura - h / 2), altura - h),
    width: w,
    height: h,
  };
}

(async () => {
  const { FUNDOS } = await import(
    pathToFileURL(path.join(RAIZ, 'src', 'data', 'avisos.fundos.js')).href
  );

  fs.mkdirSync(MINI, { recursive: true });

  const fotos = FUNDOS.filter((f) => f.tipo === 'foto');
  let falhas = 0;

  for (const foto of fotos) {
    const entrada = path.join(ORIGEM, foto.origem);
    if (!fs.existsSync(entrada)) {
      console.error(`  ✗ ${foto.origem} não está em "banco de imagem/"`);
      falhas += 1;
      continue;
    }

    // `rotate()` sem argumento aplica a orientação do EXIF antes de descartá-lo;
    // sem ele, foto tirada em pé sairia deitada.
    const base = sharp(entrada).rotate();
    const { width, height } = await base.clone().metadata();

    await base
      .clone()
      .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: QUALIDADE, mozjpeg: true })
      .toFile(path.join(SAIDA, foto.arquivo));

    await base
      .clone()
      .extract(recorteEmVolta(width, height, foto.foco ?? [0.5, 0.5]))
      .resize(MINIATURA.largura, MINIATURA.altura)
      .jpeg({ quality: 78, mozjpeg: true })
      .toFile(path.join(MINI, foto.arquivo));

    const kb = (arquivo) => Math.round(fs.statSync(arquivo).size / 1024);
    console.log(
      `  ✓ ${foto.origem.padEnd(8)} → ${foto.arquivo.padEnd(16)}` +
        ` ${kb(path.join(SAIDA, foto.arquivo))} KB · mini ${kb(path.join(MINI, foto.arquivo))} KB`
    );
  }

  console.log(`\n${fotos.length - falhas} de ${fotos.length} fotos prontas em public/avisos/fundos/`);
  if (falhas) process.exitCode = 1;
})();
