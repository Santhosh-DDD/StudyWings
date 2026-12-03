# StudyWings — manual test checklist

Run against the deployed application before each release. **Tick a box only after you have actually performed the check**; leave it empty or write "not tested" otherwise. Record the date, environment URL and tester at the top of each run.

| Run date | Environment URL | Tester | Build / commit |
|---|---|---|---|
| | | | |

## Test accounts

Use four accounts created for testing (never real student data): **Student A**, **Student B**, **Contributor C** (approved), **Admin D**. Keep their credentials in your password manager, not in this file.

## 1. Public pages (signed out)

- [ ] Home loads: hero heading, departments, popular subjects (real data or an empty state, no invented numbers), feature cards, footer.
- [ ] About and Contact load; Contact form validates fields and saves a message (check `contact_messages` in Supabase).
- [ ] Contact form refuses a 4th message from the same email within an hour.
- [ ] Departments → department → semester → subject → unit navigation works; breadcrumbs link back.
- [ ] Browse filters (department … unit, type) update the URL; refreshing the page keeps the filters.
- [ ] Search by subject code and by a topic word shows debounced results; keyboard selection works.
- [ ] Opening a resource signed out asks the user to sign in; no PDF is shown.
- [ ] Unknown routes show the Not found page; deep links load directly (SPA rewrite).

## 2. Accounts

- [ ] Register as a student → profile role is `student`.
- [ ] Register as a contributor applicant → role stays `student`, a `pending` contributor request exists, the UI shows "pending".
- [ ] Email confirmation (if enabled), login, logout.
- [ ] Forgot password sends an email; the link opens Reset password and the new password works.
- [ ] Signed-out visit to `/dashboard`, `/contributor`, `/admin` redirects to login and back after sign-in.

## 3. Student (Student A)

- [ ] Dashboard shows recently viewed, quick links and profile summary from real data.
- [ ] Profile: name can be changed; role cannot.
- [ ] Resource view: PDF renders; page navigation, zoom, fit-to-width and fullscreen work.
- [ ] Download works when allowed; for a view-only resource the button is absent **and** the `resource-access` function refuses `mode: "download"`.
- [ ] Opening resources adds them to Recently viewed; only the latest 20 are kept; Clear history works.
- [ ] Bookmark and unbookmark a subject, a resource and an AI question; all persist after reload.
- [ ] Report a resource, a syllabus and an AI question; a second open report on the same item is refused with a clear message; My reports lists them.
- [ ] Student cannot open `/contributor/*` or `/admin/*` routes.

## 4. AI practice

- [ ] Practice: choose unit, question type and count; questions show topic, difficulty and an "AI-generated" label; model answer toggles.
- [ ] Every question's topic is one of the unit's topics.
- [ ] Same unit/type/count a second time returns cached questions without using quota.
- [ ] Changing a unit's topics produces fresh questions (cache invalidated).
- [ ] A unit without topics shows the "no topics" message.
- [ ] After the daily limit, the next request shows the quota message (HTTP 429) and the remaining count is 0.
- [ ] Remaining quota shown matches the server after a reload.

## 5. Contributor (Contributor C)

- [ ] Upload a valid PDF with cascading selectors; progress shows; submission appears as Pending.
- [ ] A non-PDF file and a file over the size limit are rejected with clear messages.
- [ ] Uploading the same file twice is refused.
- [ ] Pending upload is not visible to Student A anywhere.
- [ ] Rejected submission shows the reason; edit and resubmit returns it to Pending.
- [ ] Contributor dashboard counts match the database.

## 6. Admin (Admin D)

- [ ] Create department, regulation, semester, subject, units and ordered topics; duplicates are refused; deletes ask for confirmation.
- [ ] Each catalog change appears in `admin_audit_logs`.
- [ ] Approve a submission → it appears to students. Reject one with a reason → contributor sees the reason.
- [ ] Edit a pending submission as the contributor while the admin queue is open; approving it is refused ("changed while you were reviewing").
- [ ] Resources: toggle download, soft-delete (with confirmation) and restore. Storage health reports no problems.
- [ ] Reports: filter by status/type/reason, open the target, resolve and dismiss with a note; the student sees the new status and note.
- [ ] Users: search, change a role, approve and reject a contributor request, deactivate and reactivate; each action is audited; the last active admin cannot be demoted.
- [ ] Dashboard counts match the database; AI usage shows 30 days, top users and cache hits.
- [ ] Settings: change the AI daily limit and max upload size; invalid values are refused.

## 7. Security (use direct API requests, not only the UI)

Use the anon key plus a student's access token with the Supabase REST API or `supabase-js` in a script.

- [ ] Student cannot select `resource_submissions` of other users, pending/rejected resources' files, or other users' bookmarks, reports, recently viewed or profiles.
- [ ] Student `update profiles set role = 'admin'` on their own row fails.
- [ ] Student calls to `approve_submission`, `reject_submission`, `admin_set_user_role`, `review_contributor_request`, `admin_stats` fail with "not authorized".
- [ ] Contributor cannot upload into another user's `pending/<id>/` folder or overwrite an existing object.
- [ ] Student cannot create a signed URL for any object in the `resources` bucket directly.
- [ ] `generate-questions` and `resource-access` reject requests with no or invalid JWT (401) and malformed bodies (400).
- [ ] No service-role or Anthropic key appears in the built JavaScript (search the deployed bundle).

## 8. Responsive and accessibility

Check at 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px, plus phone landscape.

- [ ] No horizontal scrolling, clipped text or overlapping controls on Home, SubjectDetail, ResourceView, UploadResource, PendingApprovals, Practice, Bookmarks and Admin dashboard.
- [ ] Mobile navigation menu opens, closes with Escape and traps focus; sidebar works on tablet and desktop.
- [ ] Dialogs and forms fit a 375 px screen; PDF toolbar wraps and remains usable.
- [ ] Keyboard only: every control reachable with a visible focus ring; dialogs return focus when closed.
- [ ] Form fields have labels; errors are announced; text contrast is sufficient.

## 9. Production smoke test (after each deploy)

- [ ] Site loads over HTTPS on the production domain; deep link refresh works.
- [ ] Sign-in, password reset email link points to the production domain.
- [ ] One PDF opens and one AI generation succeeds.
- [ ] Browser console shows no errors on Home, a subject page and a resource page.
