# 14 — Exercises

These follow [14-e2e-and-ci.md](14-e2e-and-ci.md). Work in a scratch branch and undo the experiments
afterwards. Nothing here is a required feature.

## 1. Watch a browser test fail, then read the evidence

Temporarily change one assertion in `e2e/smoke.spec.ts` (for example, expect the wrong heading):

```powershell
npm run e2e
```

- Which project ran first (`setup` or `chromium`)?
- How many tests failed, and did a retry happen?
- Open `playwright-report/index.html`. Find the failing step, the screenshot and the trace.
- In the trace, locate the actual network request. What status did the API return?

Revert the change. The point is not the failure; it is that the report answers "what did the browser
see?" without a second run.

## 2. Prove the database guard is real

Point the browser suite at a database whose name does not end in `_test`:

```powershell
$env:E2E_DATABASE_URL = 'postgresql://worknest:worknest_dev_only@localhost:5432/worknest?schema=public'
npm run e2e:db
"exit: $LASTEXITCODE"
Remove-Item Env:E2E_DATABASE_URL
```

- What did the script print, and what was the exit code?
- Did it connect to the database before refusing?
- Why is this a better failure than a warning?

Do the same with `TEST_DATABASE_URL` and `npm run test:db -w backend`.

## 3. Show that the unit suite needs no database

Stop Docker (or leave it running — either works):

```powershell
$env:DATABASE_URL = 'postgresql://worknest:worknest_ci_only@127.0.0.1:59999/worknest_ci_generate_only?schema=public'
npm run test -w backend
"exit: $LASTEXITCODE"
Remove-Item Env:DATABASE_URL
```

- Why does this pass even though the URL points at a closed port?
- Which test used to break this property, and where did it move?
- What does `npm run test:db` do differently?

## 4. Inspect the saved session

After `npm run e2e`, open `e2e/.auth/demo.json`.

- Is the session token visible? Where does it live?
- Why can every journey reuse it without signing in again?
- Delete `e2e/.auth/` and run `npx playwright test e2e/auth.spec.ts`. Which project ran because of the
  dependency?

Do not commit the file. Check `.gitignore` and `.prettierignore`.

## 5. Count the sign-in budget

Run the full suite twice in a row:

```powershell
npm run e2e
npm run e2e
```

- How many successful `demo` sign-ins happen per run? Read `e2e/support/auth.setup.ts` and the spec
  files that call the login form.
- The limiter allows five per account per 15 minutes. How much headroom is left?
- What would you change before adding a third journey that signs in as `demo`?

## 6. Break the CI environment locally

Reproduce the two real CI failures without GitHub:

```powershell
# 1. No DATABASE_URL and no .env
Rename-Item backend/.env backend/.env.bak -ErrorAction SilentlyContinue
npm run db:generate -w backend
"generate exit: $LASTEXITCODE"
Rename-Item backend/.env.bak backend/.env -ErrorAction SilentlyContinue

# 2. A unit test against an unreachable database
$env:DATABASE_URL = 'postgresql://worknest:x@127.0.0.1:59999/nope?schema=public'
npm run test -w backend
"unit exit: $LASTEXITCODE"
Remove-Item Env:DATABASE_URL
```

- Which command failed, and with which message?
- Why does the first failure happen even for `generate`, which does not connect?
- Why does the second command now pass?

## 7. Read the workflow as three questions

Open `.github/workflows/ci.yml` and answer without running anything:

1. What does the Quality job need that the Database job does not?
2. Which job creates `worknest_e2e_test`, and which file does it use?
3. What exactly is uploaded when a run fails, and for how long?
4. Which triggers start the workflow, and what happens to an older run on the same branch?

Then open the Actions tab (or `gh run view`). Find the green run, then the two failed runs. Compare
the failed step names. Which failure was a configuration problem and which was a test-design problem?
