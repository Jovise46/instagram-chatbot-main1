require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const User = require('./models/User');
const Message = require('./models/Message');
const Conversation = require('./models/Conversation');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// MongoDB Connection (FREE TIER)
mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://username:password@cluster.mongodb.net/Hi-Chat-chat?retryWrites=true&w=majority')
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('MongoDB Error:', err));

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key-change-this';

// Auth Middleware
const authMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication error'));
    
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) return next(new Error('User not found'));
    
    socket.userId = user._id.toString();
    socket.user = user;
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
};

io.use(authMiddleware);

// Store active users
const activeUsers = new Map();
const callRooms = new Map();

// 🔥 BOT RESPONSES (Hi-Chat-style AI Bot)
const botResponses = {
  greetings: ['Hey! 👋', 'What\'s up! ✨', 'Hello there! 🌟', 'Hi! How are you? 💫'],
  default: [
    'That\'s interesting! Tell me more 🤔',
    'I feel you! 💯',
    'OMG really? 😱',
    'Haha that\'s funny! 😂',
    'I totally get that 👍',
    'Nice! 🔥',
    'Love that for you! 💕',
    'Say more... 👀'
  ],
  compliments: ['You look amazing today! ✨', 'Your vibe is unmatched! 🔥', 'Slaying as always! 💅'],
  questions: {
    'how are you': 'I\'m great, thanks for asking! How about you? 😊',
    'what are you doing': 'Just chilling, waiting for your messages! 📱',
    'who are you': 'I\'m your Hi-Chat-style AI bot! Ready to chat 24/7 🤖✨'
  }
};

const getBotReply = (message) => {
  const lower = message.toLowerCase();
  
  for (const [key, response] of Object.entries(botResponses.questions)) {
    if (lower.includes(key)) return response;
  }
  
  if (lower.match(/hello|hi|hey|sup/)) {
    return botResponses.greetings[Math.floor(Math.random() * botResponses.greetings.length)];
  }
  
  if (lower.match(/love|like|crush/)) {
    return 'Aww that\'s so sweet! 💕 Tell me everything!';
  }
  
  if (lower.match(/sad|bad|upset|angry/)) {
    return 'I\'m here for you! Want to talk about it? 🫂';
  }
  
  return botResponses.default[Math.floor(Math.random() * botResponses.default.length)];
};

// Socket.IO Events
io.on('connection', (socket) => {
  console.log('🔌 User connected:', socket.userId);
  
  // Update user status
  activeUsers.set(socket.userId, socket.id);
  User.findByIdAndUpdate(socket.userId, { 
    status: 'online', 
    socketId: socket.id,
    lastSeen: new Date()
  }).exec();
  
  // Broadcast online status
  socket.broadcast.emit('user_online', { userId: socket.userId });
  
  // Join personal room
  socket.join(socket.userId);
  
  // 📨 SEND MESSAGE
  socket.on('send_message', async (data) => {
    try {
      const { conversationId, content, type = 'text', mediaUrl, voiceDuration, replyTo } = data;
      
      // Create message
      const message = new Message({
        conversationId,
        sender: socket.userId,
        content,
        type,
        mediaUrl,
        voiceDuration,
        replyTo
      });
      
      await message.save();
      await message.populate('sender', 'username displayName avatar');
      
      // Update conversation
      await Conversation.findByIdAndUpdate(conversationId, {
        lastMessage: message._id,
        $inc: { [`unreadCount.${conversationId}`]: 1 }
      });
      
      // Get conversation to find recipients
      const conversation = await Conversation.findById(conversationId).populate('participants');
      
      // Emit to all participants
      conversation.participants.forEach(participant => {
        const participantId = participant._id.toString();
        io.to(participantId).emit('new_message', {
          message,
          conversationId
        });
      });
      
      // 🤖 BOT AUTO-REPLY (if chatting with bot)
      const botUser = conversation.participants.find(p => p.isBot);
      if (botUser && botUser._id.toString() !== socket.userId) {
        setTimeout(async () => {
          const botReply = new Message({
            conversationId,
            sender: botUser._id,
            content: getBotReply(content),
            type: 'text'
          });
          await botReply.save();
          await botReply.populate('sender', 'username displayName avatar');
          
          conversation.participants.forEach(participant => {
            io.to(participantId).emit('new_message', {
              message: botReply,
              conversationId
            });
          });
        }, 1500 + Math.random() * 2000); // Natural delay
      }
      
    } catch (error) {
      socket.emit('error', { message: error.message });
    }
  });
  
  // 📞 VOICE CALL SIGNALING (WebRTC)
  socket.on('call_user', (data) => {
    const { userId, signal, callType = 'voice' } = data;
    const caller = socket.user;
    
    io.to(userId).emit('incoming_call', {
      from: socket.userId,
      callerName: caller.displayName || caller.username,
      callerAvatar: caller.avatar,
      signal,
      callType,
      roomId: uuidv4()
    });
  });
  
  socket.on('answer_call', (data) => {
    const { to, signal } = data;
    io.to(to).emit('call_accepted', {
      signal,
      from: socket.userId
    });
  });
  
  socket.on('reject_call', (data) => {
    const { to } = data;
    io.to(to).emit('call_rejected', { from: socket.userId });
  });
  
  socket.on('end_call', (data) => {
    const { to } = data;
    io.to(to).emit('call_ended', { from: socket.userId });
  });
  
  socket.on('ice_candidate', (data) => {
    const { to, candidate } = data;
    io.to(to).emit('ice_candidate', { candidate, from: socket.userId });
  });
  
  // 🔔 TYPING INDICATOR
  socket.on('typing', (data) => {
    const { conversationId, isTyping } = data;
    socket.to(conversationId).emit('user_typing', {
      userId: socket.userId,
      isTyping
    });
  });
  
  // 👁️ READ RECEIPTS
  socket.on('mark_read', async (data) => {
    const { conversationId } = data;
    await Message.updateMany(
      { conversationId, sender: { $ne: socket.userId }, isRead: false },
      { $set: { isRead: true }, $push: { readBy: socket.userId } }
    );
    
    socket.to(conversationId).emit('messages_read', { by: socket.userId });
  });
  
  // 💬 JOIN CONVERSATION
  socket.on('join_conversation', (conversationId) => {
    socket.join(conversationId);
  });
  
  socket.on('leave_conversation', (conversationId) => {
    socket.leave(conversationId);
  });
  
  // 🔌 DISCONNECT
  socket.on('disconnect', async () => {
    activeUsers.delete(socket.userId);
    await User.findByIdAndUpdate(socket.userId, {
      status: 'offline',
      lastSeen: new Date(),
      socketId: null
    });
    socket.broadcast.emit('user_offline', { userId: socket.userId });
    console.log('❌ User disconnected:', socket.userId);
  });
});

// REST API ENDPOINTS

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, displayName, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const user = new User({
      username,
      displayName,
      password: hashedPassword
    });
    
    await user.save();
    
    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user: { id: user._id, username, displayName, avatar: user.avatar } });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: '30d' });
    res.json({ 
      token, 
      user: { 
        id: user._id, 
        username: user.username, 
        displayName: user.displayName, 
        avatar: user.avatar 
      } 
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get Conversations
app.get('/api/conversations', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    
    const conversations = await Conversation.find({ participants: decoded.userId })
      .populate('participants', 'username displayName avatar status lastSeen')
      .populate('lastMessage')
      .sort({ updatedAt: -1 });
    
    res.json(conversations);
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

// Get Messages
app.get('/api/messages/:conversationId', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    
    const messages = await Message.find({ conversationId })
      .populate('sender', 'username displayName avatar')
      .populate('replyTo')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    res.json(messages.reverse());
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

// Create Conversation
app.post('/api/conversations', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const { participantId } = req.body;
    
    // Check if conversation exists
    let conversation = await Conversation.findOne({
      participants: { $all: [decoded.userId, participantId] },
      isGroup: false
    });
    
    if (!conversation) {
      conversation = new Conversation({
        participants: [decoded.userId, participantId]
      });
      await conversation.save();
    }
    
    await conversation.populate('participants', 'username displayName avatar status');
    res.json(conversation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get Users (for search)
app.get('/api/users/search', async (req, res) => {
  try {
    const { q } = req.query;
    const users = await User.find({
      $or: [
        { username: { $regex: q, $options: 'i' } },
        { displayName: { $regex: q, $options: 'i' } }
      ],
      isBot: false
    }).select('username displayName avatar status').limit(20);
    
    res.json(users);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Create Bot Conversation
app.post('/api/bot/conversation', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Find or create bot user
    let bot = await User.findOne({ isBot: true });
    if (!bot) {
      bot = new User({
        username: 'ai_assistant',
        displayName: 'AI Assistant',
        password: await bcrypt.hash('botpassword123', 10),
        isBot: true,
        avatar: 'https://res.cloudinary.com/demo/image/upload/v1680000000/bot-avatar.png'
      });
      await bot.save();
    }
    
    let conversation = await Conversation.findOne({
      participants: { $all: [decoded.userId, bot._id] }
    });
    
    if (!conversation) {
      conversation = new Conversation({
        participants: [decoded.userId, bot._id]
      });
      await conversation.save();
    }
    
    await conversation.populate('participants', 'username displayName avatar status');
    res.json(conversation);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
