/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  buildGeneralAssistantInstruction,
  GeminiHistoryEntry,
  parseMessageSegments,
  streamGeminiChat,
} from '../../services/geminiClient';

interface HomeAiMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  isError?: boolean;
}

interface HomeRealAiSectionProps {
  sectionRef?: React.RefObject<HTMLElement | null>;
  revealed?: boolean;
  isTr: boolean;
  workspaceName?: string;
  onOpenCodeInEditor?: (file: { name: string; content: string }) => void;
}

const langToExt = (lang?: string): string => {
  const clean = (lang || '').toLowerCase();
  if (clean === 'tsx') return 'tsx';
  if (clean === 'typescript' || clean === 'ts') return 'ts';
  if (clean === 'jsx') return 'jsx';
  if (clean === 'javascript' || clean === 'js') return 'js';
  if (clean === 'bat' || clean === 'batch' || clean === 'cmd' || clean === 'dosbatch') return 'bat';
  if (clean === 'sh' || clean === 'bash' || clean === 'shell' || clean === 'zsh') return 'sh';
  if (clean === 'python' || clean === 'py') return 'py';
  if (clean === 'rust' || clean === 'rs') return 'rs';
  if (clean === 'go' || clean === 'golang') return 'go';
  if (clean === 'sql') return 'sql';
  if (clean === 'html' || clean === 'htm') return 'html';
  if (clean === 'css' || clean === 'scss') return 'css';
  if (clean === 'json') return 'json';
  return 'txt';
};

export const HomeRealAiSection: React.FC<HomeRealAiSectionProps> = ({
  sectionRef,
  revealed = true,
  isTr,
  workspaceName,
  onOpenCodeInEditor,
}) => {
  const createWelcomeMessage = (): HomeAiMessage => ({
    id: 'home-ai-welcome',
    role: 'model',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    text: isTr
      ? 'Merhaba! Ben ViraCode AI (Gemini 4 Hydrogen). Yalnızca kod değil; araştırma, yazı düzenleme, planlama, günlük sorular, çeviri, matematik ve fikir üretimi dahil her konuda yardımcı olabilirim. Ne konuşmak istersiniz?'
      : 'Hello! I am ViraCode AI (Gemini 4 Hydrogen). Beyond code, I can help with research, writing, planning, everyday questions, translations, math, and brainstorming. What would you like to explore?',
  });

  const [messages, setMessages] = useState<HomeAiMessage[]>([createWelcomeMessage()]);
  const [input, setInput] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming]);

  const starterPrompts = isTr
    ? [
        {
          title: 'Konu Anlatımı',
          prompt: 'Kuantum bilgisayarların çalışma mantığını günlük hayattan örneklerle sade bir dille anlat.',
        },
        {
          title: 'Plan & Strateji',
          prompt: 'Yeni bir ürün fikrini sıfırdan yayına almak için 5 adımlık net bir yol haritası çıkar.',
        },
        {
          title: 'Metin & İletişim',
          prompt: 'Kısa, profesyonel ve ikna edici bir ekip toplantı daveti e-postası taslağı yaz.',
        },
        {
          title: 'Teknik Analiz',
          prompt: 'Modern web uygulamalarında sayfa açılış hızını artıran en etkili 4 yöntem nedir?',
        },
      ]
    : [
        {
          title: 'Concept Breakdown',
          prompt: 'Explain how quantum computing differs from classical computing using everyday analogies.',
        },
        {
          title: 'Plan & Strategy',
          prompt: 'Outline a clear 5-step launch roadmap to take a new product idea from concept to release.',
        },
        {
          title: 'Writing & Editing',
          prompt: 'Draft a crisp, professional team announcement email for a major product milestone.',
        },
        {
          title: 'Technical Insight',
          prompt: 'What are the 4 highest-impact ways to speed up a modern web application?',
        },
      ];

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleReset = () => {
    handleStop();
    setMessages([createWelcomeMessage()]);
  };

  const handleSend = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? input).trim();
    if (!text || isStreaming) return;

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: HomeAiMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: now,
    };
    const botMsgId = `model-${Date.now() + 1}`;
    const placeholderBotMsg: HomeAiMessage = {
      id: botMsgId,
      role: 'model',
      text: '',
      timestamp: now,
    };

    const historyPayload: GeminiHistoryEntry[] = messages
      .filter((m) => m.id !== 'home-ai-welcome' && !m.isError && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role,
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg, placeholderBotMsg]);
    if (!rawPrompt) setInput('');
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const systemInstruction = buildGeneralAssistantInstruction({
        language: isTr ? 'tr' : 'en',
        workspaceName,
      });

      const finalText = await streamGeminiChat({
        message: text,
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

      if (!finalText.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  text: isTr
                    ? 'Yanıt alınamadı. Lütfen sorunuzu tekrar deneyin.'
                    : 'No response was returned. Please try asking again.',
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
              ? {
                  ...m,
                  text: isTr ? 'Yanıt durduruldu.' : 'Response stopped.',
                }
              : m
          )
        );
      } else {
        const msg = err?.message || 'Gemini request failed.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  text: msg,
                  isError: true,
                }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleCopy = (code: string, key: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <section
      ref={sectionRef}
      className="py-20 lg:py-28 border-b border-white/[0.06] transition-all duration-700 ease-out"
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? 'translate3d(0, 0, 0)' : 'translate3d(0, 28px, 0)',
      }}
    >
      <div className="max-w-[1180px] mx-auto px-6 sm:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-red-400 tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isTr ? 'Gerçek Yapay Zeka · Gemini 4 Hydrogen' : 'Real AI · Gemini 4 Hydrogen'}</span>
            </span>

            <h3
              style={{ fontSize: 'clamp(1.65rem, 2.9vw, 2.45rem)', textWrap: 'balance' }}
              className="font-showcase-display font-bold tracking-tight text-white leading-[1.12]"
            >
              {isTr
                ? 'Sadece kod değil — her konuda düşünen gerçek AI.'
                : 'Not just code — real AI for every question.'}
            </h3>

            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
              {isTr
                ? 'ViraCode 1 Swift içindeki gerçek Gemini yapay zekasıyla doğrudan ana sayfadan sohbet edin. Araştırma yapın, metin yazın, fikir geliştirin, plan oluşturun ya da istediğinizde teknik konulara derinleşin.'
                : 'Converse directly from Home with live Gemini intelligence. Research topics, draft writing, plan workflows, brainstorm ideas, or dive into code whenever you ask.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {isTr ? 'Hızlı Başlangıç İstemleri' : 'Quick Conversation Starters'}
            </p>
            <div className="space-y-2">
              {starterPrompts.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => handleSend(item.prompt)}
                  className="w-full text-left px-4 py-3 rounded-xl border border-white/[0.07] bg-zinc-950/70 hover:bg-zinc-900/90 hover:border-red-500/40 transition-all cursor-pointer group flex items-center justify-between gap-3 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white group-hover:text-red-300 transition-colors">
                      {item.title}
                    </div>
                    <div className="text-xs text-zinc-400 truncate mt-0.5">{item.prompt}</div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-zinc-600 group-hover:text-red-400 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Live Interactive AI Chat Studio */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-white/[0.09] bg-[#0c0c10] shadow-2xl shadow-black/60 overflow-hidden flex flex-col h-[520px]">
            {/* Chat Header */}
            <div className="h-13 px-5 border-b border-white/[0.07] bg-[#101016] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
                <span className="font-viracode-brand text-sm font-semibold text-white">
                  ViraCode AI
                </span>
                <span className="text-[11px] font-mono text-zinc-400 px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06]">
                  Gemini 4 Hydrogen
                </span>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                title={isTr ? 'Yeni Sohbet' : 'New Chat'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isTr ? 'Yeni Sohbet' : 'New Chat'}</span>
              </button>
            </div>

            {/* Message Feed */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-5 py-5 space-y-4 text-sm"
            >
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const segments = msg.text ? parseMessageSegments(msg.text) : [];
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 leading-relaxed ${
                        msg.isError
                          ? 'bg-red-950/40 border border-red-500/40 text-red-200'
                          : isUser
                            ? 'bg-red-600 text-white shadow-md shadow-red-950/40'
                            : 'bg-[#14141b] border border-white/[0.07] text-zinc-200'
                      }`}
                    >
                      {msg.isError && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-red-300 mb-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{isTr ? 'AI Bağlantı Hatası' : 'AI Connection Error'}</span>
                        </div>
                      )}

                      {segments.length > 0 ? (
                        <div className="space-y-3">
                          {segments.map((seg, sIdx) =>
                            seg.type === 'text' ? (
                              <div key={sIdx} className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                                {seg.content}
                              </div>
                            ) : (
                              <div
                                key={sIdx}
                                className="rounded-xl border border-white/[0.09] bg-black/70 overflow-hidden font-mono text-xs"
                              >
                                <div className="px-3 py-1.5 bg-zinc-900/90 border-b border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                                  <span className="uppercase">{seg.language || 'code'}</span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(seg.content, `${msg.id}-${sIdx}`)}
                                      className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                                    >
                                      {copiedId === `${msg.id}-${sIdx}` ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-400" />
                                          <span className="text-emerald-400">
                                            {isTr ? 'Kopyalandı' : 'Copied'}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3" />
                                          <span>{isTr ? 'Kopyala' : 'Copy'}</span>
                                        </>
                                      )}
                                    </button>
                                    {onOpenCodeInEditor && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenCodeInEditor({
                                            name: `ai_snippet_${Date.now()}.${langToExt(seg.language)}`,
                                            content: seg.content,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600/80 hover:bg-red-500 text-white text-[10px] font-semibold transition-colors cursor-pointer"
                                      >
                                        <Code2 className="w-3 h-3" />
                                        <span>{isTr ? 'Editöre Aç' : 'Open in Editor'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <pre className="p-3 overflow-x-auto text-zinc-200 leading-5 select-text">
                                  {seg.content}
                                </pre>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-zinc-400 py-0.5">
                          <Sparkles className="w-3.5 h-3.5 text-red-400 animate-spin" />
                          <span>{isTr ? 'Düşünüyor...' : 'Thinking...'}</span>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-600 mt-1 px-1">{msg.timestamp}</span>
                  </div>
                );
              })}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3.5 bg-[#101016] border-t border-white/[0.07] flex items-center gap-2.5 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isStreaming}
                placeholder={
                  isTr
                    ? 'Herhangi bir şey sorun: fikir, araştırma, yazı, plan veya kod...'
                    : 'Ask anything: ideas, research, writing, planning, or code...'
                }
                className="flex-1 bg-[#09090d] border border-white/[0.09] focus:border-red-500/70 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-colors"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isTr ? 'Durdur' : 'Stop'}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isTr ? 'Gönder' : 'Send'}</span>
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
