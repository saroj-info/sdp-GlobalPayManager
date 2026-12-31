# Setting up payroll on Replit

What **you** do by hand, so that Payroll AU runs and the main app can reach it. Replit Agent writes the code; it cannot choose the region, enter your secrets or connect your domain for you.

**Dev first.** Do everything in Dev, and repeat this guide for Prod only when Dev works and the steps you need are finished. For Dev, Claude in your browser can do most of the clicking: give it [payroll-dev-setup-for-claude.md](payroll-dev-setup-for-claude.md).

| In this guide | Dev | Prod, later |
|---|---|---|
| Main project | `GlobalPayManager-Dev` | `GlobalPayManager-Prod` |
| `sdp-payroll-au` | `GlobalPayManager-Payroll-Dev` | `GlobalPayManager-Payroll-Prod` |
| Address of payroll | The one Replit gives | `payroll-au.sdpglobalpay.com` |
| `MAIN_APP_URL` | The published address of the Dev website | `https://sdpglobalpay.com` |
| Keys | From one run of `payroll:keys` | From **another** run; never reuse the Dev keys |
| Data | Invented people only | Real people |

Replit Agent writes code only in `GlobalPayManager-Dev`. Prod receives the finished code from GitHub.

The rest of this guide shows the Prod values. Follow the order. Part A can start today. Parts B to F come after Replit has finished **step 2** of [the build document](../plans/payroll-build.md), because the commands below exist only then.

You end up with two Replit projects from the same GitHub repository:

| | Main project (you have it) | `sdp-payroll-au` (new) |
|---|---|---|
| Runs | The website and login | Payroll only |
| Address | `sdpglobalpay.com` | `payroll-au.sdpglobalpay.com` |
| Database | The one you have | A new one, in Australia |

## A. Before you begin

1. Check your Replit plan. Choosing a region needs Core, Pro or Enterprise.
2. Get the answer from your lawyer: which worker details must stay in Australia?
3. Make sure you can change the DNS records of `sdpglobalpay.com`.
4. In the main project, paste the prompts from part 10 of the build document: first "read and plan", then step 1, then step 2.
5. After step 1, run `npm run db:push` in the main project's Shell. Read what it wants to change. Stop if it wants to delete anything.
6. When step 2 is finished, push the code from the main project to GitHub.

## B. Make the keys

1. In the Shell of the main project run:

```bash
npm run payroll:keys
```

2. It shows three values, once. Save them in a password manager. Do not put them in a chat, an email or a file in the project.

| Value | Goes to |
|---|---|
| `PAYROLL_PASS_PRIVATE_KEY` | Main project only |
| `PAYROLL_PASS_PUBLIC_KEY` | Payroll project only |
| `PAYROLL_ENCRYPTION_KEY` | Payroll project only. **If you lose it, all encrypted worker details are lost** |

## C. Create the payroll project

1. In Replit, import the same GitHub repository again and name the project `sdp-payroll-au`. Replit's help pages do not say whether one repository can be used twice, so try this early. If it is refused, make a second GitHub repository that is a copy and keep it up to date from the first.
2. Open **Database** and add PostgreSQL if the project has none. This is the development database, and it may be outside Australia: **invented data only**.
3. Open **Secrets** and add these. `DATABASE_URL` is set by Replit.

| Secret | Value |
|---|---|
| `SERVICE` | `payroll` |
| `REGION` | `au` |
| `PAYROLL_PASS_PUBLIC_KEY` | from part B |
| `PAYROLL_ENCRYPTION_KEY` | from part B |
| `MAIN_APP_URL` | `https://sdpglobalpay.com`, and add `,https://www.sdpglobalpay.com` if people use that address too |

   Do not copy any other secret from the main project, above all not `JWT_SECRET` or the main `DATABASE_URL`. Payroll refuses to start when it finds a secret of the main app.
4. In the Shell run:

```bash
npm run payroll:db:push
```

5. Then run:

```bash
npm run payroll:dev
```

   Wait for `[payroll-au] serving on port`, then stop it with Ctrl+C. This also writes the first row into the database. Replit creates the live database only when the development database holds data, so do not skip it. Do not use the Run button here: it starts the main app.

## D. Publish it in Australia

1. Open **Publishing → Advanced settings → Geography** and choose **Australia**. **You can never change this later.** Check it twice.
2. In the same place open **Deployment secrets** and check that the five secrets of part C are there. Add those that are missing. Do not enter the development `DATABASE_URL` there; Replit connects the live database.
3. Publish. Replit shows the table changes for the live database; approve them only when they add tables and delete nothing.
4. Check that the published project shows Australia for the app **and** the database. One Replit help page still says that all apps run in the United States, so do not rely on the setting alone. If it does not show Australia, stop and ask Replit support. Do not enter real data.
5. Open **Database → Production → Settings**. Check that point-in-time recovery is on, and turn on scheduled backups, which are off at first.
6. Open **Domains → Use a domain you already own** and enter `payroll-au.sdpglobalpay.com`. Add the A record and the TXT record that Replit shows at your DNS provider, and leave them there for good. Do not change the existing records.
7. Open `https://payroll-au.sdpglobalpay.com/health`. It must show the region `au` and the status `ok`.
8. Give access to this project only to the people who need it.

## E. Connect the main app

1. In the **main** project add two secrets, in Secrets and in the published app's secrets:

| Secret | Value |
|---|---|
| `PAYROLL_PASS_PRIVATE_KEY` | from part B |
| `PAYROLL_AU_URL` | `https://payroll-au.sdpglobalpay.com` |

2. Do **not** add `SERVICE` to the main project.
3. Publish the main project again.

## F. Check that it works

| Sign in as | You should see |
|---|---|
| SDP user with two-factor on | "Payroll" in the menu, and the page shows "Connected" |
| SDP user without two-factor | A message to turn it on |
| Business user or worker | No Payroll in the menu |

Contracts, timesheets and invoices must work as before.

## If something is wrong

| What you see | Look at |
|---|---|
| `/health` does not open | The DNS records, then the logs of the payroll project |
| "Payroll cannot start" in the logs | The secret named in the message |
| No Payroll in the menu | The two secrets in the **published** main app; publish again |
| "Payroll session has ended" every time | The public and private key are not from the same run of `payroll:keys` |
| "This website may not use payroll", or a CORS error | `MAIN_APP_URL` must be exactly the address in your browser |
| The payroll address shows the website | `SERVICE` is missing in the published payroll project |

## After every later step

1. Replit Agent works **only in the main project**. Push from there to GitHub, then pull in `sdp-payroll-au`.
2. When Replit says the payroll tables changed, run `npm run payroll:db:push` in `sdp-payroll-au`. When it says the main tables changed, run `npm run db:push` in the main project. Never swap them.
3. Publish payroll first, then the main app.
4. Stop when Replit warns about data loss.
5. Enter real worker details only in the live website, and only after the lawyer has answered and Replit has confirmed in writing where backups and logs are kept.

Replit's own pages: [region](https://docs.replit.com/features/publishing/project-geography.md) · [development and live database](https://docs.replit.com/features/data-and-storage/development-and-production.md) · [backups](https://docs.replit.com/features/data-and-storage/data-recovery.md) · [secrets](https://docs.replit.com/core-concepts/project-editor/app-setup/secrets.md) · [domains](https://docs.replit.com/features/publishing/custom-domains.md)
