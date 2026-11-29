import { randomBytes } from 'node:crypto';

let lastMs = 0;
let counter = 0;

export function uuidv7(now = Date.now()): string {
    const bytes = randomBytes(16);
    if (now <= lastMs) {
        counter = (counter + 1) & 0xfff;
        if (counter === 0) lastMs += 1;
        now = lastMs;
    } else {
        lastMs = now;
        counter = bytes.readUInt16BE(6) & 0x7ff;
    }
    bytes.writeUIntBE(now, 0, 6);
    bytes[6] = 0x70 | (counter >> 8);
    bytes[7] = counter & 0xff;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
