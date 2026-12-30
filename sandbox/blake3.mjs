// Spec-compliant BLAKE3-256 (single-chunk <=1024B & multi-chunk Merkle tree) for exact parity with Blood std.hash.blake3
const IV = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);
const MSG_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const CHUNK_START = 1;
const CHUNK_END = 2;
const PARENT = 4;
const ROOT = 8;

function rotr32(x, n) {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

function g(state, a, b, c, d, mx, my) {
  state[a] = (state[a] + state[b] + mx) >>> 0;
  state[d] = rotr32(state[d] ^ state[a], 16);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotr32(state[b] ^ state[c], 12);
  state[a] = (state[a] + state[b] + my) >>> 0;
  state[d] = rotr32(state[d] ^ state[a], 8);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotr32(state[b] ^ state[c], 7);
}

function round(state, m) {
  g(state, 0, 4, 8, 12, m[0], m[1]);
  g(state, 1, 5, 9, 13, m[2], m[3]);
  g(state, 2, 6, 10, 14, m[4], m[5]);
  g(state, 3, 7, 11, 15, m[6], m[7]);
  g(state, 0, 5, 10, 15, m[8], m[9]);
  g(state, 1, 6, 11, 12, m[10], m[11]);
  g(state, 2, 7, 8, 13, m[12], m[13]);
  g(state, 3, 4, 9, 14, m[14], m[15]);
}

function compress(cv, blockWords, counter, blockLen, flags) {
  const state = new Uint32Array([
    cv[0], cv[1], cv[2], cv[3], cv[4], cv[5], cv[6], cv[7],
    IV[0], IV[1], IV[2], IV[3],
    counter >>> 0, Math.floor(counter / 0x100000000) >>> 0,
    blockLen >>> 0, flags >>> 0,
  ]);
  let m = new Uint32Array(blockWords);
  for (let r = 0; r < 7; r++) {
    round(state, m);
    if (r < 6) {
      const next = new Uint32Array(16);
      for (let i = 0; i < 16; i++) next[i] = m[MSG_PERM[i]];
      m = next;
    }
  }
  for (let i = 0; i < 8; i++) {
    state[i] ^= state[i + 8];
    state[i + 8] ^= cv[i];
  }
  return state;
}

function bytesToWords(bytes, offset, len) {
  const words = new Uint32Array(16);
  const view = new DataView(new ArrayBuffer(64));
  for (let i = 0; i < len; i++) view.setUint8(i, bytes[offset + i]);
  for (let i = 0; i < 16; i++) words[i] = view.getUint32(i * 4, true);
  return words;
}

function chunkOutput(bytes, start, len, chunkCounter) {
  let cv = new Uint32Array(IV);
  const blocks = Math.max(1, Math.ceil(len / 64));
  for (let b = 0; b < blocks; b++) {
    const off = start + b * 64;
    const blen = Math.min(64, Math.max(0, len - b * 64));
    const words = bytesToWords(bytes, off, blen);
    let flags = 0;
    if (b === 0) flags |= CHUNK_START;
    if (b === blocks - 1) flags |= CHUNK_END;
    if (b === blocks - 1) {
      return { cv, words, counter: chunkCounter, blockLen: blen, flags };
    }
    cv = compress(cv, words, chunkCounter, blen, flags).slice(0, 8);
  }
}

function parentOutput(leftCv, rightCv) {
  const words = new Uint32Array(16);
  words.set(leftCv, 0);
  words.set(rightCv, 8);
  return { cv: new Uint32Array(IV), words, counter: 0, blockLen: 64, flags: PARENT };
}

export function blake3Hex(input) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  const cvStack = [];
  const totalChunks = Math.max(1, Math.ceil(bytes.length / 1024));
  let out;
  for (let c = 0; c < totalChunks; c++) {
    const start = c * 1024;
    const len = Math.min(1024, Math.max(0, bytes.length - start));
    out = chunkOutput(bytes, start, len, c);
    if (c < totalChunks - 1) {
      let cv = compress(out.cv, out.words, out.counter, out.blockLen, out.flags).slice(0, 8);
      let total = c + 1;
      while ((total & 1) === 0) {
        const left = cvStack.pop();
        const pout = parentOutput(left, cv);
        cv = compress(pout.cv, pout.words, 0, 64, PARENT).slice(0, 8);
        total >>>= 1;
      }
      cvStack.push(cv);
    }
  }
  while (cvStack.length > 0) {
    const right = compress(out.cv, out.words, out.counter, out.blockLen, out.flags).slice(0, 8);
    const left = cvStack.pop();
    out = parentOutput(left, right);
  }
  const rootWords = compress(out.cv, out.words, out.counter, out.blockLen, out.flags | ROOT);
  const buf = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) buf.writeUInt32LE(rootWords[i], i * 4);
  return buf.toString('hex');
}
