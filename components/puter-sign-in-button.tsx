"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { ensurePuterLoaded, type PuterClient } from "@/lib/puter"
import { cn } from "@/lib/utils"

/**
 * Puter requires signIn() to be called from a real click, so the chat stream
 * cannot open the popup itself. Show this until the user is connected.
 */
export function PuterSignInButton({ className }: { className?: string }) {
  const puterRef = useRef<PuterClient | null>(null)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let mounted = true
    void ensurePuterLoaded()
      .then((puter) => {
        if (!mounted) return
        puterRef.current = puter
        setNeedsSignIn(!puter.auth?.isSignedIn?.())
      })
      .catch((err: unknown) => {
        if (!mounted) return
        setError(err instanceof Error ? err.message : "Puter could not be loaded")
        setNeedsSignIn(true)
      })
    return () => {
      mounted = false
    }
  }, [])

  if (!needsSignIn) return null

  const handleSignIn = () => {
    const puter = puterRef.current
    if (!puter) return
    // Called synchronously from the click so the sign-in popup is not blocked.
    void puter.auth
      .signIn()
      .then(() => {
        const connected = Boolean(puter.auth?.isSignedIn?.())
        setNeedsSignIn(!connected)
        setError(connected ? "" : "Sign-in was cancelled.")
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not connect to Puter")
      })
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {error && <span className="text-[11px] text-amber-400">{error}</span>}
      <Button type="button" size="sm" variant="outline" onClick={handleSignIn}>
        Connect Puter
      </Button>
    </div>
  )
}
