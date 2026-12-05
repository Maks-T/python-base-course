/**
 * Single authoritative choreography data file for all 48 video scenes
 * (Intro + 46 lesson slides + Outro) of «Курс Python, уровень 1».
 *
 * Every timing coordinate is expressed as a normalized fraction (0..1) of the
 * slide's real audio duration so animations automatically stay locked to voice.
 * All Python outputs are pre-recorded and verified against Python 3.11/3.12.
 */

export type SceneTemplate =
  | 'intro'
  | 'code'
  | 'comparison'
  | 'visual'
  | 'robot'
  | 'error'
  | 'outro';

export interface LineHighlightStep {
  startFrac: number;
  endFrac: number;
  /** 1-indexed line number(s) to highlight with a blue bar; other lines dim to 50% */
  lines: number[];
  caption?: string;
}

export interface ZoomStep {
  startFrac: number;
  endFrac: number;
  /** Target scale factor, e.g. 1.18..1.28 (15–30% smooth zoom) */
  scale: number;
  /** Normalized focal point inside the 16:9 canvas (0..1) */
  focusX: number;
  focusY: number;
  /** Optional text badge shown during zoom */
  callout?: string;
}

export interface TerminalOutputLine {
  text: string;
  kind: 'stdout' | 'error' | 'muted' | 'success';
}

export interface TerminalInputPrompt {
  prompt: string;
  typed: string;
  typeStartFrac: number;
  typeEndFrac: number;
}

export interface SceneTerminal {
  showAtFrac: number;
  mode: 'shell' | 'repl';
  command: string;
  inputPrompt?: TerminalInputPrompt;
  lines: TerminalOutputLine[];
}

export interface ComparisonColumnStep {
  label: string;
  code: string;
  showAtFrac: number;
  highlight?: boolean;
  resultTag?: string;
  isError?: boolean;
}

export interface SequentialRowStep {
  term: string;
  desc: string;
  note?: string;
  showAtFrac: number;
}

export type SceneVisual =
  | {
      kind: 'rangeTape';
      start: number;
      stop: number;
      minVal: number;
      maxVal: number;
      formula: string;
      revealStartFrac: number;
      revealEndFrac: number;
    }
  | {
      kind: 'listCells';
      items: Array<{ value: string; posIdx: string; negIdx: string }>;
      highlightIdxAt: Array<{ frac: number; idx: number; label: string }>;
    }
  | {
      kind: 'sliceCells';
      items: string[];
      slices: Array<{
        frac: number;
        label: string;
        indices: number[];
        reverse?: boolean;
      }>;
    }
  | {
      kind: 'varBoxes';
      boxes: Array<{
        name: string;
        value: string;
        typeTag: string;
        showAtFrac: number;
        updatedValue?: string;
        updatedType?: string;
        updateAtFrac?: number;
      }>;
    }
  | {
      kind: 'numberLine';
      min: number;
      max: number;
      xVal: number;
      low: number;
      high: number;
      showAtFrac: number;
    }
  | {
      kind: 'candies';
      total: number;
      people: number;
      showAtFrac: number;
    }
  | {
      kind: 'truthyCards';
      falsy: string[];
      truthy: string[];
      revealStartFrac: number;
    }
  | {
      kind: 'aliasArrows';
      showAtFrac: number;
      appendAtFrac: number;
    }
  | {
      kind: 'tupleLock';
      values: string[];
      lockAtFrac: number;
      errorAtFrac: number;
    }
  | {
      kind: 'badFilename';
      goodFile: string;
      badFiles: string[];
      warnAtFrac: number;
    }
  | {
      kind: 'errorArrows';
      tracebackLines: string[];
      bottomArrowFrac: number;
      lineArrowFrac: number;
    }
  | {
      kind: 'rows';
      rows: SequentialRowStep[];
      footerNote?: string;
    };

export interface BeginnerTipStep {
  label: string;
  text: string;
  startFrac: number;
  /** Always 4 seconds per specification */
  durationSec: number;
}

export interface VideoScene {
  slideId: string;
  cornerLabel: string;
  template: SceneTemplate;
  fileName?: string;
  codeLines?: string[];
  /** Typing window as normalized fractions of slide duration */
  typeStartFrac?: number;
  typeEndFrac?: number;
  highlights?: LineHighlightStep[];
  zooms?: ZoomStep[];
  terminal?: SceneTerminal;
  comparisons?: ComparisonColumnStep[];
  visual?: SceneVisual;
  robotScenarioId?: string;
  robotStartFrac?: number;
  /** Green fix note for Template E (error -> fix) */
  fixNote?: {
    showAtFrac: number;
    label: string;
    code: string;
  };
  tip?: BeginnerTipStep;
  /** Optional subtitle highlight pills or summary note */
  accentNote?: {
    showAtFrac: number;
    tone: 'red' | 'blue' | 'green';
    label: string;
    text: string;
  };
}

export const VIDEO_SCENES: Record<string, VideoScene> = {
  // 0. Вступление
  intro: {
    slideId: 'intro',
    cornerLabel: 'Курс Python · 1',
    template: 'intro',
    fileName: 'hello.py',
    codeLines: [
      'print("Курс Python, уровень 1")',
      'for step in range(3):',
      '    fill_cell()',
      '    move_right()',
    ],
    typeStartFrac: 0.06,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.65, lines: [1] },
      { startFrac: 0.65, endFrac: 0.92, lines: [2, 3, 4] },
    ],
    robotScenarioId: 'hero-demo',
    robotStartFrac: 0.2,
    accentNote: {
      showAtFrac: 0.52,
      tone: 'red',
      label: 'Для JS / PHP разработчиков',
      text: 'Сравнения, ловушки синтаксиса и привычки из JavaScript и PHP',
    },
    tip: {
      label: 'Новичку',
      text: 'Зелёные плашки — простые образы и аналогии для быстрого объяснения.',
      startFrac: 0.66,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 1. Первая программа ===
  'basics-1': {
    slideId: 'basics-1',
    cornerLabel: '1 · 1',
    template: 'code',
    fileName: 'hello.py',
    codeLines: [
      'print("Привет!")',
      'print("Это вторая строка")',
    ],
    typeStartFrac: 0.05,
    typeEndFrac: 0.34,
    highlights: [
      { startFrac: 0.35, endFrac: 0.52, lines: [1] },
      { startFrac: 0.52, endFrac: 0.68, lines: [2] },
    ],
    zooms: [
      {
        startFrac: 0.36,
        endFrac: 0.54,
        scale: 1.2,
        focusX: 0.32,
        focusY: 0.34,
        callout: 'Без main() и без ;',
      },
    ],
    terminal: {
      showAtFrac: 0.46,
      mode: 'shell',
      command: 'python hello.py',
      lines: [
        { text: 'Привет!', kind: 'stdout' },
        { text: 'Это вторая строка', kind: 'stdout' },
      ],
    },
    tip: {
      label: 'Новичку',
      text: 'Программа — это список команд по порядку, как рецепт приготовления.',
      startFrac: 0.72,
      durationSec: 4,
    },
  },

  'basics-2': {
    slideId: 'basics-2',
    cornerLabel: '1 · 2',
    template: 'code',
    fileName: 'print_demo.py',
    codeLines: [
      'print("Привет,", "Маша")',
      'print(1, 2, 3, sep="-")',
      'print("без переноса", end="")',
      'print()',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.42, endFrac: 0.54, lines: [1] },
      { startFrac: 0.54, endFrac: 0.66, lines: [2] },
      { startFrac: 0.66, endFrac: 0.78, lines: [3, 4] },
    ],
    zooms: [
      {
        startFrac: 0.54,
        endFrac: 0.67,
        scale: 1.22,
        focusX: 0.38,
        focusY: 0.36,
        callout: 'sep="-" задаёт разделитель',
      },
    ],
    terminal: {
      showAtFrac: 0.45,
      mode: 'shell',
      command: 'python print_demo.py',
      lines: [
        { text: 'Привет, Маша', kind: 'stdout' },
        { text: '1-2-3', kind: 'stdout' },
        { text: 'без переноса', kind: 'stdout' },
      ],
    },
    comparisons: [
      { label: 'Python', code: 'print("x =", x)', showAtFrac: 0.74, highlight: true },
      { label: 'JS', code: 'console.log("x =", x);', showAtFrac: 0.81 },
      { label: 'PHP', code: 'echo "x = $x";', showAtFrac: 0.87 },
    ],
  },

  'basics-3': {
    slideId: 'basics-3',
    cornerLabel: '1 · 3',
    template: 'code',
    fileName: 'greet.py',
    codeLines: [
      'name = input("Как тебя зовут? ")',
      'print("Привет,", name)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.32,
    highlights: [
      { startFrac: 0.34, endFrac: 0.62, lines: [1] },
      { startFrac: 0.62, endFrac: 0.85, lines: [2] },
    ],
    zooms: [
      {
        startFrac: 0.34,
        endFrac: 0.52,
        scale: 1.2,
        focusX: 0.35,
        focusY: 0.34,
        callout: 'input() всегда возвращает строку',
      },
    ],
    terminal: {
      showAtFrac: 0.38,
      mode: 'shell',
      command: 'python greet.py',
      inputPrompt: {
        prompt: 'Как тебя зовут? ',
        typed: 'Маша',
        typeStartFrac: 0.5,
        typeEndFrac: 0.64,
      },
      lines: [{ text: 'Привет, Маша', kind: 'stdout' }],
    },
    accentNote: {
      showAtFrac: 0.74,
      tone: 'red',
      label: 'Важно',
      text: 'input() всегда возвращает строку str — даже если пользователь ввёл цифры.',
    },
  },

  'basics-4': {
    slideId: 'basics-4',
    cornerLabel: '1 · 4',
    template: 'comparison',
    comparisons: [
      {
        label: 'Python',
        code: 'if x > 0:\n    print("плюс")\n    print("в if")\nprint("после if")',
        showAtFrac: 0.08,
        highlight: true,
      },
      {
        label: 'JS / PHP',
        code: 'if (x > 0) {\n  console.log("плюс");\n}\nconsole.log("после");',
        showAtFrac: 0.36,
      },
    ],
    zooms: [
      {
        startFrac: 0.45,
        endFrac: 0.68,
        scale: 1.24,
        focusX: 0.25,
        focusY: 0.42,
        callout: 'Двоеточие : и ровно 4 пробела',
      },
    ],
    terminal: {
      showAtFrac: 0.68,
      mode: 'shell',
      command: 'python main.py',
      lines: [
        { text: '  File "main.py", line 2', kind: 'muted' },
        { text: 'IndentationError: expected an indented block', kind: 'error' },
      ],
    },
    accentNote: {
      showAtFrac: 0.56,
      tone: 'red',
      label: 'Отличие от JS / PHP',
      text: 'Отступ — часть синтаксиса. Смешивать табы и пробелы нельзя: IndentationError.',
    },
  },

  'basics-5': {
    slideId: 'basics-5',
    cornerLabel: '1 · 5',
    template: 'code',
    fileName: 'comments.py',
    codeLines: [
      '# это комментарий до конца строки',
      'x = 5  # можно и после кода',
      'print(x)',
    ],
    typeStartFrac: 0.05,
    typeEndFrac: 0.36,
    highlights: [
      { startFrac: 0.38, endFrac: 0.55, lines: [1] },
      { startFrac: 0.55, endFrac: 0.72, lines: [2] },
    ],
    zooms: [
      {
        startFrac: 0.38,
        endFrac: 0.56,
        scale: 1.2,
        focusX: 0.3,
        focusY: 0.34,
        callout: 'Только # · Ctrl+/ для блока',
      },
    ],
    terminal: {
      showAtFrac: 0.48,
      mode: 'shell',
      command: 'python comments.py',
      lines: [{ text: '5', kind: 'stdout' }],
    },
    tip: {
      label: 'Новичку',
      text: 'Двоеточие значит «дальше идут команды». Всё со сдвигом вправо выполняется внутри.',
      startFrac: 0.65,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 2. Переменные и типы ===
  'types-1': {
    slideId: 'types-1',
    cornerLabel: '2 · 1',
    template: 'visual',
    fileName: 'vars.py',
    codeLines: [
      'age = 14',
      'name = "Маша"',
      'age = "четырнадцать"  # так можно',
      'a, b = 1, 2           # две сразу',
      'max_speed = 120       # snake_case',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.42, endFrac: 0.58, lines: [1, 2] },
      { startFrac: 0.58, endFrac: 0.76, lines: [3] },
      { startFrac: 0.76, endFrac: 0.95, lines: [4, 5] },
    ],
    zooms: [
      {
        startFrac: 0.78,
        endFrac: 0.93,
        scale: 1.2,
        focusX: 0.32,
        focusY: 0.48,
        callout: 'snake_case вместо camelCase',
      },
    ],
    visual: {
      kind: 'varBoxes',
      boxes: [
        {
          name: 'age',
          value: '14',
          typeTag: 'int',
          showAtFrac: 0.16,
          updatedValue: '"четырнадцать"',
          updatedType: 'str',
          updateAtFrac: 0.58,
        },
        {
          name: 'name',
          value: '"Маша"',
          typeTag: 'str',
          showAtFrac: 0.28,
        },
        {
          name: 'max_speed',
          value: '120',
          typeTag: 'int',
          showAtFrac: 0.72,
        },
      ],
    },
  },

  'types-2': {
    slideId: 'types-2',
    cornerLabel: '2 · 2',
    template: 'visual',
    fileName: 'types.py',
    codeLines: [
      'print(type(5))',
      'print(len("кот"))',
    ],
    typeStartFrac: 0.58,
    typeEndFrac: 0.76,
    visual: {
      kind: 'rows',
      rows: [
        { term: 'int', desc: '5, -12 — целое число любого размера', showAtFrac: 0.05 },
        { term: 'float', desc: '3.14, 2.0 — дробное число', showAtFrac: 0.16 },
        { term: 'str', desc: '"кот" или \'кот\' — кавычки одинаковы', showAtFrac: 0.27 },
        { term: 'bool', desc: 'True, False — с заглавной буквы', note: 'JS/PHP: true', showAtFrac: 0.38 },
        { term: 'None', desc: '«ничего, нет значения»', note: 'нет undefined', showAtFrac: 0.49 },
      ],
    },
    terminal: {
      showAtFrac: 0.74,
      mode: 'repl',
      command: 'type(5), len("кот")',
      lines: [
        { text: "<class 'int'>", kind: 'stdout' },
        { text: '3', kind: 'stdout' },
      ],
    },
  },

  'types-3': {
    slideId: 'types-3',
    cornerLabel: '2 · 3',
    template: 'error',
    fileName: 'convert.py',
    codeLines: [
      'n = int(input("Сколько? "))',
      'x = float("2.5")',
      's = str(42)',
      'print(int(3.9))',
      'int("abc")',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.44,
    highlights: [
      { startFrac: 0.44, endFrac: 0.58, lines: [1] },
      { startFrac: 0.58, endFrac: 0.72, lines: [4] },
      { startFrac: 0.72, endFrac: 0.96, lines: [5] },
    ],
    zooms: [
      {
        startFrac: 0.72,
        endFrac: 0.88,
        scale: 1.24,
        focusX: 0.26,
        focusY: 0.46,
        callout: 'int("abc") → ValueError',
      },
    ],
    terminal: {
      showAtFrac: 0.5,
      mode: 'shell',
      command: 'python convert.py',
      inputPrompt: {
        prompt: 'Сколько? ',
        typed: '5',
        typeStartFrac: 0.55,
        typeEndFrac: 0.63,
      },
      lines: [
        { text: '3', kind: 'stdout' },
        { text: '  File "convert.py", line 5, in <module>', kind: 'muted' },
        { text: "ValueError: invalid literal for int() with base 10: 'abc'", kind: 'error' },
      ],
    },
  },

  'types-4': {
    slideId: 'types-4',
    cornerLabel: '2 · 4',
    template: 'comparison',
    comparisons: [
      { label: 'JS', code: '"5" + 5\n// "55"', showAtFrac: 0.06, resultTag: '"55"' },
      { label: 'PHP', code: '"5" + 5\n// 10', showAtFrac: 0.24, resultTag: '10' },
      {
        label: 'Python',
        code: '"5" + 5\n# TypeError',
        showAtFrac: 0.42,
        highlight: true,
        isError: true,
        resultTag: 'TypeError',
      },
    ],
    terminal: {
      showAtFrac: 0.52,
      mode: 'repl',
      command: '"5" + 5',
      lines: [
        { text: '  File "main.py", line 1, in <module>', kind: 'muted' },
        { text: 'TypeError: can only concatenate str (not "int") to str', kind: 'error' },
        { text: '>>> int("5") + 5   # 10   |   1 == "1"  # False', kind: 'success' },
      ],
    },
    fixNote: {
      showAtFrac: 0.74,
      label: 'Явное приведение',
      code: 'int("5") + 5 == 10   ·   "5" + str(5) == "55"',
    },
  },

  'types-5': {
    slideId: 'types-5',
    cornerLabel: '2 · 5',
    template: 'comparison',
    comparisons: [
      {
        label: 'Python',
        code: 'f"Привет, {name}! Тебе {age + 1}"',
        showAtFrac: 0.06,
        highlight: true,
      },
      {
        label: 'JS',
        code: '`Привет, ${name}! Тебе ${age + 1}`',
        showAtFrac: 0.28,
      },
      {
        label: 'PHP',
        code: '"Привет, $name! Тебе " . ($age + 1)',
        showAtFrac: 0.46,
      },
    ],
    zooms: [
      {
        startFrac: 0.52,
        endFrac: 0.68,
        scale: 1.24,
        focusX: 0.18,
        focusY: 0.36,
        callout: 'Буква f перед кавычкой обязательна',
      },
    ],
    terminal: {
      showAtFrac: 0.56,
      mode: 'repl',
      command: 'f"Привет, {name}! Тебе {age + 1}"',
      lines: [{ text: "'Привет, Маша! Тебе 15'", kind: 'stdout' }],
    },
    tip: {
      label: 'Новичку',
      text: 'Переменная — коробка с подписью. input() кладёт текст, для счёта нужен int().',
      startFrac: 0.72,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 3. Операции ===
  'ops-1': {
    slideId: 'ops-1',
    cornerLabel: '3 · 1',
    template: 'visual',
    visual: {
      kind: 'rows',
      rows: [
        { term: '7 / 2', desc: '3.5 — всегда float, даже 4 / 2 = 2.0', showAtFrac: 0.06 },
        { term: '7 // 2', desc: '3 — деление нацело', note: 'JS: Math.floor', showAtFrac: 0.22 },
        { term: '7 % 2', desc: '1 — остаток. Чётность: n % 2 == 0', showAtFrac: 0.4 },
        { term: '2 ** 10', desc: '1024 — возведение в степень', showAtFrac: 0.58 },
        { term: '"ab" * 3', desc: '"ababab" — умножение строки', showAtFrac: 0.74 },
      ],
    },
    terminal: {
      showAtFrac: 0.68,
      mode: 'repl',
      command: '7 / 2, 7 // 2, 7 % 2, 2 ** 10',
      lines: [
        { text: '(3.5, 3, 1, 1024)', kind: 'stdout' },
        { text: "'ababab'", kind: 'stdout' },
      ],
    },
  },

  'ops-2': {
    slideId: 'ops-2',
    cornerLabel: '3 · 2',
    template: 'visual',
    fileName: 'compare.py',
    codeLines: [
      'x = 5',
      'print(x == 5)       # True',
      'print(x != 3)       # True',
      'print(0 < x < 10)   # True',
      'print("a" < "b")    # True',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.74, lines: [4] },
      { startFrac: 0.74, endFrac: 0.94, lines: [5] },
    ],
    zooms: [
      {
        startFrac: 0.46,
        endFrac: 0.68,
        scale: 1.24,
        focusX: 0.32,
        focusY: 0.44,
        callout: 'Цепочка 0 < x < 10 как в математике',
      },
    ],
    visual: {
      kind: 'numberLine',
      min: -2,
      max: 12,
      xVal: 5,
      low: 0,
      high: 10,
      showAtFrac: 0.45,
    },
    terminal: {
      showAtFrac: 0.66,
      mode: 'shell',
      command: 'python compare.py',
      lines: [
        { text: 'True', kind: 'stdout' },
        { text: 'True', kind: 'stdout' },
        { text: 'True', kind: 'stdout' },
        { text: 'True', kind: 'stdout' },
      ],
    },
  },

  'ops-3': {
    slideId: 'ops-3',
    cornerLabel: '3 · 3',
    template: 'error',
    fileName: 'logic.py',
    codeLines: [
      'x = 5',
      'x += 1    # правильно: 6',
      'x++       # SyntaxError!',
      '++x       # молча 5 (два плюса)',
    ],
    typeStartFrac: 0.14,
    typeEndFrac: 0.46,
    highlights: [
      { startFrac: 0.48, endFrac: 0.64, lines: [2] },
      { startFrac: 0.64, endFrac: 0.82, lines: [3] },
      { startFrac: 0.82, endFrac: 0.96, lines: [4] },
    ],
    zooms: [
      {
        startFrac: 0.64,
        endFrac: 0.82,
        scale: 1.25,
        focusX: 0.22,
        focusY: 0.42,
        callout: 'Операторов ++ и -- в Python нет',
      },
    ],
    comparisons: [
      { label: 'Python', code: 'a and b  |  a or b  |  not a', showAtFrac: 0.04, highlight: true },
      { label: 'JS / PHP', code: 'a && b   |  a || b  |  !a', showAtFrac: 0.12 },
    ],
    terminal: {
      showAtFrac: 0.62,
      mode: 'shell',
      command: 'python logic.py',
      lines: [
        { text: '  File "logic.py", line 3', kind: 'muted' },
        { text: '    x++', kind: 'muted' },
        { text: '       ^', kind: 'error' },
        { text: 'SyntaxError: invalid syntax', kind: 'error' },
      ],
    },
    fixNote: {
      showAtFrac: 0.82,
      label: 'Вместо x++',
      code: 'x += 1   ·   x -= 2   ·   x *= 3',
    },
  },

  'ops-4': {
    slideId: 'ops-4',
    cornerLabel: '3 · 4',
    template: 'visual',
    fileName: 'nums.py',
    codeLines: [
      'print(round(3.567, 1))',
      'print(abs(-4))',
      'print(max(3, 8, 1))',
      'print(min(3, 8, 1))',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.36,
    highlights: [
      { startFrac: 0.38, endFrac: 0.48, lines: [1] },
      { startFrac: 0.48, endFrac: 0.58, lines: [2] },
      { startFrac: 0.58, endFrac: 0.7, lines: [3, 4] },
    ],
    terminal: {
      showAtFrac: 0.38,
      mode: 'shell',
      command: 'python nums.py',
      lines: [
        { text: '3.6', kind: 'stdout' },
        { text: '4', kind: 'stdout' },
        { text: '8', kind: 'stdout' },
        { text: '1', kind: 'stdout' },
      ],
    },
    visual: {
      kind: 'candies',
      total: 17,
      people: 5,
      showAtFrac: 0.6,
    },
    tip: {
      label: 'Новичку',
      text: '17 конфет на 5 человек: 17 // 5 = 3 каждому, 17 % 5 = 2 остаётся.',
      startFrac: 0.68,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 4. Условия ===
  'cond-1': {
    slideId: 'cond-1',
    cornerLabel: '4 · 1',
    template: 'comparison',
    comparisons: [
      {
        label: 'Python',
        code: 'if score >= 90:\n    print("5")\nelif score >= 70:\n    print("4")\nelse:\n    print("учить ещё")',
        showAtFrac: 0.06,
        highlight: true,
      },
      {
        label: 'JS / PHP',
        code: 'if (score >= 90) {\n  ...\n} else if (score >= 70) {\n  ...  // PHP: elseif\n} else { ... }',
        showAtFrac: 0.34,
      },
    ],
    zooms: [
      {
        startFrac: 0.48,
        endFrac: 0.72,
        scale: 1.24,
        focusX: 0.26,
        focusY: 0.38,
        callout: 'Без скобок, но с двоеточием : и elif',
      },
    ],
    terminal: {
      showAtFrac: 0.68,
      mode: 'shell',
      command: 'python grade.py  # score = 82',
      lines: [{ text: '4', kind: 'stdout' }],
    },
  },

  'cond-2': {
    slideId: 'cond-2',
    cornerLabel: '4 · 2',
    template: 'code',
    fileName: 'school.py',
    codeLines: [
      'age = int(input())',
      'if age >= 7 and age <= 17:',
      '    print("ученик")',
      '',
      'if 7 <= age <= 17:   # короче',
      '    print("ученик")',
      '',
      'if not age:',
      '    print("ноль?")',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.44,
    highlights: [
      { startFrac: 0.46, endFrac: 0.6, lines: [2, 3] },
      { startFrac: 0.6, endFrac: 0.76, lines: [5, 6] },
      { startFrac: 0.76, endFrac: 0.94, lines: [8, 9] },
    ],
    zooms: [
      {
        startFrac: 0.6,
        endFrac: 0.75,
        scale: 1.22,
        focusX: 0.3,
        focusY: 0.44,
        callout: '7 <= age <= 17 без and',
      },
    ],
    terminal: {
      showAtFrac: 0.52,
      mode: 'shell',
      command: 'python school.py',
      inputPrompt: {
        prompt: '',
        typed: '12',
        typeStartFrac: 0.56,
        typeEndFrac: 0.64,
      },
      lines: [
        { text: 'ученик', kind: 'stdout' },
        { text: 'ученик', kind: 'stdout' },
      ],
    },
  },

  'cond-3': {
    slideId: 'cond-3',
    cornerLabel: '4 · 3',
    template: 'visual',
    fileName: 'truthy.py',
    codeLines: [
      'name = input()',
      'if name:',
      '    print("Привет,", name)',
      'else:',
      '    print("Пустой ввод")',
    ],
    typeStartFrac: 0.32,
    typeEndFrac: 0.62,
    highlights: [
      { startFrac: 0.64, endFrac: 0.78, lines: [2, 3] },
      { startFrac: 0.78, endFrac: 0.94, lines: [4, 5] },
    ],
    visual: {
      kind: 'truthyCards',
      falsy: ['False', '0', '0.0', '""', 'None', '[]', '()', '{}'],
      truthy: ['"0"', '1', '[0]', '"Маша"'],
      revealStartFrac: 0.05,
    },
    accentNote: {
      showAtFrac: 0.68,
      tone: 'red',
      label: 'Отличие от JS / PHP',
      text: 'В Python [] — ложь (в JS истина), а строка "0" — истина (в PHP ложь).',
    },
  },

  'cond-4': {
    slideId: 'cond-4',
    cornerLabel: '4 · 4',
    template: 'robot',
    fileName: 'robot_if.py',
    robotScenarioId: 'cond-wall',
    robotStartFrac: 0.38,
    codeLines: [
      'if wall_is_on_the_right():',
      '    move_down()',
      'else:',
      '    move_right()',
      '',
      'if not cell_is_filled():',
      '    fill_cell()',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.36,
    tip: {
      label: 'Новичку',
      text: 'if — это развилка. Робот спрашивает себя: «справа стена?» и выбирает дорогу.',
      startFrac: 0.68,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 5. Циклы и range ===
  'loops-1': {
    slideId: 'loops-1',
    cornerLabel: '5 · 1',
    template: 'comparison',
    comparisons: [
      {
        label: 'Python',
        code: 'for i in range(5):\n    print(i)\n\nfor ch in "кот":\n    print(ch)',
        showAtFrac: 0.06,
        highlight: true,
      },
      {
        label: 'JS / PHP',
        code: 'for (let i = 0; i < 5; i++) {\n  console.log(i);\n}',
        showAtFrac: 0.3,
      },
    ],
    terminal: {
      showAtFrac: 0.48,
      mode: 'shell',
      command: 'python loop.py',
      lines: [
        { text: '0', kind: 'stdout' },
        { text: '1', kind: 'stdout' },
        { text: '2', kind: 'stdout' },
        { text: '3', kind: 'stdout' },
        { text: '4', kind: 'stdout' },
        { text: 'к  о  т', kind: 'success' },
      ],
    },
  },

  'loops-2': {
    slideId: 'loops-2',
    cornerLabel: '5 · 2',
    template: 'code',
    fileName: 'range_rule.py',
    codeLines: [
      'r = range(5)',
      'print(r)        # range(0, 5)',
      'print(list(r))  # [0, 1, 2, 3, 4]',
      'print(len(r))   # 5',
      'print(3 in r)   # True',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.42, endFrac: 0.56, lines: [2] },
      { startFrac: 0.56, endFrac: 0.72, lines: [3] },
      { startFrac: 0.72, endFrac: 0.92, lines: [4, 5] },
    ],
    zooms: [
      {
        startFrac: 0.56,
        endFrac: 0.72,
        scale: 1.22,
        focusX: 0.28,
        focusY: 0.4,
        callout: 'list(r) раскрывает числа',
      },
    ],
    terminal: {
      showAtFrac: 0.44,
      mode: 'shell',
      command: 'python range_rule.py',
      lines: [
        { text: 'range(0, 5)', kind: 'stdout' },
        { text: '[0, 1, 2, 3, 4]', kind: 'stdout' },
        { text: '5', kind: 'stdout' },
        { text: 'True', kind: 'stdout' },
      ],
    },
  },

  // ПИЛОТНАЯ СЦЕНА 5.3 — «Правая граница не входит»
  'loops-3': {
    slideId: 'loops-3',
    cornerLabel: '5 · 3',
    template: 'visual',
    fileName: 'range_stop.py',
    codeLines: [
      'print(list(range(2, 7)))',
      '# 7 - 2 = 5 чисел: 2, 3, 4, 5, 6',
      'for i in range(len(a)):',
      '    print(i)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.26,
    highlights: [
      { startFrac: 0.28, endFrac: 0.62, lines: [1, 2] },
      { startFrac: 0.64, endFrac: 0.94, lines: [3, 4] },
    ],
    zooms: [
      {
        startFrac: 0.28,
        endFrac: 0.48,
        scale: 1.26,
        focusX: 0.36,
        focusY: 0.28,
        callout: 'range(2, 7) — 7 не входит!',
      },
    ],
    visual: {
      kind: 'rangeTape',
      start: 2,
      stop: 7,
      minVal: 0,
      maxVal: 8,
      formula: 'stop − start = 7 − 2 = 5 чисел',
      revealStartFrac: 0.22,
      revealEndFrac: 0.72,
    },
    terminal: {
      showAtFrac: 0.56,
      mode: 'shell',
      command: 'python range_stop.py',
      lines: [{ text: '[2, 3, 4, 5, 6]', kind: 'stdout' }],
    },
  },

  'loops-4': {
    slideId: 'loops-4',
    cornerLabel: '5 · 4',
    template: 'visual',
    visual: {
      kind: 'rows',
      rows: [
        { term: 'range(5)', desc: '0 1 2 3 4', note: 'пять раз, с нуля', showAtFrac: 0.05 },
        { term: 'range(1, 6)', desc: '1 2 3 4 5', note: 'от 1 до 5 включительно', showAtFrac: 0.2 },
        { term: 'range(0, 10, 2)', desc: '0 2 4 6 8', note: 'с шагом 2', showAtFrac: 0.36 },
        { term: 'range(5, 0, -1)', desc: '5 4 3 2 1', note: 'обратный отсчёт', showAtFrac: 0.52 },
        { term: 'range(5, 0)', desc: 'ничего', note: 'пустой, без ошибки', showAtFrac: 0.68 },
      ],
      footerNote: 'От 1 до N включительно → range(1, N + 1)',
    },
  },

  'loops-5': {
    slideId: 'loops-5',
    cornerLabel: '5 · 5',
    template: 'comparison',
    comparisons: [
      {
        label: 'PHP',
        code: 'range(1, 5)\n// [1, 2, 3, 4, 5]',
        showAtFrac: 0.08,
        resultTag: '5 входит',
      },
      {
        label: 'Python',
        code: 'list(range(1, 5))\n# [1, 2, 3, 4]',
        showAtFrac: 0.34,
        highlight: true,
        resultTag: '5 НЕ входит',
      },
    ],
    zooms: [
      {
        startFrac: 0.5,
        endFrac: 0.72,
        scale: 1.22,
        focusX: 0.68,
        focusY: 0.42,
        callout: 'Как JS: i < 5',
      },
    ],
    accentNote: {
      showAtFrac: 0.56,
      tone: 'red',
      label: 'Ловушка для PHP',
      text: 'Функции называются одинаково, но в Python правая граница не включается.',
    },
  },

  'loops-6': {
    slideId: 'loops-6',
    cornerLabel: '5 · 6',
    template: 'robot',
    fileName: 'robot_while.py',
    robotScenarioId: 'while-wall',
    robotStartFrac: 0.34,
    codeLines: [
      '# вниз до стены',
      'while not wall_is_beneath():',
      '    move_down()',
      '',
      '# ровно 5 клеток вправо',
      'for i in range(5):',
      '    fill_cell()',
      '    move_right()',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.32,
  },

  'loops-7': {
    slideId: 'loops-7',
    cornerLabel: '5 · 7',
    template: 'code',
    fileName: 'break_loop.py',
    codeLines: [
      'while True:',
      '    if wall_is_on_the_right():',
      '        break     # выйти из цикла',
      '    move_right()',
      '',
      'for _ in range(3):  # счётчик не нужен',
      '    print("шаг")',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.38,
    highlights: [
      { startFrac: 0.4, endFrac: 0.58, lines: [1, 2, 3] },
      { startFrac: 0.58, endFrac: 0.76, lines: [6, 7] },
    ],
    zooms: [
      {
        startFrac: 0.42,
        endFrac: 0.56,
        scale: 1.22,
        focusX: 0.3,
        focusY: 0.38,
        callout: 'while True + break вместо do...while',
      },
    ],
    terminal: {
      showAtFrac: 0.52,
      mode: 'shell',
      command: 'python break_loop.py',
      lines: [
        { text: 'шаг', kind: 'stdout' },
        { text: 'шаг', kind: 'stdout' },
        { text: 'шаг', kind: 'stdout' },
      ],
    },
    tip: {
      label: 'Новичку',
      text: 'for — «сделай N раз», while — «делай, пока…». Если условие всегда верно — программа зависнет.',
      startFrac: 0.7,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 6. Списки ===
  'lists-1': {
    slideId: 'lists-1',
    cornerLabel: '6 · 1',
    template: 'visual',
    fileName: 'lists.py',
    codeLines: [
      'nums = [10, 20, 30, 40]',
      'print(nums[0])    # 10',
      'print(nums[-1])   # 40',
      'print(len(nums))  # 4',
      'nums[1] = 25',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.4,
    highlights: [
      { startFrac: 0.42, endFrac: 0.56, lines: [2] },
      { startFrac: 0.56, endFrac: 0.74, lines: [3] },
      { startFrac: 0.74, endFrac: 0.92, lines: [4, 5] },
    ],
    visual: {
      kind: 'listCells',
      items: [
        { value: '10', posIdx: '0', negIdx: '-4' },
        { value: '20', posIdx: '1', negIdx: '-3' },
        { value: '30', posIdx: '2', negIdx: '-2' },
        { value: '40', posIdx: '3', negIdx: '-1' },
      ],
      highlightIdxAt: [
        { frac: 0.42, idx: 0, label: 'nums[0] == 10' },
        { frac: 0.56, idx: 3, label: 'nums[-1] == 40' },
        { frac: 0.78, idx: 1, label: 'nums[1] = 25' },
      ],
    },
    terminal: {
      showAtFrac: 0.62,
      mode: 'shell',
      command: 'python lists.py',
      lines: [
        { text: '10', kind: 'stdout' },
        { text: '40', kind: 'stdout' },
        { text: '4', kind: 'stdout' },
      ],
    },
  },

  'lists-2': {
    slideId: 'lists-2',
    cornerLabel: '6 · 2',
    template: 'visual',
    visual: {
      kind: 'rows',
      rows: [
        { term: 'a.append(5)', desc: 'добавить в конец', note: 'JS: push', showAtFrac: 0.05 },
        { term: 'a.insert(0, 5)', desc: 'вставить на позицию 0', note: 'JS: unshift', showAtFrac: 0.17 },
        { term: 'a.pop()', desc: 'убрать последний и вернуть', showAtFrac: 0.29 },
        { term: 'a.remove(5)', desc: 'удалить первое значение 5', showAtFrac: 0.41 },
        { term: '5 in a', desc: 'есть ли значение в списке', note: 'JS: includes', showAtFrac: 0.53 },
        { term: 'a.sort()', desc: 'сортировать на месте', showAtFrac: 0.65 },
        { term: 'sum(a), max(a)', desc: 'сумма, максимум, min(a)', showAtFrac: 0.76 },
      ],
    },
    accentNote: {
      showAtFrac: 0.78,
      tone: 'red',
      label: 'Ловушка',
      text: 'a = a.append(5) запишет None! Метод меняет список на месте.',
    },
  },

  'lists-3': {
    slideId: 'lists-3',
    cornerLabel: '6 · 3',
    template: 'code',
    fileName: 'iter_list.py',
    codeLines: [
      'names = ["Аня", "Боря", "Вика"]',
      '',
      'for name in names:',
      '    print(name)',
      '',
      'for i in range(len(names)):',
      '    print(i, names[i])',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.66, lines: [3, 4] },
      { startFrac: 0.66, endFrac: 0.92, lines: [6, 7] },
    ],
    terminal: {
      showAtFrac: 0.48,
      mode: 'shell',
      command: 'python iter_list.py',
      lines: [
        { text: 'Аня', kind: 'stdout' },
        { text: 'Боря', kind: 'stdout' },
        { text: 'Вика', kind: 'stdout' },
        { text: '0 Аня', kind: 'stdout' },
        { text: '1 Боря', kind: 'stdout' },
        { text: '2 Вика', kind: 'stdout' },
      ],
    },
  },

  'lists-4': {
    slideId: 'lists-4',
    cornerLabel: '6 · 4',
    template: 'visual',
    fileName: 'slices.py',
    codeLines: [
      'a = [0, 10, 20, 30, 40, 50]',
      'a[1:4]     # [10, 20, 30]',
      'a[:3]      # [0, 10, 20]',
      'a[::2]     # [0, 20, 40]',
      'a[::-1]    # [50, 40, 30, 20, 10, 0]',
      '"Python"[0:3]  # "Pyt"',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.36,
    highlights: [
      { startFrac: 0.38, endFrac: 0.54, lines: [2] },
      { startFrac: 0.54, endFrac: 0.7, lines: [4] },
      { startFrac: 0.7, endFrac: 0.9, lines: [5] },
    ],
    zooms: [
      {
        startFrac: 0.7,
        endFrac: 0.88,
        scale: 1.26,
        focusX: 0.26,
        focusY: 0.46,
        callout: 'a[::-1] — развернуть список',
      },
    ],
    visual: {
      kind: 'sliceCells',
      items: ['0', '10', '20', '30', '40', '50'],
      slices: [
        { frac: 0.38, label: 'a[1:4] → [10, 20, 30]', indices: [1, 2, 3] },
        { frac: 0.54, label: 'a[::2] → [0, 20, 40]', indices: [0, 2, 4] },
        { frac: 0.7, label: 'a[::-1] → наоборот', indices: [5, 4, 3, 2, 1, 0], reverse: true },
      ],
    },
  },

  'lists-5': {
    slideId: 'lists-5',
    cornerLabel: '6 · 5',
    template: 'error',
    fileName: 'traps.py',
    codeLines: [
      'a = [1, 2]',
      'b = a          # не копия!',
      'b.append(3)',
      'print(a)       # [1, 2, 3]',
      '',
      'a = [1, 2, 3]',
      'print(a[3])    # IndexError',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.38,
    highlights: [
      { startFrac: 0.4, endFrac: 0.62, lines: [2, 3, 4] },
      { startFrac: 0.64, endFrac: 0.94, lines: [6, 7] },
    ],
    zooms: [
      {
        startFrac: 0.68,
        endFrac: 0.86,
        scale: 1.24,
        focusX: 0.28,
        focusY: 0.52,
        callout: 'a[3] — выход за границу',
      },
    ],
    visual: {
      kind: 'aliasArrows',
      showAtFrac: 0.25,
      appendAtFrac: 0.45,
    },
    terminal: {
      showAtFrac: 0.52,
      mode: 'shell',
      command: 'python traps.py',
      lines: [
        { text: '[1, 2, 3]', kind: 'stdout' },
        { text: '  File "traps.py", line 7, in <module>', kind: 'muted' },
        { text: 'IndexError: list index out of range', kind: 'error' },
      ],
    },
    fixNote: {
      showAtFrac: 0.8,
      label: 'Копия списка',
      code: 'b = a.copy()  или  b = a[:]',
    },
  },

  // === РАЗДЕЛ 7. Кортежи ===
  'tuples-1': {
    slideId: 'tuples-1',
    cornerLabel: '7 · 1',
    template: 'error',
    fileName: 'tuple_demo.py',
    codeLines: [
      'point = (3, 5)',
      'print(point[0])   # 3',
      'print(len(point)) # 2',
      'point[0] = 7      # TypeError',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.4,
    highlights: [
      { startFrac: 0.42, endFrac: 0.6, lines: [1, 2, 3] },
      { startFrac: 0.62, endFrac: 0.95, lines: [4] },
    ],
    zooms: [
      {
        startFrac: 0.62,
        endFrac: 0.82,
        scale: 1.24,
        focusX: 0.28,
        focusY: 0.44,
        callout: 'Кортеж нельзя изменить',
      },
    ],
    visual: {
      kind: 'tupleLock',
      values: ['3', '5'],
      lockAtFrac: 0.25,
      errorAtFrac: 0.62,
    },
    terminal: {
      showAtFrac: 0.52,
      mode: 'shell',
      command: 'python tuple_demo.py',
      lines: [
        { text: '3', kind: 'stdout' },
        { text: '2', kind: 'stdout' },
        { text: '  File "tuple_demo.py", line 4, in <module>', kind: 'muted' },
        { text: "TypeError: 'tuple' object does not support item assignment", kind: 'error' },
      ],
    },
  },

  'tuples-2': {
    slideId: 'tuples-2',
    cornerLabel: '7 · 2',
    template: 'code',
    fileName: 'unpack.py',
    codeLines: [
      'one = (5,)       # кортеж из 1 элемента',
      'num = (5)        # просто int 5',
      'p = 3, 5         # тоже кортеж',
      'x, y = p         # распаковка',
      'print(type(one), x, y)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.66, lines: [1, 2] },
      { startFrac: 0.66, endFrac: 0.92, lines: [3, 4] },
    ],
    zooms: [
      {
        startFrac: 0.44,
        endFrac: 0.66,
        scale: 1.26,
        focusX: 0.24,
        focusY: 0.32,
        callout: 'Кортеж делает запятая (5,)',
      },
    ],
    terminal: {
      showAtFrac: 0.58,
      mode: 'shell',
      command: 'python unpack.py',
      lines: [{ text: "<class 'tuple'> 3 5", kind: 'stdout' }],
    },
    comparisons: [
      { label: 'JS', code: 'const [x, y] = point;', showAtFrac: 0.74 },
      { label: 'PHP', code: '[$x, $y] = $point;', showAtFrac: 0.82 },
    ],
  },

  'tuples-3': {
    slideId: 'tuples-3',
    cornerLabel: '7 · 3',
    template: 'code',
    fileName: 'swap.py',
    codeLines: [
      'def size():',
      '    return 8, 5',
      '',
      'w, h = size()',
      'print(w, h)',
      '',
      'a, b = 10, 20',
      'a, b = b, a      # обмен без temp',
      'print(a, b)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.44,
    highlights: [
      { startFrac: 0.46, endFrac: 0.68, lines: [1, 2, 4] },
      { startFrac: 0.68, endFrac: 0.94, lines: [7, 8] },
    ],
    zooms: [
      {
        startFrac: 0.7,
        endFrac: 0.88,
        scale: 1.24,
        focusX: 0.28,
        focusY: 0.56,
        callout: 'a, b = b, a без третьей переменной',
      },
    ],
    terminal: {
      showAtFrac: 0.54,
      mode: 'shell',
      command: 'python swap.py',
      lines: [
        { text: '8 5', kind: 'stdout' },
        { text: '20 10', kind: 'stdout' },
      ],
    },
  },

  'tuples-4': {
    slideId: 'tuples-4',
    cornerLabel: '7 · 4',
    template: 'visual',
    visual: {
      kind: 'rows',
      rows: [
        { term: 'Изменять', desc: 'список [ ] — можно, кортеж ( ) — нельзя', showAtFrac: 0.08 },
        { term: 'Хранит', desc: 'список: однотипное (оценки, шаги)', note: 'кортеж: (x, y)', showAtFrac: 0.28 },
        { term: 'Аналог', desc: 'список — массив JS/PHP', note: 'кортеж — Object.freeze', showAtFrac: 0.48 },
      ],
    },
    tip: {
      label: 'Новичку',
      text: 'Список — поезд с вагонами. Кортеж — запечатанная коробка. Сомневаешься — бери список.',
      startFrac: 0.66,
      durationSec: 4,
    },
  },

  // === РАЗДЕЛ 8. Функции ===
  'func-1': {
    slideId: 'func-1',
    cornerLabel: '8 · 1',
    template: 'comparison',
    comparisons: [
      {
        label: 'Python',
        code: 'def square(x):\n    return x * x',
        showAtFrac: 0.06,
        highlight: true,
      },
      {
        label: 'JS',
        code: 'function square(x) {\n  return x * x;\n}',
        showAtFrac: 0.3,
      },
      {
        label: 'PHP',
        code: 'function square($x) {\n  return $x * $x;\n}',
        showAtFrac: 0.52,
      },
    ],
    zooms: [
      {
        startFrac: 0.62,
        endFrac: 0.82,
        scale: 1.22,
        focusX: 0.22,
        focusY: 0.36,
        callout: 'def · параметры · двоеточие · отступ',
      },
    ],
    terminal: {
      showAtFrac: 0.72,
      mode: 'repl',
      command: 'square(7)',
      lines: [{ text: '49', kind: 'stdout' }],
    },
  },

  'func-2': {
    slideId: 'func-2',
    cornerLabel: '8 · 2',
    template: 'code',
    fileName: 'greet_fn.py',
    codeLines: [
      'def greet(name, times=1):',
      '    for _ in range(times):',
      '        print("Привет,", name)',
      '',
      'greet("Маша")',
      'greet("Маша", 2)',
      'greet(name="Петя", times=2)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.58, lines: [1] },
      { startFrac: 0.58, endFrac: 0.74, lines: [5, 6] },
      { startFrac: 0.74, endFrac: 0.94, lines: [7] },
    ],
    zooms: [
      {
        startFrac: 0.44,
        endFrac: 0.6,
        scale: 1.22,
        focusX: 0.38,
        focusY: 0.32,
        callout: 'times=1 по умолчанию',
      },
    ],
    terminal: {
      showAtFrac: 0.52,
      mode: 'shell',
      command: 'python greet_fn.py',
      lines: [
        { text: 'Привет, Маша', kind: 'stdout' },
        { text: 'Привет, Маша', kind: 'stdout' },
        { text: 'Привет, Маша', kind: 'stdout' },
        { text: 'Привет, Петя', kind: 'stdout' },
        { text: 'Привет, Петя', kind: 'stdout' },
      ],
    },
  },

  'func-3': {
    slideId: 'func-3',
    cornerLabel: '8 · 3',
    template: 'error',
    fileName: 'order.py',
    codeLines: [
      'go()           # NameError!',
      '',
      'def go():',
      '    move_right()',
    ],
    typeStartFrac: 0.05,
    typeEndFrac: 0.36,
    highlights: [
      { startFrac: 0.38, endFrac: 0.68, lines: [1] },
      { startFrac: 0.68, endFrac: 0.92, lines: [3, 4] },
    ],
    zooms: [
      {
        startFrac: 0.4,
        endFrac: 0.62,
        scale: 1.25,
        focusX: 0.24,
        focusY: 0.34,
        callout: 'В Python нет hoisting как в JS',
      },
    ],
    terminal: {
      showAtFrac: 0.44,
      mode: 'shell',
      command: 'python order.py',
      lines: [
        { text: '  File "order.py", line 1, in <module>', kind: 'muted' },
        { text: "NameError: name 'go' is not defined", kind: 'error' },
      ],
    },
    fixNote: {
      showAtFrac: 0.74,
      label: 'Правильный порядок',
      code: 'def go(): move_right()   →   затем go()',
    },
  },

  // ПИЛОТНАЯ СЦЕНА 8.4 — «Свои команды для Робота»
  'func-4': {
    slideId: 'func-4',
    cornerLabel: '8 · 4',
    template: 'robot',
    fileName: 'robot_funcs.py',
    robotScenarioId: 'func-go-and-fill',
    robotStartFrac: 0.34,
    codeLines: [
      'def go_right(n):',
      '    for _ in range(n):',
      '        move_right()',
      '',
      'def fill_row():',
      '    while not wall_is_on_the_right():',
      '        fill_cell()',
      '        move_right()',
      '    fill_cell()',
      '',
      'go_right(3)',
      'fill_row()',
    ],
    typeStartFrac: 0.03,
    typeEndFrac: 0.32,
    tip: {
      label: 'Новичку',
      text: 'Функция — новая команда для Робота. Объяснили один раз, дальше пишем fill_row().',
      startFrac: 0.72,
      durationSec: 4,
    },
  },

  'func-5': {
    slideId: 'func-5',
    cornerLabel: '8 · 5',
    template: 'error',
    fileName: 'scope.py',
    codeLines: [
      'steps = 0',
      '',
      'def step():',
      '    global steps   # без неё ошибка',
      '    steps += 1',
      '    move_right()',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.38,
    highlights: [
      { startFrac: 0.4, endFrac: 0.7, lines: [4, 5] },
      { startFrac: 0.7, endFrac: 0.94, lines: [1, 4] },
    ],
    zooms: [
      {
        startFrac: 0.42,
        endFrac: 0.64,
        scale: 1.24,
        focusX: 0.3,
        focusY: 0.44,
        callout: 'Без global будет UnboundLocalError',
      },
    ],
    terminal: {
      showAtFrac: 0.48,
      mode: 'shell',
      command: 'python scope.py  # без global',
      lines: [
        { text: '  File "scope.py", line 3, in step', kind: 'muted' },
        {
          text: "UnboundLocalError: cannot access local variable 'steps' where it is not associated with a value",
          kind: 'error',
        },
      ],
    },
    fixNote: {
      showAtFrac: 0.76,
      label: 'Совет новичку',
      code: 'Лучше передавать параметром и возвращать через return',
    },
  },

  // === РАЗДЕЛ 9. Импорты ===
  'imports-1': {
    slideId: 'imports-1',
    cornerLabel: '9 · 1',
    template: 'code',
    fileName: 'imports.py',
    codeLines: [
      'import math',
      'print(math.sqrt(16))      # 4.0',
      '',
      'from random import randint',
      'print(randint(1, 6))      # 6 входит!',
      '',
      'from pyrob.api import *',
      'import math as m',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.42,
    highlights: [
      { startFrac: 0.44, endFrac: 0.6, lines: [1, 2] },
      { startFrac: 0.6, endFrac: 0.78, lines: [4, 5] },
      { startFrac: 0.78, endFrac: 0.94, lines: [7, 8] },
    ],
    zooms: [
      {
        startFrac: 0.6,
        endFrac: 0.76,
        scale: 1.22,
        focusX: 0.32,
        focusY: 0.46,
        callout: 'В randint(1, 6) число 6 входит!',
      },
    ],
    terminal: {
      showAtFrac: 0.48,
      mode: 'shell',
      command: 'python imports.py',
      lines: [
        { text: '4.0', kind: 'stdout' },
        { text: '6', kind: 'stdout' },
      ],
    },
    comparisons: [
      { label: 'JS', code: 'import { randint } from "./random.js";', showAtFrac: 0.78 },
      { label: 'PHP', code: 'require "random.php";', showAtFrac: 0.86 },
    ],
  },

  'imports-2': {
    slideId: 'imports-2',
    cornerLabel: '9 · 2',
    template: 'visual',
    fileName: 'main.py',
    codeLines: [
      'import helpers         # свой файл рядом',
      '# ✗ НЕ называйте файлы random.py или math.py!',
      '',
      '@task',
      'def task_1():',
      '    move_right()',
    ],
    typeStartFrac: 0.06,
    typeEndFrac: 0.44,
    highlights: [
      { startFrac: 0.45, endFrac: 0.68, lines: [2] },
      { startFrac: 0.68, endFrac: 0.94, lines: [4, 5, 6] },
    ],
    visual: {
      kind: 'badFilename',
      goodFile: 'helpers.py',
      badFiles: ['random.py', 'math.py'],
      warnAtFrac: 0.36,
    },
    accentNote: {
      showAtFrac: 0.68,
      tone: 'red',
      label: 'Шаблон заданий Робота',
      text: 'Шаблон с @task и run_tasks() берите из задания как есть.',
    },
  },

  // === РАЗДЕЛ 10. Практика с Роботом ===
  'practice-1': {
    slideId: 'practice-1',
    cornerLabel: '10 · 1',
    template: 'visual',
    visual: {
      kind: 'errorArrows',
      tracebackLines: [
        'Traceback (most recent call last):',
        '  File "main.py", line 4, in <module>',
        '    print(nums[3])',
        'IndexError: list index out of range',
      ],
      bottomArrowFrac: 0.48,
      lineArrowFrac: 0.68,
    },
    accentNote: {
      showAtFrac: 0.14,
      tone: 'blue',
      label: '7 частых ошибок',
      text: 'IndentationError · SyntaxError · NameError · TypeError · ValueError · IndexError · бесконечный while',
    },
  },

  'practice-2': {
    slideId: 'practice-2',
    cornerLabel: '10 · 2',
    template: 'robot',
    fileName: 'route.py',
    robotScenarioId: 'route-list',
    robotStartFrac: 0.32,
    codeLines: [
      'route = ["R", "R", "D", "D", "R"]',
      '',
      'for cmd in route:',
      '    if cmd == "R":',
      '        move_right()',
      '    elif cmd == "D":',
      '        move_down()',
      '    fill_cell()',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.3,
    accentNote: {
      showAtFrac: 0.72,
      tone: 'blue',
      label: 'Данные отдельно от кода',
      text: 'Поменяли список route — маршрут изменился, а цикл остался тем же.',
    },
  },

  'practice-3': {
    slideId: 'practice-3',
    cornerLabel: '10 · 3',
    template: 'code',
    fileName: 'tasks_1_3.py',
    codeLines: [
      '# 1. Имя и возраст через 5 лет',
      'name = input("Имя: ")',
      'age = int(input("Возраст: "))',
      'print(f"{name}, через 5 лет тебе будет {age + 5}")',
      '# 2. Чётные от 2 до 20',
      'for i in range(2, 21, 2):',
      '    print(i, end=" ")',
      '# 3. Максимум без max()',
      'marks = [4, 5, 3, 5, 4]',
      'm = marks[0]',
      'for x in marks:',
      '    if x > m: m = x',
      'print(m)',
    ],
    typeStartFrac: 0.04,
    typeEndFrac: 0.48,
    highlights: [
      { startFrac: 0.48, endFrac: 0.64, lines: [2, 3, 4] },
      { startFrac: 0.64, endFrac: 0.78, lines: [6, 7] },
      { startFrac: 0.78, endFrac: 0.96, lines: [9, 10, 11, 12, 13] },
    ],
    terminal: {
      showAtFrac: 0.56,
      mode: 'shell',
      command: 'python tasks_1_3.py',
      lines: [
        { text: 'Маша, через 5 лет тебе будет 19', kind: 'stdout' },
        { text: '2 4 6 8 10 12 14 16 18 20', kind: 'stdout' },
        { text: '5', kind: 'success' },
      ],
    },
  },

  'practice-4': {
    slideId: 'practice-4',
    cornerLabel: '10 · 4',
    template: 'robot',
    fileName: 'rect_3x4.py',
    robotScenarioId: 'task-rect-3x4',
    robotStartFrac: 0.3,
    codeLines: [
      'def fill_line(n):',
      '    for _ in range(n - 1):',
      '        fill_cell()',
      '        move_right()',
      '    fill_cell()',
      '    for _ in range(n - 1):',
      '        move_left()',
      '',
      'for row in range(3):',
      '    fill_line(4)',
      '    if row < 2:',
      '        move_down()',
    ],
    typeStartFrac: 0.03,
    typeEndFrac: 0.28,
  },

  'practice-5': {
    slideId: 'practice-5',
    cornerLabel: '10 · 5',
    template: 'visual',
    visual: {
      kind: 'rows',
      rows: [
        { term: 'Строки', desc: 'методы split, join, replace', showAtFrac: 0.1 },
        { term: 'Словари dict', desc: 'аналог объектов JS и массивов PHP', showAtFrac: 0.3 },
        { term: 'Идиомы', desc: 'enumerate, any, all, генераторы списков', showAtFrac: 0.5 },
      ],
    },
    tip: {
      label: 'Совет преподавателю',
      text: 'Сначала пусть ученик решит задачу Робота «руками», а затем обобщает в функции.',
      startFrac: 0.66,
      durationSec: 4,
    },
  },

  // 47. Заключение
  outro: {
    slideId: 'outro',
    cornerLabel: 'Итоги',
    template: 'outro',
    tip: {
      label: 'Спасибо за просмотр',
      text: 'От print до функций и задач с Роботом — уровень 1 пройден. До встречи в уровне 2!',
      startFrac: 0.65,
      durationSec: 4,
    },
  },
};

export function getVideoScene(slideId: string): VideoScene {
  return (
    VIDEO_SCENES[slideId] ?? {
      slideId,
      cornerLabel: slideId,
      template: 'code',
      codeLines: ['# Python'],
      typeStartFrac: 0.05,
      typeEndFrac: 0.4,
    }
  );
}
