/**
 * Pronunciation dictionary applied ONLY to narration text sent to TTS.
 * Subtitles and SRT files always keep the original unmodified script text.
 */

const PRONUNCIATION_RULES: Array<[RegExp, string]> = [
  // Filenames with extensions first (before bare module names)
  [/\bhello\.py\b/gi, 'хеллоу точка пай'],
  [/\brandom\.py\b/gi, 'рэндом точка пай'],
  [/\bmath\.py\b/gi, 'мэс точка пай'],
  [/\bhelpers\.py\b/gi, 'хелперс точка пай'],

  // Multi-word & hyphenated terms
  [/\bVS Code\b/gi, 'ви-эс код'],
  [/\bdo-while\b/gi, 'ду-вайл'],
  [/\bfor-of\b/gi, 'фор-оф'],
  [/\belse if\b/gi, 'элс иф'],
  [/\bwhile True\b/gi, 'вайл тру'],
  [/\bf-строк([а-яё]*)/gi, 'эф-строк$1'],
  [/\bJS-цикл([а-яё]*)/gi, 'джей-эс-цикл$1'],
  [/\bJS-разработчик([а-яё]*)/gi, 'джей-эс-разработчик$1'],
  [/\bPHP-разработчик([а-яё]*)/gi, 'пи-эйч-пи-разработчик$1'],
  [/\bCtrl\b/gi, 'контрол'],
  [/\bEnter\b/gi, 'энтер'],

  // Exception names
  [/\bUnboundLocalError\b/g, 'анбаунд-лоукл-эррор'],
  [/\bIndentationError\b/g, 'индентейшн-эррор'],
  [/\bSyntaxError\b/g, 'синтакс-эррор'],
  [/\bNameError\b/g, 'нейм-эррор'],
  [/\bTypeError\b/g, 'тайп-эррор'],
  [/\bValueError\b/g, 'вэлью-эррор'],
  [/\bIndexError\b/g, 'индекс-эррор'],

  // Compound identifiers & tools
  [/\bsnake_case\b/gi, 'снейк-кейс'],
  [/\barray_slice\b/gi, 'эррей-слайс'],
  [/\bThonny\b/gi, 'тонни'],
  [/\bIDLE\b/g, 'айдл'],
  [/\bpyrob\b/gi, 'пайроб'],

  // Languages
  [/\bPython\b/gi, 'пайтон'],
  [/\bJS\b/g, 'джей-эс'],
  [/\bPHP\b/g, 'пи-эйч-пи'],

  // Builtins, types, keywords
  [/\bprint\b/gi, 'принт'],
  [/\binput\b/gi, 'инпут'],
  [/\bNone\b/g, 'нан'],
  [/\bnull\b/gi, 'нал'],
  [/\bundefined\b/gi, 'андефайнд'],
  [/\bTrue\b/g, 'тру'],
  [/\bFalse\b/g, 'фолс'],
  [/\belif\b/gi, 'элиф'],
  [/\belse\b/gi, 'элс'],
  [/\bif\b/gi, 'иф'],
  [/\bforeach\b/gi, 'фор-ич'],
  [/\bfor\b/gi, 'фор'],
  [/\bwhile\b/gi, 'вайл'],
  [/\brange\b/gi, 'рейндж'],
  [/\blist\b/gi, 'лист'],
  [/\blen\b/gi, 'лен'],
  [/\bdef\b/gi, 'деф'],
  [/\breturn\b/gi, 'ритёрн'],
  [/\bglobal\b/gi, 'глобал'],
  [/\bimport\b/gi, 'импорт'],
  [/\bappend\b/gi, 'аппенд'],
  [/\binsert\b/gi, 'инсёрт'],
  [/\bpop\b/gi, 'поп'],
  [/\bremove\b/gi, 'ремув'],
  [/\bsort\b/gi, 'сорт'],
  [/\bbreak\b/gi, 'брейк'],
  [/\bcontinue\b/gi, 'континью'],
  [/\bswitch\b/gi, 'свитч'],
  [/\bslice\b/gi, 'слайс'],
  [/\bcopy\b/gi, 'копи'],
  [/\bcount\b/gi, 'каунт'],
  [/\blength\b/gi, 'ленгс'],
  [/\bstart\b/gi, 'старт'],
  [/\bstop\b/gi, 'стоп'],
  [/\bstep\b/gi, 'степ'],
  [/\bsep\b/gi, 'сеп'],
  [/\bend\b/gi, 'энд'],
  [/\bmain\b/gi, 'мейн'],
  [/\bRun\b/g, 'ран'],
  [/\blet\b/gi, 'лет'],
  [/\bint\b/gi, 'инт'],
  [/\bfloat\b/gi, 'флоат'],
  [/\bstr\b/gi, 'эс-ти-ар'],
  [/\bbool\b/gi, 'бул'],
  [/\btype\b/gi, 'тайп'],
  [/\bround\b/gi, 'раунд'],
  [/\babs\b/gi, 'эй-би-эс'],
  [/\bmax\b/gi, 'макс'],
  [/\bmin\b/gi, 'мин'],
  [/\bsum\b/gi, 'сам'],
  [/\band\b/gi, 'энд'],
  [/\bor\b/gi, 'ор'],
  [/\bnot\b/gi, 'нот'],
  [/\bin\b/gi, 'ин'],
  [/\bmath\b/gi, 'мэс'],
  [/\brandom\b/gi, 'рэндом'],
  [/\benumerate\b/gi, 'эньюмерейт'],
  [/\bany\b/gi, 'эни'],
  [/\ball\b/gi, 'олл'],
  [/\bdict\b/gi, 'дикт'],
];

/**
 * Replaces technical English programming tokens with Russian phonetic spellings
 * strictly for natural Russian TTS synthesis. Never used on visible subtitles.
 */
export function applyPronunciationDictionary(text: string): string {
  let result = text;
  for (const [pattern, replacement] of PRONUNCIATION_RULES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}
