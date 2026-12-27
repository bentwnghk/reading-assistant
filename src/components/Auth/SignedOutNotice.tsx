"use client"

import { useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { SESSION_EXPIRED_REASON, takeIdleSignOut } from "@/utils/signed-out-notice"

/**
 * Tells the user, once, why they are back on the landing page:
 *
 * - signed out for inactivity — `useIdleTimer` leaves a sessionStorage
 *   marker (remembering the timeout) before it navigates, so the message can
 *   say after how many minutes;
 * - a session the server rejected (SESSION_MAX_AGE reached, or ended by a
 *   sign-in on another device) — the signed-in pages land on
 *   /?reason=expired, which the toast explains before the query string is
 *   dropped without reloading.
 *
 * Reads the query string through `useSearchParams` (not `window.location`
 * once on mount): a rejected session is a client-side redirect from a page
 * guard, so the landing page is reached without a fresh page load. Wrapped
 * in a Suspense boundary in the root layout, right after the Toaster —
 * sonner drops a toast fired before the Toaster has subscribed, and effects
 * run in tree order.
 */
export function SignedOutNotice() {
  const searchParams = useSearchParams()
  // useSuspense: false — the only Suspense boundary above this component is
  // the one the layout wraps it in; it must not throw on the prerendered
  // (search-params-less) pass.
  const { t } = useTranslation(undefined, { useSuspense: false })

  useEffect(() => {
    const idleSignOut = takeIdleSignOut()
    if (idleSignOut) {
      toast.info(t("idle.signedOut", { minutes: idleSignOut.minutes }))
      return
    }
    if (searchParams.get("reason") !== SESSION_EXPIRED_REASON) return
    toast.info(t("idle.sessionExpired"))
    // Said once: drop the reason from the address bar, without reloading.
    const url = new URL(window.location.href)
    url.searchParams.delete("reason")
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`
    )
  }, [searchParams, t])

  return null
}
