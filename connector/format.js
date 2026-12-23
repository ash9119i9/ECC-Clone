// How values look inside the fixed-width rows of RFC_READ_TABLE. The module moves each value into LENG characters
// (the dictionary length), not the output length. A number needs room for its point and minus sign as well,
// so a full number loses its first digits and gets a star: 10.0 in a DEC 3,1 field arrives as "*.0".
export const INTTYPE = { CHAR: 'C', CLNT: 'C', CUKY: 'C', UNIT: 'C', LANG: 'C', LCHR: 'C', ACCP: 'N', NUMC: 'N', DATS: 'D', TIMS: 'T', CURR: 'P', QUAN: 'P', DEC: 'P', FLTP: 'F', INT1: 'b', INT2: 's', INT4: 'X', RAW: 'X', LRAW: 'X' };

export function formatPacked(n, len, dec) {
  let s = Math.abs(n).toFixed(dec); const neg = n < 0 && Number(s) !== 0;
  if (neg) s += '-'; else if (s.length < len) s += ' '; // the last place belongs to the sign
  return s.length <= len ? s.padStart(len) : '*' + s.slice(1 - len);
}
export function formatFloat(n, len) { // 16 characters leave room for 10 digits
  const [m, e] = Math.abs(n).toExponential(len - 7).split('e');
  return `${n < 0 ? '-' : ' '}${m}E${e[0]}${e.slice(1).padStart(2, '0')}`.slice(0, len);
}
// All values that would arrive as this cut-off text.
export function packedCandidates(cell, len, dec) {
  const digits = cell.replace(/\D/g, ''), base = Number(digits || 0), step = 10 ** digits.length, out = [];
  for (let h = 0; h < 10 ** Math.max(1, len - digits.length); h++) for (const sign of [1, -1]) {
    const v = Number((sign * (h * step + base) / 10 ** dec).toFixed(dec));
    if ((sign > 0 || v) && formatPacked(v, len, dec) === cell) out.push(v);
  }
  return out;
}
