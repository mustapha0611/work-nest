# 07 — Membership exercises

Do these on a scratch branch so `main` stays clean.

```powershell
git switch -c practice/m5
npm run db:seed -w backend
npm run dev
```

The seed creates `demo@worknest.local` / `worknest-demo` and
`teammate@worknest.local` / `worknest-teammate`. The API listens on `:3000`, the app on `:4200`.

Revert each experiment before starting the next one.

## 1. See the 404/403 split

Two accounts are enough to see all three answers: member, member-with-too-low-a-role, and outsider.

**As the demo account**, create a workspace and add the teammate as `MEMBER`. Note the workspace id
from the URL.

**As the teammate**, call two endpoints. First sign in and keep the cookie:

```powershell
curl.exe -i -c teammate.txt -H "Content-Type: application/json" `
  -d '{"email":"teammate@worknest.local","password":"worknest-teammate"}' `
  http://localhost:3000/api/auth/login
```

Then read the workspace and try to add somebody:

```powershell
curl.exe -i -b teammate.txt http://localhost:3000/api/workspaces/<workspace-id>
curl.exe -i -b teammate.txt -H "Content-Type: application/json" `
  -d '{"email":"demo@worknest.local","role":"MEMBER"}' `
  http://localhost:3000/api/workspaces/<workspace-id>/members
```

**Expected:** `200` for the read; `403 FORBIDDEN` for the add, because the route requires `ADMIN`
and the teammate is a `MEMBER`.

Now make the teammate an outsider. While signed in as the teammate, create their own workspace and
note its id. Sign in as demo and request it:

```powershell
curl.exe -i -c demo.txt -H "Content-Type: application/json" `
  -d '{"email":"demo@worknest.local","password":"worknest-demo"}' `
  http://localhost:3000/api/auth/login
curl.exe -i -b demo.txt http://localhost:3000/api/workspaces/<teammate-workspace-id>
```

**Expected:** `404 WORKSPACE_NOT_FOUND`, even though the id is real.

**What to take away:** 404 means "missing **or** not yours". 403 means "you are inside, but your role
is too low". The API deliberately does not let an outsider distinguish the two 404 cases.

## 2. Hide a control, then bypass it

Two separate checks hide the role select: `canManage` (rank) and `canChangeRole` (more than one
grantable option). In
`frontend/src/app/features/workspaces/workspace-detail-page/workspace-detail-page.ts`, make both
permissive on your scratch branch:

- `canManage` returns `this.callerRole() !== null && !this.isCurrentUser(member)`.
- `canChangeRole` returns `this.canManage(member)`.
- `roleOptionsFor` returns `ROLE_ORDER.map(toRoleOption)`.

Reload the page as the teammate (a `MEMBER`). The select now renders on the demo owner's row. Choose
`ADMIN`.

**Expected:** the request is sent, the API answers `403 FORBIDDEN` (a `MEMBER` cannot manage an
`OWNER`), and the select snaps back to `OWNER` with the mapped message. The database is unchanged.

Revert the edit.

**What to take away:** hiding a control is UX. The route gate and the service are the security
boundary, which is why the client can be wrong without becoming dangerous. Note that changing only
`canManage` is not enough: the second check exists precisely so a one-option select never appears.

## 3. Break the member ordering

In `backend/src/modules/workspaces/workspaces.service.ts`, change the member query from

```ts
orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
```

to

```ts
orderBy: { createdAt: 'asc' },
```

Then run:

```powershell
npm run test:db -w backend
```

Read which cases fail, then restore the original line and re-run. At least the "owner first" and
"role rank, then join date" tests should fail.

**What to take away:** the API order is part of the contract, not an accident of the current data.
The frontend appends and re-sorts new rows to match it, and the tests pin it.

## 4. Walk the last-owner invariant

Using the UI as the demo account:

1. Create a fresh workspace. You are its sole `OWNER`. The **Leave workspace** button is absent.
2. Call the leave endpoint directly, using the id and your demo cookie:
   `DELETE /api/workspaces/<id>/members/<your-user-id>`.
   **Expected:** `409 LAST_OWNER`. Get your id from
   `curl.exe -s -b demo.txt http://localhost:3000/api/auth/me`.
3. Add the teammate as `OWNER`. Both owners can now see **Leave workspace**.
4. Try to change your own role through the API while you are still an owner:

   ```powershell
   curl.exe -i -b demo.txt -X PATCH -H "Content-Type: application/json" `
     -d '{"role":"ADMIN"}' `
     http://localhost:3000/api/workspaces/<workspace-id>/members/<your-user-id>
   ```

   **Expected:** `403 FORBIDDEN`, because self role changes are always refused.

5. Leave. You are redirected to the list and the workspace disappears from your list.
6. Sign in as the teammate. They are now the sole owner, so **Leave workspace** is gone again.

**What to take away:** the invariant is enforced where the removal happens, not only in the button
that is hidden. Promotion is the supported way to hand over ownership.

---

## Review questions

1. The membership gate checks "does the row exist" before "is the role high enough". Why does that
   order produce the 404/403 split, and what would change if it were reversed?
2. Handlers read `req.membership.role` instead of querying the membership row again. What makes that
   safe, and what would make it unsafe?
3. An `ADMIN` may remove a `MEMBER` but may not promote one. Explain both refusals using
   `canManageMember` and `canGrantRole` rather than a table.
4. Why is a self role change a `403` instead of a valid ownership transfer? What flow would make the
   `409 LAST_OWNER` demotion guard reachable?
5. What exactly is non-atomic in the last-owner count-then-write, and what evidence would justify a
   database-level guard?
6. `USER_NOT_FOUND` and `WORKSPACE_NOT_FOUND` are both 404. Why must the frontend distinguish them
   by code rather than status?
7. The add-member service checks the grant rule before looking up the email. What attack does that
   ordering prevent?
8. Why are the workspace row and its first `OWNER` membership written in one transaction? Name the
   broken state a non-transactional version could leave behind.
9. Write the test you would add for this bug: "a `MEMBER` can read another workspace's member list by
   changing the id in the URL." Which endpoint, status, and assertion would prove the fix?

---

## How to check your own work

Before calling an experiment finished:

```powershell
git status
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:db -w backend
```

`git status` must show only the scratch change you intended. Revert it before the next exercise.
