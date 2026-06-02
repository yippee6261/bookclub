import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'

export default function ProfileScreen({ navigation }: any) {
  const { user, signOut } = useAuth()
  const { lang, setLang, t } = useI18n()

  const handleSignOut = async () => {
    await signOut()
  }

  const toggleLang = () => {
    setLang(lang === 'en' ? 'my' : 'en')
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <View style={styles.card}>
        {user ? (
          <>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user.username || 'U')[0].toUpperCase()}
              </Text>
            </View>
            <Text style={styles.username}>{user.username}</Text>

            <View style={styles.langRow}>
              <Text style={styles.langLabel}>{t.profile.language}</Text>
              <TouchableOpacity style={styles.langButton} onPress={toggleLang} activeOpacity={0.8}>
                <Text style={styles.langButtonText}>
                  {lang === 'en' ? t.profile.burmese : t.profile.english}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.button} onPress={handleSignOut} activeOpacity={0.8}>
              <Text style={styles.buttonText}>{t.profile.logOut}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.guestText}>{t.profile.notSignedIn}</Text>
            <TouchableOpacity
              style={styles.button}
              onPress={() => navigation.navigate('Auth')}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>{t.layout.signIn}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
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
    padding: 24,
    margin: 16,
    marginTop: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#d97706',
  },
  username: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e1e1e',
    marginBottom: 16,
  },
  guestText: {
    fontSize: 16,
    color: '#5c5c5c',
    marginBottom: 16,
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  langLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e1e1e',
  },
  langButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#fef3c7',
  },
  langButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#d97706',
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 10,
    backgroundColor: '#d97706',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
})
