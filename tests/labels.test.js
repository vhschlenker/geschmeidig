import assert from 'node:assert/strict';
import test from 'node:test';
import { formatUhrzeit, humanisieren, istIOS } from '../src/labels.js';

test('istIOS erkennt iPhone, iPad und iPadOS', () => {
  assert.equal(istIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5), true);
  assert.equal(istIOS('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad', 5), true);
  assert.equal(istIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5), true);
});

test('istIOS erkennt andere Plattformen nicht als iOS', () => {
  assert.equal(istIOS('Mozilla/5.0 (X11; Linux x86_64)', 'Linux x86_64', 0), false);
  assert.equal(istIOS('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 0), false);
  assert.equal(istIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0), false);
  assert.equal(istIOS(), false);
});

test('formatUhrzeit formatiert Minuten und Sekunden', () => {
  assert.equal(formatUhrzeit(0), '00:00');
  assert.equal(formatUhrzeit(65), '01:05');
  assert.equal(formatUhrzeit(600), '10:00');
});

test('humanisieren ersetzt Unterstriche und großiert den Anfang', () => {
  assert.equal(humanisieren('oberer_rücken'), 'Oberer rücken');
  assert.equal(humanisieren('lws'), 'Lws');
});
