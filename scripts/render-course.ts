import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { COURSE_SLIDES } from '../src/data/courseData.ts';
import { DEFAULT_VIDEO_RESOLUTION, VIDEO_RESOLUTIONS, type VideoResolution } from '../src/data/videoProfiles.ts';
import { renderCourseVideo } from '../src/server/videoRenderer.ts';

async function main() {
  const { values } = parseArgs({
    options: {
      resolution: { type: 'string', default: DEFAULT_VIDEO_RESOLUTION },
      output: { type: 'string' },
      theme: { type: 'string', default: 'dark' },
      crf: { type: 'string', default: '16' },
      'burn-subtitles': { type: 'boolean' },
      'no-progress-bar': { type: 'boolean' },
      'preview-seconds': { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('bun run render:course [--resolution 720p|1080p|1440p|2160p] [--output FILE.mp4] [--preview-seconds N] [--theme dark|light] [--crf 1–51] [--burn-subtitles] [--no-progress-bar]');
    return;
  }
  if (!Object.hasOwn(VIDEO_RESOLUTIONS, values.resolution)) {
    throw new Error('Доступные разрешения: 720p, 1080p, 1440p, 2160p.');
  }
  const resolution = values.resolution as VideoResolution;
  if (values.theme !== 'dark' && values.theme !== 'light') {
    throw new Error('Доступные темы: dark, light.');
  }
  const crf = Number(values.crf);
  if (!/^\d+$/.test(values.crf) || !Number.isInteger(crf) || crf < 1 || crf > 51) {
    throw new Error('--crf должен быть целым числом от 1 до 51.');
  }
  const previewSeconds = values['preview-seconds'] === undefined
    ? undefined
    : Number(values['preview-seconds']);
  if (previewSeconds !== undefined && (!Number.isFinite(previewSeconds) || previewSeconds <= 0)) {
    throw new Error('--preview-seconds должен быть положительным числом.');
  }
  const output = path.resolve(values.output ?? `python-course-level1-${resolution}${previewSeconds ? '-preview' : ''}.mp4`);
  if (path.extname(output).toLowerCase() !== '.mp4') throw new Error('Укажите имя файла с расширением .mp4.');

  const controller = new AbortController();
  process.once('SIGINT', () => controller.abort());
  process.once('SIGTERM', () => controller.abort());
  console.log(`Облачный рендер · ${VIDEO_RESOLUTIONS[resolution].label} · готовая озвучка`);
  let lastLogged = -5;
  const result = await renderCourseVideo({
    output, resolution, previewSeconds,
    slides: COURSE_SLIDES,
    audio: { kind: 'built-in' },
    format: 'mp4',
    theme: values.theme,
    crf,
    burnSubtitles: values['burn-subtitles'] ?? false,
    showProgressBar: !values['no-progress-bar'],
    signal: controller.signal,
    onProgress(fraction, slide) {
      const percent = Math.floor(fraction * 100);
      if (percent >= lastLogged + 5) {
        console.log(`${percent}% · ${slide.title}`);
        lastLogged = percent;
      }
    },
  });
  const srtPath = output.replace(/\.mp4$/i, '.srt');
  await writeFile(srtPath, result.srtText, 'utf8');
  console.log(`Готово · ${result.slideCount} слайдов · ${result.durationSec.toFixed(2)} с\n${output}\n${srtPath}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
