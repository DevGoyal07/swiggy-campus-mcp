# Demo runbook

Written from a real run of `npm run demo` at 1920×1080 on 19 December 2026. That run had no errors and made no requests outside this computer. The demo is final on this recorded data. The optional live clip in part 2 is **on hold** and was not rehearsed.

## Know these first

1. **Say what ₹38.93 is, every time.** It is never a delivery fee. The screen explains it too.
2. **The demo shows replayed calls at 0 to 1 ms.** That is playback speed, not Swiggy's speed, so don't quote latency.
3. **`npm run demo` always serves the current app.** If anything changed, it rebuilds first, which takes up to a minute. Start it once before you film. `npm run dev` uses its own folder.

The three figures, for a pool of four:

| Figure | What it is |
| :--- | :--- |
| **₹38.93** | Real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery |
| **₹9.74** | That ₹38.93 split four ways |
| **₹4.74** | The modeled subsidy each: ₹9.74 less the ₹5 campus price |

## 1. Feature inventory

In `npm run demo`, **nothing is LIVE**. It needs no login, no internet and no Gemini key, and it cannot place an order.

- **REPLAYED:** a real Swiggy response, recorded on 18 December 2026.
- **SIMULATED:** made by the prototype.
- **CAMPUS DATA:** sample campus data written for this prototype. The mess menu and calendar are ours, **not Swiggy's**.

### Home screen (`/home`)

| Feature | Status |
| :--- | :--- |
| Food Delivery, Instamart and Dineout tiles. They open the workspace as Post-lab lunch, Quiz night and Dineout plan | Navigation only; no Swiggy call |
| Seven cravings: Biryani, Shawarma, Dosa, Cold coffee, Energy drinks, Maggi, Chips. Each asks the concierge straight away | Results REPLAYED |
| Search box, for a dish and a budget | Results REPLAYED |

### AI concierge

| Feature | Status |
| :--- | :--- |
| Finds food and Instamart items, and filters by budget, diet and stock | Results REPLAYED. Filtering is ordinary code |
| Ranking | Built-in rules in the demo, and the screen says so. Gemini ranks only in live mode, with a key |
| Mixed request, such as "Energy drink and lunch under ₹200", gives two separate pools | REPLAYED |
| Knows the hostel's open pool and adds the pool fee to each price | Pool SIMULATED |
| **Mess menu today:** breakfast, lunch, snacks and dinner at Himalaya, Vindhya and Sarayu | CAMPUS DATA |
| **Mess Radar:** calls a mess weak when today's lunch has no main dish, such as rajma or paneer | Worked out from the menu. CAMPUS DATA |
| **Upload your timetable:** lists three quizzes, one exam and the week's mess menu, then confirms | SIMULATED. It uses a sample and reads no file |
| After the upload, Quiz night follows those dates and shows the next quiz too | Marked **FROM YOUR TIMETABLE** |

### WingCart

| Feature | Status |
| :--- | :--- |
| **Several dishes:** add more picks from the same restaurant, change quantities, or use **Add another dish** | Dishes and prices REPLAYED |
| **Add dish** after paying, for you or for a friend in the pool. Friends are offered only what they eat | SIMULATED. You play the friend |
| Pay to lock: dishes plus ₹49 held. Dishes added later are held too, with no second fee | SIMULATED. No real money moves |
| Fee per person: ₹49 for 1, ₹25 for 2, ₹15 for 3, ₹5 for 4 or more | Modeled campus price |
| Past order-mates: inviting shows **Notified Devansh**, then about 2.5 seconds later **Devansh joined** with their dish. Garvit lives in another hostel, so can't join | SIMULATED. No notification is sent |
| **Split the bill:** each person's dishes, pool fee share and total, then the total for everyone | SIMULATED SPLIT. It matches the ledger exactly |
| ₹1000 cap on the final bill, shown as a bar | Enforced by the app. The demo reaches ₹558.93, so you see the bar but not a refusal |
| Dispatch, which always needs two clicks | SIMULATED. Order numbers start with `SIM-` |
| Ledger: ₹174 held, ₹130 spent, ₹44 refunded | SIMULATED |
| Locker and 4-digit PIN. The PIN changes each time | SIMULATED |
| Swiggy's real charges per head beside the ₹5 campus price, with the gap labelled as a subsidy | ₹38.93 is RECORDED. ₹5 and the ₹4.74 subsidy are modeled |

### Maps

| Feature | Status | Needs |
| :--- | :--- | :--- |
| **TOUR** (the default): four camera views, hostel pool labels and restaurant pins | Restaurant details REPLAYED. Layout is SCHEMATIC, not to scale | Nothing |
| **People on the TOUR map**: a cyclist, a walking student, a teal scooter and an auto | SIMULATED PEOPLE. They are decoration: nobody real, not tracked, and not delivering anything | Nothing |
| **RIDE**: free-roam scooter; cards open as you reach restaurants, hostels and lockers | Same as TOUR. Pools and lockers SIMULATED | Nothing |
| **City Ride**: real Chennai streets, by scooter or on foot | Streets and pin positions are real (OpenStreetMap). Restaurant details REPLAYED | `NEXT_PUBLIC_CITY_RIDE=on` in `.env.local` |

City Ride by gate, with straight-line distances:

| Gate | What happens |
| :--- | :--- |
| **Main Gate** | The only gate you can ride out of. Sangeetha Veg is 810 m away and Anjappar 890 m. Both have been ridden to |
| Velachery and Taramani | Marked on the map, but not offered. No recorded restaurant is a short ride away |

### Dineout planner

| Feature | Status |
| :--- | :--- |
| Compares Pizza Dough, Anandha Vilas and The Living Room Signature: price, rating, offer, budget | REPLAYED |
| Number of free slots, without times | REPLAYED. It shows "Fri, 18 Dec when recorded" |
| Floor plan and seats | SIMULATED |
| Bill split by appetite, or from a bill you type in | An estimate from Swiggy's "cost for two" |
| Booking | **Blocked.** There is no booking button |

### Wire inspector

| Where | What it shows |
| :--- | :--- |
| Workspace | Every Swiggy call: time, server, tool, search words, milliseconds and status. Click a row for the redacted request and response |
| RIDE and City Ride | The last four calls: server, tool and status only |
| Top bar | Food 20, Instamart 17, Dineout 11 tools. In the demo this is the recorded tool list |

### Scenarios

| Button | What changes |
| :--- | :--- |
| **Post-lab lunch** | Mess Radar: "Himalaya Mess is weak today", worked out from the sample menu |
| **Quiz night** (selected at start) | "CS6015 Quiz 2 at 7:00 pm", with snacks and energy drinks first. It uses the sample campus calendar, or the timetable once uploaded. Both give the same quiz |
| **Dineout plan** | Shows **Plan a table for six** and **Ride out** |

### Honesty badges

| Badge | Meaning |
| :--- | :--- |
| `LIVE` | Came from Swiggy just now. Never appears in the demo |
| `REPLAYED` | A real Swiggy response, recorded earlier |
| `RECORDED` | The ₹38.93 of real Swiggy taxes and charges, recorded earlier |
| `SIMULATED` | Payments, joining, dispatch, notifications, the bill split, orders, lockers, floor plan and the timetable upload |
| `FROM YOUR TIMETABLE` | Dates from the simulated upload |
| `CAMPUS DATA` | Our sample mess menu and calendar. Not from Swiggy |
| `SCHEMATIC MAP` / `REAL MAP` | Invented layout / real OpenStreetMap streets |
| `CONCEPT PROTOTYPE` | On every main screen |

## 2. Presentation guide

### The story

**Delivery costs too much for one student. A hostel already orders together, so let it pay together.** Show that the data is real, pool one meal, be open about who pays for the ₹5, then ride out to the restaurants.

**Strongest moment:** City Ride from the Main Gate. Hold **W** until Sangeetha Veg. It is real streets, one key, about 22 seconds, and the Swiggy card opens as you arrive.

### The opening

This contacts nobody and uses the same `npm run demo` as the rest.

1. Open <http://localhost:3000> and point at the tool counts: Food 20, Instamart 17, Dineout 11.
2. Click the **Zaitoon** pin. Two `[food]` calls appear, marked `REPLAYED`.
3. Click one of those rows to open the recorded request and response.
4. Click **Swiggy Campus** at the top left. You are on the home screen, ready for part 3.

### Optional live clip (on hold)

**Do not do this until you decide to contact Swiggy again.** Film it separately, so a rate limit can't spoil the main take, and use it in place of the opening above.

1. Check that `.env.local` does not say `MCP_MODE=replay`, and that port 80 is free.
2. Run `npm run dev`, open <http://localhost:3000> and choose **Log in to Swiggy**.
3. **Do not film Swiggy's login page**, because it may show your phone number or a code. Start recording when you are back in the app.
4. Check the top bar shows `LIVE` and Food 20, Instamart 17, Dineout 11. If the counts differ, say what the screen says.
5. Click the **Zaitoon** pin once. Two `[food]` calls should appear, marked `OK`, with real times. When recorded, they took 967 ms and 553 ms.
6. Stop there. Do not pool or order anything in live mode.

For a second take, use another pin, because the app remembers the first answer for five minutes. If the rows say `ERROR` or `REPLAYED`, don't call it live. Stop, and don't keep clicking.

Then press Ctrl+C and run `npm run demo`.

### (a) Recorded video, about 2:55

| Time | Show | Say |
| :--- | :--- | :--- |
| 0:00–0:20 | The opening: tool counts, one pin, one open row | "Swiggy's own MCP has 48 tools on three servers. These are its real answers, recorded on 18 December and replayed so the demo is steady. Every one is labelled." |
| 0:20–0:45 | Part 3, steps 1 to 3 | "The lab ran late and the mess is weak. I ask for shawarma under ₹200." |
| 0:45–1:20 | Steps 4 to 8 | "Alone, delivery is ₹49. Two hostel-mates join, and it's ₹5 each. Nothing is sent until I confirm." |
| 1:20–1:50 | Steps 9 to 11 | "₹44 comes back, and the order waits at the gate. The ₹5 is a subsidy we modeled, and we show the gap." |
| 1:50–2:20 | Steps 12 to 14 | "These are the real streets outside our gate. I arrive, and Swiggy's details open." |
| 2:20–2:45 | Steps 15 to 17 | "Going out instead? Compare tables and split the bill. It never books." |
| 2:45–2:55 | Home screen | "Swiggy Campus: one hostel, one delivery. Payments and lockers are simulated; the Swiggy data is real, and recorded." |

If you run long, cut the Dineout part first.

**Optional dishes scene, about 10 seconds.** Do it straight after step 6 in part 3.

1. Scroll the WingCart to **Split the bill** and click **Add dish** under Devansh.
2. Press **+** beside Veg Pulao, then **Add 1 dish, ₹230**.
3. Devansh now owes ₹360: ₹125 + ₹230 + ₹5.

Say: "Everyone picks their own dishes, and the app works out who owes what. I'm playing Devansh here."

The bill becomes **₹788.93**, so use that figure instead of ₹558.93 at step 7. Your own ₹174, ₹130 and ₹44 don't change.

**Optional timetable scene, about 15 seconds.** Film it as a separate take, or swap it for the Dineout part.

1. Click **Quiz night**, then **Upload your timetable**. The lines appear one by one for about 4 seconds.
2. Wait for "Ingested 3 quiz dates, 1 exam date and this week's mess menu." The top card changes to **FROM YOUR TIMETABLE**.
3. Click **Energy drink and lunch under ₹200**.

Say: "This upload is simulated. Once it knows my quiz dates, snacks and energy drinks come first."

Film it before 7 pm. After that, the sample quiz moves to tomorrow in the list, but the top card shows only "at 7:00 pm".

### (b) Live walkthrough for judges, about 5 minutes

1. **Do the opening above.** Everything works offline, so the venue's internet doesn't matter.
2. **Run part 3**, pausing on the charges card. This is where judges will push, so bring it up yourself.
3. **Open one wire inspector row.** The inspector grows while a row is open, and the map takes the space back when you close it. Point at the request, the response and the redaction.
4. **Show Quiz night.** Click **Upload your timetable** and say it is simulated. Then click "Energy drink and lunch under ₹200" to get two pools from one sentence.
5. **Let a judge hold W** from the Main Gate.
6. **Finish with Dineout** if there is time.

| If they ask | Answer |
| :--- | :--- |
| Is this live? | "No. It replays real Swiggy answers from 18 December, and every one says so. The app also has a live mode." |
| Who pays for ₹5? | "Batch commission and student ad or sampling revenue. It's our model, not a proven saving." |
| What is the ₹38.93? | "Real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery. It had one ₹145 item, so a bigger order would have different charges." |
| Where is the AI? | "Gemini ranks in live mode. Code does the searching, prices and budget. The demo uses built-in rules." |
| Can it order? | "Not in this demo. Real ordering is off by default, and booking a table is blocked." |
| Do friends really get a notification? | "No. The invite, the reply and their dishes are simulated." |
| Why is the subsidy ₹18.93 in the split, when 4 × ₹4.74 is ₹18.96? | "Rounding. ₹18.93 is exact: ₹38.93 less four ₹5 fees. The per-head figure is rounded up to a whole paisa." |
| Where do the mess menu and quiz dates come from? | "They are our own sample data, not Swiggy's, and the upload is simulated. A real version would need the student's calendar and the mess office's menu." |

### Avoid

- **Don't say a table is booked or a time is free.** Swiggy gave a number of slots, not times.
- **Don't call ₹5 a batching saving**, or ₹38.93 a delivery fee.
- **Don't say "live" or quote latency** during the replay.
- **Don't cover or crop the OpenStreetMap credit** (bottom right in City Ride) or the badges when you edit the video. The app keeps them all visible from 1366 pixels wide.
- **Don't call the moving people real students, or live tracking.** Only the orange scooter is the pool's delivery, and that is simulated too.
- **Don't treat the ride as a delivery time.** The scooter is much faster than a real one.
- **Don't say the restaurant card places an order.** Its **Open WingCart** button only takes you back to your pool.
- **Don't imply Swiggy endorses this.** It is a student concept.
- **Don't say friends were really notified** or chose their dishes. You or the app did.
- **Don't say Swiggy supplies the mess menu or calendar**, or that the app read a real file.

## 3. User journey

**Before each take**

- Press Ctrl+C in the demo window and run `npm run demo` again, for a fresh campus.
- Open <http://localhost:3000/home> in Chrome at 1920×1080, and keep the window uncovered.
- Don't reload during a take. Your pool survives, but the chat and the wire inspector go blank.
- Finish within an hour of starting. After that the sample pool closes.

Times include room to speak. All Swiggy calls here are `REPLAYED`.

| # | Do this | You see | Swiggy MCP calls | Time | Say |
| :-- | :--- | :--- | :--- | :--- | :--- |
| 1 | Open `/home` | Three tiles and the cravings row | None | 0:00–0:08 | "Food for a whole hostel, not just one student." |
| 2 | Click **FOOD DELIVERY** | Workspace, with Mess Radar and today's mess menu showing | None | 0:08–0:13 | "It knows the mess is weak today." |
| 3 | Click **Shawarma under ₹200** | Veg Shawarma Roll from Zaitoon, ₹150 with the fee | **4:** `[food]` `search_restaurants`, then `search_menu` ×3 | 0:13–0:23 | "It searches Swiggy, and every call shows here." |
| 4 | Click the first **Join pool** | "₹125 + ₹49 held" | None | 0:23–0:29 | "Divyansh has already started a pool." |
| 5 | Click **Pay ₹174 to lock** | 2 people, ₹25 each, and **Split the bill** appears | None | 0:29–0:37 | "I hold the full fee. Two of us, so it's ₹25." |
| 6 | Click **Invite Devansh**, then **Invite Rahul** | "Notified Devansh" and "Notified Rahul", then both "joined" after about 2.5 seconds: 4 people, ₹5 each | None | 0:37–0:47 | "Friends I've ordered with before. This notification is simulated. Four of us, ₹5 each." |
| 7 | Click **Dispatch for 4** | "Send 4 orders to Zaitoon for ₹558.93?" | None | 0:47–0:52 | "It never sends by itself." |
| 8 | Click **Confirm dispatch** | A `SIM-` order number | None | 0:52–0:56 | "This dispatch is simulated." |
| 9 | Pause on **Back to you** | **₹44**: ₹174 held, ₹130 spent | None | 0:56–1:04 | "₹44 comes straight back." |
| 10 | Click **Simulate arrival** | Locker PIN, and "Ready to collect" on the map | None | 1:04–1:11 | "One stop at the gate, and my own PIN." |
| 11 | Point at the charges card | ₹9.74 beside ₹5, the line explaining ₹38.93, and "₹4.74 each subsidized by batch commission + student ad/sampling revenue" | None | 1:11–1:27 | "Real Swiggy taxes and charges, split four ways, come to ₹9.74. We charge ₹5. The ₹4.74 gap is a modeled subsidy, not a batching saving." |
| 12 | On the map, click **Main Gate** beside "Ride out of" | Real streets, within about a second | None | 1:27–1:31 | "Now the real streets outside IIT Madras." |
| 13 | Hold **W** for about 22 seconds | The scooter follows Sardar Patel Road by itself | **2 on arrival:** `[food]` `search_restaurants`, then `search_menu` | 1:31–1:53 | "Real roads, real restaurants, and it works offline." |
| 14 | When the card opens, release **W** and hold **S** for half a second | Sangeetha Veg: 4.7, ₹450 for two, Plain Dosa ₹172 | None | 1:53–2:00 | "I arrive, and Swiggy's details open." |
| 15 | Click **Tour**, then **Dineout plan** | "Eating out with the gang" | None | 2:00–2:05 | "Or we all go out." |
| 16 | Click **Plan a table for six** | Three restaurants. Pizza Dough is first: 25% off, about ₹300 each | **7:** `[dineout]` `search_restaurants_dineout` ×3, `get_restaurant_details` ×3, `get_available_slots` | 2:05–2:17 | "Real offers, compared for six people." |
| 17 | Set Rahul to **Big**, then click **Done** | The split changes; nothing is booked | None | 2:17–2:25 | "Rahul eats more, so Rahul pays more. We never book." |

**If something goes wrong**

| Problem | Fix |
| :--- | :--- |
| The restaurant card closes | You coasted past. Keep holding **W**: Anjappar's card opens about 3 seconds later |
| You get lost in City Ride | Click **Main Gate** again to start over at the gate |
| No "Ride out of" button | Set `NEXT_PUBLIC_CITY_RIDE=on` in `.env.local`, then run `npm run demo` again |
| "The demo is already running" | Press Ctrl+C in its other window |
| The planner's calls are out of sight | The planner covers the wire inspector. Click **Done** to see them |
| The split is out of sight | Scroll the WingCart. At the locker it is below the PIN |
| "This would take the final bill over the ₹1000 limit" | Expected. Choose a cheaper dish, or invite nobody else |

**Update this page if you approve a new cart fee or re-record Instamart.** A new fee changes ₹38.93, ₹9.74 and ₹4.74 on screen.
