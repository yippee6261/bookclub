export interface Profile {
  id: string
  username: string
  avatar_url?: string
  created_at: string
}

export interface Session {
  id: string
  host_id: string
  book_title: string
  book_author: string
  total_chapters: number
  visibility: 'public' | 'private'
  invite_token: string
  created_at: string
  host?: Profile
  member_count?: number
}

export interface SessionMember {
  id: string
  session_id: string
  user_id: string
  joined_at: string
  profile?: Profile
}

export interface Progress {
  id: string
  session_id: string
  user_id: string
  chapters_read: number
  updated_at: string
  profile?: Profile
}

export interface DiscussionComment {
  id: string
  session_id: string
  user_id: string
  content: string
  created_at: string
  profile?: Profile
  reactions?: Reaction[]
}

export interface Reaction {
  id: string
  comment_id: string
  user_id: string
  emoji: string
  created_at: string
}
