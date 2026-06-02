-- ==========================================
-- BOOKS & FRIENDS — FULL MIGRATION + SEED
-- Run this in Supabase SQL Editor (New Query)
-- Safe to re-run: uses IF NOT EXISTS and DROP IF EXISTS
-- ==========================================

-- ==========================================
-- 1. EXTENSIONS
-- ==========================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ==========================================
-- 2. PROFILES TABLE
-- Note: id is NOT a FK to auth.users so seed data works freely.
-- Real users still get auto-created profiles via trigger below.
-- ==========================================
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

-- Drop old FK if it exists (for those who ran the earlier schema)
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- ==========================================
-- 3. AUTO-CREATE PROFILE ON SIGNUP
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (new.id, COALESCE(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==========================================
-- 4. SESSIONS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  book_title text NOT NULL,
  book_author text NOT NULL,
  total_chapters int NOT NULL CHECK (total_chapters > 0),
  visibility text NOT NULL CHECK (visibility IN ('public', 'private')),
  invite_token uuid DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now()
);

-- ==========================================
-- 5. SESSION MEMBERS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS session_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at timestamptz DEFAULT now(),
  UNIQUE(session_id, user_id)
);

-- ==========================================
-- 6. PROGRESS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  chapters_read int NOT NULL DEFAULT 0 CHECK (chapters_read >= 0),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(session_id, user_id)
);

-- ==========================================
-- 7. DISCUSSION COMMENTS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS discussion_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (length(content) > 0),
  created_at timestamptz DEFAULT now()
);

-- ==========================================
-- 8. REACTIONS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES discussion_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(comment_id, user_id, emoji)
);

-- ==========================================
-- 9. ENABLE ROW LEVEL SECURITY
-- ==========================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE discussion_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reactions ENABLE ROW LEVEL SECURITY;

-- ==========================================
-- 10. DROP EXISTING POLICIES (so re-runs are clean)
-- ==========================================
DO $$
BEGIN
  -- profiles
  DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON profiles;
  DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
  
  -- sessions
  DROP POLICY IF EXISTS "Public sessions are viewable by everyone" ON sessions;
  DROP POLICY IF EXISTS "Private sessions viewable by members" ON sessions;
  DROP POLICY IF EXISTS "Hosts can update own sessions" ON sessions;
  DROP POLICY IF EXISTS "Authenticated users can create sessions" ON sessions;
  
  -- session_members
  DROP POLICY IF EXISTS "Members can view session members" ON session_members;
  DROP POLICY IF EXISTS "Anyone can join public sessions" ON session_members;
  
  -- progress
  DROP POLICY IF EXISTS "Members can view session progress" ON progress;
  DROP POLICY IF EXISTS "Users can update own progress" ON progress;
  
  -- discussion_comments
  DROP POLICY IF EXISTS "Members can view session comments" ON discussion_comments;
  DROP POLICY IF EXISTS "Members can insert comments" ON discussion_comments;
  DROP POLICY IF EXISTS "Users can delete own comments" ON discussion_comments;
  
  -- reactions
  DROP POLICY IF EXISTS "Members can view session reactions" ON reactions;
  DROP POLICY IF EXISTS "Users can manage own reactions" ON reactions;
END $$;

-- ==========================================
-- 11. HELPER FUNCTION (SECURITY DEFINER)
-- Prevents infinite recursion in RLS policies
-- ==========================================
CREATE OR REPLACE FUNCTION public.is_session_member(p_session_id uuid, p_user_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM session_members 
    WHERE session_id = p_session_id AND user_id = p_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- 12. RLS POLICIES
-- ==========================================

-- PROFILES
CREATE POLICY "Profiles are viewable by everyone"
  ON profiles FOR SELECT USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE USING (auth.uid() = id);

-- SESSIONS
CREATE POLICY "Public sessions are viewable by everyone"
  ON sessions FOR SELECT USING (visibility = 'public');

CREATE POLICY "Private sessions viewable by members"
  ON sessions FOR SELECT USING (
    visibility = 'private' AND EXISTS (
      SELECT 1 FROM session_members WHERE session_id = sessions.id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Hosts can update own sessions"
  ON sessions FOR UPDATE USING (auth.uid() = host_id);

CREATE POLICY "Authenticated users can create sessions"
  ON sessions FOR INSERT WITH CHECK (auth.uid() = host_id);

-- SESSION MEMBERS
CREATE POLICY "Members can view session members"
  ON session_members FOR SELECT USING (
    auth.uid() = user_id OR
    public.is_session_member(session_id, auth.uid())
  );

CREATE POLICY "Anyone can join public sessions"
  ON session_members FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM sessions WHERE id = session_id AND visibility = 'public'
    )
  );

-- PROGRESS
CREATE POLICY "Members can view session progress"
  ON progress FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM session_members WHERE session_id = progress.session_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own progress"
  ON progress FOR ALL USING (auth.uid() = user_id);

-- DISCUSSION COMMENTS
CREATE POLICY "Members can view session comments"
  ON discussion_comments FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM session_members WHERE session_id = discussion_comments.session_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Members can insert comments"
  ON discussion_comments FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM session_members WHERE session_id = discussion_comments.session_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete own comments"
  ON discussion_comments FOR DELETE USING (auth.uid() = user_id);

-- REACTIONS
CREATE POLICY "Members can view session reactions"
  ON reactions FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM discussion_comments dc
      JOIN session_members sm ON dc.session_id = sm.session_id
      WHERE dc.id = reactions.comment_id AND sm.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own reactions"
  ON reactions FOR ALL USING (auth.uid() = user_id);

-- ==========================================
-- 12. SEED DATA — PROFILES (8 demo users)
-- ==========================================
INSERT INTO profiles (id, username, created_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'alice_reads', now() - interval '10 days'),
  ('22222222-2222-2222-2222-222222222222', 'bob_the_builder', now() - interval '10 days'),
  ('33333333-3333-3333-3333-333333333333', 'charlie_chaplin', now() - interval '10 days'),
  ('44444444-4444-4444-4444-444444444444', 'diana_prince', now() - interval '10 days'),
  ('55555555-5555-5555-5555-555555555555', 'edward_snow', now() - interval '10 days'),
  ('66666666-6666-6666-6666-666666666666', 'fiona_apple', now() - interval '10 days'),
  ('77777777-7777-7777-7777-777777777777', 'george_martin', now() - interval '10 days'),
  ('88888888-8888-8888-8888-888888888888', 'harry_potter', now() - interval '10 days')
ON CONFLICT (id) DO NOTHING;

-- ==========================================
-- 13. SEED DATA — SESSIONS (10 sessions)
-- ==========================================
INSERT INTO sessions (id, host_id, book_title, book_author, total_chapters, visibility, invite_token, created_at) VALUES
  ('a0000000-a000-a000-a000-a00000000001', '11111111-1111-1111-1111-111111111111', 'The Great Gatsby', 'F. Scott Fitzgerald', 9, 'public', gen_random_uuid(), now() - interval '10 days'),
  ('a0000000-a000-a000-a000-a00000000002', '22222222-2222-2222-2222-222222222222', 'To Kill a Mockingbird', 'Harper Lee', 31, 'public', gen_random_uuid(), now() - interval '9 days'),
  ('a0000000-a000-a000-a000-a00000000003', '33333333-3333-3333-3333-333333333333', '1984', 'George Orwell', 24, 'public', gen_random_uuid(), now() - interval '8 days'),
  ('a0000000-a000-a000-a000-a00000000004', '44444444-4444-4444-4444-444444444444', 'Pride and Prejudice', 'Jane Austen', 61, 'public', gen_random_uuid(), now() - interval '7 days'),
  ('a0000000-a000-a000-a000-a00000000005', '55555555-5555-5555-5555-555555555555', 'The Catcher in the Rye', 'J.D. Salinger', 26, 'public', gen_random_uuid(), now() - interval '6 days'),
  ('a0000000-a000-a000-a000-a00000000006', '66666666-6666-6666-6666-666666666666', 'Moby Dick', 'Herman Melville', 135, 'private', 'b0000000-b000-b000-b000-b00000000006', now() - interval '5 days'),
  ('a0000000-a000-a000-a000-a00000000007', '77777777-7777-7777-7777-777777777777', 'Brave New World', 'Aldous Huxley', 18, 'public', gen_random_uuid(), now() - interval '4 days'),
  ('a0000000-a000-a000-a000-a00000000008', '88888888-8888-8888-8888-888888888888', 'The Hobbit', 'J.R.R. Tolkien', 19, 'public', gen_random_uuid(), now() - interval '3 days'),
  ('a0000000-a000-a000-a000-a00000000009', '11111111-1111-1111-1111-111111111111', 'Dune', 'Frank Herbert', 48, 'private', 'b0000000-b000-b000-b000-b00000000009', now() - interval '2 days'),
  ('a0000000-a000-a000-a000-a00000000010', '22222222-2222-2222-2222-222222222222', 'Foundation', 'Isaac Asimov', 27, 'public', gen_random_uuid(), now() - interval '1 days')
ON CONFLICT (id) DO NOTHING;

-- ==========================================
-- 14. SEED DATA — SESSION MEMBERS (33)
-- ==========================================
INSERT INTO session_members (id, session_id, user_id, joined_at) VALUES
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '11111111-1111-1111-1111-111111111111', now() - interval '10 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '22222222-2222-2222-2222-222222222222', now() - interval '9 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '33333333-3333-3333-3333-333333333333', now() - interval '8 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '44444444-4444-4444-4444-444444444444', now() - interval '7 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '22222222-2222-2222-2222-222222222222', now() - interval '9 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '33333333-3333-3333-3333-333333333333', now() - interval '8 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '55555555-5555-5555-5555-555555555555', now() - interval '7 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '66666666-6666-6666-6666-666666666666', now() - interval '6 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '77777777-7777-7777-7777-777777777777', now() - interval '5 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '33333333-3333-3333-3333-333333333333', now() - interval '8 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '44444444-4444-4444-4444-444444444444', now() - interval '7 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '55555555-5555-5555-5555-555555555555', now() - interval '6 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '66666666-6666-6666-6666-666666666666', now() - interval '5 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '77777777-7777-7777-7777-777777777777', now() - interval '4 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '88888888-8888-8888-8888-888888888888', now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '44444444-4444-4444-4444-444444444444', now() - interval '7 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '55555555-5555-5555-5555-555555555555', now() - interval '6 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '11111111-1111-1111-1111-111111111111', now() - interval '5 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '55555555-5555-5555-5555-555555555555', now() - interval '6 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '66666666-6666-6666-6666-666666666666', now() - interval '5 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '77777777-7777-7777-7777-777777777777', now() - interval '4 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '88888888-8888-8888-8888-888888888888', now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '66666666-6666-6666-6666-666666666666', now() - interval '5 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '11111111-1111-1111-1111-111111111111', now() - interval '4 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '22222222-2222-2222-2222-222222222222', now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '77777777-7777-7777-7777-777777777777', now() - interval '4 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '88888888-8888-8888-8888-888888888888', now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '11111111-1111-1111-1111-111111111111', now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '33333333-3333-3333-3333-333333333333', now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '44444444-4444-4444-4444-444444444444', now() - interval '12 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '88888888-8888-8888-8888-888888888888', now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '11111111-1111-1111-1111-111111111111', now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '22222222-2222-2222-2222-222222222222', now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '55555555-5555-5555-5555-555555555555', now() - interval '12 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '11111111-1111-1111-1111-111111111111', now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '44444444-4444-4444-4444-444444444444', now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '77777777-7777-7777-7777-777777777777', now() - interval '12 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '22222222-2222-2222-2222-222222222222', now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '33333333-3333-3333-3333-333333333333', now() - interval '20 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '55555555-5555-5555-5555-555555555555', now() - interval '18 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '66666666-6666-6666-6666-666666666666', now() - interval '16 hours'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '88888888-8888-8888-8888-888888888888', now() - interval '14 hours')
ON CONFLICT DO NOTHING;

-- ==========================================
-- 15. SEED DATA — PROGRESS (33 records)
-- ==========================================
INSERT INTO progress (id, session_id, user_id, chapters_read, updated_at) VALUES
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '11111111-1111-1111-1111-111111111111', 9, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '22222222-2222-2222-2222-222222222222', 5, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '33333333-3333-3333-3333-333333333333', 7, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000001', '44444444-4444-4444-4444-444444444444', 3, now() - interval '4 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '22222222-2222-2222-2222-222222222222', 31, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '33333333-3333-3333-3333-333333333333', 15, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '55555555-5555-5555-5555-555555555555', 20, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '66666666-6666-6666-6666-666666666666', 8, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000002', '77777777-7777-7777-7777-777777777777', 25, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '33333333-3333-3333-3333-333333333333', 24, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '44444444-4444-4444-4444-444444444444', 12, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '55555555-5555-5555-5555-555555555555', 18, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '66666666-6666-6666-6666-666666666666', 6, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '77777777-7777-7777-7777-777777777777', 20, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000003', '88888888-8888-8888-8888-888888888888', 10, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '44444444-4444-4444-4444-444444444444', 61, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '55555555-5555-5555-5555-555555555555', 30, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000004', '11111111-1111-1111-1111-111111111111', 45, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '55555555-5555-5555-5555-555555555555', 26, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '66666666-6666-6666-6666-666666666666', 13, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '77777777-7777-7777-7777-777777777777', 20, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000005', '88888888-8888-8888-8888-888888888888', 8, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '66666666-6666-6666-6666-666666666666', 50, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '11111111-1111-1111-1111-111111111111', 25, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000006', '22222222-2222-2222-2222-222222222222', 10, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '77777777-7777-7777-7777-777777777777', 18, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '88888888-8888-8888-8888-888888888888', 9, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '11111111-1111-1111-1111-111111111111', 12, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '33333333-3333-3333-3333-333333333333', 15, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000007', '44444444-4444-4444-4444-444444444444', 7, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '88888888-8888-8888-8888-888888888888', 19, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '11111111-1111-1111-1111-111111111111', 10, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '22222222-2222-2222-2222-222222222222', 5, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000008', '55555555-5555-5555-5555-555555555555', 14, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '11111111-1111-1111-1111-111111111111', 48, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '44444444-4444-4444-4444-444444444444', 24, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000009', '77777777-7777-7777-7777-777777777777', 36, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '22222222-2222-2222-2222-222222222222', 27, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '33333333-3333-3333-3333-333333333333', 14, now() - interval '2 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '55555555-5555-5555-5555-555555555555', 20, now() - interval '1 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '66666666-6666-6666-6666-666666666666', 8, now() - interval '3 days'),
  (gen_random_uuid(), 'a0000000-a000-a000-a000-a00000000010', '88888888-8888-8888-8888-888888888888', 18, now() - interval '2 days')
ON CONFLICT DO NOTHING;

-- ==========================================
-- 16. SEED DATA — DISCUSSION COMMENTS (42)
-- ==========================================
INSERT INTO discussion_comments (id, session_id, user_id, content, created_at) VALUES
  ('c0000000-c000-c000-c000-c00000000001', 'a0000000-a000-a000-a000-a00000000001', '11111111-1111-1111-1111-111111111111', 'Just finished the last chapter! The green light symbolism is so powerful.', now() - interval '9 days'),
  ('c0000000-c000-c000-c000-c00000000002', 'a0000000-a000-a000-a000-a00000000001', '22222222-2222-2222-2222-222222222222', 'I am halfway through. Gatsby''s parties are wild!', now() - interval '8 days'),
  ('c0000000-c000-c000-c000-c00000000003', 'a0000000-a000-a000-a000-a00000000001', '33333333-3333-3333-3333-333333333333', 'Chapter 7 is the turning point. The tension is unreal.', now() - interval '7 days'),
  ('c0000000-c000-c000-c000-c00000000004', 'a0000000-a000-a000-a000-a00000000001', '44444444-4444-4444-4444-444444444444', 'Starting today! Excited to read with everyone.', now() - interval '6 days'),
  ('c0000000-c000-c000-c000-c00000000005', 'a0000000-a000-a000-a000-a00000000002', '22222222-2222-2222-2222-222222222222', 'Atticus Finch is the definition of integrity. What a character.', now() - interval '8 days'),
  ('c0000000-c000-c000-c000-c00000000006', 'a0000000-a000-a000-a000-a00000000002', '55555555-5555-5555-5555-555555555555', 'The courtroom scene had me on the edge of my seat.', now() - interval '7 days'),
  ('c0000000-c000-c000-c000-c00000000007', 'a0000000-a000-a000-a000-a00000000002', '33333333-3333-3333-3333-333333333333', 'Scout''s perspective makes this story so unique.', now() - interval '6 days'),
  ('c0000000-c000-c000-c000-c00000000008', 'a0000000-a000-a000-a000-a00000000002', '66666666-6666-6666-6666-666666666666', 'Boo Radley! Did not see that coming at all.', now() - interval '5 days'),
  ('c0000000-c000-c000-c000-c00000000009', 'a0000000-a000-a000-a000-a00000000002', '77777777-7777-7777-7777-777777777777', 'Just finished. One of the best books I''ve ever read.', now() - interval '4 days'),
  ('c0000000-c000-c000-c000-c00000000010', 'a0000000-a000-a000-a000-a00000000003', '33333333-3333-3333-3333-333333333333', 'Big Brother is watching... and I cannot stop reading!', now() - interval '7 days'),
  ('c0000000-c000-c000-c000-c00000000011', 'a0000000-a000-a000-a000-a00000000003', '44444444-4444-4444-4444-444444444444', 'The concept of Newspeak is terrifying and brilliant.', now() - interval '6 days'),
  ('c0000000-c000-c000-c000-c00000000012', 'a0000000-a000-a000-a000-a00000000003', '55555555-5555-5555-5555-555555555555', 'Winston and Julia''s relationship is so tragic.', now() - interval '5 days'),
  ('c0000000-c000-c000-c000-c00000000013', 'a0000000-a000-a000-a000-a00000000003', '66666666-6666-6666-6666-666666666666', 'Room 101... I had to put the book down for a moment.', now() - interval '4 days'),
  ('c0000000-c000-c000-c000-c00000000014', 'a0000000-a000-a000-a000-a00000000003', '77777777-7777-7777-7777-777777777777', 'Orwell predicted so much of our modern world.', now() - interval '3 days'),
  ('c0000000-c000-c000-c000-c00000000015', 'a0000000-a000-a000-a000-a00000000003', '88888888-8888-8888-8888-888888888888', 'Finished! The ending broke me.', now() - interval '2 days'),
  ('c0000000-c000-c000-c000-c00000000016', 'a0000000-a000-a000-a000-a00000000004', '44444444-4444-4444-4444-444444444444', 'Mr. Darcy is the original tsundere.', now() - interval '6 days'),
  ('c0000000-c000-c000-c000-c00000000017', 'a0000000-a000-a000-a000-a00000000004', '55555555-5555-5555-5555-555555555555', 'Elizabeth Bennet is such a strong female lead for her time.', now() - interval '5 days'),
  ('c0000000-c000-c000-c000-c00000000018', 'a0000000-a000-a000-a000-a00000000004', '11111111-1111-1111-1111-111111111111', 'The wit and banter in this book is unmatched.', now() - interval '4 days'),
  ('c0000000-c000-c000-c000-c00000000019', 'a0000000-a000-a000-a000-a00000000005', '55555555-5555-5555-5555-555555555555', 'Holden Caulfield is annoying but I cannot look away.', now() - interval '5 days'),
  ('c0000000-c000-c000-c000-c00000000020', 'a0000000-a000-a000-a000-a00000000005', '66666666-6666-6666-6666-666666666666', 'The museum scene is my favorite. So symbolic.', now() - interval '4 days'),
  ('c0000000-c000-c000-c000-c00000000021', 'a0000000-a000-a000-a000-a00000000005', '77777777-7777-7777-7777-777777777777', 'Phoebe is the only character who truly understands Holden.', now() - interval '3 days'),
  ('c0000000-c000-c000-c000-c00000000022', 'a0000000-a000-a000-a000-a00000000005', '88888888-8888-8888-8888-888888888888', 'This book hits different as an adult.', now() - interval '2 days'),
  ('c0000000-c000-c000-c000-c00000000023', 'a0000000-a000-a000-a000-a00000000006', '66666666-6666-6666-6666-666666666666', 'Call me Ishmael... and call this book a masterpiece.', now() - interval '4 days'),
  ('c0000000-c000-c000-c000-c00000000024', 'a0000000-a000-a000-a000-a00000000006', '11111111-1111-1111-1111-111111111111', 'The whale chapters are intense but worth it.', now() - interval '3 days'),
  ('c0000000-c000-c000-c000-c00000000025', 'a0000000-a000-a000-a000-a00000000006', '22222222-2222-2222-2222-222222222222', 'This is a long one but I am committed!', now() - interval '2 days'),
  ('c0000000-c000-c000-c000-c00000000026', 'a0000000-a000-a000-a000-a00000000007', '77777777-7777-7777-7777-777777777777', 'Soma is the ultimate escape. Scary concept.', now() - interval '3 days'),
  ('c0000000-c000-c000-c000-c00000000027', 'a0000000-a000-a000-a000-a00000000007', '88888888-8888-8888-8888-888888888888', 'The world-building is incredibly detailed.', now() - interval '2 days'),
  ('c0000000-c000-c000-c000-c00000000028', 'a0000000-a000-a000-a000-a00000000007', '11111111-1111-1111-1111-111111111111', 'John the Savage''s perspective is so thought-provoking.', now() - interval '1 days'),
  ('c0000000-c000-c000-c000-c00000000029', 'a0000000-a000-a000-a000-a00000000007', '33333333-3333-3333-3333-333333333333', 'Just finished. Huxley vs Orwell is the ultimate debate.', now() - interval '12 hours'),
  ('c0000000-c000-c000-c000-c00000000030', 'a0000000-a000-a000-a000-a00000000007', '44444444-4444-4444-4444-444444444444', 'Starting this weekend. Looks fascinating!', now() - interval '6 hours'),
  ('c0000000-c000-c000-c000-c00000000031', 'a0000000-a000-a000-a000-a00000000008', '88888888-8888-8888-8888-888888888888', 'Bilbo is the original reluctant hero. Love him.', now() - interval '2 days'),
  ('c0000000-c000-c000-c000-c00000000032', 'a0000000-a000-a000-a000-a00000000008', '11111111-1111-1111-1111-111111111111', 'Smaug is such an iconic villain.', now() - interval '1 days'),
  ('c0000000-c000-c000-c000-c00000000033', 'a0000000-a000-a000-a000-a00000000008', '22222222-2222-2222-2222-222222222222', 'The riddles in the dark chapter is pure gold.', now() - interval '12 hours'),
  ('c0000000-c000-c000-c000-c00000000034', 'a0000000-a000-a000-a000-a00000000008', '55555555-5555-5555-5555-555555555555', 'A perfect adventure story. Tolkien is a legend.', now() - interval '6 hours'),
  ('c0000000-c000-c000-c000-c00000000035', 'a0000000-a000-a000-a000-a00000000009', '11111111-1111-1111-1111-111111111111', 'Fear is the mind-killer. Amazing philosophy throughout.', now() - interval '1 days'),
  ('c0000000-c000-c000-c000-c00000000036', 'a0000000-a000-a000-a000-a00000000009', '44444444-4444-4444-4444-444444444444', 'The spice must flow! Political intrigue is top notch.', now() - interval '12 hours'),
  ('c0000000-c000-c000-c000-c00000000037', 'a0000000-a000-a000-a000-a00000000009', '77777777-7777-7777-7777-777777777777', 'Paul Atreides'' journey is epic in every sense.', now() - interval '6 hours'),
  ('c0000000-c000-c000-c000-c00000000038', 'a0000000-a000-a000-a000-a00000000010', '22222222-2222-2222-2222-222222222222', 'Psychohistory is the coolest fictional science ever.', now() - interval '20 hours'),
  ('c0000000-c000-c000-c000-c00000000039', 'a0000000-a000-a000-a000-a00000000010', '33333333-3333-3333-3333-333333333333', 'Hari Seldon is a visionary character.', now() - interval '18 hours'),
  ('c0000000-c000-c000-c000-c00000000040', 'a0000000-a000-a000-a000-a00000000010', '55555555-5555-5555-5555-555555555555', 'The fall of the Empire feels so real.', now() - interval '16 hours'),
  ('c0000000-c000-c000-c000-c00000000041', 'a0000000-a000-a000-a000-a00000000010', '66666666-6666-6666-6666-666666666666', 'Asimov was way ahead of his time.', now() - interval '14 hours'),
  ('c0000000-c000-c000-c000-c00000000042', 'a0000000-a000-a000-a000-a00000000010', '88888888-8888-8888-8888-888888888888', 'Can''t wait to read the rest of the series!', now() - interval '12 hours')
ON CONFLICT DO NOTHING;

-- ==========================================
-- 17. SEED DATA — REACTIONS (60)
-- ==========================================
INSERT INTO reactions (id, comment_id, user_id, emoji, created_at) VALUES
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000001', '22222222-2222-2222-2222-222222222222', '🔥', now() - interval '8 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000001', '33333333-3333-3333-3333-333333333333', '❤️', now() - interval '7 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000001', '44444444-4444-4444-4444-444444444444', '👍', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000002', '11111111-1111-1111-1111-111111111111', '😂', now() - interval '7 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000002', '33333333-3333-3333-3333-333333333333', '👍', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000003', '11111111-1111-1111-1111-111111111111', '🔥', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000003', '22222222-2222-2222-2222-222222222222', '❤️', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000004', '22222222-2222-2222-2222-222222222222', '🎉', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000004', '33333333-3333-3333-3333-333333333333', '👍', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000005', '33333333-3333-3333-3333-333333333333', '❤️', now() - interval '7 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000005', '55555555-5555-5555-5555-555555555555', '👍', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000005', '66666666-6666-6666-6666-666666666666', '🔥', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000006', '22222222-2222-2222-2222-222222222222', '😮', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000006', '33333333-3333-3333-3333-333333333333', '❤️', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000007', '55555555-5555-5555-5555-555555555555', '👍', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000007', '66666666-6666-6666-6666-666666666666', '🔥', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000008', '22222222-2222-2222-2222-222222222222', '😂', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000008', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000009', '33333333-3333-3333-3333-333333333333', '🎉', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000010', '44444444-4444-4444-4444-444444444444', '🔥', now() - interval '6 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000010', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000010', '66666666-6666-6666-6666-666666666666', '👍', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000011', '33333333-3333-3333-3333-333333333333', '😮', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000011', '55555555-5555-5555-5555-555555555555', '🔥', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000012', '44444444-4444-4444-4444-444444444444', '❤️', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000012', '66666666-6666-6666-6666-666666666666', '😮', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000013', '33333333-3333-3333-3333-333333333333', '😂', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000013', '77777777-7777-7777-7777-777777777777', '🔥', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000014', '44444444-4444-4444-4444-444444444444', '👍', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000014', '66666666-6666-6666-6666-666666666666', '❤️', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000015', '44444444-4444-4444-4444-444444444444', '🎉', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000016', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '5 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000016', '11111111-1111-1111-1111-111111111111', '🔥', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000017', '44444444-4444-4444-4444-444444444444', '👍', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000017', '11111111-1111-1111-1111-111111111111', '❤️', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000018', '44444444-4444-4444-4444-444444444444', '😂', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000018', '55555555-5555-5555-5555-555555555555', '🔥', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000019', '66666666-6666-6666-6666-666666666666', '👍', now() - interval '4 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000019', '77777777-7777-7777-7777-777777777777', '❤️', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000020', '55555555-5555-5555-5555-555555555555', '🔥', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000020', '77777777-7777-7777-7777-777777777777', '❤️', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000021', '55555555-5555-5555-5555-555555555555', '😮', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000021', '88888888-8888-8888-8888-888888888888', '👍', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000022', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000022', '66666666-6666-6666-6666-666666666666', '🔥', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000023', '11111111-1111-1111-1111-111111111111', '❤️', now() - interval '3 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000023', '22222222-2222-2222-2222-222222222222', '🔥', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000024', '66666666-6666-6666-6666-666666666666', '👍', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000024', '22222222-2222-2222-2222-222222222222', '❤️', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000025', '11111111-1111-1111-1111-111111111111', '🎉', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000025', '66666666-6666-6666-6666-666666666666', '👍', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000026', '88888888-8888-8888-8888-888888888888', '😮', now() - interval '2 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000026', '11111111-1111-1111-1111-111111111111', '🔥', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000027', '77777777-7777-7777-7777-777777777777', '❤️', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000027', '11111111-1111-1111-1111-111111111111', '👍', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000028', '88888888-8888-8888-8888-888888888888', '🔥', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000029', '44444444-4444-4444-4444-444444444444', '❤️', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000029', '77777777-7777-7777-7777-777777777777', '👍', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000030', '33333333-3333-3333-3333-333333333333', '🎉', now() - interval '4 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000031', '11111111-1111-1111-1111-111111111111', '❤️', now() - interval '1 days'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000031', '22222222-2222-2222-2222-222222222222', '👍', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000032', '22222222-2222-2222-2222-222222222222', '🔥', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000032', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000033', '11111111-1111-1111-1111-111111111111', '😂', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000033', '55555555-5555-5555-5555-555555555555', '👍', now() - interval '4 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000034', '11111111-1111-1111-1111-111111111111', '🔥', now() - interval '4 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000034', '22222222-2222-2222-2222-222222222222', '❤️', now() - interval '2 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000035', '44444444-4444-4444-4444-444444444444', '🔥', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000035', '77777777-7777-7777-7777-777777777777', '❤️', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000036', '11111111-1111-1111-1111-111111111111', '👍', now() - interval '6 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000036', '77777777-7777-7777-7777-777777777777', '🔥', now() - interval '4 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000037', '11111111-1111-1111-1111-111111111111', '❤️', now() - interval '4 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000037', '44444444-4444-4444-4444-444444444444', '👍', now() - interval '2 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000038', '33333333-3333-3333-3333-333333333333', '❤️', now() - interval '18 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000038', '55555555-5555-5555-5555-555555555555', '🔥', now() - interval '16 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000039', '22222222-2222-2222-2222-222222222222', '👍', now() - interval '16 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000039', '55555555-5555-5555-5555-555555555555', '❤️', now() - interval '14 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000040', '22222222-2222-2222-2222-222222222222', '🔥', now() - interval '14 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000040', '66666666-6666-6666-6666-666666666666', '👍', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000041', '22222222-2222-2222-2222-222222222222', '❤️', now() - interval '12 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000041', '88888888-8888-8888-8888-888888888888', '🔥', now() - interval '10 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000042', '22222222-2222-2222-2222-222222222222', '👍', now() - interval '10 hours'),
  (gen_random_uuid(), 'c0000000-c000-c000-c000-c00000000042', '33333333-3333-3333-3333-333333333333', '🎉', now() - interval '8 hours')
ON CONFLICT DO NOTHING;

-- ==========================================
-- VERIFICATION
-- ==========================================
SELECT 
  (SELECT COUNT(*) FROM profiles) as profiles_count,
  (SELECT COUNT(*) FROM sessions) as sessions_count,
  (SELECT COUNT(*) FROM session_members) as members_count,
  (SELECT COUNT(*) FROM progress) as progress_count,
  (SELECT COUNT(*) FROM discussion_comments) as comments_count,
  (SELECT COUNT(*) FROM reactions) as reactions_count;
