export function uniqueZipName(filename, used) {
  const clean = `${filename ?? ''}`.trim() || 'image';
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let index = 1;
  let next = `${base}_${index}${ext}`;
  while (used.has(next)) {
    index += 1;
    next = `${base}_${index}${ext}`;
  }
  used.add(next);
  return next;
}
