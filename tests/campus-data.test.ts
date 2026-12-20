import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import campusSeed from "../data/seed/campus-context.json";
import { openDatabase } from "../src/lib/db";
import { students } from "../src/lib/db/schema";
import { seed } from "../src/lib/db/seed";
import { askConcierge } from "../src/lib/agent/concierge";
import { resolveContext } from "../src/lib/domain/context-resolver";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";
import { ingestTimetable } from "../src/lib/domain/timetable";
import { MEALS, messRadar, todaysMesses, type MessMenuSeed } from "../src/lib/domain/mess-menu";

const menu = campusSeed.mess_menu_json as MessMenuSeed;
const AFTERNOON = new Date("2027-02-10T15:00:00+05:30");
const withDb = (work: (db: ReturnType<typeof openDatabase>["db"]) => void) => {
  const opened = openDatabase(":memory:");
  try {
    work(opened.db);
  } finally {
    opened.sqlite.close();
  }
};

describe("simulated timetable upload", () => {
  it("reports exactly what the sample holds", () => withDb((db) => {
    const result = ingestTimetable(db, "stu_arjun", AFTERNOON);
    expect(result).toMatchObject({ simulated: true, messName: "Himalaya Mess", messDays: 7, message: "Ingested 3 quiz dates, 1 exam date and this week's mess menu." });
    expect(result.dates.map((d) => d.name)).toEqual(campusSeed.sample_timetable.events.map((e) => e.name));
    expect(result.dates[0]!.startsAt).toBe("2027-02-10T13:30:00.000Z");
  }));
  it("keeps the dates when the app restarts", () => withDb((db) => {
    ingestTimetable(db, "stu_arjun", AFTERNOON);
    seed(db, AFTERNOON);
    expect(db.select().from(students).where(eq(students.id, "stu_arjun")).get()!.ingestedCalendar?.events).toHaveLength(4);
    expect(db.select().from(students).where(eq(students.id, "stu_rahul")).get()!.ingestedCalendar).toBeNull();
  }));
});

describe("Quiz Night follows the student's calendar", () => {
  const replay = (db: ReturnType<typeof openDatabase>["db"]) => {
    const bus = new EventBus();
    return new McpManager({ db, bus, tokens: new TokenStore(db, bus), replayOnly: true });
  };
  const ask = (db: ReturnType<typeof openDatabase>["db"]) => askConcierge({ db, mcp: replay(db), ranker: null }, { studentId: "stu_arjun", message: "what should I get?", scenarioOverride: "QUIZ_NIGHT" });

  it("shows the same quiz before and after the upload", () => withDb((db) => {
    const before = resolveContext(db, "stu_arjun", "QUIZ_NIGHT", AFTERNOON).event;
    ingestTimetable(db, "stu_arjun", AFTERNOON);
    expect(before).toMatchObject({ name: "CS6015 Quiz 2", startsAt: "2027-02-10T13:30:00.000Z" });
    expect(resolveContext(db, "stu_arjun", "QUIZ_NIGHT", AFTERNOON).event).toEqual(before);
    expect(resolveContext(db, "stu_arjun", "POST_LAB_LUNCH", AFTERNOON).event).toBeNull();
  }));
  it("uses the uploaded dates, not the campus ones", () => withDb((db) => {
    const exam = { name: "PH1010 End-sem", type: "EXAM", tag: "exam_fuel", starts_at: { day_offset: 1, time_ist: "09:00" } };
    db.update(students).set({ ingestedCalendar: { fileName: "x.ics", ingestedAt: "", events: [exam] } }).where(eq(students.id, "stu_arjun")).run();
    expect(resolveContext(db, "stu_arjun", "QUIZ_NIGHT", AFTERNOON).event).toMatchObject({ name: "PH1010 End-sem", date: "2027-02-11" });
    expect(resolveContext(db, "stu_rahul", "QUIZ_NIGHT", AFTERNOON).event).toMatchObject({ name: "CS6015 Quiz 2" });
  }));
  it("puts snacks and energy drinks first only while a quiz or exam is coming up", async () => {
    const opened = openDatabase(":memory:");
    try {
      const { db } = opened;
      const first = await ask(db);
      ingestTimetable(db, "stu_arjun");
      const uploaded = await ask(db);
      expect(uploaded).toEqual(first); // Quiz Night answers exactly as before.
      expect(first.suggestions.map((s) => s.vertical)).toEqual(["INSTAMART"]);
      db.update(students).set({ ingestedCalendar: { fileName: "x.ics", ingestedAt: "", events: [] } }).where(eq(students.id, "stu_arjun")).run();
      expect((await ask(db)).suggestions.map((s) => s.vertical)).toEqual(["FOOD"]);
    } finally {
      opened.sqlite.close();
    }
  });
});

describe("mess menu and Mess Radar", () => {
  it("has every meal in every mess, and a whole week for the student's own", () => {
    for (const mess of menu.messes) for (const day of mess.days) for (const meal of MEALS) expect(day[meal].length, `${mess.name} ${meal}`).toBeGreaterThan(0);
    expect(menu.messes.find((m) => m.id === "himalaya")!.days).toHaveLength(7);
  });
  it("calls Himalaya weak because of today's dishes", () => {
    expect(messRadar(menu, "Himalaya")).toMatchObject({ messName: "Himalaya Mess", weak: true, mainDish: null });
    expect(messRadar(menu, "Sarayu")).toMatchObject({ messName: "Sarayu Mess", weak: false, mainDish: "Kadai paneer" });
  });
  it("changes its mind when the menu changes", () => {
    const better = structuredClone(menu);
    better.messes[0]!.days[0]!.lunch.push("Rajma");
    expect(messRadar(better, "Himalaya")).toMatchObject({ weak: false, mainDish: "Rajma" });
  });
  it("lists the student's own mess first", () => {
    expect(todaysMesses(menu, "Sarayu").map((m) => m.isYours)).toEqual([true, false, false]);
  });
});
