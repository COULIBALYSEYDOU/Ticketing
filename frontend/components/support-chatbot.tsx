"use client";

import { FormEvent, useRef, useState } from "react";

type ChatMessage = { role: "user" | "assistant"; text: string };
const initialAssistantMessage =
  "Bonjour ! Assistant techno generaliste (web, backend, data, cloud, devops, securite, IA), y compris sur Upsilon.";

export function SupportChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: initialAssistantMessage
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  function handleNewChat() {
    setMessages([{ role: "assistant", text: initialAssistantMessage }]);
    setInput("");
  }

  function handleDownloadChat() {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(
      2,
      "0"
    )}`;
    const content = messages
      .map((msg) => `${msg.role === "assistant" ? "Assistant" : "Utilisateur"}: ${msg.text}`)
      .join("\n\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-upsilon-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) {
      return;
    }
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text })
      });
      const data = (await res.json()) as { reply?: string };
      const reply = data.reply ?? "Reponse indisponible pour le moment.";
      setMessages((prev) => [...prev, { role: "assistant", text: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Erreur reseau. Verifier la connexion puis reessayer." }
      ]);
    } finally {
      setLoading(false);
      requestAnimationFrame(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
      });
    }
  }

  return (
    <>
      <button
        type="button"
        className="support-chatbot-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="support-chatbot-panel"
      >
        {open ? "Fermer" : "Aide"}
      </button>

      {open ? (
        <div
          id="support-chatbot-panel"
          className="support-chatbot-panel"
          role="dialog"
          aria-label="Assistant Upsilon"
        >
          <div className="support-chatbot-head">
            <span className="support-chatbot-title">Assistant Upsilon</span>
            <div className="support-chatbot-head-actions">
              <button
                type="button"
                className="support-chatbot-action"
                onClick={handleNewChat}
                aria-label="Nouveau chat"
                title="Nouveau chat"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M20 12a8 8 0 1 1-2.34-5.66"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path d="M20 4v4h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                className="support-chatbot-action"
                onClick={handleDownloadChat}
                aria-label="Telecharger le chat"
                title="Telecharger le chat"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 3v11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="m7.5 10.5 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="M4 20h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
              <button type="button" className="support-chatbot-close" onClick={() => setOpen(false)}>
                x
              </button>
            </div>
          </div>
          <div className="support-chatbot-messages" ref={listRef}>
            {messages.map((msg, i) => (
              <div key={`${i}-${msg.role}`} className={`support-chatbot-bubble support-chatbot-bubble-${msg.role}`}>
                {msg.text}
              </div>
            ))}
            {loading ? <div className="support-chatbot-bubble support-chatbot-bubble-assistant">...</div> : null}
          </div>
          <form className="support-chatbot-form" onSubmit={handleSubmit}>
            <input
              className="support-chatbot-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez une question techno generale..."
              aria-label="Message"
            />
            <button type="submit" className="support-chatbot-send" disabled={loading}>
              Envoyer
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
