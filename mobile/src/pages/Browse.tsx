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
import { Session } from '../types'
import { useI18n } from '../i18n'

export default function BrowseScreen({ navigation }: any) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const { t } = useI18n()

  const fetchSessions = useCallback(async () => {
    const { data, error } = await supabase
      .from('sessions')
      .select('*, host:profiles(username)')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })

    if (!error && data) {
      const enriched = await Promise.all(
        data.map(async (s: any) => {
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
  }, [])

  useEffect(() => {
    fetchSessions()
  }, [fetchSessions])

  const onRefresh = () => {
    setRefreshing(true)
    fetchSessions()
  }

  const renderItem = ({ item }: { item: Session }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('SessionDetail', { id: item.id })}
      activeOpacity={0.8}
    >
      <View style={styles.row}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {item.visibility === 'public' ? t.common.public : t.common.private}
          </Text>
        </View>
        <Text style={styles.meta}>
          {item.member_count} {item.member_count !== 1 ? t.browse.readers : t.browse.reader}
        </Text>
      </View>
      <Text style={styles.title}>{item.book_title}</Text>
      <Text style={styles.author}>{t.common.by} {item.book_author}</Text>
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {t.browse.hostedBy} {item.host?.username || t.common.unknown} • {item.total_chapters} {t.browse.chapters}
        </Text>
      </View>
    </TouchableOpacity>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 20, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.browse.loading}</Text>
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
            <Text style={styles.emptyText}>{t.browse.noSessions}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('CreateSession')}>
              <Text style={styles.emptyLink}>{t.browse.createSession}</Text>
            </TouchableOpacity>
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
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#d97706',
    letterSpacing: 0.5,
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
  emptyLink: {
    color: '#d97706',
    fontWeight: '600',
    marginTop: 8,
    fontSize: 14,
  },
})
