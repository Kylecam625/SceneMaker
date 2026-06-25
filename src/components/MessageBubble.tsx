import type { CoachMessage } from "../types";
import { PromptDraftCard } from "./PromptDraftCard";

export function MessageBubble({
  message,
  onApplyDraft,
}: {
  message: CoachMessage;
  onApplyDraft: (output: NonNullable<CoachMessage["directorOutput"]>) => void;
}) {
  return (
    <article className={`message ${message.role}`}>
      <div className="message-content">
        <p>{message.content}</p>
        {message.directorOutput?.ready ? (
          <PromptDraftCard output={message.directorOutput} onApply={() => onApplyDraft(message.directorOutput!)} />
        ) : null}
      </div>
    </article>
  );
}
