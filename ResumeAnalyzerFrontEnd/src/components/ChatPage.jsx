import React, { useState, useEffect } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import useTheme from "../hooks/useTheme";
import { API_BASE_URL } from "../constants/api";
import Markdown from 'react-markdown'

const CHAT_META_KEY = "chat_meta";

const readStoredChatMeta = () => {
  try {
    const saved = localStorage.getItem(CHAT_META_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
};

const buildAnalysisContext = (analysis) => {
  if (!analysis || typeof analysis !== "object") return "";
  const parts = [];
  const review = analysis.HonestReview || analysis.honestReview;
  const suggestions = analysis.Suggestions || analysis.suggestions;
  if (review && review.trim()) parts.push(`Honest Review:\n${review.trim()}`);
  if (suggestions && suggestions.trim()) parts.push(`Suggestions:\n${suggestions.trim()}`);
  return parts.join("\n\n");
};

const ChatPage = (props) => {
  const location = useLocation();
  const navigate = useNavigate();
  const incomingState = location.state || {};
  const [chatMeta] = useState(() => {
    if (incomingState.conversationId || incomingState.analysis) {
      return {
        conversationId: incomingState.conversationId,
        modelName: incomingState.modelName || "Deepseek",
        fileName: incomingState.fileName,
        analysis: incomingState.analysis,
      };
    }
    return readStoredChatMeta();
  });
  const analysis = chatMeta.analysis;
  const modelName = chatMeta.modelName || "Deepseek";
  const conversationId = chatMeta.conversationId;
  const storageKey = conversationId ? `chat_messages_${conversationId}` : "chat_messages";
  const [inputMsg, setInputMsg] = useState("");
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [placeholderPrompts, setPlaceholderPrompts] = useState([
    "Prepare for an interview based on the resume and job Description",
    "Summarize key strengths from the resume"
  ]);
  const [suggestions, setSuggestions] = useState("");
  const [honestReview, setHonestReview] = useState("");
  const [showDashboard, setShowDashboard] = useState(false);
  const { theme, setTheme, themeStyles } = useTheme();

    
  // Initialize suggestion/keywords/review from navigation state or props
  useEffect(() => {
    // Check both analysis (from navigation) and direct props
    const dataSource = analysis || props;
    
    if (dataSource && typeof dataSource === 'object') {
      setSuggestions(dataSource.Suggestions || dataSource.suggestions || "");
      setHonestReview(dataSource.HonestReview || dataSource.honestReview || "");
      setShowDashboard(!!(dataSource.Suggestions || dataSource.HonestReview));
    }
  }, [analysis, props]);

  // Persist the analysis/model/conversation so /chat still has context after a refresh
  useEffect(() => {
    try {
      if (location.state?.conversationId || location.state?.analysis) {
        localStorage.setItem(CHAT_META_KEY, JSON.stringify(chatMeta));
      }
    } catch (err) {
      console.error('Failed to save chat session', err);
    }
  }, [chatMeta, location.state]);

  // Persist messages under a per-conversation key whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch (err) {
      console.error('Failed to save messages', err);
    }
  }, [messages, storageKey]);

  // AI response handler
  const sendMessageToAI = async (text) => {
    try {
      const payload = {
        message: text,
        conversationId,
        history: messages.slice(-10),
      };
      const analysisContext = buildAnalysisContext(analysis);
      if (analysisContext) payload.context = analysisContext;
      const response = await axios.post(
        `${API_BASE_URL}/v1/chat/${modelName}`,
        payload,
        { timeout: 60000 }
      );
      return response;
    } catch (error) {
      console.error("Error sending message:", error);
      return { data: "Sorry, I encountered an error. Please try again." };
    }
  };

  const newMsg = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text || isLoading) return;

    // Add user message
    const userMessage = { sender: "user", text };
    setMessages(prev => [...prev, userMessage]);
    setInputMsg("");
    setIsLoading(true);

    try {
      // Get AI response
      const response = await sendMessageToAI(text);
      
      // Add bot message
      setMessages(prev => [...prev, { sender: "bot", text: response.data }]);
    } catch {
      setMessages(prev => [...prev, { sender: "bot", text: "Sorry, something went wrong." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePromptClick = (prompt, index) => {
    setInputMsg(prompt);
    // Remove the clicked prompt by its index
    setPlaceholderPrompts((prev) => prev.filter((_, idx) => idx !== index));
  };

  const clearChat = () => {
    if (window.confirm("Clear all messages?")) {
      setMessages([]);
      localStorage.removeItem(storageKey);
    }
  };

  return (
    <div style={themeStyles} className="min-vh-100">
      <div className="container py-3">
        {/* Header Controls */}
        <div className="d-flex justify-content-center align-items-center mb-3">
          <div className="d-flex align-items-center gap-2">
            <button 
              className="btn btn-outline-secondary me-2"
              onClick={() => setShowDashboard(prev => !prev)}
            >
              {showDashboard ? 'Hide Dashboard' : 'Show Dashboard'}
            </button>
            <h1>Resume Analyzer</h1>
            <button className="border rounded-circle p-2"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
          </div>
         
        </div>

        {/* Dashboard */}
        {showDashboard && (
          <div className="row g-3 mb-12">
            <div className="col-12">
              <div className="card" style={themeStyles}>
                <div className="card-body">
                  <h2 className="card-title h4">Analysis Dashboard</h2>
                  <p className="card-text text-muted">Review the AI-generated honest review and suggestions separately for clearer feedback.</p>
                </div>
              </div>
            </div>

            <div className="col-md-12">
              <div className="card h-100" style={themeStyles}>
                <div className="card-body">
                  <h2 className="card-title mb-3">Honest Review</h2>
                  <div className="card-text">
                    <Markdown children={honestReview?.trim() ? honestReview.replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"').replace(/\\n/g, "\n") : "No review available"} />
                  </div>
                </div>
              </div>
            </div>

            <div className="col-md-12">
              <div className="card h-100" style={themeStyles}>
                <div className="card-body">
                  <h2 className="card-title mb-3">Suggestions</h2>
                  <div className="card-text">
                    <Markdown children={suggestions?.trim() ? suggestions.replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"').replace(/\\n/g, "\n") : "No suggestions available"} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chat Interface */}
        <h1 className="h3 mb-4">Chat with Resume Analyzer</h1>
        
        <div className="card border-0"  style={themeStyles}>
          {/* Messages Area */}
          <div className="card-body" style={{ height: "50vh", overflowY: "auto" }}>
            {messages.length === 0 ? (
              <p className="text-center mt-4" style={themeStyles}>How can I help you today?</p>
            ) : (
              <div className="d-flex flex-column">
                {messages.map((m, i) => (
                  <div 
                    key={i} 
                    className={`mb-2 ${m.sender === 'user' ? 'text-end' : 'text-start'}`}
                  >
                    <span 
                      className={`d-inline-block p-2 rounded-3 ${
                        m.sender === 'user' 
                          ? 'bg-primary text-white' 
                          : 'bg-light text-dark'
                      }`}
                      style={{ maxWidth: '80%' }}
                    >
                     <Markdown children={m.text} />
                    </span>
                  </div>
                ))}
                {isLoading && (
                  <div className="text-start">
                    <span className="d-inline-block p-2 rounded-3 bg-light">
                      <span className="spinner-border spinner-border-sm me-2" role="status" />
                      AI is thinking...
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="card-footer border-0" style={themeStyles}>
            {/* Prompts */}
            {placeholderPrompts.length > 0 && (
              <div className="d-flex flex-wrap gap-2 mb-2" style={themeStyles}>
                {placeholderPrompts.map((p, i) => (
                  <span
                    key={i}
                    className="badge p-2"
                    style={{ cursor: 'pointer', ...themeStyles }}
                    onClick={() => handlePromptClick(p, i)}
                  >
                    {p}
                  </span>
                ))}
              </div>
            )}

            {/* Message Input */}
            <form onSubmit={newMsg} style={themeStyles}>
              <div className="input-group" style={themeStyles}>
                <textarea  style={themeStyles}
                  className="form-control"
                  rows="2"
                  placeholder="Type your message..."
                  value={inputMsg}
                  onChange={e => setInputMsg(e.target.value)}
                  disabled={isLoading}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      newMsg(e);
                    }
                  }}
                />
                <button 
                  className="btn btn-primary" 
                  type="submit" 
                  disabled={isLoading || !inputMsg.trim()}
                >
                  Send
                </button>
                
              </div>
              <small style={themeStyles}>Press Enter to send, Shift+Enter for new line</small>
            </form>

            {/* Reset Button */}
            <div className="mt-2">
              <button
                className="btn btn-sm btn-secondary"
                onClick={async () => {
                  try {
                    await axios.post(`${API_BASE_URL}/v1/clear/${modelName}`, { conversationId });
                  } catch (err) {
                    console.error("Failed to clear chat history:", err);
                  }
                  localStorage.removeItem(storageKey);
                  localStorage.removeItem(CHAT_META_KEY);
                  navigate("/");
                }}
              >
                ← Back to Upload
              </button>
               {messages.length > 0 && (
            <button className="btn btn-outline-danger btn-sm" onClick={clearChat}>
              Clear Chat
            </button>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


export default ChatPage;
