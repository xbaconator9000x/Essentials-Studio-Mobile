import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceMultiLineBlock } from '../src/services/eventMultiLineEdit.ts';
import { getTextLines } from '../src/services/eventTextLines.ts';
import { toVisualBlocks, getBlockEnd } from '../src/components/EventEditor/parts/commandHelpers.ts';

const commands = () => [
  { code: 111, indent: 0, parameters: [1], unknown: 'before' },
  { code: 101, indent: 1, parameters: ['First'], __raw: { retain: true } },
  { code: 401, indent: 1, parameters: ['Second', 'opaque-child'], __extra: [4, 5] },
  { code: 0, indent: 0, parameters: [], unknown: 'after' },
];

test('the first line of a message is the Show Text command itself', () => {
  const [, text, more] = commands();
  assert.deepEqual(getTextLines(text, [more]), ['First', 'Second']);
  assert.deepEqual(getTextLines(text, []), ['First']);
});

test('editing Show Text changes both its first line and the lines below', () => {
  const original = commands();
  const output = replaceMultiLineBlock(original, 1, ['One', 'Two', 'Three'], 401);
  assert.deepEqual(output, [
    original[0],
    { ...original[1], parameters: ['One'] },
    { ...original[2], parameters: ['Two', 'opaque-child'] },
    { code: 401, indent: 1, parameters: ['Three'] },
    original[3],
  ]);
  assert.equal(original[1].parameters[0], 'First');
});

test('removing a line deletes only that command', () => {
  const output = replaceMultiLineBlock(commands(), 1, ['Edited'], 401);
  assert.equal(output.length, 3);
  assert.deepEqual(output[1], { ...commands()[1], parameters: ['Edited'] });
  assert.equal(output[2].unknown, 'after');
});

test('text written by earlier app versions reads the same and is repaired on edit', () => {
  const earlier = [
    { code: 101, indent: 0, parameters: ['', 0, 0, 2], source_index: 0 },
    { code: 401, indent: 0, parameters: ['First line'], source_index: 1 },
    { code: 401, indent: 0, parameters: ['Second line'], source_index: 2 },
    { code: 0, indent: 0, parameters: [], source_index: 3 },
  ];
  assert.deepEqual(getTextLines(earlier[0], earlier.slice(1, 3)), ['First line', 'Second line']);
  assert.deepEqual(replaceMultiLineBlock(earlier, 0, ['First line', 'Changed'], 401), [
    { code: 101, indent: 0, parameters: ['First line'], source_index: 0 },
    { code: 401, indent: 0, parameters: ['Changed'], source_index: 2 },
    earlier[3],
  ]);
});

test('a deliberately blank first line is kept', () => {
  const list = [
    { code: 101, indent: 0, parameters: [''] },
    { code: 401, indent: 0, parameters: ['Below'] },
  ];
  assert.deepEqual(getTextLines(list[0], [list[1]]), ['', 'Below']);
});

test('invalid edits fail closed', () => {
  assert.throws(() => replaceMultiLineBlock(commands(), 9, ['x'], 401), TypeError);
  assert.throws(() => replaceMultiLineBlock(commands(), 1, [], 401), TypeError);
  assert.throws(() => replaceMultiLineBlock(commands(), 1, ['x', 3], 401), TypeError);
  assert.throws(() => replaceMultiLineBlock(commands(), 3, ['x'], 401), TypeError);
});

test('same-code continuation at a different RMXP indent remains independent', () => {
  for (const [parentCode, continuationCode] of [[101, 401], [108, 408], [355, 655]]) {
    const list = [
      { code: parentCode, indent: 2, parameters: ['Original'], opaque: 1 },
      { code: continuationCode, indent: 2, parameters: ['Same level'] },
      { code: continuationCode, indent: 3, parameters: ['Different level'], metadata: 'untouched' },
      { code: 0, indent: 0, parameters: [] },
    ];
    assert.deepEqual(toVisualBlocks(list).map(block => [block.rawIndex, block.kind]),
      [[0, 'multi'], [2, 'single'], [3, 'single']]);
    assert.equal(getBlockEnd(list, 0), 1);
    assert.deepEqual(replaceMultiLineBlock(list, 0, ['Updated'], continuationCode),
      [{ ...list[0], parameters: ['Updated'] }, list[2], list[3]]);
  }
});
