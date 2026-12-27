export function normalizeNomenclature(parts = []) {
  if (!Array.isArray(parts)) return [];
  return parts.map(part => {
    const name = String(part?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const elements = (Array.isArray(part?.elements) ? part.elements : [])
      .map(element => ({
        id: String(element?.id ?? ''),
        value: String(typeof element === 'string' ? element : (element?.value ?? ''))
          .replace(/\s+/g, ' ').trim().slice(0, 80)
      }))
      .filter(element => element.value)
      .filter((element, index, all) =>
        all.findIndex(item => item.value.toLocaleLowerCase('pt-BR') === element.value.toLocaleLowerCase('pt-BR')) === index
      );
    return { id: String(part?.id ?? ''), name, elements };
  }).filter(part => part.name && part.elements.length);
}

export function buildDocumentName(base = '', parts = [], selections = {}, includeToday = false, now = new Date()) {
  const documentName = String(base ?? '').replace(/\s+/g, ' ').trim();
  if (!documentName) return '';

  const segments = [documentName];
  if (includeToday && now instanceof Date && !Number.isNaN(now.getTime())) {
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    segments.push('Data ' + day + '/' + month + '/' + year);
  }
  for (const part of Array.isArray(parts) ? parts : []) {
    const selected = String(selections?.[part?.id] ?? '').trim();
    if (!selected) continue;
    const allowed = (Array.isArray(part?.elements) ? part.elements : [])
      .some(element => String(typeof element === 'string' ? element : element?.value ?? '').trim() === selected);
    if (allowed) segments.push(part.name ? part.name + ' ' + selected : selected);
  }
  return segments
    .map(value => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' - ')
    .slice(0, 180);
}

export function safeDocumentFilename(value) {
  return String(value || 'Novo documento')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 150) || 'documento';
}
