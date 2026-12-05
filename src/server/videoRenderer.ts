import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, access, mkdir, rename, rm } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import {
  BUILT_IN_AUDIO_PARTS,
  BUILT_IN_SLIDE_AUDIO_RANGES,
  remapSegmentsToBuiltInAudio,
} from '../data/builtInAudio.ts';
import { SRT_ASSET_URL } from '../data/courseAssets.ts';
import { COURSE_SLIDES } from '../data/courseData.ts';
import { VIDEO_FPS, VIDEO_RESOLUTIONS } from '../data/videoProfiles.ts';
import type { CourseSlide, SubtitleCue, VideoExportFormat, VideoResolution } from '../types/course.ts';
import { renderSlideFrame } from '../utils/slideCanvasRenderer.ts';
import { findActiveCue, groupCuesIntoSegments, parseSrt, remapCuesToDuration, serializeSrt } from '../utils/srt.ts';

const publicDir = fileURLToPath(new URL('../../public/', import.meta.url));
const SLIDE_GAP_SEC = 0.55;

interface TimelineEntry {
  slide: CourseSlide;
  startSec: number;
  durationSec: number;
  cues: SubtitleCue[];
}

interface Timeline {
  entries: TimelineEntry[];
  durationSec: number;
  audioInputs: string[];
  audioFilter?: string;
}

export interface RenderOptions {
  slides: CourseSlide[];
  resolution: VideoResolution;
  format: VideoExportFormat;
  theme: 'dark' | 'light';
  burnSubtitles: boolean;
  showProgressBar: boolean;
  output: string;
  audio: { kind: 'built-in' } | { kind: 'prepared'; wavPath?: string; durations: number[] };
  previewSeconds?: number;
  crf?: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number, slide: CourseSlide) => void;
}

async function buildTimeline(options: RenderOptions): Promise<Timeline> {
  const srt = await readFile(path.join(publicDir, SRT_ASSET_URL), 'utf8');
  const segments = groupCuesIntoSegments(parseSrt(srt));
  const { slides, audio } = options;
  let cursor = 0;

  if (audio.kind === 'prepared') {
    const entries = slides.map((slide, index) => {
      const durationSec = audio.durations[index];
      const startSec = cursor;
      cursor += durationSec + SLIDE_GAP_SEC;
      const cues = remapCuesToDuration(segments[slide.segmentIndex]?.cues ?? [], durationSec, startSec);
      return { slide, startSec, durationSec, cues };
    });
    return {
      entries,
      durationSec: cursor,
      audioInputs: audio.wavPath ? [audio.wavPath] : [],
    };
  }

  const { segments: aligned } = remapSegmentsToBuiltInAudio(segments, COURSE_SLIDES);
  const ranges = slides.map((slide) => BUILT_IN_SLIDE_AUDIO_RANGES[slide.id]);
  const audioInputs: string[] = [];
  const audioFilters: string[] = [];
  const audioLabels: string[] = [];
  const entries: TimelineEntry[] = [];

  // Each uninterrupted run uses one WAV slice. Preserve the original pause between parts.
  for (let i = 0; i < ranges.length;) {
    const first = ranges[i];
    let end = i + 1;
    while (end < ranges.length && ranges[end].part === first.part &&
           ranges[end].partStartSec === ranges[end - 1].partEndSec) {
      end++;
    }
    if (i > 0 && ranges[i - 1].part !== first.part) {
      const label = 'gap' + i;
      audioFilters.push(`anullsrc=r=24000:cl=mono:d=${BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec}[${label}]`);
      audioLabels.push(`[${label}]`);
      cursor += BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec;
    }
    const audioPath = path.join(publicDir,
      first.part === 1 ? BUILT_IN_AUDIO_PARTS.part1Url : BUILT_IN_AUDIO_PARTS.part2Url);
    await access(audioPath);
    audioInputs.push(audioPath);
    const label = 'part' + i;
    audioFilters.push(
      `[${audioInputs.length}:a]atrim=start=${first.partStartSec}:end=${ranges[end - 1].partEndSec},asetpts=PTS-STARTPTS[${label}]`
    );
    audioLabels.push(`[${label}]`);

    for (let j = i; j < end; j++) {
      const range = ranges[j];
      const slide = slides[j];
      const startSec = cursor + range.partStartSec - first.partStartSec;
      const durationSec = range.partEndSec - range.partStartSec;
      const offset = startSec - range.startSec;
      const cues = (aligned[slide.segmentIndex]?.cues ?? []).map((cue) => ({
        ...cue,
        startSec: cue.startSec + offset,
        endSec: cue.endSec + offset,
      }));
      entries.push({ slide, startSec, durationSec, cues });
    }
    cursor += ranges[end - 1].partEndSec - first.partStartSec;
    i = end;
  }
  audioFilters.push(`${audioLabels.join('')}concat=n=${audioLabels.length}:v=0:a=1,apad[audio]`);
  return { entries, durationSec: cursor, audioInputs, audioFilter: audioFilters.join(';') };
}

export async function renderCourseVideo(options: RenderOptions) {
  const timeline = await buildTimeline(options);
  const { width, height } = VIDEO_RESOLUTIONS[options.resolution];
  const durationSec = Math.min(timeline.durationSec, options.previewSeconds ?? Infinity);
  const frameCount = Math.ceil(durationSec * VIDEO_FPS);
  const outputDurationSec = frameCount / VIDEO_FPS;
  const canvas = createCanvas(width, height);
  // The native Canvas implements the 2D methods used by the browser preview renderer.
  const ctx = canvas.getContext('2d', { alpha: false }) as unknown as CanvasRenderingContext2D;
  options.signal?.throwIfAborted();

  function* frames() {
    let index = 0;
    for (let frame = 0; frame < frameCount; frame++) {
      options.signal?.throwIfAborted();
      const time = frame / VIDEO_FPS;
      while (timeline.entries[index + 1]?.startSec <= time) index++;
      const entry = timeline.entries[index];
      const elapsed = time - entry.startSec;
      renderSlideFrame({
        ctx, width, height,
        slide: entry.slide,
        slideProgress: Math.min(1, elapsed / entry.durationSec),
        slideDurationSec: entry.durationSec,
        courseProgress: time / timeline.durationSec,
        theme: options.theme,
        burnSubtitles: options.burnSubtitles,
        showProgressBar: options.showProgressBar,
        activeCue: findActiveCue(entry.cues, time),
      });
      if (frame % VIDEO_FPS === 0) options.onProgress?.(frame / frameCount, entry.slide);
      yield canvas.data();
    }
  }

  const output = path.resolve(options.output);
  const temporary = path.join(path.dirname(output), `.${path.basename(output)}.${randomUUID()}.${options.format}`);
  await mkdir(path.dirname(output), { recursive: true });
  const mp4 = options.format === 'mp4';
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y', '-filter_threads', '2',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${width}x${height}`,
    '-framerate', String(VIDEO_FPS), '-i', 'pipe:0',
    ...timeline.audioInputs.flatMap((file) => ['-i', file]),
    '-map', '0:v:0',
  ];
  if (timeline.audioFilter) {
    args.push('-filter_complex', timeline.audioFilter, '-map', '[audio]');
  } else if (timeline.audioInputs.length) {
    args.push('-map', '1:a:0', '-af', 'apad');
  } else {
    args.push('-an');
  }
  args.push(
    '-t', String(outputDurationSec),
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
    '-color_trc', 'bt709', '-color_range', 'tv', '-threads', String(Math.min(4, availableParallelism())),
  );
  if (mp4) {
    args.push(
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'fast', '-crf', String(options.crf ?? 16),
      '-g', '15', '-bf', '2', '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '320k',
      '-movflags', '+faststart',
    );
  } else {
    args.push('-c:v', 'libvpx-vp9', '-crf', '26', '-b:v', '0', '-row-mt', '1',
      '-deadline', 'good', '-cpu-used', '4', '-c:a', 'libopus', '-b:a', '160k');
  }

  const ffmpeg = spawn('ffmpeg', [...args, temporary], { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  ffmpeg.stderr.setEncoding('utf8');
  ffmpeg.stderr.on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-4000); });
  const encoded = new Promise<void>((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg (${code ?? 'остановлен'}): ${stderr.trim()}`));
    });
  });
  const streamed = pipeline(frames(), ffmpeg.stdin, { signal: options.signal });
  try {
    const [encoderResult, streamResult] = await Promise.allSettled([
      encoded,
      streamed.catch((error) => {
        // A closed FFmpeg pipe already has a more useful diagnostic on stderr.
        if (error.code !== 'EPIPE' && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') ffmpeg.kill();
        throw error;
      }),
    ]);
    options.signal?.throwIfAborted();
    if (encoderResult.status === 'rejected') {
      if (streamResult.status === 'rejected' && encoderResult.reason.message === 'FFmpeg (остановлен):') {
        throw streamResult.reason;
      }
      throw encoderResult.reason;
    }
    if (streamResult.status === 'rejected') throw streamResult.reason;
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }

  const entries = timeline.entries.filter((entry) => entry.startSec < durationSec);
  const cues = entries.flatMap((entry) => entry.cues)
    .filter((cue) => cue.startSec < durationSec)
    .map((cue) => ({ ...cue, endSec: Math.min(cue.endSec, durationSec) }));
  return { durationSec: outputDurationSec, slideCount: entries.length, srtText: serializeSrt(cues) };
}
