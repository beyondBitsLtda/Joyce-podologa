import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  LIMITES,
  infoDoDia,
  diaPorExtenso,
  somarDias,
  proximoDiaDeAtendimento,
  sextaDaSemana,
  jaPassou,
  normalizarHora,
  normalizarDias,
  quebrarLinhas,
  equilibrarLinhas,
  ajustarTexto,
  formatarWhatsapp,
  estadoInicial,
  mesclarComPadrao,
  nomeDoArquivo,
  descreverAviso,
} from './avisos.js';

// Medida de mentira: todo caractere tem 10 px. Basta para testar a quebra
// sem depender de canvas nem de fonte instalada.
const medir = (s) => s.length * 10;

// -----------------------------------------------------------------------------
// Datas
// -----------------------------------------------------------------------------

test('dia da semana e mês por extenso, em português', () => {
  assert.deepEqual(infoDoDia('2026-12-18'), {
    semana: 'sexta-feira',
    semanaCurta: 'sex',
    dia: '18',
    mes: 'dezembro',
    mesCurto: 'dez',
    ddmm: '18/12',
  });
  assert.equal(infoDoDia('2026-03-01').mesCurto, 'mar');
  assert.equal(diaPorExtenso('2026-01-05'), '5 de janeiro');
});

test('data inexistente não vira outro dia em silêncio', () => {
  // new Date(2026, 1, 31) seria 3 de março.
  assert.equal(infoDoDia('2026-02-31'), null);
  assert.equal(infoDoDia('18/12/2026'), null);
  assert.equal(infoDoDia(''), null);
});

test('soma de dias atravessa mês e ano', () => {
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
});

test('próximo dia de atendimento pula só o domingo', () => {
  assert.equal(proximoDiaDeAtendimento('2026-12-16'), '2026-12-17'); // qua → qui
  assert.equal(proximoDiaDeAtendimento('2026-12-18'), '2026-12-19'); // sex → sáb
  assert.equal(proximoDiaDeAtendimento('2026-12-19'), '2026-12-21'); // sáb → seg
});

test('sexta da semana: a desta semana, ou a da próxima no fim de semana', () => {
  assert.equal(sextaDaSemana('2026-12-16'), '2026-12-18'); // quarta
  assert.equal(sextaDaSemana('2026-12-18'), '2026-12-18'); // a própria sexta
  assert.equal(sextaDaSemana('2026-12-19'), '2026-12-25'); // sábado
});

test('data que já passou', () => {
  assert.equal(jaPassou('2026-12-15', '2026-12-16'), true);
  assert.equal(jaPassou('2026-12-16', '2026-12-16'), false);
  assert.equal(jaPassou('lixo', '2026-12-16'), false);
});

// -----------------------------------------------------------------------------
// Horários
// -----------------------------------------------------------------------------

test('hora digitada de vários jeitos', () => {
  assert.equal(normalizarHora('9:00'), '09:00');
  assert.equal(normalizarHora('9h'), '09:00');
  assert.equal(normalizarHora('9h30'), '09:30');
  assert.equal(normalizarHora('0930'), '09:30');
  assert.equal(normalizarHora('24:00'), null);
  assert.equal(normalizarHora('ontem'), null);
});

test('dias e horários saem em ordem, sem repetição', () => {
  const dias = normalizarDias([
    { data: '2026-12-17', horarios: [{ hora: '10:00' }, { hora: '09:00' }] },
    { data: '2026-12-16', horarios: [{ hora: '09:00', preenchido: true }] },
  ]);

  assert.deepEqual(
    dias.map((d) => d.data),
    ['2026-12-16', '2026-12-17']
  );
  assert.deepEqual(
    dias[1].horarios.map((h) => h.hora),
    ['09:00', '10:00']
  );
});

test('horário repetido vira um só, e reservado vence livre', () => {
  // Mostrar como livre um horário já ocupado é o erro que gera a ligação
  // constrangedora — na dúvida, fica riscado.
  const [dia] = normalizarDias([
    {
      data: '2026-12-16',
      horarios: [
        { hora: '09:00', preenchido: false },
        { hora: '9:00', preenchido: true },
      ],
    },
    { data: '2026-12-16', horarios: [{ hora: '09:00', preenchido: false }] },
  ]);

  assert.deepEqual(dia.horarios, [{ hora: '09:00', preenchido: true }]);
});

test('descarta data e hora inválidas e respeita os limites', () => {
  const muitos = Array.from({ length: 10 }, (_, i) => ({
    data: somarDias('2026-12-01', i),
    horarios: Array.from({ length: 12 }, (__, j) => ({ hora: `${String(8 + j).padStart(2, '0')}:00` })),
  }));

  const dias = normalizarDias([...muitos, { data: 'amanhã', horarios: [{ hora: '09:00' }] }]);
  assert.equal(dias.length, LIMITES.dias);
  assert.equal(dias[0].horarios.length, LIMITES.horariosPorDia);
  assert.deepEqual(normalizarDias(null), []);
});

// -----------------------------------------------------------------------------
// Texto
// -----------------------------------------------------------------------------

test('quebra por palavra, sem cortar no meio', () => {
  assert.deepEqual(quebrarLinhas('Última semana de atendimento', 120, medir), [
    'Última',
    'semana de',
    'atendimento',
  ]);
});

test('quebra de linha digitada é respeitada', () => {
  assert.deepEqual(quebrarLinhas('Boas festas!\nVoltamos em janeiro', 1000, medir), [
    'Boas festas!',
    'Voltamos em janeiro',
  ]);
});

test('palavra maior que a largura fica sozinha na linha', () => {
  assert.deepEqual(quebrarLinhas('a onicocriptose b', 50, medir), ['a', 'onicocriptose', 'b']);
});

test('linhas equilibradas: não sobra palavra sozinha na última', () => {
  // Gulosa: 'Atendimento apenas' / 'até'. Equilibrada reparte melhor.
  assert.deepEqual(quebrarLinhas('Atendimento apenas até', 190, medir), ['Atendimento apenas', 'até']);
  assert.deepEqual(equilibrarLinhas('Atendimento apenas até', 190, medir), ['Atendimento', 'apenas até']);
});

test('equilibrar nunca aumenta o número de linhas', () => {
  const texto = 'Garanta seu horário antes da pausa de fim de ano.';
  for (const largura of [120, 200, 300, 480]) {
    assert.equal(
      equilibrarLinhas(texto, largura, medir).length,
      quebrarLinhas(texto, largura, medir).length
    );
  }
  assert.deepEqual(equilibrarLinhas('Curto', 500, medir), ['Curto']);
});

test('reduz a fonte até caber no número de linhas', () => {
  const medirComTamanho = (s, t) => s.length * t * 0.5;

  const { tamanho, linhas } = ajustarTexto({
    texto: 'Última semana de atendimento',
    largura: 600,
    maxLinhas: 2,
    tamanho: 120,
    minimo: 40,
    medir: medirComTamanho,
  });

  assert.ok(tamanho < 120);
  assert.ok(linhas.length <= 2);
  assert.ok(linhas.every((l) => medirComTamanho(l, tamanho) <= 600));
});

test('no mínimo, devolve o texto mesmo sem caber', () => {
  const { tamanho, linhas } = ajustarTexto({
    texto: 'texto enorme que não cabe de jeito nenhum',
    largura: 10,
    maxLinhas: 1,
    tamanho: 60,
    minimo: 40,
    medir: (s, t) => s.length * t,
  });

  assert.equal(tamanho, 40);
  assert.ok(linhas.length > 0);
});

// -----------------------------------------------------------------------------
// Contato e estado
// -----------------------------------------------------------------------------

test('WhatsApp formatado só quando o número está completo', () => {
  assert.equal(formatarWhatsapp('31988208738'), '(31) 98820-8738');
  assert.equal(formatarWhatsapp('(31) 98820-8738'), '(31) 98820-8738');
  assert.equal(formatarWhatsapp('3198'), '');
  assert.equal(formatarWhatsapp(''), '');
});

test('estado inicial parte de hoje, com datas que ainda não passaram', () => {
  const hoje = '2026-12-16';
  const e = estadoInicial(hoje);

  assert.equal(e.dados.prazo.data, '2026-12-18');
  assert.ok(e.dados.horarios.dias.every((d) => !jaPassou(d.data, hoje)));
});

test('estado guardado corrompido volta ao padrão em vez de quebrar a tela', () => {
  const padrao = estadoInicial('2026-12-16');

  assert.deepEqual(mesclarComPadrao(null, padrao), padrao);
  assert.deepEqual(mesclarComPadrao('lixo', padrao), padrao);

  const mesclado = mesclarComPadrao(
    {
      modelo: 'inexistente',
      formato: 'quadrado',
      whatsapp: '(31) 98820-8738',
      dados: {
        aviso: { titulo: 42, texto: 'x'.repeat(500) },
        prazo: { data: '2026-02-31' },
        horarios: { dias: 'não é lista' },
      },
    },
    padrao
  );

  assert.equal(mesclado.modelo, 'aviso');
  assert.equal(mesclado.formato, 'status');
  assert.equal(mesclado.whatsapp, '31988208738');
  assert.equal(mesclado.dados.aviso.titulo, padrao.dados.aviso.titulo);
  assert.equal(mesclado.dados.aviso.texto.length, LIMITES.texto);
  assert.equal(mesclado.dados.prazo.data, padrao.dados.prazo.data);
  assert.deepEqual(mesclado.dados.horarios.dias, padrao.dados.horarios.dias);
});

test('estado guardado válido é mantido', () => {
  const padrao = estadoInicial('2026-12-16');
  const salvo = {
    ...padrao,
    modelo: 'horarios',
    formato: 'post',
    dados: {
      ...padrao.dados,
      horarios: { ...padrao.dados.horarios, titulo: 'Vagas amanhã' },
    },
  };

  const mesclado = mesclarComPadrao(salvo, padrao);
  assert.equal(mesclado.modelo, 'horarios');
  assert.equal(mesclado.formato, 'post');
  assert.equal(mesclado.dados.horarios.titulo, 'Vagas amanhã');
});

test('nome do arquivo diz o que é e de quando', () => {
  assert.equal(nomeDoArquivo('horarios', '2026-12-16'), 'aviso-horarios-2026-12-16.jpg');
});

test('descrição para leitor de tela lista só os horários livres', () => {
  const texto = descreverAviso({
    modelo: 'horarios',
    whatsapp: '31988208738',
    dados: {
      horarios: {
        chamada: 'Últimas vagas',
        titulo: 'Horários disponíveis',
        texto: '',
        dias: [
          { data: '2026-12-16', horarios: [{ hora: '09:00', preenchido: true }] },
          { data: '2026-12-17', horarios: [{ hora: '09:00' }, { hora: '10:00' }] },
        ],
      },
    },
  });

  assert.match(texto, /quarta-feira, 16\/12: sem vagas/);
  assert.match(texto, /quinta-feira, 17\/12: 09:00, 10:00/);
  assert.match(texto, /\(31\) 98820-8738/);
});
