/**
 * P-256 public keys as atproto multikeys (`z` + base58btc of `0x80 0x24` and the compressed
 * point), and ES256 signatures in the low-S form atproto verifiers require.
 *
 * Phase A accepted P-256 only, so WebCrypto can verify every key it publishes. Phase B also
 * recognises secp256k1 multikeys, without verifying with them: Cirrus signs the repository
 * with one, and the document only has to publish it. The point
 * decompression follows the curve equation, as Rat King's `packages/lexicon/did-key.ts`
 * (joelhooks/rat-king@02065c35, MIT) does; this is a separate implementation over BigInt.
 */
import { Result } from 'effect';

export type KeyRefused = { readonly _tag: 'KeyRefused'; readonly reason: string };
const refuse = (reason: string): KeyRefused => ({ _tag: 'KeyRefused', reason });

/** The multicodec prefix of a compressed P-256 public key (`p256-pub`, 0x1200). */
const p256Prefix = [0x80, 0x24] as const;
export const multikeyPattern = /^zDn[1-9A-HJ-NP-Za-km-z]{46}$/;

// Curve P-256 (FIPS 186-4, D.1.2.3).
const p = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const b = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
/** The group order. */
export const curveOrder = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export const base58btc = {
  encode(bytes: Uint8Array): string {
    let value = 0n;
    for (const byte of bytes) value = (value << 8n) | BigInt(byte);
    let text = '';
    while (value > 0n) {
      text = alphabet[Number(value % 58n)] + text;
      value /= 58n;
    }
    for (const byte of bytes) {
      if (byte !== 0) break;
      text = `1${text}`;
    }
    return text;
  },
  decode(text: string): Uint8Array | undefined {
    let value = 0n;
    for (const char of text) {
      const digit = alphabet.indexOf(char);
      if (digit < 0) return undefined;
      value = value * 58n + BigInt(digit);
    }
    const bytes: Array<number> = [];
    while (value > 0n) {
      bytes.unshift(Number(value & 0xffn));
      value >>= 8n;
    }
    for (const char of text) {
      if (char !== '1') break;
      bytes.unshift(0);
    }
    return Uint8Array.from(bytes);
  },
};

const toBigInt = (bytes: Uint8Array): bigint => {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
};

const toBytes32 = (value: bigint): Uint8Array => {
  const bytes = new Uint8Array(32);
  let rest = value;
  for (let index = 31; index >= 0; index -= 1) {
    bytes[index] = Number(rest & 0xffn);
    rest >>= 8n;
  }
  return bytes;
};

const mod = (value: bigint, modulus: bigint): bigint => ((value % modulus) + modulus) % modulus;

const power = (base: bigint, exponent: bigint, modulus: bigint): bigint => {
  let result = 1n;
  let square = mod(base, modulus);
  let rest = exponent;
  while (rest > 0n) {
    if (rest & 1n) result = (result * square) % modulus;
    square = (square * square) % modulus;
    rest >>= 1n;
  }
  return result;
};

/** A short Weierstrass curve `y² = x³ + ax + b` over a prime field with `p ≡ 3 (mod 4)`. */
type Curve = { readonly p: bigint; readonly a: bigint; readonly b: bigint };
const p256: Curve = { p, a: -3n, b };
// Curve secp256k1 (SEC 2, 2.4.1).
const secp256k1: Curve = {
  p: 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn,
  a: 0n,
  b: 7n,
};

/** `y` on the curve for `x` with the given parity, or `undefined` if `x` is not on it. */
const yOn = (curve: Curve, x: bigint, odd: boolean): bigint | undefined => {
  if (x >= curve.p) return undefined;
  const rhs = mod(x * x * x + curve.a * x + curve.b, curve.p);
  // p ≡ 3 (mod 4), so a square root is rhs^((p+1)/4).
  const root = power(rhs, (curve.p + 1n) / 4n, curve.p);
  if ((root * root) % curve.p !== rhs) return undefined;
  return (root & 1n) === (odd ? 1n : 0n) ? root : curve.p - root;
};

const yFor = (x: bigint, odd: boolean): bigint | undefined => yOn(p256, x, odd);

/** The multicodec prefix of a compressed secp256k1 public key (`secp256k1-pub`, 0xe7). */
const secp256k1Prefix = [0xe7, 0x01] as const;
/** A secp256k1 multikey, the kind Cirrus signs a repository with. */
export const secp256k1MultikeyPattern = /^zQ3s[1-9A-HJ-NP-Za-km-z]{45}$/;

/** Whether a text is a secp256k1 multikey whose point lies on the curve. */
export const isSecp256k1Multikey = (multibase: string): boolean => {
  if (!secp256k1MultikeyPattern.test(multibase)) return false;
  const bytes = base58btc.decode(multibase.slice(1));
  if (bytes?.length !== 35) return false;
  const [first, second, sign] = bytes;
  if (first !== secp256k1Prefix[0] || second !== secp256k1Prefix[1]) return false;
  if (sign !== 2 && sign !== 3) return false;
  return yOn(secp256k1, toBigInt(bytes.subarray(3)), sign === 3) !== undefined;
};

/** Encode an uncompressed P-256 point (`0x04 ‖ x ‖ y`, as WebCrypto exports it). */
export const encodeP256Multikey = (raw: Uint8Array): Result.Result<string, KeyRefused> => {
  if (raw.length !== 65 || raw[0] !== 0x04) return Result.fail(refuse('not a 65-byte point'));
  const odd = ((raw[64] ?? 0) & 1) === 1;
  const compressed = Uint8Array.from([...p256Prefix, odd ? 3 : 2, ...raw.subarray(1, 33)]);
  return Result.succeed(`z${base58btc.encode(compressed)}`);
};

/** Decode a P-256 multikey to its uncompressed point, checking it lies on the curve. */
export const decodeP256Multikey = (
  multibase: string,
): Result.Result<Uint8Array<ArrayBuffer>, KeyRefused> => {
  if (!multikeyPattern.test(multibase)) return Result.fail(refuse('not a P-256 multikey'));
  const bytes = base58btc.decode(multibase.slice(1));
  if (bytes?.length !== 35 || bytes[0] !== p256Prefix[0] || bytes[1] !== p256Prefix[1]) {
    return Result.fail(refuse('not a P-256 multikey'));
  }
  const sign = bytes[2];
  if (sign !== 2 && sign !== 3) return Result.fail(refuse('not a compressed point'));
  const xBytes = bytes.subarray(3);
  const y = yFor(toBigInt(xBytes), sign === 3);
  if (y === undefined) return Result.fail(refuse('not a point on P-256'));
  return Result.succeed(Uint8Array.from([0x04, ...xBytes, ...toBytes32(y)]));
};

export const didKeyPrefix = 'did:key:';

/** A verifying CryptoKey for a P-256 multikey. */
export const importP256Multikey = async (multibase: string): Promise<CryptoKey | undefined> => {
  const point = decodeP256Multikey(multibase);
  if (Result.isFailure(point)) return undefined;
  return crypto.subtle.importKey(
    'raw',
    point.success,
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['verify'],
  );
};

const halfOrder = curveOrder >> 1n;

/** Whether a 64-byte `r ‖ s` signature has `s` in the lower half of the order. */
export const isLowS = (signature: Uint8Array): boolean =>
  signature.length === 64 && toBigInt(signature.subarray(32)) <= halfOrder;

/**
 * The low-S form of a 64-byte `r ‖ s` signature: `s` becomes `n − s` when it is high. Any
 * other length is returned unchanged, for the verifier to refuse.
 */
export const toLowS = (signature: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> => {
  const s = toBigInt(signature.subarray(32));
  if (signature.length !== 64 || s <= halfOrder) return signature;
  return Uint8Array.from([...signature.subarray(0, 32), ...toBytes32(curveOrder - s)]);
};

/** Sign with ES256 and return the low-S `r ‖ s` form. */
export const signLowS = async (
  key: CryptoKey,
  bytes: BufferSource,
): Promise<Uint8Array<ArrayBuffer>> =>
  toLowS(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes)));
