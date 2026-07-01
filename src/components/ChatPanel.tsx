import { Bot, Image as ImageIcon, Loader2, RotateCcw, Send, Shuffle, Sparkles, UploadCloud, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { CoachMessage, ReferenceMode, SeedAudioDirectorOutput } from "../types";
import { pickRandomPrompt } from "../lib/randomPrompts";
import { MessageBubble } from "./MessageBubble";

const quickActions = ["Make the final prompt", "Make it more cinematic", "Shorten the script", "Add stronger sound design"];

export function ChatPanel({
  messages,
  busy,
  onSend,
  onReset,
  onApplyDraft,
  referenceMode,
  imageUrl,
  uploadingImage,
  uploadError,
  onAttachImage,
  onClearImage,
}: {
  messages: CoachMessage[];
  busy: boolean;
  onSend: (message: string) => void;
  onReset: () => void;
  onApplyDraft: (output: SeedAudioDirectorOutput) => void;
  referenceMode: ReferenceMode;
  imageUrl: string;
  uploadingImage: boolean;
  uploadError: string;
  onAttachImage: (file: File | undefined) => void;
  onClearImage: () => void;
}) {
  const [input, setInput] = useState("");
  const imageAttached = referenceMode === "image" && Boolean(imageUrl);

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
          aria-label="Reset chat"
          title="Reset chat"
          disabled={busy || (messages.length <= 1 && !input.trim())}
          onClick={() => {
            setInput("");
            onReset();
          }}
        >
          <RotateCcw size={16} />
          <span className="action-label">Reset</span>
        </button>
      </div>

      <div className="quick-actions compact-actions">
        <button type="button" onClick={() => setInput((current) => pickRandomPrompt(current))} disabled={busy}>
          <Shuffle size={14} />
          Random idea
        </button>
        <details className="action-menu">
          <summary
            aria-disabled={busy}
            onClick={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <Sparkles size={14} />
            Ideas
          </summary>
          <div className="action-menu-panel">
            {quickActions.map((action) => (
              <button key={action} type="button" onClick={() => onSend(action)} disabled={busy}>
                <Sparkles size={14} />
                {action}
              </button>
            ))}
          </div>
        </details>
      </div>

      <div className={`chat-reference ${imageAttached ? "attached" : ""}`}>
        <div className="chat-reference-status">
          <ImageIcon size={16} />
          <div>
            <strong>{imageAttached ? "Photo reference attached" : "No photo reference"}</strong>
            <span>{imageAttached ? "The chatbot and Seed Audio generation will use it." : "Attach one for consistent visual guidance."}</span>
          </div>
        </div>
        <div className="chat-reference-actions">
          <input
            id="chat-image-reference"
            className="file-input"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/*"
            disabled={uploadingImage}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              onAttachImage(file);
            }}
          />
          <label className="file-button compact" htmlFor="chat-image-reference">
            {uploadingImage ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}
            {uploadingImage ? "Uploading" : imageAttached ? "Replace" : "Attach photo"}
          </label>
          {imageAttached ? (
            <button type="button" className="icon-button" aria-label="Remove photo reference" title="Remove photo reference" onClick={onClearImage}>
              <X size={15} />
            </button>
          ) : null}
        </div>
      </div>
      {uploadError ? <p className="inline-error compact">{uploadError}</p> : null}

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
