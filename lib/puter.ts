"use client"

export type PuterChatMessage = {
  role: "system" | "user" | "assistant" | "tool"
  content: string
}

// The old UI model ids are kept so existing selections keep working.
const PUTER_MODELS: Record<string, string> = {
  "deepseek-chat": "deepseek/deepseek-v4.1-flash",
  "deepseek-reasoner": "deepseek/deepseek-v4-pro",
  "gpt-4o": "openai/gpt-5.5",
  "gpt-4o-mini": "openai/gpt-5.4-nano",
  "claude-sonnet-4": "anthropic/claude-sonnet-4-6",
  "gemini-2.0-flash": "google/gemini-3.8-flash",
}

export function toPuterModel(model: string): string {
  return PUTER_MODELS[model] ?? "deepseek/deepseek-v4.1-flash"
}

// Loaded only in the browser so the SDK never runs during server rendering.
async function getPuter() {
  const { default: puter } = await import("@heyputer/puter.js")
  return puter
}

export type PuterClient = Awaited<ReturnType<typeof getPuter>>

export class PuterAuthError extends Error {
  constructor(message = "Sign in to Puter to use the AI chat.") {
    super(message)
    this.name = "PuterAuthError"
  }
}

/**
 * Puter's AI runs on the signed-in user's account. Fail clearly when the user
 * is not connected instead of letting the request fall back to a canned reply.
 * The sign-in popup itself must be opened from a click; see PuterSignInButton.
 */
export async function ensurePuterSignedIn(): Promise<PuterClient> {
  const puter = await getPuter()

  if (!puter.auth?.isSignedIn?.()) {
    throw new PuterAuthError("Connect Puter to use the AI chat, then send your message again.")
  }

  return puter
}

export async function ensurePuterLoaded(): Promise<PuterClient> {
  return getPuter()
}

export async function streamPuterReply(
  messages: PuterChatMessage[],
  onProgress: (accumulatedText: string) => void,
  model = "deepseek-chat",
  signal?: AbortSignal
): Promise<string> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError")

  const puter = await ensurePuterSignedIn()
  const response = await puter.ai.chat(messages, {
    model: toPuterModel(model),
    stream: true,
    signal,
  })

  let accumulated = ""
  for await (const part of response) {
    if (signal?.aborted) break

    if (part.type === "error") {
      throw new Error(part.message || "Puter AI stream error")
    }

    if (part.type === "text" && part.text) {
      accumulated += part.text
      onProgress(accumulated)
    }
  }

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError")

  if (!accumulated.trim()) {
    throw new Error("Puter returned no text. Please try again.")
  }

  return accumulated.trim()
}
