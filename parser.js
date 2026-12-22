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
  /* علامة داخلية يحطها قارئ PDF/Word على النص المتظلل بالأصفر (أو المعلّم
     بأي تظليل) عشان المحلّل يعرف إن الاختيار ده هو الصح، وتتشال من النص. */
  var HIGHLIGHT_MARK = "\uE001";
  function stripMarks(s) {
    return clean(String(s || "").replace(/\*\*/g, "")
      .replace(/[\uE001✓✔☑✅️]/g, "")
      .replace(/\s+(?:Vv|VV|v\/|√|v|V)\s*$/, "")
      .replace(/^\*\s*/, ""));
  }
  function isMarked(s) {
    return /\*\*[^*]+\*\*/.test(s) || /[\uE001✓✔☑✅]/.test(s) ||
      /\s(?:Vv|VV|v\/|√|v|V)\s*$/.test(String(s || "")) ||
      /^\s*\*/.test(s) || /\(\s*صح\s*\)/.test(s);
  }

  /* علامة صح أو تظليل قبل حرف الاختيار: «✓ ب) القاهرة» */
  var CHOICE_RE = /^\s*(?:[\uE001✓✔☑✅]|\*\*)?\s*[\(\[]?\s*([أإابجدهوزحa-hA-H])\s*([\)\]\.\-:：])\s*(.+)$/;
  var QUESTION_RE = /^\s*(?:سؤال|question|q)?\s*[\(\[]?\s*[A-Za-z]?(\d{1,4})\s*[\)\]\.\-:：]\s*(.+)$/i;
  var ANSWER_RE = /^\s*(?:الإجابة\s*الصحيحة|الاجابة\s*الصحيحة|الإجابة\s*النهائية|الإجابة|الاجابة|الجواب|correct\s*answer|final\s*answer|answer|ans)\s*[:：\-]?\s*(.+)$/i;
  var KEY_HEADER_RE = /(مفتاح\s*الإجابات|مفتاح\s*الاجابات|(?:final\s+)?answer\s*key|الإجابات\s*الصحيحة\s*[:：]?$|^Q#\s+Choice\b.*Final\s+Answer)/i;
  var FOOTER_RE = /(?:\bPage\s+\d+\s+of\s+\d+\s*$|صفحة\s+\d+\s+(?:من|\/)\s+\d+\s*$)/i;
  var SECTION_RE = /^\|?\s*(?:Part|Section|Chapter|الجزء|القسم|الباب)\s+[\dIVXivxأ-ي]+\s*[:：\-—]/i;
  /* «Question Bank» عنوان لا سؤال: كلمة سؤال/Question تحتاج رقمًا أو علامة */
  var QUESTION_WORD_RE = /^(?:سؤال|question)(?:\s*(\d{1,4})\b\s*[:：\-\)\.]?|\s*[:：\-\)\.])/i;

  function splitInlineChoices(line) {
    // "أ) القاهرة ب) الجيزة ج) الأقصر" في سطر واحد
    var re = /(?:^|\s)([\uE001✓✔☑✅])?\s*[\(\[]?\s*([أبجدهوزحa-hA-H])\s*([\)\]\.\-:：])\s*/g;
    var hits = [], m;
    while ((m = re.exec(line)) !== null) {
      hits.push({ letter: m[2], label: m[2] + m[3], marked: !!m[1], start: m.index, end: re.lastIndex });
    }
    if (hits.length < 2) return null;
    // الحروف متسلسلة (قد تبدأ من c في سطر OCR ثانٍ: «c) ... d) ...»)
    var indices = hits.map(function (h) {
      return LETTER_TO_INDEX[String(h.letter).toLowerCase()];
    });
    var firstIdx = Math.min.apply(null, indices);
    for (var i = 0; i < indices.length; i++) {
      if (indices.indexOf(firstIdx + i) < 0) return null;
    }
    var out = [];
    for (var j = 0; j < hits.length; j++) {
      var text = line.slice(hits[j].end, j + 1 < hits.length ? hits[j + 1].start : line.length);
      out.push({ index: indices[j], text: clean(text), label: hits[j].label, marked: hits[j].marked || isMarked(text) });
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
    var questions = [], current = null, keyLines = [], inKey = false, skippedEssay = 0, currentSection = "", justSection = false;
    var sectionKind = "", inEssayAnswer = false, pendingTF = null;

    function pushCurrent() {
      if (!current) return;
      current.text = stripMarks(current.text);
      var choices = [], choiceLabels = [], correctIndex = -1;
      for (var index = 0; index < current.choices.length; index++) {
        /* حافظ على موضع الحرف: لو ضاع اختيار b وبقي c/d، لا نزيح c إلى موضع b
           وإلا ربط مفتاح الإجابات الحرف باختيار غلط. */
        var cleanChoice = stripMarks(current.choices[index]) || "—";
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
      var kind = current.kind; delete current.kind;
      if (current.text && current.choices.length >= 2) {
        current.type = "objective";
        if (!current.sourceNumber) {
          current.sourceNumber = questions.length + skippedEssay + 1;
        }
        questions.push(current);
      } else if (current.text && wasExplicit &&
          (kind === "essay" || /^(?:define|discuss|describe|explain|list|mention|compare|contrast|differentiate|enumerate|اشرح|ناقش|عرّف|عرف|اذكر|قارن)\b/i.test(current.text))) {
        /* المقالي يدخل بمجال إجابة بس، من غير إجابة جاهزة ولا درجة اختياري */
        current.type = "essay"; current.choices = []; current.correctIndex = -1;
        delete current.choiceLabels;
        var marks = current.text.match(/\((\d+)\s*marks?\)/i);
        if (marks) current.marks = parseInt(marks[1], 10);
        questions.push(current);
      } else if (current.text && wasExplicit) skippedEssay++;
      current = null;
    }
    function newQuestion(qtext, sourceNumber) {
      pushCurrent(); inEssayAnswer = false;
      current = { text: clean(qtext), choices: [], choiceLabels: [], correctIndex: -1,
                  explicit: true, sourceNumber: sourceNumber || 0, section: currentSection, kind: sectionKind };
      var inline = splitInlineChoices(qtext);
      if (inline && inline.length >= 2) {
        // السؤال نفسه قبل أول اختيار
        var firstAt = qtext.search(/(?:^|\s)[\uE001✓✔☑✅]?\s*[\(\[]?\s*[أاaA]\s*[\)\]\.\-:：]\s*/);
        if (firstAt > 3) {
          current.text = clean(qtext.slice(0, firstAt));
          inline.forEach(function (c) {
            current.choices[c.index] = c.text;
            current.choiceLabels[c.index] = c.label || "";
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
      /* التظليل/علامة الصح قد تكون على سطر تكملة الاختيار (كسر رياضي مثلًا) */
      if (isMarked(line)) current.correctIndex = last;
      current.choices[last] = clean((current.choices[last] || "") + " " + line);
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
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li].replace(/^\|\s*/, "").replace(/([a-hA-H])¢\)/g, "$1)").replace(/^¢\)/, "c)").replace(/^Al\./, "A1.");
      if (/^(?:JN\s+)?DELTA\s*UNIVERSITY/i.test(line) || /^VOR SCIENCE/i.test(line)) continue;
      if (/^Fundamentals of Nursing.*Page \d+ of \d+/i.test(line)) continue;
      if (/^LECTURE\s+\d+\s+OF\s+\d+/i.test(line)) { pushCurrent(); flushTF(); sectionKind = ""; continue; }
      if (/^\d+\s*MCQ\b/i.test(line) || /^Lecture\s+\d+\b.*\bMCQ\b/i.test(line)) continue;
      if (/^Contents\b/i.test(line) || /^Lectures\s+MCQ\b/i.test(line)) continue;
      if (KEY_HEADER_RE.test(line) && line.length < 100) { inKey = true; continue; }
      if (inKey) { keyLines.push(line); continue; }
      if (FOOTER_RE.test(line)) continue;
      if (SECTION_RE.test(line)) {
        pushCurrent(); flushTF(); inEssayAnswer = false;
        currentSection = stripMarks(line); justSection = true;
        sectionKind = /essay|short answer|مقال/i.test(line) ? "essay"
          : /true or false|true\s*\/\s*false/i.test(line) ? "tf" : "mcq";
        continue;
      }
      if (/^No\.?\s+Statement\s+Answer/i.test(line)) { sectionKind = "tf"; continue; }
      if (sectionKind === "tf" && QUESTION_RE.test(line)) {
        var looksMcq = false;
        for (var ahead = li + 1; ahead < lines.length && ahead <= li + 3; ahead++) {
          if (CHOICE_RE.test(lines[ahead]) || splitInlineChoices(lines[ahead])) looksMcq = true;
        }
        if (looksMcq) { flushTF(); sectionKind = "mcq"; }
      }
      if (sectionKind === "tf") {
        var tfm = line.match(/^(?:[A-Za-z]?(\d{1,3})|[a-z])\s+(.+)$/);
        if (tfm && tfm[2].length > 3 && !CHOICE_RE.test(line)) {
          flushTF();
          pendingTF = { number: tfm[1] ? parseInt(tfm[1], 10) : 0, text: tfm[2] };
        } else if (pendingTF) {
          pendingTF.text = clean(pendingTF.text + " " + line);
        }
        continue;
      }
      if ((sectionKind === "essay" || (current && !current.choices.length)) && /^Answer\s*:/i.test(line)) { inEssayAnswer = true; continue; }
      if (inEssayAnswer) {
        var nextEssay = line.match(QUESTION_RE);
        var expected = current && current.sourceNumber ? current.sourceNumber + 1 : 0;
        if (!nextEssay || parseInt(nextEssay[1], 10) !== expected) continue;
        inEssayAnswer = false;
      }
      if (justSection && !QUESTION_RE.test(line) && !QUESTION_WORD_RE.test(line) &&
          !CHOICE_RE.test(line)) {
        currentSection = clean(currentSection + " " + stripMarks(line));
        continue;
      }
      justSection = false;

      var ans = line.match(ANSWER_RE);
      if (ans && current) { applyAnswerText(current, ans[1]); continue; }

      var choice = line.match(CHOICE_RE);
      var inline = splitInlineChoices(line);
      if (inline && inline.length >= 2 && current &&
          !QUESTION_RE.test(line)) {
        inline.forEach(function (c) {
          current.choices[c.index] = c.text;
          current.choiceLabels[c.index] = c.label || "";
          if (c.marked) current.correctIndex = c.index;
        });
        continue;
      }
      if (choice && current && LETTER_TO_INDEX[String(choice[1]).toLowerCase()] != null &&
          LETTER_TO_INDEX[String(choice[1]).toLowerCase()] <= current.choices.length + 1 &&
          current.choices.length < 8) {
        var idx = LETTER_TO_INDEX[String(choice[1]).toLowerCase()];
        current.choices[idx] = clean(choice[3]);
        current.choiceLabels[idx] = choice[1] + choice[2];
        if (isMarked(line)) current.correctIndex = idx;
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
            current.choiceLabels[c.index] = c.label || "";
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
    pushCurrent(); flushTF();

    if (keyLines.length) parseAnswerKey(keyLines.join("\n"), questions);
    questions.forEach(function (q) { delete q.sourceNumber; });
    var out = questions.filter(function (q) {
      return q.text && (q.type === "essay" || q.choices.length >= 2);
    });
    out.skippedEssay = skippedEssay;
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
    return alpha != null && alpha < 0.95 && mx > 170 && mx - mn > 70;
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
                w >= 8 && h >= 4 && h <= 70) {
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "highlight" });
            } else if (FILL_OPS.indexOf(f) >= 0 && w >= 7 && h > 0 && h <= 2.2 &&
                       !isHighlightRgb(fill, alpha) && !isMarkRgb(fill)) {
              /* خط الكسر نفسه: مستطيل رفيع غامق بين البسط والمقام */
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "fraction" });
            } else if (FILL_OPS.indexOf(f) >= 0 && isMarkRgb(fill) &&
                       w >= 15 && h > 0 && h <= 3.5) {
              out.push({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, kind: "underline" });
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

  /* ---------- إعادة بناء أسطر PDF بالرياضيات زي الملف ----------
     PDF بيخزن الكسر بسطًا فوق مقام، والأس نصًا صغيرًا مرفوعًا. لو جمعنا
     النص بترتيب y بس، الكسر والأس يتفردوا ويتبهدلوا. هنا نرجّع البنية:
     \(\frac{dy}{dx}\) و x^{3} و e^{y} و y_{p}، مع مسافات الأصل. */
  function pdfItemsToLines(items, markRects) {
    var raw = (items || []).filter(function (item) {
      return item && String(item.str || "").trim();
    }).map(function (item) {
      return {
        text: String(item.str), x: item.transform[4], y: item.transform[5],
        w: Math.max(item.width || 0, 0), h: item.height || Math.abs(item.transform[3]) || 10,
        bold: /bold/i.test(item.fontName || ""),
        marked: isPdfItemHighlighted(item, markRects || [])
      };
    });
    if (!raw.length) return [];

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
          if ((gap > 1.4 || (prev.script && /^[+\-−=]/.test(tok.text))) &&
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
    return lines.sort(function (a, b) { return b.y - a.y; }).map(function (line) {
      var joined = line.segs.map(function (s) { return s.rendered; }).join(" ");
      var arabicCount = (joined.match(/[\u0600-\u06FF]/g) || []).length;
      var latinCount = (joined.match(/[A-Za-z]/g) || []).length;
      var arabic = arabicCount > latinCount;
      line.segs.sort(function (a, b) { return arabic ? b.x1 - a.x1 : a.x1 - b.x1; });
      var out = "", prev = null;
      line.segs.forEach(function (seg) {
        if (prev) {
          var gap = arabic ? prev.x1 - seg.x2 : seg.x1 - prev.x2;
          if ((gap > 1.4 || /^[+\-−=]/.test(seg.rendered)) && !/\s$/.test(out)) out += " ";
        }
        out += seg.rendered;
        prev = seg;
      });
      out = out.replace(/[ \t]+/g, " ").trim();
      return line.segs.some(function (s) { return s.marked; }) ? HIGHLIGHT_MARK + out : out;
    }).filter(Boolean);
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
        if (ch === "^" || ch === "_") {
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


  /* دمج OCR مع طبقة النص:
     طبقة النص تعرف مكان الاختيار الصح المتظلل (يظهر «—») بس نصه ضايع،
     وOCR يجيب نص الاختيار والمقالي. المحاذاة بتشابه نص السؤال وترتيبه،
     مش بشرط تساوي العدد — اختلاف سؤال واحد كان بيمنع الدمج كله
     فيضيع الاختياري كله ويفضل الصح/غلط بس.
     الناتج اتحاد: أسئلة OCR بترتيبها بعد ترقيعها من طبقة النص،
     زائد أي سؤال في طبقة النص OCR فاته (صح/غلط أو اختياري اكتمل). */
  function mergeOcrQuestions(ocrQuestions, textQuestions) {
    function isTf(q) {
      return q && q.choices && q.choices[0] === "True" && q.choices[1] === "False";
    }
    function isMcq(q) { return q && q.type !== "essay" && !isTf(q); }
    function words(q) {
      return clean(q && q.text).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF ]/g, " ")
        .split(/\s+/).filter(function (w) { return w.length > 2; });
    }
    function similarity(a, b) {
      var wa = words(a), wb = {};
      words(b).forEach(function (w) { wb[w] = true; });
      if (!wa.length) return 0;
      var hit = wa.filter(function (w) { return wb[w]; }).length;
      /* OCR بيقص سطر الصح/غلط عند عمود الإجابة، فالمقارنة بالأقصر */
      return hit / Math.min(wa.length, Object.keys(wb).length || wa.length);
    }
    var ocr = (ocrQuestions || []).slice();
    var text = (textQuestions || []).slice();
    var usedText = {};
    /* ترقيع اختياري OCR: الإجابة ومكان الاختيار الناقص من طبقة النص */
    ocr.filter(isMcq).forEach(function (q, qi) {
      var best = -1, bestScore = 0.35;
      text.forEach(function (t, ti) {
        if (!isMcq(t) || usedText[ti]) return;
        var score = similarity(q, t) - Math.abs(qi - ti) * 0.002;
        if (score > bestScore) { bestScore = score; best = ti; }
      });
      if (best < 0) return;
      usedText[best] = true;
      var t = text[best];
      if (t.correctIndex >= 0 && t.correctIndex < q.choices.length) {
        q.correctIndex = t.correctIndex;
        if ((!q.choices[q.correctIndex] || q.choices[q.correctIndex] === "—") &&
            t.choices[t.correctIndex] && t.choices[t.correctIndex] !== "—") {
          q.choices[q.correctIndex] = t.choices[t.correctIndex];
        }
      } else if (q.correctIndex < 0 && Array.isArray(t.choiceLabels)) {
        var present = t.choiceLabels.map(function (l) {
          return LETTER_TO_INDEX[String(l || "").charAt(0).toLowerCase()];
        });
        for (var k = 0; k < q.choices.length; k++) {
          if (present.indexOf(k) < 0) { q.correctIndex = k; break; }
        }
      }
      if (!q.number && t.number) q.number = t.number;
      if (!q.section && t.section) q.section = t.section;
    });
    /* أسئلة طبقة النص اللي OCR فاتها: صح/غلط بإجابته، واختياري لو
       اختيارُه الناقص اتلقى في اختياري OCR مشابه */
    text.forEach(function (t, ti) {
      if (usedText[ti] || t.type === "essay") return;
      var dup = ocr.some(function (q) {
        return q.type !== "essay" && similarity(q, t) > 0.8;
      });
      if (dup) return;
      if (isTf(t)) { ocr.push(t); return; }
      if (isMcq(t) && t.correctIndex >= 0 &&
          t.choices[t.correctIndex] === "—") {
        var donor = null, donorScore = 0.35;
        ocr.filter(isMcq).forEach(function (q) {
          var score = similarity(q, t);
          if (score > donorScore) { donorScore = score; donor = q; }
        });
        if (donor && donor.choices[t.correctIndex] &&
            donor.choices[t.correctIndex] !== "—") {
          var filled = JSON.parse(JSON.stringify(t));
          filled.choices[t.correctIndex] = donor.choices[t.correctIndex];
          ocr.push(filled);
        }
      } else if (isMcq(t) && t.correctIndex >= 0) {
        ocr.push(t);
      }
    });
    return ocr;
  }

  /* الدرجة الأساسية للاختياري بس؛ المقالي درجته لوحدها (يدوية من الأدمن)
     ومفتاحه -2 عشان ما يدخلش في مجموع الاختياري أبدًا. */
  function gradeAnswers(questions, answers, key) {
    var total = 0, correct = 0, details = [], essayTotal = 0;
    for (var i = 0; i < questions.length; i++) {
      var right = (key && typeof key[i] === "number") ? key[i] : -1;
      if ((questions[i] && questions[i].type === "essay") || right === -2) {
        essayTotal += Number(questions[i] && questions[i].marks) > 0
          ? Number(questions[i].marks) : 1;
        details.push({ chosen: -1, correct: -2, ok: false, essay: true });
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
    parseTextToQuestions: parseTextToQuestions, parseDelimited: parseDelimited,
    rowsToQuestions: rowsToQuestions, jsonToQuestions: jsonToQuestions,
    pdfHighlightRects: pdfHighlightRects, pdfAnnotationRects: pdfAnnotationRects,
    isPdfItemHighlighted: isPdfItemHighlighted, pdfItemsToLines: pdfItemsToLines,
    escapeHtml: escapeHtml, textDirection: textDirection, choiceLabel: choiceLabel,
    normalizeMathText: normalizeMathText, formatMathHtml: formatMathHtml,
    mergeOcrQuestions: mergeOcrQuestions,
    gradeAnswers: gradeAnswers
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.ExamParser = api;
})(typeof window !== "undefined" ? window : globalThis);
