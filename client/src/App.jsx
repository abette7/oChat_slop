import React, { useState, useEffect } from 'react';
import ChatInterface from './components/ChatInterface';
import Sidebar from './components/Sidebar';
import ConfirmationModal from './components/ConfirmationModal';
import { fetchSessions, createSession, deleteSession, fetchHistory, sendMessage as apiSendMessage, generateImage, fetchModels } from './api';
import './index.css';

function App() {
  const [sessions, setSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [modalConfig, setModalConfig] = useState({ isOpen: false, type: null });
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState('gemma3:27b'); // Default fallback

  useEffect(() => {
    loadSessions();
    loadModels();
  }, []);

  const loadModels = async () => {
    try {
      const loadedModels = await fetchModels();
      setModels(loadedModels);
      if (loadedModels.length > 0) {
        // Try to preserve selection or default to first
        if (!loadedModels.find(m => m.name === selectedModel)) {
          setSelectedModel(loadedModels[0].name);
        }
      }
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  };

  const loadSessions = async () => {
    try {
      const loadedSessions = await fetchSessions();
      setSessions(loadedSessions);
      if (loadedSessions.length > 0 && !currentSessionId) {
        // Select the most recent session (first one due to sort)
        selectSession(loadedSessions[0].id);
      } else if (loadedSessions.length === 0) {
        // Create a default session if none exist
        createNewSession();
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const selectSession = async (sessionId) => {
    setCurrentSessionId(sessionId);
    try {
      const history = await fetchHistory(sessionId);
      setMessages(history);
    } catch (error) {
      console.error("Failed to load history for session", sessionId, error);
    }
  };

  const createNewSession = async () => {
    try {
      const newSession = await createSession(); // Default title
      setSessions(prev => [newSession, ...prev]);
      selectSession(newSession.id);
    } catch (error) {
      console.error("Failed to create session", error);
    }
  };

  const handleSendMessage = async (input, attachment = null) => {
    if (!currentSessionId) return;

    let displayContent = input;
    if (attachment) {
      if (attachment.type.startsWith('image/')) {
        displayContent = `[Image: ${attachment.name}]\n${input}`;
      } else {
        displayContent = `[File: ${attachment.name}]\n${input}`;
      }
    }

    const tempMessage = { role: 'user', content: displayContent, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, tempMessage]);
    setIsLoading(true);

    try {
      if (input.startsWith('/img ')) {
        const prompt = input.replace('/img ', '').trim();
        setMessages(prev => [...prev, { role: 'assistant', content: 'Generating...', type: 'image_pending', timestamp: new Date().toISOString() }]);

        const response = await generateImage(prompt, currentSessionId);
        setMessages(prev => {
          const newMessages = [...prev];
          const filtered = newMessages.filter(m => m.type !== 'image_pending');
          return [...filtered, { ...response, timestamp: new Date().toISOString() }];
        });

      } else {
        // Pass attachment to API
        const response = await apiSendMessage(input, currentSessionId, selectedModel, attachment);
        const botMessage = { ...response, timestamp: new Date().toISOString() };
        setMessages(prev => [...prev, botMessage]);

        // Refresh sessions list to get updated title if it changed
        loadSessions();
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      setMessages(prev => prev.filter(m => m.type !== 'image_pending'));
      setMessages(prev => [...prev, { role: 'assistant', content: 'Error: Could not connect to service.', timestamp: new Date().toISOString() }]);
    } finally {
      setIsLoading(false);
    }
  };

  const confirmAction = async () => {
    if (modalConfig.type === 'deleteSession') {
      try {
        await deleteSession(modalConfig.targetId);
        setSessions(prev => prev.filter(s => s.id !== modalConfig.targetId));

        // If we deleted the current session, switch to another or create new
        if (modalConfig.targetId === currentSessionId) {
          const remaining = sessions.filter(s => s.id !== modalConfig.targetId);
          if (remaining.length > 0) {
            selectSession(remaining[0].id);
          } else {
            createNewSession();
          }
        }
      } catch (error) {
        console.error('Failed to delete session:', error);
      }
    } else if (modalConfig.type === 'new') {
      createNewSession();
    }
    setModalConfig({ ...modalConfig, isOpen: false });
  };

  const handleDeleteSession = (sessionId) => {
    setModalConfig({
      isOpen: true,
      type: 'deleteSession',
      targetId: sessionId,
      title: 'Delete Chat',
      message: 'Are you sure you want to delete this chat session? This action cannot be undone.',
      confirmText: 'Delete',
      isDestructive: true
    });
  };

  const handleNewChat = () => {
    // Standard "New Chat" button behavior - create new immediately or confirm?
    // Let's use confirmation to be consistent with previous UX, or just create.
    // User said "previous chats should show up", "New Chat" implies "Add to list".
    // Let's just create it directly for smoother UX, but wait, previous UX had confirm to "clear view".
    // Now "clearing view" = "switching to new session".
    // Let's add a confirm if the current session is empty? No, always confirm if we want to be safe, or just do it.
    // Let's JUST DO IT. It's non-destructive now (old session is saved).
    createNewSession();
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-black font-sans selection:bg-zinc-800 selection:text-white">
      <Sidebar
        sessions={sessions}
        currentSessionId={currentSessionId}
        onNewChat={handleNewChat}
        onSelectSession={selectSession}
        onDeleteSession={handleDeleteSession}
        models={models}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
      />
      <div className="flex-1 h-full relative">
        <ChatInterface
          messages={messages}
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
        />
      </div>

      <ConfirmationModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig({ ...modalConfig, isOpen: false })}
        onConfirm={confirmAction}
        title={modalConfig.title}
        message={modalConfig.message}
        confirmText={modalConfig.confirmText}
        isDestructive={modalConfig.isDestructive}
      />
    </div>
  );
}

export default App;
