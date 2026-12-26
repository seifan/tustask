# TusTask app review and recommendations

- **Date:** 24 December 2026
- **Version reviewed:** `v2-development` at `eb5decb`
- **Status:** proposals only. Nothing here has been approved or implemented.

TusTask is in good shape overall. The main problems are silent failures, missing notifications and a slow dashboard.

## How to review this file

Edit it directly. For each recommendation, fill in the **Decision** column with `approve`, `change`, `defer` or `reject`, and add a short reason where it helps. Seven P1 items have a GitHub issue with reproduction steps and completion criteria; discuss those details in the issue.

Two questions need an answer first:

1. When someone leaves a team, should their project tasks become unassigned or move to the project manager? Suggested: unassign them and notify the manager. See [#17](https://github.com/seifan/tustask/issues/17).
2. Which P1 items are approved to start?

## What was checked

- The API, database schema and main frontend code were read.
- All 86 local unit tests passed. The repository's database-backed API tests and browser tests were not rerun.
- The app was run on a separate local stack with 15 projects and about 840 tasks, since removed.
- The main pages were opened in Chromium at 320, 390, 1000 and 1440 px. There were no uncaught page errors and no sideways scrolling.

**Not checked:** the live server, real phones, push delivery, sync between two real devices, many simultaneous users, large chats and screen readers.

## Findings by area

| Area | Finding |
|---|---|
| UI and visual consistency | Generally consistent. The "device default" theme always shows dark. The desktop project page uses a navy palette, while other pages are teal-black. |
| Dashboard performance | One login made 60 API calls and moved about 1.7 MB. Every project's full task list is loaded, and the dashboard is drawn more than once. |
| Personal tasks | The form and conflict handling are good. A rejected save is silent, and the list has no sorting choice or undo. |
| Project management | The structure, Gantt chart and activity log are strong. Project cards show no progress, and each edit reloads the whole project. |
| Task assignment | "Sent" lists tasks the user created, not tasks they assigned. |
| Team management | Invitation consent and roles are sound. The activity list shows "User 1" instead of a name, and Gregorian dates. |
| Work calendar | Works at every size tested. It does not show official holidays, and the date picker's lunar holidays cover 1405 only. |
| Reports | Filters and CSV export are good. Focus time spent on project tasks is left out. |
| Pomodoro | The timer is solid. The end alert needs the app to stay open. |
| Activity time tracking | Not built. Only the [Phase 6 proposal](../PHASE_6_TIME_TRACKING_PROPOSAL.md) exists. |
| Workflow | Custom statuses work. The older "Processes" area is basic and hidden in a collapsed section. |
| Team chat | Complete, with careful permission checks. Messages send no push notification. |
| Notifications | The weakest area. Rows have no task names, there is no "mark all read", and the badge does not refresh on a timer. |
| Settings | Well organised. There is no direct password change and no list of signed-in devices. |
| Security and access | The basics are good: hashed session tokens, login limits and server-side access checks. Improvements are in P2-9. |
| Database and API | Main tables are indexed. Unexpected errors are not logged, and some lists run several queries per project. |
| Loading speed | 43 style, script and font requests. The font comes from Google, so it can be slow or missing offline. |
| Data synchronization | Conflicting edits are detected and can be reviewed. Failed saves are not shown to the user. |
| Screen sizes | No sideways scrolling at the four widths tested. Some calendar targets on phones are small. |
| Incomplete features | Time tracking is not built. Migrations 006–010 and real-phone tests are still open in [TASKS.md](../TASKS.md). |
| Duplicate code and technical debt | `projects-ui.js` has 2,484 lines, `index.html` holds a large inline app, and `migrations/` contains older copies that differ from `database/`. |

## P1: Essential fixes

| # | Recommendation | Reason | Practical value | Complexity | Dependencies | Issue | Decision |
|---|---|---|---|---|---|---|---|
| P1-1 | Show and retry failed saves | A save over 2 MB is rejected, yet the light still says "connected" | Prevents unnoticed data loss | Low | None | [#15](https://github.com/seifan/tustask/issues/15) | |
| P1-2 | Send "task ready" to members who joined through a team | Direct members get it; team members do not | Work no longer stalls | Low | None | [#16](https://github.com/seifan/tustask/issues/16) | |
| P1-3 | Handle assignments when someone leaves a team | The person loses access but stays assigned | No tasks without a working owner | Medium | Question 1 above | [#17](https://github.com/seifan/tustask/issues/17) | |
| P1-4 | Log server errors | A safe logging function exists but is never called | Live faults can be diagnosed | Low | Host error log | [#18](https://github.com/seifan/tustask/issues/18) | |
| P1-5 | Add one dashboard summary call | Calls grow with each project | Faster start and lighter server load | Medium | New API action | [#19](https://github.com/seifan/tustask/issues/19) | |
| P1-6 | Update the holidays | Lunar holidays disappear on 1 Farvardin 1406 (21 March 2027) | Correct planning | Low | Verified 1406 list | [#20](https://github.com/seifan/tustask/issues/20) | |
| P1-7 | Fix the "device default" theme | It ignores a light device | The setting does what it says | Low | Owner's visual approval | [#21](https://github.com/seifan/tustask/issues/21) | |
| P1-8 | Finish the release checks | Migrations 006–010 and real-phone tests are still open | Safe release | Medium | Backup, host access, owner's approval | [TASKS.md](../TASKS.md) | |

## P2: User experience and useful features

| # | Recommendation | Reason | Practical value | Complexity | Dependencies | Decision |
|---|---|---|---|---|---|---|
| P2-1 | Rebuild the notification centre | Rows of the same type look identical, and task rows open a general list | Users see what changed and go straight to it | Medium | P1-2 | |
| P2-2 | Notify on comments and due-date changes | Neither notified the assignee in testing | Better teamwork | Low–medium | P2-1 | |
| P2-3 | Send push for assignments, mentions and messages | Push covers personal reminders only | People can respond without opening the app first | Medium | Push keys, cron job | |
| P2-4 | Store who assigned each task | It is read from notifications, which are deleted 90 days after creation once read | An accurate "Sent" list | Medium | Migration | |
| P2-5 | Add progress, status and filters to project cards | Cards show little beyond the name, category and deadline | Quick overview | Low | P1-5 | |
| P2-6 | Move username setup into Settings | It is a prompt inside "Processes", but invitations by name need it | Easier onboarding | Low | None | |
| P2-7 | Add sorting, undo and an archive to personal tasks | Order is by priority only, and finished tasks count toward the 2 MB limit | Faster daily use | Medium | A format older clients can still sync | |
| P2-8 | Host the font and bundle files at release | 43 requests and an outside font | Faster on weak networks | Low–medium | A release step for bundling | |
| P2-9 | Strengthen account security | There is no device list, direct password change or script policy | Safer accounts | Medium | Moving the inline script out, for the script policy | |
| P2-10 | Unify the interface | Two palettes, mixed priority names, browser `alert` and `prompt` boxes, small calendar targets on phones | More polished and accessible | Medium | Owner's design approval | |
| P2-11 | Split the large files gradually | A change in one area can break another | Safer development | High | Browser tests first | |

## P3: Advanced features and future development

| # | Recommendation | Reason | Practical value | Complexity | Dependencies | Decision |
|---|---|---|---|---|---|---|
| P3-1 | Build work time tracking (Phase 6) | Focus sessions are not editable work hours | Real effort per task and project | High | Owner's approval, migration | |
| P3-2 | Add workload and productivity reports | Reports count tasks, not effort | Better planning | Medium–high | P3-1 | |
| P3-3 | Add project templates and recurring project tasks | Only personal tasks repeat | Less repeated setup | Medium | Migration | |
| P3-4 | Add live updates | Chat checks every 3–10 seconds, and projects do not refresh themselves | Faster collaboration | High | Hosting that allows open connections | |
| P3-5 | Support offline project editing | Only personal tasks save changes offline | Work anywhere | High | Conflict rules | |
| P3-6 | Move files out of the database | Attachments and chat files enlarge every backup | Faster backups | Medium–high | Private storage | |
| P3-7 | Add external calendar sync, then AI assistance | Tasks stay inside TusTask | Fits existing habits | High | P3-1 for useful AI estimates | |

## Suggested order

1. P1-1, P1-2, P1-4, P1-6 and P1-7. They are small and independent.
2. P1-5 and P1-3.
3. P1-8 before release.
4. P2, starting with notifications.
