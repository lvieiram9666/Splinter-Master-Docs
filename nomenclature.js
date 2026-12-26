export function buildDocumentName(base = '', parts = []) {
  const segments = [base];
  for (const part of Array.isArray(parts) ? parts : []) {
    segments.push(part?.name);
    for (const element of Array.isArray(part?.elements) ? part.elements : []) {
      segments.push(typeof element === 'string' ? element : element?.value);
    }
  }
  const name = segments
    .map(value => String(value ?? '').replace(/[\\u0000-\\u001f]/g, ' ').replace(/\\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' - ')
    .slice(0, 180);
  return name || 'Novo documento';
}

export function safeDocumentFilename(value) {
  return String(value || 'Novo documento')
    .replace(/[\\u0000-\\u001f]/g, '')
    .replace(/[\\\\/:*?"<>|]/g, '-')
    .replace(/\\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 150) || 'documento';
}
