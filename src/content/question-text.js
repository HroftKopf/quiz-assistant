// Recognize question stems without treating generic headings or links as questions.
(() => {
  const chromeLine = /^(?:(?:вопрос|question)\s*\d+\s*[:.]?\s*(?:(?:показать|скрыть)\s+(?:все\s+)?ответы|(?:show|hide)\s+(?:all\s+)?answers?)?|(?:показать|скрыть)\s+(?:все\s+)?ответы|(?:show|hide)\s+(?:all\s+)?answers?|варианты\s+ответ(?:а|ов)\s*:?|answer\s+options\s*:?)$/iu;
  const clean = value => String(value||'').split(/\n+/).map(s=>s.trim()).filter(s=>s&&!chromeLine.test(s)).join('\n');
  const looks = value => /[?？…]|\.{3,}|_{2,}|укажите|выберите|определите|назовите|вставьте|это\s*[—–-]|[—–-]\s*это(?:\s*[:.]|\s*$)|(?:^|\s)это\s*:\s*$|\b(?:choose|select|identify|which|what|who|where|when|why|how|complete|fill in|calculate|name|true or false)\b/iu.test(value);
  // Accept declarative stems only when there is a structured answer group.
  // In ordinary page text these words alone are not evidence of a question.
  const structuredLooks = (value, raw=value) => {
    if(looks(value))return true;
    const stem=String(value||'').trim();
    if(stem.length<8 || stem.length>1600)return false;
    if(/(?:является|являются|называется|называются|относится|относятся|считается|считаются|включает|включают|представляет собой|характеризуется|характеризуются|состоит из|состоят из|соответствует|соответствуют|равен|равна|равно|равны|are|is|include|includes)\s*[:：]\s*$/iu.test(stem))return true;
    // Explicit, separate question/answer section headings provide stronger evidence
    // than punctuation; do not treat unrelated site labels as question stems.
    const lines=String(raw||'').split(/\n+/).map(s=>s.trim());
    return lines.some(s=>/^(?:вопрос|question)\s*\d+\s*[:.]?\s*(?:(?:показать|скрыть)\s+ответы|(?:show|hide)\s+answers?)?$/iu.test(s)) &&
      lines.some(s=>/^(?:варианты\s+ответ(?:а|ов)|answer\s+options)\s*:?$/iu.test(s));
  };
  globalThis.__qaQuestionText={clean,looks,structuredLooks};
})();
