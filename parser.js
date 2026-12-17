/* محلّل أسئلة الامتحانات — يعمل في المتصفح وفي Node للاختبار */
(function (global) {
  "use strict";
  var LETTERS = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];
  var LETTER_TO_INDEX = {
    "أ": 0, "إ": 0, "ا": 0, "آ": 0, "ب": 1, "ج": 2, "د": 3, "ه": 4, "هـ": 4, "و": 5, "ز": 6, "ح": 7,
    a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7
  };

  function normalizeDigits(s) {
    return String(s == null ? "" : s)
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
  }
  function clean(s) {
    return normalizeDigits(s).replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
  }
  function stripMarks(s) {
    return clean(String(s || "").replace(/\*\*/g, "").replace(/[✓✔☑]/g, "").replace(/^\*\s*/, ""));
  }
  function isMarked(s) {
    return /\*\*[^*]+\*\*/.test(s) || /[✓✔☑]/.test(s) || /^\s*\*/.test(s) || /\(\s*صح\s*\)/.test(s);
  }

  var CHOICE_RE = /^\s*[\(\[]?\s*([أإابجدهوزحa-hA-H])\s*[\)\]\.\-:：]\s*(.+)$/;
  var QUESTION_RE = /^\s*(?:سؤال|question|q)?\s*[\(\[]?\s*(\d{1,4})\s*[\)\]\.\-:：]\s*(.+)$/i;
  var ANSWER_RE = /^\s*(?:الإجابة\s*الصحيحة|الاجابة\s*الصحيحة|الإجابة|الاجابة|الجواب|correct\s*answer|answer|ans)\s*[:：\-]?\s*(.+)$/i;
  var KEY_HEADER_RE = /(مفتاح\s*الإجابات|مفتاح\s*الاجابات|(?:final\s+)?answer\s*key|الإجابات\s*الصحيحة\s*[:：]?$|^Q#\s+Choice\b.*Final\s+Answer)/i;
  var FOOTER_RE = /(?:\bPage\s+\d+\s+of\s+\d+\s*$|صفحة\s+\d+\s+(?:من|\/)\s+\d+\s*$)/i;
  var SECTION_RE = /^(?:Part|Section|Chapter|الجزء|القسم|الباب)\s+[\dIVXivxأ-ي]+\s*[:：\-]/i;
  /* «Question Bank» عنوان لا سؤال: كلمة سؤال/Question تحتاج رقمًا أو علامة */
  var QUESTION_WORD_RE = /^(?:سؤال|question)(?:\s*(\d{1,4})\b\s*[:：\-\)\.]?|\s*[:：\-\)\.])/i;

  function splitInlineChoices(line) {
    // "أ) القاهرة ب) الجيزة ج) الأقصر" في سطر واحد
    var re = /(?:^|\s)[\(\[]?\s*([أبجدهوزحa-hA-H])\s*[\)\]\.\-:：]\s*/g;
    var hits = [], m;
    while ((m = re.exec(line)) !== null) hits.push({ letter: m[1], start: m.index, end: re.lastIndex });
    if (hits.length < 2) return null;
    // لازم الحروف تكون متسلسلة من الأول
    for (var i = 0; i < hits.length; i++) {
      if (LETTER_TO_INDEX[String(hits[i].letter).toLowerCase()] !== i) return null;
    }
    var out = [];
    for (var j = 0; j < hits.length; j++) {
      var text = line.slice(hits[j].end, j + 1 < hits.length ? hits[j + 1].start : line.length);
      out.push({ index: j, text: clean(text), marked: isMarked(text) });
    }
    return out;
  }

  function applyAnswerText(q, answerText) {
    var t = clean(answerText).replace(/[.。]$/, "");
    var letterMatch = t.match(/^[\(\[]?\s*([أإابجدهوزحa-hA-H])\s*[\)\]\.\-:：]?\s*(.*)$/);
    if (letterMatch) {
      var idx = LETTER_TO_INDEX[String(letterMatch[1]).toLowerCase()];
      var rest = stripMarks(letterMatch[2] || "");
      var hasSeparator = /^[\(\[]?\s*[أإابجدهوزحa-hA-H]\s*[\)\]\.\-:：]/.test(t);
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
    if (/^(صح|true|صواب)$/i.test(target) && q.choices.length === 2) { q.correctIndex = 0; return true; }
    if (/^(خطأ|خطا|false)$/i.test(target) && q.choices.length === 2) { q.correctIndex = 1; return true; }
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

  function parseTextToQuestions(rawText) {
    var text = normalizeDigits(String(rawText || "")).replace(/\r\n?/g, "\n");
    var lines = text.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    var questions = [], current = null, keyLines = [], inKey = false, skippedEssay = 0;

    function pushCurrent() {
      if (!current) return;
      current.text = stripMarks(current.text);
      var choices = [], correctIndex = -1;
      for (var index = 0; index < current.choices.length; index++) {
        /* حافظ على موضع الحرف: لو ضاع اختيار b وبقي c/d، لا نزيح c إلى موضع b
           وإلا ربط مفتاح الإجابات الحرف باختيار غلط. */
        var cleanChoice = stripMarks(current.choices[index]) || "—";
        if (current.correctIndex === index) correctIndex = choices.length;
        choices.push(cleanChoice);
      }
      current.choices = choices;
      current.correctIndex = correctIndex;
      var wasExplicit = current.explicit; delete current.explicit;
      if (current.text && current.choices.length >= 2) {
        if (!current.sourceNumber) {
          current.sourceNumber = questions.length + skippedEssay + 1;
        }
        questions.push(current);
      } else if (current.text && wasExplicit) skippedEssay++; // سؤال مقالي بلا اختيارات: يتخطى
      current = null;
    }
    function newQuestion(qtext, sourceNumber) {
      pushCurrent();
      current = { text: clean(qtext), choices: [], correctIndex: -1, explicit: true,
                  sourceNumber: sourceNumber || 0 };
      var inline = splitInlineChoices(qtext);
      if (inline && inline.length >= 2) {
        // السؤال نفسه قبل أول اختيار
        var firstAt = qtext.search(/(?:^|\s)[\(\[]?\s*[أاaA]\s*[\)\]\.\-:：]\s*/);
        if (firstAt > 3) {
          current.text = clean(qtext.slice(0, firstAt));
          inline.forEach(function (c) {
            current.choices[c.index] = c.text;
            if (c.marked) current.correctIndex = c.index;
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
    function nextChoiceIndex(from) {
      for (var j = from + 1; j < lines.length && j <= from + 4; j++) {
        var ahead = lines[j];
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
      for (var j = from + 1; j < lines.length && j <= from + 3; j++) {
        if (FOOTER_RE.test(lines[j]) || SECTION_RE.test(lines[j])) continue;
        return QUESTION_RE.test(lines[j]) || QUESTION_WORD_RE.test(lines[j]);
      }
      return false;
    }
    function appendToLastChoice(line) {
      var last = current.choices.length - 1;
      current.choices[last] = clean((current.choices[last] || "") + " " + line);
    }

    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (KEY_HEADER_RE.test(line) && line.length < 100) { inKey = true; continue; }
      if (inKey) { keyLines.push(line); continue; }
      if (FOOTER_RE.test(line) || SECTION_RE.test(line)) continue;

      var ans = line.match(ANSWER_RE);
      if (ans && current) { applyAnswerText(current, ans[1]); continue; }

      var choice = line.match(CHOICE_RE);
      var inline = splitInlineChoices(line);
      if (inline && inline.length >= 2 && current && current.choices.length === 0 &&
          !QUESTION_RE.test(line)) {
        inline.forEach(function (c) {
          current.choices[c.index] = c.text;
          if (c.marked) current.correctIndex = c.index;
        });
        continue;
      }
      if (choice && current && LETTER_TO_INDEX[String(choice[1]).toLowerCase()] != null &&
          LETTER_TO_INDEX[String(choice[1]).toLowerCase()] <= current.choices.length + 1 &&
          current.choices.length < 8) {
        var idx = LETTER_TO_INDEX[String(choice[1]).toLowerCase()];
        current.choices[idx] = clean(choice[2]);
        if (isMarked(choice[2])) current.correctIndex = idx;
        continue;
      }

      var qm = line.match(QUESTION_RE);
      if (qm && qm[2].length > 2) { newQuestion(qm[2], parseInt(qm[1], 10)); continue; }
      var sm = line.match(QUESTION_WORD_RE);
      if (sm) {
        newQuestion(line.replace(/^(?:سؤال|question)\s*\d*\s*[:：\-]?\s*/i, ""),
                    sm[1] ? parseInt(sm[1], 10) : 0);
        continue;
      }
      if (!current && line.length > 3) { newQuestion(line); current.explicit = false; continue; }
      if (current && current.choices.length === 0) {
        // تكملة نص السؤال أو اختيارات في نفس السطر
        var inl2 = splitInlineChoices(line);
        if (inl2 && inl2.length >= 2) {
          inl2.forEach(function (c) {
            current.choices[c.index] = c.text;
            if (c.marked) current.correctIndex = c.index;
          });
        } else {
          current.text = clean(current.text + " " + line);
        }
        continue;
      }
      if (current && current.choices.length >= 1 && line.length > 0) {
        var nxt = nextChoiceIndex(li);
        if (nxt > 0) { appendToLastChoice(line); continue; }
        if (nxt === 0 && current.choices.length >= 2 &&
            (isQuestionLike(line) || line.length > 15)) { newQuestion(line); continue; }
        if (nextIsNumberedQuestion(li)) { appendToLastChoice(line); continue; }
        if (current.choices.length >= 2 && isQuestionLike(line) && line.length > 20) {
          newQuestion(line); continue;
        }
        appendToLastChoice(line);
      }
    }
    pushCurrent();

    if (keyLines.length) parseAnswerKey(keyLines.join("\n"), questions);
    questions.forEach(function (q) { delete q.sourceNumber; });
    var out = questions.filter(function (q) { return q.text && q.choices.length >= 2; });
    out.skippedEssay = skippedEssay;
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
        return stripMarks(c.replace(CHOICE_RE, "$2"));
      }).filter(Boolean);
      if (answerCell) {
        var m = answerCell.match(ANSWER_RE);
        applyAnswerText(q, m ? m[1] : answerCell);
      }
      if (q.text && q.choices.length >= 2) out.push(q);
      else if (q.text) out.skippedEssay = (out.skippedEssay || 0) + 1;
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
        correctIndex: -1
      };
      if (typeof item.correctIndex === "number") q.correctIndex = item.correctIndex;
      else if (typeof item.correct === "number") q.correctIndex = item.correct;
      else if (item.correctAnswer != null) applyAnswerText(q, String(item.correctAnswer));
      else if (item.answer != null) applyAnswerText(q, String(item.answer));
      choices.forEach(function (c, i) { if (c && typeof c === "object" && c.correct) q.correctIndex = i; });
      return q;
    });
    var out = arr2.filter(function (q) { return q.text && q.choices.length >= 2; });
    out.skippedEssay = arr2.length - out.length;
    return out;
  }

  function gradeAnswers(questions, answers, key) {
    var total = questions.length, correct = 0, details = [];
    for (var i = 0; i < total; i++) {
      var chosen = (answers && typeof answers[i] === "number") ? answers[i] : -1;
      var right = (key && typeof key[i] === "number") ? key[i] : -1;
      var ok = chosen >= 0 && chosen === right;
      if (ok) correct++;
      details.push({ chosen: chosen, correct: right, ok: ok });
    }
    return {
      score: correct, total: total,
      percent: total ? Math.round((correct / total) * 1000) / 10 : 0,
      details: details
    };
  }

  var api = {
    LETTERS: LETTERS, normalizeDigits: normalizeDigits, clean: clean,
    parseTextToQuestions: parseTextToQuestions, parseDelimited: parseDelimited,
    rowsToQuestions: rowsToQuestions, jsonToQuestions: jsonToQuestions,
    gradeAnswers: gradeAnswers
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.ExamParser = api;
})(typeof window !== "undefined" ? window : globalThis);
