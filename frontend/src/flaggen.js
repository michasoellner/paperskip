import { h } from './dom.js'

// Eigene Zeichnungen, 24 × 16. Bild-Zeichen wie 🇩🇪 zeigt Windows nur als Buchstaben.
const stripes = (...colors) => colors.map((color, i) => `<path fill="${color}" d="M0 ${(16 / colors.length) * i}h24v${16 / colors.length}H0z"/>`).join('')
const upright = (...colors) => colors.map((color, i) => `<path fill="${color}" d="M${8 * i} 0h8v16h-8z"/>`).join('')
/** Stern oder Sonne: `turn` dreht den ersten Zacken, 0 zeigt nach oben. */
const star = (color, x, y, outer, inner, count = 5, turn = 0) => {
  const points = Array.from({ length: 2 * count }, (_, i) => { const at = (i / count) * Math.PI + turn, r = i % 2 ? inner : outer; return `${(x + r * Math.sin(at)).toFixed(2)} ${(y - r * Math.cos(at)).toFixed(2)}` })
  return `<path fill="${color}" d="M${points.join('L')}z"/>`
}
const wing = 'M12 4.9l.5-.7c-.1-.9.3-1.6 1.200-1.900.9-.2 1.700.2 2.200.900l-1.200.2c.3.3.5.6.5 1l-.9-.4c-.4.5-.4 1 0 1.500.6-.1 1.100-.4 1.500-.9.8-1 1.700-1.400 3-1.400-.2.5-.4.800-.8 1.100.5.1.9.1 1.300 0-.3.6-.7.900-1.200 1.100.4.2.8.2 1.200.100-.3.6-.8.900-1.400 1 .3.300.6.4 1 .4-.4.6-1 .8-1.700.7.2.300.4.500.7.6-.6.5-1.300.5-2 .2 0 .400.1.6.3.9-.8.1-1.400-.2-1.800-.8-.3.5-.3 1 .1 1.500l1.600.4c.4.2.5.500.4.9l-.6-.4-.1.7-.6-.6-.4.600-.4-.8-.9-.3c0 .700.200 1.200.6 1.700l-.8-.1-.1.800-.6-.4L12 14.300z'

const drawings = {
  de: stripes('#000', '#d00', '#ffce00'),
  en: `<path fill="#012169" d="M0 0h24v16H0z"/><path stroke="#fff" stroke-width="3.200" d="M0 0l24 16M24 0L0 16"/><path stroke="#c8102e" stroke-width="1.100" d="M-.3.4l12 8M23.700-.4l-12 8M24.300 15.600l-12-8M.3 16.400l12-8"/>
    <path stroke="#fff" stroke-width="5.300" d="M12 0v16M0 8h24"/><path stroke="#c8102e" stroke-width="3.200" d="M12 0v16M0 8h24"/>`,
  ku: stripes('#ed2024', '#fff', '#278e43') + star('#febd11', 12, 8, 4.2, 2.7, 21),
  pl: stripes('#fff', '#dc143c'),
  ro: upright('#002b7f', '#fcd116', '#ce1126'),
  sq: `<path fill="#e41e20" d="M0 0h24v16H0z"/><path d="${wing}"/><path transform="matrix(-1 0 0 1 24 0)" d="${wing}"/>`,
  tr: `<path fill="#e30a17" d="M0 0h24v16H0z"/><circle cx="8" cy="8" r="4" fill="#fff"/><circle cx="9" cy="8" r="3.200" fill="#e30a17"/>${star('#fff', 13.1, 8, 2, 0.76, 5, -Math.PI / 2)}`,
  ru: stripes('#fff', '#0039a6', '#d52b1e'),
  uk: stripes('#0057b7', '#ffd700'),
  ar: stripes('#007a3d', '#fff', '#000') + [6, 12, 18].map((x) => star('#ce1126', x, 8, 2, 0.76)).join(''), // Syrien, von dort kommen in Deutschland die meisten, die Arabisch sprechen
}

export function flag(key) {
  const el = h('span', { class: 'flagge', 'aria-hidden': 'true' })
  el.innerHTML = `<svg viewBox="0 0 24 16">${drawings[key]}</svg>` // eigene, mitgelieferte Zeichnung
  return el
}
