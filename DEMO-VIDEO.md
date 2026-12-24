# HeatGrid Karachi demo recording

Record a 4–5 minute walkthrough at 1920 × 1080 and 30 fps. Use OBS or your existing screen recorder, browser zoom 100%, a clear microphone and a clean browser window. Hide notifications, bookmarks and unrelated tabs. Open the deployed app, or use http://127.0.0.1:3025 locally.

Before recording, sign in using separate browser profiles for citizen, admin and operator. Keep a guest profile for public views. Tabs in the same profile share authentication. Keep login forms, credentials, developer tools and environment files out of the recording. Create a short practice recording to check text and microphone clarity.

The project contains labelled simulated stations, reports and events. Live street directions require ORS_API_KEY. Use Load sample trip and retain the sample label when no key is configured. Older station records must retain their availability warnings.

| Time | Screen and action | Suggested Roman Urdu narration |
| --- | --- | --- |
| 0:00–0:25 | Open /showcase fullscreen. Move through the introduction, then use Exit showcase. | HeatGrid Karachi paani, saaya aur mohallay ki safai ko aik jagah laata hai. Yeh hamara interactive project overview hai. |
| 0:25–1:00 | Guest city map. Show Water and Shade filters, select a station and show its last check. | Shehri naqshay par relief points dekh sakte hain. Har station par availability aur aakhri update ki information milti hai. Demo records aur purani updates clearly labelled hain. |
| 1:00–1:40 | Open /trip. Select a landmark or map pin. Click Find nearby water. Show the nearest three records and distances. Load sample trip and show corridor stops. | Location select karke yeh button dabane par qareebi water stations milte hain. Sample trip raste ke paas waalay stops samjhata hai. Yeh distances seedhi lakeer ke andazay hain. |
| 1:40–2:25 | Citizen /reports/new. Choose a public location, category, severity and a short description. Confirm public place, submit and open My Activity. | Citizen public jagah ka masla report kar sakta hai. Exact pin aur pending report private rehte hain. Submit ke baad report My Activity mein nazar aati hai. |
| 2:25–3:05 | Admin /admin. Verify that report. Return to the guest map and refresh. Show its approximate public pin. | Admin jaanch ke baad report verify karta hai. Public naqshay par sirf approximate location aati hai. Reporter ki pehchaan aur exact private pin public nahi hoti. |
| 3:05–3:45 | Admin creates a future cleanup from a verified report. Citizen opens /cleanups, reads venue/time/capacity, joins and withdraws. | Verified maslay se cleanup event ban sakta hai. Citizen waqt, jagah aur available slots dekh kar join ya withdraw kar sakta hai. |
| 3:45–4:25 | Operator /operator. Confirm assigned station resources. Show inventory, consumption and restock controls. | Operator apne assigned station ki availability update karta hai. Water aur ORS ka stock aur supply requests bhi isi workspace mein hain. |
| 4:25–4:50 | Admin operations tabs and mobile view. End on the city map or showcase. | Role-based access citizen, operator aur admin ke actions protect karta hai. HeatGrid ka maqsad relief aur community action ko aasaan banana hai. |

## Rehearsal

1. Load the map and tiles before recording.
2. Check cleanup dates are still in the future.
3. Confirm an assigned demo station through the operator UI shortly before recording, so its freshness is genuine.
4. Use a distinct description such as [Demo video] public walkway litter for your new report.
5. Use a future start time and a small capacity for the new cleanup.
6. Keep the demo records and sample-routing labels visible.
7. Do one uninterrupted practice run, then record the final take.

A failed write or provider error must stay visible. Retry honestly or explain the limitation. Show success only after the server confirms it.

## Local start

Run these commands from the project checkout with its ignored .env.local already configured.

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1 --port 3025
```

Keep the app server running while recording. On Vercel, use your deployed URL instead.
