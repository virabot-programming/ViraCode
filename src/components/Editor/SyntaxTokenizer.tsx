import React from 'react';
import { Language } from '../../types/engine';

export function tokenizeLineNodes(
  line: string,
  language: Language,
  lineIdx: number
): React.ReactNode[] {
  if (!line) {
    return [<span key={`empty-${lineIdx}`}>&nbsp;</span>];
  }

  const trimmed = line.trimStart();
  const leadingSpaces = line.slice(0, line.length - trimmed.length);
  const lang = (language || '').toLowerCase();

  // 1. HTML / XML tokenization
  if (lang === 'html') {
    const tokens: React.ReactNode[] = [];
    const htmlRegex = /(<!--[\s\S]*?-->)|(<!DOCTYPE[^>]*>)|(<\/?[a-zA-Z0-9-]+)|(\/?>)|(\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*(?=\s*=))|("[^"]*"|'[^']*')|(&[a-zA-Z0-9#]+;)/g;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let k = 0;

    while ((match = htmlRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push(
          <span key={`htxt-${lineIdx}-${k++}`} className="text-zinc-200">
            {line.slice(lastIndex, match.index)}
          </span>
        );
      }
      const [, comment, doctype, tagOpen, tagClose, attrName, attrVal, entity] = match;
      if (comment) {
        tokens.push(<span key={`hcm-${lineIdx}-${k++}`} className="text-zinc-500 italic">{comment}</span>);
      } else if (doctype) {
        tokens.push(<span key={`hdoc-${lineIdx}-${k++}`} className="text-amber-400">{doctype}</span>);
      } else if (tagOpen) {
        tokens.push(<span key={`htg-${lineIdx}-${k++}`} className="text-rose-400 font-semibold">{tagOpen}</span>);
      } else if (tagClose) {
        tokens.push(<span key={`htc-${lineIdx}-${k++}`} className="text-rose-400 font-semibold">{tagClose}</span>);
      } else if (attrName) {
        tokens.push(<span key={`hat-${lineIdx}-${k++}`} className="text-sky-300">{attrName}</span>);
      } else if (attrVal) {
        tokens.push(<span key={`hav-${lineIdx}-${k++}`} className="text-emerald-300">{attrVal}</span>);
      } else if (entity) {
        tokens.push(<span key={`hen-${lineIdx}-${k++}`} className="text-amber-300">{entity}</span>);
      }
      lastIndex = htmlRegex.lastIndex;
    }

    if (lastIndex < line.length) {
      tokens.push(
        <span key={`htail-${lineIdx}-${k++}`} className="text-zinc-200">
          {line.slice(lastIndex)}
        </span>
      );
    }
    return tokens.length > 0 ? tokens : [<span key={`hplain-${lineIdx}`}>{line}</span>];
  }

  // 2. Windows Batch (.bat / .cmd) tokenization
  if (lang === 'batch') {
    if (/^(?:rem\b|::)/i.test(trimmed)) {
      return [
        <span key={`b-sp-${lineIdx}`}>{leadingSpaces}</span>,
        <span key={`b-cm-${lineIdx}`} className="text-zinc-500 italic">{trimmed}</span>,
      ];
    }
    if (/^:[a-zA-Z0-9_.-]+/.test(trimmed)) {
      return [
        <span key={`b-sp-${lineIdx}`}>{leadingSpaces}</span>,
        <span key={`b-lbl-${lineIdx}`} className="text-amber-400 font-semibold">{trimmed}</span>,
      ];
    }

    const tokens: React.ReactNode[] = [];
    const batRegex = /(@?(?:\b(?:echo|off|on|set|if|else|exist|not|defined|equ|neq|lss|leq|gtr|geq|for|in|do|goto|call|start|exit|pause|cls|dir|cd|chdir|md|mkdir|rd|rmdir|copy|xcopy|robocopy|move|del|erase|ren|rename|type|title|color|pushd|popd|setlocal|endlocal|shift|ver|where|findstr|timeout)\b))|(%[a-zA-Z0-9_.*~:-]+%|![a-zA-Z0-9_.-]+!)|("[^"]*")|(\b\d+\b)|(\/[a-zA-Z0-9:?+-]+)|([()=><|&@]+)|([a-zA-Z_][a-zA-Z0-9_.-]*)/gi;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let k = 0;

    while ((match = batRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push(
          <span key={`btxt-${lineIdx}-${k++}`} className="text-zinc-300">
            {line.slice(lastIndex, match.index)}
          </span>
        );
      }
      const [, kw, envVar, strLit, numLit, flag, punct, ident] = match;
      if (kw) {
        tokens.push(<span key={`bkw-${lineIdx}-${k++}`} className="text-purple-400 font-semibold">{kw}</span>);
      } else if (envVar) {
        tokens.push(<span key={`benv-${lineIdx}-${k++}`} className="text-cyan-300 font-medium">{envVar}</span>);
      } else if (strLit) {
        tokens.push(<span key={`bstr-${lineIdx}-${k++}`} className="text-emerald-300">{strLit}</span>);
      } else if (numLit) {
        tokens.push(<span key={`bnum-${lineIdx}-${k++}`} className="text-amber-300">{numLit}</span>);
      } else if (flag) {
        tokens.push(<span key={`bflg-${lineIdx}-${k++}`} className="text-sky-300">{flag}</span>);
      } else if (punct) {
        tokens.push(<span key={`bpu-${lineIdx}-${k++}`} className="text-rose-400">{punct}</span>);
      } else if (ident) {
        tokens.push(<span key={`bid-${lineIdx}-${k++}`} className="text-zinc-200">{ident}</span>);
      }
      lastIndex = batRegex.lastIndex;
    }

    if (lastIndex < line.length) {
      tokens.push(
        <span key={`btail-${lineIdx}-${k++}`} className="text-zinc-300">
          {line.slice(lastIndex)}
        </span>
      );
    }
    return tokens.length > 0 ? tokens : [<span key={`bplain-${lineIdx}`}>{line}</span>];
  }

  // 3. CSS tokenization
  if (lang === 'css') {
    if (trimmed.startsWith('/*')) {
      return [
        <span key={`c-sp-${lineIdx}`}>{leadingSpaces}</span>,
        <span key={`c-cm-${lineIdx}`} className="text-zinc-500 italic">{trimmed}</span>,
      ];
    }
    const tokens: React.ReactNode[] = [];
    const cssRegex = /(\/\*.*?\*\/)|(@[a-zA-Z-]+)|([.#][a-zA-Z_-][a-zA-Z0-9_-]*)|([a-zA-Z-]+(?=\s*:))|(#[0-9a-fA-F]{3,8}\b)|("[^"]*"|'[^']*')|(-?\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms|deg|fr)?\b)|([{}():;,>+~*])/g;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let k = 0;

    while ((match = cssRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push(
          <span key={`ctxt-${lineIdx}-${k++}`} className="text-zinc-300">
            {line.slice(lastIndex, match.index)}
          </span>
        );
      }
      const [, comment, atRule, selector, prop, hexColor, strLit, numUnit, punct] = match;
      if (comment) tokens.push(<span key={`ccm-${lineIdx}-${k++}`} className="text-zinc-500 italic">{comment}</span>);
      else if (atRule) tokens.push(<span key={`cat-${lineIdx}-${k++}`} className="text-purple-400 font-semibold">{atRule}</span>);
      else if (selector) tokens.push(<span key={`csel-${lineIdx}-${k++}`} className="text-amber-300 font-semibold">{selector}</span>);
      else if (prop) tokens.push(<span key={`cpr-${lineIdx}-${k++}`} className="text-sky-300">{prop}</span>);
      else if (hexColor) tokens.push(<span key={`chx-${lineIdx}-${k++}`} className="text-rose-300">{hexColor}</span>);
      else if (strLit) tokens.push(<span key={`cst-${lineIdx}-${k++}`} className="text-emerald-300">{strLit}</span>);
      else if (numUnit) tokens.push(<span key={`cnm-${lineIdx}-${k++}`} className="text-amber-300">{numUnit}</span>);
      else if (punct) tokens.push(<span key={`cpu-${lineIdx}-${k++}`} className="text-zinc-400">{punct}</span>);
      lastIndex = cssRegex.lastIndex;
    }

    if (lastIndex < line.length) {
      tokens.push(
        <span key={`ctail-${lineIdx}-${k++}`} className="text-zinc-300">
          {line.slice(lastIndex)}
        </span>
      );
    }
    return tokens.length > 0 ? tokens : [<span key={`cplain-${lineIdx}`}>{line}</span>];
  }

  // 4. General / JS / TS / SQL / Shell / Rust / Python / Go / C++ tokenization
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--')) {
    return [
      <span key={`sp-${lineIdx}`}>{leadingSpaces}</span>,
      <span key={`cm-${lineIdx}`} className="text-zinc-500 italic">{trimmed}</span>,
    ];
  }

  const tokens: React.ReactNode[] = [];
  const tokenRegex = /(\b(?:fn|pub|struct|impl|async|await|const|let|mut|match|if|else|loop|while|for|of|in|do|switch|case|break|continue|return|try|catch|finally|throw|new|typeof|instanceof|void|delete|yield|function|use|mod|type|interface|class|enum|extends|implements|package|import|func|var|def|lambda|template|constexpr|virtual|export|default|from|as|select|SELECT|from|FROM|where|WHERE|insert|INSERT|into|INTO|values|VALUES|update|UPDATE|set|SET|delete|DELETE|create|CREATE|table|TABLE|join|JOIN|left|LEFT|inner|INNER|on|ON|group|GROUP|order|ORDER|by|BY|limit|LIMIT|and|AND|or|OR|not|NOT|echo|fi|then|elif|done|esac|qubit|qreg|creg|gate|measure|barrier|reset|include|OPENQASM)\b)|(\b(?:true|false|TRUE|FALSE|null|NULL|undefined|NaN|Infinity|nil|None|Some|Ok|Err|Self|self|this|super)\b)|(\b(?:u8|u16|u32|u64|usize|i32|i64|f32|f64|bool|str|String|Vec|Arc|AtomicUsize|AtomicBool|NonNull|Layout|int|string|number|boolean|unknown|never|object|symbol|error|uint64|int64|bigint|any|Result|Option|Promise|Record|Array|Map|Set|HTMLElement|Document|Window|console|document|window|Math|JSON|Object|Date|QuantumCircuit|Statevector|Qubit|QuantumRegister|ClassicalRegister|Complex|Matrix|ndarray)\b)|(\$[a-zA-Z_][a-zA-Z0-9_]*|\$\{[^}]+\})|(".*?"|'.*?'|`.*?`)|(\b\d+(?:\.\d+)?(?:ns|ms|s|MB|GB|KB|B|pi|rad|deg)?\b)|(\/\/.*$|#.*$|--.*$)|([{}()[\];,.:&|!<>+\-*/=^%?]+)|([a-zA-Z_][a-zA-Z0-9_]*)/g;

  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let tokenKey = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(
        <span key={`txt-${lineIdx}-${tokenKey++}`} className="text-zinc-300">
          {line.substring(lastIndex, match.index)}
        </span>
      );
    }

    const [, keyword, boolNull, typeName, shellVar, strLit, numLit, inlineComment, punct, identifier] = match;

    if (keyword) {
      tokens.push(
        <span key={`kw-${lineIdx}-${tokenKey++}`} className="text-purple-400 font-semibold">
          {keyword}
        </span>
      );
    } else if (boolNull) {
      tokens.push(
        <span key={`bn-${lineIdx}-${tokenKey++}`} className="text-amber-400 font-semibold">
          {boolNull}
        </span>
      );
    } else if (typeName) {
      tokens.push(
        <span key={`ty-${lineIdx}-${tokenKey++}`} className="text-teal-300 font-medium">
          {typeName}
        </span>
      );
    } else if (shellVar) {
      tokens.push(
        <span key={`shv-${lineIdx}-${tokenKey++}`} className="text-cyan-300 font-medium">
          {shellVar}
        </span>
      );
    } else if (strLit) {
      tokens.push(
        <span key={`str-${lineIdx}-${tokenKey++}`} className="text-emerald-300">
          {strLit}
        </span>
      );
    } else if (numLit) {
      tokens.push(
        <span key={`num-${lineIdx}-${tokenKey++}`} className="text-amber-300 font-mono">
          {numLit}
        </span>
      );
    } else if (inlineComment) {
      tokens.push(
        <span key={`cm-${lineIdx}-${tokenKey++}`} className="text-zinc-500 italic">
          {inlineComment}
        </span>
      );
    } else if (punct) {
      tokens.push(
        <span key={`pu-${lineIdx}-${tokenKey++}`} className="text-zinc-400">
          {punct}
        </span>
      );
    } else if (identifier) {
      const following = line.slice(match.index + identifier.length).trimStart();
      const isFunctionCall = following.startsWith('(') || following.startsWith('!(');
      const preceding = line.slice(0, match.index).trimEnd();
      const isFunctionDef = /\b(?:fn|func|def|function|gate)\b$/.test(preceding);

      if (isFunctionDef) {
        tokens.push(
          <span key={`fnDef-${lineIdx}-${tokenKey++}`} className="text-sky-300 font-semibold">
            {identifier}
          </span>
        );
      } else if (isFunctionCall) {
        tokens.push(
          <span key={`fnCall-${lineIdx}-${tokenKey++}`} className="text-blue-300 font-medium">
            {identifier}
          </span>
        );
      } else {
        tokens.push(
          <span key={`id-${lineIdx}-${tokenKey++}`} className="text-zinc-200">
            {identifier}
          </span>
        );
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(
      <span key={`tail-${lineIdx}-${tokenKey++}`} className="text-zinc-300">
        {line.substring(lastIndex)}
      </span>
    );
  }

  return tokens.length > 0 ? tokens : [<span key={`plain-${lineIdx}`}>{line}</span>];
}

export function tokenizeCodeToNodes(code: string, language: Language): React.ReactNode {
  const lines = code.split('\n');

  return lines.map((line, lineIdx) => {
    if (!line) {
      return (
        <div key={`line-${lineIdx}`} className="h-[19px] leading-[19px]">
          &nbsp;
        </div>
      );
    }

    return (
      <div key={`line-${lineIdx}`} className="h-[19px] leading-[19px] whitespace-pre">
        {tokenizeLineNodes(line, language, lineIdx)}
      </div>
    );
  });
}
