const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const store = require('./store');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', '..', 'public')));

// Track connected users per pad
const padUsers = {}; // { padId: { socketId: { name, color } } }

// Author colors
const COLORS = [
  '#ffc7c7', '#fff1c7', '#c7ffd5', '#c7e3ff', '#e8c7ff',
  '#ffc7f1', '#c7fffa', '#ffe0c7', '#c7c7ff', '#d4ffc7'
];

// ---- API Routes ----

// Home page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
});

// Create new pad
app.post('/api/pads', (req, res) => {
  const padId = req.body.padId || uuidv4().slice(0, 10);
  const pad = store.getPad(padId);
  res.json({ padId: pad.id });
});

// List pads
app.get('/api/pads', (req, res) => {
  res.json(store.listPads());
});

// Get pad data
app.get('/api/pads/:padId', (req, res) => {
  const pad = store.getPad(req.params.padId);
  res.json(pad);
});

// Delete pad
app.delete('/api/pads/:padId', (req, res) => {
  store.deletePad(req.params.padId);
  res.json({ success: true });
});

// Get pad text as plain text export
app.get('/api/pads/:padId/export/txt', (req, res) => {
  const pad = store.getPad(req.params.padId);
  res.type('text/plain').send(pad.text || '');
});

// Pad page (catch-all for /p/padId)
app.get('/p/:padId', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'pad.html'));
});

// ---- Socket.IO ----

io.on('connection', (socket) => {
  let currentPad = null;
  let userName = 'Anonymous';
  let userColor = COLORS[Math.floor(Math.random() * COLORS.length)];

  socket.on('joinPad', ({ padId, name }) => {
    currentPad = padId;
    userName = name || 'Anonymous';
    socket.join(padId);

    if (!padUsers[padId]) padUsers[padId] = {};
    padUsers[padId][socket.id] = { name: userName, color: userColor, id: socket.id };

    const pad = store.getPad(padId);

    // Send pad data to the joining user
    socket.emit('padData', {
      text: pad.text || '',
      revisions: pad.revisions || [],
      chatMessages: pad.chatMessages || [],
      users: Object.values(padUsers[padId])
    });

    // Notify others
    socket.to(padId).emit('userJoined', {
      user: padUsers[padId][socket.id],
      users: Object.values(padUsers[padId])
    });
  });

  socket.on('changeName', ({ name }) => {
    userName = name;
    if (currentPad && padUsers[currentPad] && padUsers[currentPad][socket.id]) {
      padUsers[currentPad][socket.id].name = name;
      io.to(currentPad).emit('userUpdated', {
        users: Object.values(padUsers[currentPad])
      });
    }
  });

  socket.on('changeColor', ({ color }) => {
    userColor = color;
    if (currentPad && padUsers[currentPad] && padUsers[currentPad][socket.id]) {
      padUsers[currentPad][socket.id].color = color;
      io.to(currentPad).emit('userUpdated', {
        users: Object.values(padUsers[currentPad])
      });
    }
  });

  socket.on('textChange', ({ text, changeset }) => {
    if (!currentPad) return;

    // Save to store
    store.savePad(currentPad, { text });

    // Save revision
    store.addRevision(currentPad, {
      author: userName,
      authorId: socket.id,
      changeset,
      text
    });

    // Broadcast to others
    socket.to(currentPad).emit('textUpdate', {
      text,
      author: userName,
      authorColor: userColor
    });
  });

  socket.on('cursorMove', ({ position }) => {
    if (!currentPad) return;
    socket.to(currentPad).emit('cursorUpdate', {
      userId: socket.id,
      name: userName,
      color: userColor,
      position
    });
  });

  socket.on('chatMessage', ({ text }) => {
    if (!currentPad) return;
    const msg = store.addChatMessage(currentPad, {
      author: userName,
      authorId: socket.id,
      text
    });
    io.to(currentPad).emit('chatMessage', msg);
  });

  socket.on('disconnect', () => {
    if (currentPad && padUsers[currentPad]) {
      delete padUsers[currentPad][socket.id];
      io.to(currentPad).emit('userLeft', {
        userId: socket.id,
        users: Object.values(padUsers[currentPad])
      });
      if (Object.keys(padUsers[currentPad]).length === 0) {
        delete padUsers[currentPad];
      }
    }
  });
});

const PORT = process.env.PORT || 9004;
server.listen(PORT, () => {
  console.log(`Etherpad clone running at http://localhost:${PORT}`);
});
