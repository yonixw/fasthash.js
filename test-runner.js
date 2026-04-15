const fs = require("fs").promises;
const path = require("path");
const fasthash = require("./fasthash.js");

/**
 * Simple test runner for FastHash.js (no external dependencies)
 */

class SimpleTestRunner {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
  }

  test(name, testFn) {
    this.tests.push({ name, testFn });
  }

  expect(actual) {
    return {
      toBe: (expected) => {
        if (actual !== expected) {
          throw new Error(`Expected ${expected}, got ${actual}`);
        }
      },
      toBeDefined: () => {
        if (actual === undefined) {
          throw new Error("Expected value to be defined");
        }
      },
      toBeGreaterThan: (expected) => {
        if (actual <= expected) {
          throw new Error(`Expected ${actual} to be greater than ${expected}`);
        }
      },
      toBeLessThan: (expected) => {
        if (actual >= expected) {
          throw new Error(`Expected ${actual} to be less than ${expected}`);
        }
      },
      toBeLessThanOrEqual: (expected) => {
        if (actual > expected) {
          throw new Error(
            `Expected ${actual} to be less than or equal to ${expected}`,
          );
        }
      },
      toContain: (expected) => {
        if (!actual.includes(expected)) {
          throw new Error(`Expected "${actual}" to contain "${expected}"`);
        }
      },
    };
  }

  async runTests() {
    console.log("🚀 Running FastHash.js Tests\n");

    // Setup test directory
    const testDir = path.join(__dirname, "test-files");
    try {
      await fs.mkdir(testDir, { recursive: true });
    } catch (err) {
      // Directory might already exist
    }

    for (const { name, testFn } of this.tests) {
      try {
        await testFn.call(this);
        console.log(`✅ ${name}`);
        this.passed++;
      } catch (error) {
        console.log(`❌ ${name}`);
        console.log(`   Error: ${error.message}`);
        this.failed++;
      }
    }

    // Cleanup
    try {
      await fs.rmdir(testDir, { recursive: true });
    } catch (err) {
      // Ignore cleanup errors
    }

    console.log(
      `\n📊 Test Results: ${this.passed} passed, ${this.failed} failed`,
    );
    return this.failed === 0;
  }

  async createTestFile(filename, content) {
    const testDir = path.join(__dirname, "test-files");
    const filePath = path.join(testDir, filename);
    if (typeof content === "string") {
      await fs.writeFile(filePath, content, "utf8");
    } else {
      await fs.writeFile(filePath, content);
    }
    return filePath;
  }
}

// Create test runner instance
const runner = new SimpleTestRunner();

// Test 1: Level 1 Hash
runner.test("Level 1: Basic metadata hash", async function () {
  const content1 = "Hello World!";
  const content2 = "Hello Mars!";

  const file1 = await this.createTestFile("level1-test1.txt", content1);
  const file2 = await this.createTestFile("level1-test2.txt", content2);

  const hash1 = await fasthash.computeHash(file1, 1);
  const hash2 = await fasthash.computeHash(file2, 1);

  this.expect(hash1.level).toBe(1);
  this.expect(hash2.level).toBe(1);
  this.expect(hash1.hashes.level1).toBeDefined();
  this.expect(hash2.hashes.level1).toBeDefined();

  // Different content should produce different hashes
  this.expect(hash1.hashes.level1.equals(hash2.hashes.level1)).toBe(false);
});

// Test 2: Level 2 Hash
runner.test("Level 2: CRC32 with 10-byte paging", async function () {
  const content1 = "A".repeat(100);
  const content2 = "B".repeat(100);

  const file1 = await this.createTestFile("level2-test1.txt", content1);
  const file2 = await this.createTestFile("level2-test2.txt", content2);

  const hash1 = await fasthash.computeHash(file1, 2);
  const hash2 = await fasthash.computeHash(file2, 2);

  this.expect(hash1.level).toBe(2);
  this.expect(hash1.hashes.level2).toBeDefined();
  this.expect(hash1.hashes.level2.length).toBe(4);
  this.expect(hash1.hashes.level2.equals(hash2.hashes.level2)).toBe(false);
});

// Test 3: Level 7 Hash
runner.test("Level 7: Full SHA256 hash", async function () {
  const content1 = "This is test content for SHA256 hashing.";
  const content2 = "This is different test content for SHA256 hashing.";

  const file1 = await this.createTestFile("level7-test1.txt", content1);
  const file2 = await this.createTestFile("level7-test2.txt", content2);

  const hash1 = await fasthash.computeHash(file1, 7);
  const hash2 = await fasthash.computeHash(file2, 7);

  this.expect(hash1.level).toBe(7);
  this.expect(hash1.hashes.level7).toBeDefined();
  this.expect(hash1.hashes.level7.length).toBe(32);
  this.expect(hash1.hashes.level7.equals(hash2.hashes.level7)).toBe(false);
});

// Test 4: Compare different sizes
runner.test("Compare: Different file sizes exit at level 1", async function () {
  const content1 = "Short";
  const content2 = "This is a much longer file content";

  const file1 = await this.createTestFile("compare-size1.txt", content1);
  const file2 = await this.createTestFile("compare-size2.txt", content2);

  const result = await fasthash.compare([file1], [file2]);

  this.expect(result.equal).toBe(false);
  this.expect(result.level).toBe(1);
  this.expect(result.reason).toContain("level 1");
});

// Test 5: Compare identical files
runner.test("Compare: Identical files reach level 7", async function () {
  const content = "This is identical content for both files.";

  const file1 = await this.createTestFile("identical1.txt", content);
  const file2 = await this.createTestFile("identical2.txt", content);

  const result = await fasthash.compare([file1], [file2]);

  this.expect(result.equal).toBe(true);
  this.expect(result.level).toBe(7);
  this.expect(result.reason).toContain("identical");
});

// Test 6: Buffer input
runner.test("Compare: Buffer input support", async function () {
  const buffer1 = Buffer.from("Hello Buffer World!", "utf8");
  const buffer2 = Buffer.from("Hello Different Buffer!", "utf8");

  const result = await fasthash.compare([buffer1], [buffer2]);

  this.expect(result.equal).toBe(false);
  this.expect(result.hash1).toBeDefined();
  this.expect(result.hash2).toBeDefined();
});

// Test 7: Empty files
runner.test("Edge case: Empty files", async function () {
  const file1 = await this.createTestFile("empty1.txt", "");
  const file2 = await this.createTestFile("empty2.txt", "");

  const result = await fasthash.compare([file1], [file2]);

  this.expect(result.equal).toBe(true);
  this.expect(result.hash1.fileSize).toBe(0);
  this.expect(result.hash2.fileSize).toBe(0);
});

// Test 8: Single byte files
runner.test("Edge case: Single byte files", async function () {
  const file1 = await this.createTestFile("single1.txt", "A");
  const file2 = await this.createTestFile("single2.txt", "B");

  const result = await fasthash.compare([file1], [file2]);

  this.expect(result.equal).toBe(false);
  this.expect(result.level).toBe(1);
  this.expect(result.hash1.fileSize).toBe(1);
  this.expect(result.hash2.fileSize).toBe(1);
});

// Test 9: Deterministic sampling
runner.test("Deterministic sampling consistency", async function () {
  const content = Buffer.alloc(1000, 0x55);
  const file1 = await this.createTestFile("deterministic1.bin", content);

  const hash1 = await fasthash.computeHash(file1, 7);
  const hash2 = await fasthash.computeHash(file1, 7);

  // All hashes should be identical (deterministic)
  for (let level = 1; level <= 7; level++) {
    this.expect(
      hash1.hashes[`level${level}`].equals(hash2.hashes[`level${level}`]),
    ).toBe(true);
  }
});

// Test 10: Performance test
runner.test("Performance: Large file handling", async function () {
  const largeContent = Buffer.alloc(10000, 0x55); // 10KB file
  const file1 = await this.createTestFile("large1.bin", largeContent);

  const startTime = Date.now();
  const hash = await fasthash.computeHash(file1, 7);
  const endTime = Date.now();

  this.expect(hash.level).toBe(7);
  this.expect(hash.fileSize).toBe(10000);
  this.expect(endTime - startTime).toBeLessThan(5000);
  this.expect(hash.metadata.computeTime).toBeGreaterThan(0);
});

// Run all tests
if (require.main === module) {
  runner
    .runTests()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((error) => {
      console.error("Test runner error:", error);
      process.exit(1);
    });
}

module.exports = runner;
