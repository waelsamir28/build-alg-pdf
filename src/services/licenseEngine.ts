/**
 * ALG - PDF STUDIO Offline Cryptographic Licensing Engine
 * Uses pure JS SHA-256 + HMAC-SHA256 so results are 100% identical
 * across Electron main process, browser renderer, and standalone offline keygen.
 */

export const APP_LICENSE_NAME = 'ALG - PDF STUDIO';
export const SUPPORT_PHONE_LOCAL = '01222355769';
export const SUPPORT_WHATSAPP_INTL = '201222355769';
export const SUPPORT_ENGINEER = 'م / وائل الجمال';
export const TRIAL_TOTAL_DAYS = 10;

// Shared cryptographic master secret (must match electron/main.cjs and admin-keygen/index.html)
const MASTER_SALT = 'ALG-PDF-STUDIO::WAEL-ELGAMAL::2026::V1::MASTER-KEY';

function utf8ToBytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0xd800 || code >= 0xe000) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      i++;
      code = 0x10000 + (((code & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return bytes;
}

function sha256Bytes(messageBytes: number[]): number[] {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const l = messageBytes.length * 8;
  const padded = messageBytes.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56) padded.push(0);

  const highBits = Math.floor(l / 0x100000000);
  const lowBits = l >>> 0;
  padded.push(
    (highBits >>> 24) & 0xff,
    (highBits >>> 16) & 0xff,
    (highBits >>> 8) & 0xff,
    highBits & 0xff,
    (lowBits >>> 24) & 0xff,
    (lowBits >>> 16) & 0xff,
    (lowBits >>> 8) & 0xff,
    lowBits & 0xff
  );

  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const w = new Array<number>(64);

  for (let i = 0; i < padded.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] =
        (padded[i + t * 4] << 24) |
        (padded[i + t * 4 + 1] << 16) |
        (padded[i + t * 4 + 2] << 8) |
        padded[i + t * 4 + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }

  const out: number[] = [];
  for (const word of H) {
    out.push(
      (word >>> 24) & 0xff,
      (word >>> 16) & 0xff,
      (word >>> 8) & 0xff,
      word & 0xff
    );
  }
  return out;
}

export function hmacSha256Hex(key: string, message: string): string {
  let keyBytes = utf8ToBytes(key);
  if (keyBytes.length > 64) {
    keyBytes = sha256Bytes(keyBytes);
  }
  while (keyBytes.length < 64) {
    keyBytes.push(0);
  }

  const oKeyPad = keyBytes.map((b) => b ^ 0x5c);
  const iKeyPad = keyBytes.map((b) => b ^ 0x36);
  const inner = sha256Bytes(iKeyPad.concat(utf8ToBytes(message)));
  const outer = sha256Bytes(oKeyPad.concat(inner));

  return outer.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function normalizeHardwareId(rawId: string): string {
  return rawId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatHardwareIdFromRaw(rawMachineId: string): string {
  const hash = hmacSha256Hex('ALG-HWID-SALT-2026', rawMachineId.trim().toUpperCase());
  return `HW-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;
}

export function generateActivationKey(hardwareId: string, appName = APP_LICENSE_NAME): string {
  const cleanHwid = normalizeHardwareId(hardwareId);
  const cleanApp = appName.trim().toUpperCase();
  const payload = `${cleanHwid}|${cleanApp}|LIFETIME_LICENSE_V1`;
  const digest = hmacSha256Hex(MASTER_SALT, payload);
  return `ALG-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}

export function verifyActivationKey(
  hardwareId: string,
  inputKey: string,
  appName = APP_LICENSE_NAME
): boolean {
  if (!hardwareId || !inputKey) return false;
  const expected = generateActivationKey(hardwareId, appName).replace(/[^A-Z0-9]/g, '');
  const provided = inputKey.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (expected.length !== provided.length) return false;

  // Constant-time string comparison
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

export function signTrialRecord(record: {
  hardwareId: string;
  installTs: number;
  lastSeenTs: number;
  activationKey?: string;
  activatedAt?: number;
}): string {
  const payload = [
    normalizeHardwareId(record.hardwareId),
    record.installTs,
    record.lastSeenTs,
    record.activationKey || '',
    record.activatedAt || 0,
  ].join('::');
  return hmacSha256Hex(MASTER_SALT + '::TRIAL_SEAL', payload);
}

export function buildWhatsAppActivationUrl(hardwareId: string): string {
  const message = [
    'السلام عليكم م / وائل الجمال،',
    `أرغب في تفعيل نسخة برنامج: *${APP_LICENSE_NAME}*`,
    `كود الجهاز (Hardware ID):`,
    `\`${hardwareId}\``,
    'شكراً لدعمكم الفني.',
  ].join('\n');
  return `https://wa.me/${SUPPORT_WHATSAPP_INTL}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppSupportUrl(): string {
  const message = `السلام عليكم م / وائل الجمال، أحتاج مساعدة فنية في برنامج ${APP_LICENSE_NAME}.`;
  return `https://wa.me/${SUPPORT_WHATSAPP_INTL}?text=${encodeURIComponent(message)}`;
}
