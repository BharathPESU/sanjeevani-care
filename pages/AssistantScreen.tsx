import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Send, User, Bot, Loader2, Calendar, Activity, Mic, MicOff, Plus, Info, AlertCircle, RefreshCw, FileText, Cloud } from 'lucide-react';
import { createChatSession, sendMessageToGemini, refreshChatSession } from '../services/geminiService';
import { getScannedDocuments, getScannedDocumentsSync } from '../services/cloudDocumentStore';
import { ChatMessage } from '../types';

// Speech Recognition types
interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

const AssistantScreen: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Namaste! 🙏 I am your AI Health Assistant. How can I help you today?',
      timestamp: new Date()
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [documentsCount, setDocumentsCount] = useState(0);
  const chatSessionRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const lastDocCountRef = useRef(0);

  // Refresh chat session when new documents are scanned
  const refreshSessionWithDocs = useCallback(async () => {
    const docs = getScannedDocumentsSync(); // Use sync version for quick access
    if (docs.length > lastDocCountRef.current) {
      // New documents were scanned - refresh the chat session
      chatSessionRef.current = refreshChatSession();
      lastDocCountRef.current = docs.length;
      setDocumentsCount(docs.length);
      
      if (docs.length > 0) {
        // Add a system message about the new document
        setMessages(prev => [...prev, {
          id: `doc-${Date.now()}`,
          role: 'model',
          text: `📄 I've loaded ${docs.length} scanned document${docs.length > 1 ? 's' : ''} from the cloud. You can ask me about your medicines, prescriptions, or lab reports!`,
          timestamp: new Date()
        }]);
      }
    }
  }, []);

  useEffect(() => {
    const initializeChat = async () => {
      chatSessionRef.current = createChatSession();
      // Load documents from cloud on initial load
      const docs = await getScannedDocuments();
      lastDocCountRef.current = docs.length;
      setDocumentsCount(docs.length);
    };
    
    initializeChat();
    
    // Check for new documents periodically (when user comes back to this screen)
    const intervalId = setInterval(refreshSessionWithDocs, 2000);
    
    // Check for speech recognition support
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognitionAPI) {
      setSpeechSupported(true);
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-IN'; // Indian English
      
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let finalTranscript = '';
        let interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }
        
        if (finalTranscript) {
          setInputText(finalTranscript);
        } else if (interimTranscript) {
          setInputText(interimTranscript);
        }
      };
      
      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };
      
      recognition.onend = () => {
        setIsListening(false);
      };
      
      recognition.onstart = () => {
        setIsListening(true);
      };
      
      recognitionRef.current = recognition;
    }
    
    return () => {
      clearInterval(intervalId);
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) return;
    
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setInputText('');
      recognitionRef.current.start();
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = async (text: string = inputText) => {
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: text,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setIsLoading(true);

    try {
      const responseText = await sendMessageToGemini(chatSessionRef.current, userMsg.text);
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (error) {
       console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] -mx-4 -mt-4 bg-slate-50 relative">
      {/* Chat Header */}
      <div className="bg-white p-4 shadow-sm border-b border-slate-100 flex justify-between items-center sticky top-0 z-10">
           <div className="flex items-center gap-3">
               <div className="relative">
                   <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center border-2 border-white shadow-sm overflow-hidden">
                       <img src="https://img.freepik.com/free-vector/doctor-character-background_1270-84.jpg" alt="AI" className="w-full h-full object-cover opacity-90" />
                   </div>
                   <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full"></div>
               </div>
               <div>
                   <h1 className="font-bold text-slate-800 text-lg leading-tight">Health Assistant</h1>
                   <div className="flex items-center gap-1">
                       <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                       <span className="text-xs font-bold text-emerald-600">Online</span>
                   </div>
               </div>
           </div>
           
           <button className="bg-red-50 text-red-600 px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border border-red-100 shadow-sm active:scale-95 transition-transform">
               <AlertCircle size={14} className="animate-pulse" />
               Emergency
           </button>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-slate-50">
        <div className="flex justify-center mb-2">
             <span className="bg-slate-200 text-slate-500 text-[10px] px-3 py-1 rounded-full font-medium">Today</span>
        </div>

        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex items-end gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {/* Avatar */}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border border-white shadow-sm overflow-hidden ${msg.role === 'user' ? 'bg-indigo-100' : 'bg-teal-100'}`}>
                {msg.role === 'user' ? 
                    <User size={16} className="text-indigo-600" /> : 
                    <Bot size={18} className="text-teal-700" />
                }
            </div>
            
            {/* Bubble */}
            <div className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} max-w-[80%]`}>
                {msg.role === 'model' && <span className="text-[10px] text-teal-600 font-bold mb-1 ml-1">Assistant</span>}
                <div className={`p-3.5 text-base leading-snug shadow-sm ${
                msg.role === 'user' 
                    ? 'bg-white text-slate-800 rounded-2xl rounded-tr-none border border-slate-100' 
                    : 'bg-teal-50 text-slate-800 rounded-2xl rounded-tl-none border border-teal-100'
                }`}>
                {msg.text}
                </div>
                <span className="text-[10px] text-slate-400 mt-1 mx-1 font-medium">{formatTime(msg.timestamp)}</span>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="flex items-center gap-2 ml-10">
             <div className="bg-teal-50 px-4 py-3 rounded-2xl rounded-tl-none border border-teal-100 flex gap-1">
                <span className="w-2 h-2 bg-teal-400 rounded-full animate-bounce"></span>
                <span className="w-2 h-2 bg-teal-400 rounded-full animate-bounce delay-75"></span>
                <span className="w-2 h-2 bg-teal-400 rounded-full animate-bounce delay-150"></span>
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Controls */}
      <div className="bg-white p-3 pt-2 border-t border-slate-100 pb-safe">
         
         {/* Quick Actions */}
         <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar px-1">
            <button 
                onClick={() => handleSend("I'd like to book an appointment.")}
                className="flex items-center gap-1.5 bg-white text-teal-700 px-4 py-2 rounded-xl border border-teal-200 font-semibold text-sm whitespace-nowrap shadow-sm active:bg-teal-50 transition-colors"
            >
                <Calendar size={16} className="text-teal-500" /> Book Appointment
            </button>
            <button 
                onClick={() => handleSend("Can you help me check my symptoms?")}
                className="flex items-center gap-1.5 bg-white text-teal-700 px-4 py-2 rounded-xl border border-teal-200 font-semibold text-sm whitespace-nowrap shadow-sm active:bg-teal-50 transition-colors"
            >
                <Activity size={16} className="text-teal-500" /> Check Symptoms
            </button>
         </div>

         {/* Input Bar */}
         <div className="flex items-center gap-2">
            <button className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors">
                <Plus size={24} />
            </button>
            
            <div className="flex-1 relative">
                <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={isListening ? "Listening..." : "Describe your symptoms..."}
                className={`w-full bg-slate-50 border rounded-full pl-5 pr-10 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all text-slate-700 placeholder-slate-400 ${isListening ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
                disabled={isLoading}
                />
                {speechSupported && (
                  <button 
                    onClick={toggleListening}
                    className={`absolute right-3 top-1/2 transform -translate-y-1/2 transition-colors p-1 rounded-full ${isListening ? 'text-red-500 bg-red-100 animate-pulse' : 'text-slate-400 hover:text-teal-600'}`}
                  >
                    {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                  </button>
                )}
            </div>
            
            <button 
                onClick={() => handleSend()}
                disabled={!inputText.trim() || isLoading}
                className={`p-3 rounded-full transition-all duration-200 ${
                    !inputText.trim() || isLoading 
                    ? 'bg-slate-200 text-white' 
                    : 'bg-teal-500 text-white shadow-lg shadow-teal-200 active:scale-95 active:bg-teal-600'
                }`}
            >
                <Send size={20} className={inputText.trim() ? 'ml-0.5' : ''} />
            </button>
         </div>
         
         {/* Disclaimer */}
         <p className="text-[10px] text-center text-slate-400 mt-3 flex items-center justify-center gap-1.5">
            <Info size={12} /> AI-generated advice; consult a doctor for emergencies.
         </p>
      </div>
    </div>
  );
};

export default AssistantScreen;