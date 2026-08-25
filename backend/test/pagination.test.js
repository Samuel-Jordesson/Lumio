const test = require('node:test');
const assert = require('node:assert');

const { parsePagination, cursorArgs, splitPage, DEFAULT_LIMIT, MAX_LIMIT } = require('../src/lib/posts');

test('parsePagination usa o limite padrão quando nada é passado', () => {
  assert.deepStrictEqual(parsePagination({}), { limit: DEFAULT_LIMIT, cursor: null });
});

test('parsePagination respeita um limite válido', () => {
  assert.strictEqual(parsePagination({ limit: '5' }).limit, 5);
});

test('parsePagination trava o limite no teto', () => {
  assert.strictEqual(parsePagination({ limit: '9999' }).limit, MAX_LIMIT);
});

test('parsePagination trata limite inválido ou não positivo', () => {
  assert.strictEqual(parsePagination({ limit: 'abc' }).limit, DEFAULT_LIMIT);
  assert.strictEqual(parsePagination({ limit: '0' }).limit, 1);
  assert.strictEqual(parsePagination({ limit: '-3' }).limit, 1);
});

test('parsePagination ignora cursor vazio', () => {
  assert.strictEqual(parsePagination({ cursor: '' }).cursor, null);
  assert.strictEqual(parsePagination({ cursor: 'abc123' }).cursor, 'abc123');
});

test('cursorArgs busca um item a mais e pula o cursor', () => {
  assert.deepStrictEqual(cursorArgs({ limit: 10, cursor: null }), { take: 11 });
  assert.deepStrictEqual(cursorArgs({ limit: 10, cursor: 'abc' }), {
    take: 11,
    cursor: { id: 'abc' },
    skip: 1
  });
});

test('splitPage descarta o item extra e devolve o próximo cursor', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const page = splitPage(rows, 2);

  assert.strictEqual(page.items.length, 2);
  assert.strictEqual(page.hasMore, true);
  assert.strictEqual(page.nextCursor, 'b');
});

test('splitPage sinaliza fim da lista quando não veio item extra', () => {
  const page = splitPage([{ id: 'a' }, { id: 'b' }], 5);

  assert.strictEqual(page.items.length, 2);
  assert.strictEqual(page.hasMore, false);
  assert.strictEqual(page.nextCursor, null);
});

test('splitPage lida com página vazia', () => {
  const page = splitPage([], 10);

  assert.deepStrictEqual(page.items, []);
  assert.strictEqual(page.hasMore, false);
  assert.strictEqual(page.nextCursor, null);
});
