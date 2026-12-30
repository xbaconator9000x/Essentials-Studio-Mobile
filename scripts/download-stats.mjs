#!/usr/bin/env node
/**
 * Adds today's download counts to a folder: downloads.csv keeps every day, README.md shows them.
 * Usage: node scripts/download-stats.mjs releases.json folder
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const HEADING = "date,version,downloads";

/** One line a version a day. Running twice in a day keeps the later count. */
export function addDay(csv, date, releases) {
  const old = csv.split("\n").slice(1).filter((line) => line && !line.startsWith(`${date},`));
  const today = releases.filter(({ draft }) => !draft).flatMap(({ tag_name, assets }) => {
    const apks = assets.filter(({ name }) => name.endsWith(".apk"));
    return apks.length ? [`${date},${tag_name},${apks.reduce((sum, { download_count }) => sum + download_count, 0)}`] : [];
  });
  return `${[HEADING, ...old, ...today].join("\n")}\n`;
}

export function summary(csv) {
  const rows = csv.trim().split("\n").slice(1).map((line) => line.split(","));
  const days = [...new Set(rows.map(([date]) => date))].sort(), latest = days.at(-1);
  const total = (date) => rows.filter(([day]) => day === date).reduce((sum, [, , count]) => sum + Number(count), 0);
  // The newest day that is at least a week back, or the first there is.
  const weekAgo = new Date(Date.parse(latest) - 7 * 86_400_000).toISOString().slice(0, 10);
  const before = days.filter((day) => day <= weekAgo).at(-1) ?? days[0];
  return `# Downloads

**${total(latest)}** Android downloads so far, ${total(latest) - total(before)} of them since ${before}. Last counted ${latest}.

| Version | Downloads |
|---|---|
${rows.filter(([date]) => date === latest).map(([, version, count]) => `| ${version} | ${count} |`).join("\n")}

This counts every time an APK was downloaded from the releases page. Updating counts again, and so do my own test downloads, so it isn't the same as the number of people using it. The web app isn't counted.

Every day is in [downloads.csv](downloads.csv).
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , from, folder] = process.argv, file = join(folder, "downloads.csv");
  const csv = addDay(existsSync(file) ? readFileSync(file, "utf8") : HEADING, new Date().toISOString().slice(0, 10), JSON.parse(readFileSync(from, "utf8")));
  writeFileSync(file, csv);
  writeFileSync(join(folder, "README.md"), summary(csv));
}
