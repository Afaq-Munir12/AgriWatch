import test from 'node:test';
import assert from 'node:assert/strict';
import { toFarmInput, todayPk, usesCanal, usesTubewell } from '../src/v3/irrigation-agent/farm.js';

const form = {
  name: ' North ', district: 'Faisalabad', latitude: 31.42, longitude: 73.08, crop: 'wheat',
  sowing_date: '2026-11-15', soil_texture: 'loam', water_source: 'canal_and_tubewell',
  canal_turn_weekday: '5', area_acres: '12.5', tubewell_discharge_lps: '28', language: 'ur',
};

test('farm form becomes the API FarmInput', () => {
  assert.deepEqual(toFarmInput(form), {
    name: 'North', district: 'Faisalabad', latitude: 31.42, longitude: 73.08, crop: 'wheat',
    sowing_date: '2026-11-15', soil_texture: 'loam', water_source: 'canal_and_tubewell',
    canal_turn_weekday: 5, area_acres: 12.5, tubewell_discharge_lps: 28, language: 'ur',
  });
});

test('canal turn only for canal users, discharge only for tubewell users', () => {
  const tube = toFarmInput({ ...form, water_source: 'tubewell', canal_turn_weekday: '' });
  assert.equal(tube.canal_turn_weekday, null);
  assert.equal(tube.tubewell_discharge_lps, 28);
  const canal = toFarmInput({ ...form, water_source: 'canal', canal_turn_weekday: '0' });
  assert.equal(canal.canal_turn_weekday, 0);
  assert.equal(canal.tubewell_discharge_lps, null);
  assert.ok(usesCanal('canal_and_tubewell') && usesTubewell('canal_and_tubewell') && !usesCanal('rainfed'));
});

test('missing parts are named, so the form can say what to fill', () => {
  assert.throws(
    () => toFarmInput({ ...form, district: '', latitude: '', sowing_date: '', water_source: 'canal', canal_turn_weekday: '', crop: 'maize' }),
    (e) => ['district', 'location', 'crop', 'sowing_date', 'canal_turn_weekday'].every((m) => e.missing.includes(m)),
  );
});

test('today is the Pakistan date, not the browser date', () => {
  // 20:30 UTC on 17 Dec is already 18 Dec in Karachi (UTC+5).
  assert.equal(todayPk(new Date('2026-12-17T20:30:00Z')), '2026-12-18');
  assert.equal(todayPk(new Date('2026-12-17T18:30:00Z')), '2026-12-17');
});
