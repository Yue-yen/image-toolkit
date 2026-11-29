import JSZip from 'jszip';
import { uniqueZipName } from './zip-names.js';

export function zipEntries(jobs) {
  const used = new Set();
  const entries = [];
  let renamed = false;
  for (const job of jobs) {
    if (job.state !== 'done' && job.state !== 'kept') continue;
    const blob = job.state === 'kept' ? job.file : job.resultBlob;
    if (!blob) continue;
    const name = uniqueZipName(job.name, used);
    if (name !== job.name) renamed = true;
    entries.push({ name, blob });
  }
  return { entries, renamed };
}

export async function buildZipBlob(entries) {
  const zip = new JSZip();
  for (const entry of entries) zip.file(entry.name, entry.blob);
  return zip.generateAsync({ type: 'blob' });
}
