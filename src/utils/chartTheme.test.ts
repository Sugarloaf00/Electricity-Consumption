import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHART_ACCENT_PRESETS,
  DEFAULT_CHART_ACCENTS,
  deriveReadableTextColor,
  getRelativeLuminance,
  isDefaultChartAccents,
  matchAccentPresetId,
  normalizeHexColor,
  resolveChartColors,
  sanitizeChartAccents,
} from './chartTheme.ts';

test('normalizes 3-digit and 6-digit hex values and rejects invalid inputs', () => {
  assert.equal(normalizeHexColor('#0af', '#000000'), '#00AAFF');
  assert.equal(normalizeHexColor('  #059669 ', '#000000'), '#059669');
  assert.equal(normalizeHexColor('not-a-color', '#0284C7'), '#0284C7');
  assert.equal(normalizeHexColor(null, '#D97706'), '#D97706');
});

test('sanitizes partial or corrupt chart accent payloads cleanly to defaults', () => {
  assert.deepEqual(sanitizeChartAccents(null), DEFAULT_CHART_ACCENTS);
  assert.deepEqual(
    sanitizeChartAccents({ usage: '#7c3aed', paid: 'bad', rate: '#f00' }),
    {
      usage: '#7C3AED',
      paid: DEFAULT_CHART_ACCENTS.paid,
      rate: '#FF0000',
    }
  );
});

test('derives dark, high-contrast text shades for bright custom colors on light surfaces', () => {
  const brightYellowText = deriveReadableTextColor('#FDE047');
  assert.ok(
    getRelativeLuminance(brightYellowText) <= 0.22,
    `Expected readable luminance <= 0.22, got ${getRelativeLuminance(brightYellowText)}`
  );

  // Already dark colors stay unchanged
  assert.equal(deriveReadableTextColor('#0F766E'), '#0F766E');
});

test('matches preset IDs and resolves semantic chart colors accurately', () => {
  assert.equal(isDefaultChartAccents(DEFAULT_CHART_ACCENTS), true);
  assert.equal(matchAccentPresetId(CHART_ACCENT_PRESETS[4].accents), 'colorblind-safe');
  assert.equal(
    matchAccentPresetId({ usage: '#112233', paid: '#445566', rate: '#778899' }),
    null
  );

  const resolved = resolveChartColors(CHART_ACCENT_PRESETS[3].accents);
  assert.equal(resolved.usage, '#7C3AED');
  assert.equal(resolved.paid, '#0369A1');
  assert.equal(resolved.balance, '#0369A1');
  assert.equal(resolved.rate, '#BE123C');
  assert.equal(resolved.forecast, '#BE123C');
});
