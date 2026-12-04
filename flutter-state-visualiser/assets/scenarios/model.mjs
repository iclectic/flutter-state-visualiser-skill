export const node = (id, lane, row, kind, label, detail, options = {}) => ({
  id, lane, row, kind, label, detail, ...options,
});
export const edge = (from, to, kind = 'tree', label = '') => ({ from, to, kind, label });
export const event = (kind, title, beginner, developer, internals, options = {}) => ({
  kind, title, text: { beginner, developer, internals }, ...options,
});
export const ref = (line, file = 0, end = line) => ({ file, line, end });
export const file = (name, content) => ({ name, content: content.trim() });
export const source = (title, url) => ({ title, url });
export const flutter = 'https://api.flutter.dev/flutter';
export const framework = 'https://github.com/flutter/flutter/blob/737ba8f885dc774b53b442759999a312c9461e4e/packages/flutter/lib/src';
export const providerDocs = 'https://pub.dev/packages/provider/versions/6.1.5%2B1';
export const lane = (id, title, detail) => ({ id, title, detail });

export function steps(kind, title, summary, detail, options = {}) {
  return event(kind, title, summary, detail, detail, options);
}

export function intro(title, beginner, developer, internals) {
  return event('setup', title, beginner, developer, internals);
}
