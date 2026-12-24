import React from 'react';
import { Language } from '../../types/engine';
import { tokenizeLineNodes } from './SyntaxTokenizer';

interface SyntaxHighlighterProps {
  code: string;
  language: Language;
  onLineClick?: (line: number) => void;
  activeLine?: number;
  highlightLines?: number[];
  errorLines?: number[];
  warningLines?: number[];
}

export const SyntaxHighlighter: React.FC<SyntaxHighlighterProps> = ({
  code,
  language,
  onLineClick,
  activeLine,
  highlightLines = [],
  errorLines = [],
  warningLines = [],
}) => {
  const lines = code.split('\n');

  const tokenizeLine = (line: string, lang: Language, idx: number): React.ReactNode[] => {
    return tokenizeLineNodes(line, lang, idx);
  };

  return (
    <div className="font-mono text-[13px] leading-[21px] select-text">
      {lines.map((lineText, idx) => {
        const lineNum = idx + 1;
        const isActive = activeLine === lineNum;
        const isHighlight = highlightLines.includes(lineNum);
        const isError = errorLines.includes(lineNum);
        const isWarning = warningLines.includes(lineNum);

        let rowBg = 'hover:bg-zinc-800/40';
        if (isActive) rowBg = 'bg-cyan-950/40 border-l-2 border-cyan-400';
        else if (isError) rowBg = 'bg-rose-950/30 border-l-2 border-rose-500';
        else if (isWarning) rowBg = 'bg-amber-950/30 border-l-2 border-amber-500';
        else if (isHighlight) rowBg = 'bg-indigo-950/40 border-l-2 border-indigo-400';

        return (
          <div
            key={lineNum}
            onClick={() => onLineClick?.(lineNum)}
            className={`flex items-start group px-2 py-[1px] transition-colors cursor-pointer ${rowBg}`}
          >
            {/* Line Number */}
            <span
              className={`w-10 text-right pr-4 shrink-0 select-none text-xs transition-colors ${
                isActive
                  ? 'text-cyan-400 font-bold'
                  : isError
                  ? 'text-rose-400 font-bold'
                  : isWarning
                  ? 'text-amber-400 font-bold'
                  : 'text-zinc-600 group-hover:text-zinc-400'
              }`}
            >
              {lineNum}
            </span>

            {/* Diagnostics gutter icon */}
            <span className="w-4 shrink-0 flex items-center justify-center text-[10px] select-none">
              {isError && <span className="text-rose-400 font-bold" title="SAST / Compiler Error">●</span>}
              {!isError && isWarning && <span className="text-amber-400 font-bold" title="Warning">▲</span>}
              {!isError && !isWarning && isHighlight && <span className="text-indigo-400 font-bold">▶</span>}
            </span>

            {/* Line Content */}
            <div className="flex-1 overflow-x-auto whitespace-pre pl-2">
              {tokenizeLine(lineText, language, idx)}
            </div>
          </div>
        );
      })}
    </div>
  );
};
