"use client";
import { useState } from "react";
import { call, Answer } from "@/lib/api";
import type { Run } from "./deployment";
export function Chat({ run, busy }: { run: Run; busy: boolean }) {
  const [answer, setAnswer] = useState<Answer | null>(null),
    [question, setQuestion] = useState("");
  return (
    <div className="chat-grid">
      <section className="panel">
        <h2>Ask your documentation</h2>
        <p className="muted">
          Search the shared runbooks and the documents in your workspace.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("question"));
            void run(async () => {
              const a = await call<Answer>("/chat", "POST", { question: q });
              setAnswer(a);
              setQuestion(q);
            });
          }}
        >
          <label>
            Question
            <textarea
              name="question"
              required
              minLength={2}
              maxLength={1200}
              placeholder="How do I investigate a database connection refusal?"
            />
          </label>
          <button disabled={busy}>Search documents</button>
        </form>
        {answer && (
          <article className="answer" aria-live="polite">
            <h3>{question}</h3>
            <small>
              {answer.mode === "demo"
                ? "Development demo · retrieved excerpts"
                : "OpenRouter · " +
                  (answer.supported
                    ? "grounded answer"
                    : "insufficient evidence")}{" "}
              · {answer.embedding} search
            </small>
            <p>{answer.answer}</p>
            {answer.sources.length > 0 && <h3>Sources</h3>}
            {answer.sources.map((s, i) => (
              <details key={i}>
                <summary>
                  [{s.source}] {s.title} · chunk {s.chunk}
                </summary>
                <blockquote>{s.text}</blockquote>
                <small>Revision {s.revision}</small>
              </details>
            ))}
          </article>
        )}
      </section>
      <section className="panel">
        <h2>Add documentation</h2>
        <p className="muted">
          Index a runbook or a troubleshooting note for this account.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            void run(async () => {
              await call("/documents", "POST", {
                title: data.get("title"),
                text: data.get("text"),
              });
              form.reset();
            }, "Document indexed");
          }}
        >
          <label>
            Document title
            <input name="title" required maxLength={140} />
          </label>
          <label>
            Document text
            <textarea name="text" required maxLength={60000} rows={8} />
          </label>
          <label>
            Import text file
            <input
              aria-label="Import text file"
              type="file"
              accept=".txt,.md,.log"
              onChange={(e) => {
                const f = e.target.files?.[0],
                  form = e.currentTarget.form;
                if (f && form)
                  void run(async () => {
                    if (f.size > 240000)
                      throw Error("Choose a document up to 60,000 characters");
                    const text = await f.text();
                    if (text.length > 60000)
                      throw Error("Document exceeds 60,000 characters");
                    (
                      form.elements.namedItem("text") as HTMLTextAreaElement
                    ).value = text;
                    (
                      form.elements.namedItem("title") as HTMLInputElement
                    ).value = f.name;
                  });
              }}
            />
          </label>
          <button disabled={busy}>Index document</button>
        </form>
      </section>
    </div>
  );
}
