package dev.andrea.r1launcher

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.URI
import java.util.concurrent.TimeUnit

/**
 * Home Assistant Assist for the "Penguin Frog" mini-app: hold the side button, speak, release.
 * One voice command is one run of Home Assistant's preferred Assist pipeline (speech-to-text,
 * intent, text-to-speech) over its WebSocket API:
 * https://developers.home-assistant.io/docs/voice/pipelines/
 *
 * The address and the long-lived access token live only on the R1, encrypted with the Android
 * Keystore; the page never sees the token and it is never logged. ha-setup.sh puts them here.
 *
 * Home Assistant does not see the R1 as a satellite device: it cannot announce on it, and the
 * command carries no room.
 */
object Assist {
    private const val TAG = "R1Assist"
    private const val RATE = 16000                  // what the pipeline expects: 16 kHz, 16 bit, mono
    private const val RUN_TIMEOUT_MS = 45_000L      // a run that gets no answer is given up
    private const val CONVERSATION_MS = 5 * 60_000L // Home Assistant keeps a conversation open this long
    /** written by ha-setup.sh through run-as, read once and deleted */
    private const val SETUP_FILE = "ha-setup.json"

    private val client by lazy { OkHttpClient.Builder().connectTimeout(6, TimeUnit.SECONDS).build() }
    private val main = Handler(Looper.getMainLooper())

    // opening the encrypted store costs ~300 ms (key from the keystore): open it once
    @Volatile private var store: SharedPreferences? = null
    private fun prefs(ctx: Context): SharedPreferences = store ?: synchronized(this) { store ?: open(ctx.applicationContext).also { store = it } }
    private fun open(ctx: Context): SharedPreferences {
        val key = MasterKey.Builder(ctx).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        return EncryptedSharedPreferences.create(
            ctx, "assist_secure", key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    }
    private fun get(ctx: Context, k: String) = runCatching { prefs(ctx).getString(k, "") ?: "" }.getOrDefault("")

    /** "homeassistant.local:8123/" -> "http://homeassistant.local:8123" */
    fun cleanUrl(raw: String): String {
        val u = raw.trim().trimEnd('/')
        return if (u.isEmpty() || u.startsWith("http://") || u.startsWith("https://")) u else "http://$u"
    }

    fun save(ctx: Context, url: String, token: String) {
        prefs(ctx).edit().putString("url", cleanUrl(url)).putString("token", token.trim()).apply()
    }

    fun forget(ctx: Context) { cancel(); prefs(ctx).edit().clear().apply() }

    private fun importSetup(ctx: Context) {
        val f = File(ctx.filesDir, SETUP_FILE)
        if (!f.isFile) return
        runCatching {
            val j = JSONObject(f.readText())
            if (j.optString("url").isNotBlank() && j.optString("token").isNotBlank()) save(ctx, j.getString("url"), j.getString("token"))
        }.onFailure { Log.w(TAG, "setup file not readable: ${it.javaClass.simpleName}") }
        f.delete()
    }

    /** { configured, host }: the host only, to recognise the hub; never the token. */
    fun status(ctx: Context): JSONObject {
        importSetup(ctx)
        val url = get(ctx, "url")
        return JSONObject().put("configured", url.isNotBlank() && get(ctx, "token").isNotBlank())
            .put("host", runCatching { URI(url).host }.getOrNull() ?: "")
    }

    /** The address and the token, for [HomeAssistant]; null when not set up. They stay native. */
    internal fun hub(ctx: Context): Pair<String, String>? {
        importSetup(ctx)
        val url = get(ctx, "url"); val token = get(ctx, "token")
        return if (url.isBlank() || token.isBlank()) null else url to token
    }

    @Volatile private var run: Run? = null
    private var conversation: String? = null
    private var conversationAt = 0L

    /**
     * Starts listening. [emit] gets { state, heard, reply, message } as the run moves on;
     * state is connecting, listening, thinking, speaking, idle or error.
     */
    fun start(ctx: Context, emit: (JSONObject) -> Unit) {
        run?.cancel()
        val app = ctx.applicationContext
        val url = get(app, "url"); val token = get(app, "token")
        val problem = when {
            url.isBlank() || token.isBlank() -> "Home Assistant is not set up"
            app.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED -> "The microphone is not allowed"
            else -> null
        }
        if (problem != null) { emit(JSONObject().put("state", "error").put("message", problem)); return }
        val talk = conversation.takeIf { System.currentTimeMillis() - conversationAt < CONVERSATION_MS }
        run = Run(url, token, talk, emit).also { it.begin() }
    }

    /** The button was released: no more speech, wait for the answer. */
    fun stop() { run?.release() }

    /** Drops the run in progress, whatever it is doing (also stops the spoken answer). */
    fun cancel() { run?.cancel(); run = null }

    private class Run(val url: String, val token: String, val talk: String?, val emit: (JSONObject) -> Unit) : WebSocketListener() {
        @Volatile private var over = false
        @Volatile private var released = false
        private var ws: WebSocket? = null
        private var player: MediaPlayer? = null
        private val lock = Any()
        private var handler = -1                         // stt_binary_handler_id, known at run-start
        private var micDone = false
        private val early = ByteArrayOutputStream()      // speech recorded before run-start
        private var heard = ""
        private var reply = ""
        private var speaking = false
        private val timeout = Runnable { fail("Home Assistant did not answer") }

        fun begin() {
            say("connecting")
            if (!startMic()) return
            say("listening")                             // he is: what is said while the connection opens is kept
            main.postDelayed(timeout, RUN_TIMEOUT_MS)
            val wsUrl = url.replaceFirst("http", "ws") + "/api/websocket"
            ws = runCatching { client.newWebSocket(Request.Builder().url(wsUrl).build(), this) }
                .getOrElse { fail("The Home Assistant address is not valid"); return }
        }

        fun release() {
            if (over || released) return
            released = true
            if (!speaking) say("thinking")
        }

        fun cancel() { if (!over) { end(); say("idle") } }

        private fun say(state: String, message: String? = null) {
            emit(JSONObject().put("state", state).put("heard", heard).put("reply", reply).apply { message?.let { put("message", it) } })
        }

        private fun fail(message: String) { if (!over) { end(); say("error", message) } }

        private fun end() {
            over = true; released = true
            main.removeCallbacks(timeout)
            runCatching { ws?.close(1000, null) }
            runCatching { player?.release() }; player = null
        }

        // ---- microphone -> pipeline ----

        /** Records from the moment the button goes down; what is said before run-start is kept and sent then. */
        private fun startMic(): Boolean {
            val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val rec = runCatching {
                @Suppress("MissingPermission")
                AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, maxOf(min, 8192)).also { it.startRecording() }
            }.getOrNull()
            if (rec == null || rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
                runCatching { rec?.release() }
                fail("The microphone is busy"); return false
            }
            Thread {
                val buf = ByteArray(1024)                // 32 ms
                while (!released) {
                    val n = rec.read(buf, 0, buf.size)
                    if (n <= 0) break
                    synchronized(lock) { if (handler < 0) early.write(buf, 0, n) else sendAudio(buf, n) }
                }
                runCatching { rec.stop() }; rec.release()
                synchronized(lock) { micDone = true; if (handler >= 0) sendAudio(buf, 0) }
            }.start()
            return true
        }

        /** One binary frame: the handler id, then the samples. A frame with no samples ends the speech. */
        private fun sendAudio(pcm: ByteArray, n: Int) {
            val frame = ByteArray(n + 1)
            frame[0] = handler.toByte()
            System.arraycopy(pcm, 0, frame, 1, n)
            ws?.send(frame.toByteString())
        }

        // ---- pipeline events ----

        override fun onMessage(webSocket: WebSocket, text: String) {
            if (over) return
            val m = runCatching { JSONObject(text) }.getOrNull() ?: return
            when (m.optString("type")) {
                "auth_required" -> webSocket.send(JSONObject().put("type", "auth").put("access_token", token).toString())
                "auth_invalid" -> fail("Home Assistant refused the token")
                "auth_ok" -> webSocket.send(JSONObject().put("id", 1).put("type", "assist_pipeline/run")
                    .put("start_stage", "stt").put("end_stage", "tts")
                    .put("input", JSONObject().put("sample_rate", RATE))
                    .apply { talk?.let { put("conversation_id", it) } }.toString())
                "result" -> if (!m.optBoolean("success", true))
                    fail(m.optJSONObject("error")?.optString("message").orEmpty().ifBlank { "Home Assistant refused the command" })
                "event" -> m.optJSONObject("event")?.let { onEvent(it.optString("type"), it.optJSONObject("data") ?: JSONObject()) }
            }
        }

        private fun onEvent(type: String, data: JSONObject) {
            when (type) {
                "run-start" -> {
                    val id = data.optJSONObject("runner_data")?.optInt("stt_binary_handler_id", -1) ?: -1
                    if (id < 0) { fail("Home Assistant did not open the microphone stream"); return }
                    synchronized(lock) {
                        handler = id
                        if (early.size() > 0) { val b = early.toByteArray(); sendAudio(b, b.size); early.reset() }
                        if (micDone) sendAudio(ByteArray(0), 0)
                    }
                    if (!released) say("listening")
                }
                "stt-end" -> {
                    heard = data.optJSONObject("stt_output")?.optString("text").orEmpty()
                    released = true                       // Home Assistant has the sentence: stop recording
                    say("thinking")
                }
                "intent-end" -> {
                    val out = data.optJSONObject("intent_output")
                    reply = out?.optJSONObject("response")?.optJSONObject("speech")?.optJSONObject("plain")?.optString("speech").orEmpty()
                    conversation = out?.optString("conversation_id")?.takeIf { it.isNotBlank() && it != "null" }
                    conversationAt = System.currentTimeMillis()
                    say("thinking")
                }
                "tts-end" -> data.optJSONObject("tts_output")?.optString("url")?.takeIf { it.isNotBlank() }?.let { play(it) }
                "run-end" -> if (!speaking) { end(); say("idle") }
                "error" -> fail(when (data.optString("code")) {
                    "stt-no-text-recognized" -> "I didn't catch that"
                    else -> data.optString("message").ifBlank { "Home Assistant could not do that" }
                })
            }
        }

        private fun play(ttsUrl: String) {
            speaking = true
            main.removeCallbacks(timeout)
            val done = { if (!over) { end(); say("idle") } }
            main.post {
                if (over) return@post
                runCatching {
                    player = MediaPlayer().apply {
                        setDataSource(if (ttsUrl.startsWith("http")) ttsUrl else url + ttsUrl)
                        setOnPreparedListener { if (!over) { it.start(); say("speaking") } }
                        setOnCompletionListener { done() }
                        setOnErrorListener { _, what, _ -> Log.w(TAG, "spoken answer failed: $what"); done(); true }
                        prepareAsync()
                    }
                }.onFailure { done() }
            }
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            if (over) return
            Log.w(TAG, "connection failed: ${t.javaClass.simpleName}")      // the class only: never the address or the token
            fail("I can't reach Home Assistant")
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
            if (!speaking) fail("Home Assistant closed the connection")
        }
    }
}
