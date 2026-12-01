-- Self-service account deletion (edge function `delete-own-account`, required by Google Play).
--
-- Deleting an auth user cascades to `profiles` and from there to memberships, legal
-- acceptances, personal annotations, playlists etc. Two foreign keys still used
-- ON DELETE RESTRICT on organization data that should outlive the person who created it,
-- which made any user who ever created an invite or marked an absence impossible to delete
-- (this also affected `platform-delete-user`). They now keep the row and drop the author.
--
-- `platform_audit_log.actor_user_id` stays RESTRICT on purpose: the audit trail must keep its
-- actor, so platform admins cannot delete themselves (the edge function refuses with
-- `platform_admin`).

ALTER TABLE group_invites
  ALTER COLUMN created_by_user_id DROP NOT NULL,
  DROP CONSTRAINT group_invites_created_by_user_id_fkey,
  ADD CONSTRAINT group_invites_created_by_user_id_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES profiles (id) ON DELETE SET NULL;

ALTER TABLE event_absences
  ALTER COLUMN marked_by DROP NOT NULL,
  DROP CONSTRAINT event_absences_marked_by_fkey,
  ADD CONSTRAINT event_absences_marked_by_fkey
    FOREIGN KEY (marked_by) REFERENCES profiles (id) ON DELETE SET NULL;
