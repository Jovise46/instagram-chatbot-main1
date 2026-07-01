import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Vibration
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSocket } from '../context/SocketContext';

export default function VoiceCallScreen({ route, navigation }) {
  const { userId, userName, isIncoming, signal: incomingSignal } = route.params;
  const { socket } = useSocket();
  const [callStatus, setCallStatus] = useState(isIncoming ? 'incoming' : 'calling');
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const timerRef = useRef(null);
  const peerConnection = useRef(null);

  useEffect(() => {
    if (!socket) return;

    if (isIncoming) {
      Vibration.vibrate([500, 500, 500]);
    } else {
      // Initiate call
      socket.emit('call_user', { userId, callType: 'voice' });
    }

    socket.on('call_accepted', () => {
      setCallStatus('connected');
      startTimer();
    });

    socket.on('call_rejected', () => {
      setCallStatus('rejected');
      setTimeout(() => navigation.goBack(), 2000);
    });

    socket.on('call_ended', () => {
      endCall();
    });

    return () => {
      socket.off('call_accepted');
      socket.off('call_rejected');
      socket.off('call_ended');
      clearInterval(timerRef.current);
      Vibration.cancel();
    };
  }, [socket]);

  const startTimer = () => {
    timerRef.current = setInterval(() => {
      setDuration(prev => prev + 1);
    }, 1000);
  };

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const acceptCall = () => {
    socket.emit('answer_call', { to: userId });
    setCallStatus('connected');
    startTimer();
    Vibration.cancel();
  };

  const rejectCall = () => {
    socket.emit('reject_call', { to: userId });
    navigation.goBack();
  };

  const endCall = () => {
    socket.emit('end_call', { to: userId });
    clearInterval(timerRef.current);
    navigation.goBack();
  };

  const toggleMute = () => setIsMuted(!isMuted);
  const toggleSpeaker = () => setIsSpeaker(!isSpeaker);

  return (
    <View style={styles.container}>
      {/* Background Gradient Effect */}
      <View style={styles.background}>
        <View style={[styles.circle, styles.circle1]} />
        <View style={[styles.circle, styles.circle2]} />
        <View style={[styles.circle, styles.circle3]} />
      </View>

      {/* Caller Info */}
      <View style={styles.callerInfo}>
        <Image 
          source={{ uri: 'https://via.placeholder.com/150' }} 
          style={styles.callerAvatar} 
        />
        <Text style={styles.callerName}>{userName}</Text>
        <Text style={styles.callStatus}>
          {callStatus === 'incoming' && 'Incoming call...'}
          {callStatus === 'calling' && 'Calling...'}
          {callStatus === 'connected' && formatDuration(duration)}
          {callStatus === 'rejected' && 'Call rejected'}
        </Text>
      </View>

      {/* Call Controls */}
      <View style={styles.controls}>
        {callStatus === 'incoming' ? (
          <View style={styles.incomingButtons}>
            <TouchableOpacity 
              style={[styles.controlButton, styles.rejectButton]}
              onPress={rejectCall}
            >
              <Ionicons name="close" size={32} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.controlButton, styles.acceptButton]}
              onPress={acceptCall}
            >
              <Ionicons name="call" size={32} color="#fff" />
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.controlRow}>
              <TouchableOpacity 
                style={[styles.controlButton, isMuted && styles.activeButton]}
                onPress={toggleMute}
              >
                <Ionicons 
                  name={isMuted ? "mic-off" : "mic"} 
                  size={24} 
                  color="#fff" 
                />
                <Text style={styles.controlLabel}>Mute</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.controlButton, isSpeaker && styles.activeButton]}
                onPress={toggleSpeaker}
              >
                <Ionicons 
                  name={isSpeaker ? "volume-high" : "volume-medium"} 
                  size={24} 
                  color="#fff" 
                />
                <Text style={styles.controlLabel}>Speaker</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.controlButton}>
                <Ionicons name="videocam" size={24} color="#fff" />
                <Text style={styles.controlLabel}>Video</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity 
              style={[styles.controlButton, styles.endCallButton]}
              onPress={endCall}
            >
              <Ionicons name="call" size={32} color="#fff" />
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    justifyContent: 'space-between',
    paddingVertical: 60
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden'
  },
  circle: {
    position: 'absolute',
    borderRadius: 1000,
    opacity: 0.3
  },
  circle1: {
    width: 300,
    height: 300,
    backgroundColor: '#E1306C',
    top: -50,
    left: -50
  },
  circle2: {
    width: 250,
    height: 250,
    backgroundColor: '#833AB4',
    bottom: 100,
    right: -50
  },
  circle3: {
    width: 200,
    height: 200,
    backgroundColor: '#F77737',
    bottom: -30,
    left: 50
  },
  callerInfo: {
    alignItems: 'center',
    marginTop: 40
  },
  callerAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: '#E1306C'
  },
  callerName: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 20
  },
  callStatus: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    marginTop: 8
  },
  controls: {
    alignItems: 'center',
    paddingHorizontal: 40
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 40
  },
  controlButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.2)'
  },
  activeButton: {
    backgroundColor: '#0095F6'
  },
  controlLabel: {
    color: '#fff',
    fontSize: 12,
    marginTop: 8,
    position: 'absolute',
    bottom: -20
  },
  incomingButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '80%'
  },
  acceptButton: {
    backgroundColor: '#00D26A',
    width: 70,
    height: 70,
    borderRadius: 35
  },
  rejectButton: {
    backgroundColor: '#FF3040',
    width: 70,
    height: 70,
    borderRadius: 35
  },
  endCallButton: {
    backgroundColor: '#FF3040',
    width: 70,
    height: 70,
    borderRadius: 35,
    marginTop: 20
  }
});