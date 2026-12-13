import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFavorites, toggleFavorite } from '../js/favorites.js';

const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

test('favoritos: alternar, persistir y tolerar datos corruptos', () => {
  const st = mem();
  assert.deepEqual(loadFavorites(st), []);
  assert.deepEqual(toggleFavorite('light.a', st), ['light.a']);
  assert.deepEqual(toggleFavorite('switch.b', st), ['light.a', 'switch.b']);
  assert.deepEqual(toggleFavorite('light.a', st), ['switch.b']);
  st.setItem('md-favorites', '{no json');
  assert.deepEqual(loadFavorites(st), []);
});
