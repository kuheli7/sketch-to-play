/**
 * Sketch-to-Play Sandboxed Custom Any-Game Runner (window.SketchArcade)
 * Executes Gemini-generated setup(sdk) / tick(dt, input, sdk) inside an isolated
 * <iframe sandbox="allow-scripts"> with strict CSP, loop freeze protection,
 * seamless keyboard/focus bridging, rich ArcadeSDK helpers, and friendly fallback.
 */
(function (global) {
  const MAX_LOOP_TURNS = 50000;

  const GENRE_LABELS = {
    racer: "Drift Racer",
    platformer: "Platformer",
    blaster: "Space Blaster",
    quest: "Maze Quest",
    treasure: "Treasure Lock",
    chase: "Monster Tag",
    rush: "Time Dash"
  };

  /**
   * Tokenizer-aware JS loop instrumenter.
   * Inserts __stpLoopGuard() checks into while, do...while, C-style for, and for...in/of loops
   * without corrupting strings, template literals, comments, or regex literals.
   * Pure function (also serialized into the sandboxed iframe).
   */
  function instrumentLoops(src) {
    if (typeof src !== "string" || !src) return src;

    var REGEX_PREV_KEYWORDS = {
      return: 1, throw: 1, case: 1, typeof: 1, void: 1, delete: 1,
      in: 1, of: 1, instanceof: 1, new: 1, else: 1, do: 1, yield: 1, await: 1
    };

    var tokens = [];
    var i = 0;
    var n = src.length;
    var braceStack = []; // 'tpl' for ${...} inside template literal, 'blk' for normal {
    var parenStack = []; // true when '(' opens an if/while/for/with header

    function sigTokenFromEnd(offset) {
      var seen = 0;
      for (var k = tokens.length - 1; k >= 0; k--) {
        if (tokens[k].type !== "ws" && tokens[k].type !== "comment") {
          if (seen === offset) return tokens[k];
          seen++;
        }
      }
      return null;
    }

    function lastSigToken() {
      return sigTokenFromEnd(0);
    }

    function canStartRegex(prev) {
      if (!prev) return true;
      if (prev.type === "ident") return Boolean(REGEX_PREV_KEYWORDS[prev.value]);
      if (prev.type === "number" || prev.type === "string" || prev.type === "tpl_tail" || prev.type === "regex") {
        return false;
      }
      if (prev.type === "punct") {
        var v = prev.value;
        if (v === ")") return Boolean(prev.afterStmtParen);
        if (v === "]" || v === "++" || v === "--") return false;
        return true;
      }
      return true;
    }

    function readTemplateChunk(startPos, isContinuation) {
      var j = startPos + 1;
      while (j < n) {
        var ch = src[j];
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === "`") {
          tokens.push({ type: isContinuation ? "tpl_tail" : "string", value: src.slice(startPos, j + 1), start: startPos, end: j + 1 });
          return j + 1;
        }
        if (ch === "$" && src[j + 1] === "{") {
          tokens.push({ type: isContinuation ? "tpl_mid" : "tpl_head", value: src.slice(startPos, j + 2), start: startPos, end: j + 2 });
          braceStack.push("tpl");
          return j + 2;
        }
        j++;
      }
      tokens.push({ type: "string", value: src.slice(startPos, n), start: startPos, end: n });
      return n;
    }

    while (i < n) {
      var c = src[i];
      var c2 = src[i + 1] || "";

      // Whitespace
      if (c === " " || c === "\t" || c === "\r" || c === "\n" || c === "\f" || c === "\v") {
        var wsStart = i;
        while (i < n && (src[i] === " " || src[i] === "\t" || src[i] === "\r" || src[i] === "\n" || src[i] === "\f" || src[i] === "\v")) i++;
        tokens.push({ type: "ws", value: src.slice(wsStart, i), start: wsStart, end: i });
        continue;
      }

      // Line comment
      if (c === "/" && c2 === "/") {
        var lcStart = i;
        i += 2;
        while (i < n && src[i] !== "\n" && src[i] !== "\r") i++;
        tokens.push({ type: "comment", value: src.slice(lcStart, i), start: lcStart, end: i });
        continue;
      }

      // Block comment
      if (c === "/" && c2 === "*") {
        var bcStart = i;
        i += 2;
        while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
        i = Math.min(n, i + 2);
        tokens.push({ type: "comment", value: src.slice(bcStart, i), start: bcStart, end: i });
        continue;
      }

      // Strings
      if (c === "'" || c === '"') {
        var q = c;
        var sStart = i++;
        while (i < n && src[i] !== q) {
          if (src[i] === "\\") i++;
          i++;
        }
        i = Math.min(n, i + 1);
        tokens.push({ type: "string", value: src.slice(sStart, i), start: sStart, end: i });
        continue;
      }

      // Template literal
      if (c === "`") {
        i = readTemplateChunk(i, false);
        continue;
      }

      // Closing brace of a template literal ${...}
      if (c === "}" && braceStack.length > 0 && braceStack[braceStack.length - 1] === "tpl") {
        braceStack.pop();
        i = readTemplateChunk(i, true);
        continue;
      }

      // Regex literal vs division
      if (c === "/" && canStartRegex(lastSigToken())) {
        var rStart = i++;
        var inClass = false;
        while (i < n) {
          var rc = src[i];
          if (rc === "\\") {
            i += 2;
            continue;
          }
          if (rc === "[") inClass = true;
          else if (rc === "]") inClass = false;
          else if (rc === "/" && !inClass) {
            i++;
            while (i < n && /[a-z]/i.test(src[i])) i++;
            break;
          } else if (rc === "\n" || rc === "\r") {
            break;
          }
          i++;
        }
        tokens.push({ type: "regex", value: src.slice(rStart, i), start: rStart, end: i });
        continue;
      }

      // Identifier
      if ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_" || c === "$") {
        var idStart = i++;
        while (i < n && /[A-Za-z0-9_$]/.test(src[i])) i++;
        tokens.push({ type: "ident", value: src.slice(idStart, i), start: idStart, end: i });
        continue;
      }

      // Number
      if ((c >= "0" && c <= "9") || (c === "." && c2 >= "0" && c2 <= "9")) {
        var numStart = i++;
        while (i < n && /[0-9a-fA-FxXoObB_.eE]/.test(src[i])) {
          if ((src[i] === "e" || src[i] === "E") && (src[i + 1] === "+" || src[i + 1] === "-")) i++;
          i++;
        }
        tokens.push({ type: "number", value: src.slice(numStart, i), start: numStart, end: i });
        continue;
      }

      // Braces tracking for template literals
      if (c === "{") {
        braceStack.push("blk");
        tokens.push({ type: "punct", value: "{", start: i, end: i + 1 });
        i++;
        continue;
      }
      if (c === "}") {
        if (braceStack.length > 0) braceStack.pop();
        tokens.push({ type: "punct", value: "}", start: i, end: i + 1 });
        i++;
        continue;
      }

      // Multi-char operators relevant to regex disambiguation and ASI continuations
      if (
        (c === "+" && c2 === "+") ||
        (c === "-" && c2 === "-") ||
        (c === "=" && c2 === ">") ||
        (c === "&" && c2 === "&") ||
        (c === "|" && c2 === "|") ||
        (c === "?" && c2 === "?") ||
        (c === "*" && c2 === "*")
      ) {
        tokens.push({ type: "punct", value: c + c2, start: i, end: i + 2 });
        i += 2;
        continue;
      }

      if (c === "(") {
        var prevTok = sigTokenFromEnd(0);
        var prevPrevTok = sigTokenFromEnd(1);
        var isPropAccess = prevPrevTok && prevPrevTok.type === "punct" && prevPrevTok.value === ".";
        var isStmtParen = false;
        if (prevTok && prevTok.type === "ident" && !isPropAccess) {
          var kw = prevTok.value;
          if (kw === "if" || kw === "while" || kw === "for" || kw === "with") {
            isStmtParen = true;
          } else if (kw === "await" && prevPrevTok && prevPrevTok.type === "ident" && prevPrevTok.value === "for") {
            isStmtParen = true;
          }
        }
        parenStack.push(isStmtParen);
        tokens.push({ type: "punct", value: "(", start: i, end: i + 1 });
        i++;
        continue;
      }
      if (c === ")") {
        var afterStmtParen = parenStack.length > 0 ? Boolean(parenStack.pop()) : false;
        tokens.push({ type: "punct", value: ")", start: i, end: i + 1, afterStmtParen: afterStmtParen });
        i++;
        continue;
      }

      tokens.push({ type: "punct", value: c, start: i, end: i + 1 });
      i++;
    }

    // Collect significant tokens with newline info between them
    var sig = [];
    var sawNewline = false;
    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      if (tok.type === "ws" || tok.type === "comment") {
        if (tok.value.indexOf("\n") !== -1 || tok.value.indexOf("\r") !== -1) sawNewline = true;
        continue;
      }
      tok.lineBreakBefore = sawNewline;
      sawNewline = false;
      sig.push(tok);
    }

    function matchGroup(openIdx) {
      var openVal = sig[openIdx].value;
      var closeVal = openVal === "(" ? ")" : openVal === "{" ? "}" : "]";
      var depth = 0;
      for (var k = openIdx; k < sig.length; k++) {
        var v = sig[k].value;
        if (v === openVal) depth++;
        else if (v === closeVal) {
          depth--;
          if (depth === 0) return k;
        }
      }
      return -1;
    }

    function isContinuationPunct(val) {
      return val === "." || val === "," || val === "?" || val === ":" ||
        val === "+" || val === "-" || val === "*" || val === "/" || val === "%" ||
        val === "=" || val === "&" || val === "|" || val === "^" || val === "<" ||
        val === ">" || val === "!" || val === "~" || val === "=>" || val === "(" || val === "[" ||
        val === "&&" || val === "||" || val === "??" || val === "**";
    }

    function findStatementEndIdx(startIdx) {
      if (startIdx >= sig.length) return sig.length - 1;
      var first = sig[startIdx];

      if (first.type === "punct" && first.value === "{") {
        var closeBrace = matchGroup(startIdx);
        return closeBrace !== -1 ? closeBrace : sig.length - 1;
      }
      if (first.type === "punct" && first.value === ";") {
        return startIdx;
      }
      if (first.type === "ident" && first.value === "if") {
        if (sig[startIdx + 1]?.value === "(") {
          var condEnd = matchGroup(startIdx + 1);
          if (condEnd !== -1) {
            var consEnd = findStatementEndIdx(condEnd + 1);
            if (sig[consEnd + 1]?.type === "ident" && sig[consEnd + 1].value === "else") {
              return findStatementEndIdx(consEnd + 2);
            }
            return consEnd;
          }
        }
      }
      if (first.type === "ident" && (first.value === "while" || first.value === "for" || first.value === "with")) {
        var pIdx = startIdx + 1;
        if (first.value === "for" && sig[pIdx]?.type === "ident" && sig[pIdx].value === "await") pIdx++;
        if (sig[pIdx]?.value === "(") {
          var headEnd = matchGroup(pIdx);
          if (headEnd !== -1) return findStatementEndIdx(headEnd + 1);
        }
      }
      if (first.type === "ident" && first.value === "do") {
        var bodyEnd = findStatementEndIdx(startIdx + 1);
        if (sig[bodyEnd + 1]?.type === "ident" && sig[bodyEnd + 1].value === "while" && sig[bodyEnd + 2]?.value === "(") {
          var wEnd = matchGroup(bodyEnd + 2);
          if (wEnd !== -1) {
            return sig[wEnd + 1]?.value === ";" ? wEnd + 1 : wEnd;
          }
        }
        return bodyEnd;
      }
      if (first.type === "ident" && first.value === "switch") {
        if (sig[startIdx + 1]?.value === "(") {
          var swHead = matchGroup(startIdx + 1);
          if (swHead !== -1 && sig[swHead + 1]?.value === "{") {
            var swBody = matchGroup(swHead + 1);
            if (swBody !== -1) return swBody;
          }
        }
      }
      if (first.type === "ident" && first.value === "try") {
        if (sig[startIdx + 1]?.value === "{") {
          var curEnd = matchGroup(startIdx + 1);
          if (curEnd !== -1) {
            if (sig[curEnd + 1]?.type === "ident" && sig[curEnd + 1].value === "catch") {
              var cIdx = curEnd + 2;
              if (sig[cIdx]?.value === "(") cIdx = matchGroup(cIdx) + 1;
              if (sig[cIdx]?.value === "{") curEnd = matchGroup(cIdx);
            }
            if (sig[curEnd + 1]?.type === "ident" && sig[curEnd + 1].value === "finally" && sig[curEnd + 2]?.value === "{") {
              curEnd = matchGroup(curEnd + 2);
            }
            return curEnd;
          }
        }
      }

      // Simple statement: scan at nesting depth 0 until ';' or ASI newline or enclosing '}'
      var depth = 0;
      for (var k = startIdx; k < sig.length; k++) {
        var t = sig[k];
        if (k > startIdx && depth === 0 && t.lineBreakBefore) {
          var prevT = sig[k - 1];
          var prevCont = prevT.type === "punct" && isContinuationPunct(prevT.value);
          var curCont = t.type === "punct" && (
            t.value === "." || t.value === "?" || t.value === ":" || t.value === "(" || t.value === "[" ||
            t.value === "&&" || t.value === "||" || t.value === "??" || t.value === "*" || t.value === "/" ||
            t.value === "%" || t.value === "**"
          );
          if (!prevCont && !curCont) return k - 1;
        }
        if (t.type === "punct") {
          if (t.value === "(" || t.value === "[" || t.value === "{") {
            depth++;
          } else if (t.value === ")" || t.value === "]" || t.value === "}") {
            if (depth === 0) return Math.max(startIdx, k - 1);
            depth--;
          } else if (t.value === ";" && depth === 0) {
            return k;
          }
        }
      }
      return sig.length - 1;
    }

    var edits = [];
    var editSeq = 0;
    function addEdit(pos, text, isClose) {
      edits.push({ pos: pos, text: text, isClose: Boolean(isClose), seq: editSeq++ });
    }

    for (var sIdx = 0; sIdx < sig.length; sIdx++) {
      var tk = sig[sIdx];
      if (tk.type !== "ident") continue;
      var prevSig = sIdx > 0 ? sig[sIdx - 1] : null;
      if (prevSig && prevSig.type === "punct" && prevSig.value === ".") continue;

      if (tk.value === "while") {
        if (sig[sIdx + 1]?.type === "punct" && sig[sIdx + 1].value === "(") {
          var wClose = matchGroup(sIdx + 1);
          if (wClose !== -1) {
            addEdit(sig[sIdx + 1].end, "(__stpLoopGuard(), (", false);
            addEdit(sig[wClose].start, "))", true);
          }
        }
      } else if (tk.value === "for") {
        var fOpen = sIdx + 1;
        if (sig[fOpen]?.type === "ident" && sig[fOpen].value === "await") fOpen++;
        if (sig[fOpen]?.type === "punct" && sig[fOpen].value === "(") {
          var fClose = matchGroup(fOpen);
          if (fClose === -1) continue;

          // Check for top-level semicolons inside for(...)
          var semis = [];
          var d = 0;
          for (var j = fOpen + 1; j < fClose; j++) {
            var tv = sig[j].value;
            if (tv === "(" || tv === "[" || tv === "{") d++;
            else if (tv === ")" || tv === "]" || tv === "}") d--;
            else if (tv === ";" && d === 0) semis.push(j);
          }

          if (semis.length === 2) {
            var s1 = semis[0];
            var s2 = semis[1];
            if (s2 > s1 + 1) {
              addEdit(sig[s1].end, " (__stpLoopGuard(), (", false);
              addEdit(sig[s2].start, "))", true);
            } else {
              addEdit(sig[s1].end, " (__stpLoopGuard(), true)", false);
            }
          } else {
            // for...in or for...of
            var bodyStartIdx = fClose + 1;
            if (bodyStartIdx < sig.length) {
              if (sig[bodyStartIdx].type === "punct" && sig[bodyStartIdx].value === "{") {
                addEdit(sig[bodyStartIdx].end, " __stpLoopGuard();", false);
              } else {
                var bodyEndIdx = findStatementEndIdx(bodyStartIdx);
                addEdit(sig[bodyStartIdx].start, "{ __stpLoopGuard(); ", false);
                addEdit(sig[bodyEndIdx].end, " }", true);
              }
            }
          }
        }
      }
    }

    if (edits.length === 0) return src;

    // Sort left-to-right; at the same offset:
    // - closing braces come before opening braces? No: for nested wraps at identical end pos,
    //   inner close (higher seq) MUST come before outer close (lower seq).
    // - for nested opens at identical start pos, outer open (lower seq) MUST come before inner open (higher seq).
    edits.sort(function (a, b) {
      if (a.pos !== b.pos) return a.pos - b.pos;
      if (a.isClose !== b.isClose) return a.isClose ? -1 : 1;
      return a.isClose ? b.seq - a.seq : a.seq - b.seq;
    });

    var out = "";
    var cursor = 0;
    for (var ei = 0; ei < edits.length; ei++) {
      var ed = edits[ei];
      out += src.slice(cursor, ed.pos) + ed.text;
      cursor = ed.pos;
    }
    out += src.slice(cursor);
    return out;
  }

  const MUTED_PALETTES = {
    pastel: { bg: "#F6F3FB", surface: "#EAE4F6", accent: "#7B6FA8", ink: "#2C283B", accent2: "#D6A85A", hazard: "#C96A7B", good: "#589B7C" },
    terracotta: { bg: "#F6EFE9", surface: "#E8DDD3", accent: "#B86E52", ink: "#352620", accent2: "#CFA05A", hazard: "#B95858", good: "#63906F" },
    lava: { bg: "#2B2226", surface: "#3D2F34", accent: "#C9735B", ink: "#F4EAE6", accent2: "#D9A462", hazard: "#D15E5E", good: "#72A383" },
    moss: { bg: "#EFF4EE", surface: "#DCE6DB", accent: "#5F8A6E", ink: "#253129", accent2: "#C7A45B", hazard: "#BA686F", good: "#4E9272" },
    jungle: { bg: "#222E27", surface: "#314137", accent: "#7EA67E", ink: "#EAF0EA", accent2: "#CFAF68", hazard: "#C7716B", good: "#72B08A" },
    coastal: { bg: "#EDF3F6", surface: "#DBE6EC", accent: "#5B89A3", ink: "#23323B", accent2: "#CFA967", hazard: "#C06B74", good: "#579888" },
    ocean: { bg: "#202D38", surface: "#2E3F4D", accent: "#6F9EB8", ink: "#EAF1F5", accent2: "#D4B370", hazard: "#C46D77", good: "#62A697" },
    lantern: { bg: "#272533", surface: "#363345", accent: "#C99A5B", ink: "#F2EFE9", accent2: "#8E84B8", hazard: "#C96A78", good: "#689F84" },
    space: { bg: "#1E2436", surface: "#2C344C", accent: "#7E8EC2", ink: "#EAEFF7", accent2: "#C9A86B", hazard: "#C76B7E", good: "#68A392" },
    castle: { bg: "#2B2933", surface: "#3B3846", accent: "#9887B8", ink: "#F1EEF5", accent2: "#C9A260", hazard: "#BD6573", good: "#6B9B80" },
    candy: { bg: "#FAF2F6", surface: "#EFE0E9", accent: "#BC7494", ink: "#3A2632", accent2: "#D4A85F", hazard: "#C76678", good: "#639E84" },
    noir: { bg: "#23252C", surface: "#323540", accent: "#B89A68", ink: "#ECEAE4", accent2: "#7C8EA3", hazard: "#B8646E", good: "#6D9680" }
  };

  function resolveMutedPalette(levelObj, { ignoreStalePalette = false } = {}) {
    const rawTheme = String(levelObj?.theme || "pastel").toLowerCase().trim();
    const base = MUTED_PALETTES[rawTheme] || MUTED_PALETTES.pastel;
    const custom = !ignoreStalePalette && levelObj?.palette && typeof levelObj.palette === "object"
      ? levelObj.palette
      : {};
    return {
      bg: typeof custom.bg === "string" && custom.bg ? custom.bg : base.bg,
      surface: typeof custom.surface === "string" && custom.surface ? custom.surface : base.surface,
      accent: typeof custom.accent === "string" && custom.accent ? custom.accent : base.accent,
      ink: typeof custom.ink === "string" && custom.ink ? custom.ink : base.ink,
      accent2: typeof custom.accent2 === "string" && custom.accent2 ? custom.accent2 : base.accent2,
      hazard: typeof custom.hazard === "string" && custom.hazard ? custom.hazard : base.hazard,
      good: typeof custom.good === "string" && custom.good ? custom.good : base.good
    };
  }

  function heroSourceToDataUrl(src) {
    if (!src) return null;
    if (typeof src === "string") {
      return src.startsWith("data:image/") ? src : null;
    }
    try {
      if (typeof HTMLCanvasElement !== "undefined" && src instanceof HTMLCanvasElement) {
        if (src.width <= 0 || src.height <= 0) return null;
        return src.toDataURL("image/png");
      }
      if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) {
        const nw = src.naturalWidth || src.width;
        const nh = src.naturalHeight || src.height;
        if (nw <= 0 || nh <= 0) return null;
        const scale = Math.min(1, 192 / Math.max(nw, nh));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(nw * scale));
        c.height = Math.max(1, Math.round(nh * scale));
        const cctx = c.getContext("2d");
        cctx.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in cctx) cctx.imageSmoothingQuality = "high";
        cctx.drawImage(src, 0, 0, c.width, c.height);
        return c.toDataURL("image/png");
      }
    } catch {}
    return null;
  }

  function extractHeroSource(src) {
    if (!src || typeof src !== "object") return "";
    return typeof src.dataset?.source === "string" ? src.dataset.source : "";
  }

  function backdropSourceToDataUrl(src) {
    if (!src) return null;
    if (typeof src === "string") {
      return src.startsWith("data:image/") ? src : null;
    }
    try {
      if (typeof HTMLCanvasElement !== "undefined" && src instanceof HTMLCanvasElement) {
        if (src.width <= 0 || src.height <= 0) return null;
        return src.toDataURL("image/jpeg", 0.84);
      }
      if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) {
        if (typeof src.src === "string" && src.src.startsWith("data:image/")) {
          return src.src;
        }
        const nw = src.naturalWidth || src.width;
        const nh = src.naturalHeight || src.height;
        if (nw <= 0 || nh <= 0) return null;
        const scale = Math.min(1, 960 / Math.max(nw, nh));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(nw * scale));
        c.height = Math.max(1, Math.round(nh * scale));
        c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.84);
      }
    } catch {}
    return null;
  }

  function buildSrcDoc(
    levelObj,
    { heroImageDataUrl = null, heroSource = "", backdropDataUrl = null, hideStartHint = false, ignoreStalePalette = false, mountId = 0 } = {}
  ) {
    const palette = resolveMutedPalette(levelObj, { ignoreStalePalette });
    const initialBg = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s]+\))$/i.test(String(palette.bg || "").trim())
      ? String(palette.bg).trim()
      : "#FAF9FE";
    const payload = JSON.stringify({
      mountId: Number(mountId) || 0,
      grid: levelObj.grid || [],
      sprites: levelObj.sprites || { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
      theme: levelObj.theme || "pastel",
      palette,
      twist: typeof levelObj.twist === "string" ? levelObj.twist.slice(0, 140) : "",
      level: Math.max(1, Math.min(5, Number(levelObj.currentStage) || 1)),
      totalLevels: Math.max(1, Number(levelObj.totalLevels) || 5),
      difficultyScale: Number(levelObj.difficultyScale) || 1.0,
      code: levelObj.customGame?.code || "",
      maxLoopTurns: MAX_LOOP_TURNS,
      heroImageDataUrl: heroImageDataUrl || levelObj.heroImageDataUrl || null,
      heroSource: String(heroSource || levelObj.heroSource || ""),
      backdropDataUrl: backdropDataUrl || levelObj.backdropDataUrl || null,
      hideStartHint: Boolean(hideStartHint)
    }).replace(/<\/script/gi, "<\\/script");

    const instrumenterSource = instrumentLoops.toString().replace(/<\/script/gi, "<\\/script");

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:;" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    position: relative;
    width: 100%; height: 100%; overflow: hidden; background: ${initialBg};
    font-family: "Plus Jakarta Sans", "DM Sans", system-ui, -apple-system, sans-serif;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  }
  canvas {
    width: 100%; height: 100%; display: block; touch-action: none; outline: none;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  }
  #startHint {
    position: absolute;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    max-width: calc(100% - 20px);
    padding: 8px 16px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.95);
    border: 1.5px solid rgba(124, 116, 189, 0.48);
    color: #23222B;
    font-size: clamp(11px, 3.2vw, 14px);
    font-weight: 700;
    letter-spacing: -0.01em;
    text-align: center;
    line-height: 1.25;
    box-shadow: 0 8px 22px rgba(35, 34, 43, 0.16);
    pointer-events: none;
    z-index: 4;
    display: none;
    animation: stpHintPulse 2.1s ease-in-out infinite;
  }
  @keyframes stpHintPulse {
    0%, 100% { transform: translateX(-50%) scale(1); }
    50% { transform: translateX(-50%) scale(1.035); }
  }
</style>
</head>
<body>
<canvas id="c" width="640" height="420" tabindex="0"></canvas>
<div id="startHint" data-testid="arcade-start-hint" role="status">Press an arrow or tap to start</div>
<script>
(function () {
  var INIT = ${payload};
  ${instrumenterSource}

  var canvas = document.getElementById("c");
  var startHintEl = document.getElementById("startHint");
  var ctx = canvas.getContext("2d");
  var W = 640, H = 420;
  var dpr = 1;
  var hideStartHint = Boolean(INIT.hideStartHint);
  var particles = [];
  var popups = [];
  var confetti = [];
  var confettiElapsed = 0;
  var winSnapshot = null;
  var pendingWinSnapshot = false;
  var deaths = 0;
  var startTs = Date.now();
  var pausedAt = null;
  var hiddenAt = null;
  var paused = false;
  var silentPaused = false;
  var waitingForStart = true;
  var ended = false;
  var fatalReported = false;
  var rafId = null;
  var actionPulseTimer = null;

  function applyHighQualitySmoothing() {
    ctx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
  }

  function syncCanvasDpr() {
    var rawDpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    var cssScale = rect && rect.width > 80 ? rect.width / W : 1;
    var nextDpr = Math.max(1, Math.min(3, Math.max(rawDpr, cssScale * rawDpr)));
    var targetW = Math.round(W * nextDpr);
    var targetH = Math.round(H * nextDpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    dpr = nextDpr;
    applyHighQualitySmoothing();
  }
  syncCanvasDpr();
  window.addEventListener("resize", syncCanvasDpr);

  var shakeTimer = 0;
  var shakeDuration = 0.2;
  var shakeStrength = 0;
  var flashTimer = 0;
  var flashDuration = 0.16;
  var flashColor = "#DE6B7D";
  var lastSfxTs = {};
  var inSetup = false;
  var inSmokeTest = false;
  var inUserTick = false;
  var pendingEndPost = null;
  var lastHudScore = 0;
  var lastHudTotal = 0;
  var lastHudDeaths = 0;
  var lastHudTimeLeft = null;
  var lastHudHp = null;
  var lastHudMaxHp = null;
  var countdownArmed = false;
  var zeroTimeLeftSince = null;
  var lastHudSec = -1;
  var lastPostedHudKey = "";
  var asyncErrorCount = 0;
  var userTimeouts = [];
  var userIntervals = [];

  function clearUserTimers() {
    for (var ti = 0; ti < userTimeouts.length; ti++) clearTimeout(userTimeouts[ti]);
    for (var ii = 0; ii < userIntervals.length; ii++) clearInterval(userIntervals[ii]);
    userTimeouts = [];
    userIntervals = [];
  }

  function safeSetTimeout(fn, ms) {
    if (ended || fatalReported) return 0;
    var args = Array.prototype.slice.call(arguments, 2);
    var id = setTimeout(function () {
      var idx = userTimeouts.indexOf(id);
      if (idx !== -1) userTimeouts.splice(idx, 1);
      if (ended || fatalReported) return;
      if (typeof fn === "function") fn.apply(null, args);
    }, ms);
    userTimeouts.push(id);
    return id;
  }
  function safeClearTimeout(id) {
    var idx = userTimeouts.indexOf(id);
    if (idx !== -1) userTimeouts.splice(idx, 1);
    clearTimeout(id);
  }
  function safeSetInterval(fn, ms) {
    if (ended || fatalReported) return 0;
    var args = Array.prototype.slice.call(arguments, 2);
    var id = setInterval(function () {
      if (ended || fatalReported) {
        safeClearInterval(id);
        return;
      }
      if (paused || waitingForStart) return;
      if (typeof fn === "function") fn.apply(null, args);
    }, Math.max(16, Number(ms) || 16));
    userIntervals.push(id);
    return id;
  }
  function safeClearInterval(id) {
    var idx = userIntervals.indexOf(id);
    if (idx !== -1) userIntervals.splice(idx, 1);
    clearInterval(id);
  }

  var heroImg = null;
  var heroImgReady = false;
  var heroImgSource = String(INIT.heroSource || "");
  var backdropImg = null;
  var backdropImgReady = false;
  var lastBackdropDataUrl = null;
  var backdropFade = 0;
  var gameCallsClear = false;
  var rerenderPreviewFn = null;

  function parseCssColor(str) {
    if (typeof str !== "string") return null;
    var s = str.trim();
    if (s[0] === "#") {
      var hex = s.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        var r3 = parseInt(hex[0] + hex[0], 16);
        var g3 = parseInt(hex[1] + hex[1], 16);
        var b3 = parseInt(hex[2] + hex[2], 16);
        var a3 = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
        if (!isNaN(r3) && !isNaN(g3) && !isNaN(b3)) return [r3, g3, b3, a3];
      } else if (hex.length === 6 || hex.length === 8) {
        var r6 = parseInt(hex.slice(0, 2), 16);
        var g6 = parseInt(hex.slice(2, 4), 16);
        var b6 = parseInt(hex.slice(4, 6), 16);
        var a6 = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        if (!isNaN(r6) && !isNaN(g6) && !isNaN(b6)) return [r6, g6, b6, a6];
      }
      return null;
    }
    var m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
    if (m) {
      return [
        Math.max(0, Math.min(255, Number(m[1]) || 0)),
        Math.max(0, Math.min(255, Number(m[2]) || 0)),
        Math.max(0, Math.min(255, Number(m[3]) || 0)),
        m[4] != null ? Math.max(0, Math.min(1, Number(m[4]))) : 1
      ];
    }
    return null;
  }

  function colorLuminance(colorStr) {
    var rgba = parseCssColor(colorStr);
    if (!rgba) return null;
    return (0.2126 * rgba[0] + 0.7152 * rgba[1] + 0.0722 * rgba[2]) / 255;
  }

  function isDarkColor(colorStr) {
    var lum = colorLuminance(colorStr);
    return lum !== null && lum < 0.42;
  }
  var paletteIsDark = isDarkColor((INIT.palette && INIT.palette.bg) || "#F6F3FB");

  function shadeColor(colorStr, delta) {
    var rgba = parseCssColor(colorStr);
    if (!rgba) return null;
    var r = rgba[0], g = rgba[1], b = rgba[2], a = rgba[3];
    if (delta >= 0) {
      r = Math.round(r + (255 - r) * delta);
      g = Math.round(g + (252 - g) * delta);
      b = Math.round(b + (248 - b) * delta);
    } else {
      var f = Math.max(0, 1 + delta);
      r = Math.round(r * f);
      g = Math.round(g * f);
      b = Math.round(b * f);
    }
    if (a < 0.999) {
      return "rgba(" + r + "," + g + "," + b + "," + a.toFixed(3) + ")";
    }
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function loadBackdropImage(dataUrl) {
    if (typeof dataUrl !== "string" || dataUrl.indexOf("data:image/") !== 0) {
      lastBackdropDataUrl = null;
      backdropImg = null;
      backdropImgReady = false;
      backdropFade = 0;
      if (waitingForStart && typeof rerenderPreviewFn === "function") rerenderPreviewFn();
      return;
    }
    if (dataUrl === lastBackdropDataUrl && backdropImgReady && backdropImg) {
      return;
    }
    lastBackdropDataUrl = dataUrl;
    var img = new Image();
    var handled = false;
    function onReady() {
      if (handled) return;
      handled = true;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        backdropImg = img;
        backdropImgReady = true;
        backdropFade = waitingForStart ? 1 : 0;
        if (waitingForStart && typeof rerenderPreviewFn === "function") rerenderPreviewFn();
      }
    }
    img.onload = onReady;
    img.onerror = function () {
      lastBackdropDataUrl = null;
      backdropImg = null;
      backdropImgReady = false;
      backdropFade = 0;
    };
    img.src = dataUrl;
    if (img.complete && img.naturalWidth > 0) onReady();
  }
  if (INIT.backdropDataUrl) loadBackdropImage(INIT.backdropDataUrl);

  function drawBackdropCover(washColor, alphaScale) {
    if (!backdropImgReady || !backdropImg || backdropImg.naturalWidth <= 0) return false;
    var rawAlpha = alphaScale != null ? alphaScale : (backdropFade != null ? backdropFade : 1);
    var a = Math.max(0, Math.min(1, rawAlpha));
    if (a <= 0.005) return false;
    var iw = backdropImg.naturalWidth;
    var ih = backdropImg.naturalHeight;
    var scale = Math.max(W / iw, H / ih);
    var dw = iw * scale;
    var dh = ih * scale;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = a;
    ctx.drawImage(backdropImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // Soft muted wash so game actors and UI stay crisp over the painted world
    ctx.globalAlpha = (paletteIsDark ? 0.42 : 0.34) * a;
    ctx.fillStyle = washColor || (INIT.palette && INIT.palette.bg) || "#F6F3FB";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return true;
  }

  function loadHeroImage(dataUrl, sourceTag, onSettled) {
    if (typeof sourceTag === "function") {
      onSettled = sourceTag;
      sourceTag = undefined;
    }
    var settled = false;
    function finish() {
      if (settled) return;
      settled = true;
      if (typeof onSettled === "function") onSettled();
    }
    if (typeof dataUrl !== "string" || dataUrl.indexOf("data:image/") !== 0) {
      heroImg = null;
      heroImgReady = false;
      heroImgSource = "";
      finish();
      return;
    }
    var nextSource = typeof sourceTag === "string" ? sourceTag : heroImgSource;
    var img = new Image();
    img.onload = function () {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        heroImg = img;
        heroImgReady = true;
        heroImgSource = nextSource;
      }
      finish();
    };
    img.onerror = function () {
      heroImg = null;
      heroImgReady = false;
      heroImgSource = "";
      finish();
    };
    img.src = dataUrl;
    if (img.complete) {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        heroImg = img;
        heroImgReady = true;
        heroImgSource = nextSource;
      }
      finish();
    }
  }

  var pendingPress = { left: false, right: false, up: false, down: false, action: false };
  var latchedHeld = { left: false, right: false, up: false, down: false, action: false };
  var rawHeld = { left: false, right: false, up: false, down: false, action: false };
  var rawPointerDown = false;
  var latchedPointerDown = false;
  var pendingPointerPress = false;
  var pendingPointerRelease = false;
  var activePointerId = null;
  var gestureNotified = false;

  var inputState = {
    left: false, right: false, up: false, down: false, action: false,
    leftJustPressed: false, rightJustPressed: false, upJustPressed: false, downJustPressed: false, actionJustPressed: false,
    pointer: { x: 320, y: 210, down: false, justPressed: false, justReleased: false }
  };

  var activeMountId = Number(INIT.mountId) || 0;
  var activeRunId = 0;
  var compiledFactory = null;
  function post(type, data) {
    try { parent.postMessage({ type: type, mountId: activeMountId, runId: activeRunId, data: data }, "*"); } catch (e) {}
  }

  function notifyGesture() {
    if (gestureNotified) return;
    gestureNotified = true;
    post("arcade:gesture", {});
  }

  function postHudIfChanged(payload) {
    var key = [
      payload.coinsGot,
      payload.coinsTotal,
      payload.deaths,
      payload.timeSec,
      payload.timeLeftSec == null ? "" : Math.round(payload.timeLeftSec * 10),
      payload.hp == null ? "" : payload.hp,
      payload.maxHp == null ? "" : payload.maxHp
    ].join("|");
    if (key === lastPostedHudKey) return;
    lastPostedHudKey = key;
    post("arcade:hud", payload);
  }

  function reportFatalError(errMsg, opts) {
    if (fatalReported) return;
    fatalReported = true;
    ended = true;
    clearUserTimers();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    var o = opts || {};
    post("arcade:error", {
      error: String(errMsg || "Custom arcade error"),
      freeze: Boolean(o.freeze),
      repeated: Boolean(o.repeated),
      stage: o.stage || "tick"
    });
  }

  window.addEventListener("error", function (ev) {
    ev.preventDefault();
    asyncErrorCount++;
    var msg = (ev && ev.message) || "Uncaught custom game error";
    if (asyncErrorCount >= 3) {
      reportFatalError(msg, { repeated: true, stage: "async" });
    }
  });
  window.addEventListener("unhandledrejection", function (ev) {
    ev.preventDefault();
    asyncErrorCount++;
    var reason = ev && ev.reason;
    var msg = (reason && reason.message) || String(reason || "Unhandled rejection");
    if (asyncErrorCount >= 3) {
      reportFatalError(msg, { repeated: true, stage: "async" });
    }
  });

  function normalizeSfxName(raw) {
    var s = String(raw || "click").toLowerCase().trim();
    if (s === "place" || s === "token" || s === "drop" || s === "stone" || s === "piece" || s === "move" || s === "board") return "place";
    if (s === "flip" || s === "reversi" || s === "turn" || s === "card" || s === "capture" || s === "cascade") return "flip";
    if (s === "dash" || s === "whoosh" || s === "swoosh" || s === "dodge" || s === "evade") return "dash";
    if (s === "stomp" || s === "squash" || s === "bop" || s === "headstomp") return "stomp";
    if (s === "coin" || s === "gem" || s === "star" || s === "score" || s === "pickup" || s === "collect" || s === "point" || s === "ding" || s === "chime" || s === "pop") return "coin";
    if (s === "jump" || s === "flap" || s === "hop" || s === "bounce" || s === "boing" || s === "paddle" || s === "spring") return "jump";
    if (s === "laser" || s === "shoot" || s === "fire" || s === "pew" || s === "blast" || s === "shot" || s === "zap") return "laser";
    if (s === "hurt" || s === "hit" || s === "damage" || s === "crash" || s === "ouch" || s === "explode" || s === "explosion" || s === "lose" || s === "bonk" || s === "boom" || s === "smash") return "hurt";
    if (s === "boost" || s === "turbo" || s === "powerup" || s === "speed" || s === "speedup" || s === "shield" || s === "levelup") return "boost";
    if (s === "win" || s === "victory" || s === "goal" || s === "clear" || s === "fanfare") return "win";
    return "click";
  }

  function emitSfx(name, opts) {
    if (inSetup || inSmokeTest) return;
    var norm = normalizeSfxName(name);
    var now = performance.now();
    var minGap = norm === "coin" ? 30 : 45;
    if (lastSfxTs[norm] && now - lastSfxTs[norm] < minGap) return;
    lastSfxTs[norm] = now;
    var rawPitch = typeof opts === "number"
      ? opts
      : (opts && typeof opts === "object" && typeof opts.pitch === "number" ? opts.pitch : null);
    var rawVol = opts && typeof opts === "object" && typeof opts.volume === "number" ? opts.volume : null;
    var payload = { name: norm };
    if (rawPitch !== null && isFinite(rawPitch) && rawPitch > 0) {
      payload.pitch = Math.max(0.5, Math.min(2.5, rawPitch));
    }
    if (rawVol !== null && isFinite(rawVol) && rawVol > 0) {
      payload.volume = Math.max(0.1, Math.min(1.2, rawVol));
    }
    post("arcade:sfx", payload);
  }

  var lastFrameTs = performance.now();

  function getElapsedPlaySec() {
    if (inSmokeTest || waitingForStart) return 0;
    var refNow = pausedAt || hiddenAt || Date.now();
    return Math.max(0, Math.floor((refNow - startTs) / 1000));
  }

  function syncStartHint() {
    if (!startHintEl) return;
    if (ended || hideStartHint || silentPaused) {
      startHintEl.style.display = "none";
      return;
    }
    if (waitingForStart) {
      startHintEl.textContent = "Press an arrow or tap to start";
      startHintEl.style.display = "block";
    } else if (paused) {
      startHintEl.textContent = "Paused — tap or press a key to resume";
      startHintEl.style.display = "block";
    } else {
      startHintEl.style.display = "none";
    }
  }

  function setWaitingForStart(waiting) {
    waitingForStart = Boolean(waiting);
    syncStartHint();
  }

  function resumeFromDirectInput() {
    if (!paused || ended || fatalReported || hideStartHint || silentPaused) return false;
    paused = false;
    silentPaused = false;
    if (pausedAt && !waitingForStart) startTs += Date.now() - pausedAt;
    pausedAt = null;
    lastFrameTs = performance.now();
    syncStartHint();
    post("arcade:resumed", {});
    return true;
  }

  function beginPlayIfWaiting() {
    if (!waitingForStart || paused || ended || fatalReported) return;
    setWaitingForStart(false);
    startTs = Date.now();
    lastFrameTs = performance.now();
    post("arcade:started", {});
  }

  function setKeyState(name, isDown) {
    if (!(name in rawHeld)) return;
    var next = Boolean(isDown);
    if (next) {
      if (ended) return;
      if (paused && !resumeFromDirectInput()) return;
      beginPlayIfWaiting();
      if (!rawHeld[name]) {
        pendingPress[name] = true;
        latchedHeld[name] = true;
      }
    }
    rawHeld[name] = next;
    inputState[name] = next || latchedHeld[name];
  }

  function clearInputs() {
    rawHeld.left = false;
    rawHeld.right = false;
    rawHeld.up = false;
    rawHeld.down = false;
    rawHeld.action = false;
    latchedHeld.left = false;
    latchedHeld.right = false;
    latchedHeld.up = false;
    latchedHeld.down = false;
    latchedHeld.action = false;
    rawPointerDown = false;
    latchedPointerDown = false;
    pendingPointerPress = false;
    pendingPointerRelease = false;
    activePointerId = null;
    inputState.left = false;
    inputState.right = false;
    inputState.up = false;
    inputState.down = false;
    inputState.action = false;
    inputState.pointer.down = false;
    inputState.pointer.justPressed = false;
    inputState.pointer.justReleased = false;
  }

  function toCanvasCoords(e) {
    var r = canvas.getBoundingClientRect();
    var rawX = ((e.clientX - r.left) / Math.max(1, r.width)) * W;
    var rawY = ((e.clientY - r.top) / Math.max(1, r.height)) * H;
    return {
      x: Math.max(0, Math.min(W, rawX)),
      y: Math.max(0, Math.min(H, rawY))
    };
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") e.preventDefault();
    notifyGesture();
    if (ended) return;
    if (paused && !resumeFromDirectInput()) return;
    beginPlayIfWaiting();
    if (e.pointerType === "touch" && activePointerId !== null && e.pointerId !== activePointerId) {
      return;
    }
    activePointerId = e.pointerId != null ? e.pointerId : null;
    var p = toCanvasCoords(e);
    inputState.pointer.x = p.x;
    inputState.pointer.y = p.y;
    if (!rawPointerDown) pendingPointerPress = true;
    rawPointerDown = true;
    latchedPointerDown = true;
    inputState.pointer.down = true;
    try {
      if (typeof canvas.setPointerCapture === "function" && e.pointerId != null) {
        canvas.setPointerCapture(e.pointerId);
      }
    } catch (err) {}
  });
  canvas.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch" && activePointerId !== null && e.pointerId !== activePointerId) {
      return;
    }
    var p = toCanvasCoords(e);
    inputState.pointer.x = p.x;
    inputState.pointer.y = p.y;
  });
  window.addEventListener("pointerup", function (e) {
    if (activePointerId !== null && e && e.pointerId != null && e.pointerId !== activePointerId) {
      return;
    }
    activePointerId = null;
    if (rawPointerDown) pendingPointerRelease = true;
    rawPointerDown = false;
    inputState.pointer.down = latchedPointerDown;
  });
  window.addEventListener("pointercancel", function (e) {
    if (activePointerId !== null && e && e.pointerId != null && e.pointerId !== activePointerId) {
      return;
    }
    activePointerId = null;
    rawPointerDown = false;
    latchedPointerDown = false;
    inputState.pointer.down = false;
  });
  window.addEventListener("blur", function () {
    clearInputs();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (!paused && !ended && !waitingForStart && !hiddenAt) hiddenAt = Date.now();
      clearInputs();
    } else if (hiddenAt) {
      if (!waitingForStart) startTs += Date.now() - hiddenAt;
      hiddenAt = null;
    }
  });

  function mapKeyToInput(e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") return "left";
    if (k === "ArrowRight" || k === "d" || k === "D") return "right";
    if (k === "ArrowUp" || k === "w" || k === "W") return "up";
    if (k === "ArrowDown" || k === "s" || k === "S") return "down";
    if (k === " " || e.code === "Space" || k === "Enter") return "action";
    return null;
  }

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.preventDefault();
      post("arcade:escape", {});
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat && (e.key === "r" || e.key === "R")) {
      e.preventDefault();
      post("arcade:retry-key", {});
      return;
    }
    var mapped = mapKeyToInput(e);
    if (!mapped) return;
    e.preventDefault();
    notifyGesture();
    if (!e.repeat) setKeyState(mapped, true);
  });
  window.addEventListener("keyup", function (e) {
    var mapped = mapKeyToInput(e);
    if (!mapped) return;
    setKeyState(mapped, false);
  });

  window.addEventListener("message", function (ev) {
    var msg = ev.data || {};
    if (msg.type === "arcade:input") {
      var n = msg.name;
      if (n === "left" || n === "right" || n === "up" || n === "down" || n === "action") {
        setKeyState(n, msg.down);
      }
    } else if (msg.type === "arcade:action") {
      if (ended) return;
      if (paused && !resumeFromDirectInput()) return;
      beginPlayIfWaiting();
      pendingPress.action = true;
      latchedHeld.action = true;
      rawHeld.action = true;
      inputState.action = true;
      if (actionPulseTimer) clearTimeout(actionPulseTimer);
      actionPulseTimer = setTimeout(function () {
        rawHeld.action = false;
        inputState.action = latchedHeld.action;
        actionPulseTimer = null;
      }, 90);
    } else if (msg.type === "start" || msg.type === "arcade:start") {
      silentPaused = false;
      if (paused) {
        paused = false;
        pausedAt = null;
      }
      syncStartHint();
      beginPlayIfWaiting();
    } else if (msg.type === "arcade:stage-mode") {
      hideStartHint = Boolean(msg.active);
      syncStartHint();
    } else if (msg.type === "arcade:backdrop") {
      loadBackdropImage(msg.dataUrl || null);
    } else if (msg.type === "arcade:clear-input") {
      clearInputs();
    } else if (msg.type === "arcade:hero-image") {
      loadHeroImage(msg.dataUrl || null, typeof msg.heroSource === "string" ? msg.heroSource : "", function () {
        if (waitingForStart && typeof rerenderPreviewFn === "function") rerenderPreviewFn();
      });
    } else if (msg.type === "arcade:pause") {
      if (msg.silent) silentPaused = true;
      if (!paused) {
        paused = true;
        pausedAt = Date.now();
        clearInputs();
      }
      syncStartHint();
    } else if (msg.type === "arcade:resume") {
      silentPaused = false;
      if (paused) {
        paused = false;
        if (pausedAt && !waitingForStart) startTs += Date.now() - pausedAt;
        pausedAt = null;
        lastFrameTs = performance.now();
      }
      syncStartHint();
    } else if (msg.type === "arcade:init") {
      if (typeof msg.mountId === "number" && isFinite(msg.mountId)) {
        activeMountId = msg.mountId;
      }
    } else if (msg.type === "arcade:restart") {
      bootUserGame(typeof msg.runId === "number" ? msg.runId : undefined);
    }
  });

  function spawnParticles(x, y, opts, countArg) {
    var px = Number(x);
    var py = Number(y);
    if (!isFinite(px) || !isFinite(py)) return;
    var cfg = typeof opts === "string"
      ? { color: opts, count: countArg }
      : typeof opts === "number"
        ? { count: opts, color: (typeof countArg === "string" || Array.isArray(countArg)) ? countArg : undefined }
        : (opts || {});
    var count = Math.max(1, Math.min(40, Math.round(Number(cfg.count != null ? cfg.count : countArg) || 12)));
    var speed = Number(cfg.speed);
    if (!isFinite(speed) || speed <= 0) speed = 2.4;
    var size = Math.max(1.5, Math.min(14, Number(cfg.size) || 4));
    var gravity = isFinite(Number(cfg.gravity)) ? Number(cfg.gravity) : 0;
    var life = Math.max(6, Math.min(90, Math.round(Number(cfg.life) || 22)));
    var spread = isFinite(Number(cfg.spread)) ? Number(cfg.spread) : Math.PI * 2;
    var baseAngle = isFinite(Number(cfg.angle)) ? Number(cfg.angle) : 0;
    var colors = Array.isArray(cfg.color) && cfg.color.length
      ? cfg.color
      : [cfg.color || (INIT.palette && INIT.palette.accent2) || "#D6A85A"];

    for (var i = 0; i < count; i++) {
      if (particles.length >= 180) particles.shift();
      var a = spread >= Math.PI * 1.99
        ? (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3
        : baseAngle + (Math.random() - 0.5) * spread;
      var spd = speed * (0.55 + Math.random() * 0.85);
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: size,
        gravity: gravity,
        life: life,
        maxLife: life,
        color: colors[i % colors.length]
      });
    }
  }

  // Standard Unicode side-profile emojis natively face LEFT (-X); mirror them when facing/moving RIGHT (+X)
  var LEFT_FACING_EMOJI_RE = /(?:🐉|🐲|🏃|🚶|🚴|🏇|🤺|🏄|🏊|🦄|🦅|🐦|🐤|🦆|🦢|🦜|🦩|🐝|🐛|🐟|🐠|🐡|🦈|🐬|🐳|🐋|🦕|🦖|🐕|🐩|🐈|🐇|🦘|🐎|🦌|🐆|🐅|🐘|🦏|🦛|🐪|🐫|🦙|🐐|🐑|🐖|🐀|🐿|🦔|🚗|🏎|🚙|🚌|🚎|🚓|🚑|🚒|🚐|🛻|🚚|🚛|🚜|🛵|🏍|🚲|🛴|🚁|🚂|🚤|🛥)/u;
  var heroLastX = null;
  var heroFaceDir = 1;

  function drawKawaiiCatFallback(s) {
    var r = Math.max(7.5, s * 0.48);
    var rx = r * 1.05;
    var ry = r * 0.9;
    var headY = r * 0.08;
    var lw = Math.max(1.25, r * 0.135);
    var sides = [-1, 1];

    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Soft grounded shadow
    ctx.fillStyle = paletteIsDark ? "rgba(8, 6, 18, 0.38)" : "rgba(38, 24, 68, 0.24)";
    ctx.beginPath();
    ctx.ellipse(0, headY + ry * 0.92, rx * 0.8, ry * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pointed kitty ears with pastel-pink inner triangles
    for (var ei = 0; ei < 2; ei++) {
      var side = sides[ei];
      ctx.fillStyle = "#FFFDF9";
      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(side * rx * 0.82, headY - ry * 0.24);
      ctx.quadraticCurveTo(side * rx * 0.9, headY - ry * 0.82, side * rx * 0.72, headY - ry * 1.14);
      ctx.quadraticCurveTo(side * rx * 0.46, headY - ry * 1.0, side * rx * 0.2, headY - ry * 0.74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F9A8D4";
      ctx.beginPath();
      ctx.moveTo(side * rx * 0.7, headY - ry * 0.38);
      ctx.lineTo(side * rx * 0.66, headY - ry * 0.9);
      ctx.lineTo(side * rx * 0.36, headY - ry * 0.68);
      ctx.closePath();
      ctx.fill();
    }

    // Plump cream-white (#FFFDF9) head with subtle 2.5D chin shading & #312E81 stroke
    ctx.fillStyle = "#FFFDF9";
    ctx.beginPath();
    ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(221, 214, 254, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, headY + ry * 0.32, rx * 1.02, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFDF9";
    ctx.beginPath();
    ctx.ellipse(0, headY - ry * 0.06, rx * 0.98, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#312E81";
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Cute lavender aviator goggles perched on forehead
    var goggleY = headY - ry * 0.48;
    ctx.strokeStyle = "#312E81";
    ctx.lineWidth = Math.max(1.2, lw * 0.95);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.86, headY - ry * 0.32);
    ctx.quadraticCurveTo(0, goggleY - ry * 0.14, rx * 0.86, headY - ry * 0.32);
    ctx.stroke();

    ctx.fillStyle = "#A78BFA";
    ctx.strokeStyle = "#312E81";
    ctx.lineWidth = Math.max(1, lw * 0.78);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(-rx * 0.12, goggleY - ry * 0.09, rx * 0.24, ry * 0.18, ry * 0.08);
    } else {
      ctx.rect(-rx * 0.12, goggleY - ry * 0.09, rx * 0.24, ry * 0.18);
    }
    ctx.fill();
    ctx.stroke();

    for (var gi = 0; gi < 2; gi++) {
      var gs = sides[gi];
      var grx = r * 0.34;
      var gry = r * 0.24;
      ctx.save();
      ctx.translate(gs * rx * 0.37, goggleY);
      ctx.rotate(gs * 0.13);

      ctx.fillStyle = "#A78BFA";
      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = Math.max(1.05, lw * 0.82);
      ctx.beginPath();
      ctx.ellipse(0, 0, grx, gry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#DDD6FE";
      ctx.beginPath();
      ctx.ellipse(0, 0, grx * 0.7, gry * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-grx * 0.22, -gry * 0.2, Math.max(0.85, r * 0.072), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rosy pink cheek ovals (#F9A8D4)
    ctx.fillStyle = "#F9A8D4";
    for (var ci = 0; ci < 2; ci++) {
      ctx.beginPath();
      ctx.ellipse(sides[ci] * rx * 0.56, headY + ry * 0.24, r * 0.18, r * 0.105, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glossy #312E81 oval eyes with white sparkle catchlights
    for (var yi = 0; yi < 2; yi++) {
      var ex = sides[yi] * rx * 0.34;
      var ey = headY + ry * 0.09;
      ctx.fillStyle = "#312E81";
      ctx.beginPath();
      ctx.ellipse(ex, ey, Math.max(1.2, r * 0.125), Math.max(1.45, r * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(ex - r * 0.038, ey - r * 0.052, Math.max(0.75, r * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny :3 cat mouth
    var mw = Math.max(1.1, r * 0.125);
    var my = headY + ry * 0.19;
    ctx.strokeStyle = "#312E81";
    ctx.lineWidth = Math.max(1.05, r * 0.095);
    ctx.beginPath();
    ctx.arc(-mw, my, mw, Math.PI * 0.88, 0, true);
    ctx.arc(mw, my, mw, Math.PI, Math.PI * 0.12, true);
    ctx.stroke();

    ctx.restore();
  }

  function drawHeroInternal(x, y, size, angle, flipX) {
    var hx = Number(x);
    var hy = Number(y);
    if (!isFinite(hx) || !isFinite(hy)) return;
    if (!inSetup && !inSmokeTest) {
      if (heroLastX !== null) {
        if (hx - heroLastX > 0.6) heroFaceDir = 1;
        else if (hx - heroLastX < -0.6) heroFaceDir = -1;
      }
      heroLastX = hx;
    }
    var rawSize = Number(size);
    var s = Math.max(10, isFinite(rawSize) && rawSize > 0 ? rawSize : 32);
    var ang = isFinite(Number(angle)) ? Number(angle) : 0;
    ctx.save();
    ctx.translate(hx, hy);
    if (ang) ctx.rotate(ang);
    if (heroImgReady && heroImg && heroImg.naturalWidth > 0) {
      if (flipX === true || (flipX == null && heroFaceDir < 0)) ctx.scale(-1, 1);
      var aspect = heroImg.naturalWidth / heroImg.naturalHeight;
      var isCleanSprite = heroImgSource === "kawaii-hero" || heroImgSource === "ai-character";
      if (isCleanSprite) {
        var maxClean = Math.max(16, s * 1.42);
        var dwClean = aspect >= 1 ? maxClean : maxClean * aspect;
        var dhClean = aspect >= 1 ? maxClean / aspect : maxClean;

        // Soft grounded ambient shadow
        ctx.fillStyle = paletteIsDark ? "rgba(8, 6, 18, 0.36)" : "rgba(38, 24, 68, 0.24)";
        ctx.beginPath();
        ctx.ellipse(0, dhClean * 0.3, Math.max(4, dwClean * 0.33), Math.max(2, dhClean * 0.12), 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle warm halo so dark #312E81 outlines pop on both pastel & night worlds
        var haloR = maxClean * 0.45;
        var halo = ctx.createRadialGradient(0, 0, haloR * 0.16, 0, 0, haloR);
        halo.addColorStop(0, paletteIsDark ? "rgba(238, 232, 255, 0.24)" : "rgba(255, 250, 245, 0.3)");
        halo.addColorStop(0.65, "rgba(221, 214, 254, 0.12)");
        halo.addColorStop(1, "rgba(221, 214, 254, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        applyHighQualitySmoothing();
        ctx.shadowColor = paletteIsDark ? "rgba(8, 6, 18, 0.42)" : "rgba(49, 46, 129, 0.26)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;
        ctx.drawImage(heroImg, -dwClean / 2, -dhClean / 2, dwClean, dhClean);
        ctx.restore();
      } else {
        var maxDim = Math.max(12, s * 1.16);
        var dw = aspect >= 1 ? maxDim : maxDim * aspect;
        var dh = aspect >= 1 ? maxDim / aspect : maxDim;
        // Soft die-cut paper sticker backing so dark-ink kid doodles pop on dark space/noir worlds too
        var stickerR = Math.max(dw, dh) * 0.54;
        ctx.save();
        ctx.shadowColor = paletteIsDark ? "rgba(6, 5, 14, 0.38)" : "rgba(24, 22, 36, 0.22)";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(0, 0, stickerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        applyHighQualitySmoothing();
        ctx.drawImage(heroImg, -dw / 2, -dh / 2, dw, dh);
      }
    } else {
      var heroGlyph = String((INIT.sprites && INIT.sprites.hero) || "");
      var useKawaiiFallback =
        !heroGlyph ||
        /^(?:🦊|🐱|😺|😸|😻|🐈|🐾|🟡|🟣|🔵|🔴|🟢|🟠|⚪|⚫|🎮|✨|⭐|🌟|👾|🤖|🙂|😊)$/.test(heroGlyph);
      if (useKawaiiFallback) {
        drawKawaiiCatFallback(s);
      } else {
        ctx.save();
        ctx.fillStyle = paletteIsDark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.74)";
        ctx.strokeStyle = paletteIsDark ? "rgba(255, 255, 255, 0.26)" : "rgba(123, 111, 168, 0.26)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 1, s * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        var mirrorGlyph = typeof flipX === "boolean"
          ? flipX
          : (!LEFT_FACING_EMOJI_RE.test(heroGlyph) ? false : heroFaceDir >= 0 && !/➡️/.test(heroGlyph));
        if (mirrorGlyph) ctx.scale(-1, 1);
        ctx.shadowColor = paletteIsDark ? "rgba(6, 5, 14, 0.36)" : "rgba(24, 22, 36, 0.22)";
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 2;
        ctx.font = Math.round(s * 0.88) + "px 'Apple Color Emoji','Segoe UI Emoji',sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(heroGlyph, 0, 0);
      }
    }
    ctx.restore();
  }

  var sdk = {
    width: W,
    height: H,
    ctx: ctx,
    sprites: INIT.sprites,
    theme: INIT.theme,
    palette: INIT.palette || { bg: "#F6F3FB", surface: "#EAE4F6", accent: "#7B6FA8", ink: "#2C283B", accent2: "#D6A85A", hazard: "#C96A7B", good: "#589B7C" },
    twist: INIT.twist || "",
    level: Number(INIT.level) || 1,
    totalLevels: Number(INIT.totalLevels) || 5,
    grid: INIT.grid,
    difficultyScale: INIT.difficultyScale,
    state: {},
    get time() {
      if (inSmokeTest || waitingForStart) return 0;
      var refNow = pausedAt || hiddenAt || Date.now();
      return Math.max(0, (refNow - startTs) / 1000);
    },
    get backdrop() {
      return backdropImgReady ? backdropImg : null;
    },
    get hasCustomHero() {
      return Boolean(heroImgReady && heroImg && heroImg.naturalWidth > 0);
    },
    sketchEntities: function () {
      var g = INIT.grid || [];
      var rows = g.length || 7;
      var cols = (g[0] && g[0].length) || 12;
      var cw = W / cols, ch = H / rows;
      var out = { cols: cols, rows: rows, player: { x: 80, y: 210 }, goal: { x: 560, y: 210 }, walls: [], coins: [], foes: [] };
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var sym = g[y][x];
          var cx = (x + 0.5) * cw, cy = (y + 0.5) * ch;
          if (sym === "#") out.walls.push({ x: x * cw, y: y * ch, w: cw, h: ch });
          else if (sym === "o") out.coins.push({ x: cx, y: cy });
          else if (sym === "x") out.foes.push({ x: cx, y: cy });
          else if (sym === "P") out.player = { x: cx, y: cy };
          else if (sym === "F") out.goal = { x: cx, y: cy };
        }
      }
      return out;
    },
    clear: function (bg) {
      gameCallsClear = true;
      var fill = bg || (INIT.palette && INIT.palette.bg) || "#F6F3FB";
      if (typeof fill === "string" && parseCssColor(fill)) {
        paletteIsDark = isDarkColor(fill);
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!backdropImgReady && typeof fill === "string") {
        var topTint = shadeColor(fill, 0.045);
        var botTint = shadeColor(fill, -0.055);
        if (topTint && botTint) {
          var grad = ctx.createLinearGradient(0, 0, 0, H);
          grad.addColorStop(0, topTint);
          grad.addColorStop(0.55, fill);
          grad.addColorStop(1, botTint);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = fill;
        }
      } else {
        ctx.fillStyle = fill;
      }
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      if (backdropImgReady) {
        drawBackdropCover(fill, backdropFade);
      }
    },
    drawBlock3D: function (x, y, w, h, color, depth) {
      var bx = Number(x);
      var by = Number(y);
      var bw = Number(w);
      var bh = Number(h);
      if (!isFinite(bx) || !isFinite(by) || !isFinite(bw) || !isFinite(bh) || bw <= 0 || bh <= 0) return;

      var opts = (depth && typeof depth === "object") ? depth : null;
      var rawDepth = opts
        ? Number(opts.depth)
        : (typeof depth === "number" ? depth : Math.round(Math.min(bw, bh) * 0.22));
      if (!isFinite(rawDepth)) rawDepth = Math.round(Math.min(bw, bh) * 0.22);
      var d = Math.max(2, Math.min(24, rawDepth, bh * 0.45));
      var rad = opts && opts.r != null
        ? Math.max(0, Number(opts.r) || 0)
        : opts && opts.radius != null
          ? Math.max(0, Number(opts.radius) || 0)
          : Math.max(2, Math.min(8, bw * 0.2, bh * 0.2));
      var baseCol = (typeof color === "string" && color) ? color : ((INIT.palette && INIT.palette.accent) || "#7B6FA8");

      var topLight = shadeColor(baseCol, 0.18);
      var topDark = shadeColor(baseCol, -0.04);
      var sideCol = shadeColor(baseCol, -0.26);
      var rightShade = shadeColor(baseCol, -0.34);

      function traceRounded(rx, ry, rw, rh, rr) {
        var rClamped = Math.max(0, Math.min(rr, rw / 2, rh / 2));
        ctx.beginPath();
        if (rClamped > 0 && typeof ctx.roundRect === "function") {
          ctx.roundRect(rx, ry, rw, rh, rClamped);
        } else {
          ctx.rect(rx, ry, rw, rh);
        }
      }

      ctx.save();
      if (opts && typeof opts.alpha === "number") {
        ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
      }

      // Soft drop shadow cast down-right (lit from top-left)
      var shDx = Math.max(1.5, Math.min(5, d * 0.36));
      var shDy = Math.max(2, Math.min(7, d * 0.52));
      ctx.fillStyle = paletteIsDark ? "rgba(6, 5, 14, 0.34)" : "rgba(24, 22, 36, 0.17)";
      traceRounded(bx + shDx, by + shDy, bw, bh, rad);
      ctx.fill();

      // Darker front/side body face
      traceRounded(bx, by, bw, bh, rad);
      if (sideCol) {
        ctx.fillStyle = sideCol;
        ctx.fill();
      } else {
        ctx.fillStyle = baseCol;
        ctx.fill();
        ctx.fillStyle = "rgba(20, 18, 32, 0.28)";
        ctx.fill();
      }

      // Subtle right-edge depth strip on side face for top-left lighting
      if (bw >= 10 && bh >= 8) {
        var sideStrip = Math.max(2, Math.min(6, bw * 0.14));
        ctx.save();
        traceRounded(bx, by, bw, bh, rad);
        ctx.clip();
        ctx.fillStyle = rightShade || "rgba(16, 14, 28, 0.16)";
        ctx.fillRect(bx + bw - sideStrip, by, sideStrip, bh);
        ctx.restore();
      }

      // Lighter top face (lit from top-left)
      var topH = Math.max(2, bh - d);
      traceRounded(bx, by, bw, topH, rad);
      if (topLight && topDark) {
        var grad = ctx.createLinearGradient(bx, by, bx + bw * 0.55, by + topH);
        grad.addColorStop(0, topLight);
        grad.addColorStop(1, topDark);
        ctx.fillStyle = grad;
        ctx.fill();
      } else {
        ctx.fillStyle = baseCol;
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
        ctx.fill();
      }

      // Crisp top-left rim highlight
      if (bw >= 6 && topH >= 4) {
        ctx.strokeStyle = paletteIsDark ? "rgba(255, 255, 255, 0.28)" : "rgba(255, 255, 255, 0.36)";
        ctx.lineWidth = 1.2;
        traceRounded(bx + 0.75, by + 0.75, Math.max(1, bw - 1.5), Math.max(1, topH - 1.5), Math.max(1, rad - 0.75));
        ctx.stroke();
      }

      ctx.restore();
    },
    shadow: function (x, y, r, fourthArg) {
      var sx = Number(x);
      var sy = Number(y);
      var rawR = Number(r);
      if (!isFinite(sx) || !isFinite(sy)) return;
      var rx = Math.max(2, isFinite(rawR) && rawR > 0 ? rawR : 14);
      var ry = Math.max(1.5, rx * 0.38);
      var alpha = paletteIsDark ? 0.3 : 0.22;
      if (typeof fourthArg === "number" && isFinite(fourthArg)) {
        if (fourthArg > 1) ry = Math.max(1.5, fourthArg);
        else alpha = Math.max(0.03, Math.min(0.55, fourthArg));
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ry / rx);
      var grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, "rgba(8, 6, 16, " + alpha.toFixed(3) + ")");
      grad.addColorStop(0.6, "rgba(8, 6, 16, " + (alpha * 0.5).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(8, 6, 16, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    rect: function (x, y, w, h, fill, opts) {
      var rx = Number(x);
      var ry = Number(y);
      var rw = Number(w);
      var rh = Number(h);
      if (!isFinite(rx) || !isFinite(ry) || !isFinite(rw) || !isFinite(rh)) return;
      if (rw < 0) { rx += rw; rw = -rw; }
      if (rh < 0) { ry += rh; rh = -rh; }
      ctx.save();
      var fillVal = fill;
      var cfg;
      if (fill && typeof fill === "object") {
        cfg = fill;
        fillVal = cfg.fill !== undefined ? cfg.fill : cfg.color;
      } else {
        cfg = typeof opts === "number" ? { r: opts } : typeof opts === "string" ? { stroke: opts } : (opts || {});
      }
      if (typeof cfg.alpha === "number") ctx.globalAlpha = Math.max(0, Math.min(1, cfg.alpha));
      var r = Math.max(0, Number(cfg.r != null ? cfg.r : cfg.radius) || 0);
      ctx.beginPath();
      if (r > 0 && typeof ctx.roundRect === "function") {
        ctx.roundRect(rx, ry, rw, rh, r);
      } else {
        ctx.rect(rx, ry, rw, rh);
      }
      if (fillVal !== null && fillVal !== "none") {
        ctx.fillStyle = fillVal || (INIT.palette && INIT.palette.accent) || "#7B6FA8";
        ctx.fill();
      }
      if (cfg.stroke) {
        ctx.strokeStyle = cfg.stroke;
        ctx.lineWidth = Number(cfg.lineWidth) || 2;
        ctx.stroke();
      }
      ctx.restore();
      // If a game clears the whole screen with sdk.rect(0, 0, W, H, bg), adapt darkness & reveal painted backdrop
      if (
        fillVal &&
        fillVal !== "none" &&
        rx <= 0 &&
        ry <= 0 &&
        rw >= W &&
        rh >= H &&
        !cfg.stroke &&
        cfg.alpha == null
      ) {
        if (typeof fillVal === "string" && parseCssColor(fillVal)) {
          paletteIsDark = isDarkColor(fillVal);
        }
        if (backdropImgReady) {
          gameCallsClear = true;
          drawBackdropCover(typeof fillVal === "string" ? fillVal : null, backdropFade);
        }
      }
    },
    circle: function (x, y, r, fill, opts) {
      var cx = Number(x);
      var cy = Number(y);
      var rad = Number(r);
      if (!isFinite(cx) || !isFinite(cy) || !isFinite(rad) || rad <= 0) return;
      ctx.save();
      var fillVal = fill;
      var cfg;
      if (fill && typeof fill === "object") {
        cfg = fill;
        fillVal = cfg.fill !== undefined ? cfg.fill : cfg.color;
      } else {
        cfg = typeof opts === "string" ? { stroke: opts } : (opts || {});
      }
      if (typeof cfg.alpha === "number") ctx.globalAlpha = Math.max(0, Math.min(1, cfg.alpha));
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      if (fillVal !== null && fillVal !== "none") {
        ctx.fillStyle = fillVal || (INIT.palette && INIT.palette.accent2) || "#D6A85A";
        ctx.fill();
      }
      if (cfg.stroke) {
        ctx.strokeStyle = cfg.stroke;
        ctx.lineWidth = Number(cfg.lineWidth) || 2;
        ctx.stroke();
      }
      ctx.restore();
    },
    line: function (x1, y1, x2, y2, color, width) {
      var lx1 = Number(x1), ly1 = Number(y1), lx2 = Number(x2), ly2 = Number(y2);
      if (!isFinite(lx1) || !isFinite(ly1) || !isFinite(lx2) || !isFinite(ly2)) return;
      ctx.save();
      ctx.strokeStyle = color || (INIT.palette && INIT.palette.accent) || "#7B6FA8";
      ctx.lineWidth = Math.max(0.5, Number(width) || 2);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lx1, ly1);
      ctx.lineTo(lx2, ly2);
      ctx.stroke();
      ctx.restore();
    },
    text: function (str, x, y, opts, fifthArg, sixthArg) {
      var tx = Number(x);
      var ty = Number(y);
      if (!isFinite(tx) || !isFinite(ty)) return;
      ctx.save();
      var cfg;
      var size;
      if (typeof opts === "number") {
        cfg = typeof fifthArg === "string" ? { color: fifthArg } : (fifthArg || {});
        size = opts;
      } else if (typeof opts === "string") {
        cfg = { color: opts };
        size = fifthArg;
      } else {
        cfg = opts || {};
        size = fifthArg != null ? fifthArg : cfg.size;
      }
      if (
        typeof sixthArg === "string" &&
        !cfg.align &&
        (sixthArg === "left" || sixthArg === "right" || sixthArg === "center" || sixthArg === "start" || sixthArg === "end")
      ) {
        cfg = Object.assign({}, cfg, { align: sixthArg });
      }
      size = Math.max(8, Math.min(96, Number(size) || 18));
      var weight = cfg.bold === false ? "500" : "700";
      if (typeof cfg.alpha === "number") ctx.globalAlpha = Math.max(0, Math.min(1, cfg.alpha));
      ctx.font = weight + " " + size + "px 'Plus Jakarta Sans', 'DM Sans', system-ui, -apple-system, sans-serif";
      ctx.textAlign = cfg.align || "center";
      ctx.textBaseline = cfg.baseline || "middle";
      var txt = String(str == null ? "" : str);
      var fillCol = cfg.color || (INIT.palette && INIT.palette.ink) || "#23222B";
      var lines = txt.indexOf("\\n") !== -1 ? txt.split(/\\r?\\n/) : [txt];
      var lineStep = size * 1.22;
      var baseLine = cfg.baseline || "middle";
      var startY = ty;
      if (lines.length > 1) {
        if (baseLine === "middle") startY = ty - ((lines.length - 1) * lineStep) / 2;
        else if (baseLine === "bottom" || baseLine === "alphabetic" || baseLine === "ideographic") {
          startY = ty - (lines.length - 1) * lineStep;
        }
      }
      if (cfg.stroke) {
        ctx.strokeStyle = cfg.stroke;
        ctx.lineWidth = Number(cfg.lineWidth) || 3;
        ctx.lineJoin = "round";
        for (var li = 0; li < lines.length; li++) {
          var ly = startY + li * lineStep;
          if (cfg.maxWidth) ctx.strokeText(lines[li], tx, ly, cfg.maxWidth);
          else ctx.strokeText(lines[li], tx, ly);
        }
      } else if (backdropImgReady) {
        var txtLum = colorLuminance(fillCol);
        var darkHalo = txtLum !== null ? txtLum > 0.55 : paletteIsDark;
        ctx.shadowColor = darkHalo ? "rgba(10, 8, 18, 0.62)" : "rgba(255, 255, 255, 0.82)";
        ctx.shadowBlur = 4;
      }
      ctx.fillStyle = fillCol;
      for (var lj = 0; lj < lines.length; lj++) {
        var fy = startY + lj * lineStep;
        if (cfg.maxWidth) ctx.fillText(lines[lj], tx, fy, cfg.maxWidth);
        else ctx.fillText(lines[lj], tx, fy);
      }
      ctx.restore();
    },
    drawHero: function (x, y, size, angle, flipX) {
      drawHeroInternal(x, y, size || 32, angle || 0, flipX);
    },
    drawSprite: function (emoji, x, y, size, angle, flipX) {
      var sx = Number(x);
      var sy = Number(y);
      if (!isFinite(sx) || !isFinite(sy)) return;
      if (emoji && INIT.sprites && emoji === INIT.sprites.hero) {
        drawHeroInternal(sx, sy, size || 28, angle || 0, flipX);
        return;
      }
      var rawSize = Number(size);
      var pxSize = Math.max(8, isFinite(rawSize) && rawSize > 0 ? rawSize : 28);
      var ang = isFinite(Number(angle)) ? Number(angle) : 0;
      ctx.save();
      ctx.translate(sx, sy);
      if (ang) ctx.rotate(ang);
      if (flipX === true) ctx.scale(-1, 1);
      ctx.shadowColor = paletteIsDark ? "rgba(6, 5, 14, 0.34)" : "rgba(24, 22, 36, 0.2)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 3;
      ctx.font = Math.round(pxSize) + "px 'Apple Color Emoji','Segoe UI Emoji',sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(emoji || "⭐"), 0, 0);
      ctx.restore();
    },
    drawBar: function (x, y, w, h, ratio, color, trackColor) {
      var bx = Number(x);
      var by = Number(y);
      var bw = Number(w);
      var bh = Number(h);
      if (!isFinite(bx) || !isFinite(by) || !isFinite(bw) || !isFinite(bh) || bw <= 0 || bh <= 0) return;
      var r = Math.max(0, Math.min(1, Number(ratio) || 0));
      var fillCol = color || (INIT.palette && INIT.palette.good) || "#589B7C";
      var rad = Math.min(6, bh / 2);
      var fillW = bw * r;
      var fillRad = Math.min(rad, fillW / 2);
      ctx.save();
      ctx.fillStyle = (typeof trackColor === "string" && trackColor)
        ? trackColor
        : (paletteIsDark ? "rgba(255, 255, 255, 0.16)" : "rgba(35, 34, 43, 0.14)");
      if (typeof ctx.roundRect === "function") {
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, rad);
        ctx.fill();
        ctx.strokeStyle = paletteIsDark ? "rgba(255, 255, 255, 0.22)" : "rgba(35, 34, 43, 0.14)";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (fillW > 0) {
          ctx.fillStyle = fillCol;
          ctx.beginPath();
          ctx.roundRect(bx, by, fillW, bh, fillRad);
          ctx.fill();
          if (bh >= 6 && fillW >= 4) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
            ctx.beginPath();
            ctx.roundRect(bx, by, fillW, Math.max(2, bh * 0.42), fillRad);
            ctx.fill();
          }
        }
      } else {
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = fillCol;
        ctx.fillRect(bx, by, fillW, bh);
      }
      ctx.restore();
    },
    particles: function (x, y, opts, countArg) {
      if (inSetup || inSmokeTest) return;
      spawnParticles(x, y, opts, countArg);
    },
    burst: function (x, y, color, count) {
      if (inSetup || inSmokeTest) return;
      spawnParticles(x, y, { color: color || (INIT.palette && INIT.palette.accent2) || "#D6A85A", count: count || 12 });
    },
    shake: function (strength, duration) {
      if (inSetup || inSmokeTest) return;
      var s = Math.max(1, Math.min(28, Number(strength) || 8));
      var d = Math.max(0.05, Math.min(1.0, Number(duration) || 0.22));
      shakeStrength = Math.max(shakeStrength, s);
      shakeDuration = Math.max(shakeDuration, d);
      shakeTimer = Math.max(shakeTimer, d);
    },
    flash: function (color, duration) {
      if (inSetup || inSmokeTest) return;
      flashColor = typeof color === "string" && color ? color : ((INIT.palette && INIT.palette.hazard) || "#C96A7B");
      flashDuration = Math.max(0.05, Math.min(0.6, Number(duration) || 0.16));
      flashTimer = flashDuration;
    },
    sfx: function (name, opts) {
      emitSfx(name, opts);
    },
    popup: function (x, y, text, color) {
      if (inSetup || inSmokeTest) return;
      if (typeof x === "string" && typeof y === "number") {
        var swapTxt = x;
        x = y;
        y = text;
        text = swapTxt;
      }
      if (popups.length >= 24) popups.shift();
      var px = Math.max(46, Math.min(W - 46, isFinite(Number(x)) ? Number(x) : W / 2));
      var py = Math.max(22, Math.min(H - 18, isFinite(Number(y)) ? Number(y) : H / 2));
      for (var attempt = 0; attempt < 3; attempt++) {
        var overlap = false;
        for (var pi = 0; pi < popups.length; pi++) {
          var existing = popups[pi];
          if (existing.life > 16 && Math.abs(existing.x - px) < 84 && Math.abs(existing.y - py) < 18) {
            overlap = true;
            break;
          }
        }
        if (!overlap) break;
        py = py >= 42 ? py - 20 : py + 20;
      }
      popups.push({
        x: px,
        y: Math.max(18, Math.min(H - 16, py)),
        text: String(text || ""),
        color: color || (INIT.palette && INIT.palette.ink) || "#23222B",
        life: 36,
        maxLife: 36
      });
    },
    clamp: function (v, min, max) { return Math.max(min, Math.min(max, v)); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (min, max) {
      var lo = Number(min) || 0;
      var hi = max == null ? lo : Number(max);
      if (max == null) { hi = lo; lo = 0; }
      return lo + Math.random() * (hi - lo);
    },
    dist: function (x1, y1, x2, y2) {
      if (x1 && typeof x1 === "object" && y1 && typeof y1 === "object") {
        return Math.hypot((Number(y1.x) || 0) - (Number(x1.x) || 0), (Number(y1.y) || 0) - (Number(x1.y) || 0));
      }
      return Math.hypot(x2 - x1, y2 - y1);
    },
    overlap: function (ax, ay, ar, bx, by, br) {
      if (ax && typeof ax === "object" && ay && typeof ay === "object") {
        var ra = Number(ax.r != null ? ax.r : ax.radius) || 12;
        var rb = Number(ay.r != null ? ay.r : ay.radius) || 12;
        return Math.hypot((Number(ay.x) || 0) - (Number(ax.x) || 0), (Number(ay.y) || 0) - (Number(ax.y) || 0)) < (ra + rb);
      }
      return Math.hypot(bx - ax, by - ay) < (ar + br);
    },
    hitRect: function (ax, ay, aw, ah, bx, by, bw, bh) {
      if (ax && typeof ax === "object" && ay && typeof ay === "object") {
        var rx1 = Number(ax.x) || 0, ry1 = Number(ax.y) || 0, rw1 = Number(ax.w) || 0, rh1 = Number(ax.h) || 0;
        var rx2 = Number(ay.x) || 0, ry2 = Number(ay.y) || 0, rw2 = Number(ay.w) || 0, rh2 = Number(ay.h) || 0;
        return rx1 < rx2 + rw2 && rx1 + rw1 > rx2 && ry1 < ry2 + rh2 && ry1 + rh1 > ry2;
      }
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    },
    circleRect: function (cx, cy, cr, rx, ry, rw, rh) {
      var x, y, r, bx, by, bw, bh;
      if (cx && typeof cx === "object" && cy && typeof cy === "object") {
        x = Number(cx.x);
        y = Number(cx.y);
        r = Number(cx.r != null ? cx.r : cx.radius);
        bx = Number(cy.x);
        by = Number(cy.y);
        bw = Number(cy.w != null ? cy.w : cy.width);
        bh = Number(cy.h != null ? cy.h : cy.height);
      } else {
        x = Number(cx);
        y = Number(cy);
        r = Number(cr);
        bx = Number(rx);
        by = Number(ry);
        bw = Number(rw);
        bh = Number(rh);
      }
      if (!isFinite(x) || !isFinite(y) || !isFinite(r) || r <= 0 || !isFinite(bx) || !isFinite(by) || !isFinite(bw) || !isFinite(bh)) {
        return false;
      }
      var minX = bw >= 0 ? bx : bx + bw;
      var maxX = bw >= 0 ? bx + bw : bx;
      var minY = bh >= 0 ? by : by + bh;
      var maxY = bh >= 0 ? by + bh : by;
      var nx = Math.max(minX, Math.min(x, maxX));
      var ny = Math.max(minY, Math.min(y, maxY));
      var dx = x - nx, dy = y - ny;
      return dx * dx + dy * dy < r * r;
    },
    hud: function (h) {
      var nextTotal = Number(h && h.total);
      if (isFinite(nextTotal) && nextTotal >= 0) {
        if (!inSmokeTest || lastHudTotal === 0) lastHudTotal = Math.round(nextTotal);
      }
      if (inSetup || inSmokeTest) {
        if (typeof (h && h.timeLeftSec) === "number" && isFinite(h.timeLeftSec) && h.timeLeftSec > 0) {
          if (!inSmokeTest || lastHudTimeLeft === null) lastHudTimeLeft = Math.ceil(h.timeLeftSec);
        }
        if (inSetup) {
          var initScore = Number(h && h.score);
          if (isFinite(initScore) && initScore >= 0) lastHudScore = Math.round(initScore);
          if (typeof (h && h.hp) === "number" && isFinite(h.hp)) lastHudHp = Math.max(0, Math.round(h.hp));
          if (typeof (h && h.maxHp) === "number" && isFinite(h.maxHp) && h.maxHp > 0) lastHudMaxHp = Math.round(h.maxHp);
        }
        return;
      }
      if (h && h.timeLeftSec === null) {
        lastHudTimeLeft = null;
        countdownArmed = false;
        zeroTimeLeftSince = null;
      } else if (typeof (h && h.timeLeftSec) === "number" && isFinite(h.timeLeftSec)) {
        if (h.timeLeftSec > 0) {
          countdownArmed = true;
          zeroTimeLeftSince = null;
          lastHudTimeLeft = Math.ceil(h.timeLeftSec);
        } else if (countdownArmed) {
          lastHudTimeLeft = 0;
          if (!zeroTimeLeftSince) zeroTimeLeftSince = Date.now();
          else if (Date.now() - zeroTimeLeftSince > 1500) {
            lastHudTimeLeft = null;
            countdownArmed = false;
            zeroTimeLeftSince = null;
          }
        } else {
          lastHudTimeLeft = null;
        }
      } else if (h && h.timeLeftSec === undefined && !countdownArmed) {
        lastHudTimeLeft = null;
      }
      var elapsed = getElapsedPlaySec();
      var rawScore = Number(h && h.score);
      lastHudScore = isFinite(rawScore) ? Math.max(0, Math.round(rawScore)) : 0;
      lastHudSec = elapsed;
      if (typeof (h && h.deaths) === "number" && isFinite(h.deaths)) {
        lastHudDeaths = Math.max(deaths, lastHudDeaths, Math.max(0, Math.round(h.deaths)));
      }
      if (typeof (h && h.hp) === "number" && isFinite(h.hp)) {
        lastHudHp = Math.max(0, Math.round(h.hp));
      }
      if (typeof (h && h.maxHp) === "number" && isFinite(h.maxHp) && h.maxHp > 0) {
        lastHudMaxHp = Math.round(h.maxHp);
      }
      var hudDeaths = Math.max(deaths, lastHudDeaths);
      postHudIfChanged({
        coinsGot: lastHudScore,
        coinsTotal: lastHudTotal,
        deaths: hudDeaths,
        timeSec: elapsed,
        timeLeftSec: lastHudTimeLeft,
        hp: lastHudHp,
        maxHp: lastHudMaxHp
      });
    },
    hurt: function () {
      if (inSetup || inSmokeTest || ended) return;
      deaths++;
      if (deaths > lastHudDeaths) lastHudDeaths = deaths;
      sdk.shake(6, 0.16);
      sdk.flash("rgba(222, 107, 125, 0.35)", 0.16);
      emitSfx("hurt");
      postHudIfChanged({
        coinsGot: lastHudScore,
        coinsTotal: lastHudTotal,
        deaths: Math.max(deaths, lastHudDeaths),
        timeSec: getElapsedPlaySec(),
        timeLeftSec: lastHudTimeLeft,
        hp: lastHudHp,
        maxHp: lastHudMaxHp
      });
      post("arcade:hurt", { deaths: Math.max(deaths, lastHudDeaths) });
    },
    win: function (stars) {
      if (inSetup || inSmokeTest || ended) return;
      ended = true;
      syncStartHint();
      spawnWinConfetti();
      emitSfx("win");
      var winPayload = {
        stars: Math.max(1, Math.min(3, Math.round(Number(stars) || 3))),
        deaths: Math.max(deaths, lastHudDeaths),
        timeSec: getElapsedPlaySec()
      };
      if (inUserTick) {
        pendingEndPost = { type: "arcade:win", data: winPayload };
      } else {
        post("arcade:win", winPayload);
      }
    },
    lose: function (reason) {
      if (inSetup || inSmokeTest || ended) return;
      ended = true;
      syncStartHint();
      emitSfx("hurt");
      var losePayload = {
        reason: String(reason || "Game Over!"),
        deaths: Math.max(deaths, lastHudDeaths),
        timeSec: getElapsedPlaySec()
      };
      if (inUserTick) {
        pendingEndPost = { type: "arcade:lose", data: losePayload };
      } else {
        post("arcade:lose", losePayload);
      }
    }
  };

  var __LOOP_LIMIT = Number(INIT.maxLoopTurns) || 50000;
  var __loopOps = 0;
  var __frameStartMs = 0;
  var __frameBudgetMs = 450;
  function __stpLoopGuard() {
    if (++__loopOps > __LOOP_LIMIT) {
      var err = new Error("Loop limit exceeded (" + __LOOP_LIMIT + " turns)");
      err.__arcadeFreeze = true;
      throw err;
    }
    if ((__loopOps & 1023) === 0 && performance.now() - __frameStartMs > __frameBudgetMs) {
      var tErr = new Error("Frame time budget exceeded");
      tErr.__arcadeFreeze = true;
      throw tErr;
    }
  }

  var userSetup = null;
  var userTick = null;

  function captureWinSnapshot() {
    try {
      var snap = document.createElement("canvas");
      snap.width = canvas.width || W;
      snap.height = canvas.height || H;
      snap.getContext("2d").drawImage(canvas, 0, 0);
      winSnapshot = snap;
    } catch (e) {
      winSnapshot = null;
    }
    pendingWinSnapshot = false;
  }

  function spawnWinConfetti() {
    var palette = ["#8B5CF6", "#F6B51E", "#4B9F78", "#2EA4E0", "#F472B6", "#FB923C"];
    confetti = [];
    confettiElapsed = 0;
    for (var i = 0; i < 42; i++) {
      confetti.push({
        x: Math.random() * W,
        y: -12 - Math.random() * H * 0.45,
        vx: (Math.random() - 0.5) * 85,
        vy: 60 + Math.random() * 95,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        color: palette[i % palette.length]
      });
    }
    // Defer snapshot until the end of the winning frame so final burst particles & popups are included
    winSnapshot = null;
    pendingWinSnapshot = true;
  }

  function bootUserGame(nextRunId) {
    if (rafId) cancelAnimationFrame(rafId);
    activeRunId = typeof nextRunId === "number" && isFinite(nextRunId) && nextRunId > 0 ? Math.round(nextRunId) : (activeRunId + 1);
    clearUserTimers();
    particles = [];
    popups = [];
    confetti = [];
    confettiElapsed = 0;
    winSnapshot = null;
    pendingWinSnapshot = false;
    deaths = 0;
    startTs = Date.now();
    pausedAt = null;
    hiddenAt = null;
    paused = false;
    silentPaused = false;
    setWaitingForStart(false);
    ended = false;
    inUserTick = false;
    pendingEndPost = null;
    fatalReported = false;
    asyncErrorCount = 0;
    shakeTimer = 0;
    shakeStrength = 0;
    flashTimer = 0;
    lastHudScore = 0;
    lastHudTotal = 0;
    lastHudDeaths = 0;
    lastHudTimeLeft = null;
    lastHudHp = null;
    lastHudMaxHp = null;
    heroLastX = null;
    heroFaceDir = 1;
    countdownArmed = false;
    zeroTimeLeftSince = null;
    lastHudSec = 0;
    lastPostedHudKey = "";
    pendingPress.left = false;
    pendingPress.right = false;
    pendingPress.up = false;
    pendingPress.down = false;
    pendingPress.action = false;
    pendingPointerPress = false;
    clearInputs();
    sdk.state = {};

    try {
      if (typeof INIT.code !== "string" || !INIT.code.trim() || INIT.code.length > 24000) {
        throw new Error("Custom game code is empty or too large");
      }
      if (!compiledFactory) {
        var guardedCode = instrumentLoops(INIT.code);
        compiledFactory = new Function(
          "window",
          "self",
          "globalThis",
          "frames",
          "top",
          "parent",
          "__stpLoopGuard",
          "setTimeout",
          "clearTimeout",
          "setInterval",
          "clearInterval",
          "opener",
          "fetch",
          "XMLHttpRequest",
          "WebSocket",
          "EventSource",
          "localStorage",
          "sessionStorage",
          "indexedDB",
          "document",
          "location",
          "navigator",
          "postMessage",
          "alert",
          "confirm",
          "prompt",
          guardedCode + "\\nreturn { setup: typeof setup === 'function' ? setup : null, tick: typeof tick === 'function' ? tick : null };"
        );
      }
      var fns = compiledFactory(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        __stpLoopGuard,
        safeSetTimeout,
        safeClearTimeout,
        safeSetInterval,
        safeClearInterval
      );
      if (!fns || typeof fns.setup !== "function" || typeof fns.tick !== "function") {
        throw new Error("Custom game missing setup or tick");
      }
      userSetup = fns.setup;
      userTick = fns.tick;

      __loopOps = 0;
      __frameStartMs = performance.now();
      __frameBudgetMs = 1200;
      inSetup = true;
      userSetup(sdk);
      inSetup = false;

      var pristineState = null;
      try {
        if (typeof structuredClone === "function") {
          pristineState = structuredClone(sdk.state);
        }
      } catch (e) {
        pristineState = null;
      }

      // 1-frame smoke test + initial static preview render (minimal dt so enemies/hazards stay frozen)
      function renderStaticPreview() {
        syncCanvasDpr();
        gameCallsClear = false;
        inSmokeTest = true;
        __loopOps = 0;
        __frameStartMs = performance.now();
        __frameBudgetMs = 450;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (backdropImgReady) {
          backdropFade = 1;
          drawBackdropCover(null, 1);
        }
        userTick(0.0001, {
          left: false, right: false, up: false, down: false, action: false,
          leftJustPressed: false, rightJustPressed: false, upJustPressed: false, downJustPressed: false, actionJustPressed: false,
          pointer: { x: 320, y: 210, down: false, justPressed: false, justReleased: false }
        }, sdk);
        ctx.restore();
        inSmokeTest = false;
        particles = [];
        popups = [];
        shakeTimer = 0;
        shakeStrength = 0;
        flashTimer = 0;
      }

      function restorePristineState() {
        if (pristineState !== null) {
          try {
            sdk.state = structuredClone(pristineState);
            return;
          } catch (e) {}
        }
        clearUserTimers();
        inSmokeTest = true;
        sdk.state = {};
        __loopOps = 0;
        __frameStartMs = performance.now();
        __frameBudgetMs = 1200;
        userSetup(sdk);
        inSmokeTest = false;
      }

      renderStaticPreview();
      restorePristineState();
      rerenderPreviewFn = function () {
        if (!waitingForStart || ended || fatalReported || !userSetup || !userTick) return;
        try {
          restorePristineState();
          renderStaticPreview();
          restorePristineState();
        } catch (e) {
          inSmokeTest = false;
          try { ctx.restore(); } catch (err2) {}
        }
      };
    } catch (err) {
      inSetup = false;
      inSmokeTest = false;
      try { ctx.restore(); } catch (e) {}
      reportFatalError((err && err.message) || err, {
        freeze: Boolean(err && err.__arcadeFreeze),
        stage: "smoke"
      });
      return;
    }

    setWaitingForStart(true);
    postHudIfChanged({
      coinsGot: lastHudScore,
      coinsTotal: lastHudTotal,
      deaths: 0,
      timeSec: 0,
      timeLeftSec: lastHudTimeLeft,
      hp: lastHudHp,
      maxHp: lastHudMaxHp
    });
    post("arcade:ready", {});

    var consecutiveErrors = 0;
    var totalErrors = 0;
    lastFrameTs = performance.now();

    function loop(now) {
      if (fatalReported) return;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
      lastFrameTs = now;

      if (ended && confetti.length > 0 && !document.hidden) {
        if (pendingWinSnapshot && !winSnapshot) captureWinSnapshot();
        if (winSnapshot) {
          confettiElapsed += dt;
          var allowRespawn = confettiElapsed < 3.0;
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(winSnapshot, 0, 0, canvas.width, canvas.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          var activeConfetti = 0;
          for (var ci = 0; ci < confetti.length; ci++) {
            var cf = confetti[ci];
            if (cf.done) continue;
            cf.x += cf.vx * dt;
            cf.y += cf.vy * dt;
            cf.rot += cf.vrot * dt;
            if (cf.y > H + 16) {
              if (allowRespawn) {
                cf.y = -12;
                cf.x = Math.random() * W;
              } else {
                cf.done = true;
                continue;
              }
            }
            activeConfetti++;
            ctx.save();
            ctx.translate(cf.x, cf.y);
            ctx.rotate(cf.rot);
            ctx.fillStyle = cf.color;
            ctx.fillRect(-cf.size / 2, -cf.size * 0.35, cf.size, cf.size * 0.7);
            ctx.restore();
          }
          ctx.restore();
          if (activeConfetti === 0) {
            confetti = [];
            winSnapshot = null;
          }
          rafId = requestAnimationFrame(loop);
          return;
        }
      }

      if (paused || ended || waitingForStart || document.hidden) {
        if (waitingForStart) startTs = Date.now();
        rafId = requestAnimationFrame(loop);
        return;
      }

      if (backdropImgReady && backdropFade < 1) {
        backdropFade = Math.min(1, backdropFade + dt * 2.2);
      }

      inputState.left = rawHeld.left || latchedHeld.left;
      inputState.right = rawHeld.right || latchedHeld.right;
      inputState.up = rawHeld.up || latchedHeld.up;
      inputState.down = rawHeld.down || latchedHeld.down;
      inputState.action = rawHeld.action || latchedHeld.action;

      inputState.leftJustPressed = pendingPress.left;
      inputState.rightJustPressed = pendingPress.right;
      inputState.upJustPressed = pendingPress.up;
      inputState.downJustPressed = pendingPress.down;
      inputState.actionJustPressed = pendingPress.action;
      inputState.pointer.down = rawPointerDown || latchedPointerDown;
      inputState.pointer.justPressed = pendingPointerPress;
      inputState.pointer.justReleased = pendingPointerRelease;

      pendingPress.left = false;
      pendingPress.right = false;
      pendingPress.up = false;
      pendingPress.down = false;
      pendingPress.action = false;
      latchedHeld.left = false;
      latchedHeld.right = false;
      latchedHeld.up = false;
      latchedHeld.down = false;
      latchedHeld.action = false;
      latchedPointerDown = false;
      pendingPointerPress = false;
      pendingPointerRelease = false;

      var sx = 0, sy = 0;
      if (shakeTimer > 0) {
        shakeTimer = Math.max(0, shakeTimer - dt);
        var ratio = shakeDuration > 0 ? shakeTimer / shakeDuration : 0;
        var mag = shakeStrength * ratio;
        sx = (Math.random() * 2 - 1) * mag;
        sy = (Math.random() * 2 - 1) * mag;
        if (shakeTimer <= 0) shakeStrength = 0;
      }

      ctx.save();
      if (sx !== 0 || sy !== 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = (INIT.palette && INIT.palette.bg) || "#F6F3FB";
        ctx.fillRect(0, 0, W, H);
      }
      ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
      if (backdropImgReady && !gameCallsClear) {
        drawBackdropCover(null, backdropFade);
        ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
      }

      function flushPendingEndPost() {
        if (!pendingEndPost) return;
        var ev = pendingEndPost;
        pendingEndPost = null;
        ev.data.deaths = Math.max(deaths, lastHudDeaths);
        ev.data.timeSec = getElapsedPlaySec();
        post(ev.type, ev.data);
      }

      try {
        __loopOps = 0;
        __frameStartMs = performance.now();
        __frameBudgetMs = 450;
        inUserTick = true;
        userTick(dt, inputState, sdk);
        inUserTick = false;
        consecutiveErrors = 0;
        flushPendingEndPost();
      } catch (err) {
        inUserTick = false;
        flushPendingEndPost();
        ctx.restore();
        var isFreeze = Boolean(err && err.__arcadeFreeze);
        consecutiveErrors++;
        totalErrors++;
        if (isFreeze || consecutiveErrors >= 3 || totalErrors >= 8) {
          reportFatalError((err && err.message) || err, {
            freeze: isFreeze,
            repeated: !isFreeze,
            stage: "tick"
          });
          return;
        }
        rafId = requestAnimationFrame(loop);
        return;
      }
      ctx.restore();

      // Render particles, popups, and screen flash in clean canvas state
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);

      var step = dt * 60;
      if (particles.length > 0) {
        particles = particles.filter(function (p) { return p.life > 0; });
        for (var i = 0; i < particles.length; i++) {
          var p = particles[i];
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.gravity) p.vy += p.gravity * step;
          p.life -= step;
          if (p.life <= 0) continue;
          var pAlpha = Math.max(0, Math.min(1, p.life / (p.maxLife || 22)));
          ctx.globalAlpha = pAlpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, (p.size || 4) * (0.45 + 0.55 * pAlpha), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (popups.length > 0) {
        popups = popups.filter(function (p) { return p.life > 0; });
        for (var j = 0; j < popups.length; j++) {
          var q = popups[j];
          q.y -= 0.7 * step;
          q.life -= step;
          if (q.life <= 0) continue;
          var age = (q.maxLife || 36) - q.life;
          var popScale = age < 6 ? 1 + (1 - age / 6) * 0.18 : 1;
          var popLum = colorLuminance(q.color);
          var useDarkStroke = paletteIsDark
            ? (popLum === null || popLum >= 0.28)
            : (popLum !== null && popLum >= 0.60);
          ctx.save();
          ctx.translate(q.x, q.y);
          if (popScale !== 1) ctx.scale(popScale, popScale);
          ctx.globalAlpha = Math.max(0, Math.min(1, q.life / 14));
          ctx.font = "800 14.5px 'Plus Jakarta Sans', 'DM Sans', system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = useDarkStroke
            ? (paletteIsDark ? "rgba(16, 14, 28, 0.9)" : "rgba(34, 28, 48, 0.82)")
            : "rgba(255, 255, 255, 0.94)";
          ctx.strokeText(q.text, 0, 0);
          ctx.fillStyle = q.color;
          ctx.fillText(q.text, 0, 0);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        var fAlpha = flashDuration > 0 ? Math.min(0.45, (flashTimer / flashDuration) * 0.45) : 0;
        if (fAlpha > 0.01) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalAlpha = fAlpha;
          ctx.fillStyle = flashColor;
          ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();

      if (ended && pendingWinSnapshot && !winSnapshot) {
        captureWinSnapshot();
      }

      // 1-second HUD clock heartbeat so the top timer ticks smoothly in every custom game
      if (!ended) {
        if (lastHudTimeLeft === 0 && zeroTimeLeftSince && Date.now() - zeroTimeLeftSince > 1500) {
          lastHudTimeLeft = null;
          countdownArmed = false;
          zeroTimeLeftSince = null;
        }
        var elapsedNow = getElapsedPlaySec();
        if (elapsedNow > lastHudSec) {
          lastHudSec = elapsedNow;
          postHudIfChanged({
            coinsGot: lastHudScore,
            coinsTotal: lastHudTotal,
            deaths: Math.max(deaths, lastHudDeaths),
            timeSec: elapsedNow,
            timeLeftSec: lastHudTimeLeft,
            hp: lastHudHp,
            maxHp: lastHudMaxHp
          });
        }
      }

      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
  }

  var bootedOnce = false;
  function bootOnce() {
    if (bootedOnce) return;
    bootedOnce = true;
    bootUserGame();
  }
  if (INIT.heroImageDataUrl) {
    var heroBootTimer = setTimeout(bootOnce, 120);
    loadHeroImage(INIT.heroImageDataUrl, function () {
      clearTimeout(heroBootTimer);
      bootOnce();
    });
  } else {
    bootOnce();
  }
})();
</script>
</body>
</html>`;
  }

  function isTypingElement(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
  }

  function isElementEffectivelyVisible(el, { requirePointerEvents = false } = {}) {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) <= 0.02) {
      return false;
    }
    if (requirePointerEvents && cs.pointerEvents === "none") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function isStartOverlayVisible() {
    const startEls = document.querySelectorAll(
      '#stageStartOverlay:not([hidden]), [data-testid="stage-start-overlay"]:not([hidden]), .stage-start-overlay:not([hidden]), .stage-start:not([hidden]), [data-testid="stage-start"]:not([hidden])'
    );
    for (const el of startEls) {
      if (isElementEffectivelyVisible(el, { requirePointerEvents: true })) return true;
    }
    return false;
  }

  function isOverlayBlockingKeys({ allowWinSheet = false } = {}) {
    const selector = allowWinSheet
      ? '.modal-bg.open, #stageStartOverlay:not([hidden]), [data-testid="stage-start-overlay"]:not([hidden]), .stage-start-overlay:not([hidden]), .stage-start:not([hidden]), [data-testid="stage-start"]:not([hidden]), #screen3.coach-open .coach-card, .stage-coach.open, .coach-drawer.open, [role="dialog"]:not([hidden])'
      : '.modal-bg.open, .win-sheet.show, #stageStartOverlay:not([hidden]), [data-testid="stage-start-overlay"]:not([hidden]), .stage-start-overlay:not([hidden]), .stage-start:not([hidden]), [data-testid="stage-start"]:not([hidden]), #screen3.coach-open .coach-card, .stage-coach.open, .coach-drawer.open, [role="dialog"]:not([hidden])';
    const blocking = document.querySelectorAll(selector);
    for (const el of blocking) {
      if (isElementEffectivelyVisible(el, { requirePointerEvents: true })) return true;
    }
    return false;
  }

  function detectStagePresent(el) {
    if (document.body?.classList?.contains("is-stage-mode")) return true;
    if (document.body?.classList?.contains("stage-open")) return true;
    if (el?.closest?.('#screen3.stage-mode, [data-testid="game-stage"], .game-stage')) return true;
    const stageEl = document.querySelector(
      '#screen3.stage-mode, [data-testid="game-stage"].open, .game-stage.open, #stageStartOverlay:not([hidden]), [data-testid="stage-start-overlay"]:not([hidden]), [data-testid="stage-start"]:not([hidden]), .stage-start:not([hidden])'
    );
    if (stageEl && isElementEffectivelyVisible(stageEl)) return true;
    return false;
  }

  function mapParentKey(e) {
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") return "left";
    if (k === "ArrowRight" || k === "d" || k === "D") return "right";
    if (k === "ArrowUp" || k === "w" || k === "W") return "up";
    if (k === "ArrowDown" || k === "s" || k === "S") return "down";
    if (k === " " || e.code === "Space" || k === "Enter") return "action";
    return null;
  }

  function createHost(canvasEl, handlers = {}) {
    let iframe = null;
    let noticeEl = null;
    let noticeTextEl = null;
    let noticeTimer = null;
    let active = false;
    let paused = false;
    let pausedWithStartOverlay = false;
    let iframeReady = false;
    let activeMountId = 0;
    let currentRunId = 1;
    let pendingQueue = [];
    let currentFallbackGenre = "blaster";
    let heroImageDataUrl = null;
    let heroSource = "";
    let backdropDataUrl = null;
    let heroLoadSeq = 0;
    let backdropLoadSeq = 0;
    let stageModeOverride = null;
    let resizeObserver = null;
    let lastStats = {
      coinsGot: 0,
      coinsTotal: 0,
      deaths: 0,
      timeSec: 0,
      timeLeftSec: null,
      hp: null,
      maxHp: null,
      finished: false
    };
    let lastSentInput = Object.create(null);
    let lastMountedLevelRef = null;
    let lastMountedTheme = null;
    let lastMountedPaletteRef = null;
    let silentPaused = false;
    let autoPausedByOverlay = false;
    let overlayObserver = null;
    let silentCheckRaf = null;
    let silentCheckTimer = null;

    function syncOverlayAutoPause() {
      if (!active || lastStats.finished) return;
      const blockedNow = !isFrameVisible() || isOverlayBlockingKeys();
      if (blockedNow && !paused) {
        autoPausedByOverlay = true;
        paused = true;
        silentPaused = true;
        clearSilentPauseChecks();
        resetSentInputs();
        postToFrame({ type: "arcade:pause", silent: true });
      } else if (!blockedNow && paused && autoPausedByOverlay) {
        autoPausedByOverlay = false;
        paused = false;
        silentPaused = false;
        postToFrame({ type: "arcade:resume" });
      }
    }

    function ensureOverlayObserver() {
      if (overlayObserver || typeof MutationObserver !== "function") return;
      const targets = [
        document.getElementById("screen3"),
        document.getElementById("qrModal"),
        document.getElementById("trustModal"),
        document.getElementById("stickersModal"),
        document.getElementById("winSheet")
      ].filter(Boolean);
      if (!targets.length) return;
      overlayObserver = new MutationObserver(() => syncOverlayAutoPause());
      for (const el of targets) {
        overlayObserver.observe(el, { attributes: true, attributeFilter: ["class", "hidden"] });
      }
    }

    function clearSilentPauseChecks() {
      if (silentCheckRaf !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(silentCheckRaf);
      }
      silentCheckRaf = null;
      if (silentCheckTimer !== null) {
        clearTimeout(silentCheckTimer);
        silentCheckTimer = null;
      }
    }

    function scheduleSilentPauseChecks() {
      clearSilentPauseChecks();
      const check = () => {
        if (!active || !paused || silentPaused) return;
        if (isOverlayBlockingKeys()) {
          silentPaused = true;
          postToFrame({ type: "arcade:pause", silent: true });
          clearSilentPauseChecks();
        }
      };
      if (typeof requestAnimationFrame === "function") {
        silentCheckRaf = requestAnimationFrame(() => {
          silentCheckRaf = null;
          check();
        });
      }
      silentCheckTimer = setTimeout(() => {
        silentCheckTimer = null;
        check();
      }, 120);
    }

    function isStageActive() {
      if (stageModeOverride !== null) return Boolean(stageModeOverride);
      return detectStagePresent(iframe || canvasEl);
    }

    function syncIframeParent() {
      if (!iframe || !canvasEl.parentNode) return false;
      if (iframe.parentNode !== canvasEl.parentNode) {
        const wasActive = active && Boolean(iframe.srcdoc);
        canvasEl.parentNode.insertBefore(iframe, canvasEl.nextSibling);
        if (wasActive) {
          iframeReady = false;
          currentRunId = 1;
          pendingQueue = [];
          resetSentInputs();
          postToFrame({ type: "arcade:init", mountId: activeMountId });
          postToFrame({ type: "arcade:stage-mode", active: isStageActive() });
          if (heroImageDataUrl) postToFrame({ type: "arcade:hero-image", dataUrl: heroImageDataUrl, heroSource });
          if (backdropDataUrl) postToFrame({ type: "arcade:backdrop", dataUrl: backdropDataUrl });
          if (paused) postToFrame({ type: "arcade:pause", silent: silentPaused });
        }
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver.observe(canvasEl.parentNode);
        }
        return true;
      }
      return false;
    }

    function resizeIframe() {
      if (!iframe || !active) return;
      syncIframeParent();
      const stageActive = isStageActive();
      const parent = iframe.parentElement;
      iframe.style.boxSizing = "border-box";
      if (stageActive && parent) {
        const rect = parent.getBoundingClientRect();
        const cs = getComputedStyle(parent);
        const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) +
          (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) +
          (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        const availW = Math.max(0, rect.width - padX);
        const availH = Math.max(0, rect.height - padY);
        if (availW > 80 && availH > 80) {
          const aspect = 640 / 420;
          let fitW = availW;
          let fitH = fitW / aspect;
          if (fitH > availH) {
            fitH = availH;
            fitW = fitH * aspect;
          }
          iframe.style.width = `${Math.min(Math.ceil(availW), Math.round(fitW))}px`;
          iframe.style.height = `${Math.min(Math.ceil(availH), Math.round(fitH))}px`;
          iframe.style.maxWidth = "100%";
          iframe.style.maxHeight = "100%";
          iframe.style.margin = "0 auto";
          iframe.style.border = "";
          iframe.style.borderRadius = "";
          iframe.style.boxShadow = "";
          iframe.style.aspectRatio = "640 / 420";
          return;
        }
      }
      iframe.style.width = "100%";
      iframe.style.height = "";
      iframe.style.maxWidth = "100%";
      iframe.style.maxHeight = "";
      iframe.style.margin = "0 auto";
      iframe.style.border = stageActive ? "" : "none";
      iframe.style.borderRadius = stageActive ? "" : "14px";
      iframe.style.boxShadow = "";
      iframe.style.aspectRatio = "640 / 420";
    }

    function resetSentInputs() {
      lastSentInput = Object.create(null);
    }

    function tryResumeNonStage() {
      if (!paused || silentPaused || lastStats.finished || isStageActive() || isOverlayBlockingKeys()) {
        return false;
      }
      paused = false;
      silentPaused = false;
      autoPausedByOverlay = false;
      clearSilentPauseChecks();
      pausedWithStartOverlay = false;
      global.SketchSFX?.unlock?.();
      postToFrame({ type: "arcade:resume" });
      handlers.onResume?.();
      try { canvasEl.dispatchEvent(new CustomEvent("stp:arcade-resumed", { bubbles: true })); } catch {}
      return true;
    }

    function sendInputInternal(name, down, { bypassOverlayCheck = false } = {}) {
      if (!active) return;
      const isDown = Boolean(down);
      if (isDown) {
        if (lastStats.finished || (!bypassOverlayCheck && isOverlayBlockingKeys())) return;
        if (paused && !tryResumeNonStage()) return;
      }
      if (lastSentInput[name] === isDown) return;
      lastSentInput[name] = isDown;
      postToFrame({ type: "arcade:input", name, down: isDown });
    }

    function ensureIframe() {
      if (iframe) {
        syncIframeParent();
        return iframe;
      }
      iframe = document.createElement("iframe");
      iframe.setAttribute("sandbox", "allow-scripts");
      iframe.setAttribute("title", "Custom Arcade Sandbox");
      iframe.setAttribute("tabindex", "0");
      iframe.className = "arcade-frame";
      iframe.style.width = "100%";
      iframe.style.maxWidth = "100%";
      iframe.style.aspectRatio = `${canvasEl.width || 640} / ${canvasEl.height || 420}`;
      iframe.style.border = "none";
      iframe.style.borderRadius = "14px";
      iframe.style.display = "none";
      iframe.style.background = "#FAF9FE";
      iframe.style.outline = "none";
      if (canvasEl.parentNode) {
        canvasEl.parentNode.insertBefore(iframe, canvasEl.nextSibling);
        if (typeof ResizeObserver === "function" && !resizeObserver) {
          resizeObserver = new ResizeObserver(() => resizeIframe());
          resizeObserver.observe(canvasEl.parentNode);
        }
      }
      return iframe;
    }

    function showFriendlyNotice(message) {
      if (!canvasEl.parentNode) return;
      if (!noticeEl) {
        noticeEl = document.createElement("div");
        noticeEl.dataset.testid = "arcade-fallback-notice";
        noticeEl.setAttribute("role", "status");
        noticeEl.style.cssText = [
          "margin: 0 0 10px 0",
          "padding: 10px 14px",
          "border-radius: 12px",
          "background: #FDF6E4",
          "border: 1px solid rgba(229, 169, 60, 0.45)",
          "color: #23222B",
          "font-size: 0.86rem",
          "font-weight: 700",
          "display: flex",
          "align-items: center",
          "justify-content: space-between",
          "gap: 10px"
        ].join(";");
        noticeTextEl = document.createElement("span");
        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.setAttribute("aria-label", "Dismiss notice");
        dismissBtn.textContent = "×";
        dismissBtn.style.cssText = [
          "border: none",
          "background: transparent",
          "color: inherit",
          "font-size: 1.15rem",
          "line-height: 1",
          "cursor: pointer",
          "padding: 0 4px"
        ].join(";");
        dismissBtn.addEventListener("click", clearFriendlyNotice);
        noticeEl.appendChild(noticeTextEl);
        noticeEl.appendChild(dismissBtn);
        canvasEl.parentNode.insertBefore(noticeEl, canvasEl);
      }
      noticeTextEl.textContent = message;
      noticeEl.style.display = "flex";
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        if (noticeEl) noticeEl.style.display = "none";
      }, 6000);
    }

    function clearFriendlyNotice() {
      if (noticeTimer) {
        clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      if (noticeEl) noticeEl.style.display = "none";
    }

    function postToFrame(msg) {
      if (!active || !iframe?.contentWindow) return;
      if (!iframeReady) {
        // Fresh iframe is already booting cleanly — never queue a stale restart that could fire after Stage start
        if (msg.type === "arcade:restart") return;
        // State-replacement messages must keep the latest payload (never drop cached backdrop/hero/stage updates!)
        if (
          msg.type === "arcade:stage-mode" ||
          msg.type === "arcade:backdrop" ||
          msg.type === "arcade:hero-image"
        ) {
          const idx = pendingQueue.findIndex(item => item.type === msg.type);
          if (idx !== -1) {
            pendingQueue[idx] = msg;
            return;
          }
        } else if (msg.type === "arcade:pause" || msg.type === "arcade:resume" || msg.type === "start") {
          for (let i = pendingQueue.length - 1; i >= 0; i--) {
            const t = pendingQueue[i].type;
            if (t === "arcade:pause" || t === "arcade:resume" || (msg.type === "arcade:pause" && t === "start")) {
              pendingQueue.splice(i, 1);
            }
          }
        } else if (msg.type === "arcade:input") {
          const last = pendingQueue[pendingQueue.length - 1];
          if (last && last.type === "arcade:input" && last.name === msg.name && last.down === msg.down) {
            return;
          }
        }
        if (pendingQueue.length < 32) pendingQueue.push(msg);
        return;
      }
      iframe.contentWindow.postMessage(msg, "*");
    }

    function releaseButtonFocus() {
      if (!active || paused || lastStats.finished || isOverlayBlockingKeys()) return;
      if (isTypingElement(document.activeElement)) return;
      if (
        document.activeElement &&
        document.activeElement !== iframe &&
        document.activeElement !== document.body &&
        typeof document.activeElement.blur === "function"
      ) {
        document.activeElement.blur();
      }
    }

    function isFrameVisible() {
      if (!active || !iframe || iframe.style.display === "none") return false;
      const r = iframe.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function onParentKeyDown(e) {
      if (!active || lastStats.finished || !isFrameVisible()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingElement(document.activeElement) || isOverlayBlockingKeys()) return;
      const mapped = mapParentKey(e);
      if (!mapped) return;
      if (paused && !tryResumeNonStage()) return;
      e.preventDefault();
      if (!e.repeat) {
        sendInputInternal(mapped, true, { bypassOverlayCheck: true });
      }
    }

    function onParentKeyUp(e) {
      if (!active || !isFrameVisible()) return;
      if (isTypingElement(document.activeElement)) return;
      const mapped = mapParentKey(e);
      if (!mapped) return;
      sendInputInternal(mapped, false, { bypassOverlayCheck: true });
    }

    function onParentBlur() {
      if (!active) return;
      setTimeout(() => {
        if (active && document.activeElement !== iframe) {
          resetSentInputs();
          postToFrame({ type: "arcade:clear-input" });
        }
      }, 0);
    }

    function coerceFiniteNonNeg(val, fallback) {
      return typeof val === "number" && Number.isFinite(val) ? Math.max(0, Math.round(val)) : fallback;
    }

    function onMessage(ev) {
      if (!active || !iframe || ev.source !== iframe.contentWindow) return;
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.mountId !== activeMountId) return;
      if (msg.type === "arcade:resumed" && msg.runId !== currentRunId) return;
      if (
        msg.runId !== currentRunId &&
        (msg.type === "arcade:hud" ||
          msg.type === "arcade:hurt" ||
          msg.type === "arcade:win" ||
          msg.type === "arcade:lose" ||
          msg.type === "arcade:sfx" ||
          msg.type === "arcade:ready" ||
          msg.type === "arcade:started" ||
          msg.type === "arcade:resumed" ||
          msg.type === "arcade:error")
      ) {
        return;
      }
      if (msg.type === "arcade:ready") {
        iframeReady = true;
        if (pendingQueue.length > 0 && iframe.contentWindow) {
          const queued = pendingQueue.slice();
          pendingQueue = [];
          for (const item of queued) {
            iframe.contentWindow.postMessage(item, "*");
          }
        }
        releaseButtonFocus();
      } else if (msg.type === "arcade:gesture") {
        global.SketchSFX?.unlock?.();
      } else if (msg.type === "arcade:escape") {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      } else if (msg.type === "arcade:retry-key") {
        if (!isOverlayBlockingKeys({ allowWinSheet: true }) && !isTypingElement(document.activeElement)) {
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "r", code: "KeyR", bubbles: true, cancelable: true }));
        }
      } else if (msg.type === "arcade:started" || msg.type === "arcade:resumed") {
        const wasPaused = paused;
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        pausedWithStartOverlay = false;
        global.SketchSFX?.unlock?.();
        releaseButtonFocus();
        if (msg.type === "arcade:resumed" || wasPaused) {
          handlers.onResume?.();
          try { canvasEl.dispatchEvent(new CustomEvent("stp:arcade-resumed", { bubbles: true })); } catch {}
        }
      } else if (msg.type === "arcade:sfx") {
        global.SketchSFX?.unlock?.();
        let sfxOpts;
        const rawPitch = msg.data?.pitch;
        const rawVol = msg.data?.volume;
        if ((typeof rawPitch === "number" && Number.isFinite(rawPitch)) || (typeof rawVol === "number" && Number.isFinite(rawVol))) {
          sfxOpts = {};
          if (typeof rawPitch === "number" && Number.isFinite(rawPitch)) sfxOpts.pitch = rawPitch;
          if (typeof rawVol === "number" && Number.isFinite(rawVol)) sfxOpts.volume = rawVol;
        }
        const safeSfxName = typeof msg.data?.name === "string" ? msg.data.name : "click";
        global.SketchSFX?.play?.(safeSfxName, sfxOpts);
      } else if (msg.type === "arcade:hud") {
        const d = msg.data && typeof msg.data === "object" ? msg.data : {};
        const nextScore = typeof d.coinsGot === "number" && Number.isFinite(d.coinsGot)
          ? Math.max(0, Math.round(d.coinsGot))
          : coerceFiniteNonNeg(d.score, lastStats.coinsGot);
        const nextTotal = typeof d.coinsTotal === "number" && Number.isFinite(d.coinsTotal)
          ? Math.max(0, Math.round(d.coinsTotal))
          : coerceFiniteNonNeg(d.total, lastStats.coinsTotal);
        const nextDeaths = coerceFiniteNonNeg(d.deaths, lastStats.deaths);
        const nextTimeSec = coerceFiniteNonNeg(d.timeSec, lastStats.timeSec);
        const nextTimeLeftSec = d.timeLeftSec === undefined
          ? (lastStats.timeLeftSec ?? null)
          : (typeof d.timeLeftSec === "number" && Number.isFinite(d.timeLeftSec)
              ? Math.max(0, Math.round(d.timeLeftSec))
              : null);
        const nextHp = d.hp === undefined
          ? (lastStats.hp ?? null)
          : (typeof d.hp === "number" && Number.isFinite(d.hp)
              ? Math.max(0, Math.round(d.hp))
              : null);
        const nextMaxHp = d.maxHp === undefined
          ? (lastStats.maxHp ?? null)
          : (typeof d.maxHp === "number" && Number.isFinite(d.maxHp) && d.maxHp > 0
              ? Math.round(d.maxHp)
              : null);
        lastStats = {
          coinsGot: nextScore,
          coinsTotal: nextTotal,
          deaths: nextDeaths,
          timeSec: nextTimeSec,
          timeLeftSec: nextTimeLeftSec,
          hp: nextHp,
          maxHp: nextMaxHp,
          finished: Boolean(lastStats.finished)
        };
        handlers.onHud?.(lastStats);
      } else if (msg.type === "arcade:hurt") {
        global.SketchSFX?.resetCoinStreak?.();
        lastStats.deaths = coerceFiniteNonNeg(msg.data?.deaths, lastStats.deaths + 1);
        handlers.onHurt?.({ deaths: lastStats.deaths });
      } else if (msg.type === "arcade:win") {
        lastStats.finished = true;
        if (typeof msg.data?.deaths === "number" && Number.isFinite(msg.data.deaths)) {
          lastStats.deaths = Math.max(0, Math.round(msg.data.deaths));
        }
        if (typeof msg.data?.timeSec === "number" && Number.isFinite(msg.data.timeSec)) {
          lastStats.timeSec = Math.max(0, Math.round(msg.data.timeSec));
        }
        const safeStars = typeof msg.data?.stars === "number" && Number.isFinite(msg.data.stars)
          ? Math.max(1, Math.min(3, Math.round(msg.data.stars)))
          : 3;
        handlers.onWin?.({
          coinsGot: lastStats.coinsGot,
          coinsTotal: lastStats.coinsTotal,
          deaths: lastStats.deaths,
          timeSec: lastStats.timeSec,
          stars: safeStars,
          mode: "custom"
        });
      } else if (msg.type === "arcade:lose") {
        lastStats.finished = true;
        if (typeof msg.data?.deaths === "number" && Number.isFinite(msg.data.deaths)) {
          lastStats.deaths = Math.max(0, Math.round(msg.data.deaths));
        }
        if (typeof msg.data?.timeSec === "number" && Number.isFinite(msg.data.timeSec)) {
          lastStats.timeSec = Math.max(0, Math.round(msg.data.timeSec));
        }
        const safeReason = typeof msg.data?.reason === "string" && msg.data.reason.trim()
          ? msg.data.reason.slice(0, 160)
          : "Game Over!";
        handlers.onLoss?.({
          reason: safeReason,
          coinsGot: lastStats.coinsGot,
          coinsTotal: lastStats.coinsTotal,
          deaths: lastStats.deaths,
          timeSec: lastStats.timeSec,
          mode: "custom"
        });
      } else if (msg.type === "arcade:error") {
        const fbLabel = GENRE_LABELS[currentFallbackGenre] || "Arcade";
        const friendlyMsg = msg.data?.freeze
          ? `Whoa, that custom game got stuck in a loop! Switched to ${fbLabel} so you can keep playing.`
          : `That custom game hit a tiny glitch! Switched to ${fbLabel} so you can keep playing.`;
        showFriendlyNotice(friendlyMsg);
        handlers.onError?.(msg.data?.error || "Custom arcade error");
      }
    }

    function onViewportResize() {
      if (!active) return;
      resizeIframe();
      postToFrame({ type: "arcade:stage-mode", active: isStageActive() });
    }

    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onParentKeyDown, true);
    window.addEventListener("keyup", onParentKeyUp, true);
    window.addEventListener("blur", onParentBlur);
    window.addEventListener("resize", onViewportResize);
    document.addEventListener("fullscreenchange", onViewportResize);

    return {
      mount(levelObj) {
        const frame = ensureIframe();
        ensureOverlayObserver();
        clearFriendlyNotice();
        global.SketchSFX?.resetCoinStreak?.();
        const nextTheme = String(levelObj?.theme || "pastel").toLowerCase().trim();
        const nextPal = levelObj?.palette || null;
        let ignoreStalePalette = false;
        if (levelObj && levelObj === lastMountedLevelRef) {
          if (nextPal !== lastMountedPaletteRef) {
            lastMountedTheme = nextTheme;
            lastMountedPaletteRef = nextPal;
          } else if (nextTheme !== lastMountedTheme && nextPal) {
            ignoreStalePalette = true;
          }
        } else {
          lastMountedLevelRef = levelObj || null;
          lastMountedTheme = nextTheme;
          lastMountedPaletteRef = nextPal;
        }
        active = true;
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        pausedWithStartOverlay = false;
        iframeReady = false;
        activeMountId++;
        currentRunId = 1;
        pendingQueue = [];
        currentFallbackGenre = levelObj?.fallbackGenre || "blaster";
        lastStats = {
          coinsGot: 0,
          coinsTotal: 0,
          deaths: 0,
          timeSec: 0,
          timeLeftSec: null,
          hp: null,
          maxHp: null,
          finished: false
        };
        handlers.onHud?.(lastStats);
        resetSentInputs();
        canvasEl.style.display = "none";
        frame.style.background = resolveMutedPalette(levelObj, { ignoreStalePalette }).bg;
        frame.style.display = "block";
        resizeIframe();
        frame.srcdoc = buildSrcDoc(levelObj, {
          heroImageDataUrl,
          heroSource,
          backdropDataUrl,
          hideStartHint: isStageActive(),
          ignoreStalePalette,
          mountId: activeMountId
        });
        postToFrame({ type: "arcade:init", mountId: activeMountId });
        releaseButtonFocus();
      },
      hide() {
        active = false;
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        pausedWithStartOverlay = false;
        iframeReady = false;
        activeMountId++;
        currentRunId = 1;
        pendingQueue = [];
        resetSentInputs();
        if (iframe) {
          iframe.style.display = "none";
          iframe.srcdoc = "";
        }
        canvasEl.style.display = "block";
      },
      start() {
        if (!active) return;
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        pausedWithStartOverlay = false;
        postToFrame({ type: "start" });
        releaseButtonFocus();
      },
      setStageActive(on) {
        stageModeOverride = on == null ? null : Boolean(on);
        if (active) {
          resizeIframe();
          postToFrame({ type: "arcade:stage-mode", active: isStageActive() });
        }
      },
      resize() {
        resizeIframe();
        if (active) {
          postToFrame({ type: "arcade:stage-mode", active: isStageActive() });
        }
      },
      pause(opts = null) {
        if (!active) return;
        const stageNow = isStageActive();
        postToFrame({ type: "arcade:stage-mode", active: stageNow });
        if (isStartOverlayVisible()) pausedWithStartOverlay = true;
        const nextSilent = Boolean(opts?.silent || isOverlayBlockingKeys());
        if (nextSilent) {
          silentPaused = true;
          clearSilentPauseChecks();
        }
        if (paused) {
          autoPausedByOverlay = false;
          if (nextSilent) postToFrame({ type: "arcade:pause", silent: true });
          else if (!silentPaused) scheduleSilentPauseChecks();
          return;
        }
        paused = true;
        autoPausedByOverlay = false;
        resetSentInputs();
        postToFrame({ type: "arcade:pause", silent: silentPaused });
        if (!silentPaused) scheduleSilentPauseChecks();
      },
      resume() {
        if (!active) return;
        clearSilentPauseChecks();
        const shouldAutoStart = pausedWithStartOverlay && !isStartOverlayVisible() && !isOverlayBlockingKeys();
        pausedWithStartOverlay = false;
        silentPaused = false;
        autoPausedByOverlay = false;
        if (paused) {
          paused = false;
          postToFrame({ type: "arcade:resume" });
        }
        if (shouldAutoStart) {
          postToFrame({ type: "start" });
        }
        releaseButtonFocus();
      },
      setHeroImage(imgOrCanvasOrNull) {
        const seq = ++heroLoadSeq;
        const nextSource = extractHeroSource(imgOrCanvasOrNull);
        if (
          typeof HTMLImageElement !== "undefined" &&
          imgOrCanvasOrNull instanceof HTMLImageElement &&
          imgOrCanvasOrNull.src &&
          (!imgOrCanvasOrNull.complete || imgOrCanvasOrNull.naturalWidth === 0)
        ) {
          imgOrCanvasOrNull.addEventListener(
            "load",
            () => {
              if (seq !== heroLoadSeq) return;
              heroImageDataUrl = heroSourceToDataUrl(imgOrCanvasOrNull);
              heroSource = heroImageDataUrl ? (extractHeroSource(imgOrCanvasOrNull) || nextSource) : "";
              if (active) postToFrame({ type: "arcade:hero-image", dataUrl: heroImageDataUrl, heroSource });
            },
            { once: true }
          );
          return;
        }
        heroImageDataUrl = heroSourceToDataUrl(imgOrCanvasOrNull);
        heroSource = heroImageDataUrl ? nextSource : "";
        if (active) {
          postToFrame({ type: "arcade:hero-image", dataUrl: heroImageDataUrl, heroSource });
        }
      },
      setBackdrop(imgOrCanvasOrUrlOrNull) {
        const seq = ++backdropLoadSeq;
        if (
          typeof HTMLImageElement !== "undefined" &&
          imgOrCanvasOrUrlOrNull instanceof HTMLImageElement &&
          imgOrCanvasOrUrlOrNull.src &&
          !imgOrCanvasOrUrlOrNull.src.startsWith("data:image/") &&
          (!imgOrCanvasOrUrlOrNull.complete || imgOrCanvasOrUrlOrNull.naturalWidth === 0)
        ) {
          imgOrCanvasOrUrlOrNull.addEventListener(
            "load",
            () => {
              if (seq !== backdropLoadSeq) return;
              backdropDataUrl = backdropSourceToDataUrl(imgOrCanvasOrUrlOrNull);
              if (active) postToFrame({ type: "arcade:backdrop", dataUrl: backdropDataUrl });
            },
            { once: true }
          );
          return;
        }
        if (
          typeof imgOrCanvasOrUrlOrNull === "string" &&
          imgOrCanvasOrUrlOrNull.trim() &&
          !imgOrCanvasOrUrlOrNull.startsWith("data:image/")
        ) {
          const url = imgOrCanvasOrUrlOrNull.trim();
          const img = new Image();
          if (!url.startsWith("blob:")) img.crossOrigin = "anonymous";
          img.onload = () => {
            if (seq !== backdropLoadSeq) return;
            backdropDataUrl = backdropSourceToDataUrl(img);
            if (active) postToFrame({ type: "arcade:backdrop", dataUrl: backdropDataUrl });
          };
          img.onerror = () => {
            if (seq !== backdropLoadSeq) return;
            backdropDataUrl = null;
            if (active) postToFrame({ type: "arcade:backdrop", dataUrl: null });
          };
          img.src = url;
          return;
        }
        backdropDataUrl = backdropSourceToDataUrl(imgOrCanvasOrUrlOrNull);
        if (active) {
          postToFrame({ type: "arcade:backdrop", dataUrl: backdropDataUrl });
        }
      },
      sendInput(name, down) {
        sendInputInternal(name, down);
      },
      triggerAction() {
        if (!active || lastStats.finished || isOverlayBlockingKeys()) return;
        if (paused && !tryResumeNonStage()) return;
        postToFrame({ type: "arcade:action" });
      },
      restart() {
        if (!active || !iframe?.contentWindow) return;
        global.SketchSFX?.resetCoinStreak?.();
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        pausedWithStartOverlay = false;
        const prevTotal = lastStats.coinsTotal || 0;
        const fullHp =
          typeof lastStats.maxHp === "number" && Number.isFinite(lastStats.maxHp) && lastStats.maxHp > 0
            ? Math.round(lastStats.maxHp)
            : null;
        lastStats = {
          coinsGot: 0,
          coinsTotal: prevTotal,
          deaths: 0,
          timeSec: 0,
          timeLeftSec: null,
          hp: fullHp,
          maxHp: fullHp,
          finished: false
        };
        handlers.onHud?.(lastStats);
        resetSentInputs();
        if (iframeReady) {
          currentRunId++;
          postToFrame({ type: "arcade:restart", runId: currentRunId });
        }
        releaseButtonFocus();
      },
      getStats() {
        return { ...lastStats, mode: "custom" };
      },
      destroy() {
        active = false;
        paused = false;
        silentPaused = false;
        clearSilentPauseChecks();
        iframeReady = false;
        activeMountId++;
        pendingQueue = [];
        clearFriendlyNotice();
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        if (overlayObserver) {
          overlayObserver.disconnect();
          overlayObserver = null;
        }
        window.removeEventListener("message", onMessage);
        window.removeEventListener("keydown", onParentKeyDown, true);
        window.removeEventListener("keyup", onParentKeyUp, true);
        window.removeEventListener("blur", onParentBlur);
        window.removeEventListener("resize", onViewportResize);
        document.removeEventListener("fullscreenchange", onViewportResize);
        if (iframe?.parentNode) iframe.parentNode.removeChild(iframe);
        if (noticeEl?.parentNode) noticeEl.parentNode.removeChild(noticeEl);
        iframe = null;
        noticeEl = null;
        noticeTextEl = null;
        canvasEl.style.display = "block";
      }
    };
  }

  global.SketchArcade = { createHost, instrumentLoops };
})(window);
