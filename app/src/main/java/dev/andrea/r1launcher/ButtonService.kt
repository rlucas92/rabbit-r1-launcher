package dev.andrea.r1launcher

import android.accessibilityservice.AccessibilityService
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * The R1 side button. Android keeps KEYCODE_POWER for itself (it never reaches apps or
 * accessibility services), so button-remap.sh maps the button to F12 with the WAKE flag:
 * it still wakes the screen, and while the screen is on it arrives here as F12.
 * In the launcher the events go to MainActivity (press = Penguin Frog / the app's action, hold = our power menu);
 * in any other app a press opens Penguin Frog, a double press is Android's back, a triple press sleeps
 * and a hold opens Android's power menu.
 *
 * Power off / restart: apps cannot do it (REBOOT/SHUTDOWN are system-only permissions), so
 * powerAction() opens Android's own power menu and taps "Power off" / "Restart" in it.
 */
class ButtonService : AccessibilityService() {

    private val outside = SideButton(onEvent = { when (it) {
        "longpress" -> powerMenu()
        "press" -> openAssist()        // single press: back to the launcher, in Penguin Frog
    } }, sleep = { sleepNow() }, back = { performGlobalAction(GLOBAL_ACTION_BACK) }, powerMenu = { powerMenu() })

    private fun openAssist() = runCatching {
        startActivity(android.content.Intent(this, MainActivity::class.java)
            .setData(android.net.Uri.parse(MainActivity.ASSIST_URL))
            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    override fun onServiceConnected() {
        KeyBus.serviceActive = true
        KeyBus.service = this
        registerReceiver(screenReceiver, android.content.IntentFilter().apply {
            addAction(android.content.Intent.ACTION_SCREEN_OFF); addAction(android.content.Intent.ACTION_SCREEN_ON)
            addAction(ACTION_WAKE) }, RECEIVER_NOT_EXPORTED)
    }

    override fun onDestroy() {
        KeyBus.serviceActive = false
        KeyBus.service = null
        runCatching { unregisterReceiver(screenReceiver) }
        disarmShake()
        super.onDestroy()
    }

    // ---- shake to wake ----
    //
    // Android's own wake gesture does not work on CipherOS 7.0 (the sensor service refuses it), so this
    // service listens itself; it is the one part of the launcher that is alive while the screen is off.
    // The accelerometer is not a wake-up sensor: it only reports while the processor is awake. So a wake
    // lock keeps the processor awake for SHAKE_WINDOW_MS after the screen goes off. After that the R1
    // sleeps deeply and only the side button wakes it.

    private val power by lazy { getSystemService(POWER_SERVICE) as android.os.PowerManager }
    private val sensors by lazy { getSystemService(SENSOR_SERVICE) as android.hardware.SensorManager }
    private val awake by lazy { power.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "r1launcher:shake") }
    private var screenOffAt = 0L
    private val jolts = ArrayDeque<Long>()
    private var jolting = false

    private val screenReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(c: android.content.Context, i: android.content.Intent) {
            when (i.action) {
                android.content.Intent.ACTION_SCREEN_OFF -> armShake()
                android.content.Intent.ACTION_SCREEN_ON -> disarmShake()
                ACTION_WAKE -> wakeScreen()          // to try the wake alone: adb shell am broadcast -a <ACTION_WAKE>
            }
        }
    }

    private val shake = object : android.hardware.SensorEventListener {
        override fun onAccuracyChanged(sensor: android.hardware.Sensor?, accuracy: Int) {}
        override fun onSensorChanged(e: android.hardware.SensorEvent) {
            val now = android.os.SystemClock.elapsedRealtime()
            if (now - screenOffAt < SHAKE_SETTLE_MS) return
            val (x, y, z) = e.values
            val force = kotlin.math.abs(kotlin.math.sqrt(x * x + y * y + z * z) - android.hardware.SensorManager.GRAVITY_EARTH)
            val hard = force > SHAKE_FORCE
            if (hard && !jolting) {                 // count each jolt once, when it starts
                jolts.addLast(now)
                while (jolts.isNotEmpty() && now - jolts.first() > SHAKE_SPAN_MS) jolts.removeFirst()
                if (jolts.size >= SHAKE_JOLTS) wakeScreen()
            }
            jolting = hard
        }
    }

    private val shakeWindowOver = Runnable { disarmShake() }

    private fun armShake() {
        val accel = sensors.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER) ?: return
        screenOffAt = android.os.SystemClock.elapsedRealtime()
        jolts.clear(); jolting = false
        awake.acquire(SHAKE_WINDOW_MS)
        sensors.registerListener(shake, accel, android.hardware.SensorManager.SENSOR_DELAY_UI)
        h.removeCallbacks(shakeWindowOver); h.postDelayed(shakeWindowOver, SHAKE_WINDOW_MS)
    }

    private fun disarmShake() {
        h.removeCallbacks(shakeWindowOver)
        sensors.unregisterListener(shake)
        if (awake.isHeld) awake.release()
    }

    /** Turns the screen on, as the side button would. */
    @Suppress("DEPRECATION")
    private fun wakeScreen() {
        power.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK or android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP,
            "r1launcher:shake-wake").acquire(1000)
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        if (wheelDir(event) != null) return false      // the wheel goes to the app in front, never to the side button
        val listener = KeyBus.listener
        if (KeyBus.launcherInForeground && listener != null) {
            return when (event.keyCode) {
                KeyEvent.KEYCODE_F12, KeyEvent.KEYCODE_POWER, KeyEvent.KEYCODE_VOLUME_DOWN -> listener(event)
                else -> false
            }
        }
        if (event.keyCode == KeyEvent.KEYCODE_F12) { outside.handle(event); return true }
        return false
    }

    fun sleepNow() = performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN)
    fun powerMenu() = performGlobalAction(GLOBAL_ACTION_POWER_DIALOG)

    private val h = android.os.Handler(android.os.Looper.getMainLooper())
    private var pending: List<String>? = null
    private var tries = 0
    /** kind = "shutdown" or "reboot". If the button cannot be found the Android menu just stays open. */
    fun powerAction(kind: String) {
        pending = if (kind == "reboot") listOf("restart", "riavvia", "reboot", "riavvia il dispositivo")
                  else listOf("power off", "spegni", "shut down", "arresta")
        tries = 0
        powerMenu()
        h.removeCallbacks(clicker); h.postDelayed(clicker, 350)
    }
    private val clicker = object : Runnable {
        override fun run() {
            val want = pending ?: return
            val roots = (runCatching { windows.mapNotNull { it.root } }.getOrDefault(emptyList()) + listOfNotNull(rootInActiveWindow))
                .filter { it.packageName == "com.android.systemui" }
            for (r in roots) {
                val n = find(r, want) ?: continue
                var c: AccessibilityNodeInfo? = n
                while (c != null && !c.isClickable) c = c.parent
                if (c?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) { pending = null; return }
            }
            if (++tries < 15) h.postDelayed(this, 200) else pending = null
        }
    }
    private fun find(n: AccessibilityNodeInfo, want: List<String>): AccessibilityNodeInfo? {
        val t = n.text?.toString()?.trim()?.lowercase()
        if (t != null && t in want) return n
        for (i in 0 until n.childCount) n.getChild(i)?.let { c -> find(c, want)?.let { return it } }
        return null
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}
}

/**
 * The scroll wheel (a hall sensor) as "up" / "down", or null for any other key.
 * The LineageOS GSI sends it as DPAD_UP/DOWN. CipherOS ships a key layout for the wheel's input
 * device that sends VOLUME_UP/DOWN instead, and a layout in /data cannot replace one in /product.
 */
fun wheelDir(e: KeyEvent): String? {
    val wheel = e.device?.name == "och1970_holl_key"
    return when (e.keyCode) {
        KeyEvent.KEYCODE_DPAD_UP -> "up"
        KeyEvent.KEYCODE_DPAD_DOWN -> "down"
        KeyEvent.KEYCODE_VOLUME_UP -> if (wheel) "up" else null
        KeyEvent.KEYCODE_VOLUME_DOWN -> if (wheel) "down" else null
        else -> null
    }
}

// Shake to wake: tune these on the real device.
/** How long after the screen goes off a shake still wakes it. Longer drains the battery faster: the processor stays awake. */
const val SHAKE_WINDOW_MS = 10 * 60_000L
/** How far from still (m/s² away from gravity) counts as a jolt. Lower is more sensitive. */
const val SHAKE_FORCE = 4.5f
/** This many jolts within SHAKE_SPAN_MS is a shake. */
const val SHAKE_JOLTS = 3
const val SHAKE_SPAN_MS = 1000L
/** Ignored after the screen goes off: the movement of putting the R1 down. */
const val SHAKE_SETTLE_MS = 1500L
const val ACTION_WAKE = "dev.andrea.r1launcher.WAKE"

object KeyBus {
    @Volatile var listener: ((KeyEvent) -> Boolean)? = null
    @Volatile var launcherInForeground = false
    @Volatile var serviceActive = false
    @Volatile var service: ButtonService? = null
}
