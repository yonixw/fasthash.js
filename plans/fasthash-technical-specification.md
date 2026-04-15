# FastHash.js Technical Specification

## Hash Structure Design

### Hash State Object
```javascript
{
  level: number,           // Current computed level (1-7)
  fileSize: number,        // File size in bytes
  hashes: {
    level1: Buffer,        // 11 bytes: [first][middle][last][size(8)]
    level2: Buffer,        // 4 bytes: CRC32
    level3: Buffer,        // 4 bytes: CRC32 of sampled bytes
    level4: Buffer,        // 4 bytes: CRC32
    level5: Buffer,        // 4 bytes: CRC32 of sampled bytes
    level6: Buffer,        // 32 bytes: SHA256 of 10% sample
    level7: Buffer         // 32 bytes: SHA256 of entire file
  },
  metadata: {
    sampledPositions: number[], // For reproducible random sampling
    computeTime: number,        // Performance tracking
    lastModified: Date          // File timestamp for cache validation
  }
}
```

## Implementation Strategy by Level

### Level 1: Basic Metadata Hash
```javascript
// Structure: [first_byte][middle_byte][last_byte][size_8_bytes]
function computeLevel1(stream, fileSize) {
  const buffer = Buffer.alloc(11);
  buffer[0] = firstByte;
  buffer[1] = middleByte; 
  buffer[2] = lastByte;
  buffer.writeBigUInt64BE(BigInt(fileSize), 3);
  return buffer;
}
```

### Level 2: CRC32 with 10-byte Paging
```javascript
function computeLevel2(stream, fileSize) {
  const pageSize = Math.max(10, Math.floor(fileSize / 10));
  const samples = [];
  for (let i = 0; i < 10; i++) {
    const pos = i * pageSize;
    samples.push(readByteAt(stream, pos));
  }
  return crc32(Buffer.from(samples));
}
```

### Level 3: Random Sampling (10 bytes)
```javascript
function computeLevel3(stream, fileSize) {
  const rng = seedRandom(fileSize);
  const chunkSize = Math.floor(fileSize / 100); // 100 chunks
  const samples = [];
  
  for (let i = 0; i < 10; i++) {
    const chunkIndex = Math.floor(rng() * 100);
    const pos = chunkIndex * chunkSize + Math.floor(rng() * chunkSize);
    samples.push(readByteAt(stream, pos));
  }
  return crc32(Buffer.from(samples));
}
```

### Level 4: CRC32 with 1024 bytes
```javascript
function computeLevel4(stream, fileSize) {
  const readSize = Math.min(1024, fileSize);
  const buffer = readBytes(stream, 0, readSize);
  return crc32(buffer);
}
```

### Level 5: Random Sampling (1024 bytes)
```javascript
function computeLevel5(stream, fileSize) {
  const rng = seedRandom(fileSize);
  const chunkSize = Math.floor(fileSize / 1000); // 1000 chunks
  const samples = [];
  
  for (let i = 0; i < 1024; i++) {
    const chunkIndex = Math.floor(rng() * 1000);
    const pos = chunkIndex * chunkSize + Math.floor(rng() * chunkSize);
    samples.push(readByteAt(stream, pos));
  }
  return crc32(Buffer.from(samples));
}
```

### Level 6: Hash 10% of File
```javascript
function computeLevel6(stream, fileSize) {
  const sampleSize = Math.floor(fileSize * 0.1);
  const rng = seedRandom(fileSize);
  const positions = [];
  
  // Generate sorted random positions
  for (let i = 0; i < sampleSize; i++) {
    positions.push(Math.floor(rng() * fileSize));
  }
  positions.sort((a, b) => a - b);
  
  const hasher = crypto.createHash('sha256');
  for (const pos of positions) {
    hasher.update(readByteAt(stream, pos));
  }
  return hasher.digest();
}
```

### Level 7: Full SHA256
```javascript
function computeLevel7(stream) {
  const hasher = crypto.createHash('sha256');
  return new Promise((resolve) => {
    stream.on('data', chunk => hasher.update(chunk));
    stream.on('end', () => resolve(hasher.digest()));
  });
}
```

## Core API Implementation

### Main Compare Function
```javascript
async function compare(data1, data2) {
  const [content1, existingHash1] = data1;
  const [content2, existingHash2] = data2;
  
  let hash1 = existingHash1 || { level: 0, hashes: {} };
  let hash2 = existingHash2 || { level: 0, hashes: {} };
  
  // Progressive comparison
  for (let level = 1; level <= 7; level++) {
    // Compute missing hash levels
    if (hash1.level < level) {
      hash1.hashes[`level${level}`] = await computeLevel(content1, level);
      hash1.level = level;
    }
    if (hash2.level < level) {
      hash2.hashes[`level${level}`] = await computeLevel(content2, level);
      hash2.level = level;
    }
    
    // Compare at current level
    if (!hash1.hashes[`level${level}`].equals(hash2.hashes[`level${level}`])) {
      // Files are different, return updated hashes
      return { hash1, hash2, equal: false, level };
    }
  }
  
  // Files are identical
  return { hash1, hash2, equal: true, level: 7 };
}
```

## Utility Functions

### Seeded Random Number Generator
```javascript
function seedRandom(seed) {
  let state = seed;
  return function() {
    state = (state * 1664525 + 1013904223) % 0x100000000;
    return state / 0x100000000;
  };
}
```

### Efficient File Reading
```javascript
class FileReader {
  constructor(filePath) {
    this.filePath = filePath;
    this.fileHandle = null;
    this.cache = new Map();
  }
  
  async readByteAt(position) {
    if (this.cache.has(position)) {
      return this.cache.get(position);
    }
    
    if (!this.fileHandle) {
      this.fileHandle = await fs.open(this.filePath, 'r');
    }
    
    const buffer = Buffer.alloc(1);
    await this.fileHandle.read(buffer, 0, 1, position);
    this.cache.set(position, buffer[0]);
    return buffer[0];
  }
  
  async readBytes(position, length) {
    const buffer = Buffer.alloc(length);
    if (!this.fileHandle) {
      this.fileHandle = await fs.open(this.filePath, 'r');
    }
    await this.fileHandle.read(buffer, 0, length, position);
    return buffer;
  }
  
  async close() {
    if (this.fileHandle) {
      await this.fileHandle.close();
    }
  }
}
```

## Example Usage Scenarios

### Scenario 1: Different File Sizes
```javascript
// 1MB vs 1GB files - fail at level 1 (size difference)
const result = await compare(
  [fs.createReadStream('small.txt')],
  [fs.createReadStream('large.txt')]
);
// Expected: { equal: false, level: 1 }
```

### Scenario 2: Compressed Files
```javascript
// Two different ZIP files - likely fail at level 2 (random content)
const result = await compare(
  [fs.createReadStream('file1.zip')],
  [fs.createReadStream('file2.zip')]
);
// Expected: { equal: false, level: 2 }
```

### Scenario 3: Append Logs
```javascript
// Log file vs same log with new entries - fail at level 1 (middle/last byte)
const result = await compare(
  [fs.createReadStream('app.log')],
  [fs.createReadStream('app.log.1')]
);
// Expected: { equal: false, level: 1 }
```

### Scenario 4: Identical Files
```javascript
// Same file compared twice - progress to level 7
const result = await compare(
  [fs.createReadStream('document.pdf')],
  [fs.createReadStream('document-copy.pdf')]
);
// Expected: { equal: true, level: 7 }
```

## Performance Characteristics

### Time Complexity by Level
- **Level 1**: O(1) - 3 byte reads + size
- **Level 2**: O(1) - 10 byte reads
- **Level 3**: O(1) - 10 random byte reads
- **Level 4**: O(1) - 1024 byte read
- **Level 5**: O(1) - 1024 random byte reads
- **Level 6**: O(n) - 10% of file
- **Level 7**: O(n) - entire file

### Memory Usage
- Constant memory usage per comparison
- Hash state objects: ~200 bytes each
- File reading cache: configurable, default 1KB

### I/O Patterns
- **Sequential**: Levels 1, 4, 7
- **Random Access**: Levels 2, 3, 5, 6
- **Batch Optimization**: Group random reads when possible

## Error Handling

### File Access Errors
```javascript
try {
  const result = await compare(data1, data2);
} catch (error) {
  if (error.code === 'ENOENT') {
    // File not found
  } else if (error.code === 'EACCES') {
    // Permission denied
  }
}
```

### Partial Hash Recovery
```javascript
// If computation fails at level N, return partial hash
function handleComputeError(hash, level, error) {
  hash.error = { level, message: error.message };
  return hash; // Return what we computed so far
}
```

This specification provides a complete technical foundation for implementing the fasthash.js system with all the requirements from the SRS.