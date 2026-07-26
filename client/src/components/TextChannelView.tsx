import { useState, useRef, useEffect, type KeyboardEvent } from 'react';
import { linkify } from '@/utils/linkify';
import type { ChatMessage } from '@/hooks/useVoiceChannel';

function SendIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4"
    >
      <path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.405Z" />
    </svg>
  );
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface TextChannelViewProps {
  channelId: string;
  channelName: string;
  messages?: ChatMessage[];
  sendMessage: (channelId: string, text: string) => void;
}

export default function TextChannelView({
  channelId,
  channelName,
  messages = [],
  sendMessage,
}: TextChannelViewProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    sendMessage(channelId, text);
    setDraft('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 w-full">
      {/* Header */}
      <div className="h-12 flex items-center px-5 border-b border-sol-base1/30 shrink-0">
        <span className="text-sol-base1 mr-1">#</span>
        <span className="text-sol-base01 font-medium text-sm">{channelName}</span>
      </div>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4 min-h-0">
        {messages.length === 0 && (
          <div className="flex flex-col items-start mt-6">
            <span className="text-3xl mb-2">#</span>
            <p className="text-sol-base01 font-medium">Welcome to #{channelName}!</p>
            <p className="text-sol-base1 text-sm">
              This is the start of the #{channelName} channel.
            </p>
          </div>
        )}
        {messages.map((msg, i) => {
          const prev = messages[i - 1];
          const grouped =
            prev &&
            prev.username === msg.username &&
            msg.timestamp - prev.timestamp < 5 * 60 * 1000;
          return (
            <div key={i} className={`flex gap-3 ${grouped ? 'mt-0.5' : 'mt-1'}`}>
              {/* Avatar column */}
              <div className="w-8 shrink-0 mt-0.5">
                {!grouped && (
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium text-white ${msg.isLocal ? 'bg-sol-blue' : 'bg-sol-cyan'}`}
                  >
                    {msg.username[0]?.toUpperCase()}
                  </div>
                )}
              </div>

              {/* Message body */}
              <div className="flex-1 min-w-0">
                {!grouped && (
                  <div className="flex items-baseline gap-2 mb-0.5">
                    <span
                      className={`text-sm font-semibold ${msg.isLocal ? 'text-sol-blue' : 'text-sol-base01'}`}
                    >
                      {msg.username}
                      {msg.isLocal && (
                        <span className="font-normal text-sol-base1 ml-1 text-xs">(you)</span>
                      )}
                    </span>
                    <span className="text-[11px] text-sol-base1">{formatTime(msg.timestamp)}</span>
                  </div>
                )}
                <p className="text-sol-base00 text-sm leading-relaxed break-words">
                  {linkify(msg.text)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-sol-base1/30 px-5 py-3 flex gap-2 shrink-0">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message #${channelName}`}
          className="flex-1 bg-sol-base3 border border-sol-base1/50 rounded-lg px-4 py-2 text-sm text-sol-base00 placeholder-sol-base1 focus:outline-none focus:ring-2 focus:ring-sol-blue min-w-0"
        />
        <button
          onClick={handleSend}
          disabled={!draft.trim()}
          className="bg-sol-blue hover:bg-[#1e7dc4] disabled:bg-sol-base1 disabled:cursor-not-allowed text-white rounded-lg px-3 py-2 transition-colors shrink-0"
          aria-label="Send"
        >
          <SendIcon />
        </button>
      </div>
    </div>
  );
}
