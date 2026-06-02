# Supabase Setup Instructions

Follow these steps to set up your Supabase project for Books & Friends.

---

## 1. Create Project

1. Go to https://supabase.com/dashboard
2. Create a new project
3. Note your **Project URL** and **anon/public** API key
4. Update `.env` in your project with these values:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key-here
```

---

## 2. Enable Email Auth

1. In your Supabase dashboard, go to **Authentication > Providers**
2. Make sure **Email** provider is enabled
3. Set **Confirm email** to OFF for development (optional, but easier for testing)

---

## 3. Run SQL Migration

This project includes a single migration file that creates tables, sets up RLS, and seeds demo data.

1. Open `supabase/migration.sql` in this project
2. Copy the entire contents
3. Go to **Supabase Dashboard > SQL Editor > New query**
4. Paste and click **Run**

This one script handles:
- Creating all 6 tables
- Setting up the auto-profile trigger on auth signup
- Enabling RLS and creating policies
- Dropping old policies if re-running
- Seeding 8 demo profiles, 10 sessions, 33 memberships, 33 progress records, 42 comments, and 60 reactions

---

## 4. Configure Auth Settings (Optional but Recommended)

1. Go to **Authentication > Settings**
2. Under **Email Auth**, set:
   - **Enable email confirmations**: OFF (for development)
   - **Secure email change**: ON
3. Under **URLs**, set:
   - **Site URL**: `http://localhost:5173` (for dev)
   - **Redirect URLs**: Add `http://localhost:5173/auth/callback` if you add OAuth later

---

## 5. Verify Setup

Run the app locally:

```bash
npm run dev
```

Test these flows:
1. **Register** a new account (should auto-create profile)
2. **Create a session** with title, author, chapters
3. **Join a session**
4. **Update progress** with the slider
5. **Post a comment**
6. **Add emoji reactions**

---

## 6. Troubleshooting

### "new row violates row-level security policy"
- Make sure you're logged in before creating sessions or joining
- Check that `auth.uid()` is returning your user ID

### Profile not auto-created on signup
- Verify the trigger `on_auth_user_created` is active in **Database > Triggers**
- Check function `handle_new_user` exists in **Database > Functions**

### Can't see private sessions
- Private sessions require you to be a member first
- Use the invite link/token to join

---

## 7. Production Checklist

- [ ] Enable email confirmations in Auth settings
- [ ] Add proper redirect URLs for production domain
- [ ] Update `.env` with production Supabase credentials
- [ ] Enable **Confirm email** in Authentication settings
- [ ] Set up backup policies in Supabase dashboard
