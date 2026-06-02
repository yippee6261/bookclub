# Books & Friends — Product Specification v1.0

> **Status**: Draft  
> **Date**: 2026-06-01  
> **Version**: MVP (v1.0) — no notifications, no search, no nested permissions

---

## 1. Overview

**Books & Friends** is a social reading platform where members can create or join reading sessions around a single book, track their chapter-level progress, and discuss the book in a shared flat forum thread.

---

## 2. Goals

1. Enable users to create and join public or private reading sessions.
2. Track reading progress by chapter (not page) using a progress bar.
3. Provide a single flat discussion thread per session for async conversation.
4. Allow members to react to comments and discussion posts with multiple emoji.
5. Ship a consistent experience across Web and Mobile using a shared JavaScript stack.

---

## 3. Non-Goals (v1)

- **Notifications** — push, email, or in-app alerts are out of scope.
- **Search** — no global or session-level search.
- **Nested discussions** — comments are flat; no reply-to-reply threading.
- **Page-level progress** — only chapters are tracked.
- **Host permissions / moderation tools** — session hosts have no special moderation or management features beyond being the creator.
- **Multiple books per session** — one session maps to exactly one book.

---

## 4. User Stories

| ID | Story |
|----|-------|
| US-01 | As a visitor, I can register an account so that I can become a member. |
| US-02 | As a member, I can create a reading session by entering a book title, author, and total chapters so that others can join. |
| US-03 | As a session host, I can set my session to public or private so that I control visibility. |
| US-04 | As a member, I can browse public sessions so that I can find a book to read with others. |
| US-05 | As a member, I can join a session so that I can participate in reading and discussion. |
| US-06 | As a member, I can submit my current chapter progress so that others see how far I’ve read. |
| US-07 | As a member, I can view a progress bar for myself and other members showing chapters completed vs. total. |
| US-08 | As a member, I can post a comment in the session’s single discussion thread so that I can share thoughts. |
| US-09 | As a member, I can react to any comment or discussion post with one or more emoji so that I can express sentiment. |
| US-10 | As a member, I can view all comments and reactions in a flat, chronological list so that I can follow the conversation. |

---

## 5. Functional Requirements

### 5.1 Authentication
- Email/password registration and login via Supabase Auth.
- Session persisted client-side (JWT). No social login required for v1.

### 5.2 Reading Session
- **Creation**: Any authenticated member can create a session.
  - Required fields: book title, author, total number of chapters (positive integer).
  - Visibility: `public` or `private` (chosen at creation, editable later).
- **Discovery**: Public sessions are listed in a browse view ordered by creation date (newest first).
- **Membership**: Members join by clicking “Join” on a session. Private sessions require an invite link (auto-generated) to join.
- **One book per session**: Immutable after creation.

### 5.3 Progress Tracking
- Members submit the highest chapter they have completed (integer, 0 to total chapters).
- UI displays a progress bar: `(completed chapters / total chapters) * 100%`.
- Progress is visible to all session members.
- Members can update progress at any time.

### 5.4 Discussion
- Each session has exactly one flat thread.
- Members post text comments; no images or rich text in v1.
- Comments are ordered chronologically (oldest at top or newest at top — TBD in UI, default newest at bottom like a chat log but strictly async).
- No threading, no reply-to-specific-comment.

### 5.5 Reactions
- Any member can add or remove an emoji reaction on any comment.
- Multiple distinct emoji allowed per user on a single comment.
- Reaction count is aggregated per emoji type.

---

## 6. Data Model (Supabase / PostgreSQL)

```
profiles
  id          uuid      PK  (references auth.users)
  username    text      unique, not null
  avatar_url  text      nullable
  created_at  timestamp default now()

sessions
  id            uuid      PK  default gen_random_uuid()
  host_id       uuid      FK -> profiles.id
  book_title    text      not null
  book_author   text      not null
  total_chapters int      not null, check > 0
  visibility    text      not null, check in ('public', 'private')
  invite_token  uuid      default gen_random_uuid()  -- for private sessions
  created_at    timestamp default now()

session_members
  id          uuid      PK  default gen_random_uuid()
  session_id  uuid      FK -> sessions.id, on delete cascade
  user_id     uuid      FK -> profiles.id, on delete cascade
  joined_at   timestamp default now()
  UNIQUE(session_id, user_id)

progress
  id            uuid      PK  default gen_random_uuid()
  session_id    uuid      FK -> sessions.id, on delete cascade
  user_id       uuid      FK -> profiles.id, on delete cascade
  chapters_read int       not null, default 0, check >= 0
  updated_at    timestamp default now()
  UNIQUE(session_id, user_id)

discussion_comments
  id          uuid      PK  default gen_random_uuid()
  session_id  uuid      FK -> sessions.id, on delete cascade
  user_id     uuid      FK -> profiles.id, on delete cascade
  content     text      not null, check length > 0
  created_at  timestamp default now()

reactions
  id          uuid      PK  default gen_random_uuid()
  comment_id  uuid      FK -> discussion_comments.id, on delete cascade
  user_id     uuid      FK -> profiles.id, on delete cascade
  emoji       text      not null  -- e.g., '👍', '🔥'
  created_at  timestamp default now()
  UNIQUE(comment_id, user_id, emoji)
```

### 6.1 Row Level Security (RLS) Policies

- `profiles`: Users can read all profiles. Update only own profile.
- `sessions`: Public sessions readable by all authenticated users. Private sessions readable only by members. Update only by host.
- `session_members`: Readable by members of that session. Insert by any authenticated user for public sessions; for private sessions, only if they have the correct `invite_token` (enforced in API/app layer or via function).
- `progress`: Readable by session members. Insert/Update only own progress.
- `discussion_comments`: Readable by session members. Insert only by members. Update/Delete only own comments.
- `reactions`: Readable by all session members. Insert/Delete only own reactions.

---

## 7. API Surface (Supabase Client / REST)

All access goes through Supabase PostgREST or RPC functions.

### 7.1 Auth
- `supabase.auth.signUp({ email, password })`
- `supabase.auth.signInWithPassword({ email, password })`
- `supabase.auth.signOut()`

### 7.2 Sessions
- **Create**: `supabase.from('sessions').insert({ host_id, book_title, book_author, total_chapters, visibility })`
- **List public**: `supabase.from('sessions').select('*, profiles(username)').eq('visibility', 'public').order('created_at', { ascending: false })`
- **Get by ID**: `supabase.from('sessions').select('*, session_members(user_id, profiles(username))').eq('id', sessionId).single()`
- **Update visibility**: `supabase.from('sessions').update({ visibility }).eq('id', sessionId).eq('host_id', currentUserId)`

### 7.3 Membership
- **Join public**: `supabase.from('session_members').insert({ session_id, user_id })`
- **Join private**: Application validates `invite_token` match, then inserts into `session_members`.
- **Get members**: `supabase.from('session_members').select('*, profiles(username, avatar_url)').eq('session_id', sessionId)`

### 7.4 Progress
- **Upsert**: `supabase.from('progress').upsert({ session_id, user_id, chapters_read, updated_at: now() }, { onConflict: 'session_id,user_id' })`
- **Get by session**: `supabase.from('progress').select('*, profiles(username)').eq('session_id', sessionId)`

### 7.5 Discussion
- **Post comment**: `supabase.from('discussion_comments').insert({ session_id, user_id, content })`
- **List comments**: `supabase.from('discussion_comments').select('*, profiles(username, avatar_url), reactions(emoji, user_id)').eq('session_id', sessionId).order('created_at', { ascending: true })`
- **Delete comment**: `supabase.from('discussion_comments').delete().eq('id', commentId).eq('user_id', currentUserId)`

### 7.6 Reactions
- **Add**: `supabase.from('reactions').insert({ comment_id, user_id, emoji })`
- **Remove**: `supabase.from('reactions').delete().eq('comment_id', commentId).eq('user_id', currentUserId).eq('emoji', emoji)`

---

## 8. UI / UX Requirements

### 8.1 Global
- **Header**: App logo, browse link, create session button, user avatar with logout.
- **Auth flow**: Simple email/password forms. No onboarding wizard.

### 8.2 Browse Sessions (Web & Mobile)
- Card grid / list of public sessions.
- Each card shows: book title, author, host username, member count, total chapters.
- Tap/click to view session detail.

### 8.3 Session Detail
- **Header section**: Book title, author, total chapters, visibility badge, host name.
- **Join button**: Prominent CTA for non-members. Hidden if already joined.
- **Members sidebar / drawer**: List of members with their chapter progress bar and current chapter count (`3 / 12`).
- **Progress update**: Input (stepper or slider) for current chapter + “Update Progress” button. Disabled if not a member.
- **Discussion area**: Flat list of comments. New comment input at bottom.
- **Comment card**: Avatar, username, timestamp, text content, emoji reaction row with add-reaction picker (emoji picker popover).

### 8.4 Create Session
- Form fields: Book Title (text), Author (text), Total Chapters (number, min 1), Visibility toggle (Public / Private).
- On save: redirect to new session detail page.
- If private, display generated invite link for sharing.

### 8.5 Mobile Specific
- Bottom tab bar: Browse, My Sessions, Profile.
- “My Sessions” tab: lists sessions the user has joined or created.
- Pull-to-refresh on lists.
- Optimized touch targets (min 44pt) for reaction picker.

---

## 9. Tech Stack

| Layer | Technology | Notes |
|-------|------------|-------|
| **Backend** | Supabase (PostgreSQL + Auth + PostgREST + Realtime) | All data and auth handled by Supabase. No custom server required for v1. |
| **Web App** | React + Vite | TypeScript. Shared logic hooks if applicable. |
| **Mobile App** | React Native (Expo) | Cross-platform JavaScript. Shares state/logic patterns with Web via shared TS modules. |
| **State Mgmt** | TanStack Query (React Query) | For server state caching, optimistic updates on reactions. |
| **Styling** | Tailwind CSS (Web) / NativeWind (Mobile) | Unified utility-first styling. |
| **Icons** | Lucide React / lucide-react-native | |

---

## 10. Milestones & Release Phases

| Phase | Deliverable | Key Work |
|-------|-------------|----------|
| **M1** | Design & Schema | Finalize UI mockups, create Supabase project, define tables, enable RLS. |
| **M2** | Auth + Session CRUD | Registration, login, create session, browse public sessions, join public sessions. |
| **M3** | Progress + Discussion | Chapter progress tracking, progress bars, flat comment thread, post/delete comments. |
| **M4** | Reactions + Polish | Emoji reactions, invite links for private sessions, responsive pass, bug bash. |
| **M5** | Mobile Build | React Native scaffolding, feature parity with web M2–M4, app store submission prep (future). |

---

## 11. Open Questions / Future Versions

1. **Comment ordering**: Should newest comments appear at the bottom (chat-like) or top (forum-like)? Default spec assumes newest at bottom for chat-like feel, but strictly async.
2. **Invite flow for private sessions**: Is the invite token a simple UUID in URL (`/join?token=xyz`) or a shareable deep link? Needs decision before M4.
3. **Realtime**: Should comments and progress update in realtime via Supabase Realtime? Recommended for v1.5, not strictly required for v1.
4. **Emoji set**: Limited picker (e.g., 10 common emoji) or full OS emoji keyboard? Suggest limited picker for consistent UI.
5. **Offline support on mobile**: Should progress or draft comments be saved locally if the device is offline? Out of scope for v1.

---

## 12. Success Metrics (v1)

- Members can create a session in under 60 seconds.
- Members can join a session and post a comment in under 30 seconds.
- Progress update reflects in UI within 2 seconds (optimistic or confirmed).
- Zero unhandled permission leaks (validated via RLS audit).
