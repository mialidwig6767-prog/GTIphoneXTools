"use strict";
// Tests for the release metadata helpers. The current app does not contain the
// legacy gti-update-checker script, so test the real shipped release helper.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const rel = require("./release-update");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
assert.match(html, /window\.GTI_APP_BUILD\s*=\s*window\.GTI_APP_BUILD\s*\|\|\s*\{/,
  "index.html must expose the app build marker used by release stamping");

const ipa = Buffer.from("pretend-ipa-contents");
const sha = crypto.createHash("sha256").update(ipa).digest("hex");

assert.equal(rel.versionFor(42, { version: "1.2.0" }), "1.2.42");
const stamped = rel.stampHtml(html, 42);
assert.match(stamped, /window\.GTI_APP_BUILD = \{ version: "1\.0\.42", build: 42 \};/);
assert.equal(rel.stampHtml(stamped, 43).match(/build: 43/).length, 1);
assert.throws(() => rel.stampHtml("<html></html>", 1), /marker/);

const file = path.join(os.tmpdir(), "gti-test-release.ipa");
try {
  fs.writeFileSync(file, ipa);
  const manifest = rel.buildManifest({ ipaPath: file, build: 9, notes: "test" });
  assert.equal(manifest.sha256, sha);
  assert.equal(manifest.build, 9);
  assert.match(manifest.ipaUrl, /mialidwig6767-prog\/GTIphoneXTools\/releases\/download\/build-9\/GTIphoneXTools\.ipa$/);
  assert.equal(manifest.size, ipa.length);
  assert.ok(manifest.publishedAt);
} finally {
  try { fs.unlinkSync(file); } catch {}
}
console.log("release update tests passed");
