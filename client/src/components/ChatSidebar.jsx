import React, { useState, useRef, useEffect } from 'react';

function SendIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
      <path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.405Z" />
    </svg>
  );
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatSidebar({ messages, sendMessage, onClose }) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    sendMessage(text);
    setDraft('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-12 flex items-center justify-between px-4 border-b border-sol-base1/30 shrink-0">
        <span className="text-sol-base01 font-medium text-sm">Chat</span>
        <button
          onClick={onClose}
          className="text-sol-base1 hover:text-sol-base01 transition-colors p-1 rounded"
          aria-label="Close chat"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
            <path fillRule="evenodd" d="M5.47 5.47a.75.75 0 0 1 1.06 0L12 10.94l5.47-5.47a.75.75 0 1 1 1.06 1.06L13.06 12l5.47 5.47a.75.75 0 1 1-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 0 1-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
          </svg>
        </button>
      </div>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {messages.length === 0 && (
          <p className="text-sol-base1 text-xs text-center mt-4">No messages yet</p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col gap-0.5 ${msg.isLocal ? 'items-end' : 'items-start'}`}>
            {!msg.isLocal && (
              <span className="text-xs text-sol-base1 px-1">{msg.username}</span>
            )}
            <div
              className={`px-3 py-2 rounded-xl text-sm max-w-[85%] break-words leading-snug ${
                msg.isLocal
                  ? 'bg-sol-blue text-white rounded-br-sm'
                  : 'bg-sol-base3 text-sol-base01 rounded-bl-sm border border-sol-base1/30'
              }`}
            >
              {msg.text}
            </div>
            <span className="text-[10px] text-sol-base1 px-1">{formatTime(msg.timestamp)}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-sol-base1/30 p-3 flex gap-2 shrink-0">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message…"
          className="flex-1 bg-sol-base3 border border-sol-base1/50 rounded-lg px-3 py-2 text-sm text-sol-base00 placeholder-sol-base1 focus:outline-none focus:ring-2 focus:ring-sol-blue min-w-0"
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
