# Python, уровень 1 — экспорт видео в Kaggle

По умолчанию команда собирает все 48 слайдов в один тёмный MP4 2560×1440, 30 кадров/с, длительностью около 13 мин 59 с. Основой служат две готовые WAV-дорожки из репозитория. Таймкоды переключения слайдов сохраняются, между частями озвучки остаётся исходная пауза 0,5 с. Субтитры сохраняются рядом в SRT для отдельной загрузки на YouTube.

## Kaggle Notebook с формой настроек

Скачайте [docs/kaggle-render.ipynb](docs/kaggle-render.ipynb) и в новом Kaggle Notebook выберите **File → Import Notebook**. Включите **Internet** и оставьте **Accelerator → None**.

| Ячейка | Что делает |
| --- | --- |
| **1. Подготовка** | Клонирует ветку `server` и устанавливает зависимости. |
| **2. Весь курс в 2560×1440** | Сразу собирает полный курс с готовой озвучкой. |
| **3. Интерактивная форма** | Позволяет выбрать разрешение, тему, качество CRF, длительность превью, имя файла, вшитые субтитры и полосу прогресса. Рендер запускается кнопкой **Собрать MP4**. |
| **4. Свои настройки при запуске сохранённой версии** | Запускает рендер с параметрами из кода ячейки. Подходит для **Save Version → Save & Run All**. |

Запустите ячейку **1**, затем выберите **2** или **3**. Чтобы сохранить свой профиль и повторять его через **Save & Run All**, установите `RUN_DEFAULT_EXPORT = False` в ячейке **2**, `SHOW_FORM = False` в ячейке **3** и `RUN_CUSTOM_EXPORT = True` в ячейке **4**. Параметры из формы действуют в текущей интерактивной сессии. Готовые MP4 и SRT появляются в **Output**.

## Одна ячейка для полного экспорта

1. Создайте **Kaggle Notebook** на Python. В **Session options** включите **Internet**. Для **Accelerator** оставьте **None**. Кадры и кодирование обрабатывает CPU облачной сессии.
2. Вставьте блок целиком в одну ячейку **Code** и запустите её.

```bash
%%bash
set -euo pipefail

if ! command -v ffmpeg >/dev/null || ! command -v unzip >/dev/null; then
  apt-get update -qq
  apt-get install -y -qq ffmpeg unzip fonts-dejavu-core
fi

export BUN_INSTALL="${BUN_INSTALL:-$HOME/.bun}"
export PATH="$BUN_INSTALL/bin:$PATH"
if ! command -v bun >/dev/null; then
  curl -fsSL https://bun.sh/install | bash
fi

repo_dir="$(mktemp -d /tmp/python-base-course.XXXXXX)"
trap 'rm -rf "$repo_dir"' EXIT
git clone --depth 1 --branch server --single-branch \
  https://github.com/Maks-T/python-base-course.git "$repo_dir"
cd "$repo_dir"
bun install --frozen-lockfile
bun run render:course --output /kaggle/working/python-course-level1-1440p.mp4
```

3. После завершения откройте **Output** и скачайте `python-course-level1-1440p.mp4` и при необходимости `python-course-level1-1440p.srt`. Чтобы запустить ячейку в сохранённой версии ноутбука и сохранить её результаты, используйте **Save Version → Save & Run All**.

Для рендера достаточно клона репозитория, Bun и FFmpeg с `libx264` и `aac`. Браузер, поднятый веб-сервер и ключ Gemini для этой команды не нужны. Рендер печатает прогресс каждые несколько процентов и записывает кадры напрямую в FFmpeg.

## Разрешение и короткое превью

Из корня репозитория после установки зависимостей:

| Экспорт | Команда |
| --- | --- |
| Весь курс · 2560×1440 | `bun run render:course` |
| Первые 15 секунд · 2560×1440 | `bun run render:course --preview-seconds 15` |
| Весь курс · 3840×2160 (4K UHD) | `bun run render:course --resolution 2160p` |
| Весь курс · 1920×1080 | `bun run render:course --resolution 1080p` |
| Превью со светлой темой, вшитыми субтитрами и без полосы прогресса | `bun run render:course --preview-seconds 15 --theme light --crf 18 --burn-subtitles --no-progress-bar` |

В Kaggle указывайте путь `--output /kaggle/working/имя.mp4`, чтобы файл попал в **Output**. Для YouTube используется H.264 High с CRF 16, SDR BT.709, 4:2:0, AAC-LC 48 кГц и Fast Start.

## Веб-студия

На машине с Bun и FFmpeg выполните `bun install --frozen-lockfile` и `bun run dev`, затем откройте [Студию](http://localhost:3000/?view=studio). Настройки по умолчанию совпадают с командой. Студия показывает прогресс серверной задачи и даёт скачать готовое видео. Завершённый экспорт также появляется в списке сохранённых видео.
