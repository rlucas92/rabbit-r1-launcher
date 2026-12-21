package dev.andrea.r1launcher

import android.os.Handler
import android.os.Looper
import android.view.KeyEvent

/**
 * Side button gestures. Presses that each end within DOUBLE_MS of the one before count together:
 *   press        -> "press" (the page's action), sent DOUBLE_MS after release
 *   double press -> [back] (as Android's back), and no "press"
 *   triple press -> sleep (screen off), and neither
 *   hold 1 s     -> "longpress" (the launcher shows its power menu)
 *   hold 8 s     -> Android's own power menu (safety fallback)
 * An "up" without its "down" is ignored: that is the press that woke the screen.
 *
 * Where [hold] says so (the home deck, push-to-talk in Penguin Frog), a hold belongs to the page: it
 * gets "down" and "up" and neither power menu opens. A release before HOLD_MS there still counts as a press;
 * a longer one was the page's hold (talking to Penguin Frog) and counts as none, so a tap after it is not a double press.
 *
 * Where [instant] says so (the Camera), the first press is sent at once instead of after DOUBLE_MS, so
 * the shutter does not lag; a second press then sends "cancel" (the Camera throws that photo away)
 * before the double press goes back.
 */
class SideButton(
    private val onEvent: (String) -> Unit,
    private val sleep: () -> Unit,
    private val back: () -> Unit,
    private val powerMenu: () -> Unit,
    private val instant: () -> Boolean = { false },
    private val hold: () -> Boolean = { false },
) {
    companion object {
        const val DOUBLE_MS = 300L
        const val LONG_MS = 1000L
        /** How long a page's hold is: HOLD_MS in assets/home/index.html and TAP_MS in apps/pfrog. */
        const val HOLD_MS = 350L
        const val POWER_MENU_MS = 8000L
    }
    private val h = Handler(Looper.getMainLooper())
    private var down = false
    private var longFired = false
    private var held = false
    private var downAt = 0L
    private val long = Runnable { longFired = true; onEvent("longpress") }
    private val veryLong = Runnable { powerMenu() }
    private var presses = 0
    private var firstInstant = false
    private val settle = Runnable {
        if (presses == 1 && !firstInstant) onEvent("press") else if (presses == 2) back()
        presses = 0
    }

    fun handle(e: KeyEvent) {
        when (e.action) {
            KeyEvent.ACTION_DOWN -> if (e.repeatCount == 0) {
                down = true; longFired = false
                held = hold(); downAt = e.eventTime
                onEvent("down")
                if (!held) {
                    h.postDelayed(long, LONG_MS)
                    h.postDelayed(veryLong, POWER_MENU_MS)
                }
            }
            KeyEvent.ACTION_UP -> {
                if (!down) return
                down = false
                h.removeCallbacks(long); h.removeCallbacks(veryLong)
                onEvent("up")
                if (longFired) return
                if (held && e.eventTime - downAt >= HOLD_MS) return     // the page used the hold
                h.removeCallbacks(settle)
                when (++presses) {
                    1 -> { firstInstant = instant(); if (firstInstant) onEvent("press") }
                    2 -> if (firstInstant) onEvent("cancel")
                    else -> { presses = 0; sleep(); return }
                }
                h.postDelayed(settle, DOUBLE_MS)
            }
        }
    }
}
