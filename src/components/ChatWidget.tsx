'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, X, Send, Bot, Loader2 } from 'lucide-react';
import { formatPrice } from '@/lib/utils';

interface CardData {
  id: string;
  name: string;
  price: number;
  originalPrice: number | null;
  discountPercent: number;
  stock: number;
  image: string | null;
  url: string;
}

interface Msg {
  role: 'user' | 'assistant';
  content: string;
  products?: CardData[];
  suggestions?: string[];
}

const STORAGE_KEY = 'zenji-chat-v1';

const WELCOME: Msg = {
  role: 'assistant',
  content:
    "Hi! I'm the ZENJI assistant 👋 Ask me about prices, stock, sizes, delivery time, returns — or track your order (send your order number + email). Banglish-o cholbe!",
  suggestions: ['What is the price of the Demon Blood Tee?', 'How long does delivery take?', 'Track my order', "What's on sale?"],
};

function renderText(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="text-cyber-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<Msg[]>(messages);
  const loadingRef = useRef(false);
  messagesRef.current = messages;

  // restore session
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Msg[];
        if (Array.isArray(parsed) && parsed.length) setMessages(parsed);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      /* ignore */
    }
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading, open]);

  const send = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || loadingRef.current) return;
    loadingRef.current = true;

    const next: Msg[] = [...messagesRef.current, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.map((m) => ({ role: m.role, content: m.content })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Request failed');
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: data.reply, products: data.products, suggestions: data.suggestions },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: (e as Error).message || 'Sorry, something went wrong. Please try again.',
        },
      ]);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);

  // Other parts of the site can open the chat (e.g. "Track in chat" after checkout)
  useEffect(() => {
    const onOpen = (e: Event) => {
      setOpen(true);
      const msg = (e as CustomEvent<{ message?: string }>).detail?.message;
      if (msg) send(msg);
    };
    window.addEventListener('zenji:open-chat', onOpen);
    return () => window.removeEventListener('zenji:open-chat', onOpen);
  }, [send]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    inputRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const lastSuggestions = !loading ? messages[messages.length - 1]?.suggestions : undefined;

  return (
    <>
      {/* Floating launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open ZENJI chat assistant"
          className="fixed z-[45] right-4 bottom-20 md:bottom-6 md:right-6 flex items-center gap-2 px-4 py-3 bg-crimson hover:bg-crimson-glow text-white font-mono text-xs font-bold tracking-wider shadow-neon-crimson-lg transition-all"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">ASK ZENJI</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="ZENJI chat assistant"
          className="fixed z-[45] right-2 left-2 bottom-20 sm:left-auto sm:right-4 md:bottom-6 md:right-6 sm:w-[380px] h-[70vh] max-h-[560px] bg-charcoal border border-border shadow-2xl flex flex-col"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-obsidian flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-charcoal border border-crimson flex items-center justify-center shadow-neon-crimson">
                <Bot className="w-4 h-4 text-crimson" />
              </div>
              <div>
                <p className="font-heading font-black text-xs tracking-wider text-cyber-white">ZENJI ASSIST</p>
                <p className="font-mono text-[10px] text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> ONLINE // 24/7
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="p-1.5 text-cyber-gray hover:text-white border border-border hover:border-crimson"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={listRef} data-lenis-prevent className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] space-y-2 ${m.role === 'user' ? 'items-end' : ''}`}>
                  <div
                    className={`px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words font-mono ${
                      m.role === 'user'
                        ? 'bg-crimson text-white'
                        : 'bg-obsidian border border-border text-cyber-light'
                    }`}
                  >
                    {m.role === 'assistant' ? renderText(m.content) : m.content}
                  </div>

                  {m.products && m.products.length > 0 && (
                    <div className="space-y-1.5">
                      {m.products.map((p) => (
                        <Link
                          key={p.id}
                          href={p.url}
                          onClick={() => setOpen(false)}
                          className="flex gap-2.5 p-2 bg-obsidian border border-border hover:border-crimson transition-colors"
                        >
                          {p.image && (
                            <img src={p.image} alt={p.name} className="w-12 h-14 object-cover shrink-0 border border-border/60" />
                          )}
                          <div className="min-w-0 flex-1 font-mono">
                            <p className="text-[11px] font-bold text-cyber-white truncate">{p.name}</p>
                            <p className="text-[11px] text-gold">
                              {formatPrice(p.price)}
                              {p.discountPercent > 0 && (
                                <span className="ml-1.5 text-cyber-muted line-through">{formatPrice(p.originalPrice ?? 0)}</span>
                              )}
                            </p>
                            <p className={`text-[10px] ${p.stock <= 0 ? 'text-crimson' : p.stock <= 5 ? 'text-crimson' : 'text-cyber-muted'}`}>
                              {p.stock <= 0 ? 'SOLD OUT' : p.stock <= 5 ? `ONLY ${p.stock} LEFT` : `${p.stock} IN STOCK`}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="px-3 py-2 bg-obsidian border border-border text-cyber-muted flex items-center gap-2 text-xs font-mono">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> typing…
                </div>
              </div>
            )}

            {lastSuggestions && lastSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {lastSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="px-2.5 py-1.5 text-[11px] font-mono text-cyber-light bg-obsidian border border-border hover:border-crimson hover:text-white transition-colors text-left"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="p-3 border-t border-border bg-obsidian flex gap-2"
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder="Ask about price, delivery, order…"
              aria-label="Type your question"
              className="flex-1 min-w-0 px-3 py-2 bg-charcoal border border-border text-xs font-mono text-cyber-white placeholder-cyber-muted focus:outline-none focus:border-crimson"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="px-3 bg-crimson hover:bg-crimson-glow text-white disabled:opacity-40 transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export default ChatWidget;
