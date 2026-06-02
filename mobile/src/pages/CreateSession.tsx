import { useState } from 'react'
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

export default function CreateSessionScreen({ navigation }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [chapters, setChapters] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    if (!user) return
    setError('')
    setLoading(true)

    const totalChapters = parseInt(chapters, 10)
    if (isNaN(totalChapters) || totalChapters < 1) {
      setError(t.createSession.invalidChapters)
      setLoading(false)
      return
    }

    const { data, error: insertError } = await supabase
      .from('sessions')
      .insert({
        host_id: user.id,
        book_title: title,
        book_author: author,
        total_chapters: totalChapters,
        visibility,
      })
      .select()
      .single()

    if (insertError) {
      setError(insertError.message)
      setLoading(false)
      return
    }

    await supabase.from('session_members').insert({
      session_id: data.id,
      user_id: user.id,
    })

    setLoading(false)
    navigation.replace('SessionDetail', { id: data.id })
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={{ padding: 40, alignItems: 'center' }}>
          <Text style={{ color: '#5c5c5c' }}>{t.createSession.signInRequired}</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Text style={styles.headerTitle}>{t.createSession.title}</Text>

          {error.length > 0 && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.label}>{t.createSession.bookTitle}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder={t.createSession.bookTitlePlaceholder}
              placeholderTextColor="#9ca3af"
            />

            <Text style={styles.label}>{t.createSession.author}</Text>
            <TextInput
              style={styles.input}
              value={author}
              onChangeText={setAuthor}
              placeholder={t.createSession.authorPlaceholder}
              placeholderTextColor="#9ca3af"
            />

            <Text style={styles.label}>{t.createSession.totalChapters}</Text>
            <TextInput
              style={styles.input}
              value={chapters}
              onChangeText={setChapters}
              keyboardType="number-pad"
              placeholder={t.createSession.totalChaptersPlaceholder}
              placeholderTextColor="#9ca3af"
            />

            <Text style={styles.label}>{t.createSession.visibility}</Text>
            <View style={styles.visibilityRow}>
              <TouchableOpacity
                style={[styles.visButton, visibility === 'public' && styles.visButtonActive]}
                onPress={() => setVisibility('public')}
                activeOpacity={0.8}
              >
                <Text style={[styles.visButtonText, visibility === 'public' && styles.visButtonTextActive]}>
                  {t.createSession.public}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.visButton, visibility === 'private' && styles.visButtonActive]}
                onPress={() => setVisibility('private')}
                activeOpacity={0.8}
              >
                <Text style={[styles.visButtonText, visibility === 'private' && styles.visButtonTextActive]}>
                  {t.createSession.private}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>
                {loading ? t.createSession.creating : t.createSession.createSession}
              </Text>
            </TouchableOpacity>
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
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 16,
    color: '#1e1e1e',
  },
  errorBox: {
    backgroundColor: '#fee2e2',
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    color: '#991b1b',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    color: '#1e1e1e',
  },
  input: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e0',
    fontSize: 15,
    marginBottom: 14,
    backgroundColor: '#f6f5f0',
    color: '#1e1e1e',
  },
  visibilityRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  visButton: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e0',
    backgroundColor: '#f6f5f0',
    alignItems: 'center',
  },
  visButtonActive: {
    borderColor: '#d97706',
    backgroundColor: '#fef3c7',
  },
  visButtonText: {
    fontWeight: '600',
    fontSize: 14,
    color: '#5c5c5c',
  },
  visButtonTextActive: {
    color: '#d97706',
  },
  button: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#d97706',
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
})
