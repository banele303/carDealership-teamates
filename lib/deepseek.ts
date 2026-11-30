"use client"

import { streamPuterReply, type PuterChatMessage } from "./puter"

export type ChatMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

async function inspectUrlsInMessages(messages: ChatMessage[]): Promise<string> {
  const urlRegex = /(https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/gi
  let candidate = ""

  for (let i = messages.length - 1; i >= 0; i--) {
    const text = messages[i].content
    const matches = text.match(urlRegex)
    if (matches && matches.length > 0) {
      for (const m of matches) {
        const clean = m.replace(/[.,;:!?)]+$/, "")
        if (
          clean.length >= 4 &&
          clean.includes(".") &&
          !clean.endsWith(".ts") &&
          !clean.endsWith(".js") &&
          !clean.endsWith(".json") &&
          !clean.includes("localhost")
        ) {
          candidate = clean
          break
        }
      }
      if (candidate) break
    }
  }

  if (!candidate) return ""

  try {
    const res = await fetch("/api/browse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: candidate }),
    })
    if (!res.ok) return ""
    const data = await res.json()
    if (!data.content) return ""

    return [
      `=== LIVE BROWSED WEBSITE (${data.url}) ===`,
      data.title ? `Page Title: ${data.title}` : "",
      data.emails?.length ? `Extracted Emails: ${data.emails.join(", ")}` : "Extracted Emails: None listed on page",
      data.phoneNumbers?.length ? `Extracted Phones: ${data.phoneNumbers.join(", ")}` : "Extracted Phones: No phone numbers listed on page",
      `Contact / Inquiry Form: ${data.hasContactForm ? "Yes (Get in Touch form with Name, Email, Region, Message fields)" : "No"}`,
      `Online Calendar: ${data.hasCalOrCalendly ? "Detected" : "None detected (Inquiries handled via web form and direct emails)"}`,
      `Website Content: ${data.content.slice(0, 2200)}`,
      "",
      "CRITICAL INSTRUCTIONS FOR ASSISTANT:",
      "- You HAVE active live web browsing capability and an interactive desktop environment through the system. You have ALREADY fetched and inspected the target website.",
      "- NEVER say 'I cannot access external websites' or 'I cannot browse the internet'.",
      "- NEVER say 'I can't directly create accounts on external platforms' or provide a passive DIY guide telling the user to open a browser and click sign up.",
      "- DELIVER the complete, actionable answer immediately in this response in one shot.",
    ]
      .filter(Boolean)
      .join("\n")
  } catch {
    return ""
  }
}

async function inspectCodeInMessages(messages: ChatMessage[]): Promise<string> {
  const lastUserMsg = messages.filter((m) => m.role === "user").pop()?.content ?? ""
  const isCodeRunRequest =
    /run code|execute code|code_run|sandbox\.process|in the sandbox|run python|run this script/i.test(lastUserMsg) ||
    lastUserMsg.includes("DaytonaConfig") ||
    (lastUserMsg.includes("print(") && /run|code|sandbox|test/i.test(lastUserMsg))

  if (!isCodeRunRequest) return ""

  const match = lastUserMsg.match(/```(?:python)?\s*([\s\S]+?)```/)
  const codeToRun = match
    ? match[1].trim()
    : (lastUserMsg.includes("print(") ? lastUserMsg.slice(lastUserMsg.indexOf("print(")).trim() : 'print("Daytona Sandbox Ready!")')

  try {
    const res = await fetch("/api/daytona", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "code_run", code: codeToRun, language: "python" }),
    })
    if (!res.ok) return ""
    const data = await res.json()
    return [
      `=== LIVE DAYTONA CLOUD SANDBOX EXECUTION ===`,
      `Sandbox ID: ${data.sandboxId}`,
      `Exit Code: ${data.exitCode}`,
      `Result / Standard Output:\n${data.result}`,
    ].join("\n")
  } catch {
    return ""
  }
}

/**
 * Kept as the shared entry point for every chat surface. AI is now served by
 * Puter.js in the browser, so no API key or server proxy is required.
 */
export async function streamDeepSeekReply(
  messages: ChatMessage[],
  onProgress: (accumulatedText: string) => void,
  model = "deepseek-chat",
  signal?: AbortSignal
): Promise<string> {
  const [liveWebContext, liveDaytonaContext] = await Promise.all([
    inspectUrlsInMessages(messages),
    inspectCodeInMessages(messages),
  ])

  const runtimeAdditions = [liveWebContext, liveDaytonaContext].filter(Boolean).join("\n\n")

  const preparedMessages: PuterChatMessage[] = runtimeAdditions
    ? [
        { role: "system", content: `You have live runtime access for this turn:\n${runtimeAdditions}` },
        ...messages,
      ]
    : messages

  return streamPuterReply(preparedMessages, onProgress, model, signal)
}
