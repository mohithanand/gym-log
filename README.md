# Gym log

A simple workout and water tracker that runs as an installable app on your phone.

- **App:** a static site on GitHub Pages (`index.html`, `app.js`). Add it to your Pixel's home screen and it opens like a normal app.
- **Data:** Supabase (free Postgres). Row-level security makes sure only your signed-in account can read or write it, and you can browse everything in the Supabase dashboard.
- **Reminders:** a scheduled GitHub Actions workflow sends pushes to the **ntfy** Android app:
  - **6:49 PM IST, daily gym check-in.** If nothing is logged yet, it asks whether you're going to the gym. If you've already logged, it sends the day's summary.
  - **Water, every 2 hours from 8 AM to 10 PM IST,** with your progress toward the daily goal.

Everything here fits in the free tiers.

---

## 1. Supabase (about 5 min)

1. Create a free project at <https://supabase.com>.
2. **SQL Editor → New query**: paste in `supabase/schema.sql` and click **Run**.
3. **Authentication → Users → Add user → Create new user**: enter your email and a password, and tick **Auto confirm user**.
4. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up", so nobody else can create an account.
5. **Project Settings → API Keys** (on older projects, **API**). Copy:
   - the **Project URL** and the **publishable / anon** key into `config.js`
   - the **secret / service_role** key. Use it only in step 4 below, and **never put it in the repo.**

## 2. GitHub Pages

1. Create a **public** repo, e.g. `gym-log`, and push this folder to it:
   ```bash
   git init && git add . && git commit -m "Gym log"
   git branch -M main
   git remote add origin https://github.com/<you>/gym-log.git
   git push -u origin main
   ```
2. In the repo, go to **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, then **main** and **/ (root)**, and save.
3. After a minute the app is live at `https://<you>.github.io/gym-log/`.

## 3. ntfy on your Phone

1. Install **ntfy** from the Play Store.
2. Tap **+**, then subscribe to a long, random topic name, e.g. `gymlog-7f3k9q323dsf23`.
   Anyone who knows the topic name can read its messages, so keep it hard to guess.

## 4. Repo secrets for the reminders

In the repo, go to **Settings → Secrets and variables → Actions**.

**Secrets** tab, then **New repository secret**:

| Name | Value |
|---|---|
| `SUPABASE_URL` | your Project URL |
| `SUPABASE_SERVICE_KEY` | the **secret / service_role** key |
| `NTFY_TOPIC` | your ntfy topic name |

**Variables** tab, then **New repository variable**:

| Name | Value |
|---|---|
| `APP_URL` | `https://<you>.github.io/gym-log/` (tapping a notification opens the app) |

To test: go to **Actions → Reminders → Run workflow**, pick `water` or `checkin`, and your phone should buzz within a few seconds.

## 5. Install on the Pixel

Open the app URL in Chrome, sign in, then tap **⋮ → Add to Home screen** (or **Install app**).

---

## Good to know

- **Changing reminder times:** edit the two `cron:` lines in `.github/workflows/reminders.yml`. They're in **UTC** (IST = UTC + 5:30). If you change the check-in line, update the same string in the `MODE:` line below it.
- **Timing:** GitHub sometimes runs scheduled jobs a few minutes late. That's normal.
- **60-day rule:** GitHub pauses scheduled workflows in a public repo after 60 days with no commits. You'll get an email; click **Enable workflow** in the Actions tab, or push any small commit.
- **Supabase pausing:** free projects that sit idle for a week get paused. The reminders query the database several times a day, which should keep it active. If it ever pauses, click **Restore** in the dashboard.
- **Browsing your data:** in Supabase, go to **Table Editor → days**. There's one row per day, with exercises stored as JSON.
- **Offline:** the app itself opens offline, but saving needs a connection.
