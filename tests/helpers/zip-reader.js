'use strict';
// Minimal, dependency-free ZIP reader used by the release contract tests.
// It supports the two methods Python's zipfile writes for this project
// (stored and deflate) and verifies size and CRC when node:zlib exposes crc32.
const fs = require('node:fs');
const zlib = require('node:zlib');

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

function findEndOfCentralDirectory(buf) {
  const min = Math.max(0, buf.length - 22 - 0xffff);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) return i;
  }
  throw new Error('ZIP end-of-central-directory record not found');
}

function inflate(method, data) {
  if (method === 0) return data;
  if (method === 8) return zlib.inflateRawSync(data);
  throw new Error(`Unsupported ZIP compression method: ${method}`);
}

function open(file) {
  const buf = fs.readFileSync(file);
  const eocd = findEndOfCentralDirectory(buf);
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const index = new Map();

  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(offset) !== CENTRAL_SIG) throw new Error('Malformed ZIP central directory');
    const method = buf.readUInt16LE(offset + 10);
    const crc = buf.readUInt32LE(offset + 16);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const size = buf.readUInt32LE(offset + 24);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLength);
    index.set(name, { method, crc, compressedSize, size, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  function read(name) {
    const entry = index.get(name);
    if (!entry) return null;
    if (buf.readUInt32LE(entry.localOffset) !== LOCAL_SIG) throw new Error(`Malformed ZIP entry: ${name}`);
    const nameLength = buf.readUInt16LE(entry.localOffset + 26);
    const extraLength = buf.readUInt16LE(entry.localOffset + 28);
    const start = entry.localOffset + 30 + nameLength + extraLength;
    const data = inflate(entry.method, buf.subarray(start, start + entry.compressedSize));
    if (data.length !== entry.size) throw new Error(`ZIP entry size mismatch: ${name}`);
    if (typeof zlib.crc32 === 'function' && zlib.crc32(data) >>> 0 !== entry.crc) {
      throw new Error(`ZIP entry CRC mismatch: ${name}`);
    }
    return data.toString('utf8');
  }

  return { names: [...index.keys()], has: (name) => index.has(name), read };
}

module.exports = { open };
