import {eligibleQuestions} from '../engine/queue.js';
export function describe(r){
  const d=r.diagnostics;
  return `Источник: ${r.candidate?.source||'видимый текст / не найден'}\nСимволов: ${d.characters} · кандидатов: ${d.candidates}\nДопущено к анализу: ${eligibleQuestions(r.candidates||[]).length}\nФреймов прочитано: ${r.frames} · вложенных элементов: ${d.iframes}\nOpen Shadow DOM: ${d.shadowRoots} · canvas: ${d.canvas}${r.limited?'\nДоступ ограничен основным фреймом.':''}${d.iframes>=r.frames?'\nЧасть вложенных фреймов может быть недоступна.':''}`;
}
