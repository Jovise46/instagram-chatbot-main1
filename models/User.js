const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  avatar: { type: String, default: 'https://res.cloudinary.com/demo/image/upload/v1680000000/default-avatar.png' },
  password: { type: String, required: true },
  status: { type: String, default: 'offline' },
  lastSeen: { type: Date, default: Date.now },
  socketId: { type: String },
  bio: { type: String, default: '' },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isBot: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);