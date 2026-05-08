"use client";

import { useRef, useState } from "react";

interface Source {
  page: number;
  snippet: string;
}

interface ChatMessage {
  role: "user" | "bot";
  text?: string;
  sources?: Source[];
  error?: string;
  loading?: boolean;
}

export default function Home() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [docInfo, setDocInfo] = useState<string>("");
  const [uploadStatus, setUploadStatus] = useState<{ msg: string; kind: "ok" | "err" | "info" }>({
    msg: "",
    kind: "info",
  });
  const [uploading, setUploading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setUploadStatus({ msg: "Please choose a PDF or TXT file.", kind: "err" });
      return;
    }
    const fd = new FormData();
    fd.append("file", file);

    setUploading(true);
    setUploadStatus({ msg: "Indexing your document — this can take 10-60s...", kind: "info" });

    try {
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed.");

      setCollectionId(data.collectionId);
      setDocInfo(`${data.fileName} · ${data.chunkCount} chunks`);
      setUploadStatus({
        msg: `✓ Indexed "${data.fileName}" — ${data.chunkCount} chunks ready.`,
        kind: "ok",
      });
      setMessages([]);
    } catch (err: any) {
      setUploadStatus({ msg: "✗ " + err.message, kind: "err" });
    } finally {
      setUploading(false);
    }
  }

  async function handleAsk() {
    const q = question.trim();
    if (!q || !collectionId || asking) return;

    const userMsg: ChatMessage = { role: "user", text: q };
    const loadingMsg: ChatMessage = { role: "bot", loading: true };
    setMessages((m) => [...m, userMsg, loadingMsg]);
    setQuestion("");
    setAsking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionId, question: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed.");

      setMessages((m) => {
        const next = [...m];
        next[next.length - 1] = { role: "bot", text: data.answer, sources: data.sources || [] };
        return next;
      });
    } catch (err: any) {
      setMessages((m) => {
        const next = [...m];
        next[next.length - 1] = { role: "bot", error: err.message };
        return next;
      });
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="app">
      <h1>📓 NotebookLLM</h1>
      <div className="sub">Upload a PDF or TXT and ask grounded questions powered by Gemini + Qdrant.</div>

      <section className="card">
        <div className="row">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            disabled={uploading}
          />
          <button onClick={handleUpload} disabled={uploading}>
            {uploading ? "Processing..." : "Upload & Process"}
          </button>
        </div>
        <div className={`status ${uploadStatus.kind}`}>
          {uploading && <span className="spinner" />}
          {uploadStatus.msg}
        </div>
      </section>

      {collectionId && (
        <section className="card">
          <div className="doc-info">
            <strong>Document:</strong> {docInfo}
          </div>

          <div className="chat-log">
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                {m.loading ? (
                  <>
                    <span className="spinner" />
                    <span style={{ color: "var(--muted)" }}>Thinking…</span>
                  </>
                ) : m.error ? (
                  <span style={{ color: "var(--err)" }}>✗ {m.error}</span>
                ) : (
                  <>
                    <div className="answer">{m.text}</div>
                    {m.sources && m.sources.length > 0 && (
                      <div className="sources">
                        <strong>Sources:</strong>
                        {m.sources.map((s, j) => (
                          <span key={j} className="src">
                            📄 Page {s.page} — {s.snippet}…
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="ask-row">
            <input
              type="text"
              placeholder="Ask a question about the document..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAsk();
                }
              }}
              disabled={asking}
            />
            <button onClick={handleAsk} disabled={asking || !question.trim()}>
              Ask
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
