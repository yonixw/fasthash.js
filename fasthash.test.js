const fs = require("fs").promises;
const path = require("path");
const fasthash = require("./fasthash.js");

/**
 * FastHash.js Test Suite
 * Tests all 7 hash levels and integration scenarios
 */

describe("FastHash.js", () => {
  let testDir;

  beforeAll(async () => {
    // Create test directory
    testDir = path.join(__dirname, "test-files");
    try {
      await fs.mkdir(testDir, { recursive: true });
    } catch (err) {
      // Directory might already exist
    }
  });

  afterAll(async () => {
    // Clean up test files
    try {
      await fs.rmdir(testDir, { recursive: true });
    } catch (err) {
      // Ignore cleanup errors
    }
  });

  /**
   * Helper function to create test files
   */
  async function createTestFile(filename, content) {
    const filePath = path.join(testDir, filename);
    if (typeof content === "string") {
      await fs.writeFile(filePath, content, "utf8");
    } else {
      await fs.writeFile(filePath, content);
    }
    return filePath;
  }

  /**
   * Test 1: Level 1 Hash - Basic Metadata (first/middle/last byte + size)
   */
  test("Level 1: Basic metadata hash", async () => {
    const content1 = "Hello World!";
    const content2 = "Hello Mars!";

    const file1 = await createTestFile("level1-test1.txt", content1);
    const file2 = await createTestFile("level1-test2.txt", content2);

    const hash1 = await fasthash.computeHash(file1, 1);
    const hash2 = await fasthash.computeHash(file2, 1);

    expect(hash1.level).toBe(1);
    expect(hash2.level).toBe(1);
    expect(hash1.hashes.level1).toBeDefined();
    expect(hash2.hashes.level1).toBeDefined();

    // Different content should produce different hashes
    expect(hash1.hashes.level1.equals(hash2.hashes.level1)).toBe(false);

    // Same content should produce same hash
    const file3 = await createTestFile("level1-test3.txt", content1);
    const hash3 = await fasthash.computeHash(file3, 1);
    expect(hash1.hashes.level1.equals(hash3.hashes.level1)).toBe(true);
  });

  /**
   * Test 2: Level 2 Hash - CRC32 with 10-byte paging
   */
  test("Level 2: CRC32 with 10-byte paging", async () => {
    const content1 = "A".repeat(100); // 100 A's
    const content2 = "B".repeat(100); // 100 B's

    const file1 = await createTestFile("level2-test1.txt", content1);
    const file2 = await createTestFile("level2-test2.txt", content2);

    const hash1 = await fasthash.computeHash(file1, 2);
    const hash2 = await fasthash.computeHash(file2, 2);

    expect(hash1.level).toBe(2);
    expect(hash1.hashes.level2).toBeDefined();
    expect(hash1.hashes.level2.length).toBe(4); // CRC32 is 4 bytes

    // Different patterns should produce different level 2 hashes
    expect(hash1.hashes.level2.equals(hash2.hashes.level2)).toBe(false);
  });

  /**
   * Test 3: Level 3 Hash - Random sampling (10 bytes)
   */
  test("Level 3: Random sampling (10 bytes)", async () => {
    const content1 = Buffer.alloc(1000, 0xaa); // 1000 bytes of 0xAA
    const content2 = Buffer.alloc(1000, 0xbb); // 1000 bytes of 0xBB

    const file1 = await createTestFile("level3-test1.bin", content1);
    const file2 = await createTestFile("level3-test2.bin", content2);

    const hash1 = await fasthash.computeHash(file1, 3);
    const hash2 = await fasthash.computeHash(file2, 3);

    expect(hash1.level).toBe(3);
    expect(hash1.hashes.level3).toBeDefined();
    expect(hash1.hashes.level3.length).toBe(4); // CRC32 is 4 bytes

    // Different content should produce different hashes
    expect(hash1.hashes.level3.equals(hash2.hashes.level3)).toBe(false);

    // Same file should produce same hash (deterministic sampling)
    const hash1Again = await fasthash.computeHash(file1, 3);
    expect(hash1.hashes.level3.equals(hash1Again.hashes.level3)).toBe(true);
  });

  /**
   * Test 4: Level 4 Hash - CRC32 with 1024 bytes
   */
  test("Level 4: CRC32 with 1024 bytes", async () => {
    const content1 = Buffer.alloc(2048, 0x11); // 2KB of 0x11
    const content2 = Buffer.alloc(2048, 0x22); // 2KB of 0x22

    const file1 = await createTestFile("level4-test1.bin", content1);
    const file2 = await createTestFile("level4-test2.bin", content2);

    const hash1 = await fasthash.computeHash(file1, 4);
    const hash2 = await fasthash.computeHash(file2, 4);

    expect(hash1.level).toBe(4);
    expect(hash1.hashes.level4).toBeDefined();
    expect(hash1.hashes.level4.length).toBe(4); // CRC32 is 4 bytes

    // Different content should produce different hashes
    expect(hash1.hashes.level4.equals(hash2.hashes.level4)).toBe(false);
  });

  /**
   * Test 5: Level 5 Hash - Random sampling (1024 bytes)
   */
  test("Level 5: Random sampling (1024 bytes)", async () => {
    const content1 = Buffer.alloc(10000);
    const content2 = Buffer.alloc(10000);

    // Fill with different patterns
    for (let i = 0; i < 10000; i++) {
      content1[i] = i % 256;
      content2[i] = (i + 1) % 256;
    }

    const file1 = await createTestFile("level5-test1.bin", content1);
    const file2 = await createTestFile("level5-test2.bin", content2);

    const hash1 = await fasthash.computeHash(file1, 5);
    const hash2 = await fasthash.computeHash(file2, 5);

    expect(hash1.level).toBe(5);
    expect(hash1.hashes.level5).toBeDefined();
    expect(hash1.hashes.level5.length).toBe(4); // CRC32 is 4 bytes

    // Different patterns should produce different hashes
    expect(hash1.hashes.level5.equals(hash2.hashes.level5)).toBe(false);
  });

  /**
   * Test 6: Level 6 Hash - Hash 10% of file
   */
  test("Level 6: Hash 10% of file", async () => {
    const content1 = Buffer.alloc(5000, 0x33); // 5KB of 0x33
    const content2 = Buffer.alloc(5000, 0x44); // 5KB of 0x44

    const file1 = await createTestFile("level6-test1.bin", content1);
    const file2 = await createTestFile("level6-test2.bin", content2);

    const hash1 = await fasthash.computeHash(file1, 6);
    const hash2 = await fasthash.computeHash(file2, 6);

    expect(hash1.level).toBe(6);
    expect(hash1.hashes.level6).toBeDefined();
    expect(hash1.hashes.level6.length).toBe(32); // SHA256 is 32 bytes

    // Different content should produce different hashes
    expect(hash1.hashes.level6.equals(hash2.hashes.level6)).toBe(false);
  });

  /**
   * Test 7: Level 7 Hash - Full SHA256
   */
  test("Level 7: Full SHA256 hash", async () => {
    const content1 = "This is test content for SHA256 hashing.";
    const content2 = "This is different test content for SHA256 hashing.";

    const file1 = await createTestFile("level7-test1.txt", content1);
    const file2 = await createTestFile("level7-test2.txt", content2);

    const hash1 = await fasthash.computeHash(file1, 7);
    const hash2 = await fasthash.computeHash(file2, 7);

    expect(hash1.level).toBe(7);
    expect(hash1.hashes.level7).toBeDefined();
    expect(hash1.hashes.level7.length).toBe(32); // SHA256 is 32 bytes

    // Different content should produce different hashes
    expect(hash1.hashes.level7.equals(hash2.hashes.level7)).toBe(false);

    // Same content should produce same hash
    const file3 = await createTestFile("level7-test3.txt", content1);
    const hash3 = await fasthash.computeHash(file3, 7);
    expect(hash1.hashes.level7.equals(hash3.hashes.level7)).toBe(true);
  });

  /**
   * Test 8: Compare function - Different file sizes (should exit at level 1)
   */
  test("Compare: Different file sizes exit at level 1", async () => {
    const content1 = "Short";
    const content2 =
      "This is a much longer file content that should be different";

    const file1 = await createTestFile("compare-size1.txt", content1);
    const file2 = await createTestFile("compare-size2.txt", content2);

    const result = await fasthash.compare([file1], [file2]);

    expect(result.equal).toBe(false);
    expect(result.level).toBe(1);
    expect(result.reason).toContain("level 1");
    expect(result.hash1.level).toBe(1);
    expect(result.hash2.level).toBe(1);
  });

  /**
   * Test 9: Compare function - Identical files (should reach level 7)
   */
  test("Compare: Identical files reach level 7", async () => {
    const content = "This is identical content for both files.";

    const file1 = await createTestFile("identical1.txt", content);
    const file2 = await createTestFile("identical2.txt", content);

    const result = await fasthash.compare([file1], [file2]);

    expect(result.equal).toBe(true);
    expect(result.level).toBe(7);
    expect(result.reason).toContain("identical");
    expect(result.hash1.level).toBe(7);
    expect(result.hash2.level).toBe(7);

    // All levels should match
    for (let level = 1; level <= 7; level++) {
      expect(
        result.hash1.hashes[`level${level}`].equals(
          result.hash2.hashes[`level${level}`],
        ),
      ).toBe(true);
    }
  });

  /**
   * Test 10: Compare function with Buffer input
   */
  test("Compare: Buffer input support", async () => {
    const buffer1 = Buffer.from("Hello Buffer World!", "utf8");
    const buffer2 = Buffer.from("Hello Different Buffer!", "utf8");

    const result = await fasthash.compare([buffer1], [buffer2]);

    expect(result.equal).toBe(false);
    expect(result.level).toBeLessThanOrEqual(7);
    expect(result.hash1).toBeDefined();
    expect(result.hash2).toBeDefined();

    // Test identical buffers
    const result2 = await fasthash.compare([buffer1], [Buffer.from(buffer1)]);
    expect(result2.equal).toBe(true);
    expect(result2.level).toBe(7);
  });

  /**
   * Test 11: Edge case - Empty files
   */
  test("Edge case: Empty files", async () => {
    const file1 = await createTestFile("empty1.txt", "");
    const file2 = await createTestFile("empty2.txt", "");

    const result = await fasthash.compare([file1], [file2]);

    expect(result.equal).toBe(true);
    expect(result.hash1.fileSize).toBe(0);
    expect(result.hash2.fileSize).toBe(0);
  });

  /**
   * Test 12: Edge case - Single byte files
   */
  test("Edge case: Single byte files", async () => {
    const file1 = await createTestFile("single1.txt", "A");
    const file2 = await createTestFile("single2.txt", "B");

    const result = await fasthash.compare([file1], [file2]);

    expect(result.equal).toBe(false);
    expect(result.level).toBe(1); // Should fail at level 1 due to different first byte
    expect(result.hash1.fileSize).toBe(1);
    expect(result.hash2.fileSize).toBe(1);
  });

  /**
   * Test 13: Performance test - Large file handling
   */
  test("Performance: Large file handling", async () => {
    const largeContent = Buffer.alloc(100000, 0x55); // 100KB file
    const file1 = await createTestFile("large1.bin", largeContent);

    const startTime = Date.now();
    const hash = await fasthash.computeHash(file1, 7);
    const endTime = Date.now();

    expect(hash.level).toBe(7);
    expect(hash.fileSize).toBe(100000);
    expect(endTime - startTime).toBeLessThan(5000); // Should complete within 5 seconds
    expect(hash.metadata.computeTime).toBeGreaterThan(0);
  });

  /**
   * Test 14: Deterministic sampling test
   */
  test("Deterministic sampling consistency", async () => {
    const content = Buffer.alloc(10000);
    for (let i = 0; i < 10000; i++) {
      content[i] = Math.floor(Math.random() * 256);
    }

    const file1 = await createTestFile("deterministic1.bin", content);

    // Compute hash multiple times
    const hash1 = await fasthash.computeHash(file1, 7);
    const hash2 = await fasthash.computeHash(file1, 7);
    const hash3 = await fasthash.computeHash(file1, 7);

    // All hashes should be identical (deterministic)
    for (let level = 1; level <= 7; level++) {
      expect(
        hash1.hashes[`level${level}`].equals(hash2.hashes[`level${level}`]),
      ).toBe(true);
      expect(
        hash2.hashes[`level${level}`].equals(hash3.hashes[`level${level}`]),
      ).toBe(true);
    }
  });

  /**
   * Test 15: Progressive comparison with existing hash
   */
  test("Progressive comparison with existing hash state", async () => {
    const content1 = "Test content for progressive hashing";
    const content2 = "Different test content for progressive hashing";

    const file1 = await createTestFile("progressive1.txt", content1);
    const file2 = await createTestFile("progressive2.txt", content2);

    // First comparison - should compute fresh hashes
    const result1 = await fasthash.compare([file1], [file2]);
    expect(result1.equal).toBe(false);

    // Second comparison - reuse existing hashes
    const result2 = await fasthash.compare(
      [file1, result1.hash1],
      [file2, result1.hash2],
    );
    expect(result2.equal).toBe(false);
    expect(result2.level).toBe(result1.level);

    // Hashes should be identical to previous computation
    for (let level = 1; level <= result1.level; level++) {
      expect(
        result1.hash1.hashes[`level${level}`].equals(
          result2.hash1.hashes[`level${level}`],
        ),
      ).toBe(true);
      expect(
        result1.hash2.hashes[`level${level}`].equals(
          result2.hash2.hashes[`level${level}`],
        ),
      ).toBe(true);
    }
  });
});

// Jest configuration for Node.js environment
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    testEnvironment: "node",
    testTimeout: 30000, // 30 second timeout for large file tests
    setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  };
}
