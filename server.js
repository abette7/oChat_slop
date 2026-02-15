const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
// Native fetch is available in Node 18+


const app = express();
const port = 3000;
const db = new Database('chat.db');

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT DEFAULT 'text',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id)
  )
`);

// Migration for existing table (quick and dirty check)
// Migrations
try {
    db.exec("ALTER TABLE messages ADD COLUMN type TEXT DEFAULT 'text'");
} catch (e) { }

try {
    db.exec("ALTER TABLE messages ADD COLUMN session_id INTEGER REFERENCES sessions(id)");
} catch (e) { }

// API Endpoints

// Get chat history for a session
app.get('/api/history/:sessionId', (req, res) => {
    try {
        const { sessionId } = req.params;
        const stmt = db.prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY timestamp ASC');
        const messages = stmt.all(sessionId);
        res.json(messages);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Sessions API
app.get('/api/sessions', (req, res) => {
    try {
        const stmt = db.prepare('SELECT * FROM sessions ORDER BY created_at DESC');
        res.json(stmt.all());
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Models API
app.get('/api/models', async (req, res) => {
    try {
        const response = await fetch('http://localhost:11434/api/tags');
        if (!response.ok) throw new Error('Failed to fetch models from Ollama');
        const data = await response.json();
        res.json(data.models);
    } catch (error) {
        console.error('Failed to fetch models:', error);
        res.status(500).json({ error: 'Failed to fetch models' });
    }
});

app.post('/api/sessions', (req, res) => {
    try {
        const { title } = req.body;
        const stmt = db.prepare('INSERT INTO sessions (title) VALUES (?)');
        const info = stmt.run(title || 'New Chat');
        res.json({ id: info.lastInsertRowid, title: title || 'New Chat' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/sessions/:id', (req, res) => {
    try {
        const { id } = req.params;
        db.prepare('DELETE FROM messages WHERE session_id = ?').run(id);
        db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Clear chat history
app.delete('/api/history', (req, res) => {
    try {
        const stmt = db.prepare('DELETE FROM messages');
        stmt.run();
        res.json({ message: 'History cleared' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Chat with Ollama
app.post('/api/chat', async (req, res) => {
    const { message, sessionId, model = 'gemma3:27b', attachment } = req.body;

    if (!message && !attachment) {
        return res.status(400).json({ error: 'Message or attachment is required' });
    }

    try {
        let finalMessage = message || '';
        let images = [];

        // Process attachment
        if (attachment) {
            if (attachment.type.startsWith('image/')) {
                images.push(attachment.data); // Base64 data
                // Append info to user message for history context, though Ollama handles image separately
                // finalMessage += `\n[Image uploaded: ${attachment.name}]`; 
            } else {
                // Text/Code file - decode and append to prompt
                const fileContent = Buffer.from(attachment.data, 'base64').toString('utf-8');
                finalMessage += `\n\n--- Start of attached file: ${attachment.name} ---\n${fileContent}\n--- End of attached file ---`;
            }
        }

        // Save user message (if it has images, we might want to store logic, but for now simple text persistence)
        // If image only, ensure we have some text
        const storedContent = attachment && attachment.type.startsWith('image/')
            ? `[Image: ${attachment.name}] ${message}`
            : finalMessage;

        const insert = db.prepare('INSERT INTO messages (session_id, role, content) VALUES (?, ?, ?)');
        insert.run(sessionId, 'user', storedContent);

        // Auto-rename session if it's the first message (default title)
        try {
            const session = db.prepare('SELECT title FROM sessions WHERE id = ?').get(sessionId);
            if (session && session.title === 'New Chat') {
                const titleSource = message || (attachment ? `File: ${attachment.name}` : 'New Chat');
                const newTitle = titleSource.length > 30 ? titleSource.substring(0, 30) + '...' : titleSource;
                db.prepare('UPDATE sessions SET title = ? WHERE id = ?').run(newTitle, sessionId);
            }
        } catch (e) {
            console.error('Failed to auto-rename session:', e);
        }

        console.log(`Sending message to Ollama (model: ${model})...`);

        // Call Ollama
        const payload = {
            model: model,
            messages: [{ role: 'user', content: finalMessage, images: images.length > 0 ? images : undefined }],
            stream: false
        };

        const response = await fetch('http://localhost:11434/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`Ollama API error (${response.status}):`, errorText);
            throw new Error(`Ollama API error: ${response.statusText} - ${errorText}`);
        }

        const data = await response.json();
        const botMessage = data.message.content;

        // Save bot message
        insert.run(sessionId, 'assistant', botMessage);

        res.json({ role: 'assistant', content: botMessage });

    } catch (error) {
        console.error('Error interfacing with Ollama:', error);
        if (error.cause && error.cause.code === 'ECONNREFUSED') {
            res.status(500).json({ error: 'Failed to connect to Ollama. Is it running on port 11434?' });
        } else {
            res.status(500).json({ error: 'Failed to communicate with Ollama or save message.' });
        }
    }
});

const WebSocket = require('ws');
const uuid = require('uuid');
const fs = require('fs');

app.post('/api/generate-image', async (req, res) => {
    const { prompt, sessionId } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

    console.log(`Generating image for prompt: "${prompt}"...`);

    try {
        // 1. Load Workflow Template
        const workflow = JSON.parse(fs.readFileSync('workflow_template.json', 'utf8'));

        // 2. Inject Prompt
        // Node 76 is the PrimitiveStringMultiline for the prompt in the provided JSON
        if (workflow["76"]) {
            workflow["76"].inputs.value = prompt;
        } else {
            console.warn("Node 76 not found in workflow template, attempting to find a prompt node...");
            // Fallback or error if template structure changes
        }

        // Randomize Seed (Node 75:73)
        if (workflow["75:73"]) {
            workflow["75:73"].inputs.noise_seed = Math.floor(Math.random() * 1000000000000000);
        }

        const clientId = uuid.v4();
        const serverAddress = '127.0.0.1:8000';

        // 3. Connect to WebSocket
        const ws = new WebSocket(`ws://${serverAddress}/ws?clientId=${clientId}`);

        await new Promise((resolve, reject) => {
            ws.on('open', resolve);
            ws.on('error', reject);
        });

        // 4. Queue Prompt
        const response = await fetch(`http://${serverAddress}/prompt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                prompt: workflow,
                client_id: clientId
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to queue prompt: ${response.statusText}`);
        }

        const promptResponse = await response.json();
        const promptId = promptResponse.prompt_id;

        // 5. Save message with skeleton/loading state
        const insert = db.prepare('INSERT INTO messages (session_id, role, content, type) VALUES (?, ?, ?, ?)');
        const msgResult = insert.run(sessionId, 'assistant', 'Generating image...', 'image_pending');
        const messageId = msgResult.lastInsertRowid;


        // 6. Listen for completion
        let currentImageFilename = null;

        ws.on('message', async (data) => {
            const message = JSON.parse(data);

            if (message.type === 'executing') {
                if (message.data.node === null && message.data.prompt_id === promptId) {
                    console.log('Execution finished');
                    ws.close();

                    // Fetch history to get the image filename
                    const historyRes = await fetch(`http://${serverAddress}/history/${promptId}`);
                    const historyData = await historyRes.json();

                    // Navigate the messy history structure: history -> prompt_id -> outputs -> node_id -> images
                    const history = historyData[promptId];
                    const outputs = history.outputs;

                    // Find the SaveImage node output (Node 9 in template)
                    let images = [];
                    for (const nodeId in outputs) {
                        if (outputs[nodeId].images) {
                            images = outputs[nodeId].images;
                            break; // Assume first output node is the one we want
                        }
                    }

                    if (images.length > 0) {
                        currentImageFilename = images[0].filename;
                        const subfolder = images[0].subfolder;
                        const type = images[0].type;

                        // Construct local proxy URL
                        // We will create a proxy endpoint to serve these
                        const imageUrl = `/api/proxy-image?filename=${encodeURIComponent(currentImageFilename)}&subfolder=${encodeURIComponent(subfolder)}&type=${encodeURIComponent(type)}`;

                        // Update Database
                        const update = db.prepare('UPDATE messages SET content = ?, type = ? WHERE id = ?');
                        update.run(imageUrl, 'image', messageId);

                        // Notify client (if we had real-time sockets) or let client poll.
                        // For now, since this is a blocking HTTP request, we return the URL.
                        res.json({ role: 'assistant', content: imageUrl, type: 'image' });
                    } else {
                        res.status(500).json({ error: 'No image generated in output' });
                        const update = db.prepare('UPDATE messages SET content = ?, type = ? WHERE id = ?');
                        update.run('Failed to generate image.', 'text', messageId);
                    }
                }
            }
        });

    } catch (error) {
        console.error('ComfyUI Error:', error);
        if (error.cause && error.cause.code === 'ECONNREFUSED') {
            res.status(500).json({ error: 'Failed to connect to ComfyUI. Is it running on port 8000?' });
        } else {
            res.status(500).json({ error: 'Failed to generate image.' });
        }
    }
});

app.get('/api/proxy-image', async (req, res) => {
    const { filename, subfolder, type } = req.query;
    const serverAddress = '127.0.0.1:8000';

    try {
        const imageUrl = `http://${serverAddress}/view?filename=${filename}&subfolder=${subfolder}&type=${type}`;
        const response = await fetch(imageUrl);

        if (!response.ok) throw new Error('Failed to fetch image from ComfyUI');

        const buffer = await response.arrayBuffer();
        const bufferObj = Buffer.from(buffer);

        res.set('Content-Type', 'image/png'); // Assuming PNG from ComfyUI default
        res.send(bufferObj);

    } catch (error) {
        console.error('Proxy Error:', error);
        res.status(500).send('Failed to proxy image');
    }
});

app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
});
