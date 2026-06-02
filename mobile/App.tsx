import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { StatusBar } from 'expo-status-bar'
import { BookOpen, User, Compass, Plus } from 'lucide-react-native'
import { TouchableOpacity } from 'react-native'
import { I18nProvider, useI18n } from './src/i18n'
import BrowseScreen from './src/pages/Browse'
import MySessionsScreen from './src/pages/MySessions'
import ProfileScreen from './src/pages/Profile'
import AuthScreen from './src/pages/Auth'
import CreateSessionScreen from './src/pages/CreateSession'
import SessionDetailScreen from './src/pages/SessionDetail'

const Tab = createBottomTabNavigator()
const BrowseStack = createNativeStackNavigator()
const MySessionsStack = createNativeStackNavigator()
const ProfileStack = createNativeStackNavigator()

const stackScreenOptions = {
  headerStyle: { backgroundColor: '#ffffff' },
  headerTintColor: '#d97706',
  headerTitleStyle: { fontWeight: '700' as const, color: '#1e1e1e', fontSize: 17 },
  headerShadowVisible: true,
}

function BrowseStackScreen() {
  const { t } = useI18n()
  return (
    <BrowseStack.Navigator screenOptions={stackScreenOptions}>
      <BrowseStack.Screen
        name="BrowseList"
        component={BrowseScreen}
        options={({ navigation }: any) => ({
          title: t.layout.browse,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => navigation.navigate('CreateSession')}
              style={{ marginRight: 4, padding: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              activeOpacity={0.7}
            >
              <Plus size={22} color="#d97706" />
            </TouchableOpacity>
          ),
        })}
      />
      <BrowseStack.Screen
        name="SessionDetail"
        component={SessionDetailScreen}
        options={{ title: t.layout.browse }}
      />
      <BrowseStack.Screen
        name="CreateSession"
        component={CreateSessionScreen}
        options={{ title: t.createSession.title }}
      />
      <BrowseStack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ presentation: 'modal', headerShown: false }}
      />
    </BrowseStack.Navigator>
  )
}

function MySessionsStackScreen() {
  const { t } = useI18n()
  return (
    <MySessionsStack.Navigator screenOptions={stackScreenOptions}>
      <MySessionsStack.Screen
        name="MySessionsList"
        component={MySessionsScreen}
        options={({ navigation }: any) => ({
          title: t.layout.mySessions,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => navigation.navigate('CreateSession')}
              style={{ marginRight: 4, padding: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              activeOpacity={0.7}
            >
              <Plus size={22} color="#d97706" />
            </TouchableOpacity>
          ),
        })}
      />
      <MySessionsStack.Screen
        name="SessionDetail"
        component={SessionDetailScreen}
        options={{ title: t.layout.mySessions }}
      />
      <MySessionsStack.Screen
        name="CreateSession"
        component={CreateSessionScreen}
        options={{ title: t.createSession.title }}
      />
      <MySessionsStack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ presentation: 'modal', headerShown: false }}
      />
    </MySessionsStack.Navigator>
  )
}

function ProfileStackScreen() {
  const { t } = useI18n()
  return (
    <ProfileStack.Navigator screenOptions={stackScreenOptions}>
      <ProfileStack.Screen
        name="ProfileMain"
        component={ProfileScreen}
        options={{ title: t.layout.profile }}
      />
      <ProfileStack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ presentation: 'modal', headerShown: false }}
      />
    </ProfileStack.Navigator>
  )
}

function AppTabs() {
  const { t } = useI18n()
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#d97706',
        tabBarInactiveTintColor: '#9ca3af',
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopWidth: 1,
          borderTopColor: '#e5e5e0',
          height: 84,
          paddingBottom: 24,
          paddingTop: 8,
        },
      }}
    >
      <Tab.Screen
        name="BrowseTab"
        component={BrowseStackScreen}
        options={{
          tabBarLabel: t.layout.browse,
          tabBarIcon: ({ color, size }) => <Compass size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="MySessionsTab"
        component={MySessionsStackScreen}
        options={{
          tabBarLabel: t.layout.mySessions,
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileStackScreen}
        options={{
          tabBarLabel: t.layout.profile,
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tab.Navigator>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <StatusBar style="auto" />
      <NavigationContainer>
        <AppTabs />
      </NavigationContainer>
    </I18nProvider>
  )
}
