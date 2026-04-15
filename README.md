# FastHash.js

A progressive hashing system optimized for efficient file comparison and sparse duplicate detection.

## Overview

FastHash.js implements a 7-level progressive hashing approach that starts with minimal computation and escalates only when files appear similar. This makes it highly efficient for detecting different files while maintaining 100% accuracy for identical files.

## Key Features

- **Progressive Hashing**: 7 levels from basic metadata to full SHA256
- **Early Exit Strategy**: most files exit by Level 3
- **Memory Efficient**: Constant memory usage regardless of file size
- **For Real-world Cases**: Compressed files, office docs, append logs

## Hash Levels

1. **Level 1**: Basic metadata (first/middle/last byte + file size)
2. **Level 2**: CRC32 of 10-byte paging samples
3. **Level 3**: CRC32 of 10 random bytes (deterministic sampling)
4. **Level 4**: CRC32 of first 1024 bytes
5. **Level 5**: CRC32 of 1024 random bytes (deterministic sampling)
6. **Level 6**: SHA256 of 10% of file content (random sampling)
7. **Level 7**: Full SHA256 hash of entire file

## Installation

```bash
node test-runner
```

## Usage

### Basic File Comparison

```javascript
const fasthash = require('./fasthash.js');

// Compare two files
const result = await fasthash.compare(['file1.txt'], ['file2.txt']);

console.log(result.equal);     // true/false
console.log(result.level);     // Level where comparison concluded
console.log(result.reason);    // Explanation of result
```

### Buffer Comparison

```javascript
const buffer1 = Buffer.from('Hello World!');
const buffer2 = Buffer.from('Hello Mars!');

const result = await fasthash.compare([buffer1], [buffer2]);
```

### Computing Hash for Single File

```javascript
// Compute hash up to level 7 (full)
const hash = await fasthash.computeHash('document.pdf', 7);

console.log(hash.level);       // 7
console.log(hash.fileSize);    // File size in bytes
console.log(hash.hashes);      // Hash values for each level
```

### Progressive Comparison with Existing Hashes

```javascript
// First comparison
const result1 = await fasthash.compare(['file1.txt'], ['file2.txt']);

// Reuse computed hashes for subsequent comparisons
const result2 = await fasthash.compare(
  ['file1.txt', result1.hash1], 
  ['file3.txt']
);
```

## API Reference

### `compare(data1, data2)`

Compares two data sources progressively.

**Parameters:**
- `data1`: `[filePath|Buffer, existingHash?]`
- `data2`: `[filePath|Buffer, existingHash?]`

**Returns:**
```javascript
{
  hash1: Object,      // Hash state for first file
  hash2: Object,      // Hash state for second file
  equal: boolean,     // Whether files are identical
  level: number,      // Level where comparison concluded (1-7)
  reason: string      // Explanation of result
}
```

### `computeHash(filePath, maxLevel)`

Computes hash for a single file up to specified level.

**Parameters:**
- `filePath`: `string` - Path to file
- `maxLevel`: `number` - Maximum level to compute (1-7, default: 7)

**Returns:**
```javascript
{
  level: number,           // Computed level
  fileSize: number,        // File size in bytes
  hashes: {
    level1: Buffer,        // Level 1 hash
    level2: Buffer,        // Level 2 hash (if computed)
    // ... up to level7
  },
  metadata: {
    computeTime: number,   // Total computation time (ms)
    lastModified: Date     // File modification time
  }
}
```

## Performance Planning

### Expected Exit Levels
- **Different file sizes**: Level 1 (< 1ms)
- **Compressed files**: Level 2 (< 10ms)
- **Append logs**: Level 1 (< 1ms)
- **Office documents**: Level 2-3 (< 50ms)
- **Identical files**: Level 7 (varies by file size)


### Memory Usage
- **Constant memory**: < 10MB regardless of file size
- **Hash state**: < 1KB per file
- **No file caching**: Files are streamed, not loaded into memory


## Use Cases

### Ideal For
- **Sparse duplicate detection** in large file collections
- **Version control systems** detecting file changes
- **Backup systems** identifying unchanged files
- **Content management** with mostly unique files


### Not Ideal For
- **Dense duplicate scenarios** (use traditional SHA256)

## Implementation Details

### Deterministic Sampling
- Uses file size as seed for random number generation
- Ensures identical files always produce identical hashes
- Different levels use different seeds to avoid correlation

### File Access Optimization
- Streams large files without loading into memory
- Batches random access operations when possible
- Proper cleanup of file handles

### Error Handling
- Graceful handling of file access errors
- Partial hash recovery on computation failures
- Input validation for different data types

## Examples

### Example 1: Different File Sizes
```javascript
// Files: 1KB vs 1MB - exits at Level 1
const result = await fasthash.compare(['small.txt'], ['large.txt']);
// Result: { equal: false, level: 1, reason: "Difference detected at level 1" }
```

### Example 2: Compressed Files
```javascript
// Two different ZIP files - likely exits at Level 2
const result = await fasthash.compare(['file1.zip'], ['file2.zip']);
// Result: { equal: false, level: 2, reason: "Difference detected at level 2" }
```

### Example 3: Identical Files
```javascript
// Same content - progresses through all levels
const result = await fasthash.compare(['doc.pdf'], ['doc-copy.pdf']);
// Result: { equal: true, level: 7, reason: "Files are identical (full SHA256 match)" }
```

## License

MIT License - see LICENSE file for details.

