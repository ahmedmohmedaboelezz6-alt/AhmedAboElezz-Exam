/* محلّل أسئلة الامتحانات — يعمل في المتصفح وفي Node للاختبار */
(function (global) {
  "use strict";
  var LETTERS = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];
  var LETTER_TO_INDEX = {
    "أ": 0, "إ": 0, "ا": 0, "آ": 0, "ب": 1, "ج": 2, "د": 3, "ه": 4, "هـ": 4, "و": 5, "ز": 6, "ح": 7,
    a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7,
    "α": 0, "β": 1, "γ": 2, "δ": 3, "ε": 4, "ζ": 5, "η": 6, "θ": 7,
    "а": 0, "б": 1, "в": 2, "г": 3, "д": 4, "е": 5, "ж": 6, "з": 7,
    "א": 0, "ב": 1, "ג": 2, "ד": 3, "ה": 4
  };

  function normalizeDigits(s) {
    return String(s == null ? "" : s)
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
  }
  function clean(s) {
    return normalizeDigits(s).replace(/\u00a0/g, " ").trim(); /* الشكل بالظبط: نقط/مسافات/تابات/سطور جوه النص ما تتلمسش */
  }
  /* علامة داخلية يحطها قارئ PDF/Word على النص المتظلل بالأصفر (أو المعلّم
     بأي تظليل) عشان المحلّل يعرف إن الاختيار ده هو الصح، وتتشال من النص. */
  var HIGHLIGHT_MARK = "\uE001";
  function stripMarks(s) {
    return clean(String(s || "").replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/[\uE001✓✔☑✅★☆●◉◎◍⬤🟢🟡🔴🔵🟠🟣]/g, "")
      .replace(/__([^_]+)__/g, "$1").replace(/~~([^~]+)~~/g,"$1")
      .replace(/\[\s*[xX✓✔]\s*\]|\(\s*[xX✓✔]\s*\)|\{\s*[xX✓✔]\s*\}/g, " ")
      .replace(/【\s*([^】]+?)\s*】/g, "$1")
      .replace(/(?<!\d\s*)\s+(?:Vv|VV|v\/|√|v|V)\s*$/, "")
      .replace(/^\*\s+/, ""));
  }
  function isCrossed(s){return /[✗✘❌]/.test(String(s||""))||/~~[^~]+~~/.test(String(s||""))||/<(?:s|del|strike)\b/i.test(String(s||""));}
  function isMarked(s) {
    return /\*\*[^*]+\*\*/.test(s) || /__[^_]+__/.test(s) ||
      /[\uE001✓✔☑✅]/.test(s) || /^\s*(?:\(\s*)?[★☆✪✩✰✦✧❖✿❀♣♠♥♦●○◉◎◍⬤◐◑•·▪▫▸►▶▷◆◇■□▲△▼▽⬢⬣⬜⬛⚪⚫➢➣➤➥➔➙➜➛→⇒»›❯❱⟫🟢🟡🔴🔵🟠🟣🟤]/.test(s) || /^\s*(?:\(\s*)?[+\-*#@~]\s/.test(s) || /[★☆✪✩✰✦✧❖●◉◎⬤◆■▲➤➜→»🟢]\s*$/.test(s) ||
      /\[\s*[xX✓✔]\s*\]|\(\s*[xX✓✔]\s*\)|\{\s*[xX✓✔]\s*\}/.test(s) ||
      /【[^】]+】/.test(s) || /^\s*(?:>>|»|➤|➜|→|←)\s*/.test(s) ||
      /\(\s*(?:correct|right|الإجابة|الصحيحة|صحيحة)\s*\)/i.test(s) ||
      /(?<!\d\s*)\s(?:Vv|VV|v\/|√|v|V)\s*$/.test(String(s || "")) ||
      /^\s*\*/.test(s) || /\(\s*صح\s*\)/.test(s) || /<mark\b|<u\b|<ins\b/i.test(s);
  }

  /* تنظيف نص اختيار جاي من OCR: شيل حروف الاختيارات المتسربة جواه
     («b)» / «==) d) -» / «©)») وعلامات الصح وبقايا ترويسة الصفحة،
     وصلّح غلطات OCR المشهورة في كلمة Illness. */
  /* عنوان قسم («True False Questions») مش اختيار أبدًا: لو تسرب من OCR
     أو من آخر الصفحة جوه خانة اختيار، يتشال عشان الاختيار الحقيقي يبان */
  var HEADER_PHRASE_RE = /(?:part\s*[\dIVXivx]+\s*[:：\-—]?\s*)?(?:true\s*(?:\/|or|and|&)?\s*false|multiple\s*choice|mcqs?|essay|short\s*answer|fill\s*in(?:\s*the)?\s*blanks?)\s*questions?\b/gi;
  function isSectionHeaderLine(line) {
    var t = stripMarks(line).replace(/^[|\s]+|[|\s:：\-—]+$/g, "");
    return /^[^A-Za-z]*(?:[A-Za-z]\s*[\).]\s*)?(?:part\s*[\dIVXivx]+\s*[:：\-—]?\s*)?(?:true\s*(?:\/|or|and|&)?\s*false|multiple\s*choice|mcqs?|essay|short\s*answer|fill\s*in(?:\s*the)?\s*blanks?)\s*questions?\s*(?:\(\s*t\s*\/\s*f\s*\))?$/i.test(t) ||
      /^(?:true\s*(?:\/|or)\s*false|multiple\s*choice|essay\s*questions?)$/i.test(t) ||
      /* «Essay Writing» / «Essay MCQ» عناوين أقسام: من غيرها مقالات
         القسم بتتلزق في اختيارات آخر سؤال اختياري قبله */
      /^essay\s+(?:writing|mcqs?|questions?)$/i.test(t) ||
      /^(?:unit|chapter|lesson)\s+\d+\s*[:：\-—].{0,60}$/i.test(t) ||
      /^(?:reading\s+comprehension|reading|writing|listening|speaking|grammar|vocabulary|translation|composition)$/i.test(t) ||
      /* «QUIZ 1» / «MIDTERM» عنوان قسم لوحده: ما يتلزقش في آخر اختيار قبله */
      /^(?:quiz|midterm|final(?:\s+exam)?|exam|test|اختبار|امتحان|الكويز)(?:\s+\d+)?$/i.test(t) ||
      /^(?:mcqs?|true\s*(?:&|and|\/)\s*false|definitions?|list\s+questions?|correct\s+the\s+false\s+statements?|short\s+notes?|تعريفات|أسئلة\s+القوائم|صحح\s+العبارة)$/i.test(t) ||
      /^(?:lecture|المحاضرة)\s+\d+\s*[–—-]\s*.{1,80}$/i.test(t) ||
      /^part\s*[A-Za-z]\s*[–—-]\s*(?:multiple\s*choice|true\s*(?:\/|or|and|&)?\s*false|choose\s+one)\s*(?:questions?)?$/i.test(t);
  }
  /* عنوان قسم مرقّم («8. Norton's theorem» / «3. Nodal Analysis») ممكن
     يتسرب في آخر نص السؤال اللي قبله من ترتيب نص PDF، أو ييجي سطر لوحده
     قبل أسئلة القسم وترقيمها بيبدأ من 1. العنوان مش سؤال أبدًا. */
  var TOPIC_HEADING_RE = /^(?:[A-Z]{2,}(?:\s*&\s*[A-Z]{2,})?|[\w'’\-]+(?:\s+[\w'’\-&]+){0,5}\s+(?:theorem|analysis|connections?|transformation|techniques?|methods?|laws?|circuits?|networks?|systems?|equations?|problems?))$/i;
  function isTopicHeadingText(t) {
    t = clean(t).replace(/[:：\-—]+$/, "");
    return t.length >= 3 && t.length <= 70 && !/[؟?]/.test(t) &&
      !/^(?:find|calculate|determine|solve|compute|obtain|using|use|what|which|how|why|explain|define|describe|list|state|compare|discuss|draw|derive|prove|show|verify|evaluate|analy[sz]e|classify|give|name|اشرح|احسب|أوجد|اوجد|اذكر|قارن|عرّف|عرف)/i.test(t) &&
      TOPIC_HEADING_RE.test(t);
  }
  function stripTrailingTopicHeading(text) {
    var t = clean(text);
    var m = t.match(/^(.{8,}?)\s+\d{1,3}\s*[\).]\s+(.+)$/);
    if (m && isTopicHeadingText(m[2])) return clean(m[1]);
    return t.replace(/\s+(?:[\w'’\-]+(?:\s+[\w'’\-]+){0,4}\s+)?Sheet\s*$/i, function(m){return m.trim().split(/\s+/).length<=2?m:"";}).trim() || t;
  }
  /* ترويسة/تذييل صفحة عام لأي جهة/مادة: اسم جامعة/معهد/كلية/قسم ملزوق
     في آخر اختيار، أو عنوان كتاب + Page N of M. قاعدة شكلية مش اسم ملف. */
  function stripPageFurniture(t) {
    t = String(t || "");
    var m = t.match(/^(.+?)\s+(?:[A-Z][\w'’-]*|of|and|the|for|in|on)(?:\s+(?:[A-Z][\w'’-]*|of|and|the|for|in|on)){0,7}\s+Page\s+\d+\s+of\s+\d+\s*$/);
    if (m) t = m[1];
    t = t.replace(/\s*\|?\s*(?:[A-Za-z][\w'’-]*\s+){0,4}?(?:UNIVERSITY|INSTITUTE|COLLEGE|ACADEMY)(?:\s+(?:OF|FOR|AND)\s+[A-Za-z][\w'’-]*)*\s*$/i, "")
         .replace(/\s*\|?\s*(?:Faculty|Department|School|جامعة|كلية|معهد|قسم)\b[\s\S]*$/i, function(m2,off,str){ return off>0 && /[a-z0-9\u0600-\u06FF]/.test(str.slice(0,off)) ? "" : m2; });
    return t.trim();
  }
  function isInstitutionLine(line) {
    return line.length < 120 && !QUESTION_RE.test(line) && !CHOICE_RE.test(line) &&
      /\b(?:UNIVERSITY|INSTITUTE|COLLEGE|ACADEMY)\b|^(?:Faculty|Department|School)\s+of\b|^(?:جامعة|كلية|معهد)\s/i.test(line);
  }
  function cleanChoiceText(value) {
    var rawChoice = clean(String(value || "").replace(/[\uE001✓✔☑✅]/g, ""));
    if (/^[._\-—–=*~·•…\s]{2,}$/.test(rawChoice)) return rawChoice; /* اختيار نقط/شرطات بس يفضل زي ما هو */
    var t = stripTrailingTopicHeading(stripMarks(value).replace(/\u2212/g, "-"));
    t = clean(t.replace(HEADER_PHRASE_RE, " "));
    t = t.replace(/\s+(?:QUIZ|MIDTERM|FINAL)(?:\s+\d+)?\s*$/i, "").trim();
    t = stripPageFurniture(t);
    for (var guard = 0; guard < 4; guard++) {
      var before = t;
      t = t.replace(/^[\s=\-–—_+|/\\©¢]+(?=[a-hA-H]\s*[\)\]\.\-:：])/, "")
           .replace(/^==+\s*\)\s*(?:[a-hA-H]\s*[\)\]\.\-:：])?\s*[-–—]?\s*/, "")
           .replace(/^[\(\[]?\s*[a-hA-H©¢]\s*[\)\]\.\-:：]\s*/, "")
           .replace(/^[\s=_|/\\]+/, "").replace(/^\+(?!\d)/, "")
           .replace(/^[-–—]+\s+(?![0-9])/, "")
           .trim();
      if (t === before) break;
    }
    t = t.replace(/\s*[✓✔☑✅]\s*/g, " ")
         .replace(/(?<!\d\s*)\s+(?:Vv|VV|v'|v\/|√|\+)\s*$/, "")
         .replace(/(\d)\.\s+(\d)/g, "$1.$2")
         .replace(/\bl{2,}iness\b/gi, "Illness")
         .replace(/\b[lI]{2,}ness\b/g, "Illness")
         .replace(/\bIlness\b/g, "Illness")
         .trim();
    t = t.replace(/\b([A-Z][a-z]+)\s+\1(?=[,\s])/g, "$1");
    var dupTail = t.match(/^(.+?)\s+((?:\S+\s+){1,3}\S+)\s+\2$/i);
    if (dupTail) t = dupTail[1] + " " + dupTail[2];
    t = t.replace(/^\(\s*(True|False|صح|خطأ|غلط)\s*\)$/i, "$1");
    if (/^[a-hA-H©¢]?\s*[\)\]\.\-:：]?$/.test(t)) return "";
    if (/^[=\-–—_+|/\\\s]+$/.test(t)) return "";
    return t;
  }
  function isGarbageChoice(value) {
    if (isSectionHeaderLine(value)) return true;
    var t = cleanChoiceText(value);
    return !t || t === "—" || t.length < 2 ||
      /^(?:[a-hA-H]\s*[\)\]\.\-:：]|==)/.test(String(value || "").trim()) && t.length < 3;
  }

  /* علامة صح أو تظليل قبل حرف الاختيار: «✓ ب) القاهرة» */
  var CHOICE_RE = /^\s*(?:[\uE001✓✔☑✅★☆✪✩✰✦✧❖✿❀♣♠♥♦●○◉◎◍⬤◐◑•·▪▫▸►▶▷◆◇■□▲△▼▽⬢⬣⬜⬛⚪⚫➢➣➤➥➔➙➜➛→⇒»›❯❱⟫🟢🟡🔴🔵🟠🟣🟤+\-*#@%&~=^_\/\\|]|\*\*|__|>>|»)?\s*[\(\[\{【]?\s*([أإابجدهوزحa-hA-Hαβγδεζηθабвгдежзאבגדה])\s*([\)\]\}\.\-:：】>])\s*(.+)$/;
  var QUESTION_RE = /^\s*(?:(?:سؤال|question|q)\s*(?:no\.?|number|#)?\s*|#\s*|no\.?\s*)?[\(\[]?\s*[A-Za-z]?(\d{1,4})\s*[\)\]\.\-:：]\s*(.+)$/i;
  var QUESTION_NOSIGN_RE = /^\s*(?:q|question|سؤال)\s*(\d{1,4})\b\s*[:：\-\)\.]?\s+(.+)$/i;
  var ANSWER_RE = /^\s*(?:الإجابة\s*الصحيحة|الاجابة\s*الصحيحة|الإجابة\s*النهائية|الإجابة|الاجابة|الجواب|الحل|correct\s*answer|correct\s*choice|final\s*answer|answer\s*is|answer|ans|key|solution\s*is|the\s*answer\s*is|الإجابة\s*هي|الاجابة\s*هي|الصح|réponse|reponse|antwort|lösung|respuesta|solución|risposta|soluzione|cevap|yanıt|ответ|решение|відповідь|odpowiedź|resposta|antwoord|svaret|svar|vastaus|απάντηση|תשובה|उत्तर|คำตอบ|答え|答案|정답)\s*[:：\-»]?\s*(.+)$/i;
  var KEY_HEADER_RE = /(مفتاح\s*الإجابات|مفتاح\s*الاجابات|نموذج\s*الإجابة|(?:final\s+)?answer\s*key|solutions?\s*key|الإجابات\s*الصحيحة\s*[:：]?$|corrigé|lösungen|respuestas\s*correctas|ключ\s*ответов|답안지|答案表|^Q#\s+Choice\b.*Final\s+Answer)/i;
  var FOOTER_RE = /(?:\bPage\s+\d+\s+of\s+\d+\s*$|صفحة\s+\d+\s+(?:من|\/)\s+\d+\s*$)/i;
  var SECTION_RE = /^\|?\s*(?:Part|Section|Chapter|الجزء|القسم|الباب)\s+[\dIVXivxأ-ي]+\s*[:：\-—]/i;
  /* «Question Bank» عنوان لا سؤال: كلمة سؤال/Question تحتاج رقمًا أو علامة */
  var QUESTION_WORD_RE = /^(?:سؤال|question)(?:\s*(\d{1,4})\b\s*[:：\-\)\.]?|\s*[:：\-\)\.])/i;

  function splitInlineChoices(line) {
    // "أ) القاهرة ب) الجيزة ج) الأقصر" في سطر واحد
    var re = /(?:^|\s)([\uE001✓✔☑✅])?\s*[\(\[\{]?\s*([أبجدهوزحa-hA-H©¢])\s*([\)\]\}\.\-:：])\s*/g;
    var hits = [], m;
    while ((m = re.exec(line)) !== null) {
      hits.push({ letter: m[2], label: m[2] + m[3], marked: !!m[1] && hits.length === 0, prefixMark: !!m[1], start: m.index, end: re.lastIndex });
    }
    /* حرف بلا نص بعده مش اختيار: «25–30 g.» وحدة جرام في آخر الاختيار،
       مش اختيار سابع اسمه g */
    hits = hits.filter(function (h, i) {
      var text = line.slice(h.end, i + 1 < hits.length ? hits[i + 1].start : line.length);
      return text.trim().length > 0;
    });
    if (hits.length < 2) return null;
    // الحروف متسلسلة (قد تبدأ من c في سطر OCR ثانٍ: «c) ... d) ...»).
    // في عمودين a/c شمال وb/d يمين، OCR قد يقرأ b على أنها d أو العكس؛
    // زوج في سطر واحد مكانه معروف من أول حرف: الأول واللي بعده.
    var indices = hits.map(function (h) {
      var letter = String(h.letter).toLowerCase();
      if (letter === "©" || letter === "¢") return 2;
      return LETTER_TO_INDEX[letter];
    });
    var firstIdx = indices[0];
    var sequential = indices.every(function (idx, i) { return idx === firstIdx + i; });
    if (!sequential) {
      if (indices.every(function (idx, i) { return i === 0 || idx > indices[i - 1]; })) {
        /* عمودان: A/C في سطر وB/D في اللي بعده — الحروف الصريحة هي المكان */
      } else if (hits.length === 2 && firstIdx != null && firstIdx <= 2) {
        indices = [firstIdx, firstIdx + 1];
      } else if (hits.length >= 3 && firstIdx != null) {
        indices = hits.map(function (_, i) { return firstIdx + i; });
      } else return null;
    }
    var out = [];
    for (var j = 0; j < hits.length; j++) {
      var text = line.slice(hits[j].end, j + 1 < hits.length ? hits[j + 1].start : line.length);
      out.push({ index: indices[j], text: cleanChoiceText(text), label: hits[j].label, marked: hits[j].marked || isMarked(text) || !!(hits[j + 1] && hits[j + 1].prefixMark) });
    }
    return out;
  }

  function applyAnswerText(q, answerText) {
    var t = clean(answerText).replace(/[.。]$/, "")
      .replace(/^(?:هي|هو|is)\s+/i, "")
      .replace(/^(?:الاختيار|اختيار|choice|option)\s*[:：\-]?\s*/i, "");
    var ordinals = {
      "الأول": 0, "الاول": 0, "أول": 0, "first": 0, "الثاني": 1, "ثاني": 1, "second": 1,
      "الثالث": 2, "ثالث": 2, "third": 2, "الرابع": 3, "رابع": 3, "fourth": 3,
      "الخامس": 4, "خامس": 4, "fifth": 4
    };
    var ord = t.match(/^(\S+)/); // بلا \b: حدود الكلمة في JS لا تعمل مع العربية
    if (ord && ordinals[ord[1].toLowerCase()] != null &&
        ordinals[ord[1].toLowerCase()] < q.choices.length &&
        t.slice(ord[1].length).trim() === "") {
      q.correctIndex = ordinals[ord[1].toLowerCase()];
      return true;
    }
    var romanMap={i:0,ii:1,iii:2,iv:3,v:4,vi:5,vii:6,viii:7};
    if(romanMap[t.toLowerCase()]!=null && romanMap[t.toLowerCase()]<q.choices.length){q.correctIndex=romanMap[t.toLowerCase()];return true;}
    var numAns=t.match(/^\(?([1-8])\)?$/);
    if(numAns && +numAns[1]-1<q.choices.length){q.correctIndex=+numAns[1]-1;return true;}
    if (/^(t|true|yes|y|صح|صواب|نعم)$/i.test(t) && q.choices.length===2) { q.correctIndex=0; return true; }
    if (/^(f|false|no|n|خطأ|خطا|غلط|لا)$/i.test(t) && q.choices.length===2) { q.correctIndex=1; return true; }
    var letterMatch = t.match(/^[\(\[]?\s*([أإابجدهوزحa-hA-Hαβγδεζηθ])\s*[\)\]\.\-:：]?\s*(.*)$/);
    if (letterMatch) {
      var idx = LETTER_TO_INDEX[String(letterMatch[1]).toLowerCase()];
      var rest = stripMarks(letterMatch[2] || "");
      var hasSeparator = /^[\(\[]?\s*[أإابجدهوزحa-hA-Hαβγδεζηθ]\s*[\)\]\.\-:：]/.test(t);
      if (idx != null && idx < q.choices.length &&
          (rest === "" || hasSeparator ||
           stripMarks(q.choices[idx]).toLowerCase() === rest.toLowerCase())) {
        q.correctIndex = idx;
        return true;
      }
    }
    var target = stripMarks(t).toLowerCase();
    for (var i = 0; i < q.choices.length; i++) {
      if (stripMarks(q.choices[i]).toLowerCase() === target) { q.correctIndex = i; return true; }
    }
    if (/^(صح|true|صواب|vrai|wahr|verdadero|vero|doğru|верно|правда|prawda|verdadeiro|waar|dogrudur|正しい|对|참)$/i.test(target) && q.choices.length === 2) { q.correctIndex = 0; return true; }
    if (/^(خطأ|خطا|false|faux|falsch|falso|yanlış|неверно|ложь|fałsz|onwaar|間違い|错|거짓)$/i.test(target) && q.choices.length === 2) { q.correctIndex = 1; return true; }
    return false;
  }

  function parseAnswerKey(text, questions) {
    /* المفتاح قد يكون «١- ج» أو جدولًا بعمودين مثل:
       Q# Choice Final Answer   Q# Choice Final Answer
       1  a      ODE...         40 Essay  ...
       3  d      y''...         42 a      ...
       الرقم هنا هو رقم السؤال الأصلي في الملف، فقد تتخلله أسئلة مقالية
       محذوفة من قائمة الاختياري؛ لذلك نربط برقم المصدر لا بموضع القائمة. */
    var byNumber = {}, anySourceNumber = false;
    questions.forEach(function (q, i) {
      var n = q.sourceNumber || (i + 1);
      if (q.sourceNumber) anySourceNumber = true;
      (byNumber[n] = byNumber[n] || []).push(q);
    });
    var used = {}, found = 0, m;
    var re = /(?:^|\s)(\d{1,4})(?:\s*[\-:：\.\)]\s*[\(\[]?\s*|\s+)([أإابجدهوزحa-hA-H]|essay|sheet)(?=$|[\s\)\]\.,;:：\-])/gi;
    while ((m = re.exec(text)) !== null) {
      var n = parseInt(m[1], 10);
      var token = String(m[2]).toLowerCase();
      var candidates = byNumber[n];
      if (!candidates && !anySourceNumber) candidates = questions[n - 1] ? [questions[n - 1]] : null;
      if (!candidates) continue; // سؤال مقالي/ورقة: لا يوجد في قائمة الاختياري
      var pos = used[n] || 0;
      if (pos >= candidates.length) continue; // أول إجابة صالحة للرقم تكسب
      if (token === "essay" || token === "sheet") { used[n] = pos + 1; continue; }
      var idx = LETTER_TO_INDEX[token];
      var q = candidates[pos];
      if (idx == null || idx >= q.choices.length) continue;
      q.correctIndex = idx;
      used[n] = pos + 1;
      found++;
    }
    return found;
  }


  function normalizeQuestionText(text){
    var t=String(text||"");
    /* HTML marks */
    t=t.replace(/<(?:mark|u|ins)\b[^>]*>([\s\S]*?)<\/(?:mark|u|ins)>/gi,"\uE001$1")
       .replace(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/gi,"**$1**")
       .replace(/<(?:s|del|strike)\b[^>]*>([\s\S]*?)<\/(?:s|del|strike)>/gi,"~~$1~~")
       .replace(/<li\b[^>]*>/gi,"\n").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(?:p|div|li|tr)>/gi,"\n")
       .replace(/<[^>]+>/g," ");
    t=t.split("\n").map(function(line){
      if(/^\s*\|.*\|\s*$/.test(line)){
        if(/^[\s|:\-]+$/.test(line))return "";
        return line.trim().replace(/^\||\|$/g,"").split("|").map(function(c){return c.trim();}).join("\t");
      } return line;
    }).join("\n");
    var circled={"Ⓐ":"a","Ⓑ":"b","Ⓒ":"c","Ⓓ":"d","Ⓔ":"e","Ⓕ":"f","ⓐ":"a","ⓑ":"b","ⓒ":"c","ⓓ":"d","ⓔ":"e","ⓕ":"f","①":"a","②":"b","③":"c","④":"d","⑤":"e","⑥":"f","⑦":"g","⑧":"h","⒈":"1","⒉":"2","⒊":"3","⒋":"4"};
    t=t.replace(/[Ⓐ-Ⓕⓐ-ⓕ①-⑧⒈-⒋]/g,function(c){var v=circled[c];return v&&/[a-f]/.test(v)?v+") ":v+". "});
    t=t.replace(/[Ａ-Ｈａ-ｈ０-９]/g,function(c){var n=c.charCodeAt(0);return String.fromCharCode(n-(n>0xFF60?0xFEE0:0xFEE0));});
    t=t.split("\n").map(function(line){var n=0;return line.replace(/☑|☒|☐/g,function(c,off,str){
      /* مربع قبل حرف اختيار جاهز: «☑ B) y» علامة بس مش حرف جديد */
      if(/^\s*[\(\[\{]?\s*[a-hA-Hأبجدهوزح]\s*[\)\]\}\.\-:：]/.test(str.slice(off+1))) return c==="☑"?"✓ ":c==="☒"?"✗ ":"";
      var lab="abcdefgh"[n++]||"a";return lab+") "+(c==="☑"?"✓ ":c==="☒"?"✗ ":"");});}).join("\n");
    /* أصعب أشكال صح/غلط: (T)/(F)، True ✓ / False، True / False ✓، ✓True، ✗False */
    t=t.replace(/\bQ\s*#\s*(\d{1,4})\b/gi,"Q$1");
    t=t.split("\n").map(function(line){
      line=line.replace(/[\(\[]\s*T\s*[\)\]](?=\s*(?:$|\d{1,4}\s*[\)\].]))/gi,"(True)").replace(/[\(\[]\s*F\s*[\)\]](?=\s*(?:$|\d{1,4}\s*[\)\].]))/gi,"(False)");
      line=line.replace(/\bTrue\s*[✓✔☑✅]\s*\/\s*False\s*$/i,"(True)")
               .replace(/\bTrue\s*\/\s*False\s*[✓✔☑✅]\s*$/i,"(False)")
               .replace(/\bFalse\s*[✓✔☑✅]\s*\/\s*True\s*$/i,"(False)")
               .replace(/\bFalse\s*\/\s*True\s*[✓✔☑✅]\s*$/i,"(True)")
               .replace(/(?<!\/\s*)(^|\s)[\uE001✓✔☑✅]\s*(True|صح)\s*$/i,"$1✓(True)")
               .replace(/(?<!\/\s*)(^|\s)[\uE001✓✔☑✅✗✘❌×]\s*(False|خطأ|غلط)\s*$/i,"$1✓(False)")
               .replace(/\b(True|False)\s*[✓✔☑✅]\s*$/i,function(m,w,off,str){return str.replace(/[★☆●◉◎⬤•·▪▸►\s]/g,"").length<=w.length+2?m:"✓("+w+")";})
               .replace(/(\?)\s*(Yes|نعم)\s*$/i,"$1 (True)")
               .replace(/(\?)\s*(No|لا)\s*$/i,"$1 (False)");
      line=line.replace(/(?:\*\*|__|\uE001)\s*(True|صح)\s*(?:\*\*|__)?\s*\/\s*(?:False|خطأ|غلط)\s*$/i,"(True)")
               .replace(/(?:True|صح)\s*\/\s*(?:\*\*|__|\uE001)\s*(False|خطأ|غلط)\s*(?:\*\*|__)?\s*$/i,"(False)")
               .replace(/\(\s*(?:صح|True)\s*[✓✔☑✅]\s*\/\s*(?:خطأ|غلط|False)\s*\)\s*$/i,"(True)")
               .replace(/\(\s*(?:صح|True)\s*\/\s*(?:خطأ|غلط|False)\s*[✓✔☑✅]\s*\)\s*$/i,"(False)");
      var romanQ=line.match(/^(I{1,3}|IV|V|VI{1,3}|IX|X)\s*[\).]\s+(.+)$/);
      if(romanQ && /\b(True|False)\b|صح|خطأ|غلط|[؟?]\s*$/.test(romanQ[2]))
        line=({I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9,X:10}[romanQ[1]])+". "+romanQ[2];
      return line;
    }).join("\n");
    /* Answer inline variants -> own line */
    t=t.replace(/\s+(?=(?:correct\s+answer|final\s+answer|answer|ans|key|الإجابة|الاجابة|الحل)\s*[:：\-]\s*(?:[\(\[]?[أإابجدهوزحa-hA-H][\)\]\.]?|true|false|صح|خطأ|غلط|t|f)(?=$|\s))/gi,function(m,off,str){return /correct\s*$|final\s*$/i.test(str.slice(Math.max(0,off-10),off))?m:"\n";});
    return t;
  }
  function splitMergedLine(line){
    var out=[line], guard=0;
    function splitOnce(str){
      /* numbered next question embedded after choices/answer/?/TF */
      var re=/(?:^|\s)(\d{1,4})\s*[\).]\s+(?=(?:what|which|when|where|why|how|who|find|solve|calculate|determine|explain|discuss|define|list|state|compare|choose|select|the|a|an|in|on|if|for|using|given|ما|ماذا|كم|اشرح|ناقش|احسب|أوجد|اختر|عرف|عرّف|اذكر|قارن|[A-Z\u0600-\u06FF]))/g, m;
      while((m=re.exec(str))!==null){
        var at=m.index+(str[m.index]===" "?1:0);
        if(at<8) continue;
        var before=str.slice(0,at), after=str.slice(at);
        if(!/(?:[؟?]|\b[a-hA-Hأبجدهو]\s*[\)\]\.:]|\b(?:answer|ans|true|false)\b|الإجابة)/i.test(before)) continue;
        /* avoid decimals / list inside question with no choices yet and short before */
        if(before.length<15 && !/^\s*(?:answer|ans|key|correct answer|الإجابة|الحل)\b/i.test(before)) continue;
        return [before.trim(),after.trim()];
      }
      /* repeated choice set: ... a) x b) y What is next? a) p b) q */
      var cre=/(?:^|\s)([a-hA-Hأبجدهو])\s*[\)\]\.:]\s*/g, hits=[], cm;
      while((cm=cre.exec(str))!==null)hits.push({idx:LETTER_TO_INDEX[cm[1].toLowerCase()],at:cm.index});
      for(var i=1;i<hits.length;i++){
        if(hits[i].idx===0 && hits[i-1].idx>=1){
          var segStart=hits[i].at;
          var before2=str.slice(0,segStart);
          /* question text is after last ?/. boundary that follows first choices, or last sentence */
          var qAt=-1, mm, qre=/\s(?=(?:what|which|when|where|why|how|who|find|solve|calculate|determine|explain|discuss|define|list|state|compare|choose|select|ما|ماذا|كم|اشرح|ناقش|احسب|أوجد|اختر|اذكر|قارن)\b)/gi;
          while((mm=qre.exec(before2))!==null){ if(mm.index>hits[0].at) qAt=mm.index+1; }
          if(qAt<0){
            var dre=/[؟?.]\s+(?=[A-Z\u0600-\u06FF])/g;
            while((mm=dre.exec(before2))!==null){ if(mm.index>hits[0].at) qAt=mm.index+2; }
          }
          if(qAt>5 && before2.slice(qAt).trim().length>5)
            return [before2.slice(0,qAt).trim(), (before2.slice(qAt).trim()+" "+str.slice(segStart).trim()).trim()];
          /* no question text: split choices so they don't overwrite */
          return [before2.trim(), str.slice(segStart).trim()];
        }
      }
      /* two unnumbered questions: Explain X? Explain Y? (only question-word starts) */
      var ure=/([؟?])\s+(?=(?:what|which|when|where|why|how|explain|discuss|define|list|compare|find|calculate|ما|ماذا|اشرح|ناقش|عرّف|اذكر|قارن|احسب)\b)/gi, um, last=-1;
      while((um=ure.exec(str))!==null){ if(um.index>12 && !/(?:\b[a-h]\s*[\)\]])/i.test(str.slice(0,um.index))) last=um.index+2; }
      if(last>0) return [str.slice(0,last).trim(),str.slice(last).trim()];
      return null;
    }
    while(guard++<12){
      var changed=false, next=[];
      out.forEach(function(str){var sp=splitOnce(str); if(sp&&sp[0]&&sp[1]){next.push(sp[0],sp[1]);changed=true;}else next.push(str);});
      out=next; if(!changed)break;
    }
    return out;
  }
  /* أي رمز قبل الإجابة (نجمة/معين/سهم/شرطة/لون/صح…): القاعدة عامة مش رمز بعينه.
     الرمز المتكرر قبل أغلب اختيارات السؤال = نقطة قائمة زخرفية ويتشال،
     والعلامة المميزة لوحدها (✔/تظليل/نجمة وسط معينات) هي الصح.
     رمز واحد قبل اختيار واحد = علامة إجابة. رموز مختلفة قبل كل اختيار = زخرفة. */
  var SYM_CLASS = "★☆✪✩✰✦✧❖✿❀♣♠♥♦●○◉◎◍⬤◐◑•·▪▫▸►▶▷◆◇■□▲△▼▽⬢⬣⬜⬛⚪⚫➢➣➤➥➔➙➜➛→⇒»›❯❱⟫✓✔☑✅✗✘❌☐☒";
  var SYM_TOKEN_SRC = "(?:\\(\\s*[" + SYM_CLASS + "+\\-*#@%&~=^_\\/\\\\|]+\\s*\\)|\\[\\s*[" + SYM_CLASS + "+\\-*#@%&~=^_\\/\\\\|]+\\s*\\]|(?:🔴|🟠|🟡|🟢|🔵|🟣|🟤|⚫|⚪|[" + SYM_CLASS + "+\\-*#@%&~=^_\\/\\\\|])+)";
  function symNorm(sym) {
    var t = String(sym || "").replace(/[\s\(\)\[\]]/g, "");
    return t.replace(/(.)\1+/g, "$1");
  }
  function symRank(sym) {
    var t = symNorm(sym);
    if (!t) return -1;
    if (t.indexOf("\uE001") >= 0 || /[✓✔☑✅]/.test(t)) return 100;
    if (/[✗✘❌☒]/.test(t)) return 90;
    if (/[★✪✰]/.test(t)) return 80;
    if (/[➤➜→⇒»❯]|🟢/.test(t)) return 70;
    if (/[●◉◎⬤]/.test(t)) return 60;
    if (/☐/.test(t)) return 0;
    return 10;
  }
  /* قرار لكل مجموعة اختيارات: strip = زخرفة، keep = علامة، check = حوّل ل✔ */
  function symDecide(symbols, groupSize) {
    var present = [];
    symbols.forEach(function (s, i) { if (s) present.push(i); });
    var out = symbols.map(function () { return "keep"; });
    if (!present.length) return out;
    if (present.length === 1) {
      var only = symbols[present[0]];
      out[present[0]] = symRank(only) === 0 ? "strip" : (symRank(only) >= 90 ? "keep" : "check");
      return out;
    }
    if (present.length < groupSize * 0.6) {
      var strong = present.filter(function (i) { return symRank(symbols[i]) >= 80; });
      if (strong.length === 1) present.forEach(function (i) { if (i !== strong[0]) out[i] = "strip"; });
      return out;
    }
    var counts = {}, majority = "", majorityCount = 0;
    present.forEach(function (i) {
      var n = symNorm(symbols[i]); counts[n] = (counts[n] || 0) + 1;
      if (counts[n] > majorityCount) { majority = n; majorityCount = counts[n]; }
    });
    var minorities = present.filter(function (i) { return symNorm(symbols[i]) !== majority; });
    var strongOnes = present.filter(function (i) { return symRank(symbols[i]) >= 90; });
    present.forEach(function (i) { out[i] = "strip"; });
    if (minorities.length === 1 && symRank(symbols[minorities[0]]) > symRank(majority)) {
      out[minorities[0]] = symRank(symbols[minorities[0]]) >= 90 ? "keep" : "check";
    } else if (strongOnes.length === 1 && majorityCount < present.length) {
      out[strongOnes[0]] = "keep";
    }
    return out;
  }
  function normalizeSymbolMarks(t) {
    var tokenRe = new RegExp("^" + SYM_TOKEN_SRC + "$");
    /* رمز قبل رقم سؤال أو قبل سطر الإجابة: زخرفة دايمًا */
    t = t.replace(new RegExp("^(\\s*)" + SYM_TOKEN_SRC + "\\s+(?=(?:q|question|سؤال)\\s*\\d|(?:answer|ans|key|correct\\s+answer|الإجابة|الاجابة|الحل)\\s*[:：\\-])", "gmi"), "$1");
    /* رمز قبل رقم: سؤال لو «1)» أو نصه سؤال/بعده اختيارات،
       لكن «● 1. Lentils» نقطة قائمة مقالي ما تتلمسش */
    t = t.replace(new RegExp("^(\\s*)" + SYM_TOKEN_SRC + "\\s+(\\d{1,4}\\s*([\\)\\.])\\s+[^\\n]*)", "gm"),
      function (m, indent, rest, punct, off, str) {
        var nextLine = str.slice(off + m.length).split("\n").filter(function (x) { return x.trim(); })[0] || "";
        var questionLike = punct === ")" || /[؟?]\s*$/.test(rest) ||
          /^\d{1,4}\s*[\).]\s+(?:what|which|when|where|why|how|who|choose|select|find|calculate|explain|define|list|state|ما|ماذا|كم|اختر|اشرح|اذكر)\b/i.test(rest) ||
          new RegExp("^\\s*(?:" + SYM_TOKEN_SRC + "\\s*)?[\\(\\[\\{]?\\s*[a-hA-Hأبجدهوزح]\\s*[\\)\\]\\}\\.\\-:：]").test(nextLine);
        var prevLine = str.slice(0, off).split("\n").filter(function (x) { return x.trim(); }).pop() || "";
        if (/^\s*(?:\d{1,4}\s*[\).]\s*)?(?:list|state|mention|اذكر)\b/i.test(prevLine) ||
            new RegExp("^\\s*" + SYM_TOKEN_SRC + "\\s+\\d{1,3}\\s*[\\).]").test(prevLine)) return m;
        return questionLike ? indent + rest : m;
      });
    /* اختيارات بحروف: رمز قبل الحرف أو بعده على طول، سطر أو inline */
    (function () {
      var labelSrc = "[أإابجدهوزحa-hA-Hαβγδεζηθ]";
      var re = new RegExp("(^|\\n|[ \\t])(" + SYM_TOKEN_SRC + "[ \\t]*)?([\\(\\[\\{]?[ \\t]*" + labelSrc + "[ \\t]*[\\)\\]\\}\\.\\-:：])([ \\t]*" + SYM_TOKEN_SRC + "(?=[ \\t]+\\S))?", "g");
      var hits = [], m;
      while ((m = re.exec(t)) !== null) {
        var labelLetter = m[3].replace(/[^أإابجدهوزحa-hA-Hαβγδεζηθ]/g, "");
        var sym = (m[2] || "") + (m[4] || "");
        /* «A) -5» الناقص جزء من الرقم مش رمز */
        if (m[4] && /^[\s+\-]$/.test(m[4].replace(/\s/g, " ")) && /^\s*[\+\-]\s*$/.test(m[4]) &&
            /^\s*\d/.test(t.slice(re.lastIndex))) sym = m[2] || "";
        /* اختيار رموز بس («c) - - - - -») شكله بالظبط مش علامة */
        if (m[4]) {
          var restLine = t.slice(re.lastIndex).split("\n")[0];
          if (/^[\s._\-—–=*~·•…★☆◆◇■□▲△●○]+$/.test((m[4] + restLine).trim())) sym = m[2] || "";
        }
        var hitStart = m.index + m[1].length;
        if (m[2]) {
          var preChars = m[2].replace(/[\s\(\)\[\]]/g, "").split("");
          if (preChars.length > 1 && symRank(preChars[0]) >= 80 &&
              symRank(preChars.slice(1).join("")) < symRank(preChars[0])) {
            hitStart += m[2].indexOf(preChars[1]);
            sym = preChars.slice(1).join("") + (m[4] || "");
          }
        }
        hits.push({ start: hitStart, end: re.lastIndex, label: m[3],
          idx: LETTER_TO_INDEX[String(labelLetter).toLowerCase()], sym: sym.trim() ? sym : "",
          pre: m[2] || "", post: m[4] || "" });
      }
      if (!hits.length) return;
      hits.forEach(function (h, hi) {
        if (hi && h.sym && symRank(h.sym) >= 70) {
          var lineStart = t.lastIndexOf("\n", h.start - 1);
          var beforeOnLine = t.slice(lineStart + 1, h.start).trim();
          var repeats = hits.filter(function (x) { return symNorm(x.sym) === symNorm(h.sym); }).length;
          if (beforeOnLine && repeats < 2) h.sym = "";
        }
      });
      var groups = [], group = [];
      hits.forEach(function (h, hi) {
        var between = hi ? t.slice(hits[hi - 1].end, h.start) : "";
        if (group.length && (h.idx === 0 && group.some(function (g) { return g.idx === 0; }) && group.length >= 2 ||
            /\n\s*(?:\d{1,4}\s*[\\)\\.]|(?:q|question|سؤال)\s*\d)/i.test(between))) {
          groups.push(group); group = [];
        }
        group.push(h);
      });
      if (group.length) groups.push(group);
      var edits = [];
      groups.forEach(function (g) {
        if (g.length < 2) {
          if (g[0].sym && symRank(g[0].sym) > 0 && symRank(g[0].sym) < 90)
            edits.push({ start: g[0].start, end: g[0].end, text: "✓ " + g[0].label });
          return;
        }
        var decisions = symDecide(g.map(function (h) { return h.sym; }), g.length);
        g.forEach(function (h, i) {
          if (!h.sym || decisions[i] === "keep") return;
          edits.push({ start: h.start, end: h.end,
            text: (decisions[i] === "check" ? "✓ " : "") + h.label });
        });
      });
      edits.sort(function (a, b) { return b.start - a.start; });
      edits.forEach(function (e) { t = t.slice(0, e.start) + e.text + t.slice(e.end); });
    })();
    /* صح/غلط بلا حروف: رمز قبل True/False أو بعده */
    t = (function (text) {
      var lines = text.split("\n");
      for (var i = 0; i < lines.length; i++) {
        var pair = [];
        for (var j = i; j < Math.min(i + 2, lines.length); j++) {
          var mm = lines[j].match(new RegExp("^\\s*(" + SYM_TOKEN_SRC + "\\s*)?[\\(\\[]?\\s*(True|False|صح|خطأ|غلط)\\s*[\\)\\]]?\\s*(" + SYM_TOKEN_SRC + ")?\\s*$", "i"));
          if (!mm) break;
          pair.push({ line: j, sym: ((mm[1] || "") + (mm[3] || "")).trim(), word: mm[2] });
        }
        if (pair.length === 2 && /true|صح/i.test(pair[0].word) !== /true|صح/i.test(pair[1].word)) {
          var decisions = symDecide(pair.map(function (x) { return x.sym; }), 2);
          pair.forEach(function (x, k) {
            if (x.sym && decisions[k] !== "keep")
              lines[x.line] = (decisions[k] === "check" ? "✓ " : "") + x.word;
          });
          i++;
        }
      }
      return lines.join("\n");
    })(t);
    /* اختيارات نقطية بلا حروف: ◆ x / ◆ y ✔ / ◆ z بعد سؤال اختياري */
    t = (function (text) {
      var lines = text.split("\n"), out = [];
      for (var i = 0; i < lines.length; i++) {
        var seq = [], j = i;
        while (j < lines.length) {
          var mm = lines[j].match(new RegExp("^\\s*(" + SYM_TOKEN_SRC + ")\\s+(\\S.*)$"));
          if (!mm || /^(?:true|false|صح|خطأ|غلط)\\b/i.test(mm[2])) break;
          seq.push({ sym: mm[1], body: mm[2] }); j++;
        }
        var prev = "";
        for (var k = out.length - 1; k >= 0; k--) if (out[k].trim()) { prev = out[k]; break; }
        var next = j < lines.length ? lines[j] : "";
        if (seq.length > 8) { seq.forEach(function (x) { out.push(x.sym + " " + x.body); }); i = j - 1; continue; }
        var looksChoice = seq.length >= 2 && seq.length <= 8 &&
          !seq.some(function (x) { return /^\d{1,3}\s*[\).]\s+\S/.test(x.body); }) &&
          (/[؟?]\s*$/.test(prev) || /\b(?:choose|select|which|اختر|أي)\b/i.test(prev) ||
           (/[:：؟?]\s*$/.test(prev) && /^\s*(?:answer|ans|key|الإجابة|الحل)\b/i.test(next))) &&
          !/^\s*(?:\d{1,4}\s*[\).]\s*)?(?:list|explain|define|describe|discuss|state|mention|اذكر|اشرح|عرّف)\b/i.test(prev) &&
          !new RegExp("^\\s*(?:" + SYM_TOKEN_SRC + "\\s*)?[\\(\\[\\{]?\\s*[a-hA-Hأبجدهوزح]\\s*[\\)\\]\\}\\.\\-:：]").test(prev);
        if (looksChoice) {
          var decisions = symDecide(seq.map(function (x) { return x.sym; }), seq.length);
          seq.forEach(function (x, n) {
            out.push((decisions[n] === "check" ? "✓ " : "") + "abcdefgh"[n] + ") " + x.body);
          });
          i = j - 1;
        } else out.push(lines[i]);
      }
      return out.join("\n");
    })(t);
    /* رمز بعد نص الاختيار: A) x ★ / B) y ★ ✔ / C) z ★ */
    t = (function (text) {
      var lines = text.split("\n"), group = [];
      function flush() {
        if (group.length >= 2) {
          var decisions = symDecide(group.map(function (x) { return x.sym; }), group.length);
          group.forEach(function (x, n) {
            if (x.sym && decisions[n] === "strip") lines[x.line] = x.base;
          });
        }
        group = [];
      }
      lines.forEach(function (line, li) {
        var mm = line.match(new RegExp("^(\\s*[\\(\\[\\{]?\\s*[a-hA-Hأبجدهوزح]\\s*[\\)\\]\\}\\.\\-:：]\\s+\\S.*?)\\s+(" + SYM_TOKEN_SRC + ")\\s*$"));
        if (mm && !/[✓✔☑✅]/.test(mm[2]) && !/^[\s._\-—–=*~·•…★☆◆◇■□▲△●○]+$/.test(line.replace(/^\s*[\(\[\{]?\s*[a-hA-Hأبجدهوزح]\s*[\)\]\}\.\-:：]\s*/, ""))) group.push({ line: li, base: mm[1], sym: mm[2] });
        else if (/^\s*(?:\d{1,4}\s*[\\)\\.]|(?:q|question|سؤال)\s*\d)/i.test(line)) flush();
      });
      flush();
      return lines.join("\n");
    })(t);
    /* جدول تابات: رمز قبل كل خلية اختيار أو خلية واحدة بس */
    t = t.split("\n").map(function (line) {
      if (line.indexOf("\t") < 0) return line;
      var cells = line.split("\t");
      var start = /^\s*\d{1,4}[\).]?\s*$/.test(cells[0]) ? 2 : 1;
      if (cells.length - start < 2) return line;
      var syms = [], bases = [];
      for (var c = start; c < cells.length; c++) {
        var mm = cells[c].match(new RegExp("^\\s*(" + SYM_TOKEN_SRC + ")\\s+(\\S.*)$"));
        syms.push(mm ? mm[1] : ""); bases.push(mm ? mm[2] : cells[c]);
      }
      var decisions = symDecide(syms, syms.length);
      for (var d = 0; d < syms.length; d++) {
        if (syms[d] && decisions[d] === "strip") cells[start + d] = bases[d];
        else if (syms[d] && decisions[d] === "check") cells[start + d] = "✓ " + bases[d];
      }
      return cells.join("\t");
    }).join("\n");
    return t;
  }
  /* جدول صح/غلط بثلاثة أعمدة: العبارة | A. True / B. False |
     Correct answer: A. TRUE أو B. FALSE — Correction: ...
     الصفوف غير مرقّمة والعبارة والتصحيح بيلفّوا على أسطر تالية،
     فمن غير التحويل ده العبارة بتضيع والإجابة ما بتتلقطش خالص.
     نحوّل كل صف لسؤال صريح بإجابته، والتصحيح إجابة نموذجية. */
  function normalizeTfAnswerTables(rawText) {
    var lines = String(rawText || "").split("\n");
    var out = [], row = null, inTable = false;
    var headerRe = /^\s*(?:statement|العبارة|السؤال)\b.*(?:options?|الاختيارات|الخيارات)\b.*(?:correct\s*answer|الإجابة\s*الصحيحة|الاجابة\s*الصحيحة)\s*$/i;
    var rowRe = /^(.+?)[\s\t]+A\s*[.)]\s*(true|صح)\s*(?:\t|\s{2,}|\s+)([AB])\s*[.)]\s*(TRUE|FALSE|صح|خطأ|غلط)\b\s*(?:[—–-]\s*)?(?:correction|التصحيح)\s*[:：]?\s*(.*)$|^(.+?)[\s\t]+A\s*[.)]\s*(true|صح)\s*(?:\t|\s{2,}|\s+)([AB])\s*[.)]\s*(TRUE|FALSE|صح|خطأ|غلط)\b\s*(.*)$/i;
    var footerRe = /^.+\|.+\t\s*\d{1,4}\s*$/;
    function flushRow() {
      if (!row) return;
      out.push("Question: " + row.statement.replace(/\s+/g, " ").trim());
      out.push("A. True");
      out.push("B. False");
      out.push("Correct answer: " + (row.answer === 0 ? "A" : "B"));
      var correction = row.correction.replace(/\s+/g, " ").trim();
      if (correction) out.push("Correction: " + correction);
      row = null;
    }
    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (/^part\s+b\b.*true.*false/i.test(trimmed)) { flushRow(); return; }
      if (headerRe.test(trimmed)) {
        flushRow();
        if (!inTable) out.push("PART B – CHOOSE ONE");
        inTable = true;
        return;
      }
      var m = trimmed.match(rowRe);
      if (m) {
        flushRow();
        if (!inTable) { out.push("PART B – CHOOSE ONE"); inTable = true; }
        var statement = (m[1] || m[6] || "").replace(/\t/g, " ").trim();
        var answerWord = String(m[4] || m[9] || "").toLowerCase();
        var answer = /^(true|صح)$/.test(answerWord) ? 0 : 1;
        row = { statement: statement, answer: answer,
          correction: String(m[5] || m[10] || "").replace(/\t/g, " ").trim() };
        return;
      }
      if (inTable && row) {
        if (footerRe.test(trimmed)) return;
        if (/^(?:lecture|part\s+[a-z]\b|section|chapter|المحاضرة|الجزء|القسم)\b/i.test(trimmed) &&
            !/^part\s+b\b/i.test(trimmed)) {
          flushRow(); inTable = false; out.push(line); return;
        }
        if (/^part\s+b\b/i.test(trimmed)) { flushRow(); return; }
        var bLine = trimmed.match(/^(.*?)[\s\t]*B\s*[.)]\s*(?:false|خطأ|غلط)\b\s*(?:\t\s*(.*))?$/i);
        if (bLine) {
          var before = String(bLine[1] || "").replace(/\t/g, " ").trim();
          var after = String(bLine[2] || "").replace(/\t/g, " ").trim();
          if (before) row.statement += " " + before;
          if (after) {
            if (row.answer === 1) row.correction += (row.correction ? " " : "") + after;
            else row.statement += " " + after;
          }
          return;
        }
        if (!trimmed) return;
        /* سطر ملفوف: مع FALSE هو تكملة التصحيح، ومع TRUE تكملة العبارة */
        if (row.answer === 1 && row.correction) row.correction += " " + trimmed.replace(/\t/g, " ");
        else if (row.answer === 1 && !row.correction) row.correction = trimmed.replace(/\t/g, " ");
        else row.statement += " " + trimmed.replace(/\t/g, " ");
        return;
      }
      if (inTable && !row && footerRe.test(trimmed)) return;
      out.push(line);
    });
    flushRow();
    return out.join("\n");
  }
  function parseTextToQuestions(rawText) {
    var text = normalizeDigits(normalizeQuestionText(rawText)).replace(/[\u200b\u200c\u200d\ufeff]/g, "").replace(/\r\n?/g, "\n")
      .replace(/(\S)[ \t]{5,}([,.;:!?])/g, "$1 ______$2")
      .replace(/(_)\s+([,.;:!?])/g, "$1$2");
    text = normalizeTfAnswerTables(text);
    text = normalizeSymbolMarks(text);
    var lines = [];
    text.split("\n").forEach(function(l){ var t=l.trim(); if(t) splitMergedLine(t).forEach(function(x){if(x)lines.push(x);}); else lines.push(""); });
    var mergedSplitCount = Math.max(0, lines.length - text.split("\n").filter(function(l){return l.trim();}).length);
    var questions = [], current = null, keyLines = [], inKey = false, skippedEssay = 0, currentSection = "", justSection = false;
    var sectionKind = "", inEssayAnswer = false, pendingTF = null, pendingEssayMarks = 0, tfCandidates = [];

    function pushCurrent() {
      if (!current) return;
      current.text = stripTrailingTopicHeading(stripMarks(current.text));
      var choices = [], choiceLabels = [], correctIndex = -1;
      for (var index = 0; index < current.choices.length; index++) {
        if (isCrossed(current.choices[index])) { current.crossedIndices = current.crossedIndices || {}; current.crossedIndices[index]=true; }
        /* حافظ على موضع الحرف: لو ضاع اختيار b وبقي c/d، لا نزيح c إلى موضع b
           وإلا ربط مفتاح الإجابات الحرف باختيار غلط. */
        var cleanChoice = cleanChoiceText(current.choices[index]) || "—";
        if (current.correctIndex === index) correctIndex = choices.length;
        /* اختيار ناقص من طبقة النص = المتظلل/المعلّم كصورة، فهو الصح ومكانه معروف */
        if (cleanChoice === "—" && correctIndex < 0) correctIndex = choices.length;
        choices.push(cleanChoice);
        choiceLabels.push((current.choiceLabels && current.choiceLabels[index]) || "");
      }
      current.choices = choices;
      if (choiceLabels.some(Boolean)) current.choiceLabels = choiceLabels;
      else delete current.choiceLabels;
      if (current.sourceNumber) current.number = current.sourceNumber;
      if (!current.section) delete current.section;
      current.correctIndex = correctIndex;
      var wasExplicit = current.explicit; delete current.explicit;
      var kind = current.kind; delete current.kind; delete current.qStyle;
      var markedCount = current.markedIndices ?
        Object.keys(current.markedIndices).filter(function (k) {
          return Number(k) < current.choices.length;
        }).length : 0;
      delete current.markedIndices;
      var hasAnswerLine = !!current.hasAnswerLine; delete current.hasAnswerLine;
      /* كل الاختيارات مشطوبة ما عدا واحد = الواحد هو الصح */
      if(current.correctIndex<0 && current.crossedIndices && current.choices.length>=2){
        var notCrossed=[]; for(var ci2=0;ci2<current.choices.length;ci2++) if(!current.crossedIndices[ci2]) notCrossed.push(ci2);
        if(notCrossed.length===1 && Object.keys(current.crossedIndices).length===current.choices.length-1) current.correctIndex=notCrossed[0];
      }
      delete current.crossedIndices;
      if (current.modelAnswer) current.modelAnswer = clean(current.modelAnswer).slice(0,4000); else delete current.modelAnswer;
      /* قائمة إجابة نموذجية تحت سؤال مقالي («Classification of…?» ثم a/b/c
         كلها متظللة، أو a–e، أو تحت عنوان Revision) مش اختيارات: السؤال
         يدخل مقالي والقائمة ما تظهرش. الاختياري الحقيقي (واحد متظلل من
         أربعة، أو سطر Answer:) يفضل اختياري زي ما هو. */
      var tfEnd = current.text.match(/^(.*?)\s*[\(\[]\s*(true|false|t|f|yes|no|صح|صواب|نعم|خطأ|خطا|غلط|لا)\s*[\)\]]\s*$/i) ||
        current.text.match(/^(.*\S)\s+(True|False|صح|صواب|خطأ|خطا|غلط)\s*$/);
      if (tfEnd && kind !== "essay" && current.choices.length===0 && tfEnd[1].length>3) {
        current.text=tfEnd[1].trim(); current.choices=["True","False"]; current.correctIndex=/^(true|t|yes|صح|صواب|نعم)$/i.test(tfEnd[2])?0:1;
      }
      if (current.choices.length===0 && current.modelAnswer && /^(t|f|true|false|yes|no|صح|صواب|نعم|خطأ|خطا|غلط|لا)$/i.test(clean(current.modelAnswer))) {
        current.choices=["True","False"]; current.correctIndex=/^(t|true|yes|صح|صواب|نعم)$/i.test(clean(current.modelAnswer))?0:1; delete current.modelAnswer;
      }
      if (kind === "essay" && !current.modelAnswer && current.text.indexOf("\n") > 0) {
        var firstLine = current.text.split("\n")[0].trim();
        if (firstLine.length >= 3 && firstLine.length <= 90 && !/[,\-]$/.test(firstLine) &&
            !/\b(?:and|or|the|of|to|with)$/i.test(firstLine)) {
          current.modelAnswer = clean(current.text.slice(current.text.indexOf("\n") + 1)).slice(0, 4000);
          current.text = firstLine;
        }
      }
      var listPrompt = /^(?:(?:list|mention|enumerate|state|write)\s+(?:the\s+)?)?(?:classifications?|clinical\s+manifestations?|complications?|risk\s+factors?|types?\s+of|causes?\s+of|signs?\s+and\s+symptoms?|diagnostic\s+investigations?|non[-\s]?pharmacologic|interventions?|components?\s+of\s+management|advantages?\s+of|disadvantages?\s+of|steps?\s+of|functions?\s+of|features?\s+of|properties\s+of|uses?\s+of|examples?\s+of|management\s+of|therapy\s+for)\b/i.test(current.text);
      var isEssayList = current.choices.length >= 2 && !hasAnswerLine &&
        (kind === "essayList" ||
         (markedCount >= 2 && markedCount * 2 > current.choices.length) ||
         (current.choices.length >= 5 && markedCount !== 1) ||
         (listPrompt && markedCount !== 1));
      if (current.text && isEssayList) {
        if (!current.modelAnswer) current.modelAnswer = current.choices.filter(Boolean).join("؛ ");
        current.type = "essay"; current.choices = []; current.correctIndex = -1;
        delete current.choiceLabels;
        questions.push(current);
      } else if (current.text && current.choices.length >= 2) {
        current.type = "objective";
        if (!current.sourceNumber) {
          current.sourceNumber = questions.length + skippedEssay + 1;
        }
        questions.push(current);
      } else if (current.text && wasExplicit &&
          (kind === "essay" || /^(?:define|discuss|describe|explain|list|mention|compare|contrast|differentiate|enumerate|find|solve|calculate|determine|compute|derive|prove|draw|sketch|design|analy[sz]e|evaluate|obtain|show|verify|state|classify|what|why|how|when|where|which|briefly|illustrate|distinguish|give|name|outline|summari[sz]e|using|use|apply|for|given|refer|with|اشرح|ناقش|عرّف|عرف|اذكر|قارن|احسب|أوجد|اوجد|حل|ارسم|صمم|برهن|استنتج|بين|أثبت|اثبت)(?:\b|\s)/i.test(current.text) ||
           /\b(?:find|calculate|determine|obtain|compute|solve|derive|evaluate)\b/i.test(current.text.slice(0, 120)) ||
           /[؟?]\s*$/.test(current.text) || /_{3,}|\.{4,}/.test(current.text) ||
           /^(?:match|matching|وصّل|وصل|طابق)\b/i.test(current.text))) {
        /* المقالي يدخل بمجال إجابة بس، من غير إجابة جاهزة ولا درجة اختياري */
        current.type = "essay"; current.choices = []; current.correctIndex = -1;
        delete current.choiceLabels;
        var marks = current.text.match(/\((\d+)\s*marks?\)/i);
        if (marks) current.marks = parseInt(marks[1], 10);
        questions.push(current);
      } else if (current.text && wasExplicit) { skippedEssay++; if(current.sourceNumber) tfCandidates.push({text:current.text,choices:["True","False"],type:"objective",correctIndex:-1,sourceNumber:current.sourceNumber,number:current.sourceNumber,section:current.section}); }
      current = null;
    }
    function newQuestion(qtext, sourceNumber) {
      pushCurrent(); inEssayAnswer = false;
      current = { text: clean(String(qtext||"").replace(/^\s*(?:q|question|سؤال)\s*[:：\-]\s*/i, "")), choices: [], choiceLabels: [], correctIndex: -1, markedIndices: {},
                  explicit: true, sourceNumber: sourceNumber || 0, section: currentSection, kind: sectionKind, modelAnswer: "", crossedIndices: {} };
      if (pendingEssayMarks) { current.marks = pendingEssayMarks; pendingEssayMarks = 0; }
      /* سؤال Q: مقالي: (a)/(b) أجزاء سؤال مش اختيارات */
      var inline = /^\s*(?:q|question|سؤال)\s*[:：]/i.test(qtext) ||
        /^\s*[a-hA-H]\s*[\).]\s*(?:find|calculate|determine|how|what|obtain|compute)/i.test(qtext)
        ? null : splitInlineChoices(qtext);
      if (inline && inline.length >= 2) {
        // السؤال نفسه قبل أول اختيار
        var firstAt = qtext.search(/(?:^|\s)[\uE001✓✔☑✅]?\s*[\(\[]?\s*[أاaA]\s*[\)\]\.\-:：]\s*/);
        if (firstAt > 3) {
          current.text = clean(qtext.slice(0, firstAt));
          inline.forEach(function (c) {
            current.choices[c.index] = c.text;
            current.choiceLabels[c.index] = c.label || "";
            if (c.marked) { current.correctIndex = c.index; current.markedIndices[c.index] = true; }
          });
        }
      }
    }

    function isQuestionLike(line) {
      return /[؟?]\s*$/.test(line) ||
        /^(?:what|which|when|where|why|how|find|solve|calculate|determine|explain|discuss|choose|select|ما|ماذا|كم|اشرح|ناقش|احسب|أوجد|اختر)\b/i.test(line);
    }
    /* أول اختيار قادم خلال أسطر قليلة: لو حرفُه تالٍ لاختيارات السؤال الحالي
       (c بعد b مثلًا) فالسطر الحالي تكملة اختيار، لا سؤال جديد. هذا مهم في
       PDF الرياضيات حيث تتخلل الاختيارات أسطر كسور مثل dx أو أرقام علوية. */
    function nextNonBlank(from, count) {
      var out = [];
      for (var j = from + 1; j < lines.length && out.length < count; j++)
        if (lines[j]) out.push(lines[j]);
      return out;
    }
    function nextChoiceIndex(from) {
      var aheadLines = nextNonBlank(from, 4);
      for (var j = 0; j < aheadLines.length; j++) {
        var ahead = aheadLines[j];
        if (FOOTER_RE.test(ahead) || SECTION_RE.test(ahead)) continue;
        if (KEY_HEADER_RE.test(ahead) || ANSWER_RE.test(ahead) ||
            QUESTION_RE.test(ahead) || QUESTION_WORD_RE.test(ahead)) return -1;
        var cm = ahead.match(CHOICE_RE);
        if (cm) return LETTER_TO_INDEX[String(cm[1]).toLowerCase()];
        var inl = splitInlineChoices(ahead);
        if (inl && inl.length >= 2) return 0;
      }
      return -1;
    }
    function nextIsNumberedQuestion(from) {
      var aheadLines = nextNonBlank(from, 3);
      for (var j = 0; j < aheadLines.length; j++) {
        if (FOOTER_RE.test(aheadLines[j]) || SECTION_RE.test(aheadLines[j])) continue;
        return QUESTION_RE.test(aheadLines[j]) || QUESTION_WORD_RE.test(aheadLines[j]);
      }
      return false;
    }
    function appendToLastChoice(line, sep) {
      var last = current.choices.length - 1;
      /* التظليل/علامة الصح قد تكون على سطر تكملة الاختيار (كسر رياضي مثلًا) */
      if (isMarked(line)) { current.correctIndex = last; if (current.markedIndices) current.markedIndices[last] = true; }
      current.choices[last] = clean((current.choices[last] || "") + (sep || "\n") + line);
    }

    /* تكملة اختيار ملفوف في عمودين: شمالها تكملة a/c ويمينها تكملة b/d،
       وبينهما تاب أو مسافات كبيرة من تخطيط PDF. من غير الفصل ده التكملتين
       بيتلزقوا في آخر اختيار ويبوّظوه. */
    function appendColumnWrap(line) {
      if (!current || current.choices.length < 2) return false;
      var parts = line.split(/\t|\s{3,}/).map(function (x) { return clean(x); }).filter(Boolean);
      if (parts.length === 1) {
        /* تكملة عمود شمال لوحدها (يمينها فاضي): الاختيار قبل الأخير
           ناقص (بينتهي بـthe/than/فاصلة) والأخير كامل، فهي بتاعته هو */
        var incomplete = /(?:\b(?:a|an|the|of|to|and|or|than|with|for|by|in|on|at|from|into|over|under|between),?|[,\-])$/i;
        var prevChoice = current.choices[current.choices.length - 2] || "";
        var lastChoice = current.choices[current.choices.length - 1] || "";
        if (incomplete.test(prevChoice) && !incomplete.test(lastChoice) &&
            !CHOICE_RE.test(line) && !QUESTION_RE.test(line)) {
          current.choices[current.choices.length - 2] = /-$/.test(prevChoice)
            ? prevChoice + parts[0] : clean(prevChoice + " " + parts[0]);
          return true;
        }
        return false;
      }
      if (parts.length !== 2) return false;
      var left = current.choices.length - 2, right = current.choices.length - 1;
      [left, right].forEach(function (idx, k) {
        var prev = current.choices[idx] || "";
        current.choices[idx] = /-$/.test(prev)
          ? prev + parts[k] : clean(prev + " " + parts[k]);
      });
      return true;
    }
    function flushTF() {
      if (!pendingTF) return;
      var m = pendingTF.text.match(/\b(True|False)\b/i);
      if (m) {
        var stmt = clean(pendingTF.text.replace(/\b(True|False)\b/i, " "));
        if (stmt.length > 3) {
          questions.push({ text: stmt, choices: ["True", "False"], type: "objective",
            correctIndex: /^true$/i.test(m[1]) ? 0 : 1,
            number: pendingTF.number || 0, section: currentSection });
        }
      }
      pendingTF = null;
    }
    var pendingBlank = 0, lineSep = "\n", pendingMarkIdx = -1;
    for (var li = 0; li < lines.length; li++) {
      if (!lines[li]) { pendingBlank = Math.min(pendingBlank + 1, 2); continue; }
      lineSep = "\n".repeat(1 + pendingBlank); pendingBlank = 0;
      var line = lines[li].replace(/^\|\s*/, "").replace(/([a-hA-H])¢\)/g, "$1)").replace(/(^|\s)[©¢]\)/g, "$1c)").replace(/^Al\./, "A1.");
      if (isInstitutionLine(line)) continue;
      line = stripPageFurniture(line);
      if (!line) continue;
      if (/^[-_—–=·.\s]{8,}$/.test(line)) { /* سطر نقط/شرطات بين الحاجات: يفضل في مكانه بالظبط */
        if (current && current.choices.length) appendToLastChoice(line, lineSep);
        else if (current) current.text = clean(current.text + lineSep + line);
        continue;
      }
      if (/^(?:[\w'’\-]+(?:\s+[\w'’\-]+){0,5}\s+)?Sheet$/i.test(line) && line.split(/\s+/).length<=6) continue;
      if (/^\d{1,4}$/.test(line)) continue; /* رقم صفحة لوحده */
      if (/^\d+\s*\|\s*P\s*a\s*g\s*e$/i.test(line)) continue; /* تذييل صفحة */
      if (/^LECTURE\s+\d+\s+OF\s+\d+/i.test(line)) { pushCurrent(); flushTF(); sectionKind = ""; continue; }
      if (/^\d+\s*MCQ\b/i.test(line) || /^Lecture\s+\d+\b.*\bMCQ\b/i.test(line)) continue;
      if (/^Contents\b/i.test(line) || /^Lectures\s+MCQ\b/i.test(line)) continue;
      /* عنوان الملف نفسه («Lecture 10 — Model Answer Key») مش مفتاح إجابات
         في آخر الملف؛ لو اعتبرناه مفتاحًا الملف كله بيضيع. */
      if (KEY_HEADER_RE.test(line) && line.length < 100 &&
          !/lecture|sheet|questions?\s*\+|model answers\b/i.test(line) &&
          (/^(?:final\s+)?(?:answer|solutions?)\s*key\b/i.test(line) ||
           /^(?:مفتاح|نموذج)\s*الإجاب/i.test(line) ||
           /^Q#\s+Choice/i.test(line) || /الإجابات\s*الصحيحة\s*[:：]?$/i.test(line))) {
        inKey = true; var keyRest=line.replace(/^.*?answer\s*key\s*[:：]?\s*/i,''); if(keyRest&&keyRest!==line)keyLines.push(keyRest); continue;
      }
      if (inKey) {
        if (/^\s*\d{1,4}\s*[\).]\s*(?:q|question|سؤال)\s*[:：]/i.test(line)) inKey = false;
        else { keyLines.push(line); continue; }
      }
      if (FOOTER_RE.test(line)) continue;
      if (/^.+\|.+\t\s*\d{1,4}\s*$/.test(line)) continue; /* تذييل: عنوان | اسم بنك \t رقم صفحة */
      if (/^revision\s*[:：]?$/i.test(stripMarks(line))) {
        /* قسم Revision: أسئلة مقالية والقوائم اللي تحتها إجابات نموذجية */
        pushCurrent(); flushTF(); inEssayAnswer = false;
        currentSection = "Revision"; sectionKind = "essayList"; justSection = false;
        continue;
      }
      if (isSectionHeaderLine(line)) {
        /* عنوان متسرب في نص سؤال اختياري (بين اختياراته): يتخطى بس،
           والاختيار الحقيقي اللي بعده يكمل السؤال نفسه */
        if (current && current.choices.length &&
            !/essay\s+writing|composition/i.test(line) &&
            nextNonBlank(li, 2).some(function (n) {
              return n && (CHOICE_RE.test(n) || splitInlineChoices(n));
            })) continue;
        pushCurrent(); flushTF(); inEssayAnswer = false;
        currentSection = stripMarks(line); justSection = true;
        sectionKind = /essay\s+writing|composition|^writing$/i.test(line) ? "essayWriting"
          : /definitions?|list\s+questions?|correct\s+the\s+false|short\s+notes?|تعريفات/i.test(line) ? "essay"
          : /true.*false.*questions?|\(\s*t\s*\/\s*f\s*\)/i.test(line) ? "tf"
          : /mcqs?|multiple\s*choice|true\s*(?:&|and|\/)\s*false/i.test(line) ? "mcq"
          : /essay|short answer/i.test(line) ? "essay"
          : /true/i.test(line) ? "tf" : "mcq";
        continue;
      }
      if (SECTION_RE.test(line)) {
        pushCurrent(); flushTF(); inEssayAnswer = false;
        currentSection = stripMarks(line); justSection = true;
        sectionKind = /essay\s+writing|composition/i.test(line) ? "essayWriting"
          : /mcqs?|multiple\s*choice/i.test(line) ? "mcq"
          : /essay|short answer|مقال/i.test(line) ? "essay"
          : /true\s*(?:\/|or|and|&)?\s*false/i.test(line) ? "tf"
          : /multiple\s*choice|mcqs?/i.test(line) ? "mcq" : "";
        continue;
      }
      if (/^No\.?\s+Statement\s+Answer/i.test(line)) { sectionKind = "tf"; continue; }
      if (sectionKind === "tf" && QUESTION_RE.test(line) &&
          !/\b(?:true|false)\b/i.test(line)) {
        var looksMcq = false, choiceAhead = 0;
        nextNonBlank(li, 3).forEach(function (aheadLine) {
          if (splitInlineChoices(aheadLine)) looksMcq = true;
          else if (CHOICE_RE.test(aheadLine)) choiceAhead++;
        });
        if (choiceAhead >= 2) looksMcq = true;
        if (looksMcq) { flushTF(); sectionKind = "mcq"; }
      }
      if (sectionKind === "tf") {
        var tfm = line.match(/^(?:[A-Za-z]?(\d{1,3})\s*[\).\-:]\s*|[A-Za-z]?(\d{1,3})\s+|[a-z]\s+)(.+)$/);
        if (tfm) { if (!tfm[1]) tfm[1] = tfm[2]; tfm[2] = tfm[3]; }
        if (tfm && tfm[2].length > 3 && !CHOICE_RE.test(line)) {
          flushTF();
          pendingTF = { number: tfm[1] ? parseInt(tfm[1], 10) : 0, text: tfm[2] };
        } else if (pendingTF) {
          pendingTF.text = clean(pendingTF.text + lineSep + line);
        }
        continue;
      }
      var ansHead = line.match(/^(?:Answer|Solution|Model answer)\s*[:：]\s*(.*)$/i);
      if (ansHead && current && (sectionKind === "essay" || !current.choices.length ||
          (current.qStyle && (ansHead[1].length === 0 || ansHead[1].length > 25)))) {
        /* سؤال Q: مقالي وإجابته النموذجية بعده: أجزاء (a)/(b) في نص السؤال
           مش اختيارات، والإجابة والترجمة ما يدخلوش الامتحان */
        if (current.qStyle) { current.kind = "essay"; current.choices = []; current.choiceLabels = []; }
        if (ansHead[1]) current.modelAnswer = clean((current.modelAnswer||"") + " " + stripMarks(ansHead[1]));
        inEssayAnswer = true; continue;
      }
      if (inEssayAnswer) {
        /* ترقيم الشيتات ممكن ينقص رقم أو يكرره (Sheet 7: مفيش 12 و14 مكررة):
           أي سؤال Q: مرقّم أو عنوان PART ينهي إجابة اللي قبله. */
        var isNextQ = QUESTION_RE.test(line) || QUESTION_NOSIGN_RE.test(line) || /^\s*\d{1,4}\s*[\).]\s*(?:q|question|سؤال)\s*[:：]/i.test(line) ||
          SECTION_RE.test(line) || isSectionHeaderLine(line) ||
          (sectionKind === "essayWriting" && CHOICE_RE.test(line) &&
           LETTER_TO_INDEX[String(line.match(CHOICE_RE)[1]).toLowerCase()] <= 3);
        if (!isNextQ) {
          if (current) current.modelAnswer = clean((current.modelAnswer||"") + lineSep + stripMarks(line)).slice(0,4000);
          continue;
        }
        inEssayAnswer = false;
      }
      if (sectionKind === "essay" && current && !current.choices.length &&
          !QUESTION_RE.test(line) && !CHOICE_RE.test(line) &&
          (/^correction\s*[:：]/i.test(line) || /^[●•·▪▸►★]\s+\S/.test(line) ||
           /^\d{1,2}\s*[\).]\s+\S/.test(line) && current.modelAnswer ||
           (/[.:؟?]$/.test(current.text.trim()) && !/^[a-z]/.test(line) &&
            /^(?:define|list|state|mention|correct|explain|discuss|describe|what|why|how)/i.test(current.text)))) {
        /* قسم تعريفات/قوائم/تصحيح: اللي بعد السؤال إجابة نموذجية،
           تتحفظ للملخص والشرح وما تظهرش في نص السؤال */
        current.modelAnswer = clean((current.modelAnswer || "") + lineSep +
          stripMarks(line.replace(/^[●•·▪▸►★]\s+/, "").replace(/^correction\s*[:：]\s*/i, ""))).slice(0, 4000);
        inEssayAnswer = true; continue;
      }
      if (justSection && sectionKind !== "essayWriting" && line.length < 60 && line.indexOf("\t") < 0 &&
          !QUESTION_RE.test(line) && !QUESTION_WORD_RE.test(line) &&
          !CHOICE_RE.test(line)) {
        currentSection = clean(currentSection + " " + stripMarks(line));
        continue;
      }
      justSection = false;

      if (/^[✓✔☑✅\s]+$/.test(line) && current) {
        /* علامة صح لوحدها في سطر: بتاعة الاختيار اللي جاي لو اللي بعده
           اختيار، وبتاعة آخر اختيار لو اللي بعده تكملة ملفوفة */
        var afterMark = nextNonBlank(li, 1)[0] || "";
        if (CHOICE_RE.test(afterMark) || splitInlineChoices(afterMark)) pendingMarkIdx = current.choices.length;
        else if (current.choices.length) { current.correctIndex = current.choices.length - 1; current.markedIndices[current.choices.length - 1] = true; }
        continue;
      }
      var correctionLine = line.match(/^(?:correction|التصحيح)\s*[:：]\s*(.+)$/i);
      if (correctionLine && current && current.choices.length >= 2) {
        /* تصحيح عبارة صح/غلط الخاطئة: إجابة نموذجية، مش تكملة لاختيار False */
        current.modelAnswer = clean((current.modelAnswer || "") + " " +
          stripMarks(correctionLine[1])).slice(0, 4000);
        continue;
      }
      var ans = line.match(ANSWER_RE);
      if (ans && current) { current.hasAnswerLine = true; if (!current.choices.length) current.modelAnswer = clean((current.modelAnswer||"") + " " + stripMarks(ans[1])); applyAnswerText(current, ans[1]); continue; }
      if (current && current.hasAnswerLine && current.choices.length >= 2 &&
          !QUESTION_RE.test(line) && !QUESTION_WORD_RE.test(line) &&
          !CHOICE_RE.test(line) && !isSectionHeaderLine(line) &&
          !SECTION_RE.test(line)) {
        /* تكملة نص «Correct answer: ...» الملفوفة شرح للإجابة،
           مش تكملة لآخر اختيار */
        current.modelAnswer = clean((current.modelAnswer || "") + " " +
          stripMarks(line)).slice(0, 4000);
        continue;
      }

      if (sectionKind === "essayWriting") {
        var promptM = line.match(CHOICE_RE);
        if (promptM && LETTER_TO_INDEX[String(promptM[1]).toLowerCase()] <= 3 &&
            promptM[3].length > 15) {
          /* A-/B-/C-/D- موضوعات مقال، والمقال النموذجي اللي بعدها إجابة
             ما تدخلش الامتحان ولا اختيارات السؤال اللي قبل القسم */
          newQuestion(promptM[3], 0);
          current.kind = "essay"; current.qStyle = true;
          if (/[؟?.]\s*$/.test(promptM[3]) && promptM[3].length > 60) inEssayAnswer = true;
          continue;
        }
        if (current && current.kind === "essay" && !inEssayAnswer) {
          current.text = clean(current.text + lineSep + line);
          if (/[؟?.]\s*$/.test(line)) inEssayAnswer = true;
          continue;
        }
        if (!current) continue; /* فقرة مقال نموذجي من غير موضوع */
      }

      if(/^(?:no\.?|#|رقم)?\s*\t?\s*(?:question|statement|السؤال|العبارة)\b.*\b(?:true|صح)\b.*\b(?:false|خطأ|غلط)\b/i.test(line)){ sectionKind="tableTF"; continue; }
      if(sectionKind==="tableTF" && line.indexOf("\t")>=0){
        var tcells=line.split("\t").map(function(c){return c.trim();});
        var tnum2=tcells[0].match(/^(\d{1,4})[\).]?$/); var tstart=tnum2?1:0;
        if(tcells[tstart] && tcells.length>tstart+1){
          newQuestion(tcells[tstart], tnum2?parseInt(tnum2[1],10):0);
          current.choices=["True","False"]; current.choiceLabels=["a)","b)"];
          tcells.slice(tstart+1).forEach(function(c,ci){ if(/[✓✔☑✅✗✘❌×]|^x$/i.test(c)||isMarked(c)) current.correctIndex=/[✗✘❌×]/i.test(c)?(ci===0?1:0):ci; });
          continue;
        }
      }
      /* جدول أعمدة: NO QUESTION A B C D أو رقم \t سؤال \t اختيار... */
      if(/^(?:\uE001?\s*(?:no\.?|#|رقم)\b[\s\t]*)?(?:\uE001?\s*pt\b[\s\t]*)?\uE001?\s*(?:question|السؤال)\b.*\bA\b.*\bB\b/i.test(line) || /^\uE001?\s*(?:question|السؤال)\s*\t/i.test(line)){ sectionKind="table"; continue; }
      if(line.indexOf("\t")>=0){
        var cells=line.split("\t").map(function(c){return c.trim();});
        while(cells.length && !cells[cells.length-1]) cells.pop();
        while(cells.length && !cells[0]) cells.shift();
        var tnum=cells.length&&cells[0].match(/^(\d{1,4})[\).]?$/);
        if(tnum && cells.length===2 && cells[1].length>8){
          /* صف جدول سؤاله موجود واختياراته مش في الملف أصلًا (MAT سؤال 43):
             يدخل مقالي برقمه بدل ما يضيع أو يتلزق في اللي قبله */
          newQuestion(cells[1], parseInt(tnum[1],10));
          current.kind="essay"; current.qStyle=true;
          continue;
        }
        if(cells.length>=4 && (tnum || sectionKind==="table")){
          var start=tnum?1:0;
          if(cells.length-start>=3){
            newQuestion(cells[start], tnum?parseInt(tnum[1],10):0);
            var tableCells=cells.slice(start+1,start+9);
            var tableAnswer=null;
            if(tableCells.length>=3 && /^[أإابجدهوزحa-hA-H1-8]$/.test(tableCells[tableCells.length-1])) tableAnswer=tableCells.pop();
            tableCells.forEach(function(c,ci){
              current.choices[ci]=cleanChoiceText(c); current.choiceLabels[ci]="abcdefgh"[ci]+")";
              if(isMarked(c)){current.correctIndex=ci;current.markedIndices[ci]=true;}
              if(isCrossed(c))current.crossedIndices[ci]=true;
            });
            if(tableAnswer) applyAnswerText(current, tableAnswer);
            continue;
          }
        }
        if(sectionKind==="table" && current && cells.length>=2){
          /* تكملة خلايا ملفوفة: كل خلية تكمل عمودها */
          cells.forEach(function(c,ci){
            if(ci===0) current.text=clean(current.text+" "+stripMarks(c));
            else if(current.choices[ci-1]!=null) current.choices[ci-1]=clean(current.choices[ci-1]+" "+cleanChoiceText(c));
          });
          continue;
        }
      }
      if(current && !QUESTION_RE.test(line) && current.choices.length===2 && /^(true|false)$/i.test(current.choices[0]||"") && /[\(\[]\s*(true|false|صح|خطأ|غلط)\s*[\)\]]\s*$/i.test(line) && line.length>8){ newQuestion(line,0); continue; }
      if(current && !QUESTION_RE.test(line) && current.choices.length===0 && /[\(\[]\s*(true|false|صح|خطأ|غلط)\s*[\)\]]\s*$/i.test(current.text) && /[\(\[]\s*(true|false|صح|خطأ|غلط)\s*[\)\]]\s*$/i.test(line) && line.length>8){ newQuestion(line,0); continue; }
      var tfChoiceLine=line.match(/^\s*(?:[\uE001✓✔☑✅★☆✪✰✦◆◇■□▲△●○◉◎⬤•·▪▸►➤➜→»🟢+\-*#@~]|\*\*|__)?\s*[\(\[]?\s*(True|False|صح|خطأ|غلط)\s*[\)\]]?\s*(?:[✓✔☑✅★☆✪✰✦◆◇■□▲△●○◉◎⬤•·▪▸►➤➜→»🟢]|\*\*|__)?\s*$/i);
      if(tfChoiceLine && current && current.choices.length<2){
        var tfIdx=current.choices.length;
        current.choices[tfIdx]=/^(true|صح)$/i.test(tfChoiceLine[1])?"True":"False";
        current.choiceLabels[tfIdx]="abcdefgh"[tfIdx]+")";
        if(/[\uE001✓✔☑✅]|\*\*|__/.test(line)){current.correctIndex=tfIdx;current.markedIndices[tfIdx]=true;}
        continue;
      }
      var bulletChoice = line.match(/^[★☆✪✩✰✦✧❖✿❀♣♠♥♦●○◉◎◍⬤◐◑•·▪▫▸►▶▷◆◇■□▲△▼▽⬢⬣⬜⬛⚪⚫➢➣➤➥➔➙➜➛→⇒»›❯❱⟫🟢🟡🔴🔵🟠🟣🟤+\-*#@~]\s+(.+)$/);
      if (bulletChoice && current && sectionKind !== "essay" &&
          current.choices.length >= 2 && current.choices.length < 8 &&
          !/^(?:true|false|صح|خطأ|غلط)\b/i.test(bulletChoice[1])) {
        /* اختيار بلا حرف بعد اختيارات مرقّمة («★ Unsalted nuts» بعد c) */
        var bIdx = current.choices.length;
        current.choices[bIdx] = cleanChoiceText(bulletChoice[1]);
        current.choiceLabels[bIdx] = "abcdefgh"[bIdx] + ")";
        if (/[\uE001✓✔☑✅]|\*\*[^*]+\*\*|__[^_]+__/.test(line)) { current.correctIndex = bIdx; current.markedIndices[bIdx] = true; }
        continue;
      }
      var choice = line.match(CHOICE_RE);
      var inline = splitInlineChoices(line);
      if (inline && inline.length >= 2 && current && current.choices.length >= 2 &&
          !QUESTION_RE.test(line)) {
        var beforeInline = line.slice(0, line.search(/(?:^|\s)[\uE001✓✔☑✅]?\s*[\(\[]?\s*[أاaA]\s*[\)\]\.\-:：]\s*/)).trim();
        if ((beforeInline.length > 3 && /^(?:q|question|سؤال)\s*\d/i.test(beforeInline)) || (beforeInline.length > 10 && /[؟?]$|^(?:what|which|when|where|why|how|find|explain|define|list|ما|اشرح|احسب)/i.test(beforeInline))) {
          newQuestion(line, 0); continue;
        }
      }
      if (inline && inline.length >= 2 && current &&
          !QUESTION_RE.test(line)) {
        inline.forEach(function (c) {
          current.choices[c.index] = c.text;
          current.choiceLabels[c.index] = c.label || "";
          if (c.marked) { current.correctIndex = c.index; current.markedIndices[c.index] = true; }
        });
        continue;
      }
      if (choice && current && current.choices.length === 0 &&
          (!current.text || current.kind === "essay" || /^\([a-h]\)/i.test(current.text)) &&
          /^(?:find|calculate|determine|how|what|obtain|compute|solve)/i.test(choice[3])) {
        /* أجزاء مسألة (a)/(b)/(c) مش اختيارات: «4.» ثم a. Find… b. Find… */
        current.kind = "essay";
        current.text = clean((current.text ? current.text + " " : "") +
          "(" + String(choice[1]).toLowerCase() + ") " + stripMarks(choice[3]));
        continue;
      }
      if (choice && current && LETTER_TO_INDEX[String(choice[1]).toLowerCase()] != null &&
          LETTER_TO_INDEX[String(choice[1]).toLowerCase()] < current.choices.length &&
          current.choices[LETTER_TO_INDEX[String(choice[1]).toLowerCase()]] &&
          cleanChoiceText(choice[3]) !== cleanChoiceText(current.choices[LETTER_TO_INDEX[String(choice[1]).toLowerCase()]])) {
        /* حرف اختيار بيتكرر = اختيارات سؤال جديد ملزوق في اللي قبله.
           نص السؤال الجديد غالبًا اتلزق في آخر اختيار؛ نطلّعه منه. */
        var repeatIdx = LETTER_TO_INDEX[String(choice[1]).toLowerCase()];
        if (repeatIdx === 0 && current.choices.length >= 2) {
          var lastIdx = current.choices.length - 1;
          var lastText = current.choices[lastIdx] || "";
          var tailAt = -1, tm, tre = /[؟?]\s+(?=[A-Z\u0600-\u06FF])/g;
          while ((tm = tre.exec(lastText)) !== null) tailAt = tm.index + 2;
          var newText = "";
          if (tailAt > 3) { newText = lastText.slice(tailAt).trim(); current.choices[lastIdx] = lastText.slice(0, tailAt).trim(); }
          pushCurrent(); inEssayAnswer = false;
          newQuestion(newText || "سؤال", 0);
          current.choices[0] = cleanChoiceText(choice[3]);
          current.choiceLabels[0] = choice[1] + choice[2];
          if (isMarked(line)) { current.correctIndex = 0; current.markedIndices[0] = true; }
          if (isCrossed(line)) current.crossedIndices[0] = true;
          continue;
        }
        if (cleanChoiceText(choice[3]).length > 40) {
          pushCurrent(); inEssayAnswer = false;
          newQuestion(choice[3], 0);
          current.kind = "essay"; current.qStyle = true;
          continue;
        }
        /* تكرار قصير غير a: ما نكتبش فوق اختيار موجود */
        continue;
      }
      if (choice && current && LETTER_TO_INDEX[String(choice[1]).toLowerCase()] != null &&
          LETTER_TO_INDEX[String(choice[1]).toLowerCase()] <= current.choices.length + 1 &&
          current.choices.length < 8) {
        var idx = LETTER_TO_INDEX[String(choice[1]).toLowerCase()];
        current.choices[idx] = cleanChoiceText(choice[3]);
        current.choiceLabels[idx] = choice[1] + choice[2];
        if (isMarked(line) || pendingMarkIdx === idx) { current.correctIndex = idx; current.markedIndices[idx] = true; }
        if (pendingMarkIdx === idx) pendingMarkIdx = -1;
        if (isCrossed(line)) current.crossedIndices[idx] = true;
        continue;
      }

      var numChoice = line.match(/^\(?([1-8])\s*[\)\]]\s+(.+)$/);
      var romanChoice = line.match(/^(i{1,3}|iv|v|vi{1,3})\s*[\)\.]\s+(.+)$/i);
      var altIdx = numChoice ? +numChoice[1]-1 : romanChoice ? {i:0,ii:1,iii:2,iv:3,v:4,vi:5,vii:6,viii:7}[romanChoice[1].toLowerCase()] : -1;
      if (current && altIdx >= 0 && altIdx === current.choices.length && altIdx < 8 &&
          !(numChoice && current.sourceNumber && +numChoice[1] === current.sourceNumber + 1 &&
            (/[؟?:]\s*$/.test(numChoice[2]) || nextNonBlank(li, 3).some(function (n) { var cm = n.match(CHOICE_RE); return (cm && LETTER_TO_INDEX[String(cm[1]).toLowerCase()] === 0) || /^[★☆●◉◎⬤•·▪▸►]?\s*(?:True|False|صح|خطأ|غلط)\b/i.test(n); }))) &&
          (current.choices.length > 0 || /^(?:\(?2\s*[\)\]]|ii\s*[\)\.])\s+/i.test(lines[li+1]||""))) {
        current.choices[altIdx] = cleanChoiceText(numChoice ? numChoice[2] : romanChoice[2]);
        current.choiceLabels[altIdx] = "abcdefgh"[altIdx] + ")";
        if (isMarked(line)) { current.correctIndex = altIdx; current.markedIndices[altIdx] = true; }
        if (isCrossed(line)) current.crossedIndices[altIdx] = true;
        continue;
      }
      var qHead = line.match(/^\uE001?\s*Question\s*\((\d{1,3})\)\s*:\s*(.*)$/i);
      if (qHead) {
        var headRest = stripMarks(qHead[2] || "");
        var headMarks = headRest.match(/\((\d+)\s*marks?\)/i);
        var nextLine = nextNonBlank(li, 1)[0] || "";
        pushCurrent(); flushTF(); inEssayAnswer = false;
        currentSection = "Question (" + qHead[1] + ")";
        if (/choose|اختر/i.test(headRest) || QUESTION_RE.test(nextLine)) {
          sectionKind = "mcq"; pendingEssayMarks = 0;
        } else {
          /* سؤال مقالي بعنوان مرقّم والسؤال نفسه في السطر اللي بعده:
             «Question (2): (5 MARKS)» ثم «Using Nodal analysis…» */
          sectionKind = "essay";
          pendingEssayMarks = headMarks ? parseInt(headMarks[1], 10) : 0;
          var stmt = headRest.replace(/\(\d+\s*marks?\)/ig, "").trim();
          if (stmt.length > 10) newQuestion(stmt, 0);
        }
        continue;
      }
      var bareQ = line.match(/^\s*(\d{1,4})\s*[\).]\s*$/);
      if (bareQ) {
        /* «4.» لوحدها والأجزاء a/b/c في الأسطر اللي بعدها */
        newQuestion("", parseInt(bareQ[1], 10));
        current.kind = "essay"; current.qStyle = true;
        continue;
      }
      var qm = line.match(QUESTION_RE);
      if (qm && qm[2].length > 2) {
        /* عنوان قسم مرقّم والسؤال اللي بعده مرقّم من جديد (1.):
           «8. Norton's theorem» ثم «1. Find Norton…» — العنوان قسم */
        var afterHeading = (nextNonBlank(li, 1)[0] || "").match(QUESTION_RE);
        if (isTopicHeadingText(qm[2]) && afterHeading) {
          pushCurrent(); flushTF(); inEssayAnswer = false;
          currentSection = stripMarks(qm[2]); sectionKind = "";
          continue;
        }
        /* عنوان ملزوق في أول السؤال في نفس السطر:
           «8. Norton's theorem 1. Find Norton…» */
        var joined = qm[2].match(/^(.{3,70}?)\s+(\d{1,4})\s*[\).]\s+(.+)$/);
        if (joined && isTopicHeadingText(joined[1])) {
          pushCurrent(); flushTF(); inEssayAnswer = false;
          currentSection = stripMarks(joined[1]); sectionKind = "";
          newQuestion(joined[3], parseInt(joined[2], 10));
          continue;
        }
        /* عنوان قسم مرقّم («1. KVL & KCL») والسؤال اللي بعده بنفس الرقم:
           العنوان قسم مش سؤال، والسؤال الحقيقي هو اللي بعده */
        var nextQ = (nextNonBlank(li, 1)[0] || "").match(QUESTION_RE);
        if (nextQ && parseInt(nextQ[1], 10) === parseInt(qm[1], 10) &&
            isTopicHeadingText(qm[2])) {
          pushCurrent(); flushTF(); currentSection = stripMarks(qm[2]).replace(/^[:：\-\s]+/, "");
          sectionKind = ""; continue;
        }
        newQuestion(qm[2], parseInt(qm[1], 10));
        if (/^\s*(?:q|question|سؤال)\s*[:：]/i.test(qm[2])) current.qStyle = true;
        continue;
      }
      var qns = line.match(QUESTION_NOSIGN_RE);
      if (qns && qns[2].length > 2) { newQuestion(qns[2], parseInt(qns[1],10)); continue; }
      var ordQ = line.match(/^السؤال\s+(الأول|الاول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر)\s*[:：\-]?\s*(.+)$/);
      if (ordQ) { var ordMap={"الأول":1,"الاول":1,"الثاني":2,"الثالث":3,"الرابع":4,"الخامس":5,"السادس":6,"السابع":7,"الثامن":8,"التاسع":9,"العاشر":10}; newQuestion(ordQ[2], ordMap[ordQ[1]]||0); continue; }
      var sm = line.match(QUESTION_WORD_RE);
      if (sm) {
        newQuestion(line.replace(/^(?:سؤال|question)\s*\d*\s*[:：\-]?\s*/i, ""),
                    sm[1] ? parseInt(sm[1], 10) : 0);
        continue;
      }
      if (!current && line.length > 3) { newQuestion(line); if (sectionKind !== "essay") current.explicit = false; continue; }
      if (current && current.choices.length === 0) {
        // تكملة نص السؤال أو اختيارات في نفس السطر
        var inl2 = splitInlineChoices(line);
        if (inl2 && inl2.length >= 2) {
          inl2.forEach(function (c) {
            current.choices[c.index] = c.text;
            current.choiceLabels[c.index] = c.label || "";
            if (c.marked) { current.correctIndex = c.index; current.markedIndices[c.index] = true; }
          });
        } else {
          current.text = clean(current.text + lineSep + line);
        }
        continue;
      }
      if (current && current.choices.length >= 4 && line.length > 80 &&
          nextChoiceIndex(li) < 0) {
        /* فقرة قراءة/مقال بعد سؤال مكتمل الاختيارات: مش تكملة اختيار */
        pushCurrent(); continue;
      }
      if (current && current.choices.length >= 1 && line.length > 0) {
        if (appendColumnWrap(line)) continue;
        var nxt = nextChoiceIndex(li);
        if (nxt > 0) { appendToLastChoice(line, lineSep); continue; }
        if (nxt === 0 && current.choices.length >= 2 &&
            (isQuestionLike(line) || line.length > 15)) { newQuestion(line); continue; }
        if (nextIsNumberedQuestion(li)) { appendToLastChoice(line, lineSep); continue; }
        if (current.choices.length >= 2 && isQuestionLike(line) && line.length > 20) {
          newQuestion(line); continue;
        }
        appendToLastChoice(line, lineSep);
      }
    }
    pushCurrent(); flushTF();

    if (keyLines.length) { parseAnswerKey(keyLines.join("\n"), questions);
      var tfKey={}, km, kre=/(?:^|\s)(\d{1,4})(?:\s*[\-:：\.\)]\s*|\s+)[\(\[]?\s*(true|false|t|f|yes|no|صح|خطأ|غلط)(?=$|[\s\)\]\.,;:])/gi;
      while((km=kre.exec(keyLines.join("\n")))!==null) tfKey[km[1]]=/^(true|t|yes|صح)$/i.test(km[2])?0:1;
      tfCandidates.forEach(function(c){ if(tfKey[c.sourceNumber]!=null){ c.correctIndex=tfKey[c.sourceNumber]; questions.push(c); } });
      questions.sort(function(a,b){return (a.sourceNumber||a.number||9999)-(b.sourceNumber||b.number||9999);});
    }
    var out = questions.filter(function (q) {
      return q.text && (q.type === "essay" || q.choices.length >= 2);
    });
    out.skippedEssay = skippedEssay;
    var nums=out.map(function(q){return q.sourceNumber||q.number||0;}).filter(Boolean);
    var seenN={}, dupN=[], missN=[];
    nums.forEach(function(n){ if(seenN[n]&&dupN.indexOf(n)<0)dupN.push(n); seenN[n]=1; });
    if(nums.length>=2 && nums.filter(function(n){return n===1;}).length<=1){ var mx=Math.max.apply(null,nums); if(mx<=1000) for(var nn=1;nn<=mx;nn++) if(!seenN[nn])missN.push(nn); }
    out.report={total:out.length,objective:out.filter(function(q){return q.type!=="essay";}).length,
      essay:out.filter(function(q){return q.type==="essay";}).length,
      withAnswer:out.filter(function(q){return q.type!=="essay"&&q.correctIndex>=0;}).length,
      missingAnswer:out.map(function(q,i){return q.type!=="essay"&&q.correctIndex<0?(q.sourceNumber||q.number||i+1):0;}).filter(Boolean),
      missingNumbers:missN,duplicateNumbers:dupN,mergedSplits:mergedSplitCount,skippedEssay:skippedEssay};
    out.essayCount = out.filter(function (q) { return q.type === "essay"; }).length;
    return out;
  }

  function parseDelimited(text) {
    var rows = [], row = [], cell = "", inQuotes = false, s = String(text || "");
    var delim = (s.split("\n")[0].match(/\t/g) || []).length >= 2 ? "\t" :
      ((s.split("\n")[0].match(/;/g) || []).length > (s.split("\n")[0].match(/,/g) || []).length ? ";" : ",");
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
        } else cell += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === delim) { row.push(cell); cell = ""; }
      else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (ch !== "\r") cell += ch;
    }
    row.push(cell); rows.push(row);
    return rows.map(function (r) { return r.map(clean); }).filter(function (r) { return r.some(Boolean); });
  }

  function rowsToQuestions(rows) {
    if (!rows || !rows.length) return [];
    var header = rows[0].map(function (h) { return h.toLowerCase(); });
    var isHeader = header.some(function (h) { return /question|سؤال|choice|اختيار|answer|إجابة|اجابة/.test(h); });
    var data = isHeader ? rows.slice(1) : rows;
    var out = [];
    data.forEach(function (r) {
      var cells = r.filter(function (c) { return c !== ""; });
      if (cells.length < 3) return;
      var q = { text: stripMarks(cells[0]), choices: [], correctIndex: -1 };
      var last = cells[cells.length - 1];
      var answerCell = null;
      // آخر خلية إجابة لو حرف واحد أو تبدأ بـ"الإجابة"
      if (/^[أإابجدهوزحa-hA-H]$/.test(last) || ANSWER_RE.test(last)) {
        answerCell = last; cells = cells.slice(0, -1);
      }
      q.choices = cells.slice(1).map(function (c, i) {
        if (isMarked(c)) q.correctIndex = i;
        return stripMarks(c.replace(CHOICE_RE, "$3"));
      }).filter(Boolean);
      if (answerCell) {
        var m = answerCell.match(ANSWER_RE);
        applyAnswerText(q, m ? m[1] : answerCell);
      }
      if (q.text && q.choices.length >= 2) { q.type = "objective"; out.push(q); }
      else if (q.text) { q.type = "essay"; q.choices = []; q.correctIndex = -1; out.push(q); }
    });
    out.skippedEssay = out.skippedEssay || 0;
    return out;
  }

  function jsonToQuestions(data) {
    var arr = Array.isArray(data) ? data : (data.questions || data.items || []);
    var arr2 = arr.map(function (item) {
      var choices = item.choices || item.options || item.answers || [];
      var q = {
        text: stripMarks(item.text || item.question || item.title || ""),
        choices: choices.map(function (c) { return stripMarks(typeof c === "string" ? c : (c.text || c.label || "")); }).filter(Boolean),
        correctIndex: -1,
        type: item.type === "essay" ? "essay" : "objective"
      };
      if (Number(item.marks) > 0) q.marks = Number(item.marks);
      if (Number(item.number || item.sourceNumber) > 0) q.number = Number(item.number || item.sourceNumber);
      if (Array.isArray(item.choiceLabels)) q.choiceLabels = item.choiceLabels.map(String);
      if (item.section) q.section = stripMarks(item.section);
      if (item.modelAnswer || item.model_answer) q.modelAnswer = stripMarks(item.modelAnswer || item.model_answer).slice(0,4000);
      if (typeof item.correctIndex === "number") q.correctIndex = item.correctIndex;
      else if (typeof item.correct === "number") q.correctIndex = item.correct;
      else if (item.correctAnswer != null) applyAnswerText(q, String(item.correctAnswer));
      else if (item.answer != null) applyAnswerText(q, String(item.answer));
      choices.forEach(function (c, i) { if (c && typeof c === "object" && c.correct) q.correctIndex = i; });
      return q;
    });
    arr2.forEach(function (q) {
      if (q.type === "essay" || q.choices.length < 2) {
        q.type = "essay"; q.choices = []; q.correctIndex = -1;
      }
    });
    var out = arr2.filter(function (q) { return q.text; });
    out.skippedEssay = arr2.length - out.length;
    out.essayCount = out.filter(function (q) { return q.type === "essay"; }).length;
    return out;
  }

  /* ---------- كشف الإجابة المتظللة في PDF ----------
     التظليل قد يكون: مستطيل ملوّن مرسوم في محتوى الصفحة (زي ملف Math 3:
     أصفر 255,235,0 بشفافية)، أو تعليق Highlight من برنامج PDF، أو خط
     ملوّن تحت الإجابة، أو دائرة/مربع ملوّن حوالين الاختيار. نرجّع
     مستطيلات بإحداثيات الصفحة، وقارئ PDF يعلّم النص اللي جواها. */
  function isHighlightRgb(rgb, alpha) {
    if (!rgb) return false;
    var r = rgb[0], g = rgb[1], b = rgb[2];
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (r > 180 && g > 150 && b < 140 && r - b > 80 && g - b > 50) return true; // أصفر
    /* ألوان تظليل تانية (أخضر/سماوي/وردي) بشرط الشفافية عشان ما نلخبطش
       خلفيات وبانرات ملوّنة معتمة مع التظليل */
    if (alpha != null && alpha < 0.95 && mx > 170 && mx - mn > 70) return true;
    /* خلية إجابة ملوّنة معتمة (أخضر/أصفر/سماوي) في جدول بنك أسئلة */
    return mx > 120 && mx - mn > 55 && mn > 40;
  }
  function isMarkRgb(rgb) { // لون خط/دائرة: مشبع ومش رمادي/أسود
    if (!rgb) return false;
    var mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]);
    return mx > 90 && mx - mn > 60;
  }
  function colorArgsToRgb(a) {
    if (!a) return null;
    /* PDF.js قد يسلّم اللون مصفوفة أو كائنًا مفهرسًا {0:255,1:235,2:0} */
    var len = a.length != null ? a.length
      : (a[3] != null ? 4 : a[2] != null ? 3 : a[0] != null ? 1 : 0);
    if (!len) return null;
    var v = [];
    for (var i = 0; i < len; i++) v.push(a[i]);
    if (v.length === 3) {
      return v[0] <= 1 && v[1] <= 1 && v[2] <= 1
        ? [v[0] * 255, v[1] * 255, v[2] * 255] : v;
    }
    if (v.length === 4) { // CMYK
      var k = v[3] > 1 ? v[3] / 255 : v[3];
      return [0, 1, 2].map(function (i) {
        var c = v[i] > 1 ? v[i] / 255 : v[i];
        return 255 * (1 - c) * (1 - k);
      });
    }
    if (v.length === 1) { var g = v[0] <= 1 ? v[0] * 255 : v[0]; return [g, g, g]; }
    return null;
  }

  function pdfHighlightRects(fnArray, argsArray, OPS) {
    if (!fnArray || !OPS) return [];
    var ctm = [1, 0, 0, 1, 0, 0], stack = [];
    var fill = null, stroke = null, alpha = 1, path = null, out = [];
    function mul(m, n) { // m ثم n (اصطلاح PDF)
      return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
              m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
              m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
    }
    function apply(x, y) {
      return [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
    }
    function bbox(pts) {
      var tp = pts.map(function (p) { return apply(p[0], p[1]); });
      var xs = tp.map(function (p) { return p[0]; }), ys = tp.map(function (p) { return p[1]; });
      return { x1: Math.min.apply(null, xs), y1: Math.min.apply(null, ys),
               x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys) };
    }
    var FILL_OPS = [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke,
                    OPS.closeFillStroke, OPS.closeEOFillStroke];
    var STROKE_OPS = [OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke,
                      OPS.closeFillStroke, OPS.closeEOFillStroke];
    for (var i = 0; i < fnArray.length; i++) {
      var f = fnArray[i], a = argsArray[i];
      if (f === OPS.save) {
        stack.push({ ctm: ctm.slice(), fill: fill, stroke: stroke, alpha: alpha });
      } else if (f === OPS.restore) {
        var s = stack.pop();
        if (s) { ctm = s.ctm; fill = s.fill; stroke = s.stroke; alpha = s.alpha; }
      } else if (f === OPS.transform && a) {
        ctm = mul(a, ctm);
      } else if (f === OPS.setFillRGBColor || f === OPS.setFillColor ||
                 f === OPS.setFillColorN || f === OPS.setFillCMYKColor ||
                 f === OPS.setFillGray) {
        fill = colorArgsToRgb(a);
      } else if (f === OPS.setStrokeRGBColor || f === OPS.setStrokeColor ||
                 f === OPS.setStrokeColorN || f === OPS.setStrokeCMYKColor ||
                 f === OPS.setStrokeGray) {
        stroke = colorArgsToRgb(a);
      } else if (f === OPS.setGState && a && a[0]) {
        try {
          a[0].forEach(function (kv) { if (kv[0] === "ca") alpha = kv[1]; });
        } catch (e) { /* شكل غير متوقع: تجاهل */ }
      } else if (f === OPS.constructPath && a) {
        /* كل مستطيل/شكل فرعي لوحده: مسار واحد قد يحمل تظليل أسئلة كتير،
           ولو أخدنا حدوده كلها هنعلّم الصفحة كلها */
        var ops = a[0] || [], coords = a[1] || [], ci = 0, subs = [], pts = null;
        var take = function (n) { var r = coords.slice(ci, ci + n); ci += n; return r; };
        for (var oi = 0; oi < ops.length; oi++) {
          var op = ops[oi];
          if (op === OPS.rectangle) {
            var rc = take(4);
            subs.push([[rc[0], rc[1]], [rc[0] + rc[2], rc[1]],
                       [rc[0], rc[1] + rc[3]], [rc[0] + rc[2], rc[1] + rc[3]]]);
            pts = null;
          } else if (op === OPS.moveTo) {
            pts = [take(2)]; subs.push(pts);
          } else if (op === OPS.lineTo) {
            if (!pts) { pts = []; subs.push(pts); }
            pts.push(take(2));
          } else if (op === OPS.curveTo) {
            var c6 = take(6);
            if (!pts) { pts = []; subs.push(pts); }
            pts.push([c6[0], c6[1]], [c6[2], c6[3]], [c6[4], c6[5]]);
          } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
            var c4 = take(4);
            if (!pts) { pts = []; subs.push(pts); }
            pts.push([c4[0], c4[1]], [c4[2], c4[3]]);
          } else if (op === OPS.closePath) {
            pts = null;
          }
        }
        path = subs.filter(function (sub) { return sub.length; }).map(bbox);
      } else if (FILL_OPS.indexOf(f) >= 0 || STROKE_OPS.indexOf(f) >= 0) {
        if (path) {
          path.forEach(function (r) {
            var w = r.x2 - r.x1, h = r.y2 - r.y1;
            if (FILL_OPS.indexOf(f) >= 0 && isHighlightRgb(fill, alpha) &&
                w >= 8 && w <= 540 && h >= 4 && h <= 95) {
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "highlight" });
            } else if (FILL_OPS.indexOf(f) >= 0 && w >= 7 && h > 0 && h <= 2.2 &&
                       !isHighlightRgb(fill, alpha) && !isMarkRgb(fill)) {
              /* خط الكسر نفسه: مستطيل رفيع غامق بين البسط والمقام */
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "fraction" });
            } else if (FILL_OPS.indexOf(f) >= 0 && isMarkRgb(fill) &&
                       w >= 15 && h > 0 && h <= 3.5) {
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "underline" });
            } else if (STROKE_OPS.indexOf(f) >= 0 && w >= 7 && h <= 2.2) {
              /* تسطير مرسوم بخط (Word) بأي لون حتى الأسود: مرشح
                 تسطير/كسر، والتمييز بموضعه في pdfItemsToLines */
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2,
                         kind: isMarkRgb(stroke) ? "underline" : "fraction" });
            } else if (STROKE_OPS.indexOf(f) >= 0 && isMarkRgb(stroke) &&
                       w >= 25 && h >= 8 && h <= 50) {
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "circle" });
            }
          });
        }
        path = null;
      } else if (f === OPS.endPath || f === OPS.clip || f === OPS.eoClip) {
        path = null;
      }
    }
    return out;
  }

  /* تعليقات التظليل/الخط/الدائرة من برامج PDF (Acrobat وغيره) */
  /* مستطيلات الصور المضمّنة في صفحة PDF (رسمة دايرة/شكل/جدول):
     الصورة بتترسم في مربع الوحدة تحت مصفوفة التحويل الحالية */
  function pdfImageRects(fnArray, argsArray, OPS, pageW, pageH) {
    if (!fnArray || !OPS) return [];
    var ctm = [1, 0, 0, 1, 0, 0], stack = [], out = [];
    function mul(m, n) {
      return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
              m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
              m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
    }
    var IMG_OPS = [OPS.paintImageXObject, OPS.paintInlineImageXObject,
                   OPS.paintImageMaskXObject, OPS.paintJpegXObject].filter(function (x) { return x != null; });
    for (var i = 0; i < fnArray.length; i++) {
      var f = fnArray[i], a = argsArray[i];
      if (f === OPS.save) stack.push(ctm.slice());
      else if (f === OPS.restore) { var sv = stack.pop(); if (sv) ctm = sv; }
      else if (f === OPS.transform && a) ctm = mul(a, ctm);
      else if (IMG_OPS.indexOf(f) >= 0) {
        var pts = [[0,0],[1,0],[0,1],[1,1]].map(function (pt) {
          return [ctm[0]*pt[0] + ctm[2]*pt[1] + ctm[4],
                  ctm[1]*pt[0] + ctm[3]*pt[1] + ctm[5]];
        });
        var xs = pts.map(function (pt) { return pt[0]; });
        var ys = pts.map(function (pt) { return pt[1]; });
        var r = { x1: Math.min.apply(null, xs), y1: Math.min.apply(null, ys),
                  x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys) };
        var w = r.x2 - r.x1, h = r.y2 - r.y1;
        /* تجاهل أيقونات صغيرة وخلفية الصفحة الكاملة */
        if (w >= 40 && h >= 30 && !(pageW && pageH && w > pageW * 0.92 && h > pageH * 0.92)) out.push(r);
      }
    }
    return out;
  }

  /* صور الشكل بس: اللوجو في الترويسة أعلى الصفحة وأي صورة متكررة
     بنفس المكان في صفحات كتير (لوجو/علامة مائية) مش صورة سؤال.
     إحداثيات PDF أصلها أسفل الشمال، فأعلى الصفحة y كبير. */
  function filterFigureRects(rectsByPage, pageSizes) {
    var pages = Array.isArray(rectsByPage) ? rectsByPage : [];
    var sizes = Array.isArray(pageSizes) ? pageSizes : [];
    var seen = {};
    pages.forEach(function (rects) {
      var keys = {};
      (rects || []).forEach(function (r) {
        var k = [r.x1, r.y1, r.x2, r.y2].map(function (v) {
          return Math.round(v / 4);
        }).join(",");
        if (!keys[k]) { keys[k] = 1; seen[k] = (seen[k] || 0) + 1; }
      });
    });
    var repeatAt = Math.max(2, Math.ceil(pages.length / 2));
    return pages.map(function (rects, pi) {
      var pageH = sizes[pi] && sizes[pi].h ? sizes[pi].h : 0;
      return (rects || []).filter(function (r) {
        var k = [r.x1, r.y1, r.x2, r.y2].map(function (v) {
          return Math.round(v / 4);
        }).join(",");
        if (pages.length > 1 && seen[k] >= repeatAt) return false;
        if (pageH && r.y1 > pageH * 0.86) return false; /* ترويسة/لوجو */
        if (pageH && r.y2 < pageH * 0.045) return false; /* تذييل */
        return true;
      }).sort(function (a, b) {
        return (b.y2 - a.y2) || (a.x1 - b.x1); /* من فوق لتحت = ترتيب الملف */
      });
    });
  }
  /* كل صورة لأقرب سؤال فوقها في نفس الصفحة (الشكل بييجي تحت سؤاله)،
     ولو الصورة فوق أول سؤال تروح لأقرب سؤال تحتها. anchors: [{y, q}] */
  function assignFigureRects(rects, anchors) {
    var list = (anchors || []).filter(function (a) { return a && a.q; });
    if (!list.length) return [];
    return (rects || []).map(function (r) {
      var above = null, below = null;
      list.forEach(function (a) {
        var d = a.y - r.y2;
        if (d >= -6 && (!above || d < above.d)) above = { q: a.q, d: d };
        if (d < -6 && (!below || -d < below.d)) below = { q: a.q, d: -d };
      });
      var pick = above || below;
      return pick ? { q: pick.q, rect: r } : null;
    }).filter(Boolean);
  }

  /* إحالة حقيقية لشكل: كلمة كاملة بس، فـ paragraphs ما فيهاش graph
     وphotograph ما فيهاش graph، وإلا نقصّ نص الاختيارات كأنه رسمة */
  function isFigureReference(text) {
    return /\b(?:figure|fig\.|shown|diagram|graph|image|picture)\b|\bcircuit\s+(?:below|above|in\s+the\s+figure)\b|\bfollowing\s+circuit\b|الشكل|الصورة|الرسمة|المخطط|الدائرة\s+(?:التالية|الموضحة|المبينة)|الجدول\s+(?:التالي|الموضح)/i.test(String(text || ""));
  }

  function pdfAnnotationRects(annotations) {
    var out = [];
    (annotations || []).forEach(function (ann) {
      if (!ann || !/^(Highlight|Underline|Square|Circle)$/.test(ann.subtype || "")) return;
      var quads = ann.quadPoints;
      if (quads && quads.length >= 8) {
        for (var i = 0; i + 7 < quads.length; i += 8) {
          var xs = [quads[i], quads[i + 2], quads[i + 4], quads[i + 6]];
          var ys = [quads[i + 1], quads[i + 3], quads[i + 5], quads[i + 7]];
          out.push({ x1: Math.min.apply(null, xs), y1: Math.min.apply(null, ys),
                     x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys),
                     kind: "highlight" });
        }
      } else if (ann.rect && ann.rect.length === 4) {
        out.push({ x1: Math.min(ann.rect[0], ann.rect[2]),
                   y1: Math.min(ann.rect[1], ann.rect[3]),
                   x2: Math.max(ann.rect[0], ann.rect[2]),
                   y2: Math.max(ann.rect[1], ann.rect[3]), kind: "highlight" });
      }
    });
    return out;
  }

  /* هل عنصر النص ده جوه تظليل؟ item بصيغة PDF.js getTextContent */
  function isPdfItemHighlighted(item, rects) {
    if (!item || !rects || !rects.length || !String(item.str || "").trim()) return false;
    var x = item.transform[4], y = item.transform[5];
    var w = Math.max(item.width || 0, 1);
    return rects.some(function (r) {
      var overlap = Math.min(x + w, r.x2) - Math.max(x, r.x1);
      if (overlap < Math.min(w * 0.3, 6)) return false;
      if (r.kind === "underline") return y >= r.y2 - 2 && y <= r.y2 + 9;
      return y >= r.y1 - 2 && y <= r.y2 + 1;
    });
  }

  /* ---------- جدول أعمدة في PDF (بنك أسئلة NO | QUESTION | A | B | C | D) ----------
     ترتيب الأسطر بـy بس بيبوّظ الجدول: تكملة الاختيار الملفوفة فوق رقم
     السؤال وتحته، وحدود الخلايا بتتقرأ تسطير/كسور. هنا نعيد بناء الصف:
     رقم السؤال مرساة، وكل عنصر يروح لأقرب صف وعموده بمكانه الأفقي،
     ويطلع سطر واحد بالتابات. الإجابة الصح في بنوك كتير متعلمة بخط
     مختلف عن باقي الاختيارات (أو بتظليل/تسطير)، فنعلّمها بعلامة التظليل. */
  function pdfTableLines(items, markRects) {
    var raw = (items || []).filter(function (item) {
      return item && String(item.str || "").trim() && item.transform;
    }).map(function (item) {
      return { text: String(item.str).trim(), x: item.transform[4], y: item.transform[5],
        w: Math.max(item.width || 0, 0), font: item.fontName || "",
        marked: isPdfItemHighlighted(item, markRects || []) };
    });
    if (raw.length < 12) return null;
    var anchors = raw.filter(function (i) {
      return /^\d{1,3}$/.test(i.text) && i.x <= 70 && i.w <= 22;
    }).sort(function (a, b) { return b.y - a.y; });
    /* أرقام متسلسلة نازلة بمسافات صفوف حقيقية، مش أرقام صفحات/اختيارات */
    anchors = anchors.filter(function (a, idx) {
      if (!idx) return true;
      var prev = anchors[idx - 1];
      return prev.y - a.y >= 13 && +a.text > +prev.text && +a.text - +prev.text <= 3;
    });
    if (anchors.length < 2) return null;
    var anchorX = Math.max.apply(null, anchors.map(function (a) { return a.x; }));
    /* أعمدة الاختيارات: تجميع مراكز العناصر اللي يمين عمود السؤال */
    var topY = anchors[0].y + 22, bottomY = anchors[anchors.length - 1].y - 22;
    var right = raw.filter(function (i) {
      return i.x > anchorX + 280 && i.y <= topY && i.y >= bottomY;
    });
    var centers = [];
    right.map(function (i) { return i.x + i.w / 2; }).sort(function (a, b) { return a - b; })
      .forEach(function (c) {
        var last = centers[centers.length - 1];
        if (last && c - last.avg <= 46) { last.sum += c; last.n++; last.avg = last.sum / last.n; }
        else centers.push({ sum: c, n: 1, avg: c });
      });
    centers = centers.filter(function (c) { return c.n >= Math.max(2, anchors.length * 0.45); });
    /* أربع أعمدة اختيارات على الأقل: صفحات العمودين العادية (اختيارات
       a-d تحت السؤال ونص في عمود يمين) ما تتعرفش جدول بالغلط */
    if (centers.length < 4 || centers.length > 6) return null;
    for (var ci = 1; ci < centers.length; ci++) {
      var gap = centers[ci].avg - centers[ci - 1].avg;
      if (gap < 52 || gap > 150) return null;
    }
    var bounds = centers.slice(1).map(function (c, i) { return (centers[i].avg + c.avg) / 2; });
    var firstBound = centers[0].avg - 52;
    /* عمود السؤال: بداية ثابتة يمين الرقم وشمال أول اختيار */
    var qStarts = raw.filter(function (i) {
      return i.x > anchorX + 18 && i.x < firstBound - 60 && i.text.length > 8;
    }).map(function (i) { return Math.round(i.x / 6) * 6; });
    if (qStarts.length < anchors.length) return null;
    var qCount = {};
    qStarts.forEach(function (x) { qCount[x] = (qCount[x] || 0) + 1; });
    var questionX = +Object.keys(qCount).sort(function (a, b) { return qCount[b] - qCount[a]; })[0];
    function columnOf(i) {
      var center = i.x + i.w / 2;
      if (i.x >= questionX - 10 && center < firstBound) return 0;
      if (center < firstBound) return -1;
      for (var c = 0; c < bounds.length; c++) if (center < bounds[c]) return c + 1;
      return centers.length;
    }
    var rows = anchors.map(function (a) {
      return { num: a.text, y: a.y, cells: [], fonts: [], marked: [] };
    });
    var headings = [];
    /* توزيع أسطر كل عمود على الصفوف: رقم السؤال في نص الصف عموديًا،
       والخلية الملفوفة أسطرها فوق الرقم وتحته. أقرب رقم بيغلط لما الصف
       اللي بعده طويل (تكملته توصل لفوق وتتلزق في اللي قبله: MAT أسئلة
       26/27 و29/30 و44/45). الحل: كل عمود يتقسم مقاطع متتالية للصفوف
       بالترتيب، والمقطع الصح مركزه عند رقم سؤاله. */
    var yTop = anchors[0].y + 48, yBottom = anchors[anchors.length - 1].y - 48;
    var byCol = {};
    raw.forEach(function (i) {
      if (anchors.indexOf(i) >= 0) return;
      if (/^(?:no|pt|question|a|b|c|d|e|f)$/i.test(i.text) && i.y > anchors[0].y + 12) return;
      if (i.y > yTop || i.y < yBottom) return;
      var col = columnOf(i);
      if (col < 0) {
        if (/^(?:quiz|midterm|final|section|part)\b/i.test(i.text)) {
          headings.push({ y: i.y, text: i.text });
        }
        return;
      }
      (byCol[col] = byCol[col] || []).push(i);
    });
    Object.keys(byCol).forEach(function (colKey) {
      var col = +colKey;
      var items = byCol[colKey].slice().sort(function (a, b) {
        return Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x;
      });
      var units = [];
      items.forEach(function (i) {
        var last = units[units.length - 1];
        if (last && Math.abs(last.y - i.y) <= 3) last.items.push(i);
        else units.push({ y: i.y, items: [i] });
      });
      var R = rows.length, U = units.length;
      /* DP مع تخطي: سطر ترويسة/تذييل/تنبيه داخل نطاق الصفحة ما يزحش
         التوزيع كله؛ تخطيه أرخص من لزقه في خلية غلط */
      var dp = [], prev = [];
      for (var r = 0; r <= R; r++) { dp.push(new Array(U + 1).fill(Infinity)); prev.push(new Array(U + 1).fill(null)); }
      dp[0][0] = 0;
      for (var ri = 0; ri <= R; ri++) {
        for (var u = 0; u <= U; u++) {
          if (!isFinite(dp[ri][u])) continue;
          if (u < U && dp[ri][u] + 26 < dp[ri][u + 1]) {
            dp[ri][u + 1] = dp[ri][u] + 26; prev[ri][u + 1] = { r: ri, u: u, k: -1 };
          }
          if (ri >= R) continue;
          for (var k = 0; k <= 8 && u + k <= U; k++) {
            var cost;
            if (!k) cost = col === 0 ? 400 : 18;
            else {
              var seg = units.slice(u, u + k);
              var center = (seg[0].y + seg[seg.length - 1].y) / 2;
              var nearest = Math.min.apply(null, seg.map(function (x) { return Math.abs(x.y - rows[ri].y); }));
              var far = Math.max.apply(null, seg.map(function (x) { return Math.abs(x.y - rows[ri].y); }));
              var span = seg[0].y - seg[seg.length - 1].y;
              cost = Math.abs(center - rows[ri].y) * 3 + nearest + (far > 62 ? 400 : 0) +
                Math.max(0, span - (k - 1) * 19) * 2;
            }
            if (dp[ri][u] + cost < dp[ri + 1][u + k]) {
              dp[ri + 1][u + k] = dp[ri][u] + cost;
              prev[ri + 1][u + k] = { r: ri, u: u, k: k };
            }
          }
        }
      }
      if (!isFinite(dp[R][U])) return;
      var cr = R, cu = U;
      while (cr > 0 || cu > 0) {
        var step = prev[cr][cu];
        if (!step) break;
        if (step.k > 0) {
          var cell = [];
          units.slice(step.u, step.u + step.k).forEach(function (unit) { cell = cell.concat(unit.items); });
          if (cell.length) rows[step.r].cells[col] = cell;
        }
        cr = step.r; cu = step.u;
      }
    });
    /* صف حقيقي: سؤال واختيارين على الأقل؛ غير كده مش جدول أسئلة */
    var good = rows.filter(function (r) {
      var filled = 0;
      for (var c = 1; c <= centers.length; c++) if (r.cells[c] && r.cells[c].length) filled++;
      return r.cells[0] && r.cells[0].length &&
        (filled >= 2 || cellText(r.cells[0]).length > 10);
    });
    if (good.length < anchors.length * 0.8 || good.length < 2) return null;
    function cellText(cell) {
      return (cell || []).slice().sort(function (a, b) {
        return Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x;
      }).map(function (i) { return i.text; }).join(" ").replace(/\s+/g, " ").trim();
    }
    function cellFont(cell) {
      var counts = {};
      (cell || []).forEach(function (i) { counts[i.font] = (counts[i.font] || 0) + i.text.length; });
      return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0] || "";
    }
    /* خط الإجابة الصح = الخط الأقلية بين خلايا الاختيارات في الصفحة */
    var fontCells = {};
    good.forEach(function (r) {
      for (var c = 1; c <= centers.length; c++) {
        if (r.cells[c] && r.cells[c].length) {
          var f = cellFont(r.cells[c]);
          fontCells[f] = (fontCells[f] || 0) + 1;
        }
      }
    });
    var fonts = Object.keys(fontCells).sort(function (a, b) { return fontCells[a] - fontCells[b]; });
    var answerFont = fonts.length >= 2 && fontCells[fonts[0]] * 2 < fontCells[fonts[fonts.length - 1]]
      ? fonts[0] : "";
    var out = [];
    good.forEach(function (r) {
      headings.filter(function (h) { return h.y > r.y + 4; })
        .sort(function (a, b) { return b.y - a.y; })
        .forEach(function (h) { out.push(h.text); headings.splice(headings.indexOf(h), 1); });
      var choices = [], markedAt = -1, fontAt = -1;
      for (var c = 1; c <= centers.length; c++) {
        var cell = r.cells[c] || [];
        choices.push(cellText(cell) || "—");
        if (cell.some(function (i) { return i.marked; })) {
          if (markedAt >= 0) markedAt = -2; else markedAt = c - 1;
        }
        if (answerFont && cell.length && cellFont(cell) === answerFont) {
          if (fontAt >= 0) fontAt = -2; else fontAt = c - 1;
        }
      }
      while (choices.length > 2 && choices[choices.length - 1] === "—") choices.pop();
      if (choices.every(function (t) { return t === "—"; })) {
        out.push([r.num, cellText(r.cells[0])].join("\t"));
        return;
      }
      /* حدود خلايا الجدول بتتقرأ تسطير، فخط الإجابة أصدق من العلامة هنا */
      var answerAt = fontAt >= 0 ? fontAt : markedAt;
      if (answerAt >= choices.length) answerAt = -1;
      out.push([r.num, cellText(r.cells[0])].concat(choices.map(function (t, ci) {
        return (ci === answerAt ? HIGHLIGHT_MARK : "") + t;
      })).join("\t"));
    });
    return out;
  }

  /* ---------- إعادة بناء أسطر PDF بالرياضيات زي الملف ----------
     PDF بيخزن الكسر بسطًا فوق مقام، والأس نصًا صغيرًا مرفوعًا. لو جمعنا
     النص بترتيب y بس، الكسر والأس يتفردوا ويتبهدلوا. هنا نرجّع البنية:
     \(\frac{dy}{dx}\) و x^{3} و e^{y} و y_{p}، مع مسافات الأصل. */
  function pdfItemsToLines(items, markRects) {
    var tableLines = pdfTableLines(items, markRects);
    if (tableLines) return tableLines;
    /* خط أسود رفيع تحت اختيار (إجابة معلّمة بالتسطير) شكله زي خط
       الكسر بالضبط. الفرق: التسطير تحته مفيش نص، وخط الكسر تحته
       مقام. نعيد تصنيفه قبل تعليم النص. */
    var rects = (markRects || []).map(function (r) {
      if (!r || r.kind !== "fraction") return r;
      var w = r.x2 - r.x1;
      if (w < 7 || w > 240) return r;
      var above = false, below = false, aboveH = 0;
      (items || []).forEach(function (item) {
        if (!item || !String(item.str || "").trim()) return;
        var x = item.transform[4], y = item.transform[5];
        var h = item.height || Math.abs(item.transform[3]) || 10;
        var overlap = Math.min(x + Math.max(item.width || 0, 1), r.x2) - Math.max(x, r.x1);
        if (overlap < 4) return;
        if (y >= r.y2 - 1 && y <= r.y2 + 10) { above = true; aboveH = Math.max(aboveH, h); }
      });
      (items || []).forEach(function (item) {
        if (!item || !String(item.str || "").trim()) return;
        var x = item.transform[4], y = item.transform[5];
        var h = item.height || Math.abs(item.transform[3]) || 10;
        var overlap = Math.min(x + Math.max(item.width || 0, 1), r.x2) - Math.max(x, r.x1);
        if (overlap < 4) return;
        /* المقام نص صغير تحت خط الكسر مباشرة؛ الاختيار اللي تحت
           التسطير نص بحجم عادي وسطر كامل، فمش مقام */
        if (y >= r.y1 - 17 && y < r.y1 - 2 &&
            (h <= 10.5 || (aboveH && h < aboveH * 0.85))) below = true;
      });
      return above && !below
        ? { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "underline" } : r;
    });
    markRects = rects;
    var raw = (items || []).filter(function (item) {
      return item && String(item.str || "").trim();
    }).map(function (item) {
      return {
        text: String(item.str), x: item.transform[4], y: item.transform[5],
        w: Math.max(item.width || 0, 0), h: item.height || Math.abs(item.transform[3]) || 10,
        bold: /bold/i.test(item.fontName || ""), font: item.fontName || "",
        marked: isPdfItemHighlighted(item, markRects || [])
      };
    });
    if (!raw.length) return [];
    /* فراغ أكمل: خط تسطير مرسوم ومفيش نص فوقه («are ______, without»).
       النص المستخرج بيبقى مسافة فاضية فالفراغ بيضيع؛ نزرع ______ مكانه
       بالظبط على نفس سطر النص اللي حواليه. */
    (markRects || []).forEach(function (r) {
      if (!r || (r.kind !== "underline" && r.kind !== "fraction")) return;
      var w = r.x2 - r.x1;
      if (w < 18 || w > 300 || r.y2 - r.y1 > 4) return;
      var textAbove = raw.some(function (i) {
        var overlap = Math.min(i.x + Math.max(i.w, 1), r.x2) - Math.max(i.x, r.x1);
        return overlap > 4 && i.y >= r.y2 - 2 && i.y <= r.y2 + 10;
      });
      if (textAbove) return;
      var sameLine = raw.filter(function (i) { return i.y >= r.y2 - 4 && i.y <= r.y2 + 14; })
        .sort(function (a, b) { return Math.abs(a.y - (r.y2 + 2)) - Math.abs(b.y - (r.y2 + 2)); })[0];
      if (!sameLine) return;
      raw.push({ text: "_".repeat(Math.max(4, Math.min(24, Math.round(w / 6)))),
        x: r.x1, y: sameLine.y, w: w, h: sameLine.h, bold: false, marked: false });
    });

    function segmentText(seg) {
      var arabic = /[\u0600-\u06FF]/.test(seg.items.map(function (i) { return i.text; }).join(""));
      var tokens = seg.items.map(function (i) {
        return { text: i.text, x: i.x, x2: i.x + i.w };
      }).concat((seg.scripts || []).map(function (sc) {
        return { text: (sc.kind === "sub" ? "_{" : "^{") + segmentText(sc.seg) + "}",
                 x: sc.seg.x1, x2: sc.seg.x2, script: true };
      }));
      tokens.sort(function (a, b) { return arabic ? b.x - a.x : a.x - b.x; });
      var out = "", prev = null;
      tokens.forEach(function (tok) {
        if (prev && !tok.script) {
          var gap = arabic ? prev.x - tok.x2 : tok.x - prev.x2;
          if ((gap > 1.4 || (prev.script && /^[+\-−=]/.test(tok.text)) ||
               /_{2,}$/.test(out) && /^[A-Za-z\u0600-\u06FF]/.test(tok.text) ||
               /\S$/.test(out) && /^_{2,}/.test(tok.text)) &&
              !/\s$/.test(out) && !/^\s/.test(tok.text)) out += " ";
        }
        out += tok.text;
        prev = tok;
      });
      out = out.replace(/[ \t]+/g, " ").trim();
      return seg.bold && out ? "**" + out + "**" : out;
    }

    /* شرائط أفقية حسب خط الأساس، ثم مقاطع منفصلة بفجوة أفقية كبيرة */
    raw.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var bands = [];
    raw.forEach(function (item) {
      var band = bands.find(function (b) { return Math.abs(b.y - item.y) <= 2; });
      if (!band) { band = { y: item.y, items: [] }; bands.push(band); }
      band.items.push(item);
    });
    var segments = [];
    bands.forEach(function (band) {
      var sorted = band.items.slice().sort(function (a, b) { return a.x - b.x; });
      var group = [], prevEnd = null;
      function flush() {
        if (!group.length) return;
        segments.push({
          items: group, scripts: [],
          x1: Math.min.apply(null, group.map(function (i) { return i.x; })),
          x2: Math.max.apply(null, group.map(function (i) { return i.x + i.w; })),
          y: group.reduce(function (sum, i) { return sum + i.y; }, 0) / group.length,
          h: Math.max.apply(null, group.map(function (i) { return i.h; })),
          bold: group.some(function (i) { return i.bold && i.text.trim().length > 1; }),
          font: (function () { var fc = {}; group.forEach(function (i) { if (i.font) fc[i.font] = (fc[i.font] || 0) + i.text.trim().length; });
            return Object.keys(fc).sort(function (a, b) { return fc[b] - fc[a]; })[0] || ""; })(),
          marked: group.some(function (i) { return i.marked; })
        });
        group = [];
      }
      sorted.forEach(function (item) {
        var gap = prevEnd == null ? 0 : item.x - prevEnd;
        var intervening = gap > 3 && raw.some(function (other) {
          var center = other.x + other.w / 2;
          return Math.abs(other.y - band.y) > 2 && Math.abs(other.y - band.y) <= 13 &&
            center > prevEnd && center < item.x;
        });
        var bandHeight = Math.max.apply(null, band.items.map(function (i) { return i.h; }));
        if (prevEnd != null && (gap > 10 || (bandHeight <= 9.6 && gap > 5) || intervening)) flush();
        group.push(item);
        prevEnd = Math.max(prevEnd == null ? -Infinity : prevEnd, item.x + item.w);
      });
      flush();
    });
    segments.forEach(function (seg) { seg.width = seg.x2 - seg.x1; seg.center = (seg.x1 + seg.x2) / 2; });

    /* الأس العلوي/السفلي: نص أصغر مرفوع/منخفض قليلًا وملاصق لما قبله */
    var consumed = {};
    segments.forEach(function (seg, si) {
      if (seg.h > 9.35 || seg.width > 46) return;
      var best = null;
      segments.forEach(function (base, bi) {
        if (bi === si || consumed[bi]) return;
        var dy = seg.y - base.y;
        var kind = dy >= 2.4 && dy <= 5.6 ? "sup" : dy <= -2.4 && dy >= -5.6 ? "sub" : "";
        if (!kind || base.h < seg.h + 0.35) return;
        if (seg.x1 < base.x1 - 3 || seg.x1 > base.x2 + 9) return;
        var score = Math.abs(seg.x1 - base.x2) + Math.abs(Math.abs(dy) - 4.2);
        if (!best || score < best.score) best = { base: base, kind: kind, score: score };
      });
      if (best) {
        best.base.scripts.push({ seg: seg, kind: best.kind });
        best.base.x2 = Math.max(best.base.x2, seg.x2);
        best.base.width = best.base.x2 - best.base.x1;
        best.base.center = (best.base.x1 + best.base.x2) / 2;
        best.base.marked = best.base.marked || seg.marked;
        consumed[si] = true;
      }
    });
    segments = segments.filter(function (_, i) { return !consumed[i]; });

    /* الكسر: مقطع/مقاطع فوق مقطع/مقاطع، مركزهما متقارب، وخط الأساس
       في المنتصف. المقام مثل s^{2} + 16 قد يكون مقطعين متجاورين. */
    function segmentGroups() {
      var groups = [];
      segments.forEach(function (seg, i) {
        if (seg.h > 10.25 || seg.width > 230) return;
        var group = [seg], indexes = [i];
        groups.push({ segs: group.slice(), indexes: indexes.slice() });
        var next = segments.filter(function (other, oi) {
          return oi !== i && other.h <= 10.25 && Math.abs(other.y - seg.y) <= 2 &&
            other.x1 >= seg.x2 - 2 && other.x1 - seg.x2 <= 64;
        }).sort(function (a, b) { return a.x1 - b.x1; });
        var last = seg;
        for (var n = 0; n < next.length && group.length < 4; n++) {
          if (next[n].x1 - last.x2 > 18) break;
          group.push(next[n]); indexes.push(segments.indexOf(next[n])); last = next[n];
          if (last.x2 - seg.x1 > 230) break;
          groups.push({ segs: group.slice(), indexes: indexes.slice() });
        }
      });
      return groups.map(function (g) {
        g.x1 = Math.min.apply(null, g.segs.map(function (x) { return x.x1; }));
        g.x2 = Math.max.apply(null, g.segs.map(function (x) { return x.x2; }));
        g.y = g.segs[0].y;
        g.width = g.x2 - g.x1;
        g.center = (g.x1 + g.x2) / 2;
        g.text = g.segs.map(function (x, idx) {
          var text = segmentText(x).replace(/\*\*/g, "");
          return idx && (x.x1 - g.segs[idx - 1].x2 > 7 || /^[+\-−=]/.test(text))
            ? " " + text : text;
        }).join("");
        g.bold = g.segs.some(function (x) { return x.bold; });
        g.marked = g.segs.some(function (x) { return x.marked; });
        return g;
      });
    }
    var groups = segmentGroups(), pairs = [];
    groups.forEach(function (upper) {
      groups.forEach(function (lower) {
        var dy = upper.y - lower.y;
        if (dy < 10.5 || dy > 16.5) return;
        if (upper.indexes.some(function (i) { return lower.indexes.indexOf(i) >= 0; })) return;
        var centerDiff = Math.abs(upper.center - lower.center);
        if (centerDiff > Math.max(15, 0.7 * Math.max(upper.width, lower.width))) return;
        var overlap = Math.min(upper.x2, lower.x2) - Math.max(upper.x1, lower.x1);
        if (overlap < -8) return;
        var mid = (upper.y + lower.y) / 2;
        var hasBaseline = segments.some(function (seg, i) {
          return upper.indexes.indexOf(i) < 0 && lower.indexes.indexOf(i) < 0 &&
            Math.abs(seg.y - mid) <= 3.6;
        });
        /* خط كسر مرسوم فعلًا بين البسط والمقام هو الدليل الأقوى،
           وبيمنع ربط مقام اختيار ببسط الاختيار اللي بعده */
        var bar = (markRects || []).filter(function (r) {
          return r.kind === "fraction" && upper.y > r.y2 && lower.y < r.y1 &&
            upper.y - r.y2 <= 13 && r.y1 - lower.y <= 13 &&
            Math.min(upper.x2, r.x2) - Math.max(upper.x1, r.x1) > 2 &&
            Math.min(lower.x2, r.x2) - Math.max(lower.x1, r.x1) > 2;
        })[0];
        if (!bar && !hasBaseline) return;
        pairs.push({ upper: upper, lower: lower,
          score: (bar ? -100 : 0) + centerDiff * 2 + Math.abs(dy - 13) +
            (upper.segs.length + lower.segs.length) * 0.35 });
      });
    });
    pairs.sort(function (a, b) { return a.score - b.score; });
    var usedSeg = {}, fractions = [];
    pairs.forEach(function (pair) {
      var indexes = pair.upper.indexes.concat(pair.lower.indexes);
      if (indexes.some(function (i) { return usedSeg[i]; })) return;
      indexes.forEach(function (i) { usedSeg[i] = true; });
      fractions.push({
        items: [], scripts: [],
        text: "\\(\\frac{" + pair.upper.text + "}{" + pair.lower.text + "}\\)",
        x1: Math.min(pair.upper.x1, pair.lower.x1),
        x2: Math.max(pair.upper.x2, pair.lower.x2),
        y: (pair.upper.y + pair.lower.y) / 2, h: 10.5,
        bold: pair.upper.bold || pair.lower.bold,
        marked: pair.upper.marked || pair.lower.marked
      });
    });
    segments = segments.filter(function (_, i) { return !usedSeg[i]; }).concat(fractions);
    segments.forEach(function (seg) {
      seg.width = seg.x2 - seg.x1;
      seg.rendered = seg.text || segmentText(seg);
      if (seg.bold && seg.text && seg.rendered.indexOf("**") !== 0) {
        seg.rendered = "**" + seg.rendered + "**";
      }
    });

    /* تجميع المقاطع في أسطر بترتيب القراءة، LTR للإنجليزي وRTL للعربي */
    segments.sort(function (a, b) { return b.y - a.y || a.x1 - b.x1; });
    var lines = [];
    segments.forEach(function (seg) {
      var line = lines.find(function (l) { return Math.abs(l.y - seg.y) <= 3.2; });
      if (!line) { line = { y: seg.y, segs: [] }; lines.push(line); }
      line.segs.push(seg);
    });
    var renderedLines = lines.sort(function (a, b) { return b.y - a.y; }).map(function (line) {
      var joined = line.segs.map(function (s) { return s.rendered; }).join(" ");
      var arabicCount = (joined.match(/[\u0600-\u06FF]/g) || []).length;
      var latinCount = (joined.match(/[A-Za-z]/g) || []).length;
      var arabic = arabicCount > latinCount;
      line.segs.sort(function (a, b) { return arabic ? b.x1 - a.x1 : a.x1 - b.x1; });
      var out = "", prev = null;
      line.segs.forEach(function (seg) {
        if (prev) {
          var gap = arabic ? prev.x1 - seg.x2 : seg.x1 - prev.x2;
          if (gap > 28 && !/\s$/.test(out)) out += "\t";
          else if ((gap > 1.4 || /^[+\-−=]/.test(seg.rendered) ||
            /_{2,}$/.test(out) && /^[A-Za-z\u0600-\u06FF]/.test(seg.rendered) ||
            /\S$/.test(out) && /^_{2,}/.test(seg.rendered)) && !/\s$/.test(out)) out += " ";
        }
        /* العلامة مكانها عند المقطع المعلّم نفسه، مش أول السطر:
           سطر اختيارات واحد فيه (a)..(d) والمسطّر واحد منهم بس */
        out += (seg.marked ? HIGHLIGHT_MARK : "") + seg.rendered;
        prev = seg;
      });
      out = out.replace(/ {2,}/g, " ").trim();
      var lineFonts = {};
      line.segs.forEach(function (seg) { if (seg.font) lineFonts[seg.font] = (lineFonts[seg.font] || 0) + seg.rendered.length; });
      return { text: out, font: Object.keys(lineFonts).sort(function (a, b) { return lineFonts[b] - lineFonts[a]; })[0] || "" };
    }).filter(function (l) { return l.text; });
    /* اختيار صح بخط مختلف عن باقي الاختيارات (English Two: الصح بخط
       السؤال والغلط بخط تاني): لو مجموعة اختيارات متتالية a..d فيها
       واحد بس خطه مختلف والباقي خط واحد، الواحد ده هو المعلّم. */
    for (var li = 0; li < renderedLines.length; li++) {
      var lm = renderedLines[li].text.match(/^\s*[\uE001✓✔]?\s*([aA])\s*[\)\.\-:：]\s*\S/);
      if (!lm) continue;
      var groupLines = [li], expect = 1;
      for (var lj = li + 1; lj < renderedLines.length && expect < 8; lj++) {
        var nm = renderedLines[lj].text.match(/^\s*[\uE001✓✔]?\s*([a-hA-H])\s*[\)\.\-:：]\s*\S/);
        if (!nm || nm[1].toLowerCase() !== "abcdefgh"[expect]) break;
        groupLines.push(lj); expect++;
      }
      if (groupLines.length >= 3) {
        var fonts = groupLines.map(function (ix) { return renderedLines[ix].font; });
        if (fonts.every(Boolean)) {
          var counts = {};
          fonts.forEach(function (f) { counts[f] = (counts[f] || 0) + 1; });
          var uniq = Object.keys(counts);
          if (uniq.length === 2) {
            var minority = counts[uniq[0]] === 1 ? uniq[0] : counts[uniq[1]] === 1 ? uniq[1] : "";
            if (minority && !groupLines.some(function (ix) { return renderedLines[ix].text.indexOf(HIGHLIGHT_MARK) >= 0; })) {
              var at = groupLines[fonts.indexOf(minority)];
              renderedLines[at].text = HIGHLIGHT_MARK + renderedLines[at].text;
            }
          }
        }
      }
      li += groupLines.length - 1;
    }
    return renderedLines.map(function (l) { return l.text; });
  }

  /* ---------- عرض الرياضيات زي الملف: كسور وأسس ورموز واتجاه ---------- */
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function textDirection(s) {
    var text = String(s || "");
    var arabic = (text.match(/[\u0600-\u06FF]/g) || []).length;
    var latin = (text.match(/[A-Za-z]/g) || []).length;
    return latin > 0 && latin >= arabic ? "ltr" : "rtl";
  }
  function choiceLabel(index, question, choice) {
    var labels = question && Array.isArray(question.choiceLabels) ? question.choiceLabels : [];
    if (labels[index]) return labels[index];
    var dir = textDirection((question && question.text || "") + " " + (choice || ""));
    return dir === "ltr" ? "abcdefgh"[index] + "." : LETTERS[index] + ")";
  }
  function normalizeMathText(input) {
    var s = String(input == null ? "" : input);
    var supMap = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5",
      "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-", "ⁿ": "n" };
    var subMap = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5",
      "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₊": "+", "₋": "-", "ₙ": "n" };
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/g, function (m) {
      return "^{" + m.split("").map(function (c) { return supMap[c]; }).join("") + "}";
    }).replace(/[₀₁₂₃₄₅₆₇₈₉₊₋ₙ]+/g, function (m) {
      return "_{" + m.split("").map(function (c) { return subMap[c]; }).join("") + "}";
    });
    var mathLike = /[=+\-−×÷∂∫√^_/]|\\frac|\\sqrt/.test(s);
    if (mathLike) {
      /* إصلاح امتحانات قديمة اتحفظت مفردة: (D 3 + 5D 2...) و x 3 e y و e -y */
      s = s.replace(/\be\s+(-|−)?([A-Za-z](?:\d+)?|\d+[A-Za-z])\b/g, "e^{$1$2}");
      s = s.replace(/\b([A-Za-z])\s+(\d{1,2})(?=\s*(?:[+\-−=),]|$))/g, "$1^{$2}");
      s = s.replace(/\bsqrt\s*\(([^()]*)\)/gi, "\\sqrt{$1}");
      s = s.replace(/√\s*\(([^()]*)\)/g, "\\sqrt{$1}");
      s = s.replace(/√\s*([A-Za-z0-9πΦμ]+(?:\^\{[^}]+\})?)/g, "\\sqrt{$1}");
      s = s.replace(/\(([^()]{1,90})\)\s*\/\s*\(([^()]{1,90})\)/g, "\\frac{$1}{$2}");
      var token = "(?:[A-Za-z∂πΦμ][A-Za-z0-9∂πΦμ]*(?:\\^\\{[^}]+\\})?|\\d+(?:\\.\\d+)?(?:\\^\\{[^}]+\\})?)";
      s = s.replace(new RegExp("(" + token + ")\\s*\\/\\s*(" + token + ")", "g"),
        function (whole, num, den, offset, full) {
          if (/^\d+$/.test(num) && /^\d+$/.test(den) &&
              (full[offset + whole.length] === "/" || full[offset - 1] === "/")) return whole;
          /* بدائل لغوية في نفس السطر (a/an, and/or, he/she, true/false)
             مش كسر رياضي: كلمتين حقيقيتين يفضلوا a/an زي الملف.
             متغيرات الرياضة القصيرة (dy/dx, dt/ds) تفضل كسر. */
          var mathVars = /^(?:d[xyztuv]|sin|cos|tan|log|ln|exp)$/i;
          if (/^[A-Za-z]{2,}$/.test(num) && /^[A-Za-z]{2,}$/.test(den) &&
              !mathVars.test(num) && !mathVars.test(den)) return whole;
          if (/^(?:a|an|the)$/i.test(num) || /^(?:a|an|the)$/i.test(den)) return whole;
          var d = den.replace(/^([A-Za-z])(\d+)$/, "$1^{$2}");
          return "\\frac{" + num + "}{" + d + "}";
        });
    }
    return s;
  }
  function renderTex(s) {
    var i = 0;
    var commands = { partial: "∂", int: "∫", sum: "∑", prod: "∏", infty: "∞",
      pi: "π", phi: "Φ", Phi: "Φ", mu: "μ", theta: "θ", alpha: "α", beta: "β",
      gamma: "γ", lambda: "λ", omega: "ω", le: "≤", leq: "≤", ge: "≥", geq: "≥",
      ne: "≠", neq: "≠", approx: "≈", pm: "±", mp: "∓", times: "×", div: "÷",
      cdot: "·", to: "→", rightarrow: "→", leftarrow: "←", Rightarrow: "⇒",
      sin: "sin", cos: "cos", tan: "tan", ln: "ln", log: "log", exp: "exp",
      lim: "lim", min: "min", max: "max" };
    function group() {
      if (s[i] !== "{") return "";
      i++;
      var out = sequence(true);
      if (s[i] === "}") i++;
      return out;
    }
    function atom() {
      if (s[i] === "{") return group();
      if (s[i] === "\\") return command();
      var ch = s[i++] || "";
      return escapeHtml(ch);
    }
    function command() {
      i++; // backslash
      if (s[i] === "(" || s[i] === ")" || s[i] === "[" || s[i] === "]") { i++; return ""; }
      var m = s.slice(i).match(/^[A-Za-z]+/);
      if (!m) return escapeHtml(s[i++] || "");
      var name = m[0]; i += name.length;
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        var num = group(), den = group();
        return '<span class="math-frac"><span class="math-num">' + num +
          '</span><span class="math-den">' + den + "</span></span>";
      }
      if (name === "sqrt") {
        return '<span class="math-root">√<span class="math-radicand">' + group() + "</span></span>";
      }
      if (name === "text" || name === "mathrm" || name === "mathbf") return group();
      if (name === "left" || name === "right") return atom();
      return escapeHtml(commands[name] || name);
    }
    function sequence(inGroup) {
      var out = "";
      while (i < s.length) {
        var ch = s[i];
        if (inGroup && ch === "}") break;
        if (ch === "_" && s[i + 1] === "_") {
          var blank = s.slice(i).match(/^_+/)[0];
          i += blank.length;
          out += escapeHtml(blank);
          if (/[A-Za-z\u0600-\u06FF]/.test(s[i] || "")) out += " ";
        } else if (ch === "_" && !/[A-Za-z0-9{]/.test(s[i + 1] || "")) {
          i++; out += "_";
        } else if (ch === "^" || ch === "_") {
          i++;
          out += ch === "^" ? "<sup>" + atom() + "</sup>" : "<sub>" + atom() + "</sub>";
        } else if (ch === "\\") {
          out += command();
        } else if (ch === "{" || ch === "}") {
          i++;
        } else {
          out += escapeHtml(ch);
          i++;
        }
      }
      return out;
    }
    return sequence(false);
  }
  function formatMathHtml(text) {
    return renderTex(normalizeMathText(text));
  }


  /* دمج OCR مع طبقة النص — طبقة النص هي الأساس النظيف:
     السؤال و٣ اختيارات منها بنصها الصح، وOCR يملأ بس الخانة الناقصة
     (الاختيار الصح المتظلل بالأصفر بره طبقة النص) بنصه بعد التنظيف.
     العكس (OCR أساس) كان بيبوّظ الاختيارات: حروف متسربة «b)» و«==) d)»
     وكلمات ناقصة حرف واختيارات ضايعة في العمودين.
     المحاذاة برقم ترتيب الاختياري (نفس ترتيب الملف) وبالتشابه معًا،
     فحتى لو OCR لخبط سؤال، مكانه في التسلسل يربطه بنسخته النظيفة. */
  function mergeOcrQuestions(ocrQuestions, textQuestions) {
    function isTf(q) {
      return q && q.choices && q.choices[0] === "True" && q.choices[1] === "False";
    }
    function isMcq(q) { return q && q.type !== "essay" && !isTf(q); }
    function words(q) {
      return clean(q && q.text).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF ]/g, " ")
        .split(/\s+/).filter(function (w) { return w.length > 2 || /\d/.test(w); }); /* الأرقام تفرق: Type 1 غير Type 2 */
    }
    function similarity(a, b) {
      var wa = words(a), wb = {};
      words(b).forEach(function (w) { wb[w] = true; });
      if (!wa.length) return 0;
      var hit = wa.filter(function (w) { return wb[w]; }).length;
      return hit / Math.min(wa.length, Object.keys(wb).length || wa.length);
    }
    function clone(q) { return JSON.parse(JSON.stringify(q)); }
    /* اختيار OCR قد يحمل جواه اختيارات تانية بحروفها:
       «F=Cx9/5+32 V Cc. F=(F-32)x5/9 D. F=C-32» = b وc وd في خانة واحدة */
    function expandEmbedded(choices) {
      var out = [];
      (choices || []).forEach(function (choice) {
        var t = String(choice || "");
        var parts = t.split(/\s+(?=[A-Ha-h©¢]\s*[\)\]\.]\s+\S)/);
        if (parts.length > 1 && parts.every(function (x) { return cleanChoiceText(x); })) {
          parts.forEach(function (x) { out.push(cleanChoiceText(x)); });
        } else out.push(cleanChoiceText(t));
      });
      return out;
    }
    function cleanOcrMcq(q) {
      var out = clone(q);
      out.choices = expandEmbedded(q.choices);
      /* خانات فاضية/زبالة في النص تتشال بس لو بعدها اختيارات حقيقية،
         عشان ترتيب a-d ما يتلخبطش */
      while (out.choices.length && isGarbageChoice(out.choices[out.choices.length - 1])) {
        out.choices.pop();
      }
      return out;
    }
    var ocr = (ocrQuestions || []).slice();
    var text = (textQuestions || []).slice();
    var ocrMcq = ocr.filter(isMcq), textMcq = text.filter(isMcq);
    var ocrTf = ocr.filter(isTf), textTf = text.filter(isTf);
    var usedText = {}, usedOcrMcq = {}, usedTextTf = {};

    function matchTextMcq(ocrQ, ocrPos) {
      /* نفس الترتيب في الملف هو أقوى إشارة لما العددين متقاربين */
      var samePos = textMcq[ocrPos];
      if (samePos && !usedText[text.indexOf(samePos)] &&
          (similarity(ocrQ, samePos) > 0.25 ||
           Math.abs(ocrMcq.length - textMcq.length) <= 2)) {
        return samePos;
      }
      var best = null, bestScore = 0.35;
      textMcq.forEach(function (t) {
        if (usedText[text.indexOf(t)]) return;
        var score = similarity(ocrQ, t);
        if (score > bestScore) { bestScore = score; best = t; }
      });
      return best;
    }
    function buildMcq(textQ, ocrQ) {
      var donor = ocrQ ? cleanOcrMcq(ocrQ) : null;
      if (!textQ) return donor;
      var base = clone(textQ);
      var labels = Array.isArray(base.choiceLabels) ? base.choiceLabels : [];
      var labelIdx = labels.map(function (l) {
        return LETTER_TO_INDEX[String(l || "").charAt(0).toLowerCase()];
      }).filter(function (i) { return i != null; });
      /* اختيارات OCR الزيادة عن خانات النص (عنوان متسرب + الاختيار الحقيقي)
         ما تزودش خانة خامسة؛ الحقيقي منها يملأ الخانة الناقصة تحت */
      var expected = Math.max(base.choices.length,
        labelIdx.length ? Math.max.apply(null, labelIdx) + 1 : 0,
        base.choices.length >= 3 ? 0 : (donor ? donor.choices.length : 0));
      /* ملف العمودين: ٤ اختيارات a-d دايمًا لما أي مصدر شاف ٤ أو
         الحروف وصلت لـc والرابع هو المتظلل الناقص */
      if (expected === 3 && donor && donor.choices.length >= 3 &&
          base.choices.indexOf("—") < 0 && base.correctIndex < 0) expected = 4;
      var choices = [];
      for (var i = 0; i < expected; i++) {
        var fromText = cleanChoiceText(base.choices[i]);
        var fromOcr = donor ? cleanChoiceText(donor.choices[i]) : "";
        choices[i] = (!isGarbageChoice(fromText) && fromText !== "—")
          ? fromText : fromOcr;
      }
      /* OCR على الجهاز قد يرجّع اختيارين بس والصح فيهم مزاح:
         لو الخانة الناقصة لسه فاضية، دور على نص حقيقي في اختيارات
         OCR مش موجود في اختيارات النص وحطه فيها */
      if (donor) {
        var known = choices.map(function (c) { return c.toLowerCase(); });
        var extras = donor.choices.map(cleanChoiceText).filter(function (c) {
          return c && !isGarbageChoice(c) && known.indexOf(c.toLowerCase()) < 0 &&
            !choices.some(function (x) {
              return x && similarity({ text: x }, { text: c }) > 0.92;
            });
        });
        for (var j = 0; j < expected && extras.length; j++) {
          if (isGarbageChoice(choices[j])) choices[j] = extras.shift();
        }
      }
      /* تكملة الاختيار الصح الملفوفة قد تلزق في آخر اختيار OCR:
         «No additional precautions are needed pressure isolation room…»
         أولها هو اختيار d النظيف من النص، والباقي تكملة c الناقص. */
      if (donor) {
        for (var di = 0; di < expected; di++) {
          var knownText = cleanChoiceText(textQ.choices[di]);
          var donorText = cleanChoiceText(donor.choices[di]);
          if (!knownText || knownText === "—" || !donorText) continue;
          if (donorText.toLowerCase().indexOf(knownText.toLowerCase()) === 0 &&
              donorText.length > knownText.length + 3) {
            var extra = donorText.slice(knownText.length).replace(/^[\s,;:]+/, "");
            var target = base.correctIndex >= 0 ? base.correctIndex : -1;
            if (target < 0) {
              for (var ti2 = 0; ti2 < expected; ti2++) {
                if (isGarbageChoice(choices[ti2]) || /-$/.test(choices[ti2] || "")) { target = ti2; break; }
              }
            }
            if (target >= 0 && target !== di && extra &&
                choices[target].toLowerCase().indexOf(extra.toLowerCase()) < 0) {
              choices[target] = /-$/.test(choices[target])
                ? choices[target] + extra
                : clean(choices[target] + " " + extra);
            }
          }
        }
      }
      /* اختيار الصح من OCR قد تدخل فيه تكملة اختيار تاني ملفوف
         («...met to satisfied before lower needs matter some degree...»):
         شيل أي تسلسل كلمات طويل مشترك مع اختيار نظيف تاني */
      if (donor && base.correctIndex >= 0 && choices[base.correctIndex]) {
        var targetWords = choices[base.correctIndex].split(/\s+/);
        choices.forEach(function (other, oi) {
          if (oi === base.correctIndex || !other) return;
          var otherWords = other.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/);
          var norm = targetWords.map(function (w) {
            return w.toLowerCase().replace(/[^a-z0-9]/g, "");
          });
          var bestLen = 0, bestAt = -1;
          for (var a = 0; a < norm.length; a++) {
            for (var b = 0; b < otherWords.length; b++) {
              var len = 0;
              while (a + len < norm.length && b + len < otherWords.length &&
                     norm[a + len] && norm[a + len] === otherWords[b + len]) len++;
              if (len > bestLen) { bestLen = len; bestAt = a; }
            }
          }
          if (bestLen >= 4 && bestAt > 0 && targetWords.length - bestLen >= 3) { /* ما نمسحش الاختيار كله لو شبه اختيار تاني (Type 1/Type 2) */
            targetWords.splice(bestAt, bestLen);
            choices[base.correctIndex] = cleanChoiceText(targetWords.join(" "));
          }
        });
      }
      base.choices = choices;
      if (base.correctIndex < 0 || base.correctIndex >= expected) {
        var missing = [];
        for (var k = 0; k < expected; k++) {
          if (labelIdx.length && labelIdx.indexOf(k) < 0) missing.push(k);
          else if (cleanChoiceText(textQ.choices[k]) === "" ||
                   textQ.choices[k] === "—") missing.push(k);
        }
        if (missing.length === 1) base.correctIndex = missing[0];
        else if (donor && donor.correctIndex >= 0) base.correctIndex = donor.correctIndex;
      }
      if (!base.number && donor && donor.number) base.number = donor.number;
      if (!base.section && donor && donor.section) base.section = donor.section;
      return base;
    }

    var out = [], mcqPos = 0, tfPos = 0;
    ocr.forEach(function (q) {
      if (isMcq(q)) {
        var t = matchTextMcq(q, mcqPos);
        if (t) usedText[text.indexOf(t)] = true;
        usedOcrMcq[mcqPos] = true;
        out.push(buildMcq(t, q));
        mcqPos++;
      } else if (isTf(q)) {
        var tt = textTf[tfPos];
        if (tt && similarity(q, tt) > 0.4) {
          usedTextTf[tfPos] = true;
          out.push(clone(tt));
        } else out.push(clone(q));
        tfPos++;
      } else if (q.type === "essay") {
        var essay = clone(q);
        essay.text = cleanChoiceText(essay.text) || essay.text;
        out.push(essay);
      } else out.push(clone(q));
    });
    /* أسئلة طبقة النص اللي OCR فاتها خالص: اختياري يتبني من النص
       واختياره الناقص يفضل «—» فيترفض في الحفظ بدل ما يدخل غلط،
       وصح/غلط يدخل بإجابته النظيفة */
    text.forEach(function (t, ti) {
      if (usedText[ti] || t.type === "essay") return;
      if (isTf(t)) {
        var dupTf = out.some(function (q) { return isTf(q) && similarity(q, t) > 0.8; });
        if (!dupTf) out.push(clone(t));
        return;
      }
      if (isMcq(t)) {
        var dup = out.some(function (q) { return isMcq(q) && similarity(q, t) > 0.8; });
        if (!dup) out.push(buildMcq(t, null));
      }
    });
    return out;
  }

  /* الدرجة الأساسية للاختياري بس؛ المقالي درجته لوحدها (يدوية من الأدمن)
     ومفتاحه -2 عشان ما يدخلش في مجموع الاختياري أبدًا. */
  function gradeAnswers(questions, answers, key, selectedIndices) {
    var total = 0, correct = 0, details = [], essayTotal = 0;
    var selected = Array.isArray(selectedIndices) && selectedIndices.length
      ? selectedIndices.map(Number) : null;
    for (var i = 0; i < questions.length; i++) {
      var right = (key && typeof key[i] === "number") ? key[i] : -1;
      if (selected && selected.indexOf(i) < 0) {
        details.push({ chosen: -2, correct: right, ok: false,
          essay: !!(questions[i] && questions[i].type === "essay"), skipped: true });
        continue;
      }
      /* امتحان قديم مفتاحه ناقص إجابة سؤال: ما يتحسبش غلط على الطالب */
      if (right < 0 && !(questions[i] && questions[i].type === "essay")) {
        details.push({ chosen: (answers && typeof answers[i] === "number")
          ? answers[i] : -1, correct: -1, ok: false, skipped: true,
          noAnswerKey: true });
        continue;
      }
      if ((questions[i] && questions[i].type === "essay") || right === -2) {
        if (answers && answers[i] === "\u0000__not_selected__") {
          details.push({ chosen: -2, correct: -2, ok: false, essay: true, skipped: true });
          continue;
        }
        essayTotal += Number(questions[i] && questions[i].marks) > 0
          ? Number(questions[i] && questions[i].marks) : 1;
        details.push({ chosen: -1, correct: -2, ok: false, essay: true });
        continue;
      }
      if (answers && answers[i] === -2) {
        details.push({ chosen: -2, correct: right, ok: false, skipped: true });
        continue;
      }
      total++;
      var chosen = (answers && typeof answers[i] === "number") ? answers[i] : -1;
      var ok = chosen >= 0 && chosen === right;
      if (ok) correct++;
      details.push({ chosen: chosen, correct: right, ok: ok });
    }
    return {
      score: correct, total: total, essayTotal: essayTotal,
      percent: total ? Math.round((correct / total) * 1000) / 10 : 0,
      details: details
    };
  }

  var api = {
    LETTERS: LETTERS, normalizeDigits: normalizeDigits, clean: clean,
    HIGHLIGHT_MARK: HIGHLIGHT_MARK,
    parseTextToQuestions: parseTextToQuestions, normalizeSymbolMarks: normalizeSymbolMarks,
    normalizeTfAnswerTables: normalizeTfAnswerTables, parseDelimited: parseDelimited,
    rowsToQuestions: rowsToQuestions, jsonToQuestions: jsonToQuestions,
    pdfHighlightRects: pdfHighlightRects, pdfAnnotationRects: pdfAnnotationRects, pdfImageRects: pdfImageRects,
    filterFigureRects: filterFigureRects, assignFigureRects: assignFigureRects,
    isFigureReference: isFigureReference,
    isPdfItemHighlighted: isPdfItemHighlighted, pdfItemsToLines: pdfItemsToLines,
    escapeHtml: escapeHtml, textDirection: textDirection, choiceLabel: choiceLabel,
    normalizeMathText: normalizeMathText, formatMathHtml: formatMathHtml,
    mergeOcrQuestions: mergeOcrQuestions, cleanChoiceText: cleanChoiceText,
    gradeAnswers: gradeAnswers
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.ExamParser = api;
})(typeof window !== "undefined" ? window : globalThis);
