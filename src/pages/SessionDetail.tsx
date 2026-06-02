import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../utils/supabase'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { Session, Profile, Progress, DiscussionComment, Reaction } from '../types'

const EMOJI_OPTIONS = ['👍', '❤️', '🔥', '😂', '😮', '🎉']

export default function SessionDetail() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { t } = useI18n()
  const [session, setSession] = useState<Session | null>(null)
  const [members, setMembers] = useState<{ profile: Profile; progress?: Progress }[]>([])
  const [comments, setComments] = useState<DiscussionComment[]>([])
  const [isMember, setIsMember] = useState(false)
  const [myProgress, setMyProgress] = useState(0)
  const [commentText, setCommentText] = useState('')
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [posting, setPosting] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState<string | null>(null)

  const fetchAll = async () => {
    if (!id) return

    const { data: sessionData } = await supabase
      .from('sessions')
      .select('*, host:profiles(username)')
      .eq('id', id)
      .single()
    if (sessionData) setSession(sessionData)

    const { data: membersData } = await supabase
      .from('session_members')
      .select('*, profile:profiles(*)')
      .eq('session_id', id)
    if (membersData) {
      const memberIds = membersData.map((m: any) => m.user_id)
      const { data: progressData } = await supabase
        .from('progress')
        .select('*')
        .eq('session_id', id)
        .in('user_id', memberIds)

      const progressMap: Record<string, Progress> = {}
      progressData?.forEach((p: Progress) => { progressMap[p.user_id] = p })

      setMembers(membersData.map((m: any) => ({
        profile: m.profile,
        progress: progressMap[m.user_id],
      })))

      if (user) {
        const found = membersData.find((m: any) => m.user_id === user.id)
        setIsMember(!!found)
        if (found && progressMap[user.id]) {
          setMyProgress(progressMap[user.id].chapters_read)
        }
      }
    }

    const { data: commentsData } = await supabase
      .from('discussion_comments')
      .select('*, profile:profiles(username, avatar_url), reactions(*)')
      .eq('session_id', id)
      .order('created_at', { ascending: true })
    if (commentsData) setComments(commentsData as unknown as DiscussionComment[])

    setLoading(false)
  }

  useEffect(() => {
    fetchAll()
  }, [id, user])

  const handleJoin = async () => {
    if (!user || !id) return
    setJoining(true)
    await supabase.from('session_members').insert({ session_id: id, user_id: user.id })
    setJoining(false)
    fetchAll()
  }

  const handleProgressUpdate = async () => {
    if (!user || !id || !session) return
    const chapters = Math.max(0, Math.min(myProgress, session.total_chapters))
    await supabase.from('progress').upsert(
      { session_id: id, user_id: user.id, chapters_read: chapters },
      { onConflict: 'session_id,user_id' }
    )
    fetchAll()
  }

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !id || !commentText.trim()) return
    setPosting(true)
    await supabase.from('discussion_comments').insert({
      session_id: id,
      user_id: user.id,
      content: commentText.trim(),
    })
    setCommentText('')
    setPosting(false)
    fetchAll()
  }

  const handleReaction = async (commentId: string, emoji: string) => {
    if (!user) return
    const existing = comments
      .find((c) => c.id === commentId)
      ?.reactions?.find((r) => r.user_id === user.id && r.emoji === emoji)

    if (existing) {
      await supabase.from('reactions').delete().eq('id', existing.id)
    } else {
      await supabase.from('reactions').insert({ comment_id: commentId, user_id: user.id, emoji })
    }
    setShowEmojiPicker(null)
    fetchAll()
  }

  const aggregateReactions = (reactions?: Reaction[]) => {
    if (!reactions) return []
    const map: Record<string, number> = {}
    reactions.forEach((r) => { map[r.emoji] = (map[r.emoji] || 0) + 1 })
    return Object.entries(map).map(([emoji, count]) => ({ emoji, count }))
  }

  if (loading) return <div className="container" style={{ paddingTop: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>{t.sessionDetail.loading}</div>
  if (!session) return <div className="container" style={{ paddingTop: 40, textAlign: 'center' }}>{t.sessionDetail.notFound}</div>

  return (
    <div className="container" style={{ maxWidth: 800 }}>
      {/* Session Header */}
      <div style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius)',
        padding: '28px 32px',
        boxShadow: 'var(--shadow)',
        marginBottom: 24,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
            color: session.visibility === 'public' ? 'var(--green)' : 'var(--accent)',
            background: session.visibility === 'public' ? 'var(--green-light)' : 'var(--accent-light)',
            padding: '3px 10px',
            borderRadius: 20,
          }}>
            {session.visibility === 'public' ? t.common.public : t.common.private}
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t.common.by} {session.host?.username || t.common.unknown} &bull; {session.total_chapters} {t.browse.chapters}
          </span>
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 6 }}>{session.book_title}</h1>
        <p style={{ fontSize: 16, color: 'var(--text-secondary)', marginBottom: 20 }}>{t.common.by} {session.book_author}</p>

        {!isMember && user && (
          <button onClick={handleJoin} disabled={joining} style={{
            padding: '10px 22px',
            borderRadius: 10,
            background: 'var(--accent)',
            color: '#fff',
            fontWeight: 600,
            fontSize: 15,
            opacity: joining ? 0.7 : 1,
          }}>
            {joining ? t.sessionDetail.joining : t.sessionDetail.joinSession}
          </button>
        )}
        {!user && (
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{t.sessionDetail.signInToJoin}</p>
        )}
      </div>

      <div className="session-grid">
        {/* Left Column: Discussion */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Progress Update (if member) */}
          {isMember && (
            <div style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius)',
              padding: '20px 24px',
              boxShadow: 'var(--shadow)',
            }}>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 10 }}>{t.sessionDetail.yourProgress}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input
                  type="range"
                  min={0}
                  max={session.total_chapters}
                  value={myProgress}
                  onChange={(e) => setMyProgress(parseInt(e.target.value))}
                  style={{ flex: 1, accentColor: 'var(--accent)' }}
                />
                <span style={{ fontSize: 14, fontWeight: 600, minWidth: 60, textAlign: 'right' }}>
                  {myProgress} / {session.total_chapters}
                </span>
              </div>
              <button onClick={handleProgressUpdate} style={{
                marginTop: 10,
                padding: '8px 16px',
                borderRadius: 8,
                background: 'var(--accent-light)',
                color: 'var(--accent)',
                fontWeight: 600,
                fontSize: 13,
              }}>{t.sessionDetail.updateProgress}</button>
            </div>
          )}

          {/* Comments */}
          <div style={{
            background: 'var(--surface)',
            borderRadius: 'var(--radius)',
            padding: '24px',
            boxShadow: 'var(--shadow)',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>{t.sessionDetail.discussion}</h2>

            {comments.length === 0 && (
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, textAlign: 'center', padding: '20px 0' }}>
                {t.sessionDetail.noComments}
              </p>
            )}

            {comments.map((comment) => (
              <div key={comment.id} style={{
                borderBottom: '1px solid var(--border)',
                paddingBottom: 14,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'var(--accent-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--accent)',
                  }}>
                    {(comment.profile?.username || 'U')[0].toUpperCase()}
                  </div>
                  <div>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{comment.profile?.username || t.common.unknown}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 8 }}>
                      {new Date(comment.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.55, marginBottom: 10 }}>{comment.content}</p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {aggregateReactions(comment.reactions).map(({ emoji, count }) => (
                    <button
                      key={emoji}
                      onClick={() => handleReaction(comment.id, emoji)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 8px',
                        borderRadius: 20,
                        background: comment.reactions?.some((r) => r.user_id === user?.id && r.emoji === emoji)
                          ? 'var(--accent-light)'
                          : 'var(--bg)',
                        border: '1px solid var(--border)',
                        fontSize: 14,
                      }}
                    >
                      <span>{emoji}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{count}</span>
                    </button>
                  ))}

                  <div style={{ position: 'relative' }}>
                    <button
                      onClick={() => setShowEmojiPicker(showEmojiPicker === comment.id ? null : comment.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 20,
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        fontSize: 13,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {t.sessionDetail.react}
                    </button>
                    {showEmojiPicker === comment.id && (
                      <div style={{
                        position: 'absolute',
                        bottom: 'calc(100% + 6px)',
                        left: 0,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        padding: 8,
                        boxShadow: 'var(--shadow)',
                        display: 'flex',
                        gap: 6,
                        zIndex: 10,
                      }}>
                        {EMOJI_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => handleReaction(comment.id, emoji)}
                            style={{
                              fontSize: 20,
                              padding: '4px 6px',
                              borderRadius: 8,
                              background: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isMember && (
              <form onSubmit={handlePostComment} style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={t.sessionDetail.writeComment}
                  required
                  style={{
                    flex: 1,
                    padding: '11px 14px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    fontSize: 15,
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={posting}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 10,
                    background: 'var(--accent)',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: 14,
                    opacity: posting ? 0.7 : 1,
                  }}
                >
                  {posting ? t.sessionDetail.posting : t.sessionDetail.post}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right Column: Members */}
        <div style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          padding: '22px',
          boxShadow: 'var(--shadow)',
          height: 'fit-content',
        }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>{t.sessionDetail.members} ({members.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {members.map(({ profile, progress }) => (
              <div key={profile.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{profile.username}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {progress?.chapters_read || 0} / {session.total_chapters}
                  </span>
                </div>
                <div style={{
                  height: 6,
                  background: 'var(--bg)',
                  borderRadius: 4,
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%',
                    width: `${Math.min(100, ((progress?.chapters_read || 0) / session.total_chapters) * 100)}%`,
                    background: 'var(--accent)',
                    borderRadius: 4,
                    transition: 'width 0.4s ease',
                  }} />
                </div>
              </div>
            ))}
            {members.length === 0 && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{t.sessionDetail.noMembers}</p>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}
