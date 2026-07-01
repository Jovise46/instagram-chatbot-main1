import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSocket } from '../context/SocketContext';
import api from '../api/api';
import dayjs from 'dayjs';

export default function ChatScreen({ route, navigation }) {
  const { conversation } = route.params;
  const { socket } = useSocket();
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [otherUser, setOtherUser] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [recording, setRecording] = useState(null);
  const flatListRef = useRef(null);

  useEffect(() => {
    loadUser();
    loadMessages();
    joinConversation();

    return () => {
      if (socket) socket.emit('leave_conversation', conversation._id);
    };
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('new_message', ({ message, conversationId }) => {
      if (conversationId === conversation._id) {
        setMessages(prev => {
          if (prev.find(m => m._id === message._id)) return prev;
          return [...prev, message];
        });
        scrollToBottom();
      }
    });

    socket.on('user_typing', ({ userId, isTyping: typing }) => {
      if (userId !== currentUser?.id) {
        setIsTyping(typing);
      }
    });

    socket.on('messages_read', () => {
      setMessages(prev => prev.map(m => ({ ...m, isRead: true })));
    });

    return () => {
      socket.off('new_message');
      socket.off('user_typing');
      socket.off('messages_read');
    };
  }, [socket, currentUser]);

  const loadUser = async () => {
    const userStr = await AsyncStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      setCurrentUser(user);
      const other = conversation.participants.find(p => p._id !== user.id);
      setOtherUser(other);
    }
  };

  const loadMessages = async () => {
    try {
      const response = await api.get(`/messages/${conversation._id}`);
      setMessages(response.data);
      setLoading(false);
      scrollToBottom();
      markAsRead();
    } catch (error) {
      console.error(error);
      setLoading(false);
    }
  };

  const joinConversation = () => {
    if (socket) socket.emit('join_conversation', conversation._id);
  };

  const markAsRead = () => {
    if (socket) socket.emit('mark_read', { conversationId: conversation._id });
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const sendMessage = () => {
    if (!inputText.trim()) return;

    socket.emit('send_message', {
      conversationId: conversation._id,
      content: inputText.trim(),
      type: 'text'
    });

    setInputText('');
    socket.emit('typing', { conversationId: conversation._id, isTyping: false });
  };

  const handleTyping = (text) => {
    setInputText(text);
    socket.emit('typing', { 
      conversationId: conversation._id, 
      isTyping: text.length > 0 
    });
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
      base64: true
    });

    if (!result.canceled) {
      // Upload to Cloudinary (free tier) or send base64
      // For demo, we'll send as text reference
      socket.emit('send_message', {
        conversationId: conversation._id,
        content: '📷 Photo',
        type: 'image',
        mediaUrl: result.assets[0].uri
      });
    }
  };

  const startRecording = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant microphone access');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(recording);
    } catch (err) {
      console.error('Failed to start recording', err);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);
      
      // In production, upload to server and get URL
      socket.emit('send_message', {
        conversationId: conversation._id,
        content: '🎤 Voice message',
        type: 'voice',
        mediaUrl: uri,
        voiceDuration: 5 // Calculate actual duration
      });
    } catch (error) {
      console.error(error);
    }
  };

  const initiateCall = () => {
    navigation.navigate('VoiceCall', {
      userId: otherUser?._id,
      userName: otherUser?.displayName || otherUser?.username,
      isIncoming: false
    });
  };

  const renderMessage = ({ item }) => {
    const isMe = item.sender._id === currentUser?.id;
    
    return (
      <View style={[
        styles.messageContainer,
        isMe ? styles.myMessage : styles.theirMessage
      ]}>
        {!isMe && (
          <Image source={{ uri: item.sender.avatar }} style={styles.messageAvatar} />
        )}
        
        <View style={[
          styles.messageBubble,
          isMe ? styles.myBubble : styles.theirBubble
        ]}>
          {item.type === 'image' ? (
            <Image source={{ uri: item.mediaUrl }} style={styles.messageImage} />
          ) : item.type === 'voice' ? (
            <View style={styles.voiceContainer}>
              <Ionicons name="play" size={18} color={isMe ? '#fff' : '#262626'} />
              <View style={styles.voiceWave}>
                {[...Array(20)].map((_, i) => (
                  <View key={i} style={[
                    styles.waveBar,
                    { 
                      height: Math.random() * 20 + 5,
                      backgroundColor: isMe ? 'rgba(255,255,255,0.7)' : '#999'
                    }
                  ]} />
                ))}
              </View>
              <Text style={[styles.voiceDuration, isMe && styles.myText]}>
                {item.voiceDuration || 0}"
              </Text>
            </View>
          ) : (
            <Text style={[
              styles.messageText,
              isMe ? styles.myText : styles.theirText
            ]}>
              {item.content}
            </Text>
          )}
          
          <View style={styles.messageMeta}>
            <Text style={[
              styles.messageTime,
              isMe ? styles.myTime : styles.theirTime
            ]}>
              {dayjs(item.createdAt).format('h:mm A')}
            </Text>
            {isMe && (
              <Ionicons 
                name={item.isRead ? "checkmark-done" : "checkmark"} 
                size={14} 
                color={item.isRead ? "#4FC3F7" : "#fff"} 
                style={{ marginLeft: 4 }}
              />
            )}
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#0095F6" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#262626" />
        </TouchableOpacity>
        
        <View style={styles.headerCenter}>
          <Image 
            source={{ uri: otherUser?.avatar }} 
            style={styles.headerAvatar} 
          />
          <View>
            <Text style={styles.headerName}>{otherUser?.displayName || otherUser?.username}</Text>
            {otherUser?.status === 'online' && (
              <Text style={styles.headerStatus}>Active now</Text>
            )}
          </View>
        </View>
        
        <TouchableOpacity onPress={initiateCall}>
          <Ionicons name="call" size={22} color="#262626" />
        </TouchableOpacity>
      </View>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messagesList}
        onContentSizeChange={scrollToBottom}
      />

      {/* Typing Indicator */}
      {isTyping && (
        <View style={styles.typingContainer}>
          <Text style={styles.typingText}>{otherUser?.displayName} is typing...</Text>
        </View>
      )}

      {/* Input Area */}
      <View style={styles.inputContainer}>
        <TouchableOpacity onPress={pickImage} style={styles.inputButton}>
          <Ionicons name="image" size={24} color="#0095F6" />
        </TouchableOpacity>

        <TouchableOpacity 
          onPressIn={startRecording}
          onPressOut={stopRecording}
          style={[styles.inputButton, recording && styles.recordingButton]}
        >
          <Ionicons name="mic" size={24} color={recording ? '#FF3040' : '#0095F6'} />
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Message..."
          value={inputText}
          onChangeText={handleTyping}
          multiline
        />

        <TouchableOpacity 
          onPress={sendMessage}
          disabled={!inputText.trim()}
          style={[styles.sendButton, !inputText.trim() && styles.sendButtonDisabled]}
        >
          <Ionicons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    paddingTop: 50,
    borderBottomWidth: 0.5,
    borderBottomColor: '#dbdbdb',
    backgroundColor: '#fff'
  },
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginLeft: 12
  },
  headerAvatar: { width: 36, height: 36, borderRadius: 18, marginRight: 10 },
  headerName: { fontWeight: '600', fontSize: 16 },
  headerStatus: { color: '#00D26A', fontSize: 12 },
  messagesList: { padding: 12, paddingBottom: 20 },
  messageContainer: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'flex-end'
  },
  myMessage: { justifyContent: 'flex-end' },
  theirMessage: { justifyContent: 'flex-start' },
  messageAvatar: { width: 28, height: 28, borderRadius: 14, marginRight: 8 },
  messageBubble: {
    maxWidth: '75%',
    padding: 12,
    borderRadius: 20
  },
  myBubble: {
    backgroundColor: '#0095F6',
    borderBottomRightRadius: 4
  },
  theirBubble: {
    backgroundColor: '#efefef',
    borderBottomLeftRadius: 4
  },
  messageText: { fontSize: 15, lineHeight: 20 },
  myText: { color: '#fff' },
  theirText: { color: '#262626' },
  messageMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    justifyContent: 'flex-end'
  },
  messageTime: { fontSize: 11 },
  myTime: { color: 'rgba(255,255,255,0.7)' },
  theirTime: { color: '#999' },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 12
  },
  voiceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 200
  },
  voiceWave: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 8,
    height: 30
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
    marginHorizontal: 1
  },
  voiceDuration: { fontSize: 12, color: '#999' },
  typingContainer: { paddingHorizontal: 16, paddingBottom: 4 },
  typingText: { color: '#999', fontSize: 12, fontStyle: 'italic' },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderTopWidth: 0.5,
    borderTopColor: '#dbdbdb',
    backgroundColor: '#fff'
  },
  inputButton: { padding: 8 },
  recordingButton: { backgroundColor: '#FFE4E1', borderRadius: 20 },
  input: {
    flex: 1,
    backgroundColor: '#efefef',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 15,
    marginHorizontal: 4
  },
  sendButton: {
    backgroundColor: '#0095F6',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center'
  },
  sendButtonDisabled: { backgroundColor: '#B2DFFC' }
});