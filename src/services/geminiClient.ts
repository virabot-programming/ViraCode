/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GeminiHistoryEntry {
  role: 'user' | 'model';
  text: string;
}

export interface StreamGeminiChatOptions {
  message: string;
  history: GeminiHistoryEntry[];
  systemInstruction?: string;
  model?: string;
  signal?: AbortSignal;
  onChunk?: (accumulatedText: string, delta: string) => void;
}

export interface MessageSegment {
  type: 'text' | 'code';
  content: string;
  language?: string;
}

export function parseMessageSegments(rawText: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      const before = rawText.slice(lastIndex, match.index).trim();
      if (before) {
        segments.push({ type: 'text', content: before });
      }
    }
    const lang = match[1]?.trim() || 'text';
    const code = match[2]?.replace(/\n$/, '');
    if (code) {
      segments.push({ type: 'code', content: code, language: lang });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < rawText.length) {
    const rest = rawText.slice(lastIndex).trim();
    if (rest) {
      segments.push({ type: 'text', content: rest });
    }
  }

  if (segments.length === 0 && rawText.trim()) {
    segments.push({ type: 'text', content: rawText.trim() });
  }

  return segments;
}

export function buildGeneralAssistantInstruction(options: {
  language: 'tr' | 'en';
  workspaceName?: string;
  activeFilePath?: string;
  activeFileLang?: string;
  activeFileContent?: string;
}): string {
  const { language, workspaceName, activeFilePath, activeFileLang, activeFileContent } = options;
  const replyLang = language === 'tr' ? 'Turkish' : 'English';

  const contextSection = activeFilePath
    ? `\nOptional Workspace Context (ONLY reference this if the user asks about their project, code, or active file):\n- Project: ${workspaceName || 'Default Project'}\n- Active File: ${activeFilePath} (${activeFileLang || 'text'})\n- File Content:\n\`\`\`${activeFileLang || 'text'}\n${(activeFileContent || '').slice(0, 6000)}\n\`\`\``
    : workspaceName
      ? `\nOptional Workspace Context (ONLY reference this if the user asks about their project):\n- Project: ${workspaceName}`
      : '';

  return `You are ViraCode AI, a versatile, intelligent, real-world AI assistant inside ViraCode 1 Swift.
You are NOT limited to writing code. You help users with ANY topic:
- Everyday questions, general knowledge, research, science, math, history, and explanations
- Writing, editing, summarizing, brainstorming, studying, and planning
- Translations and communication drafting
- Software architecture, debugging, and coding (ONLY when the user actually asks for code or technical help)

Rules:
- Reply naturally in ${replyLang} unless the user asks for another language.
- Do NOT generate code blocks unless the user's question specifically asks for code, programming examples, formulas, or technical fixes.
- Be clear, accurate, concise yet thorough, and helpful.${contextSection}`;
}

export async function streamGeminiChat({
  message,
  history,
  systemInstruction,
  model = 'gemini-4-hydrogen',
  signal,
  onChunk,
}: StreamGeminiChatOptions): Promise<string> {
  const response = await fetch('/api/gemini/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      message,
      history,
      systemInstruction,
      model,
    }),
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) errorMessage = data.error;
    } catch {
      // keep status message
    }
    throw new Error(errorMessage);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    const data = await response.json();
    const text = data?.text || '';
    onChunk?.(text, text);
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const evt of events) {
      const lines = evt.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        let parsed: any;
        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (typeof parsed.chunk === 'string' && parsed.chunk.length > 0) {
          fullText += parsed.chunk;
          onChunk?.(fullText, parsed.chunk);
        }
      }
    }
  }

  return fullText;
}
