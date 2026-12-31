import assert from "node:assert/strict";
import { test } from "node:test";
import { addDay, summary } from "../scripts/download-stats.mjs";

const releases = (one, two) => [
  { tag_name: "v0.5.0", draft: false, assets: [{ name: "a.apk", download_count: one }, { name: "a.apk.sha256", download_count: 99 }] },
  { tag_name: "v0.4.0", draft: false, assets: [{ name: "a.apk", download_count: two }] },
  { tag_name: "v0.6.0", draft: true, assets: [{ name: "a.apk", download_count: 1 }] },
];

test("counts only the apps, once a day", () => {
  let csv = addDay("date,version,downloads", "2027-01-01", releases(1, 2));
  csv = addDay(csv, "2027-01-09", releases(4, 5));
  csv = addDay(csv, "2027-01-09", releases(6, 5));
  assert.equal(csv, "date,version,downloads\n2027-01-01,v0.5.0,1\n2027-01-01,v0.4.0,2\n2027-01-09,v0.5.0,6\n2027-01-09,v0.4.0,5\n");
  assert.match(summary(csv), /\*\*11\*\* Android downloads so far, 8 of them since 2027-01-01/);
});
