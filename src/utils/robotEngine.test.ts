import test from 'node:test';
import assert from 'node:assert/strict';
import { runRobotScenario } from './robotEngine';
import type { RobotScenario } from '../types/course';

const rectScenario: RobotScenario = {
  id: 'task-rect',
  title: 'Прямоугольник 3×4',
  slideRef: '10.4',
  description: 'Закрасить прямоугольник 3×4',
  cols: 6,
  rows: 4,
  startX: 1,
  startY: 0,
  walls: [],
  codeLines: [],
  programId: 'task_rect_3x4',
};

const everySecondScenario: RobotScenario = {
  id: 'task-every-second',
  title: 'Каждая вторая клетка',
  slideRef: '10.4',
  description: 'Закрашивать каждую вторую клетку до стены',
  cols: 7,
  rows: 3,
  startX: 0,
  startY: 1,
  walls: [],
  codeLines: [],
  programId: 'task_every_second',
};

test('paints an exact 3x4 rectangle (12 cells) without crashing', () => {
  const steps = runRobotScenario(rectScenario);
  const last = steps[steps.length - 1];
  assert.equal(last.crashed, false);
  assert.equal(last.filled.length, 12);
  assert.ok(last.filled.includes('1,0'));
  assert.ok(last.filled.includes('4,2'));
});

test('paints every second cell along a 7-cell corridor (4 cells)', () => {
  const steps = runRobotScenario(everySecondScenario);
  const last = steps[steps.length - 1];
  assert.equal(last.crashed, false);
  assert.deepEqual(last.filled, ['0,1', '2,1', '4,1', '6,1']);
  assert.equal(last.x, 6);
  assert.equal(last.y, 1);
});
