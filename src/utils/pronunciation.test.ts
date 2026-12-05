import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPronunciationDictionary } from './pronunciation';

test('translates key Python, JS, PHP and exception terms to Russian phonetics for TTS', () => {
  assert.equal(
    applyPronunciationDictionary('Функция print и input в Python, а также JS и PHP.'),
    'Функция принт и инпут в пайтон, а также джей-эс и пи-эйч-пи.'
  );

  assert.equal(
    applyPronunciationDictionary(
      'Цикл while и for с range, плюс if, elif, else и snake_case.'
    ),
    'Цикл вайл и фор с рейндж, плюс иф, элиф, элс и снейк-кейс.'
  );

  assert.equal(
    applyPronunciationDictionary(
      'Ошибки: IndentationError, SyntaxError, NameError, TypeError, ValueError, IndexError, UnboundLocalError.'
    ),
    'Ошибки: индентейшн-эррор, синтакс-эррор, нейм-эррор, тайп-эррор, вэлью-эррор, индекс-эррор, анбаунд-лоукл-эррор.'
  );

  assert.equal(
    applyPronunciationDictionary(
      'Запускайте hello.py в Thonny, VS Code или IDLE, не называйте файл random.py или math.py.'
    ),
    'Запускайте хеллоу точка пай в тонни, ви-эс код или айдл, не называйте файл рэндом точка пай или мэс точка пай.'
  );

  assert.equal(
    applyPronunciationDictionary('Модуль pyrob и методы append, insert, pop, remove, sort.'),
    'Модуль пайроб и методы аппенд, инсёрт, поп, ремув, сорт.'
  );
});

test('does not mutate Russian words containing no Latin tokens', () => {
  const input = 'Программа — это рецепт, список команд по порядку.';
  assert.equal(applyPronunciationDictionary(input), input);
});
