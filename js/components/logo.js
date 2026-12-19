import { raw } from '../core/utils.js';

/** Tanda merek MyFile (dokumen + M + F) sebagai SVG inline; warna lewat CSS variable agar ikut tema. */
export function logoMark(cls = '') {
  return raw(`<svg class="logo-mark ${cls}" viewBox="0 0 64 76" fill="none" aria-hidden="true" focusable="false">
<g class="lm-frame" stroke-width="5.5" stroke-linejoin="round"><path pathLength="1" d="M33 5H14a8 8 0 0 0-8 8v50a8 8 0 0 0 8 8h36a8 8 0 0 0 8-8V45"/><path pathLength="1" class="lm-m" d="M17 62V38l10.5 11L38 38v24"/></g>
<path class="lm-fold" d="M38 4l20 20H44a6 6 0 0 1-6-6z"/>
<path pathLength="1" class="lm-f" d="M45 61V34.5h9M45 47h7" stroke-width="5.5" stroke-linejoin="round"/></svg>`);
}
