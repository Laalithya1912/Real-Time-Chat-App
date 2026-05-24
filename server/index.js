const express = require("express");
const http = require("http");
const mongoose = require("mongoose");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
app.use(cors());
app.use(express.json());

// ✅ MongoDB
mongoose.connect("mongodb://127.0.0.1:27017/chatapp")
  .then(() => console.log("MongoDB Connected"));

// ✅ User Schema
const User = mongoose.model("User", {
  username: { type: String, unique: true },
  online: Boolean,
  lastSeen: Date,
  profilePic: String
});

// ✅ Message Schema
const Message = mongoose.model("Message", {
  sender: String,
  receiver: String,
  text: String,
  timestamp: {
    type: Date,
    default: Date.now   // ✅ AUTO FIX
  },
  seen: Boolean
});
// ✅ LOGIN API (NO DUPLICATES)
app.post("/login", async (req, res) => {
  const { username } = req.body;

  const existing = await User.findOne({ username });

  if (existing && existing.online) {
    return res.json({
      success: false,
      message: "User already logged in"
    });
  }

  const user = await User.findOneAndUpdate(
    { username },
    {
      username,
      online: true,
      lastSeen: new Date(),
      profilePic: `https://ui-avatars.com/api/?name=${username}`
    },
    { upsert: true, new: true }
  );

  res.json({ success: true, user });
});

// ✅ USERS
app.get("/users", async (req, res) => {
  const users = await User.find();
  res.json(users);
});

// ✅ MESSAGES
app.get("/messages/:u1/:u2", async (req, res) => {
  const msgs = await Message.find({
    $or: [
      { sender: req.params.u1, receiver: req.params.u2 },
      { sender: req.params.u2, receiver: req.params.u1 }
    ]
  });
  res.json(msgs);
});

// ✅ SOCKET
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

let onlineUsers = {};

io.on("connection", (socket) => {

  socket.on("join", (username) => {
    onlineUsers[username] = socket.id;
    io.emit("status", onlineUsers);
  });

  // ✅ Typing
  socket.on("typing", ({ to, from }) => {
    const receiver = onlineUsers[to];
    if (receiver) io.to(receiver).emit("typing", from);
  });

  // ✅ Send message (NO DUPLICATES)
  socket.on("send", async (data) => {
    const msg = new Message({
      ...data,
      timestamp: new Date(),
      seen: false
    });

    await msg.save();

    const receiver = onlineUsers[data.receiver];

    if (receiver) {
      io.to(receiver).emit("message", msg);
    }

    socket.emit("message", msg);
  });

  // ✅ Seen
  socket.on("seen", async ({ sender, receiver }) => {
    await Message.updateMany(
      { sender, receiver, seen: false },
      { seen: true }
    );

    const senderSocket = onlineUsers[sender];
    if (senderSocket) {
      io.to(senderSocket).emit("seen");
    }
  });

  // ✅ Disconnect
  socket.on("disconnect", async () => {
    for (let u in onlineUsers) {
      if (onlineUsers[u] === socket.id) {
        delete onlineUsers[u];

        await User.updateOne(
          { username: u },
          { online: false, lastSeen: new Date() }
        );
      }
    }
    io.emit("status", onlineUsers);
  });

});

server.listen(5000, () =>
  console.log("Backend running on http://localhost:5000")
);