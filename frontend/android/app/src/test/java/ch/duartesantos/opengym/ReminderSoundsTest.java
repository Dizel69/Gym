package ch.duartesantos.opengym;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ReminderSoundsTest {
    @Test
    public void oneChannelPerKindAndChoice() {
        String a = ReminderSounds.channelId("workout", "none", null);
        assertEquals(a, ReminderSounds.channelId("workout", "none", null));
        assertTrue(a.matches("reminder-workout-[0-9a-f]{8}"));
        assertNotEquals(a, ReminderSounds.channelId("workout", "u:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", null));
        assertNotEquals(
            ReminderSounds.channelId("workout", "sys", "content://media/1"),
            ReminderSounds.channelId("workout", "sys", "content://media/2"));
        assertEquals(a, ReminderSounds.channelId("workout", "none", "content://media/1"));
    }

    @Test
    public void channelsKnowTheirKind() {
        assertTrue(ReminderSounds.ofKind(ReminderSounds.channelId("workout", "none", null), "workout"));
        assertFalse(ReminderSounds.ofKind(ReminderSounds.channelId("workout", "none", null), "checkin"));
        assertFalse(ReminderSounds.ofKind("rest-over", "workout"));
        assertFalse(ReminderSounds.ofKind(null, "workout"));
        assertTrue(ReminderSounds.knownKind("workout"));
        assertFalse(ReminderSounds.knownKind("gym"));
    }

    @Test
    public void filesForOwnTonesOnly() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 32; i++) sb.append("ab");
        String hash = sb.toString();
        assertEquals("u-" + hash + ".wav", ReminderSounds.fileName("u:" + hash));
        assertNull(ReminderSounds.fileName("sys"));
        assertNull(ReminderSounds.fileName("none"));
        assertNull(ReminderSounds.fileName("u:short"));
        assertNull(ReminderSounds.fileName("../../etc"));
    }
}
