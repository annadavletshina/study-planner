# Study Planner

A dark, focused planner for studying and work: plan the day and week, time study sessions, keep each module's resources in one place, and tick work off in small pieces.

## Open it

- **Online:** the GitHub Pages link for this repo (Settings > Pages shows it).
- **Offline:** double-click `index.html`. No install, no build step.

Data saved in one of these does not appear in the other (the browser keeps them apart). Pick one to use day to day, and use Export / Import to move data between them.

## What it does

| View | For |
|---|---|
| **Today** | Today's plan (drag to reorder), quick add, time studied per module, the next deadlines, unfinished tasks carried over from earlier days |
| **Week** | Seven day columns. Drag tasks from the Unplanned tray onto a day. Each day shows planned time and time actually studied |
| **Projects** | A card per module, assignment or work project, with a progress ring and a bar per stage. Inside: tasks, subtasks, resources (links) and notes |
| **Deadlines** | Everything with a due date, Study and Work together, overdue pinned at the top, with a notes box on each |
| **Stats** | Last 14 days, this week by module, streak, and the session log (click a session to fix it, or add one by hand) |

**Templates** for a new project: Revision module (Content, then Example problems, then Past papers; paste your topic list), Lab report, Coding assignment, Work project, Blank.

**Timer** (top bar): pick a task, choose Pomodoro or Stopwatch, press Start, or press ▶ on any task. It keeps running through a refresh. Only focus time is logged. **Focus** opens a full-screen view with the subtasks to tick.

**Study / Work** switch in the sidebar filters every view.

### Keyboard

| Key | Does |
|---|---|
| N | New task (in the current project, or for today) |
| Space | Start or pause the timer |
| F | Focus mode on or off |
| Esc | Close a dialog or focus mode |

## Your data

Everything is saved in your browser's local storage, on this computer only. Nothing is sent anywhere and nothing is stored in this repo.

- **Export backup** (sidebar) downloads `planner-backup-YYYY-MM-DD.json`. A banner reminds you if it has been more than a week.
- **Import backup** replaces what is in the browser with a backup file.
- Clearing your browser's site data for this page deletes the planner. Export first.

## Files

```
index.html          page shell
css/styles.css      dark theme
js/util.js          dates, formatting
js/store.js         data model, saving, export/import
js/templates.js     project templates
js/ui.js            icons, dialogs, task rows, drag and drop
js/modals.js        the forms
js/timer.js         pomodoro / stopwatch, focus mode
js/views/*.js       Today, Week, Projects, Deadlines, Stats
js/app.js           routing and button wiring
```

Plain HTML, CSS and JavaScript with no libraries, so editing a file and refreshing is the whole workflow.

## Updating the online version

```
git add -A
git commit -m "Describe the change"
git push
```

GitHub Pages republishes within a minute or two.
