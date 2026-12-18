import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { records, byName, photoUrl, thumbnail } from "../public/mock/specimens.js";
import { links, types, connections, trace } from "../public/mock/relations.js";

test("all guide entries include usable local images, attribution and field notes", () => {
  assert.equal(byName.size, 26);
  assert.equal(records.length, byName.size);
  const photos = new Set();
  for (const entry of records) {
    assert.ok(entry.lead && entry.note && entry.photos.length >= 1, entry.name);
    for (const [index, p] of entry.photos.entries()) {
      assert.ok(p.alt && p.observation && p.photo && p.taxon);
      assert.ok(p.license === "cc0" || (p.license === "cc-by" && p.author));
      assert.ok(!photos.has(p.photo));
      photos.add(p.photo);
      for (const path of [photoUrl(entry, index), thumbnail(entry)]) {
        const image = readFileSync(new URL("../public" + path, import.meta.url));
        assert.equal(image.toString("ascii", 8, 12), "WEBP", path);
      }
    }
  }
  assert.equal(photos.size, 50);
});

test("each pair has one documented edge at most and every node has multiple neighbors", () => {
  const seen = new Set();
  for (const { a, b, type, note } of links) {
    const key = [a, b].sort().join("-");
    assert.ok(byName.has(a) && byName.has(b) && a !== b && types[type] && note, key);
    assert.ok(!seen.has(key), key);
    seen.add(key);
  }
  for (const name of byName.keys()) {
    assert.ok(connections(name).length >= 2, name);
  }
});

test("all 325 pairs can be traced in both directions through real links", () => {
  for (const start of byName.keys())
    for (const end of byName.keys()) {
      const path = trace(start, end);
      assert.equal(path[0], start);
      assert.equal(path.at(-1), end);
      assert.equal(path.length, new Set(path).size);
      for (let i = 1; i < path.length; i++) {
        assert.ok(connections(path[i - 1]).some((n) => n.name === path[i]));
      }
    }
});
