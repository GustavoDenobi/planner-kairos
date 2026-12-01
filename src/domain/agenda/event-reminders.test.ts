import { describe, expect, it } from "vitest";
import {
  DEFAULT_REMINDER_PREFERENCES,
  formatReminderLeadTime,
  planEventReminders,
  reminderNotificationId,
  type PlanEventRemindersInput,
  type ReminderEvent,
  type ReminderPreferences,
} from "./event-reminders";

const NOW = new Date("2026-11-24T12:00:00.000Z");
const TZ = "America/Sao_Paulo"; // UTC-3

function makeEvent(overrides: Partial<ReminderEvent> = {}): ReminderEvent {
  return {
    id: "e1",
    typeName: "Ensaio",
    typeKind: "rehearsal",
    title: null,
    startsAt: "2026-11-25T22:00:00.000Z",
    location: "Templo central",
    groups: [{ id: "g1", name: "Coral", kind: "choir" }],
    musicians: [],
    cancelledAt: null,
    allParticipantsAbsent: false,
    ...overrides,
  };
}

function plan(overrides: Partial<PlanEventRemindersInput> = {}) {
  const prefs: ReminderPreferences = {
    ...DEFAULT_REMINDER_PREFERENCES,
    leadTimesMinutes: [60],
  };
  return planEventReminders({
    events: [makeEvent()],
    prefs,
    organizationId: "org1",
    userId: "u1",
    audience: { myMusicianId: "m1", memberGroupIds: ["g1"] },
    now: NOW,
    timeZone: TZ,
    ...overrides,
  });
}

describe("planEventReminders", () => {
  it("plans a reminder with Portuguese title and body", () => {
    expect(plan()).toEqual([
      {
        id: reminderNotificationId("e1", 60),
        eventId: "e1",
        organizationId: "org1",
        leadTimeMinutes: 60,
        fireAt: "2026-11-25T21:00:00.000Z",
        eventStartsAt: "2026-11-25T22:00:00.000Z",
        title: "Ensaio em 1 h",
        body: "Às 19:00 · Templo central",
        mode: "notification",
      },
    ]);
  });

  it("prefers the custom event title and omits empty location", () => {
    const [reminder] = plan({
      events: [makeEvent({ title: "Cantata", location: "  " })],
    });
    expect(reminder.title).toBe("Cantata em 1 h");
    expect(reminder.body).toBe("Às 19:00");
  });

  it("returns nothing when disabled", () => {
    expect(
      plan({ prefs: { ...DEFAULT_REMINDER_PREFERENCES, enabled: false } }),
    ).toEqual([]);
  });

  it("skips cancelled events", () => {
    expect(
      plan({
        events: [makeEvent({ cancelledAt: "2026-11-20T00:00:00.000Z" })],
      }),
    ).toEqual([]);
  });

  it("skips events whose kind is not selected", () => {
    const prefs: ReminderPreferences = {
      ...DEFAULT_REMINDER_PREFERENCES,
      eventKinds: ["service"],
    };
    const events = [
      makeEvent(),
      makeEvent({ id: "e2", typeKind: "service", typeName: "Culto" }),
    ];
    expect(plan({ prefs, events }).map((r) => r.eventId)).toEqual(["e2"]);
  });

  describe("audience", () => {
    it("skips events where the user is not in the audience", () => {
      const events = [
        makeEvent({ groups: [{ id: "g9", name: "Banda", kind: "ensemble" }] }),
        makeEvent({ id: "e2", groups: [], musicians: [] }),
      ];
      expect(plan({ events })).toEqual([]);
    });

    it("includes events addressed to the user musician (by id or userId)", () => {
      const events = [
        makeEvent({
          id: "byId",
          groups: [],
          musicians: [{ id: "m1", fullName: "Eu", userId: null }],
        }),
        makeEvent({
          id: "byUser",
          groups: [],
          musicians: [{ id: "mX", fullName: "Eu", userId: "u1" }],
        }),
        makeEvent({
          id: "other",
          groups: [],
          musicians: [{ id: "m2", fullName: "Outro", userId: "u2" }],
        }),
      ];
      expect(
        plan({ events })
          .map((r) => r.eventId)
          .sort(),
      ).toEqual(["byId", "byUser"]);
    });
  });

  describe("absences", () => {
    it("skips events where the user is marked absent", () => {
      const events = [makeEvent(), makeEvent({ id: "e2" })];
      expect(
        plan({ events, absentEventIds: ["e1"] }).map((r) => r.eventId),
      ).toEqual(["e2"]);
    });

    it("skips events where every participant is absent", () => {
      expect(
        plan({ events: [makeEvent({ allParticipantsAbsent: true })] }),
      ).toEqual([]);
    });
  });

  describe("time window", () => {
    it("drops reminders whose fireAt is already past", () => {
      // Começa em 30 min: lembrete de 60 min já passou, o de 15 min não.
      const events = [makeEvent({ startsAt: "2026-11-24T12:30:00.000Z" })];
      const prefs = {
        ...DEFAULT_REMINDER_PREFERENCES,
        leadTimesMinutes: [60, 15],
      };
      expect(plan({ events, prefs }).map((r) => r.leadTimeMinutes)).toEqual([
        15,
      ]);
    });

    it("drops past events entirely", () => {
      expect(
        plan({ events: [makeEvent({ startsAt: "2026-11-23T22:00:00.000Z" })] }),
      ).toEqual([]);
    });

    it("drops reminders beyond the horizon", () => {
      const events = [
        makeEvent({ id: "near", startsAt: "2026-11-30T12:00:00.000Z" }),
        makeEvent({ id: "far", startsAt: "2026-12-06T12:00:00.000Z" }),
      ];
      expect(plan({ events, horizonDays: 7 }).map((r) => r.eventId)).toEqual([
        "near",
      ]);
      expect(plan({ events }).map((r) => r.eventId)).toEqual(["near", "far"]);
    });
  });

  it("plans one reminder per lead time, ignoring duplicates and invalid values", () => {
    const prefs = {
      ...DEFAULT_REMINDER_PREFERENCES,
      mode: "alarm" as const,
      leadTimesMinutes: [1440, 15, 60, 60, -5, 2.5],
    };
    const result = plan({ prefs });
    expect(result.map((r) => [r.leadTimeMinutes, r.title, r.mode])).toEqual([
      [1440, "Ensaio amanhã", "alarm"],
      [60, "Ensaio em 1 h", "alarm"],
      [15, "Ensaio em 15 min", "alarm"],
    ]);
  });

  it("sorts by fireAt across events and caps at maxReminders", () => {
    const events = Array.from({ length: 10 }, (_, index) =>
      makeEvent({
        id: `e${index}`,
        startsAt: new Date(
          Date.UTC(2026, 10, 25 + (9 - index), 22),
        ).toISOString(),
      }),
    );
    const result = plan({ events, maxReminders: 3 });
    expect(result.map((r) => r.eventId)).toEqual(["e9", "e8", "e7"]);
    expect(plan({ events }).length).toBe(10);
    const fireAts = plan({ events }).map((r) => r.fireAt);
    expect(fireAts).toEqual([...fireAts].sort());
  });
});

describe("reminderNotificationId", () => {
  it("is stable for the same event and lead time", () => {
    expect(reminderNotificationId("abc", 60)).toBe(
      reminderNotificationId("abc", 60),
    );
  });

  it("is a positive 31-bit integer", () => {
    for (const id of ["", "x", "6f1c2c6e-6b0f-4b1d-9a4e-2f3a1b0c9d8e"]) {
      const value = reminderNotificationId(id, 15);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThanOrEqual(0x7fffffff);
    }
  });

  it("does not collide across many events and lead times", () => {
    const ids = new Set<number>();
    let count = 0;
    for (let index = 0; index < 2000; index += 1) {
      const eventId = `00000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`;
      for (const lead of [15, 60, 1440]) {
        ids.add(reminderNotificationId(eventId, lead));
        count += 1;
      }
    }
    expect(ids.size).toBe(count);
  });
});

describe("formatReminderLeadTime", () => {
  it("formats minutes, hours and days", () => {
    expect(formatReminderLeadTime(0)).toBe("agora");
    expect(formatReminderLeadTime(15)).toBe("em 15 min");
    expect(formatReminderLeadTime(60)).toBe("em 1 h");
    expect(formatReminderLeadTime(90)).toBe("em 1 h 30 min");
    expect(formatReminderLeadTime(1440)).toBe("amanhã");
    expect(formatReminderLeadTime(2880)).toBe("em 2 dias");
  });
});
