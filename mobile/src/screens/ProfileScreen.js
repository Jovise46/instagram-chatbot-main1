import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function ProfileScreen({ navigation }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    const userStr = await AsyncStorage.getItem('user');
    if (userStr) setUser(JSON.parse(userStr));
  };

  const logout = async () => {
    await AsyncStorage.removeItem('token');
    await AsyncStorage.removeItem('user');
    navigation.replace('Login');
  };

  if (!user) return null;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.username}>{user.username}</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="add-circle-outline" size={28} color="#262626" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="menu" size={28} color="#262626" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.profileSection}>
        <Image source={{ uri: user.avatar }} style={styles.avatar} />
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>0</Text>
            <Text style={styles.statLabel}>Posts</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>0</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>0</Text>
            <Text style={styles.statLabel}>Following</Text>
          </View>
        </View>
      </View>

      <View style={styles.bioSection}>
        <Text style={styles.displayName}>{user.displayName}</Text>
        <Text style={styles.bio}>Hi-Chat Chat User ✨</Text>
      </View>

      <TouchableOpacity style={styles.editButton}>
        <Text style={styles.editButtonText}>Edit Profile</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 50
  },
  username: { fontSize: 22, fontWeight: 'bold' },
  headerIcons: { flexDirection: 'row' },
  iconButton: { marginLeft: 16 },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16
  },
  avatar: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, borderColor: '#dbdbdb' },
  stats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginLeft: 20
  },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 20, fontWeight: 'bold' },
  statLabel: { color: '#666', marginTop: 4 },
  bioSection: { paddingHorizontal: 16, marginTop: 8 },
  displayName: { fontWeight: 'bold', fontSize: 16 },
  bio: { color: '#666', marginTop: 4 },
  editButton: {
    margin: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: '#dbdbdb',
    borderRadius: 6,
    alignItems: 'center'
  },
  editButtonText: { fontWeight: '600', fontSize: 14 },
  logoutButton: {
    margin: 16,
    padding: 12,
    backgroundColor: '#FF3040',
    borderRadius: 8,
    alignItems: 'center'
  },
  logoutText: { color: '#fff', fontWeight: 'bold', fontSize: 16 }
});
