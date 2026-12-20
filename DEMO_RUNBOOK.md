# Swiggy Campus: demo shooting script

This page tells you how to screen-record the Swiggy Campus demo. You need no other knowledge of the project.

**What you are filming.** Swiggy Campus is a student concept prototype. Students in one hostel pool their food orders, so each pays a smaller delivery fee. It runs in a web browser on this computer. There are **17 core scenes** (about 3 minutes) and **1 optional scene**.

Every step was run on `npm run demo` on 20 December 2026, in a Chrome page area of 1920×945. That is about what a maximized window shows on a 1920×1080 screen.

## 1. For the operator

1. Follow the steps literally and in order. Each scene starts exactly where the one before it ended.
2. After each step, compare the screen with the **Checkpoint**. Continue only when it matches.
3. **If the screen does not match, STOP and report.** Say which scene and step you were on and what you see, and attach a screenshot. Do not improvise, click around, reload or retry. The only exceptions are the fixes written in a scene's "Allowed fix" line.
4. Record at **1920×1080**, with the browser **maximized** and nothing overlapping it: no other windows, pop-ups, notifications or taskbar previews.
5. Click only what a step names. **Bold text** in a step is the label on screen. Where the same label appears twice, the step says which one.
6. "Hold a key" means press it down, keep it down for the stated time, then let go. Tapping does not work. Keep the browser window in front while you hold, because switching windows lets go of the key.
7. "Scroll a panel" means put the mouse pointer over that panel and turn the wheel. The page itself does not scroll in the workspace.
8. The durations are for the finished video. While recording, take as long as you need and cut the waiting later.

Some values change on every run, so a difference is normal: the locker PIN, the order number after `SIM-`, the countdown after "Closes in", clock times and calendar dates. Moving people on the map may be anywhere.

### Names for the parts of the workspace

| Name in this script | Where it is |
| :--- | :--- |
| Top bar | Across the top: logo, three scenario buttons, tool counts, badges |
| Concierge | Left panel, headed "What's on your mind, Arjun?" |
| Map | Centre, top |
| Inspector | Centre, bottom, dark. Headed "Swiggy MCP calls" |
| WingCart | Right panel |

## 2. Honesty rules (hard constraints)

These apply to the narration, captions, titles, thumbnails and video description. They override any suggestion to make the demo sound better.

1. **The demo runs on recorded data, replayed.** The Swiggy answers were recorded on 18 December 2026. This is not a live Swiggy connection.
2. **Never say or write "live", "real-time" or "right now"** about Swiggy's data.
3. **Never quote a speed or latency.** The inspector shows 0 or 1 ms because answers are replayed. That is not Swiggy's speed.
4. **Keep the on-screen badges visible.** Never crop, blur or cover them with captions, a webcam or zooms.
5. **Describe the subsidy exactly like this:**

   | Figure | What it is |
   | :--- | :--- |
   | ₹38.93 | Real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery. **Never call it a delivery fee** |
   | ₹9.74 | That ₹38.93 split four ways: the real charge per person |
   | ₹5 | The campus price per person in a pool of four |
   | ₹4.74 | The gap. It is a **modeled** subsidy, funded by batch commission plus student ad/sampling revenue |

   **Never call the gap, or the ₹5, a batching saving.**
6. **Nothing is really ordered, paid, booked, delivered or sent.** Payments, friends joining, notifications, dispatch, the locker and the floor plan are simulated.
7. **The mess menu and calendar are sample campus data.** Never say Swiggy supplies them, or that the app read a real file.
8. **The people moving on the map are decoration.** They are not real students, and nobody is tracked.
9. **Never imply that Swiggy made or endorses this.** It is a student concept.

### Badges you should see

| Badge | Where | Meaning |
| :--- | :--- | :--- |
| `CONCEPT PROTOTYPE` | Home, workspace, Ride and City Ride | Not an official product |
| `REPLAYED`, `REPLAYED DATA` | Top bar, dishes, inspector, restaurant cards | A real Swiggy answer, recorded earlier |
| `RECORDED` | WingCart charges card | The ₹38.93, recorded earlier |
| `SIMULATED …` | WingCart, timetable, map, planner | Made by the prototype |
| `SCHEMATIC MAP • REPLAYED MCP DATA` | Tour and Ride maps | An invented layout, not to scale |
| `REAL MAP • REPLAYED MCP DATA` | City Ride | Real streets from OpenStreetMap |
| `CAMPUS DATA` | Mess menu, scenario card | Our sample data, not Swiggy's |
| `FROM YOUR TIMETABLE` | Scenario card, after the upload | Dates from the simulated upload |

**If a badge that says `LIVE` ever appears, STOP and report.** The wrong server is running.

## 3. Environment setup

Do this before recording. Keep the terminal off camera.

### Once per computer

1. You need Windows, Google Chrome, and Node.js 22 or newer. Check Node with:

   ```powershell
   node --version
   ```
2. Open a terminal in the project folder. That is the folder containing `package.json`.
3. Run this:

   ```powershell
   Test-Path node_modules, .env.local
   ```

   Both lines should say `True`. If so, skip to "Before every take".
4. If the first line says `False`, run `npm install`. It needs the internet once.
5. If the second line says `False`, run these two commands:

   ```powershell
   Copy-Item .env.example .env.local
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Paste the second command's output straight after `ENCRYPTION_SECRET=` in `.env.local`, and save.

If `.env.local` already exists, do not edit, show or film it. It holds private keys.

### Before every take

1. If the demo is already running, click its terminal window and press **Ctrl+C**. Wait until it stops.
2. Start the demo:

   ```powershell
   npm run demo
   ```

   **Never use `npm run dev`.** It can contact Swiggy, and it does not show the same screens.
3. Wait for the line **✓ Ready in …**. This takes a few seconds. If the app has changed, it rebuilds first, which can take a minute or more.
4. Leave that terminal running.
5. In Chrome, open <http://localhost:3000/home>. Set the zoom to 100% with **Ctrl+0**, and maximize the window. The Windows display scale should also be 100%.
6. **Checkpoint:** an orange page headed "Order food & groceries with your hostel. Swiggy it!", with the black `CONCEPT PROTOTYPE` badge at the top right.
7. Start the screen recorder, then begin Scene 1.

### Limits of a take

- **Do not reload the page during a take.** The pool survives, but the concierge's answers and the inspector go blank.
- **Finish within one hour of starting the server.** After that the sample pool closes.
- **Every new take needs a fresh server:** press **Ctrl+C**, run `npm run demo` again, then open `/home`. Otherwise the last take's pool is still there.
- **Film before 7:00 pm.** The sample quiz is "at 7:00 pm". Later than that, it moves to tomorrow but the card still shows only the time.

## 4. Shot list

| # | Scene | Length | Runs from |
| :-- | :--- | :--- | :--- |
| 1 | Home screen | 6 s | 0:00 |
| 2 | The mess is weak today | 8 s | 0:06 |
| 3 | Upload the timetable | 11 s | 0:14 |
| 4 | One sentence, two pools | 12 s | 0:25 |
| 5 | The wire inspector | 10 s | 0:37 |
| 6 | Join the hostel's pool | 8 s | 0:47 |
| 7 | Pay to lock | 5 s | 0:55 |
| 8 | Invite two friends | 14 s | 1:00 |
| 9 | Dispatch, in two clicks | 7 s | 1:14 |
| 10 | The refund and the subsidy | 14 s | 1:21 |
| 11 | The locker PIN | 7 s | 1:35 |
| 12 | Tour camera views | 8 s | 1:42 |
| 13 | Ride around campus | 12 s | 1:50 |
| 14 | City Ride on real streets | 30 s | 2:02 |
| 15 | Compare restaurants for six | 11 s | 2:32 |
| 16 | Split the bill, book nothing | 9 s | 2:43 |
| 17 | Closing shot | 5 s | 2:52 |
| | **Core total** | **2:57** | |
| A | Optional: add a dish for a friend | 10 s | After Scene 8 |

### Scene 1. Home screen

- **Goal:** show what the app is.
- **Do:**
  1. Do not click anything. Hold the opening screen for 6 seconds.
- **Checkpoint:** three white tiles, **FOOD DELIVERY**, **INSTAMART** and **DINEOUT**, with a row of dishes under "What's on your mind?" below them.
- **On screen:** 6 seconds
- **Caption:** "Swiggy Campus: food for a whole hostel, not just one student."

### Scene 2. The mess is weak today

- **Goal:** show that the concierge knows the student's day.
- **Do:**
  1. Click the **FOOD DELIVERY** tile.
  2. Wait for the 3D map to appear in the centre, about 1 second.
- **Checkpoint:**
  - In the top bar, **Post-lab lunch** is selected (black). The counts read Food 20, Instamart 17, Dineout 11, followed by `REPLAYED DATA`.
  - The card at the top of the concierge is titled "Lab till 2". It says "Mess radar: Himalaya Mess is weak today", with a `CAMPUS DATA` badge.
  - Below it, "Mess menu today" shows four meals. Lunch is marked "No main dish" in red.
- **On screen:** 8 seconds
- **Caption:** "Class ran late, and today's mess lunch has no main dish. This menu is our own sample data."

### Scene 3. Upload the timetable

- **Goal:** show the concierge using the student's own quiz dates. The upload is simulated.
- **Do:**
  1. In the top bar, click **Quiz night**.
  2. Wait until the card at the top of the concierge reads "CS6015 Quiz 2 at 7:00 pm".
  3. In the concierge, click **Upload your timetable**. No file window opens, which is correct.
  4. Wait about 4 seconds while the lines appear one by one.
- **Checkpoint:**
  - A green line reads "Ingested 3 quiz dates, 1 exam date and this week's mess menu."
  - The top card now shows a `FROM YOUR TIMETABLE` badge and a line starting "Next: MA2040 Quiz 1".
  - The button now reads **Upload again**. Do not click it.
- **On screen:** 11 seconds
- **Caption:** "Add a timetable, and quiz nights put snacks and energy drinks first. The upload is simulated, with a sample file."

### Scene 4. One sentence, two pools

- **Goal:** show one request being split between a restaurant and Instamart.
- **Do:**
  1. Near the bottom of the concierge, click the grey button **Energy drink and lunch under ₹200**.
  2. Wait for the answer, about 1 second, and hold for 4 seconds.
  3. Scroll the concierge down until the **Instamart** heading and its three items are visible. Hold for 3 seconds.
- **Checkpoint:**
  - The answer says "That needs two separate pools: Zaitoon and Instamart."
  - "Food from Zaitoon" lists three shawarma rolls. The first is Veg Shawarma Roll, ₹150.
  - After scrolling, "Instamart" lists three energy drinks. The first is ₹57.
  - Both headings have a `REPLAYED` badge.
- **On screen:** 12 seconds
- **Caption:** "One sentence becomes two pools: lunch from a restaurant, and energy drinks from Instamart."

### Scene 5. The wire inspector

- **Goal:** show the Swiggy calls behind the answer, and the tool counts.
- **Do:**
  1. Move the pointer to the tool counts in the top bar. Hold for 3 seconds.
  2. In the inspector, click the first row, which reads `[food]` `search_menu` "shawarma". The inspector grows and the map shrinks, which is correct.
  3. Hold for 4 seconds.
  4. Click the same row again to close it.
- **Checkpoint:**
  - Top bar: **Food 20, Instamart 17, Dineout 11**, MCP tools.
  - With the row open, you see text starting with `"args"`, and location values shown as `[REDACTED]`.
  - Every row in the inspector has a `REPLAYED` badge.
  - After step 4, the row is closed and the map is large again.
- **On screen:** 10 seconds
- **Caption:** "Swiggy's MCP offers 48 tools on three servers. These are its recorded answers, replayed and labelled, with private details removed."

### Scene 6. Join the hostel's pool

- **Goal:** pick a dish and join the pool that is already open.
- **Do:**
  1. Near the bottom of the concierge, click the grey button **Shawarma under ₹200**.
  2. Wait until the concierge reads "Best match: Veg Shawarma Roll from Zaitoon."
  3. On the first dish below that line, Veg Shawarma Roll, click **Join pool**.
- **Checkpoint:**
  - The button you clicked now reads **In WingCart**.
  - The WingCart says "Zaitoon, Jamuna Floor 2 pool" and "1 paid in. 3 more to reach ₹5 each".
  - At the bottom of the WingCart: "₹125 + ₹49 held. Unused fee comes back." and a **Pay ₹174 to lock** button.
- **On screen:** 8 seconds
- **Caption:** "Someone in my hostel has already started a pool. Alone, the campus delivery price is ₹49."

### Scene 7. Pay to lock

- **Goal:** show the payment being held, and the price falling.
- **Do:**
  1. In the WingCart, click **Pay ₹174 to lock**.
- **Checkpoint:**
  - "2 paid in. 2 more to reach ₹5 each", with ₹25 highlighted.
  - The button at the bottom now reads **Dispatch for 2**. **Do not click it yet.**
- **On screen:** 5 seconds
- **Caption:** "I pay to lock. Two of us: ₹25 each. No real money moves."

### Scene 8. Invite two friends

- **Goal:** show notify, then join, then the price reaching ₹5 and the bill splitting itself.
- **Do:**
  1. Scroll the WingCart down to "Past order-mates".
  2. Beside **Devansh**, click **Invite**.
  3. Wait until the row reads "Notified Devansh", with a `SIMULATED NOTIFICATION` badge.
  4. Wait about 2.5 seconds more, until a green row above reads "Devansh joined".
  5. If needed, scroll down again. Beside **Rahul**, click **Invite**. Wait until "Rahul joined" appears, about 3 seconds.
  6. Scroll the WingCart to the bottom, to show the split. Hold for 2 seconds.
  7. Scroll the WingCart back to the top, to show the prices. Hold for 2 seconds.
- **Checkpoint:**
  - At the bottom: "Everyone owes ₹540" and "Rest of the bill, modeled subsidy ₹18.93".
  - At the top: "4 paid in. Lowest fee reached", with ₹5 highlighted.
  - The bottom button reads **Dispatch for 4**.
  - Garvit has no Invite button, because Garvit lives in another hostel. That is correct.
- **On screen:** 14 seconds
- **Caption:** "I invite two past order-mates. These notifications are simulated. Four of us, ₹5 each, and the app shows who owes what."

### Scene 9. Dispatch, in two clicks

- **Goal:** show that nothing is sent without a clear confirmation.
- **Do:**
  1. Click **Dispatch for 4**. Hold for 3 seconds on the question.
  2. Click **Confirm dispatch**.
- **Checkpoint:**
  - After the first click: "Send 4 orders to Zaitoon for ₹558.93?" and "No real order is placed."
  - After the second click: the WingCart status reads "On the way", with a large green **₹44** under "Back to you". The map moves to the gate locker and shows an orange delivery scooter.
- **On screen:** 7 seconds
- **Caption:** "Nothing is sent until I confirm, and this dispatch is simulated."

### Scene 10. The refund and the subsidy

- **Goal:** explain the money honestly. This is the most important scene to word correctly.
- **Do:**
  1. Do not click. Move the pointer to the ledger under "Back to you". Hold for 4 seconds.
  2. Move the pointer to the grey charges card below it. Hold for 9 seconds.
- **Checkpoint:**
  - Ledger: Held when you locked ₹174, Your food + ₹5 fee ₹130, Refunded ₹44.
  - Charges card: "Real Swiggy charges per head" ₹9.74 with a `RECORDED` badge, beside "Swiggy Campus price" ₹5.
  - Same card: "₹38.93 is real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery."
  - Same card: "₹4.74 each subsidized by batch commission + student ad/sampling revenue (modeled, not a batching saving)".
- **On screen:** 14 seconds
- **Caption:** "₹44 comes back. The real charge is ₹9.74 each and we ask ₹5. The ₹4.74 gap is a modeled subsidy, from batch commission and student ads, not a batching saving."

### Scene 11. The locker PIN

- **Goal:** show one drop at the gate, with a personal PIN.
- **Do:**
  1. Scroll the WingCart down until the **Simulate arrival** button is visible.
  2. Click **Simulate arrival**.
- **Checkpoint:**
  - "Your PIN" appears with a large 4-digit number, and confetti falls briefly.
  - The card has a `SIMULATED LOCKER` badge.
  - On the map, the locker's label reads "Ready to collect".
- **On screen:** 7 seconds
- **Caption:** "One stop at the gate, and my own PIN. The locker is simulated."

### Scene 12. Tour camera views

- **Goal:** show the campus map and its views.
- **Do:** use the row of buttons at the top right of the map. Wait 2 seconds after each click, while the camera glides.
  1. Click **Campus overview**.
  2. Click **Jamuna hostel**.
  3. Click **Dineout strip**.
- **Checkpoint:**
  - The button you clicked turns black, and the camera moves.
  - The top left of the map keeps showing `SCHEMATIC MAP • REPLAYED MCP DATA` and `SIMULATED PEOPLE`.
  - On **Dineout strip**, the restaurant buttons along the bottom change to Pizza Dough, Anandha Vilas and The Living Room.
- **On screen:** 8 seconds
- **Caption:** "A schematic campus: hostels, the gate locker, and places to eat. The people moving around are simulated."

### Scene 13. Ride around campus

- **Goal:** show the free-roam ride, with a restaurant card opening on arrival.
- **Do:**
  1. At the top left of the map, click **Ride**. Do not click "Ride out".
  2. Wait until the view fills the window, with the scooter in the middle. This takes about 2 seconds.
  3. **Hold W for 6.7 seconds**, then let go. Do not steer, because the road is straight. A locker card showing your PIN passes by after about 1 second.
  4. Straight away, **hold S for half a second** to brake.
- **Checkpoint:**
  - A card at the bottom centre reads **Cafe Coffee Day**, 4.6, Vietnamese Cold Coffee ₹339, with a `REPLAYED` badge. It stays open.
  - At the top right: `SCHEMATIC MAP • REPLAYED MCP DATA`, `SIMULATED POOLS AND LOCKERS` and `CONCEPT PROTOTYPE`.
- **Allowed fix:** if you rode past and there is no card, hold **S** to reverse slowly, and let go when the card opens. This takes about 3 seconds.
- **On screen:** 12 seconds
- **Caption:** "Or ride around campus. Reach a restaurant, and its recorded Swiggy details open."

Do not click **Open WingCart** on the card. Continue from here.

### Scene 14. City Ride on real streets

- **Goal:** the strongest moment: leaving campus on real Chennai streets.
- **Do:**
  1. At the top left, beside "Ride out of", click **Main Gate**.
  2. Wait until streets fill the window and the "Nearest restaurants" list shows Sangeetha Veg at 810 m. This takes about 2 seconds.
  3. **Hold W for 22 seconds**, then let go. Do not steer, because the scooter follows the road by itself.
  4. Straight away, **hold S for half a second** to brake.
  5. Hold the shot for 4 seconds.
- **Checkpoint:**
  - A card at the bottom centre reads **Sangeetha Veg Restaurant**, 4.7, ₹450 for two, Plain Dosa ₹172, with a `REPLAYED` badge.
  - At the top right: `REAL MAP • REPLAYED MCP DATA` and `CONCEPT PROTOTYPE`.
  - At the bottom right: the credit "Map and pin positions © OpenStreetMap contributors, Protomaps." **It must be readable for the whole scene.**
- **Allowed fix:** the Sangeetha Veg card opens after about 21.3 seconds of holding **W**, and gives way to Anjappar's after about 23. If you overshoot, click **Main Gate** again. That puts you back at the gate, so repeat steps 2 to 5.
- **On screen:** 30 seconds. If you speed up the ride while editing, add a "sped up" caption.
- **Caption:** "These are the real streets outside the Main Gate, from OpenStreetMap. One key, along Sardar Patel Road. I arrive, and the recorded menu opens."

Do not present the ride as a delivery time. The scooter moves much faster than a real one.

### Scene 15. Compare restaurants for six

- **Goal:** show the Dineout planner comparing recorded offers.
- **Do:**
  1. At the top left, click **Tour**.
  2. In the top bar, click **Dineout plan**.
  3. Scroll the concierge all the way **up**. The card you need is at the top, out of sight.
  4. In the card "Eating out with the gang", click **Plan a table for six**.
- **Checkpoint:** a large window titled "Table for six" opens, with three columns.
  - Left: Pizza Dough (about ₹300 each, 25% off) is selected. Below it are Anandha Vilas (about ₹360) and The Living Room Signature (about ₹637.50, "over budget"). All three are `REPLAYED`.
  - Middle: "6 at the table", with six orange seats and a `SIMULATED FLOOR PLAN` badge.
  - Below the seats: "Swiggy found 236 slots for Fri, 18 Dec when recorded. It did not list their times, so 8:00 pm is not confirmed."
- **On screen:** 11 seconds
- **Caption:** "Eating out instead? It compares recorded Dineout offers for six people, against our budget."

### Scene 16. Split the bill, book nothing

- **Goal:** show a fair split, and that booking is blocked.
- **Do:**
  1. In the right column, "Split the bill", find the row **Rahul** and click **Big**.
  2. Hold for 3 seconds.
  3. Move the pointer to the line at the bottom left of this window. Hold for 3 seconds.
  4. Click **Done**.
- **Checkpoint:**
  - After step 1: Rahul's share becomes ₹415.39. The others become ₹276.92 or ₹276.93.
  - At the bottom: `SIMULATED PREVIEW` and "Booking is blocked in this prototype, so no table is reserved."
  - After step 4: the window closes, and the newest rows in the inspector start with `[dineout]`.
- **On screen:** 9 seconds
- **Caption:** "Rahul eats more, so Rahul pays more. Booking is blocked, so no table is reserved."

### Scene 17. Closing shot

- **Goal:** end on the name and the honest one-line summary.
- **Do:**
  1. At the top left, click the **Swiggy Campus** logo.
  2. Hold for 5 seconds, then stop the recording.
- **Checkpoint:** the orange home screen from Scene 1, with the `CONCEPT PROTOTYPE` badge.
- **On screen:** 5 seconds
- **Caption:** "Swiggy Campus: one hostel, one delivery. A student concept, built on recorded Swiggy data."

### Optional scene A. Add a dish for a friend

Film this only if you want to show an order with several dishes. Do it **after Scene 8 and before Scene 9**.

- **Goal:** show each person's dishes and share in an ordinary food order.
- **Do:**
  1. Scroll the WingCart to "Split the bill". Under **Devansh**, click **Add dish**.
  2. In the window "Add dishes as Devansh", click **+** beside Veg Pulao once.
  3. Click **Add 1 dish, ₹230**.
- **Checkpoint:** the window closes. Devansh's row lists Veg Shawarma Roll ₹125, Veg Pulao ₹230 and Pool fee share ₹5, and owes ₹360.
- **On screen:** 10 seconds
- **Caption:** "Everyone has their own dishes, and their own share. I'm playing Devansh here."

This changes one later checkpoint: in Scene 9, the question reads **₹788.93** instead of ₹558.93. Your own ₹174, ₹130 and ₹44 stay the same.

## 5. Map controls

| Mode | How to enter | Keys or clicks | Effect |
| :--- | :--- | :--- | :--- |
| Tour (the default) | Click **Tour** | **Campus overview**, **Jamuna hostel**, **Main gate locker**, **Dineout strip** | The camera glides to that view. No keys are used |
| Tour | | A restaurant button along the bottom | Opens its recorded details. Click it again to close them |
| Ride | Click **Ride** | **W** or **↑** | Accelerate while held |
| Ride | | **S** or **↓** | Brake, then reverse slowly |
| Ride | | **A** / **D** or **←** / **→** | Steer left or right. Works only while moving |
| Ride | | **Shift**, with **W** | Boost. Not used here, because it makes the hold times wrong |
| City Ride | Click **Main Gate** beside "Ride out of" | **W** or **↑** | Accelerate. The scooter follows the road by itself |
| City Ride | | **S** or **↓** | Brake, then reverse slowly |
| City Ride | | **A** / **D** or **←** / **→** | Steer left or right, for example at a junction. Not needed for Scene 14 |
| City Ride | | **Drive** / **Walk** | Scooter, or on foot. Keep it on **Drive**, because walking is far slower |
| City Ride | | **Main Gate** again | Start over at the gate |

| Ride | Hold W | Then | You reach |
| :--- | :--- | :--- | :--- |
| Scene 13 | 6.7 seconds | Hold S for 0.5 seconds | Cafe Coffee Day |
| Scene 14 | 22 seconds | Hold S for 0.5 seconds | Sangeetha Veg |

## 6. Do not

- **Do not run `npm run dev`.** Use only `npm run demo`.
- **Do not say or write "live"**, and do not quote speeds.
- **Do not reload the page during a take**, or use the browser's Back button.
- **Do not make the window narrow**, zoom the page or open browser side panels. The OpenStreetMap credit and the badges must stay visible.
- **Do not claim that a table is booked, or that any order, payment, notification or delivery is real.**
- **Do not call ₹38.93 a delivery fee**, or the ₹4.74 gap a batching saving.
- **Do not click Log in to Swiggy.** It should not appear. If it does, STOP and report.
- **Do not film the terminal, `.env.local`, or other tabs and windows.**
- **Do not add Swiggy's logo, or music and images you have no right to use.**

## 7. Runtime and trimming

The 17 core scenes run **2:57**. Optional scene A adds 10 seconds.

**Check the competition's video length limit first, and trim to fit.** Cut whole scenes in this order, so the story still makes sense:

| Cut | Saves | Core then runs |
| :--- | :--- | :--- |
| Scene 12, Tour camera views | 8 s | 2:49 |
| Scene 13, Ride around campus | 12 s | 2:37 |
| Scenes 15 and 16, Dineout | 20 s | 2:17 |
| Scenes 2 and 3, mess menu and timetable | 19 s | 1:58 |

- **Cut these in the edit, not while filming.** Later scenes start where earlier ones end.
- **Keep Scenes 5 and 10 whatever the limit.** They show that the data is recorded and who pays for the ₹5.
- **If captions do not fit, shorten the story, not the honesty.** Keep the words "recorded", "simulated" and "modeled".
