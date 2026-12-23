package ch.duartesantos.opengym;

/**
 * The sound of the workout-day reminder. On Android 8 and up the sound belongs to the
 * notification channel, and a channel cannot change it once made, so each choice gets
 * its own channel: "reminder-workout-1a2b3c4d". Picking another sound makes a new
 * channel and deletes the old one (ReminderSoundPlugin).
 *
 * Plain Java, no Android classes, so it has a unit test (ReminderSoundsTest).
 */
final class ReminderSounds {
    static final String PREFIX = "reminder-";
    /** lib/reminder-sounds.js REMINDER_KINDS. This fork only has the workout day. */
    static final String[] KINDS = {"workout"};

    private ReminderSounds() {}

    static boolean knownKind(String kind) {
        for (String k : KINDS) if (k.equals(kind)) return true;
        return false;
    }

    /** The channel for `kind` ringing `tone`. The same choice always gives the same id. */
    static String channelId(String kind, String tone, String uri) {
        String key = (tone == null ? "" : tone) + "|" + ("sys".equals(tone) && uri != null ? uri : "");
        return PREFIX + kind + "-" + String.format("%08x", fnv1a(key));
    }

    /** Whether `id` is one of this kind's channels (any choice). */
    static boolean ofKind(String id, String kind) {
        return id != null && id.startsWith(PREFIX + kind + "-");
    }

    /** The file a sound of one's own was written to. Phone sounds and silence have none. */
    static String fileName(String tone) {
        if (tone == null || !tone.startsWith("u:") || tone.length() != 2 + 64) return null;
        String hash = tone.substring(2);
        for (int i = 0; i < hash.length(); i++) {
            char c = hash.charAt(i);
            if (c < '0' || (c > '9' && c < 'a') || c > 'f') return null;
        }
        return "u-" + hash + ".wav";
    }

    /** 32-bit FNV-1a: short, stable, good enough to tell a few choices apart. */
    static int fnv1a(String s) {
        int h = 0x811c9dc5;
        for (int i = 0; i < s.length(); i++) {
            h ^= s.charAt(i);
            h *= 0x01000193;
        }
        return h;
    }
}
