// 20言語。文は lang/*.json、鍵の抜けは日本語の原本で補う。
export const LANGS = { ja: '日本語', en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', it: 'Italiano', ko: '한국어', 'zh-Hant': '繁體中文', id: 'Bahasa Indonesia', ru: 'Русский', vi: 'Tiếng Việt', tr: 'Türkçe', th: 'ไทย', ar: 'العربية', hi: 'हिन्दी', bn: 'বাংলা', ur: 'اردو', sw: 'Kiswahili', ta: 'தமிழ்' };
export let L = null, code = 'ja'; const cache = {};
export function detect() {
  let s; try { s = localStorage.getItem('yamataikoku.lang'); } catch {}
  for (const c of [s, ...(navigator.languages || [navigator.language])]) { if (!c) continue; if (LANGS[c]) return c; const b = c.toLowerCase().split('-')[0]; if (b === 'zh') return 'zh-Hant'; if (b === 'in') return 'id'; if (LANGS[b]) return b; }
  return 'en';
}
export async function setLang(c, keep) {
  if (!cache[c]) { const r = await fetch(`lang/${c}.json`); if (!r.ok) throw Error(c); cache[c] = await r.json(); }
  L = cache[c]; code = c; if (keep) try { localStorage.setItem('yamataikoku.lang', c); } catch {}
  const h = document.documentElement; h.lang = c; h.dir = c === 'ar' || c === 'ur' ? 'rtl' : 'ltr'; document.title = L.ui.title;
}
export const t = (k, v = {}) => (L.ui[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
export const num = n => Math.round(n).toLocaleString('en-US');
