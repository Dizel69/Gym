package ch.duartesantos.opengym;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Spoken timer cues (lib/speech.js). Android's WebView has no speechSynthesis, so the page
 * hands each line here. A line asks other apps to turn down (AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
 * and gives the focus back once nothing is left to say: music ducks, it never pauses.
 *
 *   const Speech = registerPlugin('Speech');
 *   await Speech.speak({ text, lang, rate, pitch, voice, flush });
 *   await Speech.voices();   // { voices: [{ id, name, lang, online, quality }] }
 *   await Speech.hush();
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {
    private static final AudioAttributes ATTRS = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();

    private TextToSpeech tts;
    private boolean ready;
    private boolean failed;
    private final List<Line> waiting = new ArrayList<>();
    private final List<PluginCall> voiceWaits = new ArrayList<>();
    private AudioFocusRequest focus;
    private int open;
    private int seq;
    private final Handler main = new Handler(Looper.getMainLooper());

    private static final class Line {
        final String text, lang, voice;
        final float rate, pitch;
        final boolean flush;
        Line(String text, String lang, String voice, float rate, float pitch, boolean flush) {
            this.text = text;
            this.lang = lang == null ? "" : lang;
            this.voice = voice == null ? "" : voice;
            this.rate = rate > 0 ? rate : 1f;
            this.pitch = pitch > 0 ? pitch : 1f;
            this.flush = flush;
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("empty"); return; }
        Line line = new Line(text, call.getString("lang", ""), call.getString("voice", ""),
                call.getFloat("rate", 1f), call.getFloat("pitch", 1f), call.getBoolean("flush", false));
        main.post(() -> {
            if (!sayOrQueue(line)) call.reject("no voice");
            else call.resolve();
        });
    }

    @PluginMethod
    public void hush(PluginCall call) {
        main.post(() -> { hushNow(); call.resolve(); });
    }

    @PluginMethod
    public void voices(PluginCall call) {
        call.setKeepAlive(true);
        main.post(() -> {
            if (failed) { call.resolve(voiceList()); return; }
            start();
            if (ready) call.resolve(voiceList());
            else voiceWaits.add(call);
        });
    }

    private boolean sayOrQueue(Line line) {
        if (failed) return false;
        start();
        if (!ready) {
            if (line.flush) waiting.clear();
            waiting.add(line);
            return true;
        }
        say(line);
        return true;
    }

    private void start() {
        if (tts != null || failed) return;
        tts = new TextToSpeech(getContext().getApplicationContext(), status -> main.post(() -> started(status)));
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { main.post(() -> finished()); }
            @Override @SuppressWarnings("deprecation") public void onError(String id) { main.post(() -> finished()); }
            @Override public void onStop(String id, boolean interrupted) { main.post(() -> finished()); }
        });
    }

    private void started(int status) {
        if (status != TextToSpeech.SUCCESS) {
            failed = true;
            waiting.clear();
            flushVoiceWaits();
            return;
        }
        ready = true;
        try { tts.setAudioAttributes(ATTRS); } catch (Exception ignored) { /* the default stream then */ }
        List<Line> lines = new ArrayList<>(waiting);
        waiting.clear();
        for (Line l : lines) say(l);
        flushVoiceWaits();
    }

    private void flushVoiceWaits() {
        List<PluginCall> waits = new ArrayList<>(voiceWaits);
        voiceWaits.clear();
        JSObject list = voiceList();
        for (PluginCall c : waits) c.resolve(list);
    }

    private JSObject voiceList() {
        JSArray arr = new JSArray();
        try {
            Set<Voice> voices = tts == null || !ready ? null : tts.getVoices();
            if (voices != null) {
                for (Voice v : voices) {
                    if (v == null || v.getName() == null || v.getName().isEmpty()) continue;
                    JSObject o = new JSObject();
                    o.put("id", v.getName());
                    o.put("name", v.getName());
                    Locale loc = v.getLocale();
                    o.put("lang", loc == null ? "" : loc.toLanguageTag());
                    o.put("online", v.isNetworkConnectionRequired());
                    int q = v.getQuality();
                    if (q >= Voice.QUALITY_VERY_HIGH) o.put("quality", "premium");
                    else if (q >= Voice.QUALITY_HIGH) o.put("quality", "enhanced");
                    arr.put(o);
                }
            }
        } catch (Exception ignored) { /* an engine that cannot list its voices: the default stays */ }
        JSObject res = new JSObject();
        res.put("voices", arr);
        return res;
    }

    private void applyVoice(String name) {
        if (tts == null) return;
        try {
            if (name == null || name.isEmpty()) {
                Voice fallback = tts.getDefaultVoice();
                if (fallback != null) tts.setVoice(fallback);
                return;
            }
            Set<Voice> voices = tts.getVoices();
            if (voices == null) return;
            for (Voice v : voices) {
                if (v != null && name.equals(v.getName())) { tts.setVoice(v); return; }
            }
        } catch (Exception ignored) { /* the language default then */ }
    }

    private void say(Line line) {
        try {
            if (!line.lang.isEmpty()) {
                Locale loc = Locale.forLanguageTag(line.lang);
                int ok = tts.setLanguage(loc);
                if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED)
                    tts.setLanguage(new Locale(loc.getLanguage()));
            }
            applyVoice(line.voice);
            tts.setSpeechRate(line.rate);
            tts.setPitch(line.pitch);
            if (line.flush) { open = 0; }
            duck();
            String id = "cue" + (++seq);
            open++;
            if (tts.speak(line.text, line.flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, id) == TextToSpeech.ERROR) {
                finished();
                return;
            }
            int cap = 400 + line.text.length() * 70;
            main.postDelayed(this::releaseIfIdle, cap);
        } catch (Exception e) {
            open = 0;
            unduck();
        }
    }

    private void finished() {
        if (open > 0) open--;
        if (open == 0) unduck();
    }

    private void releaseIfIdle() {
        if (open > 0) return;
        unduck();
    }

    private void hushNow() {
        waiting.clear();
        open = 0;
        if (tts != null && ready) {
            try { tts.stop(); } catch (Exception ignored) { /* nothing was being said */ }
        }
        unduck();
    }

    private void duck() {
        if (focus != null) return;
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(ATTRS).build();
        am.requestAudioFocus(focus);
    }

    private void unduck() {
        if (focus == null) return;
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am != null) am.abandonAudioFocusRequest(focus);
        focus = null;
    }
}
