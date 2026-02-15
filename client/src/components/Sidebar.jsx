import React from 'react';
import { MessageSquare, Trash2, Plus, Github } from 'lucide-react';

const Sidebar = ({ sessions, currentSessionId, onNewChat, onSelectSession, onDeleteSession, models, selectedModel, onSelectModel }) => {
    return (
        <div className="w-[260px] bg-zinc-950 text-zinc-400 flex flex-col h-full border-r border-zinc-800/50">
            <div className="p-4 h-16 flex items-center border-b border-zinc-800/50">
                <div className="flex items-center gap-2 text-zinc-100">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                        <MessageSquare size={18} />
                    </div>
                    <span className="font-semibold tracking-tight">Ollama Chat</span>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto py-4 px-2 space-y-2">
                <button
                    onClick={onNewChat}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-zinc-300 bg-zinc-900/50 hover:bg-zinc-900 rounded-lg transition-colors border border-zinc-800 hover:border-zinc-700 text-left mb-4"
                >
                    <Plus size={16} />
                    <span>New Chat</span>
                </button>

                <div className="px-2">
                    <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">History</h3>
                    <div className="space-y-1">
                        {sessions && sessions.length > 0 ? (
                            sessions.map(session => (
                                <div
                                    key={session.id}
                                    className={`group flex items-center justify-between w-full px-2 py-2 text-sm rounded-md transition-colors cursor-pointer ${currentSessionId === session.id
                                        ? 'bg-zinc-900 text-zinc-200'
                                        : 'hover:bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                                        }`}
                                    onClick={() => onSelectSession(session.id)}
                                >
                                    <div className="flex items-center gap-2 truncate">
                                        <MessageSquare size={14} className="flex-shrink-0" />
                                        <span className="truncate">{session.title || 'New Chat'}</span>
                                    </div>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onDeleteSession(session.id);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-opacity"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            ))
                        ) : (
                            <p className="text-xs text-zinc-600 px-2 italic">No previous chats</p>
                        )}
                    </div>
                </div>
            </div>

            <div className="p-4 border-t border-zinc-800/50 space-y-4">
                {models && models.length > 0 && (
                    <div className="relative">
                        <select
                            value={selectedModel}
                            onChange={(e) => onSelectModel(e.target.value)}
                            className="w-full bg-zinc-900 text-zinc-300 text-xs rounded-md px-2 py-1.5 border border-zinc-800 focus:outline-none focus:border-zinc-700 appearance-none cursor-pointer"
                        >
                            {models.map(model => (
                                <option key={model.name} value={model.name}>
                                    {model.name}
                                </option>
                            ))}
                        </select>
                        <div className="absolute right-2 top-2 pointer-events-none text-zinc-500">
                            <svg width="10" height="6" viewBox="0 0 10 6" fill="currentColor">
                                <path d="M0 0L5 6L10 0H0Z" />
                            </svg>
                        </div>
                    </div>
                )}
                <a href="https://github.com/ollama/ollama" target="_blank" rel="noreferrer" className="flex items-center gap-2 text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
                    <Github size={14} />
                    <span>Powered by Ollama</span>
                </a>
            </div>
        </div>
    );
};

export default Sidebar;
