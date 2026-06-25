import { Bot, Loader2, RotateCcw, Send, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { CoachMessage, SeedAudioDirectorOutput } from "../types";
import { MessageBubble } from "./MessageBubble";

const quickActions = ["Make the final prompt", "Make it more cinematic", "Shorten the script", "Add stronger sound design"];

export function ChatPanel({
  messages,
  busy,
  onSend,
  onReset,
  onApplyDraft,
}: {
  messages: CoachMessage[];
  busy: boolean;
  onSend: (message: string) => void;
  onReset: () => void;
  onApplyDraft: (output: SeedAudioDirectorOutput) => void;
}) {
  const [input, setInput] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message) return;
    setInput("");
    onSend(message);
  }

  return (
    <section className="chat-panel" aria-label="Chat">
      <div className="panel-head">
        <div className="section-title">
          <Bot size={18} />
          <div>
            <h2>Chat</h2>
            <p>Talk through the scene, then ask for the final Seed Audio prompt.</p>
          </div>
        </div>
        <button
          type="button"
          className="secondary-action"
          disabled={busy || (messages.length <= 1 && !input.trim())}
          onClick={() => {
            setInput("");
            onReset();
          }}
        >
          <RotateCcw size={16} />
          Reset
        </button>
      </div>

      <div className="quick-actions">
        {quickActions.map((action) => (
          <button key={action} type="button" onClick={() => onSend(action)} disabled={busy}>
            <Sparkles size={14} />
            {action}
          </button>
        ))}
      </div>

      <div className="message-list">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} onApplyDraft={onApplyDraft} />
        ))}
        {busy ? (
          <article className="message assistant">
            <div className="message-content pending">
              <Loader2 size={16} className="spin" />
              Thinking
            </div>
          </article>
        ) : null}
      </div>

      <form className="chat-input" onSubmit={submit}>
        <textarea
          value={input}
          rows={3}
          placeholder="Describe the scene, ask for revisions, or say 'make the final prompt'."
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
          }}
        />
        <button type="submit" disabled={busy || !input.trim()}>
          {busy ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          Send
        </button>
      </form>
    </section>
  );
}
