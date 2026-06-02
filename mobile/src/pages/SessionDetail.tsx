import { useEffect, useLayoutEffect, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { supabase } from '../utils/supabase'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { Session, Profile, Progress, DiscussionComment, Reaction } from '../types'

const EMOJI_OPTIONS = ['👍', '❤️', '🔥', '😂', '😮', '🎉']

export default function SessionDetailScreen({ route, navigation }: any) {
  const { id } = route.params as { id: string }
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

  useLayoutEffect(() => {
    navigation.setOptions({
      title: session?.book_title || 'Session',
    })
  }, [navigation, session])

  const fetchAll = async () => {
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

  const handlePostComment = async () => {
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

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.sessionDetail.loading}</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.sessionDetail.notFound}</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          {/* Session Header */}
          <View style={styles.headerCard}>
            <View style={styles.row}>
              <View style={[styles.badge, session.visibility === 'public' ? styles.badgePublic : styles.badgePrivate]}>
                <Text style={[styles.badgeText, session.visibility === 'public' ? styles.badgeTextPublic : styles.badgeTextPrivate]}>
                  {session.visibility === 'public' ? t.common.public : t.common.private}
                </Text>
              </View>
              <Text style={styles.meta}>
                {t.browse.hostedBy} {session.host?.username || t.common.unknown} • {session.total_chapters} {t.browse.chapters}
              </Text>
            </View>
            <Text style={styles.headerTitle}>{session.book_title}</Text>
            <Text style={styles.headerAuthor}>{t.common.by} {session.book_author}</Text>

            {!isMember && user && (
              <TouchableOpacity style={styles.joinButton} onPress={handleJoin} disabled={joining} activeOpacity={0.8}>
                <Text style={styles.joinButtonText}>
                  {joining ? t.sessionDetail.joining : t.sessionDetail.joinSession}
                </Text>
              </TouchableOpacity>
            )}
            {!user && (
              <TouchableOpacity style={styles.joinButton} onPress={() => navigation.navigate('Auth')} activeOpacity={0.8}>
                <Text style={styles.joinButtonText}>{t.sessionDetail.signInToJoin}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Members */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.sessionDetail.members} ({members.length})</Text>
            {members.map(({ profile, progress }) => (
              <View key={profile.id} style={styles.memberRow}>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{profile.username}</Text>
                  <Text style={styles.memberProgress}>
                    {progress?.chapters_read || 0} / {session.total_chapters}
                  </Text>
                </View>
                <View style={styles.progressBarBg}>
                  <View style={[styles.progressBarFill, {
                    width: `${Math.min(100, ((progress?.chapters_read || 0) / session.total_chapters) * 100)}%`
                  }]} />
                </View>
              </View>
            ))}
            {members.length === 0 && (
              <Text style={styles.emptyText}>{t.sessionDetail.noMembers}</Text>
            )}
          </View>

          {/* Progress Update */}
          {isMember && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t.sessionDetail.yourProgress}</Text>
              <View style={styles.progressRow}>
                <TextInput
                  style={styles.progressInput}
                  value={String(myProgress)}
                  onChangeText={(text) => setMyProgress(parseInt(text.replace(/[^0-9]/g, ''), 10) || 0)}
                  keyboardType="number-pad"
                />
                <Text style={styles.progressTotal}> / {session.total_chapters}</Text>
              </View>
              <TouchableOpacity style={styles.updateButton} onPress={handleProgressUpdate} activeOpacity={0.8}>
                <Text style={styles.updateButtonText}>{t.sessionDetail.updateProgress}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Discussion */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.sessionDetail.discussion}</Text>

            {comments.length === 0 && (
              <Text style={styles.emptyText}>{t.sessionDetail.noComments}</Text>
            )}

            {comments.map((comment) => (
              <View key={comment.id} style={styles.comment}>
                <View style={styles.commentHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(comment.profile?.username || 'U')[0].toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.commentAuthor}>{comment.profile?.username || t.common.unknown}</Text>
                    <Text style={styles.commentDate}>
                      {new Date(comment.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                </View>
                <Text style={styles.commentContent}>{comment.content}</Text>

                <View style={styles.reactionRow}>
                  {aggregateReactions(comment.reactions).map(({ emoji, count }) => (
                    <TouchableOpacity
                      key={emoji}
                      style={[styles.reactionBadge, comment.reactions?.some((r) => r.user_id === user?.id && r.emoji === emoji) && styles.reactionBadgeActive]}
                      onPress={() => handleReaction(comment.id, emoji)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.reactionEmoji}>{emoji}</Text>
                      <Text style={styles.reactionCount}>{count}</Text>
                    </TouchableOpacity>
                  ))}

                  <View>
                    <TouchableOpacity
                      style={styles.addReactionButton}
                      onPress={() => setShowEmojiPicker(showEmojiPicker === comment.id ? null : comment.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.addReactionText}>{t.sessionDetail.react}</Text>
                    </TouchableOpacity>
                    {showEmojiPicker === comment.id && (
                      <View style={styles.emojiPicker}>
                        {EMOJI_OPTIONS.map((emoji) => (
                          <TouchableOpacity
                            key={emoji}
                            onPress={() => handleReaction(comment.id, emoji)}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={styles.emojiOption}>{emoji}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </View>
            ))}

            {isMember && (
              <View style={styles.commentForm}>
                <TextInput
                  style={styles.commentInput}
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder={t.sessionDetail.writeComment}
                  placeholderTextColor="#9ca3af"
                />
                <TouchableOpacity
                  style={[styles.postButton, posting && { opacity: 0.7 }]}
                  onPress={handlePostComment}
                  disabled={posting}
                  activeOpacity={0.8}
                >
                  <Text style={styles.postButtonText}>{posting ? t.sessionDetail.posting : t.sessionDetail.post}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f6f5f0',
  },
  headerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgePublic: {
    backgroundColor: '#d1fae5',
  },
  badgePrivate: {
    backgroundColor: '#fef3c7',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  badgeTextPublic: {
    color: '#10b981',
  },
  badgeTextPrivate: {
    color: '#d97706',
  },
  meta: {
    fontSize: 13,
    color: '#5c5c5c',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
    color: '#1e1e1e',
  },
  headerAuthor: {
    fontSize: 15,
    color: '#5c5c5c',
    marginBottom: 14,
  },
  joinButton: {
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 10,
    backgroundColor: '#d97706',
    alignSelf: 'flex-start',
  },
  joinButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  signInPrompt: {
    color: '#5c5c5c',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    color: '#1e1e1e',
  },
  memberRow: {
    marginBottom: 12,
  },
  memberInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e1e1e',
  },
  memberProgress: {
    fontSize: 12,
    color: '#5c5c5c',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#f6f5f0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#d97706',
    borderRadius: 4,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressInput: {
    width: 60,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#e5e5e0',
    fontSize: 15,
    textAlign: 'center',
    backgroundColor: '#f6f5f0',
    color: '#1e1e1e',
  },
  progressTotal: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 8,
    color: '#5c5c5c',
  },
  updateButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#fef3c7',
    alignSelf: 'flex-start',
  },
  updateButtonText: {
    color: '#d97706',
    fontWeight: '600',
    fontSize: 13,
  },
  emptyText: {
    color: '#5c5c5c',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 12,
  },
  comment: {
    borderBottomWidth: 1,
    borderBottomColor: '#e5e5e0',
    paddingBottom: 12,
    marginBottom: 12,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#d97706',
  },
  commentAuthor: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e1e1e',
  },
  commentDate: {
    fontSize: 12,
    color: '#5c5c5c',
    marginTop: 1,
  },
  commentContent: {
    fontSize: 15,
    lineHeight: 20,
    color: '#1e1e1e',
    marginBottom: 8,
  },
  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  reactionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 20,
    backgroundColor: '#f6f5f0',
    borderWidth: 1,
    borderColor: '#e5e5e0',
  },
  reactionBadgeActive: {
    backgroundColor: '#fef3c7',
  },
  reactionEmoji: {
    fontSize: 14,
  },
  reactionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5c5c5c',
  },
  addReactionButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: '#f6f5f0',
    borderWidth: 1,
    borderColor: '#e5e5e0',
  },
  addReactionText: {
    fontSize: 13,
    color: '#5c5c5c',
  },
  emojiPicker: {
    position: 'absolute',
    bottom: '100%',
    left: 0,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e5e0',
    borderRadius: 12,
    padding: 8,
    flexDirection: 'row',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 5,
    marginBottom: 6,
  },
  emojiOption: {
    fontSize: 22,
    padding: 4,
  },
  commentForm: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  commentInput: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e0',
    fontSize: 15,
    backgroundColor: '#f6f5f0',
    color: '#1e1e1e',
  },
  postButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#d97706',
    justifyContent: 'center',
  },
  postButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
})
