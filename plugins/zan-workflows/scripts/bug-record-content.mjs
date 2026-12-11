function unescapeText(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#[xX][a-f\d]+);/gi, (entity, raw) => {
    const name = raw.toLowerCase();
    if (Object.hasOwn(named, name)) return named[name];
    const cp = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : entity;
  });
}
function parseAnchorOpenTag(part) {
  const match = part.match(/^<a\s+([^<>]+)>$/i);
  if (!match) return null;
  let rest = match[1].trim();
  const attrs = new Map();
  while (rest.length) {
    const attr = rest.match(/^([a-z][a-z0-9_-]*)\s*=\s*(["'])([^"'<>]*)\2(?:\s+|$)/i);
    if (!attr) return null;
    const name = attr[1].toLowerCase();
    if (!['href', 'target', 'rel'].includes(name) || attrs.has(name)) return null;
    attrs.set(name, attr[3]);
    rest = rest.slice(attr[0].length).trimStart();
  }
  const href = attrs.get('href');
  if (href === undefined) return null;
  const target = attrs.get('target');
  if (target !== undefined && !['_blank', '_self', '_parent', '_top'].includes(target.toLowerCase())) return null;
  const rel = attrs.get('rel');
  if (rel !== undefined && !/^(?:noopener|noreferrer|nofollow|external)(?:\s+(?:noopener|noreferrer|nofollow|external))*$/i.test(rel.trim())) return null;
  return unescapeText(href);
}

export function semanticBody(body) {
  // Tokenize before decoding entities: escaped user text is not HTML markup.
  const parts = body.trim().replace(/\r\n/g, '\n').split(/(<[^>]*>)/g);
  const block = /^<\/?(?:p|li|ul|br)(?:\s*\/)?>$/i;
  return JSON.stringify(parts.flatMap((part, index) => {
    if (!part || /^\s+$/.test(part) && (block.test(parts[index - 1] || '') || block.test(parts[index + 1] || ''))) return [];
    if (part[0] !== '<') return [['text', unescapeText(part)]];
    const href = parseAnchorOpenTag(part);
    if (href !== null) return [['link', href]];
    const tag = part.match(/^<(\/?)(p|ul|li|strong|b|br|a)\s*\/?>$/i);
    return [['tag', tag ? tag[1] + tag[2].toLowerCase().replace(/^b$/, 'strong') : part]];
  }));
}

export const bugRecordTitle = '【Bug 溯源与修复记录】';

export function hasBugRepairTitle(value) {
  if (typeof value !== 'string') return false;
  const visible = unescapeText(value.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ');
  return visible.includes(bugRecordTitle);
}
