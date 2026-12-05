import { renderDynamicSlideFrame } from './dynamicSceneEngine.ts';
import type { CourseSlide, SubtitleCue } from '../types/course';

export interface CanvasRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  slide: CourseSlide;
  slideProgress: number; // 0..1 inside this slide
  slideDurationSec?: number;
  courseProgress: number; // 0..1 across export
  activeCue: SubtitleCue | null;
  theme: 'light' | 'dark';
  burnSubtitles: boolean;
  showProgressBar: boolean;
}

/**
 * Renders a 16:9 HD video frame of a CourseSlide using the dynamic live-coding scene engine.
 */
export function renderSlideFrame(params: CanvasRenderParams): void {
  renderDynamicSlideFrame(params);
}
