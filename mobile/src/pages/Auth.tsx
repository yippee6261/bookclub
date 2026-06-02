import { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'

export default function AuthScreen({ navigation }: any) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { signIn, signUp } = useAuth()
  const { t } = useI18n()

  const handleSubmit = async () => {
    setError('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await signIn(email, password)
      } else {
        await signUp(email, password, username)
      }
      navigation.goBack()
    } catch (err: any) {
      setError(err.message || t.auth.error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f6f5f0' }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.card}>
            <Text style={styles.title}>
              {mode === 'login' ? t.auth.welcomeBack : t.auth.joinClub}
            </Text>
            <Text style={styles.subtitle}>
              {mode === 'login' ? t.auth.signInSubtitle : t.auth.registerSubtitle}
            </Text>

            {error.length > 0 && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {mode === 'register' && (
              <TextInput
                style={styles.input}
                placeholder={t.auth.username}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            )}
            <TextInput
              style={styles.input}
              placeholder={t.auth.email}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <TextInput
              style={styles.input}
              placeholder={t.auth.password}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>
                {loading ? t.auth.pleaseWait : mode === 'login' ? t.auth.signIn : t.auth.createAccount}
              </Text>
            </TouchableOpacity>

            <View style={styles.toggleRow}>
              <Text style={styles.toggleText}>
                {mode === 'login' ? t.auth.noAccount : t.auth.alreadyMember}{' '}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  setError('')
                }}
              >
                <Text style={styles.toggleLink}>
                  {mode === 'login' ? t.auth.signUp : t.auth.signIn}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
    color: '#1e1e1e',
  },
  subtitle: {
    textAlign: 'center',
    color: '#5c5c5c',
    marginBottom: 20,
    fontSize: 14,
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
  input: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e0',
    fontSize: 15,
    marginBottom: 12,
    backgroundColor: '#f6f5f0',
    color: '#1e1e1e',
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
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  toggleText: {
    fontSize: 14,
    color: '#5c5c5c',
  },
  toggleLink: {
    fontSize: 14,
    color: '#d97706',
    fontWeight: '600',
  },
})
