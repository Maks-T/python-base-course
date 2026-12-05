import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWavFromPcm, concatWavClips, inspectWav } from './wav';

test('builds and inspects valid 24kHz mono 16-bit WAV buffers', () => {
  // 1 second of 24kHz 16-bit mono PCM = 48,000 bytes
  const pcm = new Uint8Array(48_000);
  const wav = buildWavFromPcm(pcm, 24000, 1, 16);
  const meta = inspectWav(wav);

  assert.equal(meta.sampleRate, 24000);
  assert.equal(meta.numChannels, 1);
  assert.equal(meta.bitsPerSample, 16);
  assert.equal(meta.dataByteLength, 48_000);
  assert.equal(meta.durationSec, 1);
});

test('concatenates multiple WAV clips with exact silence gap', () => {
  const clipA = buildWavFromPcm(new Uint8Array(24_000), 24000, 1, 16); // 0.5s
  const clipB = buildWavFromPcm(new Uint8Array(48_000), 24000, 1, 16); // 1.0s

  const merged = concatWavClips([clipA, clipB], 0.5); // + 0.5s gap = 2.0s total
  const meta = inspectWav(merged);
  assert.equal(meta.durationSec, 2);
});
