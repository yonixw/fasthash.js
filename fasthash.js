const fs = require("fs").promises;
const crypto = require("crypto");

/**
 * FastHash.js - Progressive hashing for efficient file comparison
 * Implements 7-level progressive hashing optimized for sparse duplicate detection
 */

class FastHash {
  constructor() {
    this.crcTable = this._generateCRCTable();
  }

  /**
   * Generate CRC32 lookup table
   */
  _generateCRCTable() {
    const table = new Array(256);
    for (let i = 0; i < 256; i++) {
      let crc = i;
      for (let j = 0; j < 8; j++) {
        crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
      }
      table[i] = crc;
    }
    return table;
  }

  /**
   * Calculate CRC32 of buffer
   */
  _crc32(buffer) {
    let crc = 0xffffffff;
    for (let i = 0; i < buffer.length; i++) {
      crc = this.crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * Seeded random number generator for deterministic sampling
   */
  _seedRandom(seed) {
    let state = seed;
    return function () {
      state = (state * 1664525 + 1013904223) % 0x100000000;
      return state / 0x100000000;
    };
  }

  /**
   * Create empty hash state
   */
  _createHashState(fileSize) {
    return {
      level: 0,
      fileSize: fileSize,
      hashes: {},
      metadata: {
        sampledPositions: [],
        computeTime: 0,
        lastModified: new Date(),
      },
    };
  }

  /**
   * Read file content efficiently
   */
  async _readFileContent(filePath) {
    const stats = await fs.stat(filePath);
    const fileSize = stats.size;
    const fileHandle = await fs.open(filePath, "r");

    return {
      fileSize,
      fileHandle,
      stats,
      async readByteAt(position) {
        if (position >= fileSize) return 0;
        const buffer = Buffer.alloc(1);
        await fileHandle.read(buffer, 0, 1, position);
        return buffer[0];
      },
      async readBytes(position, length) {
        if (position >= fileSize) return Buffer.alloc(0);
        const actualLength = Math.min(length, fileSize - position);
        const buffer = Buffer.alloc(actualLength);
        await fileHandle.read(buffer, 0, actualLength, position);
        return buffer;
      },
      async readAll() {
        const buffer = Buffer.alloc(fileSize);
        await fileHandle.read(buffer, 0, fileSize, 0);
        return buffer;
      },
      async close() {
        await fileHandle.close();
      },
    };
  }

  /**
   * Level 1: Basic metadata hash (first/middle/last byte + size)
   */
  async _computeLevel1(fileReader) {
    const { fileSize } = fileReader;
    const buffer = Buffer.alloc(11);

    if (fileSize === 0) {
      // Empty file - all zeros
      buffer.writeBigUInt64BE(BigInt(0), 3);
      return buffer;
    }

    const firstByte = await fileReader.readByteAt(0);
    const middleByte =
      fileSize > 1
        ? await fileReader.readByteAt(Math.floor(fileSize / 2))
        : firstByte;
    const lastByte =
      fileSize > 1 ? await fileReader.readByteAt(fileSize - 1) : firstByte;

    buffer[0] = firstByte;
    buffer[1] = middleByte;
    buffer[2] = lastByte;
    buffer.writeBigUInt64BE(BigInt(fileSize), 3);

    return buffer;
  }

  /**
   * Level 2: CRC32 of 2-byte hash with paging N/10 (10 bytes)
   */
  async _computeLevel2(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return Buffer.from([0, 0, 0, 0]);

    const pageSize = Math.max(1, Math.floor(fileSize / 10));
    const samples = [];

    for (let i = 0; i < 10; i++) {
      const pos = Math.min(i * pageSize, fileSize - 1);
      const byte = await fileReader.readByteAt(pos);
      samples.push(byte);
    }

    const crc = this._crc32(Buffer.from(samples));
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32BE(crc, 0);
    return buffer;
  }

  /**
   * Level 3: Random sampling (10 bytes) using file size as seed
   */
  async _computeLevel3(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return Buffer.from([0, 0, 0, 0]);

    const rng = this._seedRandom(fileSize);
    const chunkSize = Math.max(1, Math.floor(fileSize / 100));
    const samples = [];

    for (let i = 0; i < 10; i++) {
      const chunkIndex = Math.floor(rng() * 100);
      const pos = Math.min(
        chunkIndex * chunkSize + Math.floor(rng() * chunkSize),
        fileSize - 1,
      );
      const byte = await fileReader.readByteAt(pos);
      samples.push(byte);
    }

    const crc = this._crc32(Buffer.from(samples));
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32BE(crc, 0);
    return buffer;
  }

  /**
   * Level 4: CRC32 with 1024 bytes
   */
  async _computeLevel4(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return Buffer.from([0, 0, 0, 0]);

    const readSize = Math.min(1024, fileSize);
    const buffer = await fileReader.readBytes(0, readSize);

    const crc = this._crc32(buffer);
    const result = Buffer.alloc(4);
    result.writeUInt32BE(crc, 0);
    return result;
  }

  /**
   * Level 5: Random sampling (1024 bytes) using file size as seed
   */
  async _computeLevel5(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return Buffer.from([0, 0, 0, 0]);

    const rng = this._seedRandom(fileSize + 1); // Different seed than level 3
    const chunkSize = Math.max(1, Math.floor(fileSize / 1000));
    const samples = [];

    const sampleCount = Math.min(1024, fileSize);
    for (let i = 0; i < sampleCount; i++) {
      const chunkIndex = Math.floor(rng() * 1000);
      const pos = Math.min(
        chunkIndex * chunkSize + Math.floor(rng() * chunkSize),
        fileSize - 1,
      );
      const byte = await fileReader.readByteAt(pos);
      samples.push(byte);
    }

    const crc = this._crc32(Buffer.from(samples));
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32BE(crc, 0);
    return buffer;
  }

  /**
   * Level 6: Hash 10% of file content
   */
  async _computeLevel6(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return crypto.createHash("sha256").digest();

    const sampleSize = Math.max(1, Math.floor(fileSize * 0.1));
    const rng = this._seedRandom(fileSize + 2); // Different seed
    const positions = [];

    // Generate sorted random positions
    for (let i = 0; i < sampleSize; i++) {
      positions.push(Math.floor(rng() * fileSize));
    }
    positions.sort((a, b) => a - b);

    const hasher = crypto.createHash("sha256");
    for (const pos of positions) {
      const byte = await fileReader.readByteAt(pos);
      hasher.update(Buffer.from([byte]));
    }

    return hasher.digest();
  }

  /**
   * Level 7: Full SHA256 hash
   */
  async _computeLevel7(fileReader) {
    const { fileSize } = fileReader;
    if (fileSize === 0) return crypto.createHash("sha256").digest();

    const buffer = await fileReader.readAll();
    return crypto.createHash("sha256").update(buffer).digest();
  }

  /**
   * Compute hash at specific level
   */
  async _computeLevel(fileReader, level) {
    const startTime = Date.now();
    let result;

    switch (level) {
      case 1:
        result = await this._computeLevel1(fileReader);
        break;
      case 2:
        result = await this._computeLevel2(fileReader);
        break;
      case 3:
        result = await this._computeLevel3(fileReader);
        break;
      case 4:
        result = await this._computeLevel4(fileReader);
        break;
      case 5:
        result = await this._computeLevel5(fileReader);
        break;
      case 6:
        result = await this._computeLevel6(fileReader);
        break;
      case 7:
        result = await this._computeLevel7(fileReader);
        break;
      default:
        throw new Error(`Invalid hash level: ${level}`);
    }

    return {
      hash: result,
      computeTime: Date.now() - startTime,
    };
  }

  /**
   * Main compare function - compares two data sources
   * @param {Array} data1 - [filePath or Buffer, optional existing hash]
   * @param {Array} data2 - [filePath or Buffer, optional existing hash]
   * @returns {Object} - {hash1, hash2, equal, level}
   */
  async compare(data1, data2) {
    const [content1, existingHash1] = data1;
    const [content2, existingHash2] = data2;

    let fileReader1, fileReader2;
    let hash1, hash2;

    try {
      // Handle different input types
      if (typeof content1 === "string") {
        fileReader1 = await this._readFileContent(content1);
      } else if (Buffer.isBuffer(content1)) {
        fileReader1 = this._createBufferReader(content1);
      } else {
        throw new Error("Invalid input type for data1");
      }

      if (typeof content2 === "string") {
        fileReader2 = await this._readFileContent(content2);
      } else if (Buffer.isBuffer(content2)) {
        fileReader2 = this._createBufferReader(content2);
      } else {
        throw new Error("Invalid input type for data2");
      }

      // Initialize hash states
      hash1 = existingHash1 || this._createHashState(fileReader1.fileSize);
      hash2 = existingHash2 || this._createHashState(fileReader2.fileSize);

      // Progressive comparison
      for (let level = 1; level <= 7; level++) {
        // Compute missing hash levels
        if (hash1.level < level) {
          const result = await this._computeLevel(fileReader1, level);
          hash1.hashes[`level${level}`] = result.hash;
          hash1.metadata.computeTime += result.computeTime;
          hash1.level = level;
        }

        if (hash2.level < level) {
          const result = await this._computeLevel(fileReader2, level);
          hash2.hashes[`level${level}`] = result.hash;
          hash2.metadata.computeTime += result.computeTime;
          hash2.level = level;
        }

        // Compare at current level
        const hash1Buffer = hash1.hashes[`level${level}`];
        const hash2Buffer = hash2.hashes[`level${level}`];

        if (!hash1Buffer.equals(hash2Buffer)) {
          // Files are different, return updated hashes
          return {
            hash1,
            hash2,
            equal: false,
            level,
            reason: `Difference detected at level ${level}`,
          };
        }
      }

      // Files are identical
      return {
        hash1,
        hash2,
        equal: true,
        level: 7,
        reason: "Files are identical (full SHA256 match)",
      };
    } finally {
      // Clean up file handles
      if (fileReader1 && fileReader1.close) await fileReader1.close();
      if (fileReader2 && fileReader2.close) await fileReader2.close();
    }
  }

  /**
   * Create a buffer reader (for testing with in-memory data)
   */
  _createBufferReader(buffer) {
    return {
      fileSize: buffer.length,
      async readByteAt(position) {
        return position < buffer.length ? buffer[position] : 0;
      },
      async readBytes(position, length) {
        const end = Math.min(position + length, buffer.length);
        return buffer.slice(position, end);
      },
      async readAll() {
        return buffer;
      },
      async close() {
        // No-op for buffer
      },
    };
  }

  /**
   * Compute hash for a single file up to specified level
   */
  async computeHash(filePath, maxLevel = 7) {
    const fileReader = await this._readFileContent(filePath);
    const hash = this._createHashState(fileReader.fileSize);

    try {
      for (let level = 1; level <= maxLevel; level++) {
        const result = await this._computeLevel(fileReader, level);
        hash.hashes[`level${level}`] = result.hash;
        hash.metadata.computeTime += result.computeTime;
        hash.level = level;
      }

      return hash;
    } finally {
      await fileReader.close();
    }
  }
}

// Export singleton instance
module.exports = new FastHash();
