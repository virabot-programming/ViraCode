import React, { useState, useRef, useEffect } from 'react';
import { VirtualFile, ProjectWorkspace } from '../../types/engine';
import { useI18n } from '../../i18n/LanguageContext';
import {
  Bot,
  Send,
  Sparkles,
  Check,
  Copy,
  ArrowDownToLine,
  X,
  RotateCcw,
  Square,
  AlertCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  buildGeneralAssistantInstruction,
  GeminiHistoryEntry,
  parseMessageSegments,
  streamGeminiChat,
} from '../../services/geminiClient';

interface ViraBotPanelProps {
  workspace: ProjectWorkspace;
  activeFile: VirtualFile | null;
  onApplyCodeToEditor: (code: string, language?: string) => void;
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  timestamp: string;
  text: string;
  isError?: boolean;
}

export const ViraBotPanel: React.FC<ViraBotPanelProps> = ({
  workspace,
  activeFile,
  onApplyCodeToEditor,
  isOpen,
  onClose,
  embedded = false,
}) => {
  const { t, language } = useI18n();
  const isTr = language === 'tr';
  const activeFilePath = activeFile?.path || '';
  const activeFileName = activeFile?.name || workspace.name;
  const activeFileLang = activeFile?.language || workspace.primaryLanguage || 'typescript';
  const activeFileContent = activeFile?.content || '';

  const buildWelcomeMessage = (): ChatMessage => ({
    id: 'welcome',
    sender: 'bot',
    timestamp: new Date().toLocaleTimeString(),
    text: isTr
      ? activeFile
        ? `Merhaba! Ben ViraCode AI (Gemini 4 Hydrogen). Günlük sorular, araştırma, yazı düzenleme, planlama, çeviri, fikir üretimi veya aktif dosyanız (\`${activeFilePath}\`) hakkında her şeyi sorabilirsiniz.`
        : `Merhaba! Ben ViraCode AI (Gemini 4 Hydrogen). Sadece kod değil; araştırma, yazı düzenleme, planlama, matematik, çeviri ve günlük sorular dahil her konuda size yardımcı olabilirim.`
      : activeFile
        ? `Hello! I am ViraCode AI (Gemini 4 Hydrogen). Ask me anything—general questions, research, writing, planning, translations, or help with your active file (\`${activeFilePath}\`).`
        : `Hello! I am ViraCode AI (Gemini 4 Hydrogen). Beyond code, I can help with research, writing, planning, math, translations, and everyday questions.`,
  });

  const [messages, setMessages] = useState<ChatMessage[]>([buildWelcomeMessage()]);
  const [inputText, setInputText] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [appliedCodeId, setAppliedCodeId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const quickPrompts = isTr
    ? [
        {
          label: 'Konu Açıkla',
          prompt: 'Yapay zekada büyük dil modellerinin nasıl çalıştığını sade ve anlaşılır bir şekilde özetle.',
        },
        {
          label: 'Plan Hazırla',
          prompt: 'Verimli bir haftalık çalışma ve odaklanma planı örneği oluştur.',
        },
        {
          label: 'Yazı & Özet',
          prompt: 'Profesyonel ve akıcı bir proje sunum metni nasıl yazılır? Kısa bir şablon ver.',
        },
        ...(activeFile
          ? [
              {
                label: t.explainCode,
                prompt: `Aktif dosyadaki (${activeFileName}) yapıyı ve işlevleri açıkla.`,
              },
            ]
          : []),
      ]
    : [
        {
          label: 'Explain Topic',
          prompt: 'Explain how modern AI language models work in clear, everyday terms.',
        },
        {
          label: 'Create Plan',
          prompt: 'Design a practical weekly focus and productivity schedule.',
        },
        {
          label: 'Write & Polish',
          prompt: 'Give me a crisp template for a clear project summary message.',
        },
        ...(activeFile
          ? [
              {
                label: t.explainCode,
                prompt: `Explain the architecture and functions inside ${activeFileName}.`,
              },
            ]
          : []),
      ];

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsThinking(false);
  };

  const handleReset = () => {
    handleStop();
    setMessages([buildWelcomeMessage()]);
  };

  const handleSendMessage = async (textToSend: string) => {
    const cleanPrompt = textToSend.trim();
    if (!cleanPrompt || isThinking) return;

    const now = new Date().toLocaleTimeString();
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      timestamp: now,
      text: cleanPrompt,
    };
    const botMsgId = `bot-${Date.now() + 1}`;
    const botPlaceholder: ChatMessage = {
      id: botMsgId,
      sender: 'bot',
      timestamp: now,
      text: '',
    };

    const historyPayload: GeminiHistoryEntry[] = messages
      .filter((m) => m.id !== 'welcome' && !m.isError && m.text.trim().length > 0)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg, botPlaceholder]);
    setInputText('');
    setIsThinking(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const systemInstruction = buildGeneralAssistantInstruction({
        language: isTr ? 'tr' : 'en',
        workspaceName: workspace.name,
        activeFilePath: activeFile ? activeFilePath : undefined,
        activeFileLang: activeFile ? activeFileLang : undefined,
        activeFileContent: activeFile ? activeFileContent : undefined,
      });

      const fullText = await streamGeminiChat({
        message: cleanPrompt,
        history: historyPayload,
        systemInstruction,
        model: 'gemini-4-hydrogen',
        signal: controller.signal,
        onChunk: (accumulated) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botMsgId ? { ...m, text: accumulated } : m))
          );
        },
      });

      if (!fullText.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  text: isTr
                    ? 'Yanıt alınamadı. Lütfen tekrar deneyin.'
                    : 'No response was returned. Please try again.',
                  isError: true,
                }
              : m
          )
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId && !m.text.trim()
              ? { ...m, text: isTr ? 'Yanıt durduruldu.' : 'Response stopped.' }
              : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  text: err?.message || 'Gemini request failed.',
                  isError: true,
                }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setIsThinking(false);
    }
  };

  const handleApply = (code: string, id: string, lang?: string) => {
    onApplyCodeToEditor(code, lang);
    setAppliedCodeId(id);
    setTimeout(() => setAppliedCodeId(null), 2500);
    try {
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } });
    } catch {
      // ignore confetti errors
    }
  };

  const handleCopy = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      className={
        embedded
          ? 'w-full h-full bg-[#0a0d14] flex flex-col select-none overflow-hidden'
          : 'fixed inset-y-0 right-0 w-96 max-w-full bg-[#0a0d14] border-l border-zinc-800 shadow-2xl z-40 flex flex-col select-none animate-in slide-in-from-right duration-200'
      }
    >
      {/* Bot Header */}
      <div className="p-3 bg-[#080a0e] border-b border-zinc-800 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-red-600 via-rose-600 to-red-500 flex items-center justify-center shadow-lg shadow-red-500/20 ring-1 ring-red-400/50">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-100 flex items-center space-x-1.5">
              <span className="font-viracode-brand">{t.aiCopilotTitle}</span>
              <span className="text-[10px] px-1.5 py-0.2 bg-red-500/20 text-red-300 rounded border border-red-500/40 font-mono">
                Gemini 4
              </span>
            </div>
            <div className="text-[10px] text-zinc-400 font-mono truncate max-w-[200px]">
              {activeFile ? `${activeFileName} (${activeFileLang.toUpperCase()})` : workspace.name}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={handleReset}
            className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 rounded-lg transition-colors cursor-pointer"
            title={isTr ? 'Yeni Sohbet' : 'New Chat'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Prompt Chips */}
      <div className="p-2 border-b border-zinc-800/80 bg-zinc-950/40 flex items-center space-x-1.5 overflow-x-auto scrollbar-none text-[11px] font-mono">
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleSendMessage(qp.prompt)}
            disabled={isThinking}
            className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-red-300 hover:border-red-500/50 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            {qp.label}
          </button>
        ))}
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 font-sans text-xs">
        {messages.map((msg) => {
          const segments = msg.text ? parseMessageSegments(msg.text) : [];
          return (
            <div
              key={msg.id}
              className={`flex flex-col space-y-1 ${
                msg.sender === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`p-3 rounded-xl max-w-[92%] leading-relaxed ${
                  msg.isError
                    ? 'bg-red-950/40 border border-red-500/40 text-red-200'
                    : msg.sender === 'user'
                      ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md'
                      : 'bg-zinc-900/90 border border-zinc-800 text-zinc-200'
                }`}
              >
                {msg.isError && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-300 mb-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{isTr ? 'AI Bağlantı Hatası' : 'AI Connection Error'}</span>
                  </div>
                )}

                {segments.length > 0 ? (
                  <div className="space-y-2.5">
                    {segments.map((seg, idx) =>
                      seg.type === 'text' ? (
                        <div key={idx} className="whitespace-pre-wrap">
                          {seg.content}
                        </div>
                      ) : (
                        <div
                          key={idx}
                          className="rounded-lg border border-zinc-700/80 bg-black/60 overflow-hidden font-mono text-[11px]"
                        >
                          <div className="px-2.5 py-1 bg-zinc-900/80 border-b border-zinc-800 flex items-center justify-between text-[10px] text-zinc-400">
                            <span>{(seg.language || activeFileLang).toUpperCase()}</span>
                            <div className="flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => handleCopy(seg.content, `${msg.id}-${idx}`)}
                                className="p-1 hover:text-zinc-200 cursor-pointer"
                                title="Copy"
                              >
                                {copiedCodeId === `${msg.id}-${idx}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApply(seg.content, `${msg.id}-${idx}`, seg.language)}
                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded flex items-center space-x-1 text-[10px] font-semibold cursor-pointer shadow"
                                title={t.applyToEditor}
                              >
                                {appliedCodeId === `${msg.id}-${idx}` ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>{isTr ? 'Aktarıldı!' : 'Applied!'}</span>
                                  </>
                                ) : (
                                  <>
                                    <ArrowDownToLine className="w-3 h-3" />
                                    <span>{t.applyToEditor}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          <pre className="p-2.5 overflow-x-auto text-rose-200 select-text leading-[18px]">
                            {seg.content}
                          </pre>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="flex items-center space-x-2 text-zinc-400 text-xs">
                    <Sparkles className="w-3.5 h-3.5 text-red-400 animate-spin" />
                    <span>{isTr ? 'Düşünüyor...' : 'Thinking...'}</span>
                  </div>
                )}
              </div>

              <span className="text-[10px] text-zinc-500 font-mono px-1">{msg.timestamp}</span>
            </div>
          );
        })}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage(inputText);
        }}
        className="p-2.5 bg-[#080a0e] border-t border-zinc-800 flex items-center space-x-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={t.aiPromptPlaceholder}
          disabled={isThinking}
          className="flex-1 bg-zinc-900 border border-zinc-700/80 rounded-xl px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-red-500 font-sans"
        />
        {isThinking ? (
          <button
            type="button"
            onClick={handleStop}
            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-all cursor-pointer"
            title={isTr ? 'Durdur' : 'Stop'}
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputText.trim()}
            className={`p-2 rounded-xl transition-all cursor-pointer ${
              !inputText.trim()
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white shadow-lg shadow-red-950/50'
            }`}
            title={t.askViraBot}
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>
    </div>
  );
};
