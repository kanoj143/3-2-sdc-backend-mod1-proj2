const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Store connected clients
const clients = new Set();
const users = new Map(); // Map WebSocket to username

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// WebSocket connection handler
wss.on('connection', (ws, req) => {
    console.log('New client connected');
    clients.add(ws);
    
    // Default username (can be updated by client)
    let username = `User${Math.floor(Math.random() * 1000)}`;
    users.set(ws, username);
    
    // Send welcome message to new client
    ws.send(JSON.stringify({
        type: 'system',
        message: `Welcome to the chat! You are connected as ${username}`,
        timestamp: new Date().toISOString()
    }));
    
    // Broadcast to all other clients that a new user joined
    broadcast(JSON.stringify({
        type: 'user-joined',
        username: username,
        timestamp: new Date().toISOString(),
        activeUsers: Array.from(users.values())
    }), ws);
    
    // Handle incoming messages from this client
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            if (data.type === 'chat') {
                // Broadcast chat message to all clients
                const chatMessage = {
                    type: 'chat',
                    username: users.get(ws),
                    message: data.message,
                    timestamp: new Date().toISOString()
                };
                broadcast(JSON.stringify(chatMessage));
                
                console.log(`Message from ${users.get(ws)}: ${data.message}`);
            }
            else if (data.type === 'set-username') {
                const oldUsername = users.get(ws);
                users.set(ws, data.username);
                
                // Notify all clients about username change
                broadcast(JSON.stringify({
                    type: 'username-changed',
                    oldUsername: oldUsername,
                    newUsername: data.username,
                    timestamp: new Date().toISOString(),
                    activeUsers: Array.from(users.values())
                }));
            }
            else if (data.type === 'typing') {
                // Broadcast typing status to all other clients
                broadcast(JSON.stringify({
                    type: 'typing',
                    username: users.get(ws),
                    isTyping: data.isTyping,
                    timestamp: new Date().toISOString()
                }), ws);
            }
        } catch (error) {
            console.error('Error processing message:', error);
        }
    });
    
    // Handle client disconnection
    ws.on('close', () => {
        const disconnectedUser = users.get(ws);
        console.log(`Client disconnected: ${disconnectedUser}`);
        
        clients.delete(ws);
        users.delete(ws);
        
        // Notify all remaining clients
        broadcast(JSON.stringify({
            type: 'user-left',
            username: disconnectedUser,
            timestamp: new Date().toISOString(),
            activeUsers: Array.from(users.values())
        }));
    });
    
    // Handle errors
    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

// Function to broadcast messages to all connected clients
function broadcast(message, excludeWs = null) {
    clients.forEach((client) => {
        if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

// API endpoint to get active users
app.get('/api/users', (req, res) => {
    res.json({
        activeUsers: Array.from(users.values()),
        totalConnections: clients.size
    });
});

// API endpoint for server info
app.get('/api/server-info', (req, res) => {
    res.json({
        name: 'Simple Chat Server',
        version: '1.0.0',
        uptime: process.uptime(),
        connections: clients.size
    });
});

// Start the server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server started on port ${PORT}`);
    console.log(`WebSocket server is running on ws://localhost:${PORT}`);
    console.log(`HTTP server is running on http://localhost:${PORT}`);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('Shutting down server...');
    
    // Close all WebSocket connections
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.close(1001, 'Server is shutting down');
        }
    });
    
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
});