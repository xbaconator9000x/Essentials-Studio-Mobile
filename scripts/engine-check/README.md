# Checking in the real game

Run this before every release. The normal tests only show that the app can read what it wrote, and a project can pass all of them and still not start.

1. Build the web app and follow every guide, keeping what each one makes: `npm run build:webapp`, then `EXPORT_DIR=/tmp/out node scripts/manual-shots.mjs project.zip`.
2. Open each one in the real game: `python3 scripts/engine-check/check.py <game folder> /tmp/out`.

The second step plays through what the guide made. It gets the badge, picks up the berries, teaches the TM and so on, and it stops with an error if anything went wrong.

You need your own copy of Essentials v21.1 with a Linux build of mkxp-z in it, so this can't run on GitHub. Don't commit any of those files here.
