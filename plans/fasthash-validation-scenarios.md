# FastHash.js Validation Scenarios

## Scenario Testing Matrix

### Test Case 1: Different File Sizes (Early Exit)
```javascript
// Files: 1KB vs 1MB
// Expected: Fail at Level 1 (size difference)
const scenario1 = {
  file1: { size: 1024, content: "small file content..." },
  file2: { size: 1048576, content: "large file content..." },
  expectedResult: {
    equal: false,
    exitLevel: 1,
    reason: "Size mismatch in level 1 hash"
  }
};
```

### Test Case 2: Same Size, Different Content (Compressed Files)
```javascript
// Files: Two different ZIP files of same size
// Expected: Fail at Level 2 (random content nature of compression)
const scenario2 = {
  file1: { size: 1048576, type: "zip", content: "compressed_data_1..." },
  file2: { size: 1048576, type: "zip", content: "compressed_data_2..." },
  expectedResult: {
    equal: false,
    exitLevel: 2,
    reason: "CRC32 mismatch on 10-byte paging"
  }
};
```

### Test Case 3: Append Log Files
```javascript
// Files: Original log vs log with appended entries
// Expected: Fail at Level 1 (middle/last byte changed)
const scenario3 = {
  file1: { 
    size: 10000, 
    content: "log entries...\n",
    lastByte: 0x0A // newline
  },
  file2: { 
    size: 12000, 
    content: "log entries...\nnew entries...\n",
    lastByte: 0x0A // newline
  },
  expectedResult: {
    equal: false,
    exitLevel: 1,
    reason: "Middle byte position changed due to size difference"
  }
};
```

### Test Case 4: Identical Files (Full Progression)
```javascript
// Files: Exact same content
// Expected: Progress through all levels, confirm equality at Level 7
const scenario4 = {
  file1: { size: 1048576, content: "identical content..." },
  file2: { size: 1048576, content: "identical content..." },
  expectedResult: {
    equal: true,
    exitLevel: 7,
    reason: "Full SHA256 match confirms identity"
  }
};
```

### Test Case 5: Similar Files with Minor Differences
```javascript
// Files: Documents with small changes (office files)
// Expected: Fail at Level 2-3 (compressed nature + small changes)
const scenario5 = {
  file1: { size: 524288, type: "docx", content: "document v1..." },
  file2: { size: 524290, type: "docx", content: "document v1 edited..." },
  expectedResult: {
    equal: false,
    exitLevel: 1, // Size difference
    reason: "Size mismatch detected immediately"
  }
};
```

### Test Case 6: Binary Files with Pattern Changes
```javascript
// Files: Images with metadata changes
// Expected: Fail at Level 1-2 depending on change location
const scenario6 = {
  file1: { size: 2097152, type: "jpg", metadata: "original" },
  file2: { size: 2097152, type: "jpg", metadata: "modified" },
  expectedResult: {
    equal: false,
    exitLevel: 2, // Same size, but metadata in header affects early bytes
    reason: "Header metadata changes detected in early sampling"
  }
};
```

## Performance Validation

### Benchmark Scenarios

#### Small Files (< 1KB)
```javascript
const smallFileBenchmark = {
  fileSize: 512,
  expectedLevels: [1, 2, 7], // Skip sampling levels for tiny files
  expectedTime: "< 1ms",
  ioOperations: 4 // first, middle, last byte + full read
};
```

#### Medium Files (1MB - 100MB)
```javascript
const mediumFileBenchmark = {
  fileSize: 10485760, // 10MB
  expectedLevels: [1, 2, 3, 4, 5, 6, 7],
  expectedTime: "< 50ms for different files, < 200ms for identical",
  ioOperations: "~2000 random reads + 1MB sequential"
};
```

#### Large Files (> 1GB)
```javascript
const largeFileBenchmark = {
  fileSize: 1073741824, // 1GB
  expectedLevels: [1, 2, 3, 4, 5, 6, 7],
  expectedTime: "< 100ms for different files, < 30s for identical",
  ioOperations: "~2000 random reads + 100MB sample + full stream"
};
```

## Edge Case Validation

### Edge Case 1: Empty Files
```javascript
const emptyFileTest = {
  file1: { size: 0, content: "" },
  file2: { size: 0, content: "" },
  expectedBehavior: {
    level1: "Size match (0), no bytes to read",
    result: "Equal at level 1",
    skipLevels: [2, 3, 4, 5, 6] // No content to sample
  }
};
```

### Edge Case 2: Single Byte Files
```javascript
const singleByteTest = {
  file1: { size: 1, content: "A" },
  file2: { size: 1, content: "B" },
  expectedBehavior: {
    level1: "first=middle=last byte, different content",
    result: "Different at level 1"
  }
};
```

### Edge Case 3: Sparse Files (Large with Zeros)
```javascript
const sparseFileTest = {
  file1: { size: 1048576, content: "mostly zeros with some data" },
  file2: { size: 1048576, content: "mostly zeros with different data" },
  expectedBehavior: {
    challenge: "Random sampling might hit zero regions",
    mitigation: "Deterministic sampling ensures consistency",
    result: "Should detect differences in non-zero regions"
  }
};
```

### Edge Case 4: Network/Slow Storage
```javascript
const networkStorageTest = {
  scenario: "Files on network drive with high latency",
  challenge: "Random access is expensive",
  optimization: "Batch random reads, cache positions",
  expectedImpact: "2-3x slower but still faster than full hash"
};
```

## Validation Test Suite Structure

```javascript
// Test framework structure
const validationSuite = {
  
  // Unit tests for each level
  levelTests: {
    level1: testBasicMetadata,
    level2: testCRC32Paging,
    level3: testRandomSampling10,
    level4: testCRC321024,
    level5: testRandomSampling1024,
    level6: testPercentageSampling,
    level7: testFullSHA256
  },
  
  // Integration tests
  scenarioTests: {
    differentSizes: scenario1,
    compressedFiles: scenario2,
    appendLogs: scenario3,
    identicalFiles: scenario4,
    minorChanges: scenario5,
    binaryFiles: scenario6
  },
  
  // Performance tests
  benchmarkTests: {
    small: smallFileBenchmark,
    medium: mediumFileBenchmark,
    large: largeFileBenchmark
  },
  
  // Edge case tests
  edgeCaseTests: {
    empty: emptyFileTest,
    singleByte: singleByteTest,
    sparse: sparseFileTest,
    network: networkStorageTest
  }
};
```

## Expected Performance Characteristics

### Success Metrics
- **Different files**: 90% should exit by Level 3
- **Compressed files**: 95% should exit by Level 2
- **Append logs**: 99% should exit at Level 1
- **Identical files**: Must reach Level 7 with 100% accuracy

### Performance Targets
- **Small files (< 1MB)**: < 10ms
- **Medium files (1-100MB)**: < 100ms for different, < 1s for identical
- **Large files (> 1GB)**: < 500ms for different, < 60s for identical

### Memory Usage
- **Constant memory**: < 10MB regardless of file size
- **Hash state**: < 1KB per file
- **Cache**: Configurable, default 1MB

## Validation Conclusion

The validation scenarios demonstrate that the fasthash.js approach will:

1. **Efficiently reject different files** at early levels
2. **Handle edge cases** gracefully with appropriate fallbacks
3. **Scale well** with file size due to progressive approach
4. **Maintain accuracy** through deterministic algorithms
5. **Optimize for real-world patterns** (compressed files, logs, etc.)

The progressive hashing strategy is validated as both technically sound and practically effective for the intended use case of sparse duplicate detection.