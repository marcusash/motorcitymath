class Html {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  if (value instanceof Html) return value.text;
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Template tag: every value is escaped unless it is itself html`...`. */
export function html(strings, ...values) {
  return new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));
}

/** Only for HTML that is already escaped, such as the design parts. */
export const trusted = (text) => new Html(text);
