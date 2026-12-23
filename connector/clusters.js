// Texts are packed in STXL-CLUSTD. The field starts like a real SAP cluster (version, code page 4103), so a plain table read shows nothing readable.
// SAP packs with its own method (LZH). Here it is deflate, which is the one difference. RFC_READ_TEXT unpacks it, as in SAP.
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const HEAD = 'FF060201010280003431303300000000', ROW = 7902;
// lines: [[format, text], ...]. Gives the parts for SRTF2 0, 1, 2 ...
export const pack = lines => { const s = (HEAD + deflateRawSync(Buffer.from(lines.map(l => l.join('\t')).join('\n')), { level: 1 }).toString('hex').toUpperCase()), out = []; for (let i = 0; i < s.length; i += 2 * ROW) out.push(s.slice(i, i + 2 * ROW)); return out; };
export const unpack = parts => inflateRawSync(Buffer.from(parts.join('').slice(HEAD.length), 'hex')).toString().split('\n').map(l => { const i = l.indexOf('\t'); return [l.slice(0, i), l.slice(i + 1)]; });
