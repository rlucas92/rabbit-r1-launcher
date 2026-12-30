package dev.andrea.r1launcher

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * The lights and switches of the house, by Home Assistant area, and its shortcuts (scenes, scripts and
 * buttons), for the House and Shortcuts pages.
 *
 * While one of those pages is in front, one WebSocket connection stays open
 * (https://developers.home-assistant.io/docs/api/websocket/). Home Assistant renders [AREAS] and
 * sends the result again each time one of them changes, so the page needs no polling.
 * The address and the token are the ones [Assist] keeps; neither is ever handed to a page or logged.
 *
 * Only what has the label expose_to_r1 is listed, so the owner chooses in Home Assistant what the R1
 * shows. A light or switch has it when it, or its device, has it, and is listed when its area has it
 * too. A shortcut needs the label on itself, with or without an area: a label on a device does not make
 * the device's buttons shortcuts. Hidden entities and a device's settings (entity category "config" or
 * "diagnostic", such as a voice satellite's mute switch or a device's "Restart" button) are left out,
 * label or not. A page can only turn on or off, run or press what the current connection's last list
 * held. Nothing else in Home Assistant can be reached from a page.
 *
 * A switch that is one named part of a device (a voice satellite's "Timer ringing", a picture frame's
 * "Pause slideshow") is marked of_device, and the page lists it under Devices and not in its room. The
 * entity registry tells them apart: such a switch has a device and an original_name, while a switch that
 * is the device itself (a smart plug) has no original_name. Each socket of a power strip has a name of
 * its own, so it counts as a part too. Lights are never marked.
 */
object HomeAssistant {
    private const val TAG = "R1House"
    private val client by lazy { OkHttpClient.Builder().connectTimeout(6, TimeUnit.SECONDS).pingInterval(20, TimeUnit.SECONDS).build() }
    /** What a page may ask of each domain. */
    private val ACTIONS = mapOf(
        "light" to setOf("turn_on", "turn_off"), "switch" to setOf("turn_on", "turn_off"),
        "scene" to setOf("turn_on"), "script" to setOf("turn_on"),
        "button" to setOf("press"), "input_button" to setOf("press"))
    private const val REGISTRY_ID = 1           // the entity registry, asked once: it says which entities are settings
    private const val LIST_ID = 2               // the render_template subscription

    /**
     * One small answer holds every room:
     * { areas: [{ id, name, entities: [{ id, name, state, brightness, dims, modes, kelvin, min_kelvin,
     *   max_kelvin, hue, members, icon, of_device }] }], no_area: [entity ids], shortcuts: [{ id, name, state, icon }] }
     * of_device is added in [Watch.onAreas], to a device's own switches only. modes are the light's supported colour modes; members are the lights a light group is made of.
     * icon is the one set in Home Assistant ("mdi:floor-lamp"), or null.
     * areas are the labelled areas, with their labelled lights and switches; no_area lists the labelled
     * lights and switches whose area is missing or has no label; shortcuts holds every scene, script,
     * button and input_button that has the label itself, by name.
     * The label is tested with label_entities and label_devices, not labels(device_id(x)): for an entity
     * with no device that is labels(none), which is every label.
     */
    private val AREAS = """
{%- set labelled = label_entities('expose_to_r1') -%}
{%- set devices = label_devices('expose_to_r1') -%}
{%- set rooms = label_areas('expose_to_r1') -%}
{%- set shown = namespace(ids=[]) -%}
{%- for s in (states.light | list + states.switch | list) if (s.entity_id in labelled or device_id(s.entity_id) in devices) and not is_hidden_entity(s.entity_id) -%}
  {%- set shown.ids = shown.ids + [s.entity_id] -%}
{%- endfor -%}
{%- set run = namespace(ids=[]) -%}
{%- for s in (states.scene | list + states.script | list + states.button | list + states.input_button | list) if s.entity_id in labelled and not is_hidden_entity(s.entity_id) -%}
  {%- set run.ids = run.ids + [s.entity_id] -%}
{%- endfor -%}
{%- set out = namespace(areas=[]) -%}
{%- for a in rooms -%}
  {%- set ids = area_entities(a) -%}
  {%- set room = namespace(entities=[]) -%}
  {%- for s in (states.light | list + states.switch | list) | sort(attribute='name') if s.entity_id in ids and s.entity_id in shown.ids -%}
    {%- set room.entities = room.entities + [{'id': s.entity_id, 'name': s.name, 'state': s.state,
        'brightness': s.attributes.get('brightness'),
        'dims': s.attributes.get('supported_color_modes', ['onoff']) != ['onoff'],
        'modes': s.attributes.get('supported_color_modes', []),
        'kelvin': s.attributes.get('color_temp_kelvin'),
        'min_kelvin': s.attributes.get('min_color_temp_kelvin'),
        'max_kelvin': s.attributes.get('max_color_temp_kelvin'),
        'hue': (s.attributes.get('hs_color') or [none])[0],
        'members': s.attributes.get('entity_id', []),
        'icon': s.attributes.get('icon')}] -%}
  {%- endfor -%}
  {%- if room.entities -%}
    {%- set out.areas = out.areas + [{'id': a, 'name': area_name(a), 'entities': room.entities}] -%}
  {%- endif -%}
{%- endfor -%}
{%- set loose = namespace(ids=[]) -%}
{%- for s in (states.light | list + states.switch | list) if s.entity_id in shown.ids and area_id(s.entity_id) not in rooms -%}
  {%- set loose.ids = loose.ids + [s.entity_id] -%}
{%- endfor -%}
{%- set free = namespace(shortcuts=[]) -%}
{%- for s in (states.scene | list + states.script | list + states.button | list + states.input_button | list) | sort(attribute='name') if s.entity_id in run.ids -%}
  {%- set free.shortcuts = free.shortcuts + [{'id': s.entity_id, 'name': s.name, 'state': s.state, 'icon': s.attributes.get('icon')}] -%}
{%- endfor -%}
{{ {'areas': out.areas | sort(attribute='name'), 'no_area': loose.ids, 'shortcuts': free.shortcuts} | to_json }}"""

    @Volatile private var watch: Watch? = null
    private const val LINGER_MS = 500L          // from one deck page's "stop watching" to the next page's "watch" is a few milliseconds
    private val timer = Handler(Looper.getMainLooper())
    private var closing: Runnable? = null

    /**
     * Starts the connection, or keeps the one that is still open. [emit] gets { areas: [...], noArea, shortcuts: [...] } now and
     * after every change (noArea: how many labelled lights and switches are in an area without the label,
     * or in none; shortcuts: every labelled scene, script and button), or { error } when the house cannot
     * be read; after an error the connection is closed.
     */
    @Synchronized fun watch(ctx: Context, emit: (JSONObject) -> Unit) {
        closing?.let { timer.removeCallbacks(it) }; closing = null
        // still connected, because another page stopped watching a moment ago: this page gets the list that
        // connection holds, at once, and a press on it need not wait for a new connection
        watch?.takeIf { it.alive }?.let { w -> w.emit = emit; w.last?.let(emit); return }
        watch?.end()
        val (url, token) = Assist.hub(ctx.applicationContext) ?: run { emit(error("Home Assistant is not set up")); return }
        val w = Watch(token, emit)
        watch = w
        w.ws = runCatching { client.newWebSocket(Request.Builder().url(url.replaceFirst("http", "ws") + "/api/websocket").build(), w) }
            .getOrElse { w.fail("The Home Assistant address is not valid"); return }
    }

    /** Closes the connection after [LINGER_MS], unless a page asks to watch before that: a flip between two pages of the deck keeps it. */
    @Synchronized fun unwatch() {
        val w = watch ?: return
        closing?.let { timer.removeCallbacks(it) }
        closing = Runnable { synchronized(this) { if (watch === w) { w.end(); watch = null } } }.also { timer.postDelayed(it, LINGER_MS) }
    }

    /**
     * [action] is turn_on or turn_off for a light or switch, turn_on for a scene or script, and press for
     * a button or input_button; only a light takes data. [asked] is JSON; for a light being turned on it may hold
     * brightness_pct (1 to 100), color_temp_kelvin (1000 to 12000) and hs_color ([hue 0 to 360,
     * saturation 0 to 100]). Anything else in it is dropped. [done] gets { ok } or { error }; it is refused
     * when the current connection has not listed [entity], or there is no connection or no list yet.
     */
    fun set(entity: String, action: String, asked: String, done: (JSONObject) -> Unit) {
        val domain = entity.substringBefore('.')
        val w = watch
        if (w == null || entity !in w.listed || action !in ACTIONS[domain].orEmpty()) { done(error("Not one of the house's lights, switches or shortcuts")); return }
        val data = JSONObject()
        if (domain == "light" && action == "turn_on") runCatching { JSONObject(asked) }.getOrNull()?.let { a ->
            a.optInt("brightness_pct").takeIf { it in 1..100 }?.let { data.put("brightness_pct", it) }
            a.optInt("color_temp_kelvin").takeIf { it in 1000..12000 }?.let { data.put("color_temp_kelvin", it) }
            a.optJSONArray("hs_color")?.takeIf { it.length() == 2 }?.let { hs ->
                val hue = hs.optDouble(0, -1.0); val saturation = hs.optDouble(1, -1.0)
                if (hue in 0.0..360.0 && saturation in 0.0..100.0) data.put("hs_color", JSONArray().put(hue).put(saturation))
            }
        }
        if (!w.call(domain, action, entity, data, done)) done(error("I can't reach Home Assistant"))
    }

    private fun error(message: String) = JSONObject().put("error", message)

    private class Watch(val token: String, @Volatile var emit: (JSONObject) -> Unit) : WebSocketListener() {
        @Volatile private var over = false
        val alive get() = !over
        @Volatile var last: JSONObject? = null           // the last list sent to the page, for a page that starts watching this connection
        @Volatile var ws: WebSocket? = null
        @Volatile var listed: Set<String> = emptySet()   // what this connection's last list held: the only things a page may set
        private val nextId = AtomicInteger(LIST_ID + 1)
        private val waiting = ConcurrentHashMap<Int, (JSONObject) -> Unit>()
        private val settings = HashSet<String>()         // entities with a category: a device's settings and readings
        private val ofDevice = HashSet<String>()         // switches that are one named part of a device, not the device itself

        fun end() { over = true; runCatching { ws?.close(1000, null) } }

        fun fail(message: String) { if (!over) { end(); emit(error(message)) } }

        fun call(domain: String, service: String, entity: String, data: JSONObject, done: (JSONObject) -> Unit): Boolean {
            val id = nextId.getAndIncrement()
            waiting[id] = done
            val sent = !over && ws?.send(JSONObject().put("id", id).put("type", "call_service").put("domain", domain).put("service", service)
                .put("service_data", data).put("target", JSONObject().put("entity_id", entity)).toString()) == true
            if (!sent) waiting.remove(id)
            return sent
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
            if (over) return
            val m = runCatching { JSONObject(text) }.getOrNull() ?: return
            when (m.optString("type")) {
                "auth_required" -> webSocket.send(JSONObject().put("type", "auth").put("access_token", token).toString())
                "auth_invalid" -> fail("Home Assistant refused the token")
                "auth_ok" -> webSocket.send(JSONObject().put("id", REGISTRY_ID).put("type", "config/entity_registry/list").toString())
                "event" -> if (m.optInt("id") == LIST_ID) onAreas(m.optJSONObject("event")?.opt("result"))
                "result" -> {
                    val refused = if (m.optBoolean("success", true)) null
                        else m.optJSONObject("error")?.optString("message").orEmpty().ifBlank { "Home Assistant refused that" }
                    when (m.optInt("id")) {
                        REGISTRY_ID -> {
                            if (refused != null) { fail(refused); return }
                            m.optJSONArray("result")?.let { es ->
                                for (i in 0 until es.length()) {
                                    val e = es.optJSONObject(i) ?: continue
                                    val id = e.optString("entity_id")
                                    if (!e.isNull("entity_category")) settings.add(id)
                                    else if (id.startsWith("switch.") && !e.isNull("device_id") && !e.isNull("original_name")) ofDevice.add(id)
                                }
                            }
                            webSocket.send(JSONObject().put("id", LIST_ID).put("type", "render_template").put("template", AREAS).toString())
                        }
                        LIST_ID -> if (refused != null) fail(refused)
                        else -> waiting.remove(m.optInt("id"))?.invoke(if (refused == null) JSONObject().put("ok", true) else error(refused))
                    }
                }
            }
        }

        /** Home Assistant hands the rendered text over as it is, or already read as an object. Settings are left out here, and a device's own switches are marked. */
        private fun onAreas(result: Any?) {
            val house = runCatching { result as? JSONObject ?: JSONObject(result.toString()) }.getOrNull()
                ?: run { fail("Home Assistant gave an answer I don't understand"); return }
            val ids = HashSet<String>()
            // the entities of es that are not settings, each one added to ids
            fun kept(es: JSONArray?) = JSONArray().also { out ->
                for (e in 0 until (es?.length() ?: 0)) es?.optJSONObject(e)?.let {
                    val id = it.optString("id")
                    if (id !in settings) { out.put(if (id in ofDevice) it.put("of_device", true) else it); ids.add(id) }
                }
            }
            val areas = JSONArray()
            val all = house.optJSONArray("areas") ?: JSONArray()
            for (a in 0 until all.length()) {
                val area = all.optJSONObject(a) ?: continue
                val es = kept(area.optJSONArray("entities"))
                if (es.length() > 0) areas.put(area.put("entities", es))
            }
            val shortcuts = kept(house.optJSONArray("shortcuts"))
            val loose = house.optJSONArray("no_area") ?: JSONArray()
            val noArea = (0 until loose.length()).count { loose.optString(it) !in settings }
            listed = ids
            emit(JSONObject().put("areas", areas).put("noArea", noArea).put("shortcuts", shortcuts).also { last = it })
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            if (over) return
            Log.w(TAG, "connection failed: ${t.javaClass.simpleName}")      // the class only: never the address or the token
            fail("I can't reach Home Assistant")
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = fail("Home Assistant closed the connection")
    }
}
