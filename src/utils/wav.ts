/**
 * Pure WAV audio utilities for Gemini 3.8 TTS output (24kHz, 16-bit mono PCM RIFF WAV).
 */

export interface WavMetadata {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  dataByteLength: number;
  dataOffset: number;
  durationSec: number;
}

/**
 * Reads standard RIFF/WAVE header bytes and returns sample rate, channels,
 * bit depth, PCM payload offset/size, and exact duration in seconds.
 */
export function inspectWav(bytes: Uint8Array): WavMetadata {
  if (bytes.byteLength < 44) {
    throw new Error('WAV buffer too short (< 44 bytes)');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3]
  );
  const wave = String.fromCharCode(
    bytes[8],
    bytes[9],
    bytes[10],
    bytes[11]
  );
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error('Invalid WAV header: missing RIFF/WAVE magic');
  }

  let offset = 12;
  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataByteLength = Math.max(0, bytes.byteLength - 44);

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);

    if (chunkId === 'fmt ') {
      numChannels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataByteLength = Math.min(chunkSize, bytes.byteLength - dataOffset);
      break;
    }

    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const byteRate = Math.max(1, sampleRate * numChannels * (bitsPerSample / 8));
  const durationSec = dataByteLength / byteRate;

  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    dataByteLength,
    dataOffset,
    durationSec,
  };
}

/**
 * Builds a valid 44-byte RIFF/WAVE header around raw PCM bytes.
 */
export function buildWavFromPcm(
  pcmData: Uint8Array,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Uint8Array {
  const out = new Uint8Array(44 + pcmData.byteLength);
  const view = new DataView(out.buffer);
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  writeAscii(out, 0, 'RIFF');
  view.setUint32(4, 36 + pcmData.byteLength, true);
  writeAscii(out, 8, 'WAVE');
  writeAscii(out, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk length
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(out, 36, 'data');
  view.setUint32(40, pcmData.byteLength, true);
  out.set(pcmData, 44);
  return out;
}

/**
 * Concatenates multiple compatible WAV files with an optional silence gap (in seconds)
 * between clips into one single continuous RIFF/WAVE file.
 */
export function concatWavClips(
  wavBuffers: Uint8Array[],
  gapSec = 0.65
): Uint8Array {
  if (wavBuffers.length === 0) {
    return buildWavFromPcm(new Uint8Array(0));
  }

  const firstMeta = inspectWav(wavBuffers[0]);
  const bytesPerSample = firstMeta.numChannels * (firstMeta.bitsPerSample / 8);
  const gapFrames = Math.max(0, Math.round(gapSec * firstMeta.sampleRate));
  const gapBytes = gapFrames * bytesPerSample;

  const slices: Uint8Array[] = [];
  let totalPcmBytes = 0;

  for (let i = 0; i < wavBuffers.length; i++) {
    const meta = inspectWav(wavBuffers[i]);
    const pcm = wavBuffers[i].subarray(
      meta.dataOffset,
      meta.dataOffset + meta.dataByteLength
    );
    slices.push(pcm);
    totalPcmBytes += pcm.byteLength;
    if (i < wavBuffers.length - 1 && gapBytes > 0) {
      slices.push(new Uint8Array(gapBytes));
      totalPcmBytes += gapBytes;
    }
  }

  const mergedPcm = new Uint8Array(totalPcmBytes);
  let cursor = 0;
  for (const slice of slices) {
    mergedPcm.set(slice, cursor);
    cursor += slice.byteLength;
  }

  return buildWavFromPcm(
    mergedPcm,
    firstMeta.sampleRate,
    firstMeta.numChannels,
    firstMeta.bitsPerSample
  );
}

export function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Downmixes multi-channel Float32 PCM arrays into a single mono Float32Array.
 */
export function mixChannelsToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0);
  if (channels.length === 1) return new Float32Array(channels[0]);
  const len = channels[0].length;
  const mono = new Float32Array(len);
  const scale = 1 / channels.length;
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (let c = 0; c < channels.length; c++) {
      sum += channels[c][i] ?? 0;
    }
    mono[i] = sum * scale;
  }
  return mono;
}

/**
 * Encodes normalized mono Float32 samples (-1..1) into a standard 16-bit PCM RIFF/WAVE buffer.
 */
export function encodeFloat32MonoToWav(
  samples: Float32Array,
  sampleRate: number
): Uint8Array {
  const pcmBytes = new Uint8Array(samples.length * 2);
  const view = new DataView(pcmBytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return buildWavFromPcm(pcmBytes, Math.round(sampleRate), 1, 16);
}

/**
 * Slices a mono Float32 PCM buffer from [startSec, endSec] into a standalone 16-bit WAV buffer.
 */
export function sliceMonoPcmToWav(
  monoSamples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number
): { wavBytes: Uint8Array; durationSec: number } {
  const safeRate = Math.max(8000, Math.round(sampleRate));
  const startIdx = Math.max(0, Math.min(monoSamples.length, Math.floor(startSec * safeRate)));
  const endIdx = Math.max(startIdx, Math.min(monoSamples.length, Math.ceil(endSec * safeRate)));
  const slice = monoSamples.subarray(startIdx, endIdx);
  const wavBytes = encodeFloat32MonoToWav(slice, safeRate);
  return {
    wavBytes,
    durationSec: slice.length / safeRate,
  };
}

/**
 * Decodes an uncompressed 16-bit PCM RIFF/WAVE buffer directly into mono Float32 samples
 * without requiring Web Audio's decodeAudioData.
 */
export function decodePcmWavToMonoFloat32(wavBytes: Uint8Array): {
  sampleRate: number;
  durationSec: number;
  monoSamples: Float32Array;
} {
  const meta = inspectWav(wavBytes);
  if (meta.bitsPerSample !== 16) {
    throw new Error(`Unsupported PCM bit depth: ${meta.bitsPerSample}`);
  }
  const bytesPerFrame = meta.numChannels * 2;
  const totalFrames = Math.floor(meta.dataByteLength / bytesPerFrame);
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const mono = new Float32Array(totalFrames);

  if (meta.numChannels === 1) {
    for (let i = 0; i < totalFrames; i++) {
      mono[i] = view.getInt16(meta.dataOffset + i * 2, true) / 32768;
    }
  } else {
    const scale = 1 / (meta.numChannels * 32768);
    for (let i = 0; i < totalFrames; i++) {
      let sum = 0;
      const frameOffset = meta.dataOffset + i * bytesPerFrame;
      for (let c = 0; c < meta.numChannels; c++) {
        sum += view.getInt16(frameOffset + c * 2, true);
      }
      mono[i] = sum * scale;
    }
  }

  return {
    sampleRate: meta.sampleRate,
    durationSec: totalFrames / Math.max(1, meta.sampleRate),
    monoSamples: mono,
  };
}

function writeAscii(target: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    target[offset + i] = str.charCodeAt(i);
  }
}

