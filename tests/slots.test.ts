import assert from 'node:assert/strict';
import test from 'node:test';
import { SLOTS, slotDefinition, yamlSlotKey } from '../src/slots.ts';

test('SLOTS enthält alle vier Slots mit eindeutigen Schlüsseln', () => {
  assert.deepEqual(
    SLOTS.map((s) => s.key),
    ['morgens', 'bett', 'tagsueber', 'abends'],
  );
});

test('yamlSlotKey bildet App-Slots auf Wissensbasis-Slots ab', () => {
  assert.equal(yamlSlotKey('morgens'), 'morgens');
  assert.equal(yamlSlotKey('bett'), 'morgens');
  assert.equal(yamlSlotKey('tagsueber'), 'tagsüber');
  assert.equal(yamlSlotKey('abends'), 'abends');
});

test('slotDefinition liefert Label und Titel je Slot', () => {
  assert.equal(slotDefinition('bett').label, 'Im Bett');
  assert.equal(slotDefinition('bett').titel, 'Bett');
  assert.equal(slotDefinition('tagsueber').titel, 'Tagsüber');
});

test('slotDefinition fällt bei unbekanntem Schlüssel auf Morgens zurück', () => {
  assert.equal(slotDefinition('unbekannt').key, 'morgens');
});
