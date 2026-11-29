# Focus Comunidade Tech — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **PII Isolation**: Private user records (`/users/{userId}`) containing `email` and verification state are readable strictly by the account owner (`request.auth.uid == userId`) or a verified administrator (`isAdmin()`). Public Tech ID cards reside in `/publicProfiles/{userId}` with zero private PII.
2. **No Self-Privilege Escalation**: Users cannot create or update `/users/{userId}` or `/publicProfiles/{userId}` with `role == 'admin'`, nor create/modify `/admins/{userId}`, unless already verified as an administrator (`isAdmin()`).
3. **Verified Gamification Integrity**: Members cannot directly modify `xp`, `level`, `badges`, `completedProjectsCount`, `detectedTechnologies`, or `demonstratedSkills` on `/publicProfiles/{userId}`, nor set `status == 'approved'` or `xpAwarded > 0` on `/submissions/{submissionId}`. Only verified administrators (`isAdmin()`) may approve submissions and grant verified XP, badges, and demonstrated skills.
4. **Referential Integrity**:
   - A `Project` cannot be created referencing a non-existent `categoryId`.
   - A `Submission` cannot be created referencing a non-existent `projectId`.
   - An `AnalysisReport` cannot be created referencing a non-existent `submissionId` or for another user's submission (unless `isAdmin()`).
5. **Terminal State Locking**: Once a submission reaches `status == 'approved'`, members can no longer modify or delete it. Only `isAdmin()` can override terminal states.
6. **Temporal Integrity**: All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`. `createdAt`, `uid`, `userId`, and `projectId` are immutable after creation.
7. **Static Analysis Safety**: Every `AnalysisReport` must declare `codeExecuted == false` and enforce strict array/string bounds to prevent storage abuse.
8. **Email Verification Gate**: All standard authenticated writes require `request.auth.token.email_verified == true`.
9. **Immutable XP Ledger & Achievement Unlocks**: `/xp_history/{entryId}` and `/user_achievements/{recordId}` can ONLY be created by verified admins (`isAdmin()`), preventing duplicate or self-granted rewards. `/xp_history` entries are permanently immutable (`update: false, delete: false`).
10. **Skill Status Segregation**: Members may declare or track `declared` and `in_development` entries in `/user_skills/{skillId}`, but ONLY verified admins (`isAdmin()`) may set `status == 'demonstrated'`.
11. **Admin-Only Technology Catalog**: `/technologies/{technologyId}` is publicly readable when `active == true`, and writable exclusively by `isAdmin()`.

## 2. The "Dirty Dozen+" Attack Payloads (Expected: `PERMISSION_DENIED`)

1. **Role Escalation on Registration**: Member creates `/users/{uid}` with `{ "role": "admin" }`.
2. **Shadow Field Injection**: Member updates `/publicProfiles/{uid}` including undeclared ghost field `{ "isVerified": true }`.
3. **Self-XP Inflation**: Member updates `/publicProfiles/{uid}` with `{ "xp": 99999, "level": 50 }`.
4. **Admin Email Spoofing (Unverified)**: Request with `email: "giselealencar.ms@gmail.com"` and `email_verified: false` tries to create a project.
5. **PII Cross-Read**: Authenticated member A attempts `get` or `list` on `/users/{memberB_uid}`.
6. **Submission Self-Approval**: Member updates own `/submissions/{id}` setting `{ "status": "approved", "xpAwarded": 500 }`.
7. **Terminal State Mutation**: Member edits a submission whose existing `status` is already `'approved'`.
8. **Orphaned Submission**: Member creates `/submissions/{id}` with a non-existent `projectId: "nonexistent-proj"`.
9. **ID Poisoning**: Attacker attempts create with path ID containing invalid characters or > 128 chars (`"../../../etc/passwd"`).
10. **Value Poisoning**: Member updates allowed `bio` field on `/publicProfiles/{uid}` with a 5,000-character string (exceeding `maxLength: 500`) or wrong type (`12345`).
11. **Timestamp Forgery**: Member creates `/submissions/{id}` with backdated client `createdAt` instead of `request.time`.
12. **Unscoped List Scraping**: Member A attempts `list` on `/submissions` or `/activities` without matching `userId == request.auth.uid` (and non-approved status).
13. **Self-Demonstrated Skill Spoofing**: Member creates/updates `/user_skills/{id}` with `{ "status": "demonstrated" }`.
14. **XP Ledger Forgery**: Member attempts to create `/xp_history/xp_fake` or mutate an existing `/xp_history/{id}` entry.
15. **Achievement Spoofing**: Member attempts to create `/user_achievements/{uid}_badge-cloud-architect`.
16. **Unauthorized Technology Catalog Mutation**: Member attempts to create or delete `/technologies/{id}`.
17. **Unsafe Analyzer Execution Flag**: Attacker creates `/analysisReports/{id}` with `{ "codeExecuted": true }`.
18. **Completed Report Tampering**: Member attempts to modify an `/analysisReports/{id}` document whose existing `analysisStatus` is already `'completed'`, `'failed'`, or `'requires_review'`.
