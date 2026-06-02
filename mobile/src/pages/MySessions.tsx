import { useEffect, useState, useCallback } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  FlatList,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { supabase } from '../utils/supabase'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { Session } from '../types'

export default function MySessionsScreen({ navigation }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchMySessions = useCallback(async () => {
    if (!user) {
      setLoading(false)
      setRefreshing(false)
      return
    }
    const { data } = await supabase
      .from('session_members')
      .select('session_id')
      .eq('user_id', user.id)
    if (!data) { setLoading(false); setRefreshing(false); return }

    const sessionIds = data.map((d) => d.session_id)
    const { data: sessionsData } = await supabase
      .from('sessions')
      .select('*, host:profiles(username)')
      .in('id', sessionIds)
      .order('created_at', { ascending: false })

    if (sessionsData) {
      const enriched = await Promise.all(
        sessionsData.map(async (s: any) => {
          const { count } = await supabase
            .from('session_members')
            .select('*', { count: 'exact', head: true })
            .eq('session_id', s.id)
          return { ...s, host: s.host, member_count: count || 0 }
        })
      )
      setSessions(enriched)
    }
    setLoading(false)
    setRefreshing(false)
  }, [user])

  useEffect(() => {
    fetchMySessions()
  }, [fetchMySessions])

  const onRefresh = () => {
    setRefreshing(true)
    fetchMySessions()
  }

  const renderItem = ({ item }: { item: Session }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('SessionDetail', { id: item.id })}
      activeOpacity={0.8}
    >
      <View style={styles.row}>
        <View style={[styles.badge, item.visibility === 'public' ? styles.badgePublic : styles.badgePrivate]}>
          <Text style={[styles.badgeText, item.visibility === 'public' ? styles.badgeTextPublic : styles.badgeTextPrivate]}>
            {item.visibility === 'public' ? t.common.public : t.common.private}
          </Text>
        </View>
        <Text style={styles.meta}>
          {item.member_count} {item.member_count !== 1 ? t.mySessions.readers : t.mySessions.reader}
        </Text>
      </View>
      <Text style={styles.title}>{item.book_title}</Text>
      <Text style={styles.author}>{t.common.by} {item.book_author}</Text>
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {t.mySessions.hostedBy} {item.host?.username || t.common.unknown} • {item.total_chapters} {t.mySessions.chapters}
        </Text>
      </View>
    </TouchableOpacity>
  )

  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.mySessions.signInRequired}</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 20, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.mySessions.loading}</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t.mySessions.noSessions}</Text>
            <Text style={styles.emptyHint}>{t.mySessions.emptyHint}</Text>
          </View>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f6f5f0',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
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
    marginBottom: 8,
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
    fontWeight: '600',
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
    fontSize: 12,
    color: '#5c5c5c',
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    color: '#1e1e1e',
  },
  author: {
    fontSize: 14,
    color: '#5c5c5c',
    marginTop: 2,
  },
  footer: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e5e5e0',
  },
  footerText: {
    fontSize: 12,
    color: '#5c5c5c',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    color: '#5c5c5c',
    fontSize: 14,
    textAlign: 'center',
  },
  emptyHint: {
    color: '#5c5c5c',
    marginTop: 8,
    fontSize: 14,
  },
})
