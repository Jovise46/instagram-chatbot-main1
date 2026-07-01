import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
  RefreshControl,
  TextInput
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSocket } from '../context/SocketContext';
import api from '../api/api';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
dayjs.extend(relativeTime);

export default function ChatListScreen({ navigation }) {
  const [conversations, setConversations] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const { socket } = useSocket();
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    loadUser();
    loadConversations();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadConversations();
    }, [])
  );

  useEffect(() => {
    if (!socket) return;

    socket.on('new_message', ({ conversationId }) => {
      loadConversations();
    });

    socket.on('user_online', () => loadConversations());
    socket.on('user_offline', () => loadConversations());

    return () => {
      socket.off('new_message');
      socket.off('user_online');
      socket.off('user_offline');
    };
  }, [socket]);

  const loadUser = async () => {
    const userStr = await AsyncStorage.getItem('user');
    if (userStr) setCurrentUser(JSON.parse(userStr));
  };

  const loadConversations = async () => {
    try {
      const response = await api.get('/conversations');
      setConversations(response.data);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
  };

  const searchUsers = async (query) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    try {
      const response = await api.get(`/users/search?q=${query}`);
      setSearchResults(response.data);
    } catch (error) {
      console.error(error);
    }
  };

  const startConversation = async (userId) => {
    try {
      const response = await api.post('/conversations', { participantId: userId });
      setSearchQuery('');
      setSearchResults([]);
      navigation.navigate('Chat', { conversation: response.data });
    } catch (error) {
      console.error(error);
    }
  };

  const startBotChat = async () => {
    try {
      const response = await api.post('/bot/conversation');
      navigation.navigate('Chat', { conversation: response.data });
    } catch (error) {
      console.error(error);
    }
  };

  const getOtherParticipant = (conversation) => {
    return conversation.participants.find(p => p._id !== currentUser?.id);
  };

  const renderConversation = ({ item }) => {
    const otherUser = getOtherParticipant(item);
    if (!otherUser) return null;

    const lastMessage = item.lastMessage;
    const isOnline = otherUser.status === 'online';

    return (
      <TouchableOpacity 
        style={styles.conversationItem}
        onPress={() => navigation.navigate('Chat', { conversation: item })}
      >
        <View style={styles.avatarContainer}>
          <Image 
            source={{ uri: otherUser.avatar }} 
            style={styles.avatar} 
          />
          {isOnline && <View style={styles.onlineIndicator} />}
        </View>
        
        <View style={styles.conversationInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.username}>{otherUser.displayName || otherUser.username}</Text>
            {lastMessage && (
              <Text style={styles.time}>
                {dayjs(lastMessage.createdAt).fromNow()}
              </Text>
            )}
          </View>
          
          <Text style={styles.lastMessage} numberOfLines={1}>
            {lastMessage ? lastMessage.content : 'Start chatting...'}
          </Text>
        </View>
        
        {item.unreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>{item.unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity onPress={startBotChat}>
          <Ionicons name="flash" size={24} color="#E1306C" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="#999" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search users..."
          value={searchQuery}
          onChangeText={searchUsers}
        />
      </View>

      {searchResults.length > 0 && (
        <View style={styles.searchResults}>
          <FlatList
            data={searchResults}
            keyExtractor={(item) => item._id}
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={styles.searchItem}
                onPress={() => startConversation(item._id)}
              >
                <Image source={{ uri: item.avatar }} style={styles.searchAvatar} />
                <View>
                  <Text style={styles.searchName}>{item.displayName || item.username}</Text>
                  <Text style={styles.searchUsername}>@{item.username}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      <FlatList
        data={conversations}
        keyExtractor={(item) => item._id}
        renderItem={renderConversation}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadConversations} />
        }
        contentContainerStyle={styles.listContainer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 50,
    borderBottomWidth: 0.5,
    borderBottomColor: '#dbdbdb'
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#efefef',
    margin: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    height: 40
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15 },
  searchResults: {
    position: 'absolute',
    top: 140,
    left: 10,
    right: 10,
    backgroundColor: '#fff',
    borderRadius: 10,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    zIndex: 100,
    maxHeight: 300
  },
  searchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#efefef'
  },
  searchAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  searchName: { fontWeight: '600', fontSize: 15 },
  searchUsername: { color: '#999', fontSize: 13 },
  listContainer: { paddingBottom: 20 },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#efefef'
  },
  avatarContainer: { position: 'relative', marginRight: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#00D26A',
    borderWidth: 2,
    borderColor: '#fff'
  },
  conversationInfo: { flex: 1 },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  username: { fontWeight: '600', fontSize: 15 },
  time: { color: '#999', fontSize: 12 },
  lastMessage: { color: '#666', fontSize: 14 },
  unreadBadge: {
    backgroundColor: '#0095F6',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8
  },
  unreadText: { color: '#fff', fontSize: 12, fontWeight: 'bold', paddingHorizontal: 6 }
});