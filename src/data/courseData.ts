import type { CourseSlide, CourseTopic } from '../types/course';

export const COURSE_TOPICS: CourseTopic[] = [
  {
    id: 'basics',
    number: 1,
    title: 'Первая программа',
    desc: 'print, input, отступы, комментарии',
    group: 'Основы',
    slideIds: ['basics-1', 'basics-2', 'basics-3', 'basics-4', 'basics-5'],
  },
  {
    id: 'types',
    number: 2,
    title: 'Переменные и типы',
    desc: 'int, float, str, bool, None, преобразования',
    group: 'Основы',
    slideIds: ['types-1', 'types-2', 'types-3', 'types-4', 'types-5'],
  },
  {
    id: 'ops',
    number: 3,
    title: 'Операции',
    desc: '/ и //, %, сравнения, and/or/not',
    group: 'Основы',
    slideIds: ['ops-1', 'ops-2', 'ops-3', 'ops-4'],
  },
  {
    id: 'cond',
    number: 4,
    title: 'Условия',
    desc: 'if / elif / else, что считается ложью',
    group: 'Основы',
    slideIds: ['cond-1', 'cond-2', 'cond-3', 'cond-4'],
  },
  {
    id: 'loops',
    number: 5,
    title: 'Циклы и range',
    desc: 'for, range, while, break',
    group: 'Повторение и данные',
    slideIds: [
      'loops-1',
      'loops-2',
      'loops-3',
      'loops-4',
      'loops-5',
      'loops-6',
      'loops-7',
    ],
  },
  {
    id: 'lists',
    number: 6,
    title: 'Списки',
    desc: 'массивы Python: индексы, методы, срезы',
    group: 'Повторение и данные',
    slideIds: ['lists-1', 'lists-2', 'lists-3', 'lists-4', 'lists-5'],
  },
  {
    id: 'tuples',
    number: 7,
    title: 'Кортежи',
    desc: 'неизменяемые списки и распаковка',
    group: 'Повторение и данные',
    slideIds: ['tuples-1', 'tuples-2', 'tuples-3', 'tuples-4'],
  },
  {
    id: 'func',
    number: 8,
    title: 'Функции',
    desc: 'def, параметры, return, свои команды Робота',
    group: 'Свои команды',
    slideIds: ['func-1', 'func-2', 'func-3', 'func-4', 'func-5'],
  },
  {
    id: 'imports',
    number: 9,
    title: 'Импорты',
    desc: 'import, from … import, готовые модули',
    group: 'Свои команды',
    slideIds: ['imports-1', 'imports-2'],
  },
  {
    id: 'practice',
    number: 10,
    title: 'Практика с Роботом',
    desc: 'ошибки, маршруты, задачи с решениями',
    group: 'Практика',
    slideIds: [
      'practice-1',
      'practice-2',
      'practice-3',
      'practice-4',
      'practice-5',
    ],
  },
];

/**
 * All 48 synchronized course slides (Intro + 46 lesson slides + Outro),
 * mapped 1:1 to segments 0..47 of Python_kurs_subtitry_9b6dba23.srt.
 */
export const COURSE_SLIDES: CourseSlide[] = [
  // Segment 0: Intro
  {
    id: 'intro',
    segmentIndex: 0,
    topicId: 'intro',
    topicNumber: 0,
    topicTitle: 'Вступление',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 1,
    title: 'Курс Python, уровень 1',
    subtitle: '10 разделов · 46 слайдов · от первой команды print до задач с Роботом',
    robotScenarioId: 'hero-demo',
    blocks: [
      {
        type: 'paragraph',
        text: 'Курс написан для тех, кто уже программирует на JS или PHP и хочет объяснить Python новичку.',
      },
      {
        type: 'vs',
        label: 'Красные блоки — сравнение с JS и PHP',
        text: 'На слайдах разобраны ловушки, отличия в синтаксисе и привычки из JavaScript и PHP.',
      },
      {
        type: 'kid',
        label: 'Зелёные блоки — как объяснить новичку',
        text: 'Простые образы и бытовые аналогии, которые помогают быстро донести тему ребёнку.',
      },
    ],
  },

  // Раздел 1. Первая программа (Segments 1..5)
  {
    id: 'basics-1',
    segmentIndex: 1,
    topicId: 'basics',
    topicNumber: 1,
    topicTitle: 'Первая программа',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 5,
    title: 'Программа выполняется сверху вниз',
    blocks: [
      {
        type: 'paragraph',
        text: 'Python читает файл строка за строкой. Функция main() не нужна, точка с запятой в конце строки не нужна.',
      },
      {
        type: 'code',
        code: 'print("Привет!")\nprint("Это вторая строка")',
      },
      {
        type: 'paragraph',
        text: 'Запуск: python hello.py в терминале или кнопка Run в редакторе (Thonny, VS Code, IDLE).',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'Программа — это список команд, который компьютер выполняет по порядку, как рецепт.',
      },
    ],
  },
  {
    id: 'basics-2',
    segmentIndex: 2,
    topicId: 'basics',
    topicNumber: 1,
    topicTitle: 'Первая программа',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 5,
    title: 'print: вывод на экран',
    blocks: [
      {
        type: 'code',
        code: 'print("Привет,", "Маша")   # Привет, Маша\nprint(1, 2, 3, sep="-")     # 1-2-3\nprint("без переноса", end="")\nprint()                     # пустая строка',
      },
      {
        type: 'paragraph',
        text: 'Несколько значений через запятую выводятся через пробел. sep задаёт разделитель, end — что печатать в конце (по умолчанию перевод строки).',
      },
      {
        type: 'comparison',
        items: [
          { label: 'Python', code: 'print("x =", x)' },
          { label: 'JS', code: 'console.log("x =", x);' },
          { label: 'PHP', code: 'echo "x = $x";' },
        ],
      },
    ],
  },
  {
    id: 'basics-3',
    segmentIndex: 3,
    topicId: 'basics',
    topicNumber: 1,
    topicTitle: 'Первая программа',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 5,
    title: 'input: ввод с клавиатуры',
    blocks: [
      {
        type: 'code',
        code: 'name = input("Как тебя зовут? ")\nprint("Привет,", name)',
      },
      {
        type: 'paragraph',
        text: 'input() показывает подсказку, ждёт, пока пользователь нажмёт Enter, и возвращает введённое.',
      },
      {
        type: 'vs',
        label: 'Важно',
        text: 'input() всегда возвращает строку, даже если ввели цифры. Как превратить её в число, разобрано в разделе 2.',
      },
    ],
  },
  {
    id: 'basics-4',
    segmentIndex: 4,
    topicId: 'basics',
    topicNumber: 1,
    topicTitle: 'Первая программа',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 5,
    title: 'Отступы вместо фигурных скобок',
    blocks: [
      {
        type: 'paragraph',
        text: 'Блок начинается после двоеточия : и состоит из строк с одинаковым отступом, обычно 4 пробела. Блок заканчивается, когда отступ возвращается назад.',
      },
      {
        type: 'comparison',
        items: [
          {
            label: 'Python',
            code: 'if x > 0:\n    print("плюс")\n    print("в if")\nprint("после if")',
          },
          {
            label: 'JS / PHP',
            code: 'if (x > 0) {\n  console.log("плюс");\n}\nconsole.log("после");',
          },
        ],
      },
      {
        type: 'vs',
        label: 'Отличие от JS/PHP',
        text: 'Отступ здесь часть синтаксиса. Сдвинули строку, и программа стала другой. Табы и пробелы смешивать нельзя: будет IndentationError.',
      },
    ],
  },
  {
    id: 'basics-5',
    segmentIndex: 5,
    topicId: 'basics',
    topicNumber: 1,
    topicTitle: 'Первая программа',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 5,
    title: 'Комментарии',
    blocks: [
      {
        type: 'code',
        code: '# это комментарий до конца строки\nx = 5  # можно и после кода',
      },
      {
        type: 'paragraph',
        text: 'Многострочного /* */ нет. Каждую строку комментируют отдельно, в редакторе это обычно Ctrl+/.',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'Двоеточие значит «дальше идут команды». Всё, что сдвинуто под ним вправо, выполняется внутри.',
      },
    ],
  },

  // Раздел 2. Переменные и типы (Segments 6..10)
  {
    id: 'types-1',
    segmentIndex: 6,
    topicId: 'types',
    topicNumber: 2,
    topicTitle: 'Переменные и типы',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 5,
    title: 'Переменные',
    blocks: [
      {
        type: 'paragraph',
        text: 'Переменная создаётся при первом присваивании. Не нужны ни let, ни $.',
      },
      {
        type: 'code',
        code: 'age = 14\nname = "Маша"\nage = "четырнадцать"   # так можно\na, b = 1, 2            # две сразу',
      },
      {
        type: 'paragraph',
        text: 'Тип хранится у значения, а не у переменной, поэтому переменной можно присвоить значение другого типа.',
      },
      {
        type: 'paragraph',
        text: 'Имена пишут snake_case: max_speed, а не maxSpeed.',
      },
    ],
  },
  {
    id: 'types-2',
    segmentIndex: 7,
    topicId: 'types',
    topicNumber: 2,
    topicTitle: 'Переменные и типы',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 5,
    title: 'Пять базовых типов',
    blocks: [
      {
        type: 'rows',
        rows: [
          { term: 'int', desc: '5, -12 — целое число любого размера' },
          { term: 'float', desc: '3.14, 2.0 — дробное число' },
          {
            term: 'str',
            desc: '"кот" или \'кот\', кавычки работают одинаково',
          },
          {
            term: 'bool',
            desc: 'True, False — с заглавной буквы',
            note: 'JS и PHP: true / false',
          },
          {
            term: 'None',
            desc: '«ничего, нет значения»',
            note: 'аналог null; undefined в Python нет',
          },
        ],
      },
      {
        type: 'code',
        code: 'print(type(5))      # <class \'int\'>\nprint(len("кот"))   # 3',
      },
    ],
  },
  {
    id: 'types-3',
    segmentIndex: 8,
    topicId: 'types',
    topicNumber: 2,
    topicTitle: 'Переменные и типы',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 5,
    title: 'Преобразование типов',
    blocks: [
      {
        type: 'code',
        code: 'n = int(input("Сколько? "))  # "5" → 5\nx = float("2.5")             # 2.5\ns = str(42)                  # "42"\nint(3.9)                     # 3, отбрасывает\nint("abc")                   # ValueError',
      },
      {
        type: 'paragraph',
        text: 'Ввод почти всегда начинается с int(input()), иначе с числом не получится считать.',
      },
    ],
  },
  {
    id: 'types-4',
    segmentIndex: 9,
    topicId: 'types',
    topicNumber: 2,
    topicTitle: 'Переменные и типы',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 5,
    title: 'Python не приводит типы сам',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'JS', code: '"5" + 5   // "55"' },
          { label: 'PHP', code: '"5" + 5   // 10' },
          { label: 'Python', code: '"5" + 5   # TypeError' },
        ],
      },
      {
        type: 'paragraph',
        text: 'Типы нужно привести явно: int("5") + 5 даёт 10, а "5" + str(5) даёт "55".',
      },
      {
        type: 'vs',
        label: 'Почему это хорошо',
        text: 'Ошибка видна сразу, а не превращается в странный результат через три функции.',
      },
      {
        type: 'paragraph',
        text: 'Сравнение тоже строгое: 1 == "1" равно False, поэтому === в Python не нужен.',
      },
    ],
  },
  {
    id: 'types-5',
    segmentIndex: 10,
    topicId: 'types',
    topicNumber: 2,
    topicTitle: 'Переменные и типы',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 5,
    title: 'f-строки: переменные в тексте',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'Python', code: 'f"Привет, {name}! Тебе {age + 1}"' },
          { label: 'JS', code: '`Привет, ${name}! Тебе ${age + 1}`' },
          { label: 'PHP', code: '"Привет, $name! Тебе " . ($age + 1)' },
        ],
      },
      {
        type: 'paragraph',
        text: 'Буква f перед кавычкой обязательна, без неё скобки выведутся как текст. Внутри {} можно писать любое выражение.',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'Переменная — это коробка с подписью. input() всегда кладёт в неё текст, поэтому для счёта его нужно превратить в число через int().',
      },
    ],
  },

  // Раздел 3. Операции (Segments 11..14)
  {
    id: 'ops-1',
    segmentIndex: 11,
    topicId: 'ops',
    topicNumber: 3,
    topicTitle: 'Операции',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 4,
    title: 'Арифметика',
    blocks: [
      {
        type: 'rows',
        rows: [
          { term: '7 / 2', desc: '3.5 — всегда float, даже 4 / 2 = 2.0' },
          {
            term: '7 // 2',
            desc: '3 — деление нацело',
            note: 'JS: Math.floor(7/2), PHP: intdiv(7, 2)',
          },
          {
            term: '7 % 2',
            desc: '1 — остаток. Проверка на чётность: n % 2 == 0',
          },
          { term: '2 ** 10', desc: '1024 — степень' },
          { term: '"ab" * 3', desc: '"ababab" — строку можно умножать' },
        ],
      },
    ],
  },
  {
    id: 'ops-2',
    segmentIndex: 12,
    topicId: 'ops',
    topicNumber: 3,
    topicTitle: 'Операции',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 4,
    title: 'Сравнения',
    blocks: [
      {
        type: 'code',
        code: 'x = 5\nx == 5        # True\nx != 3        # True\n0 < x < 10    # True, как в математике\n"a" < "b"     # True, по алфавиту',
      },
      {
        type: 'paragraph',
        text: 'Цепочка 0 < x < 10 означает «x больше 0 и меньше 10». В JS такая запись работает неправильно.',
      },
    ],
  },
  {
    id: 'ops-3',
    segmentIndex: 13,
    topicId: 'ops',
    topicNumber: 3,
    topicTitle: 'Операции',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 4,
    title: 'Логика и изменение переменной',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'Python', code: 'a and b\na or b\nnot a' },
          { label: 'JS / PHP', code: 'a && b\na || b\n!a' },
        ],
      },
      {
        type: 'code',
        code: 'x += 1   # увеличить на 1\nx -= 2\nx *= 3',
      },
      {
        type: 'vs',
        label: 'Ловушка',
        text: 'Операторов ++ и -- нет. x++ даёт синтаксическую ошибку, а ++x молча ничего не делает.',
      },
    ],
  },
  {
    id: 'ops-4',
    segmentIndex: 14,
    topicId: 'ops',
    topicNumber: 3,
    topicTitle: 'Операции',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 4,
    title: 'Полезные функции для чисел',
    blocks: [
      {
        type: 'code',
        code: 'round(3.567, 1)  # 3.6\nabs(-4)          # 4\nmax(3, 8, 1)     # 8\nmin(3, 8, 1)     # 1',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: '// отвечает на вопрос «сколько целых раз помещается», % — «сколько осталось». 17 конфет на 5 человек: 17 // 5 = 3 каждому, 17 % 5 = 2 остаётся.',
      },
    ],
  },

  // Раздел 4. Условия (Segments 15..18)
  {
    id: 'cond-1',
    segmentIndex: 15,
    topicId: 'cond',
    topicNumber: 4,
    topicTitle: 'Условия',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 4,
    title: 'if / elif / else',
    blocks: [
      {
        type: 'comparison',
        items: [
          {
            label: 'Python',
            code: 'if score >= 90:\n    print("5")\nelif score >= 70:\n    print("4")\nelse:\n    print("учить ещё")',
          },
          {
            label: 'JS / PHP',
            code: 'if (score >= 90) {\n  ...\n} else if (score >= 70) {\n  ...   // PHP: elseif\n} else { ... }',
          },
        ],
      },
      {
        type: 'paragraph',
        text: 'Скобки вокруг условия не нужны, двоеточие обязательно. elif сокращает «else if».',
      },
    ],
  },
  {
    id: 'cond-2',
    segmentIndex: 16,
    topicId: 'cond',
    topicNumber: 4,
    topicTitle: 'Условия',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 4,
    title: 'Несколько условий',
    blocks: [
      {
        type: 'code',
        code: 'age = int(input())\nif age >= 7 and age <= 17:\n    print("ученик")\n\nif 7 <= age <= 17:      # то же короче\n    print("ученик")\n\nif not age:             # если 0\n    print("ноль?")',
      },
      {
        type: 'paragraph',
        text: 'Привычного switch нет, вместо него пишут цепочку elif.',
      },
    ],
  },
  {
    id: 'cond-3',
    segmentIndex: 17,
    topicId: 'cond',
    topicNumber: 4,
    topicTitle: 'Условия',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 4,
    title: 'Что считается ложью',
    blocks: [
      {
        type: 'paragraph',
        text: 'Ложны False, 0, 0.0, "", None, пустые [], (), {}. Всё остальное истинно.',
      },
      {
        type: 'code',
        code: 'name = input()\nif name:\n    print("Привет,", name)\nelse:\n    print("Пустой ввод")',
      },
      {
        type: 'vs',
        label: 'Отличие',
        text: 'В JS пустой массив [] истинен, а в Python ложен. Строка "0" в Python истинна (непустая строка), а в PHP ложна.',
      },
    ],
  },
  {
    id: 'cond-4',
    segmentIndex: 18,
    topicId: 'cond',
    topicNumber: 4,
    topicTitle: 'Условия',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 4,
    title: 'Условия с Роботом',
    robotScenarioId: 'cond-wall',
    blocks: [
      {
        type: 'code',
        code: 'if wall_is_on_the_right():\n    move_down()\nelse:\n    move_right()\n\nif not cell_is_filled():\n    fill_cell()',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'if — это развилка. Робот задаёт себе вопрос («справа стена?») и выбирает одну дорогу. По elif он идёт, только если на все вопросы выше ответ «нет».',
      },
    ],
  },

  // Раздел 5. Циклы и range (Segments 19..25)
  {
    id: 'loops-1',
    segmentIndex: 19,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 7,
    title: 'for: повторить N раз',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'Python', code: 'for i in range(5):\n    print(i)' },
          {
            label: 'JS / PHP',
            code: 'for (let i = 0; i < 5; i++) {\n  console.log(i);\n}',
          },
        ],
      },
      {
        type: 'paragraph',
        text: 'Выведет 0, 1, 2, 3, 4. Цикл for в Python перебирает элементы, как for...of в JS или foreach в PHP. range выдаёт ему числа.',
      },
      {
        type: 'code',
        code: 'for ch in "кот":   # и по буквам\n    print(ch)',
      },
    ],
  },
  {
    id: 'loops-2',
    segmentIndex: 20,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 7,
    title: 'range — это правило, а не список',
    blocks: [
      {
        type: 'paragraph',
        text: 'range(start, stop, step) выдаёт числа по одному, когда их просит цикл, и сам ничего не хранит.',
      },
      {
        type: 'code',
        code: 'r = range(5)\nprint(r)        # range(0, 5)\nprint(list(r))  # [0, 1, 2, 3, 4]\nprint(len(r))   # 5\nprint(3 in r)   # True',
      },
      {
        type: 'paragraph',
        text: 'Поэтому print(range(5)) печатает не числа. Чтобы их увидеть, используйте list(...).',
      },
      {
        type: 'vs',
        label: 'Для JS',
        text: 'Похоже на ленивый генератор function*, а не на готовый массив.',
      },
    ],
  },
  {
    id: 'loops-3',
    segmentIndex: 21,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 7,
    title: 'Правая граница не входит',
    blocks: [
      {
        type: 'paragraph',
        text: 'range(2, 7): начинаем с 2 и останавливаемся перед 7.',
      },
      {
        type: 'cells',
        cells: [
          { value: '0' },
          { value: '1' },
          { value: '2', bottomLabel: 'start', variant: 'active' },
          { value: '3', variant: 'active' },
          { value: '4', variant: 'active' },
          { value: '5', variant: 'active' },
          { value: '6', variant: 'active' },
          {
            value: '7',
            bottomLabel: 'stop',
            bottomAccent: 'red',
            variant: 'stop',
          },
          { value: '8' },
        ],
      },
      {
        type: 'paragraph',
        text: 'Чисел ровно stop − start: 7 − 2 = 5, без всяких «плюс один».',
      },
      {
        type: 'paragraph',
        text: 'Ради этого правило так и устроено: range(n) даёт ровно n чисел, а range(len(a)) даёт ровно все индексы списка.',
      },
    ],
  },
  {
    id: 'loops-4',
    segmentIndex: 22,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 7,
    title: 'Пять записей range',
    blocks: [
      {
        type: 'rows',
        rows: [
          { term: 'range(5)', desc: '0 1 2 3 4', note: '«пять раз, с нуля»' },
          {
            term: 'range(1, 6)',
            desc: '1 2 3 4 5',
            note: '«от 1 до 5 включительно»',
          },
          { term: 'range(0, 10, 2)', desc: '0 2 4 6 8', note: '«с шагом 2»' },
          {
            term: 'range(5, 0, -1)',
            desc: '5 4 3 2 1',
            note: '«обратный отсчёт, 0 не входит»',
          },
          {
            term: 'range(5, 0)',
            desc: 'ничего',
            note: 'шаг +1 не идёт вниз: цикл не выполнится ни разу, ошибки не будет',
          },
        ],
      },
      {
        type: 'paragraph',
        text: 'Нужно от 1 до N включительно? Пишите range(1, N + 1).',
      },
    ],
  },
  {
    id: 'loops-5',
    segmentIndex: 23,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 7,
    title: 'Ловушка для PHP-разработчика',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'PHP', code: 'range(1, 5)  // 1 2 3 4 5' },
          { label: 'Python', code: 'range(1, 5)  # 1 2 3 4' },
        ],
      },
      {
        type: 'vs',
        label: 'Отличие от PHP',
        text: 'Функции называются одинаково, но в PHP правая граница входит, а в Python нет. Правило Python совпадает с условием JS-цикла i < stop.',
      },
    ],
  },
  {
    id: 'loops-6',
    segmentIndex: 24,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 6,
    totalSlidesInTopic: 7,
    title: 'while: пока условие верно',
    robotScenarioId: 'while-wall',
    blocks: [
      {
        type: 'paragraph',
        text: 'Это главный цикл в задачах с Роботом: размер поля заранее не известен, поэтому Робот идёт, пока не упрётся в стену.',
      },
      {
        type: 'code',
        code: '# вниз до стены\nwhile not wall_is_beneath():\n    move_down()\n\n# ровно 5 клеток вправо, закрашивая\nfor i in range(5):\n    fill_cell()\n    move_right()',
      },
    ],
  },
  {
    id: 'loops-7',
    segmentIndex: 25,
    topicId: 'loops',
    topicNumber: 5,
    topicTitle: 'Циклы и range',
    slideIndexInTopic: 7,
    totalSlidesInTopic: 7,
    title: 'break, continue и while True',
    blocks: [
      {
        type: 'code',
        code: 'while True:\n    if wall_is_on_the_right():\n        break          # выйти из цикла\n    move_right()',
      },
      {
        type: 'list',
        items: [
          'break выходит из цикла, continue сразу переходит к следующему шагу.',
          'Цикла do...while нет. Вместо него пишут while True: с break внутри.',
          'Если счётчик не нужен, его называют _: for _ in range(3):.',
        ],
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'for значит «сделай N раз», while — «делай, пока…». Если условие while никогда не станет ложным, программа зависнет.',
      },
    ],
  },

  // Раздел 6. Списки (Segments 26..30)
  {
    id: 'lists-1',
    segmentIndex: 26,
    topicId: 'lists',
    topicNumber: 6,
    topicTitle: 'Списки',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 5,
    title: 'Список — это массив',
    blocks: [
      {
        type: 'code',
        code: 'nums = [10, 20, 30, 40]\nnums[0]     # 10, индексы с нуля\nnums[-1]    # 40, с конца\nlen(nums)   # 4\nnums[1] = 25\nempty = []',
      },
      {
        type: 'cells',
        cells: [
          { value: '10', topLabel: '0', bottomLabel: '-4', bottomAccent: 'red' },
          { value: '20', topLabel: '1', bottomLabel: '-3', bottomAccent: 'red' },
          { value: '30', topLabel: '2', bottomLabel: '-2', bottomAccent: 'red' },
          {
            value: '40',
            topLabel: '3',
            bottomLabel: '-1',
            bottomAccent: 'red',
            variant: 'active',
          },
        ],
      },
      {
        type: 'vs',
        label: 'Отличие от JS / PHP',
        text: 'Длину узнают через len(nums), а не nums.length или count($nums). Отрицательных индексов в JS нет (там nums.at(-1)).',
      },
    ],
  },
  {
    id: 'lists-2',
    segmentIndex: 27,
    topicId: 'lists',
    topicNumber: 6,
    topicTitle: 'Списки',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 5,
    title: 'Как менять список',
    blocks: [
      {
        type: 'rows',
        rows: [
          {
            term: 'a.append(5)',
            desc: 'добавить в конец',
            note: 'JS: push, PHP: $a[] = 5',
          },
          {
            term: 'a.insert(0, 5)',
            desc: 'вставить на позицию 0',
            note: 'JS: unshift',
          },
          { term: 'a.pop()', desc: 'убрать последний и вернуть его' },
          { term: 'a.remove(5)', desc: 'удалить первое значение 5' },
          {
            term: '5 in a',
            desc: 'есть ли значение',
            note: 'JS: includes, PHP: in_array',
          },
          { term: 'a.sort()', desc: 'сортировать на месте' },
          {
            term: 'sum(a), max(a)',
            desc: 'сумма, максимум; есть ещё min(a)',
          },
        ],
      },
      {
        type: 'vs',
        label: 'Ловушка',
        text: 'a = a.append(5) испортит переменную, потому что метод меняет сам список и возвращает None.',
      },
    ],
  },
  {
    id: 'lists-3',
    segmentIndex: 28,
    topicId: 'lists',
    topicNumber: 6,
    topicTitle: 'Списки',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 5,
    title: 'Перебор списка',
    blocks: [
      {
        type: 'code',
        code: 'names = ["Аня", "Боря", "Вика"]\n\nfor name in names:           # по значениям\n    print(name)\n\nfor i in range(len(names)):  # по индексам\n    print(i, names[i])',
      },
      {
        type: 'paragraph',
        text: 'Перебор по значениям — основной способ. Индекс нужен, только если надо знать номер или заменить элемент.',
      },
      {
        type: 'paragraph',
        text: 'Не удаляйте элементы из списка внутри for по нему же: цикл пропустит часть элементов.',
      },
    ],
  },
  {
    id: 'lists-4',
    segmentIndex: 29,
    topicId: 'lists',
    topicNumber: 6,
    topicTitle: 'Списки',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 5,
    title: 'Срезы: правило как у range',
    blocks: [
      {
        type: 'code',
        code: 'a = [0, 10, 20, 30, 40, 50]\na[1:4]   # [10, 20, 30]\na[:3]    # [0, 10, 20]\na[3:]    # [30, 40, 50]\na[::2]   # [0, 20, 40]\na[::-1]  # наоборот\n"Python"[0:3]  # "Pyt"',
      },
      {
        type: 'paragraph',
        text: '[start:stop:step] работает как range: stop не входит. Срез создаёт новый список.',
      },
      {
        type: 'vs',
        label: 'Сравнение с JS и PHP',
        text: 'В JS то же самое пишется a.slice(1, 4). В PHP array_slice($a, 1, 3): третий аргумент там означает длину, а не конец.',
      },
    ],
  },
  {
    id: 'lists-5',
    segmentIndex: 30,
    topicId: 'lists',
    topicNumber: 6,
    topicTitle: 'Списки',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 5,
    title: 'Две ловушки',
    blocks: [
      { type: 'subheading', text: 'b = a не копирует список' },
      {
        type: 'code',
        code: 'a = [1, 2]\nb = a\nb.append(3)\nprint(a)   # [1, 2, 3]',
      },
      {
        type: 'paragraph',
        text: 'Обе переменные указывают на один и тот же список, как в JS. В PHP массив при присваивании копируется. Копию делают так: b = a.copy() или b = a[:].',
      },
      { type: 'subheading', text: 'Выход за границу — ошибка' },
      {
        type: 'code',
        code: 'a = [1, 2, 3]\na[3]   # IndexError',
      },
      {
        type: 'paragraph',
        text: 'В JS здесь будет undefined, в PHP null. Последний индекс равен len(a) - 1.',
      },
    ],
  },

  // Раздел 7. Кортежи (Segments 31..34)
  {
    id: 'tuples-1',
    segmentIndex: 31,
    topicId: 'tuples',
    topicNumber: 7,
    topicTitle: 'Кортежи',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 4,
    title: 'Кортеж: список, который нельзя менять',
    blocks: [
      {
        type: 'code',
        code: 'point = (3, 5)\npoint[0]       # 3\nlen(point)     # 2\npoint[0] = 7   # TypeError',
      },
      {
        type: 'paragraph',
        text: 'Кортеж создаётся круглыми скобками и читается так же, как список: индексы, срезы, len, for, in. Изменить, добавить или удалить элемент нельзя.',
      },
      {
        type: 'vs',
        label: 'Сравнение с JS и PHP',
        text: 'В JS и PHP прямого аналога нет, ближе всего Object.freeze([3, 5]).',
      },
    ],
  },
  {
    id: 'tuples-2',
    segmentIndex: 32,
    topicId: 'tuples',
    topicNumber: 7,
    topicTitle: 'Кортежи',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 4,
    title: 'Запятая и распаковка',
    blocks: [
      {
        type: 'code',
        code: 'one = (5,)     # кортеж из одного\nnum = (5)      # просто число 5\np = 3, 5       # тоже кортеж\n\nx, y = point   # распаковка',
      },
      {
        type: 'paragraph',
        text: 'Кортеж делает запятая, а не скобки.',
      },
      {
        type: 'comparison',
        items: [
          { label: 'JS', code: 'const [x, y] = point;' },
          { label: 'PHP', code: '[$x, $y] = $point;' },
        ],
      },
    ],
  },
  {
    id: 'tuples-3',
    segmentIndex: 33,
    topicId: 'tuples',
    topicNumber: 7,
    topicTitle: 'Кортежи',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 4,
    title: 'Где встречаются кортежи',
    blocks: [
      { type: 'subheading', text: 'Два значения из функции' },
      {
        type: 'code',
        code: 'def size():\n    return 8, 5\n\nw, h = size()',
      },
      { type: 'subheading', text: 'Обмен значений' },
      {
        type: 'code',
        code: 'a, b = b, a',
      },
      {
        type: 'paragraph',
        text: 'Справа создаётся кортеж, слева он распаковывается, поэтому временная переменная не нужна.',
      },
    ],
  },
  {
    id: 'tuples-4',
    segmentIndex: 34,
    topicId: 'tuples',
    topicNumber: 7,
    topicTitle: 'Кортежи',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 4,
    title: 'Список или кортеж',
    blocks: [
      {
        type: 'rows',
        rows: [
          { term: 'Изменять', desc: 'список — можно, кортеж — нет' },
          {
            term: 'Хранит',
            desc: 'список: однотипное (оценки, шаги)',
            note: 'кортеж: поля одной вещи, например (x, y)',
          },
          {
            term: 'Аналог',
            desc: 'список — массив JS/PHP',
            note: 'кортеж — замороженный массив',
          },
        ],
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'Список — это поезд, к нему можно прицепить вагон. Кортеж — запечатанная коробка: заглянуть можно, переложить нельзя. Если сомневаешься, бери список.',
      },
    ],
  },

  // Раздел 8. Функции (Segments 35..39)
  {
    id: 'func-1',
    segmentIndex: 35,
    topicId: 'func',
    topicNumber: 8,
    topicTitle: 'Функции',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 5,
    title: 'Объявление функции',
    blocks: [
      {
        type: 'comparison',
        items: [
          { label: 'Python', code: 'def square(x):\n    return x * x' },
          { label: 'JS', code: 'function square(x) {\n  return x * x;\n}' },
          { label: 'PHP', code: 'function square($x) {\n  return $x * $x;\n}' },
        ],
      },
      {
        type: 'paragraph',
        text: 'Слово def, имя, параметры в скобках, двоеточие, тело с отступом.',
      },
    ],
  },
  {
    id: 'func-2',
    segmentIndex: 36,
    topicId: 'func',
    topicNumber: 8,
    topicTitle: 'Функции',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 5,
    title: 'Параметры и return',
    blocks: [
      {
        type: 'code',
        code: 'def greet(name, times=1):\n    for _ in range(times):\n        print("Привет,", name)\n\ngreet("Маша")             # times = 1\ngreet("Маша", 3)\ngreet(name="Петя", times=2)',
      },
      {
        type: 'list',
        items: [
          'Значения по умолчанию: times=1.',
          'Аргументы можно передавать по имени.',
          'Если return нет, функция возвращает None.',
        ],
      },
    ],
  },
  {
    id: 'func-3',
    segmentIndex: 37,
    topicId: 'func',
    topicNumber: 8,
    topicTitle: 'Функции',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 5,
    title: 'Сначала определи, потом вызывай',
    blocks: [
      {
        type: 'code',
        code: 'go()        # NameError\n\ndef go():\n    move_right()',
      },
      {
        type: 'vs',
        label: 'Отличие от JS',
        text: 'В JS объявление функции «поднимается» (hoisting), и её можно вызвать выше по коду. В Python файл выполняется сверху вниз, поэтому функцию нужно определить раньше вызова.',
      },
    ],
  },
  {
    id: 'func-4',
    segmentIndex: 38,
    topicId: 'func',
    topicNumber: 8,
    topicTitle: 'Функции',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 5,
    title: 'Свои команды для Робота',
    robotScenarioId: 'func-fill-row',
    blocks: [
      {
        type: 'code',
        code: 'def go_right(n):\n    """Пройти n клеток вправо."""\n    for _ in range(n):\n        move_right()\n\ndef fill_row():\n    """Закрасить ряд до стены."""\n    while not wall_is_on_the_right():\n        fill_cell()\n        move_right()\n    fill_cell()\n\ngo_right(3)\nfill_row()',
      },
      {
        type: 'kid',
        label: 'Новичку',
        text: 'Функция — это новая команда, которой мы учим Робота. Объяснили один раз, дальше просто пишем fill_row().',
      },
    ],
  },
  {
    id: 'func-5',
    segmentIndex: 39,
    topicId: 'func',
    topicNumber: 8,
    topicTitle: 'Функции',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 5,
    title: 'Область видимости',
    blocks: [
      {
        type: 'code',
        code: 'steps = 0\n\ndef step():\n    global steps   # иначе ошибка\n    steps += 1\n    move_right()',
      },
      {
        type: 'paragraph',
        text: 'Читать глобальную переменную функция может без объявлений. Чтобы её изменить, нужна строка global, иначе будет UnboundLocalError.',
      },
      {
        type: 'vs',
        label: 'Отличие от JS / PHP',
        text: 'В PHP функция без global вообще не видит внешние переменные, а в JS видит и может менять. Для новичка проще правило: данные передаём параметрами, результат возвращаем через return.',
      },
    ],
  },

  // Раздел 9. Импорты (Segments 40..41)
  {
    id: 'imports-1',
    segmentIndex: 40,
    topicId: 'imports',
    topicNumber: 9,
    topicTitle: 'Импорты',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 2,
    title: 'import: готовые команды',
    blocks: [
      {
        type: 'code',
        code: 'import math\nprint(math.sqrt(16))   # 4.0\n\nfrom random import randint\nprint(randint(1, 6))   # кубик, 6 входит\n\nfrom pyrob.api import *   # всё сразу\nimport math as m          # короткое имя',
      },
      {
        type: 'comparison',
        items: [
          { label: 'JS', code: 'import { randint } from "./random.js";' },
          { label: 'PHP', code: 'require "random.php";' },
        ],
      },
    ],
  },
  {
    id: 'imports-2',
    segmentIndex: 41,
    topicId: 'imports',
    topicNumber: 9,
    topicTitle: 'Импорты',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 2,
    title: 'Что важно про импорты',
    blocks: [
      {
        type: 'list',
        items: [
          'from ... import * удобен для Робота, но в обычных программах его избегают: становится непонятно, откуда взялось имя.',
          'Свой файл helpers.py, лежащий рядом, подключается через import helpers.',
          'Не называйте свои файлы random.py или math.py: они подменят стандартные модули.',
        ],
      },
      {
        type: 'vs',
        label: 'О командах Робота',
        text: 'В примерах используется библиотека pyrob. В других библиотеках команды называются иначе, а задачи могут оформляться шаблоном с @task и run_tasks(). Шаблон берите из задания как есть.',
      },
    ],
  },

  // Раздел 10. Практика с Роботом (Segments 42..46)
  {
    id: 'practice-1',
    segmentIndex: 42,
    topicId: 'practice',
    topicNumber: 10,
    topicTitle: 'Практика с Роботом',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 5,
    title: 'Частые ошибки',
    blocks: [
      {
        type: 'rows',
        rows: [
          {
            term: 'IndentationError',
            desc: 'неверный отступ или смешаны табы и пробелы',
          },
          {
            term: 'SyntaxError',
            desc: 'забыто двоеточие, скобка или кавычка',
          },
          {
            term: 'NameError',
            desc: 'опечатка в имени, или функция вызвана раньше, чем определена',
          },
          { term: 'TypeError', desc: 'смешаны строка и число: "5" + 5' },
          { term: 'ValueError', desc: 'int("пять")' },
          { term: 'IndexError', desc: 'индекс за границей списка' },
          {
            term: 'Зависла',
            desc: 'условие while никогда не становится ложным',
          },
        ],
      },
      {
        type: 'paragraph',
        text: 'Сообщение об ошибке читайте снизу вверх: последняя строка говорит, что случилось, строка с line N — где.',
      },
    ],
  },
  {
    id: 'practice-2',
    segmentIndex: 43,
    topicId: 'practice',
    topicNumber: 10,
    topicTitle: 'Практика с Роботом',
    slideIndexInTopic: 2,
    totalSlidesInTopic: 5,
    title: 'Маршрут Робота как список',
    robotScenarioId: 'route-list',
    blocks: [
      {
        type: 'code',
        code: 'route = ["R", "R", "D", "D", "R"]\n\nfor cmd in route:\n    if cmd == "R":\n        move_right()\n    elif cmd == "D":\n        move_down()\n    fill_cell()',
      },
      {
        type: 'paragraph',
        text: 'Маршрут хранится как данные, а не как код. Поменяли список, и Робот пошёл иначе, а цикл остался тем же.',
      },
      {
        type: 'code',
        code: '# лесенка: ступеньки разной длины\nfor n in [3, 2, 4]:\n    for _ in range(n):\n        move_right()\n    move_down()',
      },
    ],
  },
  {
    id: 'practice-3',
    segmentIndex: 44,
    topicId: 'practice',
    topicNumber: 10,
    topicTitle: 'Практика с Роботом',
    slideIndexInTopic: 3,
    totalSlidesInTopic: 5,
    title: 'Задачи 1–3',
    blocks: [
      {
        type: 'tasks',
        tasks: [
          {
            number: 1,
            prompt:
              'Спросить имя и возраст, вывести «Маша, через 5 лет тебе будет 19».',
            solution:
              'name = input("Имя: ")\nage = int(input("Возраст: "))\nprint(f"{name}, через 5 лет тебе будет {age + 5}")',
          },
          {
            number: 2,
            prompt: 'Вывести чётные числа от 2 до 20.',
            solution: 'for i in range(2, 21, 2):\n    print(i)',
          },
          {
            number: 3,
            prompt: 'Найти максимум в списке оценок, не используя max().',
            solution:
              'marks = [4, 5, 3, 5, 4]\nm = marks[0]\nfor x in marks:\n    if x > m:\n        m = x\nprint(m)',
          },
        ],
      },
    ],
  },
  {
    id: 'practice-4',
    segmentIndex: 45,
    topicId: 'practice',
    topicNumber: 10,
    topicTitle: 'Практика с Роботом',
    slideIndexInTopic: 4,
    totalSlidesInTopic: 5,
    title: 'Задачи 4–6 с Роботом',
    robotScenarioId: 'task-rect-3x4',
    blocks: [
      {
        type: 'tasks',
        tasks: [
          {
            number: 4,
            prompt: 'Довести Робота в правый нижний угол.',
            solution:
              'while not wall_is_on_the_right():\n    move_right()\nwhile not wall_is_beneath():\n    move_down()',
          },
          {
            number: 5,
            prompt: 'Идти вправо до стены и закрашивать каждую вторую клетку.',
            solution:
              'i = 0\nwhile not wall_is_on_the_right():\n    if i % 2 == 0:\n        fill_cell()\n    move_right()\n    i += 1\nif i % 2 == 0:\n    fill_cell()',
          },
          {
            number: 6,
            prompt:
              'Закрасить прямоугольник 3×4 с помощью функции fill_line(n).',
            solution:
              'def fill_line(n):\n    for _ in range(n - 1):\n        fill_cell()\n        move_right()\n    fill_cell()\n    for _ in range(n - 1):\n        move_left()\n\nfor row in range(3):\n    fill_line(4)\n    if row < 2:\n        move_down()',
          },
        ],
      },
    ],
  },
  {
    id: 'practice-5',
    segmentIndex: 46,
    topicId: 'practice',
    topicNumber: 10,
    topicTitle: 'Практика с Роботом',
    slideIndexInTopic: 5,
    totalSlidesInTopic: 5,
    title: 'Что дальше',
    blocks: [
      {
        type: 'paragraph',
        text: 'Уровень 1 пройден. Во втором уровне будут:',
      },
      {
        type: 'list',
        items: [
          'строки подробно: методы split, join, replace;',
          'словари dict — аналог ассоциативных массивов PHP и объектов JS;',
          'идиомы: enumerate, any, all, генераторы списков.',
        ],
      },
      {
        type: 'kid',
        label: 'Совет преподавателю',
        text: 'Сначала пусть ученик решит каждую задачу Робота «руками», а уже потом обобщает повторяющиеся куски в функции.',
      },
    ],
  },

  // Segment 47: Outro
  {
    id: 'outro',
    segmentIndex: 47,
    topicId: 'outro',
    topicNumber: 11,
    topicTitle: 'Заключение',
    slideIndexInTopic: 1,
    totalSlidesInTopic: 1,
    title: 'Итоги курса «Python, уровень 1»',
    subtitle: 'От первой команды print до функций и задач с Роботом',
    blocks: [
      {
        type: 'paragraph',
        text: 'Вот и весь обзор курса «Python, уровень 1». Он проходит путь от print до функций и задач с Роботом, и на каждом слайде есть подсказки для тех, кто пришёл из JS или PHP, и для тех, кто объясняет Python другим.',
      },
      {
        type: 'kid',
        label: 'Спасибо за просмотр',
        text: 'Если обзор был полезен, поставьте лайк и подпишитесь на канал. До встречи в следующем видео!',
      },
    ],
  },
];
