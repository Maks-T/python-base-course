import type { RobotScenario, RobotStep, RobotWall } from '../types/course';

class RobotRunner {
  x: number;
  y: number;
  readonly cols: number;
  readonly rows: number;
  private readonly walls: RobotWall[];
  private readonly filled = new Set<string>();
  readonly steps: RobotStep[] = [];
  crashed = false;

  constructor(scenario: RobotScenario) {
    this.x = scenario.startX;
    this.y = scenario.startY;
    this.cols = scenario.cols;
    this.rows = scenario.rows;
    this.walls = scenario.walls;
    this.record(0, 'Старт Робота');
  }

  private record(line: number, action: string): void {
    this.steps.push({
      x: this.x,
      y: this.y,
      filled: Array.from(this.filled),
      line,
      action,
      crashed: this.crashed,
    });
  }

  private hasInternalWall(x: number, y: number, side: 'right' | 'bottom'): boolean {
    return this.walls.some((w) => w.x === x && w.y === y && w.side === side);
  }

  wall_is_on_the_right(): boolean {
    return this.x >= this.cols - 1 || this.hasInternalWall(this.x, this.y, 'right');
  }

  wall_is_on_the_left(): boolean {
    return this.x <= 0 || this.hasInternalWall(this.x - 1, this.y, 'right');
  }

  wall_is_beneath(): boolean {
    return this.y >= this.rows - 1 || this.hasInternalWall(this.x, this.y, 'bottom');
  }

  wall_is_above(): boolean {
    return this.y <= 0 || this.hasInternalWall(this.x, this.y - 1, 'bottom');
  }

  cell_is_filled(): boolean {
    return this.filled.has(`${this.x},${this.y}`);
  }

  fill_cell(line: number): void {
    if (this.crashed) return;
    this.filled.add(`${this.x},${this.y}`);
    this.record(line, `fill_cell() в (${this.x}, ${this.y})`);
  }

  move_right(line: number): void {
    if (this.crashed) return;
    if (this.wall_is_on_the_right()) {
      this.crashed = true;
      this.record(line, 'Столкновение со стеной справа');
      return;
    }
    this.x += 1;
    this.record(line, `move_right() → (${this.x}, ${this.y})`);
  }

  move_left(line: number): void {
    if (this.crashed) return;
    if (this.wall_is_on_the_left()) {
      this.crashed = true;
      this.record(line, 'Столкновение со стеной слева');
      return;
    }
    this.x -= 1;
    this.record(line, `move_left() → (${this.x}, ${this.y})`);
  }

  move_down(line: number): void {
    if (this.crashed) return;
    if (this.wall_is_beneath()) {
      this.crashed = true;
      this.record(line, 'Столкновение со стеной снизу');
      return;
    }
    this.y += 1;
    this.record(line, `move_down() → (${this.x}, ${this.y})`);
  }

  move_up(line: number): void {
    if (this.crashed) return;
    if (this.wall_is_above()) {
      this.crashed = true;
      this.record(line, 'Столкновение со стеной сверху');
      return;
    }
    this.y -= 1;
    this.record(line, `move_up() → (${this.x}, ${this.y})`);
  }
}

/**
 * Generates the complete deterministic execution trace for a given RobotScenario.
 */
export function runRobotScenario(scenario: RobotScenario): RobotStep[] {
  const r = new RobotRunner(scenario);
  const maxGuard = 200;
  let guard = 0;

  switch (scenario.programId) {
    case 'hero_demo':
    case 'func_fill_row': {
      while (!r.wall_is_on_the_right() && guard++ < maxGuard) {
        r.fill_cell(3);
        r.move_right(4);
      }
      r.fill_cell(5);
      break;
    }

    case 'func_go_and_fill': {
      // go_right(3) -> line 3 (move_right), then fill_row() -> lines 7, 8, 9
      for (let i = 0; i < 3; i++) {
        r.move_right(3);
      }
      while (!r.wall_is_on_the_right() && guard++ < maxGuard) {
        r.fill_cell(7);
        r.move_right(8);
      }
      r.fill_cell(9);
      break;
    }

    case 'cond_wall': {
      if (r.wall_is_on_the_right()) {
        r.move_down(2);
      } else {
        r.move_right(4);
      }
      if (!r.cell_is_filled()) {
        r.fill_cell(7);
      }
      break;
    }

    case 'while_wall': {
      while (!r.wall_is_beneath() && guard++ < maxGuard) {
        r.move_down(3);
      }
      for (let i = 0; i < 5; i++) {
        r.fill_cell(7);
        if (!r.wall_is_on_the_right()) {
          r.move_right(8);
        }
      }
      break;
    }

    case 'route_list': {
      const route: Array<'R' | 'D'> = ['R', 'R', 'D', 'D', 'R'];
      for (const cmd of route) {
        if (cmd === 'R') {
          r.move_right(5);
        } else {
          r.move_down(7);
        }
        r.fill_cell(8);
      }
      break;
    }

    case 'stairs_list': {
      for (const n of [3, 2, 4]) {
        for (let k = 0; k < n; k++) {
          r.fill_cell(4);
          r.move_right(5);
        }
        if (!r.wall_is_beneath()) {
          r.move_down(6);
        }
      }
      break;
    }

    case 'task_corner': {
      while (!r.wall_is_on_the_right() && guard++ < maxGuard) {
        r.move_right(2);
      }
      while (!r.wall_is_beneath() && guard++ < maxGuard) {
        r.move_down(4);
      }
      r.fill_cell(4);
      break;
    }

    case 'task_every_second': {
      let i = 0;
      while (!r.wall_is_on_the_right() && guard++ < maxGuard) {
        if (i % 2 === 0) {
          r.fill_cell(4);
        }
        r.move_right(5);
        i += 1;
      }
      if (i % 2 === 0) {
        r.fill_cell(8);
      }
      break;
    }

    case 'task_rect_3x4': {
      const fillLine = (n: number) => {
        for (let k = 0; k < n - 1; k++) {
          r.fill_cell(3);
          r.move_right(4);
        }
        r.fill_cell(5);
        for (let k = 0; k < n - 1; k++) {
          r.move_left(7);
        }
      };

      for (let row = 0; row < 3; row++) {
        fillLine(4);
        if (row < 2) {
          r.move_down(12);
        }
      }
      break;
    }
  }

  return r.steps;
}
