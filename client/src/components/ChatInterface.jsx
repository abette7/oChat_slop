import React, { useState, useEffect, useRef } from 'react';
import { Send, Bot, User, Sparkles } from 'lucide-react';

const ChatInterface = ({ messages, onSendMessage, isLoading }) => {
    const [input, setInput] = useState('');
    const [attachment, setAttachment] = useState(null); // { name, type, data, preview }
    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isLoading]);

    // Auto-resize textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
        }
    }, [input]);

    const handleFileSelect = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (file.size > 9 * 1024 * 1024) { // 9MB limit
            alert('File size must be under 9MB.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            const base64Data = dataUrl.split(',')[1];

            // For preview, use dataUrl (works for images). For non-images, just show icon/name.
            const isImage = file.type.startsWith('image/');

            setAttachment({
                name: file.name,
                type: file.type,
                data: base64Data, // Send pure base64 to server
                preview: isImage ? dataUrl : null
            });
        };
        reader.readAsDataURL(file);

        // Reset input so same file can be selected again if needed (though state handles it)
        e.target.value = null;
    };

    const handleRemoveAttachment = () => {
        setAttachment(null);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if ((!input.trim() && !attachment) || isLoading) return;

        onSendMessage(input, attachment);
        setInput('');
        setAttachment(null);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit(e);
        }
    };

    return (
        <div className="flex flex-col h-full bg-black relative">
            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto px-4 py-6 scroll-smooth">
                <div className="max-w-3xl mx-auto space-y-8">
                    {messages.length === 0 && (
                        <div className="flex flex-col items-center justify-center h-full text-zinc-500 mt-20">
                            <div className="w-16 h-16 bg-zinc-900 rounded-2xl flex items-center justify-center mb-4 ring-1 ring-zinc-800">
                                <Sparkles size={32} className="text-zinc-400" />
                            </div>
                            <h2 className="text-xl font-semibold text-zinc-200 mb-2">How can I help you today?</h2>
                            <p className="text-sm">I'm powered by Ollama and ready to assist.</p>
                        </div>
                    )}

                    {messages.map((msg, index) => {
                        const timeString = msg.timestamp
                            ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '';

                        return (
                            <div
                                key={index}
                                className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                {msg.role === 'assistant' && (
                                    <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center flex-shrink-0 mt-1">
                                        <Bot size={16} className="text-zinc-300" />
                                    </div>
                                )}

                                <div className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} max-w-[85%] sm:max-w-[75%]`}>
                                    <div
                                        className={`rounded-2xl px-5 py-3 shadow-sm ${msg.role === 'user'
                                            ? 'bg-zinc-100 text-zinc-900'
                                            : 'bg-zinc-900/50 border border-zinc-800 text-zinc-100'
                                            } ${msg.type === 'image' ? 'p-0 overflow-hidden' : ''}`}
                                    >
                                        {msg.type === 'image' ? (
                                            <img
                                                src={`http://localhost:3000${msg.content}`}
                                                alt="Generated"
                                                className="w-full h-auto rounded-xl"
                                                loading="lazy"
                                            />
                                        ) : msg.type === 'image_pending' ? (
                                            <div className="flex items-center gap-3 p-2">
                                                <div className="w-4 h-4 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin"></div>
                                                <span className="text-zinc-400 text-sm">Generating image with ComfyUI...</span>
                                            </div>
                                        ) : (
                                            <p className="whitespace-pre-wrap leading-relaxed text-sm sm:text-base">{msg.content}</p>
                                        )}
                                    </div>
                                    {timeString && (
                                        <span className="text-[10px] text-zinc-600 mt-1 px-1">
                                            {timeString}
                                        </span>
                                    )}
                                </div>

                                {msg.role === 'user' && (
                                    <div className="w-8 h-8 rounded-full bg-zinc-700 flex items-center justify-center flex-shrink-0 mt-1">
                                        <User size={16} className="text-zinc-300" />
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {isLoading && (
                        <div className="flex gap-4 justify-start">
                            <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center flex-shrink-0 mt-1">
                                <Bot size={16} className="text-zinc-300" />
                            </div>
                            <div className="bg-zinc-900/50 border border-zinc-800 text-zinc-200 rounded-2xl px-5 py-4">
                                <div className="flex space-x-2">
                                    <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                                    <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                                    <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce"></div>
                                </div>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} className="h-4" />
                </div>
            </div>

            {/* Input Area */}
            <div className="p-4 bg-gradient-to-t from-black via-black to-transparent">
                <div className="max-w-3xl mx-auto">
                    {/* Attachment Preview */}
                    {attachment && (
                        <div className="mb-2 p-2 bg-zinc-900/80 backdrop-blur-md border border-zinc-800 rounded-xl flex items-center gap-3 w-fit relative group">
                            {attachment.preview ? (
                                <img src={attachment.preview} alt="Preview" className="w-10 h-10 rounded-lg object-cover" />
                            ) : (
                                <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center">
                                    <span className="text-xs font-bold text-zinc-400">FILE</span>
                                </div>
                            )}
                            <div className="flex flex-col">
                                <span className="text-xs text-zinc-200 font-medium truncate max-w-[150px]">{attachment.name}</span>
                                <span className="text-[10px] text-zinc-500 uppercase">{attachment.type.split('/')[1] || 'FILE'}</span>
                            </div>
                            <button
                                onClick={handleRemoveAttachment}
                                className="ml-2 p-1 bg-zinc-800 text-zinc-400 hover:text-white rounded-full hover:bg-zinc-700 transition-colors"
                            >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            </button>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="relative bg-zinc-900/80 backdrop-blur-md border border-zinc-800 rounded-2xl shadow-xl focus-within:ring-2 focus-within:ring-zinc-700/50 transition-all overflow-hidden flex items-end">
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileSelect}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="p-3.5 text-zinc-400 hover:text-zinc-200 transition-colors"
                            disabled={isLoading}
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
                        </button>
                        <textarea
                            ref={textareaRef}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Message Ollama..."
                            rows={1}
                            className="w-full bg-transparent text-zinc-100 placeholder-zinc-500 py-3.5 pr-14 focus:outline-none resize-none max-h-[200px]"
                            disabled={isLoading}
                        />
                        <button
                            type="submit"
                            disabled={isLoading || (!input.trim() && !attachment)}
                            className="absolute right-2 bottom-2 p-2 bg-white text-black rounded-xl hover:bg-zinc-200 disabled:opacity-50 disabled:bg-zinc-700 disabled:text-zinc-500 transition-all"
                        >
                            <Send size={18} />
                        </button>
                    </form>
                    <p className="text-center text-xs text-zinc-600 mt-2">
                        AI can make mistakes. Please check important information.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default ChatInterface;
