class ChatClient {
    constructor() {
        this.ws = null;
        this.username = `User${Math.floor(Math.random() * 1000)}`;
        this.isConnected = false;
        this.typingTimeout = null;
        
        this.initializeElements();
        this.initializeEventListeners();
        this.connectWebSocket();
    }
    
    initializeElements() {
        this.elements = {
            messageInput: document.getElementById('message-input'),
            sendBtn: document.getElementById('send-btn'),
            messagesContainer: document.getElementById('messages-container'),
            currentUsername: document.getElementById('current-username'),
            changeUsernameBtn: document.getElementById('change-username-btn'),
            usernameModal: document.getElementById('username-modal'),
            usernameInput: document.getElementById('username-input'),
            setUsernameBtn: document.getElementById('set-username-btn'),
            usersList: document.getElementById('users-list'),
            userCount: document.getElementById('user-count'),
            typingIndicator: document.getElementById('typing-indicator'),
            connectionStatus: document.getElementById('connection-status')
        };
        
        // Set initial username in modal
        this.elements.usernameInput.value = this.username;
        this.elements.currentUsername.textContent = this.username;
    }
    
    initializeEventListeners() {
        // Send message on button click
        this.elements.sendBtn.addEventListener('click', () => this.sendMessage());
        
        // Send message on Enter key
        this.elements.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        // Typing indicator
        this.elements.messageInput.addEventListener('input', () => {
            this.sendTypingStatus(true);
            clearTimeout(this.typingTimeout);
            this.typingTimeout = setTimeout(() => {
                this.sendTypingStatus(false);
            }, 1000);
        });
        
        // Change username
        this.elements.changeUsernameBtn.addEventListener('click', () => {
            this.elements.usernameModal.style.display = 'flex';
            this.elements.usernameInput.value = this.username;
            this.elements.usernameInput.focus();
        });
        
        // Set username from modal
        this.elements.setUsernameBtn.addEventListener('click', () => this.setUsername());
        this.elements.usernameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.setUsername();
            }
        });
        
        // Close modal when clicking outside
        this.elements.usernameModal.addEventListener('click', (e) => {
            if (e.target === this.elements.usernameModal) {
                this.elements.usernameModal.style.display = 'none';
            }
        });
    }
    
    connectWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            console.log('WebSocket connection established');
            this.isConnected = true;
            this.updateConnectionStatus('Connected', '#2ecc71');
            this.elements.messageInput.disabled = false;
            this.elements.sendBtn.disabled = false;
        };
        
        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.handleMessage(data);
            } catch (error) {
                console.error('Error parsing message:', error);
            }
        };
        
        this.ws.onclose = () => {
            console.log('WebSocket connection closed');
            this.isConnected = false;
            this.updateConnectionStatus('Disconnected', '#e74c3c');
            this.elements.messageInput.disabled = true;
            this.elements.sendBtn.disabled = true;
            
            // Try to reconnect after 5 seconds
            setTimeout(() => {
                if (!this.isConnected) {
                    console.log('Attempting to reconnect...');
                    this.connectWebSocket();
                }
            }, 5000);
        };
        
        this.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
            this.updateConnectionStatus('Connection Error', '#e74c3c');
        };
    }
    
    updateConnectionStatus(status, color) {
        this.elements.connectionStatus.textContent = status;
        this.elements.connectionStatus.style.color = color;
    }
    
    handleMessage(data) {
        switch (data.type) {
            case 'system':
                this.addSystemMessage(data.message);
                break;
                
            case 'chat':
                this.addChatMessage(data.username, data.message, data.timestamp, data.username === this.username);
                break;
                
            case 'user-joined':
                this.addSystemMessage(`${data.username} joined the chat`);
                this.updateUsersList(data.activeUsers);
                break;
                
            case 'user-left':
                this.addSystemMessage(`${data.username} left the chat`);
                this.updateUsersList(data.activeUsers);
                break;
                
            case 'username-changed':
                this.addSystemMessage(`${data.oldUsername} changed their name to ${data.newUsername}`);
                this.updateUsersList(data.activeUsers);
                break;
                
            case 'typing':
                this.showTypingIndicator(data.username, data.isTyping);
                break;
                
            default:
                console.log('Unknown message type:', data.type);
        }
    }
    
    addSystemMessage(message) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'system-message';
        messageDiv.innerHTML = `<p>${this.escapeHtml(message)}</p>`;
        this.elements.messagesContainer.appendChild(messageDiv);
        this.scrollToBottom();
    }
    
    addChatMessage(username, message, timestamp, isSent = false) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${isSent ? 'sent' : 'received'}`;
        
        const time = new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        messageDiv.innerHTML = `
            <div class="message-header">
                <span>${this.escapeHtml(username)}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-content">
                ${this.escapeHtml(message)}
            </div>
        `;
        
        this.elements.messagesContainer.appendChild(messageDiv);
        this.scrollToBottom();
    }
    
    showTypingIndicator(username, isTyping) {
        if (username === this.username) return;
        
        if (isTyping) {
            this.elements.typingIndicator.innerHTML = `${this.escapeHtml(username)} is typing...`;
            this.elements.typingIndicator.style.display = 'block';
        } else {
            this.elements.typingIndicator.style.display = 'none';
        }
    }
    
    updateUsersList(users) {
        this.elements.usersList.innerHTML = '';
        users.forEach(user => {
            const li = document.createElement('li');
            li.textContent = user === this.username ? `${user} (You)` : user;
            this.elements.usersList.appendChild(li);
        });
        this.elements.userCount.textContent = users.length;
    }
    
    sendMessage() {
        const message = this.elements.messageInput.value.trim();
        
        if (!message || !this.isConnected) return;
        
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'chat',
                message: message
            }));
            
            // Clear input
            this.elements.messageInput.value = '';
            this.elements.messageInput.focus();
            
            // Send typing stopped
            this.sendTypingStatus(false);
        }
    }
    
    sendTypingStatus(isTyping) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'typing',
                isTyping: isTyping
            }));
        }
    }
    
    setUsername() {
        const newUsername = this.elements.usernameInput.value.trim();
        
        if (!newUsername) {
            alert('Please enter a username');
            return;
        }
        
        if (newUsername.length > 20) {
            alert('Username must be 20 characters or less');
            return;
        }
        
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'set-username',
                username: newUsername
            }));
            
            this.username = newUsername;
            this.elements.currentUsername.textContent = newUsername;
            this.elements.usernameModal.style.display = 'none';
        }
    }
    
    scrollToBottom() {
        this.elements.messagesContainer.scrollTop = this.elements.messagesContainer.scrollHeight;
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize chat client when page loads
document.addEventListener('DOMContentLoaded', () => {
    new ChatClient();
});