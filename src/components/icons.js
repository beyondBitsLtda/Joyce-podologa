/**
 * Ícones em SVG inline.
 *
 * Inline em vez de biblioteca ou sprite: são poucos, herdam currentColor e não
 * custam uma requisição nem uma dependência.
 */

import { s } from '../lib/dom.js';

const base = (props, ...filhos) =>
  s(
    'svg',
    {
      width: props.tamanho ?? 19,
      height: props.tamanho ?? 19,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': props.espessura ?? 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    ...filhos
  );

export const iconeInicio = (props = {}) =>
  base(props, s('path', { d: 'M4 10.5L12 4l8 6.5V20H4z' }));

export const iconeAgenda = (props = {}) =>
  base(
    props,
    s('rect', { x: 3.5, y: 5, width: 17, height: 15, rx: 3 }),
    s('path', { d: 'M8 3.5v3M16 3.5v3M3.5 10h17' })
  );

export const iconePacientes = (props = {}) =>
  base(
    props,
    s('circle', { cx: 12, cy: 8, r: 3.4 }),
    s('path', { d: 'M5.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6' })
  );

export const iconeBusca = (props = {}) =>
  base(
    { tamanho: 17, espessura: 1.9, ...props },
    s('circle', { cx: 11, cy: 11, r: 6.5 }),
    s('path', { d: 'M16 16l4 4' })
  );

export const iconeCheck = (props = {}) =>
  base({ tamanho: 27, espessura: 2, ...props }, s('path', { d: 'M20 6L9 17l-5-5' }));

export const iconeAlerta = (props = {}) =>
  base(
    { tamanho: 18, espessura: 1.9, ...props },
    s('path', { d: 'M12 3.5L21 19H3z' }),
    s('path', { d: 'M12 10v4M12 16.5v.5' })
  );

export const iconeEquipe = (props = {}) =>
  base(
    props,
    s('circle', { cx: 9.5, cy: 8.5, r: 3 }),
    s('path', { d: 'M3.5 19.5c0-3.1 2.7-5.2 6-5.2s6 2.1 6 5.2' }),
    s('path', { d: 'M16.5 6.2a3 3 0 010 5.6M18 14.9c1.6.8 2.5 2.4 2.5 4.6' })
  );

/** Megafone: avisos para o WhatsApp. */
export const iconeAvisos = (props = {}) =>
  base(
    props,
    s('path', { d: 'M4 10.2v3.6a1 1 0 001 1h2.2L14 19V5L7.2 9.2H5a1 1 0 00-1 1z' }),
    s('path', { d: 'M7.5 15l1.4 4.3' }),
    s('path', { d: 'M17.5 9.2a3.6 3.6 0 010 5.6' })
  );

export const iconeRelogio = (props = {}) =>
  base(props, s('circle', { cx: 12, cy: 12, r: 8.5 }), s('path', { d: 'M12 7.5V12l3 2' }));

export const iconeCompartilhar = (props = {}) =>
  base(
    { tamanho: 18, espessura: 1.9, ...props },
    s('circle', { cx: 18, cy: 5.5, r: 2.6 }),
    s('circle', { cx: 6, cy: 12, r: 2.6 }),
    s('circle', { cx: 18, cy: 18.5, r: 2.6 }),
    s('path', { d: 'M8.4 13.3l7.2 4M15.6 6.8l-7.2 4' })
  );

export const iconeBaixar = (props = {}) =>
  base(
    { tamanho: 18, espessura: 1.9, ...props },
    s('path', { d: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14' })
  );

export const iconeCopiar = (props = {}) =>
  base(
    { tamanho: 18, espessura: 1.9, ...props },
    s('rect', { x: 8.5, y: 8.5, width: 11, height: 11, rx: 2.5 }),
    s('path', { d: 'M15.5 8.5V6A1.5 1.5 0 0014 4.5H6A1.5 1.5 0 004.5 6v8A1.5 1.5 0 006 15.5h2.5' })
  );

export const iconeManual = (props = {}) =>
  base(
    props,
    s('path', { d: 'M4 5.5A1.5 1.5 0 015.5 4H10a2 2 0 012 2v13a2 2 0 00-2-2H5.5A1.5 1.5 0 014 15.5z' }),
    s('path', { d: 'M20 5.5A1.5 1.5 0 0018.5 4H14a2 2 0 00-2 2v13a2 2 0 012-2h4.5a1.5 1.5 0 001.5-1.5z' })
  );
